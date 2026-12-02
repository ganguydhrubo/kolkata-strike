import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ARENA_BOUND = 53.4;
const MAX_SPEED_PER_SEC = 24.5;

type GameMode = 'ffa' | 'tdm' | 'ctf';
type TeamId = 'saffron' | 'emerald' | 'none';
type WeaponId = 'agni7' | 'banga9' | 'hooghly' | 'dakshina12' | 'shakti45';

interface WeaponServerMeta {
  name: string;
  damage: number;
  headMult: number;
  minIntervalMs: number;
  range: number;
  falloffStart: number;
  pellets: number;
}

const WEAPON_META: Record<WeaponId, WeaponServerMeta> = {
  agni7: { name: 'Agni-7 Rifle', damage: 27, headMult: 1.75, minIntervalMs: 85, range: 115, falloffStart: 42, pellets: 1 },
  banga9: { name: 'Banga-9 SMG', damage: 19, headMult: 1.6, minIntervalMs: 58, range: 68, falloffStart: 22, pellets: 1 },
  hooghly: { name: 'Hooghly Longshot', damage: 94, headMult: 1.85, minIntervalMs: 950, range: 180, falloffStart: 120, pellets: 1 },
  dakshina12: { name: 'Dakshina-12', damage: 15, headMult: 1.45, minIntervalMs: 700, range: 34, falloffStart: 11, pellets: 8 },
  shakti45: { name: 'Shakti-45', damage: 31, headMult: 1.8, minIntervalMs: 145, range: 75, falloffStart: 28, pellets: 1 },
};

const SPAWNS: Array<{ x: number; y: number; z: number; yaw: number; team: TeamId }> = [
  { x: 0, y: 0, z: 16, yaw: 0, team: 'none' },
  { x: -39, y: 0, z: 24, yaw: -1.1, team: 'saffron' },
  { x: -38, y: 0, z: -10, yaw: -1.5, team: 'saffron' },
  { x: -24, y: 0, z: 36, yaw: -0.4, team: 'saffron' },
  { x: 39, y: 0, z: 24, yaw: 1.1, team: 'emerald' },
  { x: 38, y: 0, z: -10, yaw: 1.5, team: 'emerald' },
  { x: 24, y: 0, z: 36, yaw: 0.4, team: 'emerald' },
  { x: 0, y: 4.2, z: -35, yaw: Math.PI, team: 'none' },
];

const FLAG_HOME = {
  saffron: { x: -38, y: 0, z: 2 },
  emerald: { x: 38, y: 0, z: 2 },
};

interface ServerPlayer {
  id: string;
  ws: WebSocket;
  name: string;
  team: TeamId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  alive: boolean;
  respawnAt: number;
  kills: number;
  deaths: number;
  captures: number;
  score: number;
  weaponId: WeaponId;
  lastMoveAt: number;
  lastShotAt: number;
}

interface ServerFlag {
  team: 'saffron' | 'emerald';
  position: { x: number; y: number; z: number };
  homePosition: { x: number; y: number; z: number };
  carrierId: string | null;
  droppedTimer: number;
  atBase: boolean;
}

interface GameRoom {
  id: string;
  name: string;
  mode: GameMode;
  maxPlayers: number;
  timeRemaining: number;
  teamScores: { saffron: number; emerald: number };
  flags: Record<'saffron' | 'emerald', ServerFlag>;
  players: Map<string, ServerPlayer>;
  finished: boolean;
  createdAt: number;
}

const rooms = new Map<string, GameRoom>();
const socketToRoom = new Map<WebSocket, { roomId: string; playerId: string }>();
let idCounter = 1;

