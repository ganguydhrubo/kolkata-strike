import type { CombatantStats, FlagState, GameMode, TeamId, Vec3 } from './types';

export const MATCH_DURATION_SEC: Record<GameMode, number> = {
  ffa: 180,
  tdm: 210,
  ctf: 240,
  tutorial: 600,
};

export const SCORE_LIMIT: Record<GameMode, number> = {
  ffa: 15,
  tdm: 25,
  ctf: 3,
  tutorial: 999,
};

export const RESPAWN_DELAY_SEC = 3.0;
export const FLAG_PICKUP_RADIUS = 2.4;
export const FLAG_RETURN_TIMEOUT = 15.0;

export interface DamageResult {
  hp: number;
  armor: number;
  eliminated: boolean;
  damageApplied: number;
}

/**
 * Computes armor-mitigated damage. Armor absorbs 55% of incoming damage until depleted.
 */
export function applyDamageWithArmor(
  currentHp: number,
  currentArmor: number,
  rawDamage: number,
): DamageResult {
  if (rawDamage <= 0 || currentHp <= 0) {
    return { hp: Math.max(0, currentHp), armor: Math.max(0, currentArmor), eliminated: currentHp <= 0, damageApplied: 0 };
  }

  const desiredArmorAbsorb = Math.round(rawDamage * 0.55);
  const actualArmorAbsorb = Math.min(currentArmor, desiredArmorAbsorb);
  const remainingArmor = Math.max(0, currentArmor - actualArmorAbsorb);
  const hpLoss = Math.max(1, rawDamage - actualArmorAbsorb);
  const remainingHp = Math.max(0, currentHp - hpLoss);

  return {
    hp: remainingHp,
    armor: remainingArmor,
    eliminated: remainingHp <= 0,
    damageApplied: rawDamage,
  };
}

/**
 * Checks whether shooter is legally allowed to damage target in the given mode.
 */
export function canDamageTarget(
  mode: GameMode,
  shooterId: string,
  shooterTeam: TeamId,
  targetId: string,
  targetTeam: TeamId,
): boolean {
  if (shooterId === targetId) return false;
  if (mode === 'tdm' || mode === 'ctf') {
    if (shooterTeam !== 'none' && shooterTeam === targetTeam) return false;
  }
  return true;
}

/**
 * Sorts scoreboard entries by score descending, then kills descending, then deaths ascending.
 */
export function sortScoreboard(entries: CombatantStats[]): CombatantStats[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.kills !== a.kills) return b.kills - a.kills;
    return a.deaths - b.deaths;
  });
}

export interface WinEvaluation {
  finished: boolean;
  winnerTeam: TeamId | null;
  winnerPlayerId: string | null;
  reason: 'score_limit' | 'time_expired' | null;
}

/**
 * Evaluates FFA, TDM, and CTF victory conditions cleanly and deterministically.
 */
export function evaluateMatchWin(params: {
  mode: GameMode;
  timeRemaining: number;
  teamScores: { saffron: number; emerald: number };
  combatants: CombatantStats[];
}): WinEvaluation {
  const { mode, timeRemaining, teamScores, combatants } = params;
  if (mode === 'tutorial') {
    return { finished: false, winnerTeam: null, winnerPlayerId: null, reason: null };
  }

  const limit = SCORE_LIMIT[mode];

  if (mode === 'ffa') {
    const sorted = sortScoreboard(combatants);
    const leader = sorted[0];
    if (leader && leader.kills >= limit) {
      return { finished: true, winnerTeam: null, winnerPlayerId: leader.id, reason: 'score_limit' };
    }
    if (timeRemaining <= 0) {
      return {
        finished: true,
        winnerTeam: null,
        winnerPlayerId: leader ? leader.id : null,
        reason: 'time_expired',
      };
    }
    return { finished: false, winnerTeam: null, winnerPlayerId: null, reason: null };
  }

  // TDM or CTF
  if (teamScores.saffron >= limit) {
    return { finished: true, winnerTeam: 'saffron', winnerPlayerId: null, reason: 'score_limit' };
  }
  if (teamScores.emerald >= limit) {
    return { finished: true, winnerTeam: 'emerald', winnerPlayerId: null, reason: 'score_limit' };
  }
  if (timeRemaining <= 0) {
    const winnerTeam: TeamId | null =
      teamScores.saffron > teamScores.emerald
        ? 'saffron'
        : teamScores.emerald > teamScores.saffron
          ? 'emerald'
          : 'none';
    return { finished: true, winnerTeam, winnerPlayerId: null, reason: 'time_expired' };
  }

  return { finished: false, winnerTeam: null, winnerPlayerId: null, reason: null };
}

