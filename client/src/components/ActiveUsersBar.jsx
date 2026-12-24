export function ActiveUsersBar({ users }) {
  if (!users.length) return null;

  return (
    <div className="flex items-center gap-1.5" title="Active collaborators">
      <div className="flex -space-x-2">
        {users.slice(0, 6).map((user) => {
          const initials = (user.name || '?').slice(0, 2).toUpperCase();
          return (
            <div
              key={user.clientId}
              title={`${user.name}${user.isSelf ? ' (You)' : ''}`}
              className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-slate-900 text-[11px] font-bold text-slate-950 shadow-sm"
              style={{ backgroundColor: user.color || '#38bdf8' }}
            >
              {initials}
            </div>
          );
        })}
      </div>
      {users.length > 6 && (
        <span className="text-xs text-slate-400">+{users.length - 6}</span>
      )}
    </div>
  );
}
