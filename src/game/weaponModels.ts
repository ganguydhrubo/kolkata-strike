import * as THREE from 'three';
import type { WeaponId } from './types';

export interface ViewModelRig {
  root: THREE.Group;
  muzzleSprite: THREE.Sprite;
  muzzleLight: THREE.PointLight;
  selectWeapon: (id: WeaponId) => void;
  triggerRecoil: (weaponId: WeaponId) => void;
  update: (
    dt: number,
    moveSpeedRatio: number,
    grounded: boolean,
    ads: boolean,
    reloading: boolean,
    reloadProgress: number,
    isSniperScoped: boolean,
    isSliding?: boolean,
    strafeTilt?: number,
    swayX?: number,
    swayY?: number,
  ) => void;
  dispose: () => void;
}

interface WeaponMaterials {
  gunmetal: THREE.MeshStandardMaterial;
  polymer: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  accentMarigold: THREE.MeshStandardMaterial;
  accentEmerald: THREE.MeshStandardMaterial;
  accentTerracotta: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  opticGlow: THREE.MeshStandardMaterial;
  sleeve: THREE.MeshStandardMaterial;
  glove: THREE.MeshStandardMaterial;
  cuffAccent: THREE.MeshStandardMaterial;
}

function addTacticalHands(g: THREE.Group, mat: WeaponMaterials, isPistol: boolean, foregripZ: number) {
  // Right shooting forearm & tactical glove tucked cleanly behind grip
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.068, 0.26), mat.sleeve);
  rightArm.position.set(0.055, -0.175, isPistol ? 0.24 : 0.28);
  rightArm.rotation.set(0.32, -0.16, 0.06);
  g.add(rightArm);

  const rightCuff = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.022), mat.cuffAccent);
  rightCuff.position.set(0.032, -0.132, isPistol ? 0.13 : 0.17);
  rightCuff.rotation.set(0.32, -0.16, 0.06);
  g.add(rightCuff);

  const rightGlove = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.076, 0.082), mat.glove);
  rightGlove.position.set(0.008, -0.095, isPistol ? 0.055 : 0.1);
  g.add(rightGlove);

  // Left gloved support hand cradling the underside of the handguard cleanly
  if (!isPistol) {
    const leftGlove = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.056, 0.098), mat.glove);
    leftGlove.position.set(-0.012, -0.052, foregripZ);
    leftGlove.rotation.z = 0.14;
    g.add(leftGlove);

    const leftCuff = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.058, 0.022), mat.cuffAccent);
    leftCuff.position.set(-0.036, -0.078, foregripZ + 0.075);
    leftCuff.rotation.set(0.28, -0.32, 0.14);
    g.add(leftCuff);

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.064, 0.28), mat.sleeve);
    leftArm.position.set(-0.082, -0.142, foregripZ + 0.21);
    leftArm.rotation.set(0.38, -0.34, 0.14);
    g.add(leftArm);
  }
}

