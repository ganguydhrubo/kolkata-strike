import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDamageWithArmor,
  canDamageTarget,
  evaluateMatchWin,
  processFlagInteraction,
  SCORE_LIMIT,
  sortScoreboard,
} from './rules';
import { applyReload, computeWeaponDamage, createInitialLoadout, WEAPONS } from './weapons';
import type { CombatantStats, FlagState } from './types';

test('armor absorbs 55% of incoming damage and reduces HP accurately', () => {
  const res = applyDamageWithArmor(100, 50, 40);
  assert.equal(res.armor, 28); // absorbed 22
  assert.equal(res.hp, 82); // took 18
  assert.equal(res.eliminated, false);

  const lethal = applyDamageWithArmor(15, 0, 30);
  assert.equal(lethal.hp, 0);
  assert.equal(lethal.eliminated, true);
});

test('friendly fire is blocked in TDM/CTF but allowed in FFA', () => {
  assert.equal(canDamageTarget('tdm', 'p1', 'saffron', 'p2', 'saffron'), false);
  assert.equal(canDamageTarget('ctf', 'p1', 'emerald', 'p2', 'emerald'), false);
  assert.equal(canDamageTarget('tdm', 'p1', 'saffron', 'p2', 'emerald'), true);
  assert.equal(canDamageTarget('ffa', 'p1', 'none', 'p2', 'none'), true);
  assert.equal(canDamageTarget('ffa', 'p1', 'none', 'p1', 'none'), false);
});

test('weapon damage respects headshot multiplier, falloff, and max range', () => {
  const rifle = WEAPONS.agni7;
  const closeBody = computeWeaponDamage(rifle, 15, false);
  const closeHead = computeWeaponDamage(rifle, 15, true);
  const farBody = computeWeaponDamage(rifle, 95, false);
  const outOfRange = computeWeaponDamage(rifle, rifle.range + 10, false);

  assert.equal(closeBody, rifle.damage);
  assert.ok(closeHead > closeBody);
  assert.ok(farBody < closeBody && farBody > 0);
  assert.equal(outOfRange, 0);
});

test('reload transfers exact rounds from reserve without exceeding magSize', () => {
  const loadout = createInitialLoadout();
  const spent = { ...loadout.hooghly, ammoInMag: 2, ammoReserve: 10 };
  const reloaded = applyReload(spent);
  assert.equal(reloaded.ammoInMag, 5);
  assert.equal(reloaded.ammoReserve, 7);

  const lowReserve = { ...loadout.hooghly, ammoInMag: 1, ammoReserve: 2 };
  const partial = applyReload(lowReserve);
  assert.equal(partial.ammoInMag, 3);
  assert.equal(partial.ammoReserve, 0);
});

test('FFA and TDM win conditions trigger cleanly on score limit and timer expiration', () => {
  const fighters: CombatantStats[] = [
    {
      id: 'p1', name: 'Arjun', team: 'none', isBot: false,
      kills: SCORE_LIMIT.ffa, deaths: 3, captures: 0, score: SCORE_LIMIT.ffa * 100,
      hp: 100, maxHp: 100, armor: 50, maxArmor: 50, alive: true, weaponId: 'agni7',
    },
    {
      id: 'b1', name: 'Vikram', team: 'none', isBot: true,
      kills: 4, deaths: 8, captures: 0, score: 400,
      hp: 100, maxHp: 100, armor: 50, maxArmor: 50, alive: true, weaponId: 'banga9',
    },
  ];
  const ffaWin = evaluateMatchWin({
    mode: 'ffa',
    timeRemaining: 120,
    teamScores: { saffron: 0, emerald: 0 },
    combatants: fighters,
  });
  assert.equal(ffaWin.finished, true);
  assert.equal(ffaWin.winnerPlayerId, 'p1');
  assert.equal(ffaWin.reason, 'score_limit');

  const tdmTimeout = evaluateMatchWin({
    mode: 'tdm',
    timeRemaining: 0,
    teamScores: { saffron: 14, emerald: 18 },
    combatants: fighters,
  });
  assert.equal(tdmTimeout.finished, true);
  assert.equal(tdmTimeout.winnerTeam, 'emerald');
  assert.equal(tdmTimeout.reason, 'time_expired');
});

test('CTF pickup and capture loop scores cleanly', () => {
  const flags: Record<'saffron' | 'emerald', FlagState> = {
    saffron: { team: 'saffron', position: { x: -38, y: 0, z: 2 }, homePosition: { x: -38, y: 0, z: 2 }, carrierId: null, droppedTimer: 0, atBase: true },
    emerald: { team: 'emerald', position: { x: 38, y: 0, z: 2 }, homePosition: { x: 38, y: 0, z: 2 }, carrierId: null, droppedTimer: 0, atBase: true },
  };

  // Saffron player picks up Emerald flag
  const pick = processFlagInteraction('p1', 'Rohan', 'saffron', { x: 37.5, y: 0, z: 2 }, true, flags);
  assert.equal(flags.emerald.carrierId, 'p1');
  assert.equal(flags.emerald.atBase, false);
  assert.equal(pick.capturedByTeam, null);

  // Saffron player runs back to Saffron base and scores
  const cap = processFlagInteraction('p1', 'Rohan', 'saffron', { x: -37.5, y: 0, z: 2 }, true, flags);
  assert.equal(cap.capturedByTeam, 'saffron');
  assert.equal(flags.emerald.atBase, true);
  assert.equal(flags.emerald.carrierId, null);
});

test('scoreboard sorts by score, kills, then fewest deaths', () => {
  const list: CombatantStats[] = [
    { id: 'a', name: 'A', team: 'none', isBot: true, kills: 5, deaths: 4, captures: 0, score: 500, hp: 100, maxHp: 100, armor: 0, maxArmor: 50, alive: true, weaponId: 'agni7' },
    { id: 'b', name: 'B', team: 'none', isBot: false, kills: 5, deaths: 1, captures: 0, score: 500, hp: 100, maxHp: 100, armor: 0, maxArmor: 50, alive: true, weaponId: 'agni7' },
    { id: 'c', name: 'C', team: 'none', isBot: true, kills: 8, deaths: 2, captures: 0, score: 800, hp: 100, maxHp: 100, armor: 0, maxArmor: 50, alive: true, weaponId: 'agni7' },
  ];
  const sorted = sortScoreboard(list);
  assert.deepEqual(sorted.map((s) => s.id), ['c', 'b', 'a']);
});
