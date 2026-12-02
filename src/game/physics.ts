import { ARENA_HALF_SIZE, RAMPS, STATIC_COLLIDERS } from './mapData';
import type { AABB, RampBox, Vec3 } from './types';

export const PLAYER_RADIUS = 0.52;
export const PLAYER_HEIGHT = 1.78;
export const PLAYER_EYE_HEIGHT = 1.62;
export const SLIDE_EYE_HEIGHT = 0.96;

// Fast-paced Repuls.io-inspired arcade FPS movement constants
export const GRAVITY = 29.5;
export const JUMP_SPEED = 11.4;
export const DOUBLE_JUMP_SPEED = 10.6;
export const BASE_WALK_SPEED = 11.8;
export const SPRINT_MULTIPLIER = 1.42; // ~16.8 m/s sprint
export const SLIDE_BOOST_SPEED = 21.5;
export const MAX_LEGAL_SPEED = SLIDE_BOOST_SPEED * 1.15;

export interface MovementState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpsRemaining: number;
  slideTimer: number;
  slideCooldown: number;
  slideDirX: number;
  slideDirZ: number;
}

export interface MoveInput {
  forward: number; // -1 to 1
  right: number; // -1 to 1
  yaw: number;
  sprint: boolean;
  crouchPressed: boolean;
  crouchHeld: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  speedMultiplier: number;
}

export function createInitialMovementState(x: number, y: number, z: number): MovementState {
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    coyoteTimer: 0.14,
    jumpBufferTimer: 0,
    jumpsRemaining: 2,
    slideTimer: 0,
    slideCooldown: 0,
    slideDirX: 0,
    slideDirZ: -1,
  };
}

/**
 * Evaluate elevation if (x, z) is standing on a walkable ramp/slope.
 */
export function getRampSurfaceY(x: number, z: number, ramps: RampBox[] = RAMPS): number | null {
  let highest: number | null = null;
  for (const r of ramps) {
    if (
      x >= r.minX - PLAYER_RADIUS * 0.5 &&
      x <= r.maxX + PLAYER_RADIUS * 0.5 &&
      z >= r.minZ - PLAYER_RADIUS * 0.5 &&
      z <= r.maxZ + PLAYER_RADIUS * 0.5
    ) {
      let t = 0;
      if (r.axis === 'x+') {
        t = (x - r.minX) / Math.max(0.001, r.maxX - r.minX);
      } else if (r.axis === 'x-') {
        t = (r.maxX - x) / Math.max(0.001, r.maxX - r.minX);
      } else if (r.axis === 'z+') {
        t = (z - r.minZ) / Math.max(0.001, r.maxZ - r.minZ);
      } else {
        t = (r.maxZ - z) / Math.max(0.001, r.maxZ - r.minZ);
      }
      t = Math.max(0, Math.min(1, t));
      const y = r.lowY + t * (r.highY - r.lowY);
      if (highest === null || y > highest) {
        highest = y;
      }
    }
  }
  return highest;
}

/**
 * Computes the highest walkable floor surface beneath the player at (x, z, feetY).
 */
export function getSupportingFloorY(
  x: number,
  z: number,
  feetY: number,
  colliders: AABB[] = STATIC_COLLIDERS,
  ramps: RampBox[] = RAMPS,
): number {
  let floorY = 0;
  const stepAllowance = 0.85;

  const rampY = getRampSurfaceY(x, z, ramps);
  if (rampY !== null && rampY <= feetY + stepAllowance + 0.45) {
    floorY = Math.max(floorY, rampY);
  }

  for (const box of colliders) {
    if (
      x + PLAYER_RADIUS > box.minX &&
      x - PLAYER_RADIUS < box.maxX &&
      z + PLAYER_RADIUS > box.minZ &&
      z - PLAYER_RADIUS < box.maxZ
    ) {
      if (box.maxY <= feetY + stepAllowance) {
        floorY = Math.max(floorY, box.maxY);
      }
    }
  }

  return floorY;
}

/**
 * Resolves horizontal cylinder-vs-AABB collisions with smooth wall sliding and step-up.
 */
export function resolveHorizontalCollisions(
  x: number,
  y: number,
  z: number,
  radius: number = PLAYER_RADIUS,
  colliders: AABB[] = STATIC_COLLIDERS,
): { x: number; z: number } {
  let rx = x;
  let rz = z;
  const stepUpHeight = 0.72;

  for (const box of colliders) {
    if (y >= box.maxY - stepUpHeight || y + PLAYER_HEIGHT <= box.minY + 0.05) {
      continue;
    }

    const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 0.000001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        const penLeft = Math.abs(rx - box.minX);
        const penRight = Math.abs(box.maxX - rx);
        const penFront = Math.abs(rz - box.minZ);
        const penBack = Math.abs(box.maxZ - rz);
        const minPen = Math.min(penLeft, penRight, penFront, penBack);
        if (minPen === penLeft) rx = box.minX - radius;
        else if (minPen === penRight) rx = box.maxX + radius;
        else if (minPen === penFront) rz = box.minZ - radius;
        else rz = box.maxZ + radius;
      }
    }
  }

  const bound = ARENA_HALF_SIZE - radius;
  rx = Math.max(-bound, Math.min(bound, rx));
  rz = Math.max(-bound, Math.min(bound, rz));

  return { x: rx, z: rz };
}