function buildWeaponMesh(id: WeaponId, materials: WeaponMaterials): THREE.Group {
  const g = new THREE.Group();

  if (id === 'agni7') {
    // Agni-7 Assault Rifle (sculpted receiver, vented shroud, hollow reflex sight & glowing charging strip)
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.092, 0.44), materials.gunmetal);
    g.add(receiver);
    const upperCap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.022, 0.42), materials.polymer);
    upperCap.position.set(0, 0.052, -0.01);
    g.add(upperCap);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.074, 0.3), materials.polymer);
    handguard.position.set(0, 0.004, -0.35);
    g.add(handguard);
    // Side heat-vent accent strips
    for (const sx of [-0.036, 0.036]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.014, 0.24), materials.accentMarigold);
      strip.position.set(sx, 0.012, -0.35);
      g.add(strip);
    }
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.32, 8), materials.chrome);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.014, -0.55);
    g.add(barrel);
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.072), materials.gunmetal);
    brake.position.set(0, 0.014, -0.72);
    g.add(brake);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.21, 0.085), materials.polymer);
    mag.position.set(0, -0.135, -0.05);
    mag.rotation.x = 0.24;
    g.add(mag);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.065), materials.polymer);
    grip.position.set(0, -0.095, 0.11);
    grip.rotation.x = -0.25;
    g.add(grip);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.095, 0.26), materials.wood);
    stock.position.set(0, -0.02, 0.32);
    g.add(stock);
    // Hollow reflex sight housing + glowing reticle dot
    const sightBase = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.014, 0.07), materials.polymer);
    sightBase.position.set(0, 0.068, -0.03);
    g.add(sightBase);
    for (const sx of [-0.02, 0.02]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.038, 0.048), materials.gunmetal);
      post.position.set(sx, 0.09, -0.03);
      g.add(post);
    }
    const sightTop = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.007, 0.048), materials.gunmetal);
    sightTop.position.set(0, 0.109, -0.03);
    g.add(sightTop);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 6), materials.opticGlow);
    dot.position.set(0, 0.09, -0.03);
    g.add(dot);
    addTacticalHands(g, materials, false, -0.32);
  } else if (id === 'banga9') {
    // Banga-9 Compact SMG (rapid-fire emerald street shredder)
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.11, 0.36), materials.polymer);
    g.add(body);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.045, 0.36), materials.gunmetal);
    upper.position.set(0, 0.06, -0.01);
    g.add(upper);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 8), materials.chrome);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.26);
    g.add(barrel);
    const extMag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.28, 0.055), materials.gunmetal);
    extMag.position.set(0, -0.17, -0.09);
    extMag.rotation.x = 0.14;
    g.add(extMag);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.022, 0.24), materials.accentEmerald);
    stripe.position.set(0, 0.02, -0.04);
    g.add(stripe);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.028, 0.04), materials.opticGlow);
    sight.position.set(0, 0.095, -0.04);
    g.add(sight);
    addTacticalHands(g, materials, false, -0.16);
  } else if (id === 'hooghly') {
    // Hooghly Longshot Sniper Rifle
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.62), materials.gunmetal);
    g.add(chassis);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.56, 8), materials.chrome);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.55);
    g.add(barrel);
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.042, 0.09), materials.polymer);
    brake.position.set(0, 0.02, -0.84);
    g.add(brake);
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.34, 10), materials.polymer);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.105, -0.06);
    g.add(scopeTube);
    const scopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10), materials.opticGlow);
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(0, 0.105, 0.11);
    g.add(scopeLens);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.12, 0.32), materials.accentTerracotta);
    stock.position.set(0, -0.02, 0.42);
    g.add(stock);
    addTacticalHands(g, materials, false, -0.28);
  } else if (id === 'dakshina12') {
    // Dakshina-12 Street Breacher Shotgun
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.38), materials.gunmetal);
    g.add(receiver);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.48, 8), materials.chrome);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.028, -0.42);
    g.add(barrel);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.42, 8), materials.gunmetal);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, -0.022, -0.39);
    g.add(tube);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.075, 0.22), materials.wood);
    pump.position.set(0, -0.028, -0.34);
    g.add(pump);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.12, 0.3), materials.wood);
    stock.position.set(0, -0.03, 0.3);
    g.add(stock);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.024, 0.2), materials.accentMarigold);
    stripe.position.set(0, 0.055, -0.05);
    g.add(stripe);
    addTacticalHands(g, materials, false, -0.34);
  } else {
    // Shakti-45 Tactical Pistol
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.062, 0.26), materials.gunmetal);
    slide.position.set(0, 0.03, -0.04);
    g.add(slide);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.04, 0.23), materials.polymer);
    frame.position.set(0, -0.01, -0.03);
    g.add(frame);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.14, 0.072), materials.polymer);
    grip.position.set(0, -0.085, 0.045);
    grip.rotation.x = -0.22;
    g.add(grip);
    const accent = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.016, 0.14), materials.accentMarigold);
    accent.position.set(0, 0.03, -0.05);
    g.add(accent);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.016, 0.02), materials.opticGlow);
    sight.position.set(0, 0.068, 0.06);
    g.add(sight);
    addTacticalHands(g, materials, true, 0);
  }

  return g;
}

