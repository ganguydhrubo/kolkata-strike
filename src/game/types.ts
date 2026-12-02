export type GameMode = 'ffa' | 'tdm' | 'ctf' | 'tutorial';

export type TeamId = 'saffron' | 'emerald' | 'none';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type WeaponId = 'agni7' | 'banga9' | 'hooghly' | 'dakshina12' | 'shakti45';

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export type BotArchetype = 'rusher' | 'tactician' | 'marksman';

export type GamePhase = 'loading' | 'title' | 'playing' | 'paused' | 'gameover';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag?: 'building' | 'rooftop' | 'taxi' | 'tram' | 'bridge' | 'stall' | 'cover' | 'boundary';
}

export interface RampBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  lowY: number;
  highY: number;
  /** Direction along which elevation rises from lowY to highY */
  axis: 'x+' | 'x-' | 'z+' | 'z-';
}

export interface WeaponSpec {
  id: WeaponId;
  slot: 1 | 2 | 3 | 4 | 5;
  name: string;
  bengaliName: string;
  category: 'Assault Rifle' | 'SMG' | 'Sniper Rifle' | 'Shotgun' | 'Pistol';
  roleClue: string;
  damage: number;
  headshotMultiplier: number;
  fireRateRpm: number;
  automatic: boolean;
  magSize: number;
  reserveMax: number;
  reloadTime: number;
  recoilPitch: number;
  recoilYaw: number;
  spreadHip: number;
  spreadAds: number;
  pellets: number;
  range: number;
  falloffStart: number;
  adsFov: number;
  moveSpeedMultiplier: number;
  accentColor: string;
}

export interface WeaponRuntimeState {
  id: WeaponId;
  ammoInMag: number;
  ammoReserve: number;
}

export interface CombatantStats {
  id: string;
  name: string;
  team: TeamId;
  isBot: boolean;
  archetype?: BotArchetype;
  kills: number;
  deaths: number;
  captures: number;
  score: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  alive: boolean;
  weaponId: WeaponId;
  ping?: number;
}

export interface KillFeedEntry {
  id: string;
  killerName: string;
  killerTeam: TeamId;
  victimName: string;
  victimTeam: TeamId;
  weaponName: string;
  headshot: boolean;
  timestamp: number;
}

export interface FlagState {
  team: 'saffron' | 'emerald';
  position: Vec3;
  homePosition: Vec3;
  carrierId: string | null;
  droppedTimer: number;
  atBase: boolean;
}

export interface PickupItem {
  id: string;
  type: 'health' | 'armor' | 'ammo';
  position: Vec3;
  active: boolean;
  respawnTimer: number;
}

export interface GameSettings {
  quality: GraphicsQuality;
  sensitivity: number;
  fov: number;
  volume: number;
  muted: boolean;
  showPerf: boolean;
  touchControls: boolean;
  playerName: string;
}

export interface RoomSummary {
  id: string;
  name: string;
  mode: Exclude<GameMode, 'tutorial'>;
  playerCount: number;
  maxPlayers: number;
  inProgress: boolean;
}

export interface TutorialStep {
  id: string;
  title: string;
  instruction: string;
  completed: boolean;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  alive: boolean;
  respawnTimer: number;
  weaponId: WeaponId;
  ammoInMag: number;
  ammoReserve: number;
  reloading: boolean;
  reloadProgress: number;
  ads: boolean;
  sprinting: boolean;
  stamina: number;
  mode: GameMode;
  matchTimeRemaining: number;
  playerTeam: TeamId;
  teamScores: { saffron: number; emerald: number };
  flagStatus: {
    saffron: { atBase: boolean; carrierName: string | null };
    emerald: { atBase: boolean; carrierName: string | null };
  };
  playerKills: number;
  playerDeaths: number;
  playerScore: number;
  streak: number;
  hitMarker: 'none' | 'normal' | 'headshot' | 'kill';
  damageFlash: number;
  damageDirectionAngle: number | null;
  killFeed: KillFeedEntry[];
  scoreboard: CombatantStats[];
  minimapPlayer: { x: number; z: number; yaw: number };
  minimapActors: Array<{ id: string; x: number; z: number; team: TeamId; alive: boolean; isFlag?: boolean }>;
  fps: number;
  pingMs: number | null;
  isMultiplayer: boolean;
  roomName: string | null;
  pointerLocked: boolean;
  tutorialSteps: TutorialStep[];
  bannerText: string | null;
  weaponStates: Record<WeaponId, WeaponRuntimeState>;
}

export interface MatchSummary {
  victory: boolean;
  headline: string;
  subline: string;
  mode: GameMode;
  durationSec: number;
  playerKills: number;
  playerDeaths: number;
  playerScore: number;
  teamScores: { saffron: number; emerald: number };
  scoreboard: CombatantStats[];
  isMultiplayer: boolean;
}
