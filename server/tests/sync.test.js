import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import * as Y from 'yjs';
import { io as createClient } from 'socket.io-client';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../index.js';
import { connectDatabase } from '../config/db.js';
import { Room } from '../models/Room.js';

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, timeoutMs);

    function handler(payload) {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(payload);
      }
    }

    socket.on(event, handler);
  });
}

function waitUntil(fn, timeoutMs = 5000, intervalMs = 40) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      if (fn()) return resolve();
      if (Date.now() - start >= timeoutMs) {
        return reject(new Error('Condition not met within timeout'));
      }
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}

async function run() {
  const mongod = await MongoMemoryServer.create();
  await connectDatabase(mongod.getUri());

  const { server, io, yjsEngine } = createApp();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  let clientA;
  let clientB;
  let clientC;

  try {
    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');

    // 2. Create empty room & verify GET /api/rooms/:roomId + 404
    const createRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Sync Test', language: 'javascript', empty: true }),
    });
    assert.equal(createRes.status, 201);
    const { roomId, language } = await createRes.json();
    assert.ok(roomId);
    assert.equal(language, 'javascript');

    const getRes = await fetch(`${baseUrl}/api/rooms/${roomId}`);
    assert.equal(getRes.status, 200);

    const missingRes = await fetch(`${baseUrl}/api/rooms/nonexistent-room-id`);
    assert.equal(missingRes.status, 404);

    // 3. Connect two simulated Yjs clients
    clientA = createClient(baseUrl, { transports: ['websocket'] });
    clientB = createClient(baseUrl, { transports: ['websocket'] });

    const docA = new Y.Doc();
    const docB = new Y.Doc();

    docA.on('update', (update, origin) => {
      if (origin !== 'remote') clientA.emit('yjs-update', update);
    });
    docB.on('update', (update, origin) => {
      if (origin !== 'remote') clientB.emit('yjs-update', update);
    });

    clientA.on('yjs-update', (update) => {
      Y.applyUpdate(docA, new Uint8Array(update), 'remote');
    });
    clientB.on('yjs-update', (update) => {
      Y.applyUpdate(docB, new Uint8Array(update), 'remote');
    });

    const initAPromise = waitForEvent(clientA, 'room-init');
    const initBPromise = waitForEvent(clientB, 'room-init');
    const twoUsersPromise = waitForEvent(clientA, 'users-update', (users) => users.length === 2);

    clientA.emit('join-room', { roomId, user: { name: 'Alice', color: '#38bdf8' } });
    clientB.emit('join-room', { roomId, user: { name: 'Bob', color: '#34d399' } });

    const [initA, initB, users] = await Promise.all([
      initAPromise,
      initBPromise,
      twoUsersPromise,
    ]);
    assert.equal(users.length, 2);

    if (initA.state?.byteLength > 0) Y.applyUpdate(docA, new Uint8Array(initA.state), 'remote');
    if (initB.state?.byteLength > 0) Y.applyUpdate(docB, new Uint8Array(initB.state), 'remote');

    // 4. Concurrent edits on docA and docB
    docA.getText('monaco').insert(0, 'const a = 1;\n');
    docB.getText('monaco').insert(0, 'const b = 2;\n');

    await waitUntil(() => {
      const a = docA.getText('monaco').toString();
      const b = docB.getText('monaco').toString();
      return a === b && a.includes('const a = 1;') && a.includes('const b = 2;');
    });

    const convergedText = docA.getText('monaco').toString();
    assert.equal(docB.getText('monaco').toString(), convergedText);

    // 5. Language change sync & persistence
    const langPromise = waitForEvent(clientB, 'language-change');
    clientA.emit('language-change', { roomId, language: 'python' });
    const langPayload = await langPromise;
    assert.equal(langPayload.language, 'python');

    // 6. Disconnect both clients -> verify immediate flush & memory cleanup
    clientA.disconnect();
    clientB.disconnect();

    await waitUntil(() => yjsEngine.activeRooms.size === 0);

    const savedRoom = await Room.findOne({ roomId }).lean();
    assert.equal(savedRoom.language, 'python');
    assert.ok(Buffer.isBuffer(savedRoom.yjsState) || savedRoom.yjsState instanceof Uint8Array);

    // 7. Rejoin with a fresh client to verify MongoDB rehydration
    clientC = createClient(baseUrl, { transports: ['websocket'] });
    const initCPromise = waitForEvent(clientC, 'room-init');
    clientC.emit('join-room', { roomId, user: { name: 'Charlie', color: '#f472b6' } });
    const initC = await initCPromise;

    const docC = new Y.Doc();
    Y.applyUpdate(docC, new Uint8Array(initC.state), 'remote');
    assert.equal(docC.getText('monaco').toString(), convergedText);
    assert.equal(initC.language, 'python');

    docA.destroy();
    docB.destroy();
    docC.destroy();
    console.log('✓ All Yjs + Socket.IO + MongoDB persistence checks passed!');
  } finally {
    clientA?.disconnect();
    clientB?.disconnect();
    clientC?.disconnect();
    io.close();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.close();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('✗ sync.test.js failed:', err);
  process.exit(1);
});