export function createViewModelRig(muzzleFlashTex: THREE.CanvasTexture): ViewModelRig {
  const root = new THREE.Group();
  const holder = new THREE.Group();
  root.add(holder);

  const materials: WeaponMaterials = {
    gunmetal: new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.3, metalness: 0.82 }),
    polymer: new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.72, metalness: 0.16 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x714222, roughness: 0.64, metalness: 0.06 }),
    accentMarigold: new THREE.MeshStandardMaterial({ color: 0xf4b41a, roughness: 0.3, metalness: 0.3, emissive: 0x6b4700, emissiveIntensity: 0.3 }),
    accentEmerald: new THREE.MeshStandardMaterial({ color: 0x1e6f5c, roughness: 0.36, metalness: 0.22, emissive: 0x0a3b2e, emissiveIntensity: 0.35 }),
    accentTerracotta: new THREE.MeshStandardMaterial({ color: 0xc85a32, roughness: 0.48, metalness: 0.15 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd0d8e0, roughness: 0.2, metalness: 0.92 }),
    opticGlow: new THREE.MeshStandardMaterial({ color: 0x4bffa5, emissive: 0x22c55e, emissiveIntensity: 2.2, roughness: 0.15 }),
    sleeve: new THREE.MeshStandardMaterial({ color: 0x232933, roughness: 0.85, metalness: 0.08 }),
    glove: new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.78, metalness: 0.14 }),
    cuffAccent: new THREE.MeshStandardMaterial({ color: 0xff8c22, roughness: 0.45, metalness: 0.15 }),
  };

  const models: Record<WeaponId, THREE.Group> = {
    agni7: buildWeaponMesh('agni7', materials),
    banga9: buildWeaponMesh('banga9', materials),
    hooghly: buildWeaponMesh('hooghly', materials),
    dakshina12: buildWeaponMesh('dakshina12', materials),
    shakti45: buildWeaponMesh('shakti45', materials),
  };

  for (const id of Object.keys(models) as WeaponId[]) {
    models[id].visible = id === 'agni7';
    holder.add(models[id]);
  }

  // Punchy Muzzle Flash Sprite + Dynamic Light
  const spriteMat = new THREE.SpriteMaterial({
    map: muzzleFlashTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0,
  });
  const muzzleSprite = new THREE.Sprite(spriteMat);
  muzzleSprite.scale.set(0.42, 0.42, 1);
  muzzleSprite.position.set(0, 0.03, -0.78);
  holder.add(muzzleSprite);

  const muzzleLight = new THREE.PointLight(0xffb84d, 0, 9, 2);
  muzzleLight.position.set(0, 0.06, -0.8);
  holder.add(muzzleLight);

  let activeWeapon: WeaponId = 'agni7';
  let recoilZ = 0;
  let recoilPitch = 0;
  let flashTimer = 0;
  let equipOffset = 0;
  let bobPhase = 0;

  const muzzleZMap: Record<WeaponId, number> = {
    agni7: -0.76,
    banga9: -0.4,
    hooghly: -0.92,
    dakshina12: -0.7,
    shakti45: -0.25,
  };

  const selectWeapon = (id: WeaponId) => {
    if (activeWeapon === id) return;
    activeWeapon = id;
    for (const k of Object.keys(models) as WeaponId[]) {
      models[k].visible = k === id;
    }
    muzzleSprite.position.z = muzzleZMap[id];
    muzzleLight.position.z = muzzleZMap[id];
    equipOffset = -0.26;
  };

  const triggerRecoil = (weaponId: WeaponId) => {
    const kickScale = weaponId === 'hooghly' || weaponId === 'dakshina12' ? 2.1 : weaponId === 'banga9' ? 0.75 : 1.15;
    recoilZ = Math.min(0.16, recoilZ + 0.052 * kickScale);
    recoilPitch = Math.min(0.28, recoilPitch + 0.095 * kickScale);
    flashTimer = 0.055;
    muzzleSprite.material.rotation = Math.random() * Math.PI * 2;
    const s = 0.34 + Math.random() * 0.22 * kickScale;
    muzzleSprite.scale.set(s, s, 1);
  };

  const update = (
    dt: number,
    moveSpeedRatio: number,
    grounded: boolean,
    ads: boolean,
    reloading: boolean,
    reloadProgress: number,
    isSniperScoped: boolean,
    isSliding = false,
    strafeTilt = 0,
    swayX = 0,
    swayY = 0,
  ) => {
    root.visible = !isSniperScoped;

    const damp = 1 - Math.exp(-16 * dt);
    recoilZ = THREE.MathUtils.lerp(recoilZ, 0, damp);
    recoilPitch = THREE.MathUtils.lerp(recoilPitch, 0, damp);
    equipOffset = THREE.MathUtils.lerp(equipOffset, 0, 1 - Math.exp(-13 * dt));

    if (flashTimer > 0) {
      flashTimer = Math.max(0, flashTimer - dt);
      const alpha = flashTimer / 0.055;
      spriteMat.opacity = alpha;
      muzzleLight.intensity = alpha * 6.5;
    } else {
      spriteMat.opacity = 0;
      muzzleLight.intensity = 0;
    }

    // Energetic Repuls-style sprint bob (suppressed smoothly during slide)
    if (grounded && !isSliding && moveSpeedRatio > 0.05) {
      bobPhase += dt * (8.5 + moveSpeedRatio * 5.2);
    }
    const bobAmp = grounded && !isSliding ? moveSpeedRatio * (ads ? 0.004 : 0.018) : 0.003;
    const bobX = Math.cos(bobPhase) * bobAmp;
    const bobY = Math.abs(Math.sin(bobPhase)) * bobAmp * 0.85;

    // Hipfire vs ADS vs Slide canted positioning
    const targetX = ads ? 0.0 : isSliding ? 0.22 : 0.26;
    const targetY = ads ? -0.12 : isSliding ? -0.2 : -0.22;
    const targetZ = ads ? -0.38 : isSliding ? -0.46 : -0.52;

    // Reload dip & tilt
    const reloadDip = reloading ? Math.sin(reloadProgress * Math.PI) * 0.16 : 0;
    const reloadRoll = reloading ? Math.sin(reloadProgress * Math.PI) * 0.72 : 0;
    const slideCant = isSliding && !ads ? 0.34 : 0;

    holder.position.x = THREE.MathUtils.lerp(holder.position.x, targetX + bobX + swayX * 0.035, damp);
    holder.position.y = THREE.MathUtils.lerp(holder.position.y, targetY - bobY + equipOffset - reloadDip + swayY * 0.025, damp);
    holder.position.z = THREE.MathUtils.lerp(holder.position.z, targetZ + recoilZ, damp);

    holder.rotation.x = THREE.MathUtils.lerp(holder.rotation.x, recoilPitch - reloadDip * 1.4, damp);
    holder.rotation.y = THREE.MathUtils.lerp(holder.rotation.y, -swayX * 0.08, damp);
    holder.rotation.z = THREE.MathUtils.lerp(holder.rotation.z, reloadRoll + slideCant - strafeTilt * 0.9, damp);
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    Object.values(materials).forEach((m) => m.dispose());
    spriteMat.dispose();
  };

  return {
    root,
    muzzleSprite,
    muzzleLight,
    selectWeapon,
    triggerRecoil,
    update,
    dispose,
  };
}
