import type { AABB, RampBox, TeamId, Vec3 } from './types';

export interface BuildingBlueprint {
  id: string;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  wallColor: number;
  trimColor: number;
  shutterColor: number;
  hasBalcony?: boolean;
  balconySide?: 'N' | 'S' | 'E' | 'W';
  rooftopAccessible?: boolean;
  signText?: { bn: string; en: string; bg: string; fg: string; side: 'N' | 'S' | 'E' | 'W' };
}

export interface TaxiBlueprint {
  id: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface StallBlueprint {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  titleBn: string;
  titleEn: string;
  awningColor: number;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
  team: TeamId;
}

export const ARENA_HALF_SIZE = 54;

/**
 * Kolkata Battlefield Layout ("Howrah Bazaar & Maidan Sector")
 * Coordinate system:
 *   - North (-Z): Towering Howrah-inspired Cantilever Steel Bridge & elevated bridge walkway (y=4.2)
 *   - Center (0, 0): Tram Boulevard (runs East-West at z = -6) with parked Heritage Tram Car + Ambassador Taxis
 *   - South (+Z): Open Kolkata Maidan grass battlefield, stone monument pavilion, and tactical barricades
 *   - West (-X) & East (+X): Colorful North Kolkata heritage buildings with accessible rooftops, ramps, balconies, and tea stalls
 */
export const BUILDINGS: BuildingBlueprint[] = [
  // West Heritage Quarter (Saffron side)
  {
    id: 'b_west_north',
    x: -30,
    z: -24,
    w: 16,
    h: 7.5,
    d: 14,
    wallColor: 0xd99b38, // Classic Kolkata Ochre / Mustard
    trimColor: 0xf4ead7,
    shutterColor: 0x1d5e4a, // Heritage Louvered Green
    hasBalcony: true,
    balconySide: 'E',
    rooftopAccessible: true,
    signText: { bn: 'দার্জিলিং চা ঘর', en: 'DARJEELING CHAI', bg: '#1E6F5C', fg: '#F5EFE6', side: 'S' },
  },
  {
    id: 'b_west_south',
    x: -32,
    z: 14,
    w: 15,
    h: 5.2,
    d: 14,
    wallColor: 0xc25438, // Terracotta Red Mansion
    trimColor: 0xf5ebd8,
    shutterColor: 0x1a5343,
    hasBalcony: true,
    balconySide: 'E',
    rooftopAccessible: true,
    signText: { bn: 'হাওড়া বই ঘর', en: 'COLLEGE ST. BOOKS', bg: '#7A231D', fg: '#F8E7B9', side: 'N' },
  },
  {
    id: 'b_west_alley',
    x: -46,
    z: -4,
    w: 10,
    h: 9.5,
    d: 18,
    wallColor: 0xb97c46,
    trimColor: 0xefe3ce,
    shutterColor: 0x1e5c48,
    hasBalcony: true,
    balconySide: 'E',
  },

  // East Heritage Quarter (Emerald side)
  {
    id: 'b_east_north',
    x: 30,
    z: -24,
    w: 16,
    h: 7.5,
    d: 14,
    wallColor: 0x3f7c78, // Faded North Kolkata Heritage Teal
    trimColor: 0xf2e8d5,
    shutterColor: 0x6b2f1d,
    hasBalcony: true,
    balconySide: 'W',
    rooftopAccessible: true,
    signText: { bn: 'কলকাতা মিষ্টি ভাণ্ডার', en: 'RASOGOLLA HOUSE', bg: '#C85A32', fg: '#FFF6E0', side: 'S' },
  },
  {
    id: 'b_east_south',
    x: 32,
    z: 14,
    w: 15,
    h: 5.2,
    d: 14,
    wallColor: 0xdda13b, // Sunlit Marigold Plaster
    trimColor: 0xf5efe6,
    shutterColor: 0x1d5e4a,
    hasBalcony: true,
    balconySide: 'W',
    rooftopAccessible: true,
    signText: { bn: 'কলকাতা ট্রাম ডিপো', en: 'TRAM DEPOT', bg: '#163A59', fg: '#F4B41A', side: 'N' },
  },
  {
    id: 'b_east_alley',
    x: 46,
    z: -4,
    w: 10,
    h: 9.5,
    d: 18,
    wallColor: 0xc5623d,
    trimColor: 0xf2e7d3,
    shutterColor: 0x1d5e4a,
    hasBalcony: true,
    balconySide: 'W',
  },

  // Mid-street flanking corner kiosks / low rooftops for vertical parkour
  {
    id: 'b_mid_west',
    x: -14,
    z: 24,
    w: 9,
    h: 4.0,
    d: 8,
    wallColor: 0xd48b42,
    trimColor: 0xf5efe6,
    shutterColor: 0x1e634f,
    rooftopAccessible: true,
    signText: { bn: 'নিউ মার্কেট কর্নার', en: 'NEW MARKET', bg: '#22262E', fg: '#F4B41A', side: 'N' },
  },
  {
    id: 'b_mid_east',
    x: 14,
    z: 24,
    w: 9,
    h: 4.0,
    d: 8,
    wallColor: 0xc75c3a,
    trimColor: 0xf5efe6,
    shutterColor: 0x1e634f,
    rooftopAccessible: true,
    signText: { bn: 'পার্ক স্ট্রিট ক্যাফে', en: 'PARK ST. CAFE', bg: '#1E6F5C', fg: '#F5EFE6', side: 'N' },
  },

  // South Maidan Pavilion (Central Monument Pillar / Cover)
  {
    id: 'b_maidan_pavilion',
    x: 0,
    z: 26,
    w: 7,
    h: 3.4,
    d: 7,
    wallColor: 0xefe6d5, // Cream marble / Victoria-inspired pavilion base
    trimColor: 0xd2b98b,
    shutterColor: 0x1e6f5c,
    rooftopAccessible: true,
  },
];

// Accessible bridges / rooftop walkways connecting buildings
export const WALKWAYS: AABB[] = [
  // Howrah-inspired elevated pedestrian overpass spanning the North sector
  { id: 'bridge_deck_main', minX: -24, maxX: 24, minY: 3.7, maxY: 4.2, minZ: -38, maxZ: -32, tag: 'bridge' },
  // West rooftop connector skybridge between b_west_south (h=5.2) and b_mid_west (h=4.0)
  { id: 'skybridge_west', minX: -24.5, maxX: -18.5, minY: 4.8, maxY: 5.2, minZ: 12, maxZ: 16, tag: 'rooftop' },
  // East rooftop connector skybridge
  { id: 'skybridge_east', minX: 18.5, maxX: 24.5, minY: 4.8, maxY: 5.2, minZ: 12, maxZ: 16, tag: 'rooftop' },
];

// Ramps / stairways allowing smooth walkable access to rooftops and the Howrah overpass
export const RAMPS: RampBox[] = [
  // West & East ramps up to the Howrah Bridge Overpass (y = 0 -> 4.2)
  { id: 'ramp_bridge_w', minX: -34, maxX: -24, minZ: -37.8, maxZ: -32.2, lowY: 0, highY: 4.2, axis: 'x+' },
  { id: 'ramp_bridge_e', minX: 24, maxX: 34, minZ: -37.8, maxZ: -32.2, lowY: 0, highY: 4.2, axis: 'x-' },

  // Ramps to b_west_south rooftop (h = 5.2) & b_east_south rooftop (h = 5.2)
  { id: 'ramp_ws_roof', minX: -35, maxX: -30, minZ: 21, maxZ: 31, lowY: 0, highY: 5.2, axis: 'z-' },
  { id: 'ramp_es_roof', minX: 30, maxX: 35, minZ: 21, maxZ: 31, lowY: 0, highY: 5.2, axis: 'z-' },

  // Ramps to mid-street low rooftops (h = 4.0)
  { id: 'ramp_mw_roof', minX: -18.5, maxX: -9.5, minZ: 28, maxZ: 35, lowY: 0, highY: 4.0, axis: 'z-' },
  { id: 'ramp_me_roof', minX: 9.5, maxX: 18.5, minZ: 28, maxZ: 35, lowY: 0, highY: 4.0, axis: 'z-' },

  // Ramps to north heritage building roofs (h = 7.5 from bridge deck y=4.2!)
  { id: 'ramp_wn_from_bridge', minX: -29, maxX: -24, minZ: -32, maxZ: -24, lowY: 4.2, highY: 7.5, axis: 'z+' },
  { id: 'ramp_en_from_bridge', minX: 24, maxX: 29, minZ: -32, maxZ: -24, lowY: 4.2, highY: 7.5, axis: 'z+' },
];

// Iconic Yellow Ambassador Taxis placed as mid-street tactical cover
export const TAXIS: TaxiBlueprint[] = [
  { id: 'taxi_1', x: -10.5, z: 2.2, rotationY: 0.32 },
  { id: 'taxi_2', x: 12.5, z: -12.5, rotationY: -0.35 },
  { id: 'taxi_3', x: -16, z: -14, rotationY: 0.25 },
  { id: 'taxi_4', x: 14.5, z: 4.5, rotationY: -1.18 },
  { id: 'taxi_5', x: 0, z: -24, rotationY: 0.05 },
];

// Tea Stalls & Street Food Carts
export const STALLS: StallBlueprint[] = [
  { id: 'stall_chai_w', x: -18, z: -19, rotationY: 0.2, titleBn: 'দার্জিলিং চা', titleEn: 'CHAI STALL', awningColor: 0xc85a32 },
  { id: 'stall_roll_e', x: 18, z: -19, rotationY: -0.2, titleBn: 'কাঠি রোল ও ফুচকা', titleEn: 'KATHI ROLLS', awningColor: 0x1e6f5c },
  { id: 'stall_maidan_w', x: -12, z: 15, rotationY: 0.5, titleBn: 'ঝালমুড়ি কর্নার', titleEn: 'JHALMURI', awningColor: 0xd99b38 },
  { id: 'stall_maidan_e', x: 12, z: 15, rotationY: -0.5, titleBn: 'মিষ্টি ও চা', titleEn: 'TEA & SWEETS', awningColor: 0xb6432b },
];

// Heritage Kolkata Tram positioned along the central tram avenue (z = -4)
export const TRAM_CAR = {
  id: 'kolkata_tram',
  x: 0,
  z: -4,
  length: 13.5,
  width: 2.8,
  height: 3.3,
};

// Street Sandbags / Tactical Barricades in Maidan & Boulevard
export const COVER_CRATES: AABB[] = [
  { id: 'cov_1', minX: -7.8, maxX: -4.6, minY: 0, maxY: 1.15, minZ: 9.2, maxZ: 10.6, tag: 'cover' },
  { id: 'cov_2', minX: 4.6, maxX: 7.8, minY: 0, maxY: 1.15, minZ: 9.2, maxZ: 10.6, tag: 'cover' },
  { id: 'cov_3', minX: -23, maxX: -20, minY: 0, maxY: 1.45, minZ: -3, maxZ: -0.8, tag: 'cover' },
  { id: 'cov_4', minX: 20, maxX: 23, minY: 0, maxY: 1.45, minZ: -3, maxZ: -0.8, tag: 'cover' },
  { id: 'cov_5', minX: -9.5, maxX: -7.5, minY: 0, maxY: 1.35, minZ: -25, maxZ: -22, tag: 'cover' },
  { id: 'cov_6', minX: 7.5, maxX: 9.5, minY: 0, maxY: 1.35, minZ: -25, maxZ: -22, tag: 'cover' },
  // Bridge cover pillars
  { id: 'cov_br_1', minX: -8.5, maxX: -6.5, minY: 4.2, maxY: 5.5, minZ: -36, maxZ: -34, tag: 'cover' },
  { id: 'cov_br_2', minX: 6.5, maxX: 8.5, minY: 4.2, maxY: 5.5, minZ: -36, maxZ: -34, tag: 'cover' },
];

// Kinetic Repuls-style Launch Pads catapulting players onto rooftops & Howrah Bridge!
export const JUMP_PADS: Array<{ id: string; x: number; y: number; z: number; boostY: number; boostX: number; boostZ: number }> = [
  { id: 'jp_west_lane', x: -16, y: 0, z: 12, boostY: 16.5, boostX: -3, boostZ: -2 },
  { id: 'jp_east_lane', x: 16, y: 0, z: 12, boostY: 16.5, boostX: 3, boostZ: -2 },
  { id: 'jp_north_west', x: -14, y: 0, z: -26, boostY: 15.8, boostX: 0, boostZ: -5 },
  { id: 'jp_north_east', x: 14, y: 0, z: -26, boostY: 15.8, boostX: 0, boostZ: -5 },
];

// Shootable Explosive Fuel Barrels placed near Ambassador Taxis & chokepoints
export const EXPLOSIVE_BARRELS: Array<{ id: string; x: number; y: number; z: number }> = [
  { id: 'brl_1', x: -8.2, y: 0, z: 4.5 },
  { id: 'brl_2', x: 11.2, y: 0, z: 3.8 },
  { id: 'brl_3', x: -9.5, y: 0, z: -13.5 },
  { id: 'brl_4', x: 9.5, y: 0, z: -13.5 },
  { id: 'brl_5', x: 0, y: 4.2, z: -34.2 },
  { id: 'brl_6', x: 0, y: 0, z: -19.5 },
];

// Spawn points (all on open lanes >= 4m wide, facing the central landmark / Howrah Bridge vista!)
export const SPAWN_POINTS: SpawnPoint[] = [
  // Primary player spawn in Maidan looking straight North toward Tram + Ambassador Taxis + Howrah Bridge!
  { x: 0, y: 0, z: 16, yaw: 0, team: 'none' },
  // Saffron Squad (West)
  { x: -24, y: 0, z: 16, yaw: -Math.PI * 0.35, team: 'saffron' },
  { x: -26, y: 0, z: -8, yaw: -Math.PI * 0.5, team: 'saffron' },
  { x: -22, y: 0, z: 26, yaw: -Math.PI * 0.15, team: 'saffron' },
  { x: -24, y: 0, z: -28, yaw: -Math.PI * 0.6, team: 'saffron' },
  // Emerald Guard (East)
  { x: 24, y: 0, z: 16, yaw: Math.PI * 0.35, team: 'emerald' },
  { x: 26, y: 0, z: -8, yaw: Math.PI * 0.5, team: 'emerald' },
  { x: 22, y: 0, z: 26, yaw: Math.PI * 0.15, team: 'emerald' },
  { x: 24, y: 0, z: -28, yaw: Math.PI * 0.6, team: 'emerald' },
  // Additional action-forward spawns
  { x: 0, y: 4.2, z: -35, yaw: Math.PI, team: 'none' },
  { x: -18, y: 0, z: 0, yaw: -Math.PI * 0.4, team: 'none' },
  { x: 18, y: 0, z: 0, yaw: Math.PI * 0.4, team: 'none' },
];

// CTF Flag Home Positions
export const FLAG_BASES: Record<'saffron' | 'emerald', Vec3> = {
  saffron: { x: -38, y: 0, z: 2 },
  emerald: { x: 38, y: 0, z: 2 },
};

// Health, Armor & Ammo pickups around the streets
export const PICKUP_SPAWNS: Array<{ id: string; type: 'health' | 'armor' | 'ammo'; position: Vec3 }> = [
  { id: 'pk_hp_center', type: 'health', position: { x: 0, y: 0, z: 4 } },
  { id: 'pk_arm_bridge', type: 'armor', position: { x: 0, y: 4.2, z: -35 } },
  { id: 'pk_hp_west', type: 'health', position: { x: -24, y: 0, z: -10 } },
  { id: 'pk_hp_east', type: 'health', position: { x: 24, y: 0, z: -10 } },
  { id: 'pk_arm_maidan', type: 'armor', position: { x: 0, y: 3.4, z: 26 } },
  { id: 'pk_ammo_w', type: 'ammo', position: { x: -16, y: 0, z: 18 } },
  { id: 'pk_ammo_e', type: 'ammo', position: { x: 16, y: 0, z: 18 } },
];

// Navigation waypoints for bots (street lanes, Maidan, bridge overpass, and rooftop flanks)
export const BOT_WAYPOINTS: Array<{ x: number; y: number; z: number; role: 'street' | 'flank' | 'overwatch' }> = [
  { x: 0, y: 0, z: 6, role: 'street' },
  { x: -14, y: 0, z: -6, role: 'street' },
  { x: 14, y: 0, z: -6, role: 'street' },
  { x: -22, y: 0, z: 4, role: 'flank' },
  { x: 22, y: 0, z: 4, role: 'flank' },
  { x: -22, y: 0, z: -20, role: 'flank' },
  { x: 22, y: 0, z: -20, role: 'flank' },
  { x: 0, y: 0, z: -18, role: 'street' },
  { x: -12, y: 0, z: 18, role: 'street' },
  { x: 12, y: 0, z: 18, role: 'street' },
  { x: -34, y: 0, z: 2, role: 'flank' },
  { x: 34, y: 0, z: 2, role: 'flank' },
  { x: 0, y: 4.2, z: -35, role: 'overwatch' },
  { x: -16, y: 4.2, z: -35, role: 'overwatch' },
  { x: 16, y: 4.2, z: -35, role: 'overwatch' },
  { x: -32, y: 5.2, z: 14, role: 'overwatch' },
  { x: 32, y: 5.2, z: 14, role: 'overwatch' },
  { x: -14, y: 4.0, z: 24, role: 'overwatch' },
  { x: 14, y: 4.0, z: 24, role: 'overwatch' },
];

// Tutorial range targets positioned cleanly in front of primary spawn
export const TUTORIAL_TARGETS: Array<{ id: string; x: number; y: number; z: number }> = [
  { id: 'tut_t1', x: -6, y: 1.4, z: 5 },
  { id: 'tut_t2', x: 0, y: 1.6, z: 3 },
  { id: 'tut_t3', x: 6, y: 1.4, z: 5 },
];

/**
 * Generates the unified static AABB collider list used by both physics and raycasting.
 */
export function buildStaticColliders(): AABB[] {
  const list: AABB[] = [];

  for (const b of BUILDINGS) {
    list.push({
      id: b.id,
      minX: b.x - b.w / 2,
      maxX: b.x + b.w / 2,
      minY: 0,
      maxY: b.h,
      minZ: b.z - b.d / 2,
      maxZ: b.z + b.d / 2,
      tag: 'building',
    });
  }

  for (const w of WALKWAYS) {
    list.push(w);
  }

  // Tram car solid collider
  list.push({
    id: TRAM_CAR.id,
    minX: TRAM_CAR.x - TRAM_CAR.length / 2,
    maxX: TRAM_CAR.x + TRAM_CAR.length / 2,
    minY: 0,
    maxY: TRAM_CAR.height,
    minZ: TRAM_CAR.z - TRAM_CAR.width / 2,
    maxZ: TRAM_CAR.z + TRAM_CAR.width / 2,
    tag: 'tram',
  });

  // Ambassador taxis as compact bounding cover boxes
  for (const t of TAXIS) {
    const isEW = Math.abs(Math.sin(t.rotationY)) < 0.7;
    const halfX = isEW ? 2.25 : 1.05;
    const halfZ = isEW ? 1.05 : 2.25;
    list.push({
      id: t.id,
      minX: t.x - halfX,
      maxX: t.x + halfX,
      minY: 0,
      maxY: 1.65,
      minZ: t.z - halfZ,
      maxZ: t.z + halfZ,
      tag: 'taxi',
    });
  }

  // Tea & Street food stalls
  for (const s of STALLS) {
    list.push({
      id: s.id,
      minX: s.x - 1.7,
      maxX: s.x + 1.7,
      minY: 0,
      maxY: 2.3,
      minZ: s.z - 1.1,
      maxZ: s.z + 1.1,
      tag: 'stall',
    });
  }

  for (const c of COVER_CRATES) {
    list.push(c);
  }

  return list;
}

export const STATIC_COLLIDERS: AABB[] = buildStaticColliders();
