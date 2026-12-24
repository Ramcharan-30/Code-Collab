export const SUPPORTED_LANGUAGES = [
  'javascript',
  'typescript',
  'python',
  'cpp',
  'java',
  'html',
  'css',
  'json',
  'markdown',
  'sql',
  'rust',
  'go',
];

export function isSupportedLanguage(language) {
  return SUPPORTED_LANGUAGES.includes(language);
}
