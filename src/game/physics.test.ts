import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialMovementState,
  getRampSurfaceY,
  hasLineOfSight,
  raycastWorld,
  stepPlayerMovement,
  validateMovementStep,
} from './physics';
import { SPAWN_POINTS, STATIC_COLLIDERS } from './mapData';

test('primary spawn point is clear, grounded, and has open line of sight toward center landmark', () => {
  const spawn = SPAWN_POINTS[0];
  const eye = { x: spawn.x, y: spawn.y + 1.62, z: spawn.z };
  const centerView = { x: 0, y: 1.62, z: 4 };
  assert.equal(hasLineOfSight(eye, centerView, STATIC_COLLIDERS), true);
});

test('walking up Howrah bridge ramp smoothly elevates player to bridge deck height', () => {
  const yStart = getRampSurfaceY(-34, -35);
  const yMid = getRampSurfaceY(-29, -35);
  const yTop = getRampSurfaceY(-24, -35);
  assert.ok(yStart !== null && Math.abs(yStart - 0) < 0.05);
  assert.ok(yMid !== null && Math.abs(yMid - 2.1) < 0.1);
  assert.ok(yTop !== null && Math.abs(yTop - 4.2) < 0.05);
});

test('player movement sprints rapidly along -Z, executes double-jump, and slide-boosts', () => {
  let state = createInitialMovementState(0, 0, 16);

  // Trigger slide boost forward
  state = stepPlayerMovement(
    state,
    {
      forward: 1, right: 0, yaw: 0, sprint: true,
      crouchPressed: true, crouchHeld: true,
      jumpPressed: false, jumpHeld: false, speedMultiplier: 1,
    },
    0.03,
  );
  assert.ok(state.slideTimer > 0.3, 'Expected slide boost to activate');
  assert.ok(Math.hypot(state.vx, state.vz) > 18, 'Expected high-speed slide velocity');

  // Jump out of slide, then double-jump in mid-air
  state = stepPlayerMovement(
    state,
    {
      forward: 1, right: 0, yaw: 0, sprint: true,
      crouchPressed: false, crouchHeld: false,
      jumpPressed: true, jumpHeld: true, speedMultiplier: 1,
    },
    0.03,
  );
  assert.equal(state.grounded, false);
  assert.equal(state.jumpsRemaining, 1);

  for (let i = 0; i < 6; i++) {
    state = stepPlayerMovement(
      state,
      {
        forward: 1, right: 0, yaw: 0, sprint: true,
        crouchPressed: false, crouchHeld: false,
        jumpPressed: i === 4, jumpHeld: true, speedMultiplier: 1,
      },
      0.03,
    );
  }
  assert.equal(state.jumpsRemaining, 0, 'Expected mid-air double jump to trigger');
  assert.ok(state.z < 12, `Expected fast forward travel along -Z, got z=${state.z}`);
});

test('raycastWorld detects solid Kolkata tram obstacle between south and north lanes', () => {
  const origin = { x: 0, y: 1.5, z: 6 };
  const dir = { x: 0, y: 0, z: -1 };
  const hit = raycastWorld(origin, dir, 40, STATIC_COLLIDERS);
  assert.ok(hit > 7.5 && hit < 10.0, `Expected hit on tram near 8.6m, got ${hit}`);
});

test('anti-cheat movement validation accepts fast slide steps and clamps teleportation hacks', () => {
  const ok = validateMovementStep({ x: 0, y: 0, z: 0 }, { x: 0.4, y: 0, z: -0.9 }, 0.05);
  assert.equal(ok.accepted, true);

  const cheat = validateMovementStep({ x: 0, y: 0, z: 0 }, { x: 35, y: 0, z: 0 }, 0.05);
  assert.equal(cheat.accepted, false);
  assert.ok(cheat.clamped.x < 3, `Expected teleport clamped, got x=${cheat.clamped.x}`);
});
