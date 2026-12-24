import { useCallback, useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import { MonacoBinding } from 'y-monaco';
import { createSocketConnection } from '../services/socket';

function escapeCssContent(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');
}

export function useYjsCollaboration({ roomId, userName, userColor }) {
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [isSynced, setIsSynced] = useState(false);
  const [roomTitle, setRoomTitle] = useState('Untitled Session');
  const [language, setLanguage] = useState('javascript');
  const [activeUsers, setActiveUsers] = useState([]);
  const [roomError, setRoomError] = useState(null);

  const socketRef = useRef(null);
  const ydocRef = useRef(null);
  const awarenessRef = useRef(null);
  const bindingRef = useRef(null);
  const editorRef = useRef(null);
  const styleElRef = useRef(null);

  const attachBindingIfReady = useCallback(() => {
    const editor = editorRef.current;
    const ydoc = ydocRef.current;
    const awareness = awarenessRef.current;

    if (!editor || !ydoc || !awareness || bindingRef.current) return;

    const model = editor.getModel();
    if (!model) return;

    const yText = ydoc.getText('monaco');
    bindingRef.current = new MonacoBinding(yText, model, new Set([editor]), awareness);
  }, []);

  const handleEditorMount = useCallback(
    (editor) => {
      editorRef.current = editor;
      if (isSynced) {
        attachBindingIfReady();
      }
    },
    [attachBindingIfReady, isSynced]
  );

  useEffect(() => {
    if (!roomId || !userName) return undefined;

    setRoomError(null);
    setIsSynced(false);
    setConnectionStatus('connecting');

    const ydoc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(ydoc);
    const socket = createSocketConnection();

    ydocRef.current = ydoc;
    awarenessRef.current = awareness;
    socketRef.current = socket;

    const styleEl = document.createElement('style');
    styleEl.dataset.yjsCursors = roomId;
    document.head.appendChild(styleEl);
    styleElRef.current = styleEl;

    const updateCursorStylesAndUsers = () => {
      const states = awareness.getStates();
      const users = [];
      let css = '';

      states.forEach((state, clientId) => {
        if (!state?.user) return;
        const isSelf = clientId === ydoc.clientID;
        users.push({
          clientId,
          name: state.user.name,
          color: state.user.color,
          isSelf,
        });

        if (!isSelf) {
          const safeColor = state.user.color || '#38bdf8';
          const safeName = escapeCssContent(state.user.name || 'Peer');
          css += `
            .yRemoteSelection-${clientId} {
              background-color: ${safeColor};
            }
            .yRemoteSelectionHead-${clientId} {
              border-color: ${safeColor};
            }
            .yRemoteSelectionHead-${clientId}::after {
              content: "${safeName}";
              background-color: ${safeColor};
            }
          `;
        }
      });

      if (styleElRef.current) {
        styleElRef.current.textContent = css;
      }
      setActiveUsers(users);
    };

    const handleDocUpdate = (update, origin) => {
      if (origin !== 'remote' && socket.connected) {
        socket.emit('yjs:update', update);
      }
    };

    const handleAwarenessUpdate = ({ added, updated, removed }, origin) => {
      updateCursorStylesAndUsers();
      if (origin === 'local' && socket.connected) {
        const changedClients = added.concat(updated, removed);
        const encoded = awarenessProtocol.encodeAwarenessUpdate(awareness, changedClients);
        socket.emit('yjs:awareness', encoded);
      }
    };

    ydoc.on('update', handleDocUpdate);
    awareness.on('update', handleAwarenessUpdate);

    socket.on('connect', () => {
      setConnectionStatus('connected');
      socket.emit('room:join', {
        roomId,
        user: { name: userName, color: userColor },
      });
    });

    socket.on('disconnect', () => {
      setConnectionStatus('disconnected');
    });

    socket.io.on('reconnect_attempt', () => {
      setConnectionStatus('reconnecting');
    });

    socket.on('room:init', ({ title, language: serverLang, state, awareness: serverAwareness }) => {
      if (title) setRoomTitle(title);
      if (serverLang) setLanguage(serverLang);

      if (state) {
        const stateBytes = state instanceof Uint8Array ? state : new Uint8Array(state);
        if (stateBytes.byteLength > 0) {
          Y.applyUpdate(ydoc, stateBytes, 'remote');
        }
      }

      if (serverAwareness) {
        const awarenessBytes =
          serverAwareness instanceof Uint8Array
            ? serverAwareness
            : new Uint8Array(serverAwareness);
        if (awarenessBytes.byteLength > 0) {
          awarenessProtocol.applyAwarenessUpdate(awareness, awarenessBytes, 'remote');
        }
      }

      awareness.setLocalStateField('user', {
        name: userName,
        color: userColor,
      });

      setIsSynced(true);
      attachBindingIfReady();
    });

    socket.on('yjs:update', (update) => {
      const bytes = update instanceof Uint8Array ? update : new Uint8Array(update);
      Y.applyUpdate(ydoc, bytes, 'remote');
    });

    socket.on('yjs:awareness', (update) => {
      const bytes = update instanceof Uint8Array ? update : new Uint8Array(update);
      awarenessProtocol.applyAwarenessUpdate(awareness, bytes, 'remote');
    });

    socket.on('room:language-change', ({ language: nextLang }) => {
      if (nextLang) setLanguage(nextLang);
    });

    socket.on('room:title-change', ({ title: nextTitle }) => {
      if (nextTitle) setRoomTitle(nextTitle);
    });

    socket.on('room:error', ({ message }) => {
      setRoomError(message || 'Room error');
    });

    return () => {
      ydoc.off('update', handleDocUpdate);
      awareness.off('update', handleAwarenessUpdate);

      if (bindingRef.current) {
        bindingRef.current.destroy();
        bindingRef.current = null;
      }
      awareness.destroy();
      ydoc.destroy();
      socket.disconnect();

      if (styleElRef.current) {
        styleElRef.current.remove();
        styleElRef.current = null;
      }

      ydocRef.current = null;
      awarenessRef.current = null;
      socketRef.current = null;
    };
  }, [roomId, userName, userColor, attachBindingIfReady]);

  useEffect(() => {
    if (isSynced) {
      attachBindingIfReady();
    }
  }, [isSynced, attachBindingIfReady]);

  const changeLanguage = useCallback(
    (nextLanguage) => {
      setLanguage(nextLanguage);
      socketRef.current?.emit('room:language-change', {
        roomId,
        language: nextLanguage,
      });
    },
    [roomId]
  );

  const changeTitle = useCallback(
    (nextTitle) => {
      const clean = nextTitle.trim().slice(0, 120) || 'Untitled Session';
      setRoomTitle(clean);
      socketRef.current?.emit('room:title-change', {
        roomId,
        title: clean,
      });
    },
    [roomId]
  );

  return {
    connectionStatus,
    isSynced,
    roomTitle,
    language,
    activeUsers,
    roomError,
    handleEditorMount,
    changeLanguage,
    changeTitle,
  };
}
