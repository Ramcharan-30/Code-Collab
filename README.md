# CodeCollab — Real-Time Collaborative Code Editor

A full-stack multiplayer code editor built with **React (Vite)**, **Monaco Editor**, **Yjs (CRDT)**, **Socket.IO**, **Express**, and **MongoDB**.

## Features
- **Conflict-Free Real-Time Editing:** Powered by Yjs CRDTs (`yjs` + `y-monaco`).
- **Live Remote Cursors & Selections:** Real-time presence and colored cursor badges via `y-protocols/awareness`.
- **Single-Port Backend:** Express REST API and Socket.IO share a single HTTP server for straightforward deployment on Render or Railway.
- **Debounced Persistence:** Room state is persisted as binary Yjs snapshots (`Buffer`) in MongoDB, with immediate flush when the last user leaves or on server shutdown.

## Local Development

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```

2. **Configure environment variables:**
   - Copy `server/.env.example` to `server/.env` and set `MONGODB_URI`, `PORT`, and `CLIENT_URL`.
   - Copy `client/.env.example` to `client/.env.local` and set `VITE_BACKEND_URL`.

3. **Run both server and client:**
   ```bash
   npm run dev
   ```
   - Client: `http://localhost:5173`
   - Server: `http://localhost:5000`

## Deployment
- **Frontend (Vercel):** Set Root Directory to `client`, Build Command to `npm run build`, Output Directory to `dist`, and add `VITE_BACKEND_URL`.
- **Backend (Render / Railway):** Set Root Directory to `server`, Start Command to `npm start`, and configure `MONGODB_URI`, `CLIENT_URL`, `NODE_ENV=production`, and `PERSIST_DEBOUNCE_MS=2000`.
