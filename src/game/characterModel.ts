import * as THREE from 'three';
import { createNameplateTexture } from './textures';
import type { BotArchetype, TeamId } from './types';

export interface CharacterVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  rightArm: THREE.Group;
  headMesh: THREE.Mesh;
  telegraphBeam: THREE.Mesh;
  nameSprite: THREE.Sprite;
  hitMaterials: THREE.MeshStandardMaterial[];
  setHitFlash: (active: boolean) => void;
  updateAnimation: (dt: number, speed: number, alive: boolean, koTimer: number, telegraphActive: boolean) => void;
  dispose: () => void;
}

export function createCharacterVisual(
  name: string,
  team: TeamId,
  archetype: BotArchetype | undefined,
  contactShadowTex: THREE.CanvasTexture,
): CharacterVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Team & role color identity
  let accentHex = 0xf4b41a;
  let accentCss = '#F4B41A';
  let vestHex = 0x2c333d;
  if (team === 'saffron') {
    accentHex = 0xff9933;
    accentCss = '#FF9933';
    vestHex = 0x3d2a1d;
  } else if (team === 'emerald') {
    accentHex = 0x16a34a;
    accentCss = '#22C55E';
    vestHex = 0x19362b;
  } else if (archetype === 'rusher') {
    accentHex = 0xe85d2a;
    accentCss = '#E85D2A';
  } else if (archetype === 'marksman') {
    accentHex = 0x38bdf8;
    accentCss = '#38BDF8';
  }

  const vestMat = new THREE.MeshStandardMaterial({ color: vestHex, roughness: 0.72, metalness: 0.12 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45, metalness: 0.18 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x22262d, roughness: 0.82, metalness: 0.05 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc28e64, roughness: 0.72, metalness: 0.02 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x15191f, roughness: 0.15, metalness: 0.8 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x2e343c, roughness: 0.35, metalness: 0.75 });

  const hitMaterials = [vestMat, accentMat, pantsMat, skinMat];

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.5 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  // Legs (articulated around hip)
  const legGeo = new THREE.BoxGeometry(0.22, 0.76, 0.24);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.15, 0.38, 0);
  leftLeg.castShadow = true;
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.15, 0.38, 0);
  rightLeg.castShadow = true;
  bodyGroup.add(rightLeg);

  // Tactical Torso & Chest Plate
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.64, 0.32), vestMat);
  torso.position.y = 1.08;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Team Scarf / Shoulder Pauldrons
  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.16, 0.36), accentMat);
  shoulders.position.y = 1.32;
  bodyGroup.add(shoulders);

  // Head + Tactical Helmet + Visor
  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), skinMat);
  headMesh.position.y = 1.58;
  headMesh.castShadow = true;
  bodyGroup.add(headMesh);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.18, 0.37), accentMat);
  helmet.position.y = 1.69;
  bodyGroup.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.06), visorMat);
  visor.position.set(0, 1.6, -0.17);
  bodyGroup.add(visor);

  // Left arm
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.18), vestMat);
  leftArm.position.set(-0.36, 1.08, -0.06);
  leftArm.rotation.x = 0.45;
  bodyGroup.add(leftArm);

  // Right arm holding weapon silhouette
  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 1.24, 0);
  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.18), vestMat);
  armMesh.position.set(0, -0.16, -0.14);
  armMesh.rotation.x = 1.1;
  rightArm.add(armMesh);

  const gunLength = archetype === 'marksman' ? 0.92 : archetype === 'rusher' ? 0.48 : 0.68;
  const weaponBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, gunLength), gunMat);
  weaponBody.position.set(-0.06, -0.12, -0.44);
  rightArm.add(weaponBody);
  bodyGroup.add(rightArm);

  // Marksman / Sniper Aim Windup Telegraph Laser Beam (0.35s warning before high-damage shot!)
  const telegraphMat = new THREE.MeshBasicMaterial({
    color: 0xff3b30,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const telegraphBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 24, 6), telegraphMat);
  telegraphBeam.rotation.x = Math.PI / 2;
  telegraphBeam.position.set(0.26, 1.28, -12.4);
  telegraphBeam.visible = false;
  bodyGroup.add(telegraphBeam);

  // Overhead Nameplate Sprite
  const nameTex = createNameplateTexture(name, accentCss);
  const nameSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: nameTex, transparent: true, depthTest: true }),
  );
  nameSprite.scale.set(1.55, 0.34, 1);
  nameSprite.position.set(0, 2.22, 0);
  root.add(nameSprite);

  let stridePhase = 0;

  const setHitFlash = (active: boolean) => {
    for (const m of hitMaterials) {
      m.emissive.setHex(active ? 0xffffff : 0x000000);
      m.emissiveIntensity = active ? 0.85 : 0;
    }
  };

  const updateAnimation = (
    dt: number,
    speed: number,
    alive: boolean,
    koTimer: number,
    telegraphActive: boolean,
  ) => {
    telegraphBeam.visible = alive && telegraphActive;
    nameSprite.visible = alive;

    if (!alive) {
      // Smooth 0.35s KO topple onto back
      const fallProgress = Math.min(1, koTimer / 0.35);
      bodyGroup.rotation.x = THREE.MathUtils.lerp(0, Math.PI / 2, fallProgress);
      bodyGroup.position.y = THREE.MathUtils.lerp(0, 0.2, fallProgress);
      return;
    }

    bodyGroup.rotation.x = 0;
    bodyGroup.position.y = 0;

    if (speed > 0.2) {
      stridePhase += dt * speed * 1.9;
      const swing = Math.sin(stridePhase) * 0.55;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      bodyGroup.position.y = Math.abs(Math.cos(stridePhase)) * 0.05;
    } else {
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, Math.min(1, dt * 10));
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, Math.min(1, dt * 10));
    }
  };

  const dispose = () => {
    nameTex.dispose();
    nameSprite.material.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    rightArm,
    headMesh,
    telegraphBeam,
    nameSprite,
    hitMaterials,
    setHitFlash,
    updateAnimation,
    dispose,
  };
}
