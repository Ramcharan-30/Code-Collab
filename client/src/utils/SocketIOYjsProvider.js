import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import { createSocketConnection } from '../services/socket';

export class SocketIOYjsProvider {
  constructor({
    roomId,
    user,
    onStatusChange,
    onSynced,
    onLanguageChange,
    onTitleChange,
    onAwarenessChange,
    onError,
  }) {
    this.roomId = roomId;
    this.user = user;
    this.onStatusChange = onStatusChange;
    this.onSynced = onSynced;
    this.onLanguageChange = onLanguageChange;
    this.onTitleChange = onTitleChange;
    this.onAwarenessChange = onAwarenessChange;
    this.onError = onError;

    this.ydoc = new Y.Doc();
    this.awareness = new awarenessProtocol.Awareness(this.ydoc);
    this.socket = createSocketConnection();
    this.destroyed = false;

    this._handleDocUpdate = this._handleDocUpdate.bind(this);
    this._handleAwarenessUpdate = this._handleAwarenessUpdate.bind(this);

    this._bindEvents();
  }

  _bindEvents() {
    this.ydoc.on('update', this._handleDocUpdate);
    this.awareness.on('update', this._handleAwarenessUpdate);

    this.socket.on('connect', () => {
      if (this.destroyed) return;
      this.onStatusChange?.('connected');
      this.socket.emit('join-room', {
        roomId: this.roomId,
        user: this.user,
      });
    });

    this.socket.on('disconnect', () => {
      if (this.destroyed) return;
      this.onStatusChange?.('offline');
    });

    this.socket.io.on('reconnect_attempt', () => {
      if (this.destroyed) return;
      this.onStatusChange?.('reconnecting');
    });

    this.socket.on('room-init', ({ title, language, state }) => {
      if (this.destroyed) return;

      if (title) this.onTitleChange?.(title);
      if (language) this.onLanguageChange?.(language);

      if (state) {
        const stateBytes = state instanceof Uint8Array ? state : new Uint8Array(state);
        if (stateBytes.byteLength > 0) {
          // Y.applyUpdate is idempotent across reconnects (CRDT state merge)
          Y.applyUpdate(this.ydoc, stateBytes, 'remote');
        }
      }

      this.awareness.setLocalStateField('user', this.user);
      this.onSynced?.(true);
    });

    this.socket.on('yjs-update', (update) => {
      if (this.destroyed || !update) return;
      const bytes = update instanceof Uint8Array ? update : new Uint8Array(update);
      Y.applyUpdate(this.ydoc, bytes, 'remote');
    });

    this.socket.on('awareness-update', (update) => {
      if (this.destroyed || !update) return;
      const bytes = update instanceof Uint8Array ? update : new Uint8Array(update);
      awarenessProtocol.applyAwarenessUpdate(this.awareness, bytes, 'remote');
    });

    this.socket.on('language-change', ({ language }) => {
      if (!this.destroyed && language) {
        this.onLanguageChange?.(language);
      }
    });

    this.socket.on('title-change', ({ title }) => {
      if (!this.destroyed && title) {
        this.onTitleChange?.(title);
      }
    });

    this.socket.on('room-error', ({ message }) => {
      if (!this.destroyed) {
        this.onError?.(message || 'Failed to join room');
      }
    });
  }

  _handleDocUpdate(update, origin) {
    if (origin !== 'remote' && this.socket.connected) {
      this.socket.emit('yjs-update', update);
    }
  }

  _handleAwarenessUpdate({ added, updated, removed }, origin) {
    this.onAwarenessChange?.(this.awareness.getStates(), this.ydoc.clientID);
    if (origin === 'local' && this.socket.connected) {
      const changedClients = added.concat(updated, removed);
      const encoded = awarenessProtocol.encodeAwarenessUpdate(this.awareness, changedClients);
      this.socket.emit('awareness-update', encoded);
    }
  }

  changeLanguage(language) {
    if (this.socket.connected) {
      this.socket.emit('language-change', { roomId: this.roomId, language });
    }
  }

  changeTitle(title) {
    if (this.socket.connected) {
      this.socket.emit('title-change', { roomId: this.roomId, title });
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;

    this.ydoc.off('update', this._handleDocUpdate);
    this.awareness.off('update', this._handleAwarenessUpdate);

    awarenessProtocol.removeAwarenessStates(this.awareness, [this.ydoc.clientID], 'local');
    this.awareness.destroy();
    this.ydoc.destroy();
    this.socket.removeAllListeners();
    this.socket.disconnect();
  }
}
