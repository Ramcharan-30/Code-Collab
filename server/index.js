import http from 'http';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import roomRoutes from './routes/rooms.js';
import { registerYjsHandlers } from './socket/yjsHandler.js';

export function createApp() {
  const app = express();
  const server = http.createServer(app);

  const corsOptions = {
    origin(origin, callback) {
      if (!origin || env.clientOrigins.includes(origin) || env.clientOrigins.includes('*')) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  };

  app.use(cors(corsOptions));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      uptime: process.uptime(),
      dbState: mongoose.connection.readyState,
    });
  });

  app.use('/api/rooms', roomRoutes);

  const io = new Server(server, {
    cors: corsOptions,
    maxHttpBufferSize: 5e6,
  });

  const yjsEngine = registerYjsHandlers(io);

  return { app, server, io, yjsEngine };
}

// Start server when run directly (not imported by tests)
const isDirectRun =
  process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());

if (isDirectRun) {
  const { server, io, yjsEngine } = createApp();

  server.listen(env.port, () => {
    console.log(`[Server] Listening on port ${env.port} (${env.nodeEnv})`);
  });

  connectDatabase().catch((err) => {
    console.error('[Server] MongoDB connection failed:', err.message);
  });

  async function shutdown(signal) {
    console.log(`\n[Server] Received ${signal}. Flushing active rooms...`);
    await yjsEngine.flushAll();
    io.close();
    server.close(async () => {
      await mongoose.connection.close();
      console.log('[Server] Shutdown complete.');
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
