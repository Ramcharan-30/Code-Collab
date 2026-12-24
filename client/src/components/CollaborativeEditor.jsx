import Editor from '@monaco-editor/react';

export function CollaborativeEditor({ language, isSynced, onMount }) {
  return (
    <div className="relative flex-1 min-h-0 bg-slate-950">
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
        theme="vs-dark"
        onMount={onMount}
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
    </div>
  );
}