function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${idCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

function createFlags(): Record<'saffron' | 'emerald', ServerFlag> {
  return {
    saffron: {
      team: 'saffron',
      position: { ...FLAG_HOME.saffron },
      homePosition: { ...FLAG_HOME.saffron },
      carrierId: null,
      droppedTimer: 0,
      atBase: true,
    },
    emerald: {
      team: 'emerald',
      position: { ...FLAG_HOME.emerald },
      homePosition: { ...FLAG_HOME.emerald },
      carrierId: null,
      droppedTimer: 0,
      atBase: true,
    },
  };
}

function createRoomRecord(name: string, mode: GameMode, maxPlayers: number): GameRoom {
  const id = nextId('room');
  const cleanName = name.trim().slice(0, 28) || 'Kolkata Arena';
  const clampedMax = Math.max(2, Math.min(12, Math.round(maxPlayers || 8)));
  const duration = mode === 'ctf' ? 240 : mode === 'tdm' ? 210 : 180;
  const room: GameRoom = {
    id,
    name: cleanName,
    mode,
    maxPlayers: clampedMax,
    timeRemaining: duration,
    teamScores: { saffron: 0, emerald: 0 },
    flags: createFlags(),
    players: new Map(),
    finished: false,
    createdAt: Date.now(),
  };
  rooms.set(id, room);
  return room;
}

function pickSpawn(team: TeamId) {
  const matching = SPAWNS.filter((s) => (team === 'none' ? true : s.team === team));
  const pool = matching.length > 0 ? matching : SPAWNS;
  return pool[Math.floor(Math.random() * pool.length)];
}

function serializeRoomState(room: GameRoom) {
  return {
    roomId: room.id,
    roomName: room.name,
    mode: room.mode,
    maxPlayers: room.maxPlayers,
    timeRemaining: Math.max(0, Math.round(room.timeRemaining)),
    teamScores: room.teamScores,
    flags: room.flags,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      hp: p.hp,
      maxHp: p.maxHp,
      armor: p.armor,
      maxArmor: p.maxArmor,
      alive: p.alive,
      kills: p.kills,
      deaths: p.deaths,
      captures: p.captures,
      score: p.score,
      weaponId: p.weaponId,
    })),
  };
}

function broadcast(room: GameRoom, payload: Record<string, unknown>, excludeId?: string) {
  const raw = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(raw);
    }
  }
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getRoomSummaries() {
  return Array.from(rooms.values()).map((r) => ({
    id: r.id,
    name: r.name,
    mode: r.mode,
    playerCount: r.players.size,
    maxPlayers: r.maxPlayers,
    inProgress: r.players.size > 0 && !r.finished,
  }));
}

function removePlayerFromCurrentRoom(ws: WebSocket) {
  const membership = socketToRoom.get(ws);
  if (!membership) return;
  socketToRoom.delete(ws);

  const room = rooms.get(membership.roomId);
  if (!room) return;

  const leaving = room.players.get(membership.playerId);
  if (leaving) {
    // Drop any carried flag
    for (const f of [room.flags.saffron, room.flags.emerald]) {
      if (f.carrierId === leaving.id) {
        f.carrierId = null;
        f.position = { x: leaving.x, y: 0, z: leaving.z };
        f.droppedTimer = 15;
      }
    }
  }

  room.players.delete(membership.playerId);
  if (room.players.size === 0) {
    rooms.delete(room.id);
  } else {
    broadcast(room, { type: 'room:state', state: serializeRoomState(room) });
  }
}

function joinRoom(ws: WebSocket, room: GameRoom, rawPlayerName: string) {
  removePlayerFromCurrentRoom(ws);

  if (room.players.size >= room.maxPlayers) {
    sendJson(ws, { type: 'error', message: 'Room is full.' });
    return;
  }

  let team: TeamId = 'none';
  if (room.mode === 'tdm' || room.mode === 'ctf') {
    let saf = 0;
    let eme = 0;
    for (const p of room.players.values()) {
      if (p.team === 'saffron') saf++;
      else if (p.team === 'emerald') eme++;
    }
    team = saf <= eme ? 'saffron' : 'emerald';
  }

  const spawn = pickSpawn(team);
  const playerId = nextId('pl');
  const cleanName = String(rawPlayerName || 'Kolkata Striker').trim().slice(0, 18) || 'Kolkata Striker';

  const player: ServerPlayer = {
    id: playerId,
    ws,
    name: cleanName,
    team,
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    yaw: spawn.yaw,
    hp: 100,
    maxHp: 100,
    armor: 50,
    maxArmor: 50,
    alive: true,
    respawnAt: 0,
    kills: 0,
    deaths: 0,
    captures: 0,
    score: 0,
    weaponId: 'agni7',
    lastMoveAt: Date.now(),
    lastShotAt: 0,
  };

  room.players.set(playerId, player);
  socketToRoom.set(ws, { roomId: room.id, playerId });

  const state = serializeRoomState(room);
  sendJson(ws, { type: 'room:joined', playerId, state });
  broadcast(room, { type: 'room:state', state }, playerId);
}