/**
 * Advances high-speed arcade FPS physics (snappy acceleration, sprint, slide-boost, double-jump, smooth ramps).
 */
export function stepPlayerMovement(
  state: MovementState,
  input: MoveInput,
  dt: number,
  colliders: AABB[] = STATIC_COLLIDERS,
  ramps: RampBox[] = RAMPS,
): MovementState {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  let {
    x, y, z, vx, vy, vz,
    grounded, coyoteTimer, jumpBufferTimer,
    jumpsRemaining, slideTimer, slideCooldown, slideDirX, slideDirZ,
  } = state;

  slideCooldown = Math.max(0, slideCooldown - safeDt);

  if (grounded) {
    coyoteTimer = 0.14;
    jumpsRemaining = 2;
  } else {
    coyoteTimer = Math.max(0, coyoteTimer - safeDt);
  }

  if (input.jumpPressed) {
    jumpBufferTimer = 0.15;
  } else {
    jumpBufferTimer = Math.max(0, jumpBufferTimer - safeDt);
  }

  // Forward/Right vectors in Three.js camera yaw space (yaw = 0 looks along -Z)
  const sinY = Math.sin(input.yaw);
  const cosY = Math.cos(input.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  let wishX = fwdX * input.forward + rightX * input.right;
  let wishZ = fwdZ * input.forward + rightZ * input.right;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 0.001) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  // Trigger high-speed Repuls-style slide boost when pressing Crouch while sprinting on ground
  if (input.crouchPressed && grounded && slideCooldown <= 0 && wishLen > 0.2) {
    slideTimer = 0.48;
    slideCooldown = 0.95;
    slideDirX = wishX;
    slideDirZ = wishZ;
    vx = slideDirX * SLIDE_BOOST_SPEED * input.speedMultiplier;
    vz = slideDirZ * SLIDE_BOOST_SPEED * input.speedMultiplier;
  }

  if (slideTimer > 0) {
    slideTimer = Math.max(0, slideTimer - safeDt);
    // Smooth momentum decay during slide + slight steering
    const slideSpeed = (SLIDE_BOOST_SPEED * (0.58 + 0.42 * (slideTimer / 0.48))) * input.speedMultiplier;
    vx = slideDirX * slideSpeed + wishX * 2.2;
    vz = slideDirZ * slideSpeed + wishZ * 2.2;
    if (!input.crouchHeld && slideTimer < 0.28) {
      slideTimer = 0;
    }
  } else {
    const sprintBoost = input.sprint && input.forward > 0.1 ? SPRINT_MULTIPLIER : 1.0;
    const crouchScale = input.crouchHeld && grounded ? 0.62 : 1.0;
    const targetSpeed = BASE_WALK_SPEED * sprintBoost * crouchScale * input.speedMultiplier;
    const targetVx = wishX * targetSpeed;
    const targetVz = wishZ * targetSpeed;

    // Snappy arcade acceleration both on ground AND in mid-air (zero sluggish feeling)
    const accel = grounded ? 24 : 13.5;
    const blend = 1 - Math.exp(-accel * safeDt);
    vx += (targetVx - vx) * blend;
    vz += (targetVz - vz) * blend;
  }

  // Jump + Slide-Jump + Double-Jump (Exo-Boost)
  if (jumpBufferTimer > 0) {
    if (coyoteTimer > 0) {
      // Ground / Coyote / Slide-Jump (preserves slide boost momentum into air!)
      vy = JUMP_SPEED;
      if (slideTimer > 0) {
        vx *= 1.1;
        vz *= 1.1;
        slideTimer = 0;
      }
      grounded = false;
      coyoteTimer = 0;
      jumpBufferTimer = 0;
      jumpsRemaining = 1;
    } else if (jumpsRemaining > 0) {
      // Snappy mid-air Double-Jump!
      vy = DOUBLE_JUMP_SPEED;
      if (wishLen > 0.1) {
        vx = wishX * BASE_WALK_SPEED * 1.25 * input.speedMultiplier;
        vz = wishZ * BASE_WALK_SPEED * 1.25 * input.speedMultiplier;
      }
      jumpsRemaining = 0;
      jumpBufferTimer = 0;
    }
  }

  // Variable jump height cut when jump released early
  if (!input.jumpHeld && vy > 5.0) {
    vy *= 0.88;
  }

  // Crisp gravity
  vy -= GRAVITY * safeDt;

  // Apply horizontal motion & resolve wall collisions (with 2-pass smooth corner sliding)
  const nextX = x + vx * safeDt;
  const nextZ = z + vz * safeDt;
  const resolved = resolveHorizontalCollisions(nextX, y, nextZ, PLAYER_RADIUS, colliders);
  x = resolved.x;
  z = resolved.z;

  // Vertical motion & ceiling/floor checks
  const floorY = getSupportingFloorY(x, z, y, colliders, ramps);
  let nextY = y + vy * safeDt;

  for (const box of colliders) {
    if (
      x + PLAYER_RADIUS > box.minX &&
      x - PLAYER_RADIUS < box.maxX &&
      z + PLAYER_RADIUS > box.minZ &&
      z - PLAYER_RADIUS < box.maxZ
    ) {
      if (y + PLAYER_HEIGHT <= box.minY + 0.15 && nextY + PLAYER_HEIGHT > box.minY) {
        nextY = box.minY - PLAYER_HEIGHT;
        if (vy > 0) vy = 0;
      }
    }
  }

  if (nextY <= floorY) {
    nextY = floorY;
    vy = 0;
    grounded = true;
    jumpsRemaining = 2;
  } else if (grounded && nextY - floorY < 0.45 && vy <= 0) {
    // Keep player smoothly glued when sprinting down sloped ramps
    nextY = floorY;
    vy = 0;
    grounded = true;
  } else {
    grounded = false;
  }

  return {
    x,
    y: nextY,
    z,
    vx,
    vy,
    vz,
    grounded,
    coyoteTimer,
    jumpBufferTimer,
    jumpsRemaining,
    slideTimer,
    slideCooldown,
    slideDirX,
    slideDirZ,
  };
}