export interface CtfStepResult {
  capturedByTeam: 'saffron' | 'emerald' | null;
  carrierIdCaptured: string | null;
  eventMessage: string | null;
}

/**
 * Pure Capture the Flag logic step for one actor proximity check.
 */
export function processFlagInteraction(
  actorId: string,
  actorName: string,
  actorTeam: TeamId,
  actorPos: Vec3,
  actorAlive: boolean,
  flags: Record<'saffron' | 'emerald', FlagState>,
): CtfStepResult {
  if (!actorAlive || (actorTeam !== 'saffron' && actorTeam !== 'emerald')) {
    return { capturedByTeam: null, carrierIdCaptured: null, eventMessage: null };
  }

  const enemyTeam = actorTeam === 'saffron' ? 'emerald' : 'saffron';
  const ownFlag = flags[actorTeam];
  const enemyFlag = flags[enemyTeam];

  // 1. Check if returning own dropped flag
  if (!ownFlag.atBase && ownFlag.carrierId === null) {
    const dist = Math.hypot(actorPos.x - ownFlag.position.x, actorPos.z - ownFlag.position.z);
    if (dist <= FLAG_PICKUP_RADIUS) {
      ownFlag.position = { ...ownFlag.homePosition };
      ownFlag.atBase = true;
      ownFlag.droppedTimer = 0;
      return {
        capturedByTeam: null,
        carrierIdCaptured: null,
        eventMessage: `${actorName} returned the ${actorTeam === 'saffron' ? 'Saffron' : 'Emerald'} Flag!`,
      };
    }
  }

  // 2. Check if picking up enemy flag
  if (enemyFlag.carrierId === null) {
    const dist = Math.hypot(actorPos.x - enemyFlag.position.x, actorPos.z - enemyFlag.position.z);
    if (dist <= FLAG_PICKUP_RADIUS) {
      enemyFlag.carrierId = actorId;
      enemyFlag.atBase = false;
      enemyFlag.droppedTimer = 0;
      return {
        capturedByTeam: null,
        carrierIdCaptured: null,
        eventMessage: `${actorName} took the ${enemyTeam === 'saffron' ? 'Saffron' : 'Emerald'} Flag!`,
      };
    }
  }

  // 3. Check if scoring capture (carrying enemy flag while standing at own intact base)
  if (enemyFlag.carrierId === actorId && ownFlag.atBase) {
    const distHome = Math.hypot(actorPos.x - ownFlag.homePosition.x, actorPos.z - ownFlag.homePosition.z);
    if (distHome <= FLAG_PICKUP_RADIUS + 0.6) {
      enemyFlag.carrierId = null;
      enemyFlag.position = { ...enemyFlag.homePosition };
      enemyFlag.atBase = true;
      enemyFlag.droppedTimer = 0;
      return {
        capturedByTeam: actorTeam,
        carrierIdCaptured: actorId,
        eventMessage: `${actorName} CAPTURED the Flag for ${actorTeam === 'saffron' ? 'Saffron Squad' : 'Emerald Guard'}!`,
      };
    }
  }

  return { capturedByTeam: null, carrierIdCaptured: null, eventMessage: null };
}
