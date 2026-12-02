import type { WeaponId, WeaponRuntimeState, WeaponSpec } from './types';

export const WEAPON_ORDER: WeaponId[] = [
  'agni7',
  'banga9',
  'hooghly',
  'dakshina12',
  'shakti45',
];

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  agni7: {
    id: 'agni7',
    slot: 1,
    name: 'Agni-7 Rifle',
    bengaliName: 'অগ্নি-৭',
    category: 'Assault Rifle',
    roleClue: 'Balanced Full-Auto',
    damage: 27,
    headshotMultiplier: 1.75,
    fireRateRpm: 640,
    automatic: true,
    magSize: 30,
    reserveMax: 150,
    reloadTime: 1.75,
    recoilPitch: 0.018,
    recoilYaw: 0.008,
    spreadHip: 0.022,
    spreadAds: 0.005,
    pellets: 1,
    range: 115,
    falloffStart: 42,
    adsFov: 56,
    moveSpeedMultiplier: 0.96,
    accentColor: '#F4B41A',
  },
  banga9: {
    id: 'banga9',
    slot: 2,
    name: 'Banga-9 SMG',
    bengaliName: 'বঙ্গ-৯',
    category: 'SMG',
    roleClue: 'Rapid CQB Mobility',
    damage: 19,
    headshotMultiplier: 1.6,
    fireRateRpm: 920,
    automatic: true,
    magSize: 36,
    reserveMax: 180,
    reloadTime: 1.35,
    recoilPitch: 0.012,
    recoilYaw: 0.011,
    spreadHip: 0.032,
    spreadAds: 0.012,
    pellets: 1,
    range: 68,
    falloffStart: 22,
    adsFov: 62,
    moveSpeedMultiplier: 1.06,
    accentColor: '#1E6F5C',
  },
  hooghly: {
    id: 'hooghly',
    slot: 3,
    name: 'Hooghly Longshot',
    bengaliName: 'হুগলি স্নাইপার',
    category: 'Sniper Rifle',
    roleClue: 'High-Impact Optics',
    damage: 94,
    headshotMultiplier: 1.85,
    fireRateRpm: 54,
    automatic: false,
    magSize: 5,
    reserveMax: 30,
    reloadTime: 2.35,
    recoilPitch: 0.055,
    recoilYaw: 0.012,
    spreadHip: 0.065,
    spreadAds: 0.001,
    pellets: 1,
    range: 180,
    falloffStart: 120,
    adsFov: 24,
    moveSpeedMultiplier: 0.88,
    accentColor: '#C85A32',
  },
  dakshina12: {
    id: 'dakshina12',
    slot: 4,
    name: 'Dakshina-12',
    bengaliName: 'দক্ষিণা-১২',
    category: 'Shotgun',
    roleClue: '8-Pellet Street Breacher',
    damage: 15,
    headshotMultiplier: 1.45,
    fireRateRpm: 76,
    automatic: false,
    magSize: 6,
    reserveMax: 36,
    reloadTime: 2.05,
    recoilPitch: 0.048,
    recoilYaw: 0.018,
    spreadHip: 0.072,
    spreadAds: 0.048,
    pellets: 8,
    range: 34,
    falloffStart: 11,
    adsFov: 64,
    moveSpeedMultiplier: 0.98,
    accentColor: '#FF9933',
  },
  shakti45: {
    id: 'shakti45',
    slot: 5,
    name: 'Shakti-45',
    bengaliName: 'শক্তি-৪৫',
    category: 'Pistol',
    roleClue: 'Crisp Tactical Sidearm',
    damage: 31,
    headshotMultiplier: 1.8,
    fireRateRpm: 360,
    automatic: false,
    magSize: 12,
    reserveMax: 72,
    reloadTime: 1.1,
    recoilPitch: 0.02,
    recoilYaw: 0.007,
    spreadHip: 0.018,
    spreadAds: 0.005,
    pellets: 1,
    range: 75,
    falloffStart: 28,
    adsFov: 65,
    moveSpeedMultiplier: 1.08,
    accentColor: '#E5DDD0',
  },
};

export function createInitialLoadout(): Record<WeaponId, WeaponRuntimeState> {
  return {
    agni7: { id: 'agni7', ammoInMag: WEAPONS.agni7.magSize, ammoReserve: WEAPONS.agni7.reserveMax },
    banga9: { id: 'banga9', ammoInMag: WEAPONS.banga9.magSize, ammoReserve: WEAPONS.banga9.reserveMax },
    hooghly: { id: 'hooghly', ammoInMag: WEAPONS.hooghly.magSize, ammoReserve: WEAPONS.hooghly.reserveMax },
    dakshina12: { id: 'dakshina12', ammoInMag: WEAPONS.dakshina12.magSize, ammoReserve: WEAPONS.dakshina12.reserveMax },
    shakti45: { id: 'shakti45', ammoInMag: WEAPONS.shakti45.magSize, ammoReserve: WEAPONS.shakti45.reserveMax },
  };
}

export function getFireIntervalSeconds(weapon: WeaponSpec): number {
  return 60 / weapon.fireRateRpm;
}

export function computeWeaponDamage(
  weapon: WeaponSpec,
  distance: number,
  isHeadshot: boolean,
): number {
  if (distance > weapon.range) return 0;
  let falloff = 1;
  if (distance > weapon.falloffStart) {
    const t = Math.min(1, (distance - weapon.falloffStart) / Math.max(1, weapon.range - weapon.falloffStart));
    falloff = 1 - t * 0.48;
  }
  const base = weapon.damage * falloff * (isHeadshot ? weapon.headshotMultiplier : 1);
  return Math.max(1, Math.round(base));
}

export function applyReload(state: WeaponRuntimeState): WeaponRuntimeState {
  const spec = WEAPONS[state.id];
  const needed = spec.magSize - state.ammoInMag;
  if (needed <= 0 || state.ammoReserve <= 0) return state;
  const loaded = Math.min(needed, state.ammoReserve);
  return {
    ...state,
    ammoInMag: state.ammoInMag + loaded,
    ammoReserve: state.ammoReserve - loaded,
  };
}

export function refillAmmo(loadout: Record<WeaponId, WeaponRuntimeState>): Record<WeaponId, WeaponRuntimeState> {
  const next = { ...loadout };
  for (const id of WEAPON_ORDER) {
    const spec = WEAPONS[id];
    next[id] = {
      ...next[id],
      ammoReserve: Math.min(spec.reserveMax, next[id].ammoReserve + spec.magSize * 2),
    };
  }
  return next;
}