/**
 * Ray-AABB intersection returning nearest hit distance t >= 0, or null if no hit.
 */
export function rayIntersectAABB(
  origin: Vec3,
  dir: Vec3,
  box: AABB,
  maxDist: number,
): number | null {
  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dir.x) < 1e-8) {
    if (origin.x < box.minX || origin.x > box.maxX) return null;
  } else {
    const invD = 1 / dir.x;
    let t1 = (box.minX - origin.x) * invD;
    let t2 = (box.maxX - origin.x) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dir.y) < 1e-8) {
    if (origin.y < box.minY || origin.y > box.maxY) return null;
  } else {
    const invD = 1 / dir.y;
    let t1 = (box.minY - origin.y) * invD;
    let t2 = (box.maxY - origin.y) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dir.z) < 1e-8) {
    if (origin.z < box.minZ || origin.z > box.maxZ) return null;
  } else {
    const invD = 1 / dir.z;
    let t1 = (box.minZ - origin.z) * invD;
    let t2 = (box.maxZ - origin.z) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin >= 0 && tmin <= maxDist ? tmin : null;
}

/**
 * Casts a ray against all static map colliders and returns nearest wall distance.
 */
export function raycastWorld(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  colliders: AABB[] = STATIC_COLLIDERS,
): number {
  let nearest = maxDist;
  for (const box of colliders) {
    const hit = rayIntersectAABB(origin, dir, box, nearest);
    if (hit !== null && hit < nearest) {
      nearest = hit;
    }
  }
  if (dir.y < -1e-6 && origin.y > 0) {
    const tGround = -origin.y / dir.y;
    if (tGround >= 0 && tGround < nearest) {
      nearest = tGround;
    }
  }
  return nearest;
}

/**
 * Checks whether point B is visible from point A without static wall obstruction.
 */
export function hasLineOfSight(
  a: Vec3,
  b: Vec3,
  colliders: AABB[] = STATIC_COLLIDERS,
): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.01) return true;
  const dir: Vec3 = { x: dx / dist, y: dy / dist, z: dz / dist };
  const hitDist = raycastWorld(a, dir, dist, colliders);
  return hitDist >= dist - 0.15;
}

/**
 * Server-side anti-cheat helper: validates and clamps incoming player movement delta.
 */
export function validateMovementStep(
  prev: Vec3,
  next: Vec3,
  dtSeconds: number,
): { accepted: boolean; clamped: Vec3 } {
  const safeDt = Math.max(0.016, Math.min(dtSeconds, 0.5));
  const horizDist = Math.hypot(next.x - prev.x, next.z - prev.z);
  const maxAllowedHoriz = MAX_LEGAL_SPEED * safeDt + 1.1;
  const bound = ARENA_HALF_SIZE - PLAYER_RADIUS;

  if (
    !Number.isFinite(next.x) ||
    !Number.isFinite(next.y) ||
    !Number.isFinite(next.z) ||
    next.y < -1 ||
    next.y > 18
  ) {
    return { accepted: false, clamped: { ...prev } };
  }

  let cx = Math.max(-bound, Math.min(bound, next.x));
  let cz = Math.max(-bound, Math.min(bound, next.z));
  const cy = Math.max(0, Math.min(14, next.y));

  if (horizDist > maxAllowedHoriz) {
    const scale = maxAllowedHoriz / horizDist;
    cx = prev.x + (cx - prev.x) * scale;
    cz = prev.z + (cz - prev.z) * scale;
    return { accepted: false, clamped: { x: cx, y: cy, z: cz } };
  }

  return { accepted: true, clamped: { x: cx, y: cy, z: cz } };
}
