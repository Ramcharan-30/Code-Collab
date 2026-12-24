const CURSOR_COLORS = [
  '#38bdf8', // sky
  '#34d399', // emerald
  '#f472b6', // pink
  '#fbbf24', // amber
  '#a78bfa', // violet
  '#fb7185', // rose
  '#2dd4bf', // teal
  '#fb923c', // orange
];

const NAME_KEY = 'codecollab_username';
const COLOR_KEY = 'codecollab_color';

export function getStoredUserName() {
  return sessionStorage.getItem(NAME_KEY) || '';
}

export function setStoredUserName(name) {
  const clean = name.trim().slice(0, 32);
  sessionStorage.setItem(NAME_KEY, clean);
  return clean;
}

export function getOrCreateUserColor() {
  let color = sessionStorage.getItem(COLOR_KEY);
  if (!color) {
    color = CURSOR_COLORS[Math.floor(Math.random() * CURSOR_COLORS.length)];
    sessionStorage.setItem(COLOR_KEY, color);
  }
  return color;
}
