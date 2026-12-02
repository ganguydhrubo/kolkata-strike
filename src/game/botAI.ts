import { BOT_WAYPOINTS, FLAG_BASES, RAMPS, STATIC_COLLIDERS } from './mapData';
import {
  createInitialMovementState,
  hasLineOfSight,
  PLAYER_EYE_HEIGHT,
  stepPlayerMovement,
  type MovementState,
} from './physics';
import { canDamageTarget } from './rules';
import type {
  BotArchetype,
  BotDifficulty,
  CombatantStats,
  FlagState,
  GameMode,
  TeamId,
  Vec3,
  WeaponId,
} from './types';
import { getFireIntervalSeconds, WEAPONS } from './weapons';

export const INDIAN_BOT_NAMES = [
  'Arjun [BOT]',
  'Rohan [BOT]',
  'Ananya [BOT]',
  'Vikram [BOT]',
  'Kabir [BOT]',
  'Sourav [BOT]',
  'Riya [BOT]',
  'Debanjan [BOT]',
  'Meera [BOT]',
  'Pratik [BOT]',
  'Soham [BOT]',
  'Ayan [BOT]',
];

export interface BotAgent {
  stats: CombatantStats;
  archetype: BotArchetype;
  move: MovementState;
  yaw: number;
  pitch: number;
  waypointIndex: number;
  strafeDir: number;
  strafeTimer: number;
  jumpTimer: number;
  fireCooldown: number;
  telegraphTimer: number;
  telegraphActive: boolean;
  respawnTimer: number;
  hitFlashTimer: number;
  koTimer: number;
  speed: number;
  hasAttackToken: boolean;
}

export interface TargetCandidate {
  id: string;
  team: TeamId;
  pos: Vec3;
  alive: boolean;
}

export interface BotShotEvent {
  botId: string;
  weaponId: WeaponId;
  origin: Vec3;
  targetId: string;
  targetPos: Vec3;
  hit: boolean;
  headshot: boolean;
  distance: number;
}

const ARCHETYPE_WEAPON: Record<BotArchetype, WeaponId> = {
  rusher: 'banga9',
  tactician: 'agni7',
  marksman: 'hooghly',
};

const DIFFICULTY_TUNING: Record<BotDifficulty, { accuracy: number; reactionScale: number; speedScale: number }> = {
  easy: { accuracy: 0.3, reactionScale: 1.4, speedScale: 0.72 },
  normal: { accuracy: 0.48, reactionScale: 1.0, speedScale: 0.85 },
  hard: { accuracy: 0.68, reactionScale: 0.72, speedScale: 0.96 },
};

export function createBotAgent(
  index: number,
  team: TeamId,
  spawn: Vec3,
  yaw: number,
): BotAgent {
  const archetypes: BotArchetype[] = ['rusher', 'tactician', 'marksman'];
  const archetype = archetypes[index % archetypes.length];
  const weaponId = ARCHETYPE_WEAPON[archetype];
  const name = INDIAN_BOT_NAMES[index % INDIAN_BOT_NAMES.length];

  return {
    stats: {
      id: `bot_${index}`,
      name,
      team,
      isBot: true,
      archetype,
      kills: 0,
      deaths: 0,
      captures: 0,
      score: 0,
      hp: 100,
      maxHp: 100,
      armor: 35,
      maxArmor: 50,
      alive: true,
      weaponId,
    },
    archetype,
    move: createInitialMovementState(spawn.x, spawn.y, spawn.z),
    yaw,
    pitch: 0,
    waypointIndex: (index * 3) % BOT_WAYPOINTS.length,
    strafeDir: index % 2 === 0 ? 1 : -1,
    strafeTimer: 0.85 + (index % 3) * 0.35,
    jumpTimer: 1.4 + (index % 4) * 0.6,
    fireCooldown: 0.35 + (index % 3) * 0.15,
    telegraphTimer: 0,
    telegraphActive: false,
    respawnTimer: 0,
    hitFlashTimer: 0,
    koTimer: 0,
    speed: 0,
    hasAttackToken: false,
  };
}

