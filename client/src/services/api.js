import { SERVER_URL } from '../config/env';

export async function createRoom({ title, language }) {
  const res = await fetch(`${SERVER_URL}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, language }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to create room');
  }

  return res.json();
}

export async function fetchRoom(roomId) {
  const res = await fetch(`${SERVER_URL}/api/rooms/${encodeURIComponent(roomId)}`);
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to load room');
  }
  return res.json();
}
