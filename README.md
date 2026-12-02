# কলকাতা স্ট্রাইক — Kolkata Strike

**The Streets of Kolkata. The Battlefield of India.**
**Built by Dhrubo AI**

A lightweight, fast-paced Indian browser-based 3D multiplayer FPS built with Three.js, React, TypeScript, Express, WebSockets (`ws`), and Web Audio API.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. The dev server runs Express + WebSocket multiplayer (`/ws`) alongside Vite middleware on port `3000`.

### Running Unit Tests

```bash
npx --yes tsx --test src/game/rules.test.ts src/game/physics.test.ts
```

## Production Build & Deployment

```bash
npm run build
NODE_ENV=production PORT=3000 npm start
```

Deploy on any Node.js host (Cloud Run, Render, Fly.io, Railway, or VPS) with WebSocket upgrade support on port `3000` (or the configured `PORT` environment variable).
