import * as Y from 'yjs';
import { Room } from '../models/Room.js';
import { env } from '../config/env.js';
import { isSupportedLanguage } from '../config/languages.js';

export function registerYjsHandlers(io) {
  /** @type {Map<string, { roomId: string, doc: Y.Doc, title: string, language: string, users: Map<string, { socketId: string, name: string, color: string }>, isDirty: boolean, saveTimer: NodeJS.Timeout | null }>} */
  const activeRooms = new Map();
  const loadingPromises = new Map();

  async function getOrLoadRoom(roomId) {
    if (activeRooms.has(roomId)) {
      return activeRooms.get(roomId);
    }

    if (loadingPromises.has(roomId)) {
      return loadingPromises.get(roomId);
    }

    const loadPromise = (async () => {
      const dbRoom = await Room.findOne({ roomId }).lean();
      if (!dbRoom) return null;

      const doc = new Y.Doc();
      if (dbRoom.yjsState) {
        const stateBytes =
          dbRoom.yjsState instanceof Uint8Array
            ? dbRoom.yjsState
            : new Uint8Array(dbRoom.yjsState.buffer || dbRoom.yjsState);
        if (stateBytes.byteLength > 0) {
          Y.applyUpdate(doc, stateBytes, 'db');
        }
      }

      const activeRoom = {
        roomId,
        doc,
        title: dbRoom.title || 'Untitled Session',
        language: dbRoom.language || 'javascript',
        users: new Map(),
        isDirty: false,
        saveTimer: null,
      };

      activeRooms.set(roomId, activeRoom);
      return activeRoom;
    })();

    loadingPromises.set(roomId, loadPromise);
    try {
      return await loadPromise;
    } finally {
      loadingPromises.delete(roomId);
    }
  }

  async function flushRoom(roomId) {
    const room = activeRooms.get(roomId);
    if (!room) return;

    if (room.saveTimer) {
      clearTimeout(room.saveTimer);
      room.saveTimer = null;
    }

    if (!room.isDirty) return;

    const encoded = Buffer.from(Y.encodeStateAsUpdate(room.doc));
    room.isDirty = false;

    try {
      await Room.updateOne(
        { roomId },
        {
          $set: {
            yjsState: encoded,
            updatedAt: new Date(),
          },
        }
      );
    } catch (err) {
      room.isDirty = true;
      throw err;
    }
  }

  function scheduleSave(roomId) {
    const room = activeRooms.get(roomId);
    if (!room) return;

    room.isDirty = true;
    if (room.saveTimer) {
      clearTimeout(room.saveTimer);
    }

    room.saveTimer = setTimeout(() => {
      room.saveTimer = null;
      flushRoom(roomId).catch((err) => {
        console.error(`[YjsHandler] Debounced save failed for ${roomId}:`, err);
      });
    }, env.persistDebounceMs);
  }

  async function handleLeave(socket) {
    const roomId = socket.data.roomId;
    if (!roomId) return;

    socket.data.roomId = null;
    const room = activeRooms.get(roomId);
    socket.leave(roomId);

    if (!room) return;

    room.users.delete(socket.id);
    io.to(roomId).emit('users-update', Array.from(room.users.values()));

    if (room.users.size === 0) {
      try {
        await flushRoom(roomId);
      } catch (err) {
        console.error(`[YjsHandler] Flush on empty failed for ${roomId}:`, err);
      }

      if (room.users.size === 0) {
        room.doc.destroy();
        activeRooms.delete(roomId);
      }
    }
  }

  io.on('connection', (socket) => {
    socket.data.roomId = null;

    socket.on('join-room', async ({ roomId, user } = {}) => {
      try {
        if (!roomId || typeof roomId !== 'string') {
          socket.emit('room-error', { code: 'INVALID_ROOM', message: 'Invalid room ID' });
          return;
        }

        const room = await getOrLoadRoom(roomId);
        if (!room) {
          socket.emit('room-error', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
          return;
        }

        if (socket.data.roomId && socket.data.roomId !== roomId) {
          await handleLeave(socket);
        }

        socket.data.roomId = roomId;
        const userEntry = {
          socketId: socket.id,
          name: user?.name || 'Anonymous',
          color: user?.color || '#38bdf8',
        };
        socket.data.userName = userEntry.name;
        room.users.set(socket.id, userEntry);
        socket.join(roomId);

        const state = Y.encodeStateAsUpdate(room.doc);
        const usersList = Array.from(room.users.values());

        socket.emit('room-init', {
          roomId: room.roomId,
          title: room.title,
          language: room.language,
          state,
          users: usersList,
        });

        io.to(roomId).emit('users-update', usersList);
      } catch (err) {
        console.error('[YjsHandler] join-room error:', err);
        socket.emit('room-error', { code: 'JOIN_FAILED', message: 'Failed to join room' });
      }
    });

    socket.on('yjs-update', (update) => {
      const roomId = socket.data.roomId;
      if (!roomId || !update) return;

      const room = activeRooms.get(roomId);
      if (!room) return;

      try {
        const updateBytes = update instanceof Uint8Array ? update : new Uint8Array(update);
        Y.applyUpdate(room.doc, updateBytes, socket.id);
        socket.to(roomId).emit('yjs-update', updateBytes);
        scheduleSave(roomId);
      } catch (err) {
        console.error(`[YjsHandler] yjs-update error in room ${roomId}:`, err);
      }
    });

    socket.on('awareness-update', (update) => {
      const roomId = socket.data.roomId;
      if (!roomId || !update) return;

      try {
        const updateBytes = update instanceof Uint8Array ? update : new Uint8Array(update);
        socket.to(roomId).emit('awareness-update', updateBytes);
      } catch (err) {
        console.error(`[YjsHandler] awareness-update error in room ${roomId}:`, err);
      }
    });

    socket.on('language-change', async ({ roomId, language } = {}) => {
      const activeRoomId = roomId || socket.data.roomId;
      if (!activeRoomId || !isSupportedLanguage(language)) return;

      try {
        const room = activeRooms.get(activeRoomId);
        if (room) room.language = language;
        await Room.updateOne(
          { roomId: activeRoomId },
          { $set: { language, updatedAt: new Date() } }
        );
        io.to(activeRoomId).emit('language-change', {
          language,
          changedBy: socket.data.userName || 'Anonymous',
        });
      } catch (err) {
        console.error(`[YjsHandler] language-change error in room ${activeRoomId}:`, err);
      }
    });

    socket.on('title-change', async ({ roomId, title } = {}) => {
      const activeRoomId = roomId || socket.data.roomId;
      if (!activeRoomId || typeof title !== 'string') return;

      const cleanTitle = title.trim().slice(0, 120) || 'Untitled Session';
      try {
        const room = activeRooms.get(activeRoomId);
        if (room) room.title = cleanTitle;
        await Room.updateOne(
          { roomId: activeRoomId },
          { $set: { title: cleanTitle, updatedAt: new Date() } }
        );
        io.to(activeRoomId).emit('title-change', { title: cleanTitle });
      } catch (err) {
        console.error(`[YjsHandler] title-change error in room ${activeRoomId}:`, err);
      }
    });

    socket.on('disconnect', () => {
      handleLeave(socket).catch((err) => {
        console.error('[YjsHandler] disconnect cleanup error:', err);
      });
    });
  });

  async function flushAll() {
    const roomIds = Array.from(activeRooms.keys());
    await Promise.allSettled(roomIds.map((id) => flushRoom(id)));
  }

  return { activeRooms, flushRoom, flushAll };
}