function pickWaypointForArchetype(archetype: BotArchetype, currentIdx: number): number {
  const preferredRole =
    archetype === 'marksman' ? 'overwatch' : archetype === 'rusher' ? 'street' : 'flank';
  const candidates: number[] = [];
  BOT_WAYPOINTS.forEach((wp, i) => {
    if (i !== currentIdx && (wp.role === preferredRole || Math.random() < 0.35)) {
      candidates.push(i);
    }
  });
  if (candidates.length === 0) return (currentIdx + 1) % BOT_WAYPOINTS.length;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

/**
 * High-energy, fast-paced bot AI that sprints, strafes, jumps across lanes, and opens fire immediately.
 */
export function stepBots(
  bots: BotAgent[],
  targets: TargetCandidate[],
  mode: GameMode,
  difficulty: BotDifficulty,
  flags: Record<'saffron' | 'emerald', FlagState>,
  dt: number,
  matchElapsed: number,
): BotShotEvent[] {
  const shots: BotShotEvent[] = [];
  const tuning = DIFFICULTY_TUNING[difficulty];
  const openingGrace = matchElapsed < 1.2;
  let activeAttackTokens = 0;
  const maxTokens = difficulty === 'hard' ? 5 : difficulty === 'normal' ? 4 : 3;

  for (const bot of bots) {
    if (bot.hitFlashTimer > 0) {
      bot.hitFlashTimer = Math.max(0, bot.hitFlashTimer - dt);
    }

    if (!bot.stats.alive) {
      bot.koTimer += dt;
      bot.telegraphActive = false;
      bot.telegraphTimer = 0;
      bot.hasAttackToken = false;
      bot.speed = 0;
      continue;
    }

    bot.fireCooldown = Math.max(0, bot.fireCooldown - dt);
    bot.strafeTimer -= dt;
    bot.jumpTimer -= dt;
    if (bot.strafeTimer <= 0) {
      bot.strafeDir *= -1;
      bot.strafeTimer = bot.archetype === 'rusher' ? 0.55 + Math.random() * 0.45 : 0.9 + Math.random() * 0.7;
    }

    const eye: Vec3 = { x: bot.move.x, y: bot.move.y + PLAYER_EYE_HEIGHT, z: bot.move.z };

    let bestTarget: TargetCandidate | null = null;
    let bestDist = Infinity;

    for (const t of targets) {
      if (!t.alive) continue;
      if (!canDamageTarget(mode, bot.stats.id, bot.stats.team, t.id, t.team)) continue;
      const dist = Math.hypot(t.pos.x - bot.move.x, t.pos.z - bot.move.z);
      const maxDetectRange = bot.archetype === 'marksman' ? 74 : bot.archetype === 'tactician' ? 54 : 40;
      if (dist > maxDetectRange || dist >= bestDist) continue;

      const targetEye: Vec3 = { x: t.pos.x, y: t.pos.y + PLAYER_EYE_HEIGHT * 0.85, z: t.pos.z };
      if (hasLineOfSight(eye, targetEye, STATIC_COLLIDERS)) {
        bestDist = dist;
        bestTarget = t;
      }
    }

    let goalX = BOT_WAYPOINTS[bot.waypointIndex].x;
    let goalZ = BOT_WAYPOINTS[bot.waypointIndex].z;

    if (mode === 'ctf' && (bot.stats.team === 'saffron' || bot.stats.team === 'emerald')) {
      const enemyTeam = bot.stats.team === 'saffron' ? 'emerald' : 'saffron';
      const enemyFlag = flags[enemyTeam];
      const ownHome = FLAG_BASES[bot.stats.team];
      if (enemyFlag.carrierId === bot.stats.id) {
        goalX = ownHome.x;
        goalZ = ownHome.z;
      } else if (bot.archetype !== 'marksman' && enemyFlag.carrierId === null) {
        goalX = enemyFlag.position.x;
        goalZ = enemyFlag.position.z;
      }
    }

    const distToGoal = Math.hypot(goalX - bot.move.x, goalZ - bot.move.z);
    if (distToGoal < 3.0) {
      bot.waypointIndex = pickWaypointForArchetype(bot.archetype, bot.waypointIndex);
      goalX = BOT_WAYPOINTS[bot.waypointIndex].x;
      goalZ = BOT_WAYPOINTS[bot.waypointIndex].z;
    }

    let desiredYaw = Math.atan2(-(goalX - bot.move.x), -(goalZ - bot.move.z));
    let forward = 0.95;
    let right = 0;
    let sprint = true;
    let jumpPressed = false;

    if (bestTarget) {
      const aimYaw = Math.atan2(-(bestTarget.pos.x - bot.move.x), -(bestTarget.pos.z - bot.move.z));
      desiredYaw = aimYaw;

      if (bot.archetype === 'rusher') {
        forward = bestDist > 7 ? 1.0 : bestDist < 3.5 ? -0.4 : 0.25;
        right = bot.strafeDir * 1.0;
        sprint = bestDist > 10;
        if (bot.jumpTimer <= 0 && bot.move.grounded) {
          jumpPressed = true;
          bot.jumpTimer = 1.6 + Math.random() * 1.4;
        }
      } else if (bot.archetype === 'tactician') {
        forward = bestDist > 20 ? 0.75 : bestDist < 9 ? -0.45 : 0.1;
        right = bot.strafeDir * 0.85;
        sprint = bestDist > 24;
      } else {
        forward = bestDist < 14 ? -0.6 : 0;
        right = bot.strafeDir * 0.35;
        sprint = false;
      }
    }

    let deltaYaw = desiredYaw - bot.yaw;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    bot.yaw += deltaYaw * Math.min(1, dt * 10);

    const prevX = bot.move.x;
    const prevZ = bot.move.z;
    const spec = WEAPONS[bot.stats.weaponId];
    bot.move = stepPlayerMovement(
      bot.move,
      {
        forward,
        right,
        yaw: bot.yaw,
        sprint,
        crouchPressed: false,
        crouchHeld: false,
        jumpPressed,
        jumpHeld: jumpPressed,
        speedMultiplier: spec.moveSpeedMultiplier * tuning.speedScale * 0.72,
      },
      dt,
      STATIC_COLLIDERS,
      RAMPS,
    );
    bot.speed = Math.hypot(bot.move.x - prevX, bot.move.z - prevZ) / Math.max(0.001, dt);

    if (!bestTarget && bot.speed < 1.2 && Math.random() < dt * 2.2) {
      bot.waypointIndex = pickWaypointForArchetype(bot.archetype, bot.waypointIndex);
    }

    bot.telegraphActive = false;
    if (bestTarget && !openingGrace && activeAttackTokens < maxTokens) {
      activeAttackTokens++;
      bot.hasAttackToken = true;

      if (bot.archetype === 'marksman') {
        if (bot.fireCooldown <= 0) {
          bot.telegraphActive = true;
          bot.telegraphTimer += dt;
          if (bot.telegraphTimer >= 0.4) {
            bot.telegraphTimer = 0;
            bot.telegraphActive = false;
            bot.fireCooldown = getFireIntervalSeconds(spec) * tuning.reactionScale * 1.25;
            const hitChance = Math.max(0.16, tuning.accuracy * (1 - bestDist / 115));
            const hit = Math.random() < hitChance;
            shots.push({
              botId: bot.stats.id,
              weaponId: bot.stats.weaponId,
              origin: eye,
              targetId: bestTarget.id,
              targetPos: { x: bestTarget.pos.x, y: bestTarget.pos.y + 1.25, z: bestTarget.pos.z },
              hit,
              headshot: hit && Math.random() < 0.2,
              distance: bestDist,
            });
          }
        }
      } else {
        bot.telegraphTimer = 0;
        if (bot.fireCooldown <= 0) {
          bot.fireCooldown = getFireIntervalSeconds(spec) * tuning.reactionScale * (bot.archetype === 'rusher' ? 1.35 : 1.55);
          const distPenalty = Math.min(0.65, bestDist / spec.range);
          const hitChance = Math.max(0.14, tuning.accuracy * (1 - distPenalty));
          const hit = Math.random() < hitChance;
          shots.push({
            botId: bot.stats.id,
            weaponId: bot.stats.weaponId,
            origin: eye,
            targetId: bestTarget.id,
            targetPos: { x: bestTarget.pos.x, y: bestTarget.pos.y + 1.2, z: bestTarget.pos.z },
            hit,
            headshot: hit && Math.random() < 0.14,
            distance: bestDist,
          });
        }
      }
    } else {
      bot.hasAttackToken = false;
      bot.telegraphTimer = Math.max(0, bot.telegraphTimer - dt * 2);
    }
  }

  return shots;
}