function finishRoomMatch(room: GameRoom, winnerTeam: TeamId | null, winnerPlayerId: string | null) {
  if (room.finished) return;
  room.finished = true;
  const scoreboard = Array.from(room.players.values())
    .map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team,
      isBot: false,
      kills: p.kills,
      deaths: p.deaths,
      captures: p.captures,
      score: p.score,
      hp: p.hp,
      maxHp: p.maxHp,
      armor: p.armor,
      maxArmor: p.maxArmor,
      alive: p.alive,
      weaponId: p.weaponId,
    }))
    .sort((a, b) => b.score - a.score || b.kills - a.kills || a.deaths - b.deaths);

  broadcast(room, {
    type: 'match:over',
    winnerTeam,
    winnerPlayerId,
    scoreboard,
    teamScores: room.teamScores,
  });
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Health & room discovery REST endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', activeRooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (msg.type === 'rooms:list') {
        sendJson(ws, { type: 'rooms:list', rooms: getRoomSummaries() });
        return;
      }

      if (msg.type === 'room:create') {
        const mode: GameMode = msg.mode === 'tdm' || msg.mode === 'ctf' ? msg.mode : 'ffa';
        const room = createRoomRecord(String(msg.name || 'Howrah Skirmish'), mode, Number(msg.maxPlayers || 8));
        joinRoom(ws, room, String(msg.playerName || 'Kolkata Striker'));
        return;
      }

      if (msg.type === 'room:join') {
        const room = rooms.get(String(msg.roomId || ''));
        if (!room) {
          sendJson(ws, { type: 'error', message: 'Room no longer exists.' });
          return;
        }
        joinRoom(ws, room, String(msg.playerName || 'Kolkata Striker'));
        return;
      }

      if (msg.type === 'room:quickmatch') {
        const mode: GameMode = msg.mode === 'tdm' || msg.mode === 'ctf' ? msg.mode : 'ffa';
        let target = Array.from(rooms.values()).find(
          (r) => r.mode === mode && !r.finished && r.players.size < r.maxPlayers,
        );
        if (!target) {
          const title = mode === 'ctf' ? 'Maidan Flag Clash' : mode === 'tdm' ? 'Kolkata Squad Arena' : 'Howrah Street FFA';
          target = createRoomRecord(title, mode, 8);
        }
        joinRoom(ws, target, String(msg.playerName || 'Kolkata Striker'));
        return;
      }

      if (msg.type === 'room:leave') {
        removePlayerFromCurrentRoom(ws);
        return;
      }

      const membership = socketToRoom.get(ws);
      if (!membership) return;
      const room = rooms.get(membership.roomId);
      if (!room || room.finished) return;
      const player = room.players.get(membership.playerId);
      if (!player) return;

      if (msg.type === 'player:move') {
        if (!player.alive) return;
        const now = Date.now();
        const dtSec = Math.max(0.02, Math.min(0.5, (now - player.lastMoveAt) / 1000));
        player.lastMoveAt = now;

        const nx = Number(msg.x);
        const ny = Number(msg.y);
        const nz = Number(msg.z);
        const nyaw = Number(msg.yaw);
        if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) return;

        // Server-side anti-cheat speed clamp
        const dx = nx - player.x;
        const dz = nz - player.z;
        const dist = Math.hypot(dx, dz);
        const maxDist = MAX_SPEED_PER_SEC * dtSec + 1.1;
        let cx = Math.max(-ARENA_BOUND, Math.min(ARENA_BOUND, nx));
        let cz = Math.max(-ARENA_BOUND, Math.min(ARENA_BOUND, nz));
        if (dist > maxDist) {
          const s = maxDist / dist;
          cx = player.x + dx * s;
          cz = player.z + dz * s;
        }
        player.x = cx;
        player.y = Math.max(0, Math.min(18, ny));
        player.z = cz;
        if (Number.isFinite(nyaw)) player.yaw = nyaw;

        const wId = String(msg.weaponId || 'agni7') as WeaponId;
        if (WEAPON_META[wId]) player.weaponId = wId;
        return;
      }

      if (msg.type === 'player:shoot') {
        if (!player.alive) return;
        const wId = String(msg.weaponId || 'agni7') as WeaponId;
        const meta = WEAPON_META[wId];
        if (!meta) return;

        // Anti-cheat fire rate validation
        const now = Date.now();
        if (now - player.lastShotAt < meta.minIntervalMs * 0.85) return;
        player.lastShotAt = now;

        broadcast(
          room,
          {
            type: 'combat:shot',
            shooterId: player.id,
            weaponId: wId,
            origin: msg.origin,
            end: msg.end,
          },
          player.id,
        );

        const hitId = msg.hitPlayerId ? String(msg.hitPlayerId) : null;
        if (!hitId || hitId === player.id) return;
        const victim = room.players.get(hitId);
        if (!victim || !victim.alive) return;

        // Friendly fire check
        if ((room.mode === 'tdm' || room.mode === 'ctf') && player.team === victim.team && player.team !== 'none') {
          return;
        }

        const distance = Math.hypot(victim.x - player.x, victim.z - player.z);
        if (distance > meta.range + 4) return;

        const isHeadshot = Boolean(msg.headshot);
        let falloff = 1;
        if (distance > meta.falloffStart) {
          const t = Math.min(1, (distance - meta.falloffStart) / Math.max(1, meta.range - meta.falloffStart));
          falloff = 1 - t * 0.48;
        }
        const rawDamage = Math.max(
          1,
          Math.round(meta.damage * (wId === 'dakshina12' ? 3.2 : 1) * falloff * (isHeadshot ? meta.headMult : 1)),
        );

        const absorb = Math.min(victim.armor, Math.round(rawDamage * 0.55));
        victim.armor = Math.max(0, victim.armor - absorb);
        victim.hp = Math.max(0, victim.hp - Math.max(1, rawDamage - absorb));

        broadcast(room, {
          type: 'combat:damaged',
          victimId: victim.id,
          shooterId: player.id,
          hp: victim.hp,
          armor: victim.armor,
          attackerPos: { x: player.x, y: player.y, z: player.z },
        });

        if (victim.hp <= 0) {
          victim.alive = false;
          victim.deaths += 1;
          victim.respawnAt = now + 3000;

          // Drop carried flag on death
          for (const f of [room.flags.saffron, room.flags.emerald]) {
            if (f.carrierId === victim.id) {
              f.carrierId = null;
              f.position = { x: victim.x, y: 0, z: victim.z };
              f.droppedTimer = 15;
            }
          }

          player.kills += 1;
          player.score += isHeadshot ? 125 : 100;
          if (room.mode === 'tdm' && (player.team === 'saffron' || player.team === 'emerald')) {
            room.teamScores[player.team] += 1;
          }

          broadcast(room, {
            type: 'combat:kill',
            entry: {
              id: nextId('kf'),
              killerName: player.name,
              killerTeam: player.team,
              victimName: victim.name,
              victimTeam: victim.team,
              weaponName: meta.name,
              headshot: isHeadshot,
              timestamp: now,
            },
            teamScores: room.teamScores,
          });

          // Check kill-limit victory
          if (room.mode === 'ffa' && player.kills >= 15) {
            finishRoomMatch(room, null, player.id);
          } else if (room.mode === 'tdm' && (room.teamScores.saffron >= 25 || room.teamScores.emerald >= 25)) {
            finishRoomMatch(room, room.teamScores.saffron >= 25 ? 'saffron' : 'emerald', null);
          }
        }
      }
    });

    ws.on('close', () => {
      removePlayerFromCurrentRoom(ws);
    });
  });

  // Authoritative 10Hz room simulation tick (respawns, timers, CTF flags, state sync)
  setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.players.size === 0 || room.finished) continue;

      room.timeRemaining = Math.max(0, room.timeRemaining - 0.1);

      // Process respawns
      for (const p of room.players.values()) {
        if (!p.alive && now >= p.respawnAt) {
          const sp = pickSpawn(p.team);
          p.alive = true;
          p.hp = p.maxHp;
          p.armor = p.maxArmor;
          p.x = sp.x;
          p.y = sp.y;
          p.z = sp.z;
          p.yaw = sp.yaw;
        }
      }

      // Process CTF flag positions & captures
      if (room.mode === 'ctf') {
        for (const f of [room.flags.saffron, room.flags.emerald]) {
          if (f.carrierId) {
            const carrier = room.players.get(f.carrierId);
            if (carrier && carrier.alive) {
              f.position = { x: carrier.x, y: carrier.y, z: carrier.z };
            } else {
              f.carrierId = null;
              f.droppedTimer = 15;
            }
          } else if (!f.atBase) {
            f.droppedTimer -= 0.1;
            if (f.droppedTimer <= 0) {
              f.position = { ...f.homePosition };
              f.atBase = true;
              f.droppedTimer = 0;
            }
          }
        }

        for (const p of room.players.values()) {
          if (!p.alive || (p.team !== 'saffron' && p.team !== 'emerald')) continue;
          const enemyTeam = p.team === 'saffron' ? 'emerald' : 'saffron';
          const ownFlag = room.flags[p.team];
          const enemyFlag = room.flags[enemyTeam];

          if (!ownFlag.atBase && !ownFlag.carrierId) {
            if (Math.hypot(p.x - ownFlag.position.x, p.z - ownFlag.position.z) < 2.5) {
              ownFlag.position = { ...ownFlag.homePosition };
              ownFlag.atBase = true;
              broadcast(room, { type: 'banner', text: `${p.name} returned the ${p.team} flag!` });
            }
          }
          if (!enemyFlag.carrierId && Math.hypot(p.x - enemyFlag.position.x, p.z - enemyFlag.position.z) < 2.5) {
            enemyFlag.carrierId = p.id;
            enemyFlag.atBase = false;
            broadcast(room, { type: 'banner', text: `${p.name} captured the ${enemyTeam} flag!` });
          }
          if (enemyFlag.carrierId === p.id && ownFlag.atBase) {
            if (Math.hypot(p.x - ownFlag.homePosition.x, p.z - ownFlag.homePosition.z) < 2.8) {
              enemyFlag.carrierId = null;
              enemyFlag.position = { ...enemyFlag.homePosition };
              enemyFlag.atBase = true;
              room.teamScores[p.team] += 1;
              p.captures += 1;
              p.score += 250;
              broadcast(room, { type: 'banner', text: `${p.name} SCORED for ${p.team.toUpperCase()}!` });
              if (room.teamScores[p.team] >= 3) {
                finishRoomMatch(room, p.team, null);
              }
            }
          }
        }
      }

      if (room.timeRemaining <= 0) {
        if (room.mode === 'ffa') {
          const sorted = Array.from(room.players.values()).sort((a, b) => b.kills - a.kills || b.score - a.score);
          finishRoomMatch(room, null, sorted[0]?.id || null);
        } else {
          const winner: TeamId =
            room.teamScores.saffron > room.teamScores.emerald
              ? 'saffron'
              : room.teamScores.emerald > room.teamScores.saffron
                ? 'emerald'
                : 'none';
          finishRoomMatch(room, winner, null);
        }
      } else {
        broadcast(room, { type: 'room:state', state: serializeRoomState(room) });
      }
    }
  }, 100);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[Kolkata Strike] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Kolkata Strike server:', err);
  process.exit(1);
});
