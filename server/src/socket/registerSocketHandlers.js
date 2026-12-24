import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as decoding from 'lib0/decoding';
import { roomManager } from '../services/roomManager.js';
import { isSupportedLanguage } from '../config/languages.js';

function extractAwarenessClientIds(updateBytes) {
  const clientIds = [];
  try {
    const decoder = decoding.createDecoder(updateBytes);
    const len = decoding.readVarUint(decoder);
    for (let i = 0; i < len; i += 1) {
      const clientId = decoding.readVarUint(decoder);
      decoding.readVarUint(decoder); // clock
      decoding.readVarString(decoder); // state JSON
      clientIds.push(clientId);
    }
  } catch {
    // Ignore malformed awareness frames
  }
  return clientIds;
}

export function registerSocketHandlers(io) {
  io.on('connection', (socket) => {
    socket.data.roomId = null;
    socket.data.awarenessClientIds = new Set();

    socket.on('room:join', async ({ roomId, user } = {}) => {
      try {
        if (!roomId || typeof roomId !== 'string') {
          socket.emit('room:error', { code: 'INVALID_ROOM', message: 'Invalid room ID' });
          return;
        }

        const room = await roomManager.getOrLoadRoom(roomId);
        if (!room) {
          socket.emit('room:error', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
          return;
        }

        // Leave previous room if socket was already in one
        if (socket.data.roomId && socket.data.roomId !== roomId) {
          await handleLeave(io, socket);
        }

        socket.data.roomId = roomId;
        socket.data.userName = user?.name || 'Anonymous';
        room.clients.add(socket.id);
        socket.join(roomId);

        const state = Y.encodeStateAsUpdate(room.doc);
        const awarenessIds = Array.from(room.awareness.getStates().keys());
        const awareness =
          awarenessIds.length > 0
            ? awarenessProtocol.encodeAwarenessUpdate(room.awareness, awarenessIds)
            : new Uint8Array(0);

        socket.emit('room:init', {
          roomId: room.roomId,
          title: room.title,
          language: room.language,
          state,
          awareness,
        });
      } catch (err) {
        console.error('[Socket] room:join error:', err);
        socket.emit('room:error', { code: 'JOIN_FAILED', message: 'Failed to join room' });
      }
    });

    socket.on('yjs:update', (update) => {
      const roomId = socket.data.roomId;
      if (!roomId || !update) return;

      const room = roomManager.rooms.get(roomId);
      if (!room) return;

      try {
        const updateBytes = update instanceof Uint8Array ? update : new Uint8Array(update);
        Y.applyUpdate(room.doc, updateBytes, socket.id);
        socket.to(roomId).emit('yjs:update', updateBytes);
        roomManager.scheduleSave(roomId);
      } catch (err) {
        console.error(`[Socket] yjs:update error in room ${roomId}:`, err);
      }
    });

    socket.on('yjs:awareness', (update) => {
      const roomId = socket.data.roomId;
      if (!roomId || !update) return;

      const room = roomManager.rooms.get(roomId);
      if (!room) return;

      try {
        const updateBytes = update instanceof Uint8Array ? update : new Uint8Array(update);
        const clientIds = extractAwarenessClientIds(updateBytes);
        for (const id of clientIds) {
          socket.data.awarenessClientIds.add(id);
        }

        awarenessProtocol.applyAwarenessUpdate(room.awareness, updateBytes, socket.id);
        socket.to(roomId).emit('yjs:awareness', updateBytes);
      } catch (err) {
        console.error(`[Socket] yjs:awareness error in room ${roomId}:`, err);
      }
    });

    socket.on('room:language-change', async ({ roomId, language } = {}) => {
      const activeRoomId = roomId || socket.data.roomId;
      if (!activeRoomId || !isSupportedLanguage(language)) return;

      try {
        await roomManager.updateLanguage(activeRoomId, language);
        io.to(activeRoomId).emit('room:language-change', {
          language,
          changedBy: socket.data.userName || 'Anonymous',
        });
      } catch (err) {
        console.error(`[Socket] room:language-change error in room ${activeRoomId}:`, err);
      }
    });

    socket.on('room:title-change', async ({ roomId, title } = {}) => {
      const activeRoomId = roomId || socket.data.roomId;
      if (!activeRoomId || typeof title !== 'string') return;

      const cleanTitle = title.trim().slice(0, 120) || 'Untitled Session';
      try {
        await roomManager.updateTitle(activeRoomId, cleanTitle);
        io.to(activeRoomId).emit('room:title-change', { title: cleanTitle });
      } catch (err) {
        console.error(`[Socket] room:title-change error in room ${activeRoomId}:`, err);
      }
    });

    socket.on('disconnect', () => {
      handleLeave(io, socket).catch((err) => {
        console.error('[Socket] disconnect cleanup error:', err);
      });
    });
  });
}

async function handleLeave(io, socket) {
  const roomId = socket.data.roomId;
  if (!roomId) return;

  socket.data.roomId = null;
  const room = roomManager.rooms.get(roomId);

  if (room && socket.data.awarenessClientIds?.size > 0) {
    const removedIds = Array.from(socket.data.awarenessClientIds);
    socket.data.awarenessClientIds.clear();

    awarenessProtocol.removeAwarenessStates(room.awareness, removedIds, 'disconnect');
    const removalUpdate = awarenessProtocol.encodeAwarenessUpdate(room.awareness, removedIds);
    socket.to(roomId).emit('yjs:awareness', removalUpdate);
  }

  socket.leave(roomId);
  await roomManager.removeClient(roomId, socket.id);
}
