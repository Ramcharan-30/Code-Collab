export const SERVER_URL = (
  import.meta.env.VITE_BACKEND_URL ||
  import.meta.env.VITE_SERVER_URL ||
  'http://localhost:5000'
).replace(/\/+$/, '');
