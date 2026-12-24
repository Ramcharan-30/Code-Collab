import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Code2, Copy, LogOut, Wifi, WifiOff } from 'lucide-react';
import { LanguageSelector } from './LanguageSelector';
import { ActiveUsersBar } from './ActiveUsersBar';

const STATUS_STYLES = {
  connected: { label: 'Live', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  connecting: { label: 'Connecting', dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300' },
  reconnecting: { label: 'Reconnecting', dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300' },
  disconnected: { label: 'Offline', dot: 'bg-rose-500', text: 'text-rose-300' },
};

export function RoomHeader({
  roomId,
  title,
  language,
  connectionStatus,
  activeUsers,
  onLanguageChange,
  onTitleChange,
}) {
  const [copied, setCopied] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);

  useEffect(() => {
    setDraftTitle(title);
  }, [title]);

  const status = STATUS_STYLES[connectionStatus] || STATUS_STYLES.disconnected;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const commitTitle = () => {
    if (draftTitle.trim() && draftTitle.trim() !== title) {
      onTitleChange(draftTitle);
    } else {
      setDraftTitle(title);
    }
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/95 px-4 py-2.5">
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
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          aria-label="Room title"
          className="w-40 sm:w-56 truncate rounded border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-slate-100 outline-none transition hover:border-slate-700 focus:border-indigo-500 focus:bg-slate-800"
        />

        <button
          type="button"
          onClick={handleCopyLink}
          className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-mono text-slate-300 transition hover:border-slate-600 hover:text-white"
          title="Copy shareable room link"
        >
          <span>{roomId}</span>
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>
      </div>

      <div className="flex items-center gap-3">
        <ActiveUsersBar users={activeUsers} />

        <LanguageSelector
          value={language}
          onChange={onLanguageChange}
          disabled={connectionStatus !== 'connected'}
        />

        <div
          className={`flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/60 px-2.5 py-1 text-xs font-medium ${status.text}`}
        >
          <span className={`h-2 w-2 rounded-full ${status.dot}`} />
          {connectionStatus === 'connected' ? (
            <Wifi className="h-3.5 w-3.5" />
          ) : (
            <WifiOff className="h-3.5 w-3.5" />
          )}
          <span className="hidden md:inline">{status.label}</span>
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
  );
}
