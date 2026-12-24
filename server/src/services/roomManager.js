import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import { Room } from '../models/Room.js';
import { env } from '../config/env.js';

class RoomManager {
  constructor() {
    /** @type {Map<string, { roomId: string, doc: Y.Doc, awareness: awarenessProtocol.Awareness, title: string, language: string, clients: Set<string>, isDirty: boolean, saveTimer: NodeJS.Timeout | null }>} */
    this.rooms = new Map();
    /** @type {Map<string, Promise<any>>} */
    this.loadingPromises = new Map();
  }

  async getOrLoadRoom(roomId) {
    if (this.rooms.has(roomId)) {
      return this.rooms.get(roomId);
    }

    if (this.loadingPromises.has(roomId)) {
      return this.loadingPromises.get(roomId);
    }

    const loadPromise = (async () => {
      const dbRoom = await Room.findOne({ roomId }).lean();
      if (!dbRoom) {
        return null;
      }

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

      const awareness = new awarenessProtocol.Awareness(doc);

      const activeRoom = {
        roomId,
        doc,
        awareness,
        title: dbRoom.title,
        language: dbRoom.language,
        clients: new Set(),
        isDirty: false,
        saveTimer: null,
      };

      this.rooms.set(roomId, activeRoom);
      return activeRoom;
    })();

    this.loadingPromises.set(roomId, loadPromise);
    try {
      return await loadPromise;
    } finally {
      this.loadingPromises.delete(roomId);
    }
  }

  scheduleSave(roomId) {
    const room = this.rooms.get(roomId);
    if (!room) return;

    room.isDirty = true;
    if (room.saveTimer) {
      clearTimeout(room.saveTimer);
    }

    room.saveTimer = setTimeout(() => {
      room.saveTimer = null;
      this.flushRoom(roomId).catch((err) => {
        console.error(`[RoomManager] Debounced save failed for ${roomId}:`, err);
      });
    }, env.persistDebounceMs);
  }

  async flushRoom(roomId) {
    const room = this.rooms.get(roomId);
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

  async updateLanguage(roomId, language) {
    const room = this.rooms.get(roomId);
    if (room) {
      room.language = language;
    }
    await Room.updateOne({ roomId }, { $set: { language, updatedAt: new Date() } });
  }

  async updateTitle(roomId, title) {
    const room = this.rooms.get(roomId);
    if (room) {
      room.title = title;
    }
    await Room.updateOne({ roomId }, { $set: { title, updatedAt: new Date() } });
  }

  async removeClient(roomId, socketId) {
    const room = this.rooms.get(roomId);
    if (!room) return;

    room.clients.delete(socketId);

    if (room.clients.size === 0) {
      try {
        await this.flushRoom(roomId);
      } catch (err) {
        console.error(`[RoomManager] Failed to flush ${roomId} on empty:`, err);
      }

      if (room.clients.size === 0) {
        room.awareness.destroy();
        room.doc.destroy();
        this.rooms.delete(roomId);
      }
    }
  }

  async flushAll() {
    const roomIds = Array.from(this.rooms.keys());
    await Promise.allSettled(
      roomIds.map(async (roomId) => {
        try {
          await this.flushRoom(roomId);
        } catch (err) {
          console.error(`[RoomManager] Shutdown flush failed for ${roomId}:`, err);
        }
      })
    );
  }
}

export const roomManager = new RoomManager();
