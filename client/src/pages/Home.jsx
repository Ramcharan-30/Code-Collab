import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Code2, Plus, Sparkles } from 'lucide-react';
import { createRoom, fetchRoom } from '../services/api';
import { SUPPORTED_LANGUAGES } from '../config/languages';
import {
  getOrCreateUserColor,
  getStoredUserName,
  setStoredUserName,
} from '../utils/userIdentity';

function extractRoomId(input) {
  const trimmed = input.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    const parts = url.pathname.split('/').filter(Boolean);
    return parts[parts.length - 1] || '';
  } catch {
    return trimmed.replace(/^\/+room\/+/, '').split('/')[0];
  }
}

export function Home() {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState(() => getStoredUserName());
  const [userColor] = useState(() => getOrCreateUserColor());
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState('javascript');
  const [joinInput, setJoinInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const persistIdentity = () => {
    const clean = displayName.trim();
    if (!clean) {
      setError('Please enter your display name first.');
      return null;
    }
    setStoredUserName(clean);
    getOrCreateUserColor();
    return clean;
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    if (!persistIdentity()) return;

    setLoading(true);
    try {
      const room = await createRoom({
        title: title.trim() || 'Untitled Session',
        language,
      });
      navigate(`/room/${room.roomId}`);
    } catch (err) {
      setError(err.message || 'Could not create room');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    setError('');
    if (!persistIdentity()) return;

    const roomId = extractRoomId(joinInput);
    if (!roomId) {
      setError('Enter a valid Room ID or shareable link.');
      return;
    }

    setLoading(true);
    try {
      const room = await fetchRoom(roomId);
      if (!room) {
        setError(`Room "${roomId}" was not found.`);
        return;
      }
      navigate(`/room/${room.roomId}`);
    } catch (err) {
      setError(err.message || 'Could not join room');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-3xl space-y-8">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            CRDT-Powered Real-Time Collaboration
          </div>
          <div className="flex items-center justify-center gap-3">
            <Code2 className="h-9 w-9 text-indigo-400" />
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">CodeCollab</h1>
          </div>
          <p className="text-sm sm:text-base text-slate-400 max-w-xl mx-auto">
            Spin up an instant multiplayer code editor with live cursors, conflict-free Yjs sync,
            and persistent MongoDB sessions.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
              Your Display Name
            </label>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              Cursor color
              <span
                className="inline-block h-3 w-3 rounded-full border border-slate-700"
                style={{ backgroundColor: userColor }}
              />
            </span>
          </div>
          <input
            type="text"
            maxLength={32}
            placeholder="e.g. Alex"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
            {error}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          <form
            onSubmit={handleCreate}
            className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-6 space-y-4"
          >
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Create a New Room</h2>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Session Title</label>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="Untitled Session"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.id} value={lang.id}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Create &amp; Join
            </button>
          </form>

          <form
            onSubmit={handleJoin}
            className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-6 space-y-4"
          >
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Join Existing Room</h2>
              <p className="text-xs text-slate-400">
                Paste a Room ID or full invite URL shared by a teammate.
              </p>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Room ID or URL</label>
                <input
                  type="text"
                  placeholder="e.g. V1StGXR8_Z"
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-slate-600 hover:bg-slate-700 disabled:opacity-50"
            >
              Join Room
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
