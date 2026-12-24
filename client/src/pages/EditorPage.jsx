import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { MonacoBinding } from 'y-monaco';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  LogOut,
  Moon,
  Sun,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { SocketIOYjsProvider } from '../utils/SocketIOYjsProvider';
import { LanguageSelector } from '../components/LanguageSelector';
import { UsernameModal } from '../components/UsernameModal';
import {
  getOrCreateUserColor,
  getStoredUserName,
  setStoredUserName,
} from '../utils/userIdentity';

const STATUS_BADGE = {
  connected: { label: 'Connected', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  reconnecting: { label: 'Reconnecting', dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300' },
  offline: { label: 'Offline', dot: 'bg-rose-500', text: 'text-rose-300' },
};

function escapeCssContent(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');
}

export function EditorPage() {
  const { roomId } = useParams();
  const [userName, setUserName] = useState(() => getStoredUserName());
  const [userColor] = useState(() => getOrCreateUserColor());

  const [connectionStatus, setConnectionStatus] = useState('reconnecting');
  const [isSynced, setIsSynced] = useState(false);
  const [roomTitle, setRoomTitle] = useState('Untitled Session');
  const [draftTitle, setDraftTitle] = useState('Untitled Session');
  const [language, setLanguage] = useState('javascript');
  const [theme, setTheme] = useState('vs-dark');
  const [collaborators, setCollaborators] = useState([]);
  const [roomError, setRoomError] = useState(null);
  const [toastVisible, setToastVisible] = useState(false);

  const providerRef = useRef(null);
  const bindingRef = useRef(null);
  const editorRef = useRef(null);
  const styleElRef = useRef(null);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    setDraftTitle(roomTitle);
  }, [roomTitle]);

  const attachBindingIfReady = useCallback(() => {
    const editor = editorRef.current;
    const provider = providerRef.current;
    if (!editor || !provider || bindingRef.current) return;

    const model = editor.getModel();
    if (!model) return;

    bindingRef.current = new MonacoBinding(
      provider.ydoc.getText('monaco'),
      model,
      new Set([editor]),
      provider.awareness
    );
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
    setConnectionStatus('reconnecting');

    const styleEl = document.createElement('style');
    styleEl.dataset.yjsCursors = roomId;
    document.head.appendChild(styleEl);
    styleElRef.current = styleEl;

    const handleAwarenessChange = (states, localClientId) => {
      const users = [];
      let css = '';

      states.forEach((state, clientId) => {
        if (!state?.user) return;
        const isSelf = clientId === localClientId;
        users.push({
          clientId,
          name: state.user.name,
          color: state.user.color || '#38bdf8',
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
      setCollaborators(users);
    };

    const provider = new SocketIOYjsProvider({
      roomId,
      user: { name: userName, color: userColor },
      onStatusChange: setConnectionStatus,
      onSynced: (synced) => {
        setIsSynced(synced);
        if (synced) attachBindingIfReady();
      },
      onLanguageChange: setLanguage,
      onTitleChange: setRoomTitle,
      onAwarenessChange: handleAwarenessChange,
      onError: setRoomError,
    });

    providerRef.current = provider;

    return () => {
      if (bindingRef.current) {
        bindingRef.current.destroy();
        bindingRef.current = null;
      }
      provider.destroy();
      providerRef.current = null;

      if (styleElRef.current) {
        styleElRef.current.remove();
        styleElRef.current = null;
      }
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, [roomId, userName, userColor, attachBindingIfReady]);

  useEffect(() => {
    if (isSynced) {
      attachBindingIfReady();
    }
  }, [isSynced, attachBindingIfReady]);

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setToastVisible(true);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToastVisible(false), 2200);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    providerRef.current?.changeLanguage(nextLang);
  };

  const handleCommitTitle = () => {
    const clean = draftTitle.trim();
    if (clean && clean !== roomTitle) {
      setRoomTitle(clean);
      providerRef.current?.changeTitle(clean);
    } else {
      setDraftTitle(roomTitle);
    }
  };

  const handleUsernameSubmit = (name) => {
    setUserName(setStoredUserName(name));
  };

  if (roomError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-center">
        <div className="max-w-md rounded-xl border border-slate-800 bg-slate-900 p-6 space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-slate-100">Unable to Open Room</h1>
          <p className="text-sm text-slate-400">{roomError}</p>
          <Link
            to="/"
            className="inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const status = STATUS_BADGE[connectionStatus] || STATUS_BADGE.offline;

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100 overflow-hidden">
      {!userName && <UsernameModal onSubmit={handleUsernameSubmit} />}

      {toastVisible && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-slate-900 px-3.5 py-2 text-xs font-medium text-emerald-300 shadow-xl">
          <Check className="h-4 w-4 text-emerald-400" />
          Invite link copied to clipboard!
        </div>
      )}

      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/95 px-4 py-2.5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/"
            className="flex items-center gap-2 text-indigo-400 hover:text-indigo-300 transition shrink-0"
            title="Back to Home"
          >
            <Code2 className="h-5 w-5" />
            <span className="hidden sm:inline text-sm font-bold tracking-tight text-slate-100">
              CodeCollab
            </span>
          </Link>

          <span className="text-slate-700">/</span>

          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={handleCommitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            aria-label="Room title"
            className="w-36 sm:w-52 truncate rounded border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-slate-100 outline-none transition hover:border-slate-700 focus:border-indigo-500 focus:bg-slate-800"
          />

          <button
            type="button"
            onClick={handleCopyInvite}
            className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-mono text-slate-300 transition hover:border-indigo-500/60 hover:text-white"
            title="Copy invite link"
          >
            <span>{roomId}</span>
            {toastVisible ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-400" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <LanguageSelector
            value={language}
            onChange={handleLanguageChange}
            disabled={connectionStatus !== 'connected'}
          />

          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'vs-dark' ? 'light' : 'vs-dark'))}
            className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600"
            title={`Switch to ${theme === 'vs-dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'vs-dark' ? (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-indigo-300" />
            )}
            <span className="hidden md:inline">{theme === 'vs-dark' ? 'Dark' : 'Light'}</span>
          </button>

          <div
            className={`flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs font-medium ${status.text}`}
          >
            <span className={`h-2 w-2 rounded-full ${status.dot}`} />
            {connectionStatus === 'connected' ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{status.label}</span>
          </div>

          <Link
            to="/"
            className="flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-300"
            title="Leave room"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </Link>
        </div>
      </header>

      {/* Workspace: Left Collaborators Sidebar + Main Editor Pane */}
      <div className="flex flex-1 min-h-0">
        <aside className="hidden sm:flex w-56 flex-col border-r border-slate-800 bg-slate-900/60 p-3 shrink-0">
          <div className="mb-3 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              Collaborators
            </span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-300">
              {collaborators.length}
            </span>
          </div>

          <ul className="space-y-2 overflow-y-auto">
            {collaborators.map((collab) => {
              const initials = (collab.name || '?').slice(0, 2).toUpperCase();
              return (
                <li
                  key={collab.clientId}
                  className="flex items-center gap-2.5 rounded-lg border border-slate-800/80 bg-slate-950/50 px-2.5 py-2"
                >
                  <div
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
                    style={{ backgroundColor: collab.color }}
                  >
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-200">
                      {collab.name}
                      {collab.isSelf && (
                        <span className="ml-1 text-[10px] text-slate-400">(You)</span>
                      )}
                    </p>
                    <p className="flex items-center gap-1 text-[10px] text-emerald-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Online
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>

        <main className="relative flex-1 min-w-0 min-h-0">
          {!isSynced && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs">
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-900 px-4 py-2.5 text-sm text-slate-300 shadow-lg">
                <span className="h-2.5 w-2.5 animate-ping rounded-full bg-indigo-400" />
                Syncing workspace...
              </div>
            </div>
          )}

          <Editor
            height="100%"
            language={language}
            theme={theme}
            onMount={handleEditorMount}
            options={{
              minimap: { enabled: true },
              fontSize: 14,
              fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
              wordWrap: 'on',
              automaticLayout: true,
              scrollBeyondLastLine: false,
              tabSize: 2,
              padding: { top: 14 },
              cursorSmoothCaretAnimation: 'on',
              smoothScrolling: true,
            }}
          />
        </main>
      </div>
    </div>
  );
}
