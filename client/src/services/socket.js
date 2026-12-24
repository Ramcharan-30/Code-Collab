import { io } from 'socket.io-client';
import { SERVER_URL } from '../config/env';

export function createSocketConnection() {
  return io(SERVER_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
  });
}
