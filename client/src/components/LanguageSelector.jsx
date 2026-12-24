import { SUPPORTED_LANGUAGES } from '../config/languages';

export function LanguageSelector({ value, onChange, disabled = false }) {
  return (
    <select
      aria-label="Editor language"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 outline-none transition hover:border-slate-600 focus:border-indigo-500 disabled:opacity-50"
    >
      {SUPPORTED_LANGUAGES.map((lang) => (
        <option key={lang.id} value={lang.id}>
          {lang.label}
        </option>
      ))}
    </select>
  );
}
