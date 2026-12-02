import type { CombatantStats, FlagState, GameMode, KillFeedEntry, RoomSummary, TeamId, Vec3, WeaponId } from './types';

export interface RemotePlayerSnapshot {
  id: string;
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
  kills: number;
  deaths: number;
  captures: number;
  score: number;
  weaponId: WeaponId;
}

export interface RoomStatePayload {
  roomId: string;
  roomName: string;
  mode: Exclude<GameMode, 'tutorial'>;
  maxPlayers: number;
  timeRemaining: number;
  teamScores: { saffron: number; emerald: number };
  flags: Record<'saffron' | 'emerald', FlagState>;
  players: RemotePlayerSnapshot[];
}

export interface NetworkCallbacks {
  onStatusChange?: (status: 'connecting' | 'connected' | 'disconnected' | 'error') => void;
  onRoomsList?: (rooms: RoomSummary[]) => void;
  onRoomJoined?: (playerId: string, state: RoomStatePayload) => void;
  onRoomState?: (state: RoomStatePayload) => void;
  onPlayerShot?: (data: { shooterId: string; weaponId: WeaponId; origin: Vec3; end: Vec3 }) => void;
  onPlayerDamaged?: (data: { victimId: string; shooterId: string; hp: number; armor: number; attackerPos: Vec3 }) => void;
  onKillEvent?: (entry: KillFeedEntry, teamScores: { saffron: number; emerald: number }) => void;
  onMatchOver?: (data: { winnerTeam: TeamId | null; winnerPlayerId: string | null; scoreboard: CombatantStats[]; teamScores: { saffron: number; emerald: number } }) => void;
  onPingUpdate?: (pingMs: number) => void;
  onServerBanner?: (text: string) => void;
  onError?: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: NetworkCallbacks = {};
  private reconnectTimer: number | null = null;
  private pingInterval: number | null = null;
  private lastPingSent = 0;
  private shouldReconnect = false;
  private myPlayerId: string | null = null;
  private activeRoomId: string | null = null;
  private lastPlayerName = 'Kolkata Striker';

  public setCallbacks(cb: NetworkCallbacks) {
    this.callbacks = cb;
  }

  public getPlayerId(): string | null {
    return this.myPlayerId;
  }

  public getRoomId(): string | null {
    return this.activeRoomId;
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public connect() {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.shouldReconnect = true;
    this.callbacks.onStatusChange?.('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.callbacks.onStatusChange?.('connected');
        this.requestRooms();
        this.startPingLoop();
        // Auto-rejoin room if reconnecting mid-match
        if (this.activeRoomId) {
          this.send({ type: 'room:join', roomId: this.activeRoomId, playerName: this.lastPlayerName });
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          this.handleMessage(msg);
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onerror = () => {
        this.callbacks.onStatusChange?.('error');
      };

      ws.onclose = () => {
        this.stopPingLoop();
        this.ws = null;
        this.callbacks.onStatusChange?.('disconnected');
        if (this.shouldReconnect) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 2500);
        }
      };
    } catch {
      this.callbacks.onStatusChange?.('error');
    }
  }

  public disconnect() {
    this.shouldReconnect = false;
    this.activeRoomId = null;
    this.myPlayerId = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopPingLoop();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  private startPingLoop() {
    this.stopPingLoop();
    this.pingInterval = window.setInterval(() => {
      if (this.isConnected()) {
        this.lastPingSent = performance.now();
        this.send({ type: 'ping' });
      }
    }, 3000);
  }

  private stopPingLoop() {
    if (this.pingInterval !== null) {
      window.clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public requestRooms() {
    this.send({ type: 'rooms:list' });
  }

  public createRoom(name: string, mode: Exclude<GameMode, 'tutorial'>, maxPlayers: number, playerName: string) {
    this.lastPlayerName = playerName;
    this.send({ type: 'room:create', name, mode, maxPlayers, playerName });
  }

  public joinRoom(roomId: string, playerName: string) {
    this.lastPlayerName = playerName;
    this.send({ type: 'room:join', roomId, playerName });
  }

  public quickMatch(mode: Exclude<GameMode, 'tutorial'>, playerName: string) {
    this.lastPlayerName = playerName;
    this.send({ type: 'room:quickmatch', mode, playerName });
  }

  public leaveRoom() {
    this.activeRoomId = null;
    this.send({ type: 'room:leave' });
  }

  public sendMove(x: number, y: number, z: number, yaw: number, weaponId: WeaponId) {
    this.send({ type: 'player:move', x, y, z, yaw, weaponId });
  }

  public sendShoot(payload: {
    weaponId: WeaponId;
    origin: Vec3;
    end: Vec3;
    hitPlayerId: string | null;
    headshot: boolean;
    distance: number;
  }) {
    this.send({ type: 'player:shoot', ...payload });
  }

  private handleMessage(msg: Record<string, unknown>) {
    switch (msg.type) {
      case 'pong': {
        const ping = Math.max(1, Math.round(performance.now() - this.lastPingSent));
        this.callbacks.onPingUpdate?.(ping);
        break;
      }
      case 'rooms:list': {
        this.callbacks.onRoomsList?.((msg.rooms as RoomSummary[]) || []);
        break;
      }
      case 'room:joined': {
        const state = msg.state as RoomStatePayload;
        this.myPlayerId = String(msg.playerId);
        this.activeRoomId = state.roomId;
        this.callbacks.onRoomJoined?.(this.myPlayerId, state);
        break;
      }
      case 'room:state': {
        this.callbacks.onRoomState?.(msg.state as RoomStatePayload);
        break;
      }
      case 'combat:shot': {
        this.callbacks.onPlayerShot?.(msg as unknown as { shooterId: string; weaponId: WeaponId; origin: Vec3; end: Vec3 });
        break;
      }
      case 'combat:damaged': {
        this.callbacks.onPlayerDamaged?.(
          msg as unknown as { victimId: string; shooterId: string; hp: number; armor: number; attackerPos: Vec3 },
        );
        break;
      }
      case 'combat:kill': {
        this.callbacks.onKillEvent?.(
          msg.entry as KillFeedEntry,
          msg.teamScores as { saffron: number; emerald: number },
        );
        break;
      }
      case 'banner': {
        this.callbacks.onServerBanner?.(String(msg.text || ''));
        break;
      }
      case 'match:over': {
        this.callbacks.onMatchOver?.(
          msg as unknown as {
            winnerTeam: TeamId | null;
            winnerPlayerId: string | null;
            scoreboard: CombatantStats[];
            teamScores: { saffron: number; emerald: number };
          },
        );
        break;
      }
      case 'error': {
        this.callbacks.onError?.(String(msg.message || 'Server error'));
        break;
      }
    }
  }
}

export const multiplayerClient = new MultiplayerClient();
