import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (raw) =>
  (raw || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

export const env = {
  port: Number(process.env.PORT) || 5000,
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/code-collab',
  clientOrigins: parseOrigins(process.env.CLIENT_URL || process.env.CLIENT_ORIGIN),
  nodeEnv: process.env.NODE_ENV || 'development',
  persistDebounceMs: Number(process.env.PERSIST_DEBOUNCE_MS) || 2000,
};
