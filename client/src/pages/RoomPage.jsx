import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { useYjsCollaboration } from '../hooks/useYjsCollaboration';
import { RoomHeader } from '../components/RoomHeader';
import { CollaborativeEditor } from '../components/CollaborativeEditor';
import { UsernameModal } from '../components/UsernameModal';
import {
  getOrCreateUserColor,
  getStoredUserName,
  setStoredUserName,
} from '../utils/userIdentity';

export function RoomPage() {
  const { roomId } = useParams();
  const [userName, setUserName] = useState(() => getStoredUserName());
  const [userColor] = useState(() => getOrCreateUserColor());

  const {
    connectionStatus,
    isSynced,
    roomTitle,
    language,
    activeUsers,
    roomError,
    handleEditorMount,
    changeLanguage,
    changeTitle,
  } = useYjsCollaboration({
    roomId,
    userName,
    userColor,
  });

  const handleUsernameSubmit = (name) => {
    const clean = setStoredUserName(name);
    setUserName(clean);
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

  return (
    <div className="flex h-screen flex-col bg-slate-950 overflow-hidden">
      {!userName && <UsernameModal onSubmit={handleUsernameSubmit} />}

      <RoomHeader
        roomId={roomId}
        title={roomTitle}
        language={language}
        connectionStatus={connectionStatus}
        activeUsers={activeUsers}
        onLanguageChange={changeLanguage}
        onTitleChange={changeTitle}
      />

      <CollaborativeEditor
        language={language}
        isSynced={isSynced}
        onMount={handleEditorMount}
      />
    </div>
  );
}
