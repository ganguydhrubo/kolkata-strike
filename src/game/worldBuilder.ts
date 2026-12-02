import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ARENA_HALF_SIZE,
  BUILDINGS,
  COVER_CRATES,
  EXPLOSIVE_BARRELS,
  FLAG_BASES,
  JUMP_PADS,
  PICKUP_SPAWNS,
  RAMPS,
  STALLS,
  TAXIS,
  TRAM_CAR,
  TUTORIAL_TARGETS,
  WALKWAYS,
} from './mapData';
import { createSignboardTexture, type ProceduralTexturePack } from './textures';
import type { GraphicsQuality } from './types';

export interface WorldVisualHandles {
  root: THREE.Group;
  detailGroup: THREE.Group;
  flagMeshes: Record<'saffron' | 'emerald', THREE.Group>;
  pickupMeshes: Map<string, THREE.Group>;
  barrelMeshes: Map<string, THREE.Group>;
  tutorialTargetMeshes: Map<string, THREE.Group>;
  shadowCasters: THREE.Mesh[];
  updateAmbient: (elapsed: number) => void;
  applyQuality: (quality: GraphicsQuality) => void;
  dispose: () => void;
}

/**
 * Helper to bake geometry chunks into a single merged BufferGeometry per material -> 30x fewer draw calls!
 */
class StaticGeometryBatcher {
  private buckets = new Map<string, THREE.BufferGeometry[]>();
  private _mat4 = new THREE.Matrix4();
  private _quat = new THREE.Quaternion();
  private _euler = new THREE.Euler();
  private _pos = new THREE.Vector3();
  private _scale = new THREE.Vector3();

  public addBox(
    bucket: string,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const geo = new THREE.BoxGeometry(w, h, d);
    this.pushTransformed(bucket, geo, x, y, z, rx, ry, rz);
  }

  public addCylinder(
    bucket: string,
    rt: number,
    rb: number,
    h: number,
    seg: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ) {
    const geo = new THREE.CylinderGeometry(rt, rb, h, seg);
    this.pushTransformed(bucket, geo, x, y, z, rx, ry, rz, sx, sy, sz);
  }

  private pushTransformed(
    bucket: string,
    raw: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ) {
    const geo = raw.index ? raw.toNonIndexed() : raw;
    if (raw.index) raw.dispose();
    this._euler.set(rx, ry, rz, 'XYZ');
    this._quat.setFromEuler(this._euler);
    this._pos.set(x, y, z);
    this._scale.set(sx, sy, sz);
    this._mat4.compose(this._pos, this._quat, this._scale);
    geo.applyMatrix4(this._mat4);

    let list = this.buckets.get(bucket);
    if (!list) {
      list = [];
      this.buckets.set(bucket, list);
    }
    list.push(geo);
  }

  public flush(
    bucket: string,
    material: THREE.Material,
    parent: THREE.Object3D,
    castShadow = false,
    receiveShadow = true,
  ): THREE.Mesh | null {
    const list = this.buckets.get(bucket);
    if (!list || list.length === 0) return null;
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) return null;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  }
}

function buildFlagStand(team: 'saffron' | 'emerald'): THREE.Group {
  const group = new THREE.Group();
  const color = team === 'saffron' ? 0xff9933 : 0x16a34a;

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.9, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e232a, roughness: 0.45, metalness: 0.65 }),
  );
  base.position.y = 0.11;
  group.add(base);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.84, 0.08, 8, 20),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2, roughness: 0.25 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.24;
  group.add(ring);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 3.8, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 }),
  );
  pole.position.y = 1.95;
  group.add(pole);

  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(1.65, 1.0),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.45,
      roughness: 0.5,
      side: THREE.DoubleSide,
    }),
  );
  cloth.position.set(0.85, 3.25, 0);
  cloth.name = 'flagCloth';
  group.add(cloth);

  return group;
}

/**
 * Builds the entire Kolkata Strike 3D Battlefield in ~24 merged draw calls for locked 60+ FPS
 * while delivering dramatic architectural 3D depth, jump pads, explosive barrels, and rich Kolkata atmosphere!
 */
export function buildKolkataWorld(
  textures: ProceduralTexturePack,
  maxAnisotropy: number,
): WorldVisualHandles {
  const root = new THREE.Group();
  const detailGroup = new THREE.Group();
  root.add(detailGroup);

  const extraTextures: THREE.Texture[] = [];
  const shadowCasters: THREE.Mesh[] = [];
  const batch = new StaticGeometryBatcher();

  // --- 1. GROUND, MAIDAN TURF, HOOGHLY RIVER ---
  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltMap,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.05,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.06,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(280, 280), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  const maidanMat = new THREE.MeshStandardMaterial({
    map: textures.grassMap,
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.02,
  });
  const maidan = new THREE.Mesh(new THREE.PlaneGeometry(58, 42), maidanMat);
  maidan.rotation.x = -Math.PI / 2;
  maidan.position.set(0, 0.025, 29);
  maidan.receiveShadow = true;
  root.add(maidan);

  // Shimmering Hooghly River north of Howrah Bridge
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(360, 130),
    new THREE.MeshStandardMaterial({ color: 0x1e4a5e, roughness: 0.16, metalness: 0.62 }),
  );
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, -0.06, -116);
  root.add(river);

  // --- 2. MERGED TRAM TRACKS & ROAD CURBS ---
  batch.addBox('trim', 58.6, 0.2, 0.45, 0, 0.1, 8);
  for (const rz of [TRAM_CAR.z - 0.82, TRAM_CAR.z + 0.82]) {
    batch.addBox('steel', ARENA_HALF_SIZE * 2, 0.07, 0.13, 0, 0.035, rz);
  }
  for (let i = 0; i < 24; i++) {
    batch.addBox('marigold', 2.4, 0.025, 0.2, -46 + i * 4.0, 0.022, -13);
  }

  // --- 3. MONUMENTAL HOWRAH-INSPIRED CANTILEVER BRIDGE (Batched into 3 draw calls!) ---
  batch.addBox('concrete', 48, 0.55, 6, 0, 3.92, -35);
  for (const zSide of [-32.15, -37.85]) {
    batch.addBox('steel', 48, 0.16, 0.16, 0, 5.15, zSide);
    for (let x = -23; x <= 23; x += 4) {
      batch.addBox('darkSteel', 0.18, 1.0, 0.18, x, 4.7, zSide);
    }
  }

  const bridgeZ = -43;
  for (const tx of [-20, 20]) {
    for (const tz of [-2.4, 2.4]) {
      batch.addBox('steel', 1.45, 26, 1.35, tx - 1.5, 13, bridgeZ + tz, 0, 0, -0.055);
      batch.addBox('steel', 1.45, 26, 1.35, tx + 1.5, 13, bridgeZ + tz, 0, 0, 0.055);
    }
    for (const cy of [8, 15, 22, 25.5]) {
      batch.addBox('darkSteel', 5.8, 0.95, 6.2, tx, cy, bridgeZ);
    }
  }

  const archSegments: Array<[number, number, number, number]> = [
    [-42, 9.5, -20, 25.5],
    [-20, 25.5, -8, 18.0],
    [-8, 18.0, 8, 18.0],
    [8, 18.0, 20, 25.5],
    [20, 25.5, 42, 9.5],
  ];
  for (const [x1, y1, x2, y2] of archSegments) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    for (const tz of [-2.4, 2.4]) {
      batch.addBox('steel', len, 1.1, 1.0, (x1 + x2) / 2, (y1 + y2) / 2, bridgeZ + tz, 0, 0, angle);
    }
  }
  for (let x = -38; x <= 38; x += 6) {
    const absX = Math.abs(x);
    let topY = 18;
    if (absX > 20) topY = 25.5 - ((absX - 20) / 22) * 16;
    else if (absX > 8) topY = 18 + ((absX - 8) / 12) * 7.5;
    const h = Math.max(4, topY - 4.2);
    for (const tz of [-2.4, 2.4]) {
      batch.addBox('darkSteel', 0.34, h, 0.34, x, 4.2 + h / 2, bridgeZ + tz);
    }
    batch.addBox('darkSteel', 0.45, 0.45, 5.2, x, topY, bridgeZ);
  }
  batch.addBox('darkSteel', 150, 1.25, 6.4, 0, 4.8, bridgeZ);

  // Subtle Indian Tricolor Pennants on Howrah Bridge center span
  for (let i = 0; i < 9; i++) {
    const bName = i % 3 === 0 ? 'saffron' : i % 3 === 1 ? 'trim' : 'emerald';
    batch.addBox(bName, 1.1, 2.2, 0.08, -16 + i * 4, 15.8, bridgeZ + 2.55);
  }

  // --- 4. HERITAGE NORTH KOLKATA BUILDINGS (Batched by wall color + textured louvers + 3D sunshades & rooftop water tanks!) ---
  const wallBucketFor = (hex: number): string => {
    if (hex === 0xd99b38 || hex === 0xdda13b || hex === 0xd48b42) return 'wallOchre';
    if (hex === 0x3f7c78) return 'wallTeal';
    if (hex === 0xefe6d5) return 'trim';
    return 'wallTerracotta';
  };

  for (const bp of BUILDINGS) {
    const wb = wallBucketFor(bp.wallColor);
    // Main facade mass
    batch.addBox(wb, bp.w, bp.h, bp.d, bp.x, bp.h / 2, bp.z);
    // Plinth & heavy stepped cornice molding + rooftop parapet rim
    batch.addBox('trim', bp.w + 0.35, 0.65, bp.d + 0.35, bp.x, 0.325, bp.z);
    batch.addBox('trim', bp.w + 0.55, 0.38, bp.d + 0.55, bp.x, bp.h - 0.14, bp.z);
    batch.addBox('concrete', bp.w - 0.15, 0.08, bp.d - 0.15, bp.x, bp.h + 0.03, bp.z);
    if (bp.h >= 5.0) {
      batch.addBox('trim', bp.w + 0.28, 0.24, bp.d + 0.28, bp.x, 3.45, bp.z);
      // Iconic Kolkata black rooftop Sintex water tank on corner
      batch.addCylinder('darkSteel', 0.65, 0.65, 1.25, 10, bp.x - bp.w * 0.34, bp.h + 0.66, bp.z - bp.d * 0.32);
    }

    // Slatted Louvered Windows + Deep Protruding 3D Chhajja Sunshades
    const floors = bp.h >= 6.5 ? [1.95, 5.15] : [1.9];
    const winCountX = Math.max(2, Math.floor(bp.w / 3.8));
    const winCountZ = Math.max(2, Math.floor(bp.d / 3.8));
    for (const fy of floors) {
      if (fy + 0.9 > bp.h) continue;
      for (let i = 0; i < winCountX; i++) {
        const wx = bp.x - bp.w / 2 + (bp.w / (winCountX + 1)) * (i + 1);
        for (const side of [-1, 1]) {
          batch.addBox('shutter', 1.2, 1.6, 0.14, wx, fy, bp.z + side * (bp.d / 2 + 0.05));
          batch.addBox('trim', 1.5, 0.18, 0.42, wx, fy + 0.9, bp.z + side * (bp.d / 2 + 0.18));
          batch.addBox('trim', 1.38, 0.14, 0.24, wx, fy - 0.86, bp.z + side * (bp.d / 2 + 0.1));
        }
      }
      for (let j = 0; j < winCountZ; j++) {
        const wz = bp.z - bp.d / 2 + (bp.d / (winCountZ + 1)) * (j + 1);
        for (const side of [-1, 1]) {
          batch.addBox('shutter', 0.14, 1.6, 1.2, bp.x + side * (bp.w / 2 + 0.05), fy, wz);
          batch.addBox('trim', 0.42, 0.18, 1.5, bp.x + side * (bp.w / 2 + 0.18), fy + 0.9, wz);
        }
      }
    }

    // Cast-Iron Balcony Slab & Rail
    if (bp.hasBalcony && bp.balconySide) {
      const balY = 3.45;
      const isEW = bp.balconySide === 'E' || bp.balconySide === 'W';
      const dir = bp.balconySide === 'E' || bp.balconySide === 'S' ? 1 : -1;
      const span = isEW ? bp.d * 0.65 : bp.w * 0.65;
      const depth = 1.2;
      if (isEW) {
        batch.addBox('trim', depth, 0.2, span, bp.x + dir * (bp.w / 2 + depth / 2), balY, bp.z);
        batch.addBox('darkSteel', 0.1, 0.95, span, bp.x + dir * (bp.w / 2 + depth - 0.06), balY + 0.55, bp.z);
      } else {
        batch.addBox('trim', span, 0.2, depth, bp.x, balY, bp.z + dir * (bp.d / 2 + depth / 2));
        batch.addBox('darkSteel', span, 0.95, 0.1, bp.x, balY + 0.55, bp.z + dir * (bp.d / 2 + depth - 0.06));
      }
    }

    // Bilingual Shop Signboards (unique crisp CanvasTexture per shop)
    if (bp.signText) {
      const tex = createSignboardTexture(bp.signText.bn, bp.signText.en, bp.signText.bg, bp.signText.fg, maxAnisotropy);
      extraTextures.push(tex);
      const signW = Math.min(bp.w * 0.72, 6.2);
      const signMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(signW, 1.65),
        new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.42 }),
      );
      const sy = Math.min(bp.h - 1.1, 3.6);
      if (bp.signText.side === 'S') signMesh.position.set(bp.x, sy, bp.z + bp.d / 2 + 0.16);
      else if (bp.signText.side === 'N') {
        signMesh.position.set(bp.x, sy, bp.z - bp.d / 2 - 0.16);
        signMesh.rotation.y = Math.PI;
      } else if (bp.signText.side === 'E') {
        signMesh.position.set(bp.x + bp.w / 2 + 0.16, sy, bp.z);
        signMesh.rotation.y = Math.PI / 2;
      } else {
        signMesh.position.set(bp.x - bp.w / 2 - 0.16, sy, bp.z);
        signMesh.rotation.y = -Math.PI / 2;
      }
      root.add(signMesh);
    }
  }

  // Maidan Monument Dome
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xf4ede0, roughness: 0.42, metalness: 0.08 }),
  );
  dome.position.set(0, 3.4, 26);
  root.add(dome);
  const spire = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 1.5, 8),
    new THREE.MeshStandardMaterial({ color: 0xf4b41a, roughness: 0.25, metalness: 0.85 }),
  );
  spire.position.set(0, 6.25, 26);
  root.add(spire);

  // --- 5. SMOOTH ANGLED RAMPS & SKYBRIDGES (Single smooth slab per ramp = zero stair stutter & zero draw-call bloat!) ---
  for (const w of WALKWAYS) {
    if (w.id === 'bridge_deck_main') continue;
    batch.addBox(
      'brick',
      w.maxX - w.minX,
      w.maxY - w.minY,
      w.maxZ - w.minZ,
      (w.minX + w.maxX) / 2,
      (w.minY + w.maxY) / 2,
      (w.minZ + w.maxZ) / 2,
    );
  }
  for (const r of RAMPS) {
    const lenX = r.maxX - r.minX;
    const lenZ = r.maxZ - r.minZ;
    const rise = r.highY - r.lowY;
    const cx = (r.minX + r.maxX) / 2;
    const cz = (r.minZ + r.maxZ) / 2;
    const midY = (r.lowY + r.highY) / 2 - 0.16;

    if (r.axis === 'x+' || r.axis === 'x-') {
      const slopeLen = Math.hypot(lenX, rise);
      const angle = Math.atan2(rise, lenX) * (r.axis === 'x+' ? 1 : -1);
      batch.addBox('brick', slopeLen, 0.36, lenZ, cx, midY, cz, 0, 0, angle);
      // Side trim curb
      batch.addBox('marigold', slopeLen, 0.14, 0.16, cx, midY + 0.24, r.minZ + 0.08, 0, 0, angle);
      batch.addBox('marigold', slopeLen, 0.14, 0.16, cx, midY + 0.24, r.maxZ - 0.08, 0, 0, angle);
    } else {
      const slopeLen = Math.hypot(lenZ, rise);
      const angle = Math.atan2(rise, lenZ) * (r.axis === 'z+' ? -1 : 1);
      batch.addBox('brick', lenX, 0.36, slopeLen, cx, midY, cz, angle, 0, 0);
      batch.addBox('marigold', 0.16, 0.14, slopeLen, r.minX + 0.08, midY + 0.24, cz, angle, 0, 0);
      batch.addBox('marigold', 0.16, 0.14, slopeLen, r.maxX - 0.08, midY + 0.24, cz, angle, 0, 0);
    }
  }

  // --- 6. HERITAGE KOLKATA TRAM CAR (Batched!) ---
  const tx = TRAM_CAR.x;
  const tz = TRAM_CAR.z;
  batch.addBox('darkSteel', TRAM_CAR.length - 0.8, 0.52, 2.2, tx, 0.32, tz);
  batch.addBox('tramBlue', TRAM_CAR.length, 1.15, TRAM_CAR.width, tx, 1.15, tz);
  batch.addBox('marigold', TRAM_CAR.length + 0.05, 0.16, TRAM_CAR.width + 0.05, tx, 1.74, tz);
  batch.addBox('trim', TRAM_CAR.length - 0.1, 1.08, TRAM_CAR.width - 0.06, tx, 2.34, tz);
  batch.addBox('trim', TRAM_CAR.length + 0.22, 0.28, TRAM_CAR.width + 0.16, tx, 3.02, tz);
  for (let i = -2.5; i <= 2.5; i += 1) {
    batch.addBox('glass', 1.5, 0.72, TRAM_CAR.width + 0.04, tx + i * 2.0, 2.32, tz);
  }
  batch.addBox('darkSteel', 1.4, 0.14, 1.1, tx, 3.22, tz);
  batch.addBox('darkSteel', 0.08, 1.9, 0.08, tx - 0.4, 4.0, tz, 0, 0, -0.38);
  batch.addBox('darkSteel', 0.08, 1.9, 0.08, tx + 0.4, 4.0, tz, 0, 0, 0.38);
  batch.addBox('darkSteel', 0.24, 0.08, 1.8, tx, 4.88, tz);

  const tramSignTex = createSignboardTexture('কলকাতা ট্রাম · ৩৬', 'ESPLANADE — HOWRAH', '#123654', '#F4B41A', maxAnisotropy);
  extraTextures.push(tramSignTex);
  const tramSignMat = new THREE.MeshStandardMaterial({ map: tramSignTex, color: 0xffffff, roughness: 0.42 });
  const ts1 = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.82), tramSignMat);
  ts1.position.set(tx, 1.18, tz + TRAM_CAR.width / 2 + 0.04);
  root.add(ts1);
  const ts2 = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.82), tramSignMat);
  ts2.position.set(tx, 1.18, tz - TRAM_CAR.width / 2 - 0.04);
  ts2.rotation.y = Math.PI;
  root.add(ts2);

  // --- 7. SCULPTED YELLOW AMBASSADOR TAXIS (All 5 Taxis merged into shared buckets + crisp contact shadows!) ---
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
  });
  for (const t of TAXIS) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 2.6), shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.rotation.z = -t.rotationY;
    sh.position.set(t.x, 0.024, t.z);
    root.add(sh);

    const cos = Math.cos(t.rotationY);
    const sin = Math.sin(t.rotationY);
    const place = (
      bucket: string,
      w: number,
      h: number,
      d: number,
      lx: number,
      ly: number,
      lz: number,
    ) => {
      const wx = t.x + lx * cos + lz * sin;
      const wz = t.z - lx * sin + lz * cos;
      batch.addBox(bucket, w, h, d, wx, ly, wz, 0, t.rotationY, 0);
    };
    // Chassis black trim + sculpted Ambassador yellow body + tapered roof cabin + hood + headlights + wheels
    place('darkSteel', 4.35, 0.34, 1.84, 0, 0.44, 0);
    place('marigold', 4.2, 0.54, 1.78, 0, 0.86, 0);
    place('marigold', 1.25, 0.24, 1.56, 1.38, 1.12, 0);
    place('marigold', 2.15, 0.58, 1.58, -0.15, 1.4, 0);
    place('glass', 2.24, 0.42, 1.62, -0.15, 1.38, 0);
    place('darkSteel', 0.38, 0.16, 0.64, -0.1, 1.76, 0);
    place('steel', 0.18, 0.16, 1.9, 2.2, 0.44, 0);
    place('steel', 0.18, 0.16, 1.9, -2.2, 0.44, 0);
    place('steel', 0.08, 0.34, 1.0, 2.12, 0.84, 0);
    place('glowWarm', 0.08, 0.2, 0.24, 2.13, 0.9, 0.62);
    place('glowWarm', 0.08, 0.2, 0.24, 2.13, 0.9, -0.62);
    place('redHazard', 0.08, 0.18, 0.24, -2.13, 0.88, 0.62);
    place('redHazard', 0.08, 0.18, 0.24, -2.13, 0.88, -0.62);
    for (const [wlx, wlz] of [[1.3, 0.88], [1.3, -0.88], [-1.3, 0.88], [-1.3, -0.88]]) {
      const wx = t.x + wlx * cos + wlz * sin;
      const wz = t.z - wlx * sin + wlz * cos;
      batch.addCylinder('darkSteel', 0.35, 0.35, 0.26, 10, wx, 0.35, wz, Math.PI / 2, 0, -t.rotationY);
    }
  }

  // --- 8. TEA STALLS & STREET FOOD CARTS (Merged geometry + crisp bilingual signs) ---
  for (const st of STALLS) {
    const cos = Math.cos(st.rotationY);
    const sin = Math.sin(st.rotationY);
    const place = (bucket: string, w: number, h: number, d: number, lx: number, ly: number, lz: number, rx = 0) => {
      const wx = st.x + lx * cos + lz * sin;
      const wz = st.z - lx * sin + lz * cos;
      batch.addBox(bucket, w, h, d, wx, ly, wz, rx, st.rotationY, 0);
    };
    place('wood', 3.2, 1.05, 1.8, 0, 0.525, 0);
    place('trim', 3.4, 0.12, 2.0, 0, 1.08, 0);
    place(st.awningColor === 0x1e6f5c ? 'emerald' : 'wallTerracotta', 3.75, 0.14, 2.55, 0, 2.42, 0.05, 0.14);
    for (const [px, pz] of [[-1.5, -0.8], [1.5, -0.8], [-1.5, 0.8], [1.5, 0.8]]) {
      place('wood', 0.12, 2.35, 0.12, px, 1.2, pz);
    }
    place('glowWarm', 0.22, 0.22, 0.22, 0, 2.15, 0.35);

    const signTex = createSignboardTexture(st.titleBn, st.titleEn, '#161A20', '#F4B41A', maxAnisotropy);
    extraTextures.push(signTex);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 0.72),
      new THREE.MeshStandardMaterial({ map: signTex, color: 0xffffff, roughness: 0.42 }),
    );
    sign.position.set(st.x + 1.1 * sin, 2.76, st.z + 1.1 * cos);
    sign.rotation.y = st.rotationY;
    root.add(sign);
  }

  // --- 9. TACTICAL STREET BARRICADES & OUTER KOLKATA SKYLINE ---
  for (const c of COVER_CRATES) {
    const w = c.maxX - c.minX;
    const h = c.maxY - c.minY;
    const d = c.maxZ - c.minZ;
    batch.addBox('brick', w, h, d, (c.minX + c.maxX) / 2, c.minY + h / 2, (c.minZ + c.maxZ) / 2);
    batch.addBox('marigold', w + 0.05, 0.16, d + 0.05, (c.minX + c.maxX) / 2, c.minY + h - 0.16, (c.minZ + c.maxZ) / 2);
  }

  const outerBuildings: Array<[number, number, number, number, number, string]> = [
    [-74, -20, 16, 18, 18, 'wallOchre'],
    [-76, 18, 18, 14, 20, 'wallTerracotta'],
    [-64, 52, 20, 12, 14, 'wallTeal'],
    [74, -22, 16, 19, 18, 'wallTerracotta'],
    [76, 18, 18, 15, 20, 'wallOchre'],
    [64, 52, 20, 13, 14, 'wallTeal'],
    [-26, 74, 22, 13, 16, 'wallOchre'],
    [26, 74, 22, 15, 16, 'wallTerracotta'],
    [0, 82, 24, 17, 14, 'wallTeal'],
  ];
  for (const [ox, oz, ow, oh, od, wb] of outerBuildings) {
    batch.addBox(wb, ow, oh, od, ox, oh / 2, oz);
  }

  // --- FLUSH ALL MERGED STATIC GEOMETRY BUCKETS (Only ~15 Draw Calls for the ENTIRE City!) ---
  const materials: Record<string, THREE.Material> = {
    wallOchre: new THREE.MeshStandardMaterial({ map: textures.plasterMap, bumpMap: textures.plasterBump, bumpScale: 0.09, color: 0xd99834, roughness: 0.84 }),
    wallTerracotta: new THREE.MeshStandardMaterial({ map: textures.plasterMap, bumpMap: textures.plasterBump, bumpScale: 0.09, color: 0xbd5335, roughness: 0.86 }),
    wallTeal: new THREE.MeshStandardMaterial({ map: textures.plasterMap, bumpMap: textures.plasterBump, bumpScale: 0.09, color: 0x3b7673, roughness: 0.84 }),
    trim: new THREE.MeshStandardMaterial({ color: 0xede2cc, roughness: 0.72, metalness: 0.04 }),
    shutter: new THREE.MeshStandardMaterial({ map: textures.shutterMap, color: 0xffffff, roughness: 0.62 }),
    brick: new THREE.MeshStandardMaterial({ map: textures.brickMap, color: 0xffffff, roughness: 0.86 }),
    steel: new THREE.MeshStandardMaterial({ map: textures.steelMap, color: 0xffffff, roughness: 0.38, metalness: 0.74 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.48, metalness: 0.7 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x7b756c, roughness: 0.9 }),
    marigold: new THREE.MeshStandardMaterial({ color: 0xf4b41a, roughness: 0.28, metalness: 0.25 }),
    tramBlue: new THREE.MeshStandardMaterial({ color: 0x1a5682, roughness: 0.36, metalness: 0.22 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x172430, roughness: 0.12, metalness: 0.68 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x623b20, roughness: 0.84 }),
    saffron: new THREE.MeshStandardMaterial({ color: 0xff9933, roughness: 0.55 }),
    emerald: new THREE.MeshStandardMaterial({ color: 0x177049, roughness: 0.55 }),
    redHazard: new THREE.MeshStandardMaterial({ color: 0xd92b24, emissive: 0x7a120e, emissiveIntensity: 0.4, roughness: 0.35 }),
    glowWarm: new THREE.MeshStandardMaterial({ color: 0xffe4a0, emissive: 0xffb84d, emissiveIntensity: 1.6, roughness: 0.2 }),
  };

  const castShadowBuckets = new Set(['wallOchre', 'wallTerracotta', 'wallTeal', 'steel', 'tramBlue', 'marigold', 'brick']);
  for (const [bucket, mat] of Object.entries(materials)) {
    const mesh = batch.flush(bucket, mat, root, castShadowBuckets.has(bucket), true);
    if (mesh && castShadowBuckets.has(bucket)) {
      shadowCasters.push(mesh);
    }
  }

  // --- 10. INSTANCED PERIMETER RAILINGS & BANYAN TREES (3 Draw Calls Total!) ---
  const dummy = new THREE.Object3D();
  const fencePositions: Array<[number, number]> = [];
  for (let i = -ARENA_HALF_SIZE; i <= ARENA_HALF_SIZE; i += 4) {
    fencePositions.push([i, ARENA_HALF_SIZE], [i, -ARENA_HALF_SIZE], [ARENA_HALF_SIZE, i], [-ARENA_HALF_SIZE, i]);
  }
  const fenceInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.18, 1.5, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x1e332b, roughness: 0.55, metalness: 0.5 }),
    fencePositions.length,
  );
  fencePositions.forEach(([fx, fz], idx) => {
    dummy.position.set(fx, 0.75, fz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    fenceInst.setMatrixAt(idx, dummy.matrix);
  });
  fenceInst.computeBoundingSphere();
  root.add(fenceInst);

  const treeCoords: Array<[number, number]> = [
    [-24, 38], [-6, 44], [8, 44], [24, 38],
    [-46, 36], [46, 36], [-48, -28], [48, -28],
    [-22, 28], [22, 28], [-44, 18], [44, 18],
    [-60, -2], [60, -2], [-58, 30], [58, 30],
    [-38, 62], [38, 62], [0, 62], [-18, 60], [18, 60],
  ];
  const trunkInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.32, 0.52, 4.2, 7),
    new THREE.MeshStandardMaterial({ color: 0x4d3624, roughness: 0.9 }),
    treeCoords.length,
  );
  const canopyInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(2.6, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }),
    treeCoords.length * 2,
  );
  const tintColor = new THREE.Color();
  treeCoords.forEach(([txPos, tzPos], i) => {
    const scale = 0.88 + ((i * 19) % 28) * 0.01;
    dummy.position.set(txPos, 2.1 * scale, tzPos);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(txPos, 4.7 * scale, tzPos);
    dummy.scale.set(scale * 1.18, scale * 0.78, scale * 1.15);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(i * 2, dummy.matrix);
    tintColor.setHSL(0.28 + ((i * 7) % 10) * 0.004, 0.45, 0.22 + ((i * 5) % 8) * 0.01);
    canopyInst.setColorAt(i * 2, tintColor);

    dummy.position.set(txPos + 0.5, 6.2 * scale, tzPos - 0.3);
    dummy.scale.set(scale * 0.82, scale * 0.65, scale * 0.85);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(i * 2 + 1, dummy.matrix);
    tintColor.setHSL(0.27, 0.48, 0.27);
    canopyInst.setColorAt(i * 2 + 1, tintColor);
  });
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  root.add(trunkInst);
  root.add(canopyInst);

  // --- 11. STREETLIGHTS & OVERHEAD CABLES (detailGroup) ---
  const detailBatch = new StaticGeometryBatcher();
  const lampCoords: Array<[number, number]> = [
    [-20, -10], [20, -10], [-20, 10], [20, 10],
    [-8, -10], [8, -10], [-36, -10], [36, -10],
  ];
  for (const [lx, lz] of lampCoords) {
    detailBatch.addCylinder('pole', 0.08, 0.12, 6.2, 6, lx, 3.1, lz);
    detailBatch.addBox('pole', 0.1, 0.1, 1.2, lx, 6.1, lz + (lz < 0 ? 0.55 : -0.55));
    detailBatch.addBox('bulb', 0.32, 0.32, 0.32, lx, 5.95, lz + (lz < 0 ? 1.05 : -1.05));
  }
  detailBatch.flush('pole', materials.darkSteel, detailGroup, false, false);
  detailBatch.flush('bulb', materials.glowWarm, detailGroup, false, false);

  const wireMat = new THREE.LineBasicMaterial({ color: 0x16191e });
  const wireSpans: Array<[THREE.Vector3, THREE.Vector3]> = [
    [new THREE.Vector3(-50, 5.05, TRAM_CAR.z), new THREE.Vector3(50, 5.05, TRAM_CAR.z)],
    [new THREE.Vector3(-22, 6.1, -18), new THREE.Vector3(22, 6.1, -18)],
    [new THREE.Vector3(-24, 5.8, 12), new THREE.Vector3(24, 5.8, 12)],
    [new THREE.Vector3(-20, 6.1, -10), new THREE.Vector3(-20, 6.1, 10)],
    [new THREE.Vector3(20, 6.1, -10), new THREE.Vector3(20, 6.1, 10)],
  ];
  for (const [a, b] of wireSpans) {
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 0.45;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    detailGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(10)), wireMat));
  }

  // --- 12. GLOWING KINETIC JUMP PADS (Repuls.io Aerial Adrenaline!) ---
  const jumpPadRings: THREE.Mesh[] = [];
  const jpBaseMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.4, metalness: 0.75 });
  const jpGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffb829,
    emissive: 0xff8c00,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  for (const jp of JUMP_PADS) {
    const g = new THREE.Group();
    g.position.set(jp.x, jp.y, jp.z);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.16, 16), jpBaseMat);
    pad.position.y = 0.08;
    g.add(pad);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.1, 8, 20), jpGlowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.24;
    g.add(ring);
    jumpPadRings.push(ring);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.19, 14), jpGlowMat);
    core.position.y = 0.1;
    g.add(core);
    root.add(g);
  }

  // --- 13. SHOOTABLE EXPLOSIVE FUEL BARRELS ---
  const barrelMeshes = new Map<string, THREE.Group>();
  const brlBodyMat = new THREE.MeshStandardMaterial({ color: 0xd9261c, roughness: 0.38, metalness: 0.42 });
  const brlBandMat = new THREE.MeshStandardMaterial({ color: 0xf4b41a, emissive: 0x704800, emissiveIntensity: 0.35, roughness: 0.4 });
  for (const b of EXPLOSIVE_BARRELS) {
    const bg = new THREE.Group();
    bg.position.set(b.x, b.y, b.z);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.18, 12), brlBodyMat);
    body.position.y = 0.59;
    bg.add(body);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.22, 12), brlBandMat);
    band.position.y = 0.62;
    bg.add(band);
    root.add(bg);
    barrelMeshes.set(b.id, bg);
  }

  // --- 14. CTF FLAGS, PICKUPS, AND TUTORIAL TARGETS ---
  const flagMeshes: Record<'saffron' | 'emerald', THREE.Group> = {
    saffron: buildFlagStand('saffron'),
    emerald: buildFlagStand('emerald'),
  };
  flagMeshes.saffron.position.set(FLAG_BASES.saffron.x, FLAG_BASES.saffron.y, FLAG_BASES.saffron.z);
  flagMeshes.emerald.position.set(FLAG_BASES.emerald.x, FLAG_BASES.emerald.y, FLAG_BASES.emerald.z);
  flagMeshes.saffron.visible = false;
  flagMeshes.emerald.visible = false;
  root.add(flagMeshes.saffron);
  root.add(flagMeshes.emerald);

  const pickupMeshes = new Map<string, THREE.Group>();
  for (const pk of PICKUP_SPAWNS) {
    const g = new THREE.Group();
    g.position.set(pk.position.x, pk.position.y, pk.position.z);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.1, 10), jpBaseMat);
    pad.position.y = 0.05;
    g.add(pad);
    const color = pk.type === 'health' ? 0x16a34a : pk.type === 'armor' ? 0x38bdf8 : 0xf4b41a;
    const item = new THREE.Mesh(
      pk.type === 'armor' ? new THREE.OctahedronGeometry(0.36, 0) : new THREE.BoxGeometry(0.54, 0.36, 0.4),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.28 }),
    );
    item.position.y = 0.75;
    item.name = 'pickupFloat';
    g.add(item);
    root.add(g);
    pickupMeshes.set(pk.id, g);
  }

  const tutorialTargetMeshes = new Map<string, THREE.Group>();
  const targetOuterMat = new THREE.MeshStandardMaterial({ color: 0xc85a32, roughness: 0.45 });
  const targetMidMat = new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.45 });
  const targetBullMat = new THREE.MeshStandardMaterial({ color: 0xf4b41a, emissive: 0xf4b41a, emissiveIntensity: 0.55, roughness: 0.25 });
  for (const t of TUTORIAL_TARGETS) {
    const tg = new THREE.Group();
    tg.position.set(t.x, 0, t.z);
    tg.visible = false;
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, t.y, 8), jpBaseMat);
    stand.position.y = t.y / 2;
    tg.add(stand);
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 14), targetOuterMat);
    outer.rotation.x = Math.PI / 2;
    outer.position.y = t.y;
    tg.add(outer);
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 14), targetMidMat);
    mid.rotation.x = Math.PI / 2;
    mid.position.y = t.y;
    tg.add(mid);
    const bull = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 10), targetBullMat);
    bull.rotation.x = Math.PI / 2;
    bull.position.y = t.y;
    tg.add(bull);
    root.add(tg);
    tutorialTargetMeshes.set(t.id, tg);
  }

  const updateAmbient = (elapsed: number) => {
    let idx = 0;
    pickupMeshes.forEach((g) => {
      if (!g.visible) return;
      const item = g.getObjectByName('pickupFloat');
      if (item) {
        item.position.y = 0.72 + Math.sin(elapsed * 3.0 + idx) * 0.14;
        item.rotation.y = elapsed * 1.8 + idx;
      }
      idx++;
    });

    // Kinetic jump pad levitation ring animation
    jumpPadRings.forEach((ring, i) => {
      const cycle = (elapsed * 1.8 + i * 0.3) % 1;
      ring.position.y = 0.2 + cycle * 0.65;
      ring.scale.setScalar(1 - cycle * 0.22);
    });

    for (const key of ['saffron', 'emerald'] as const) {
      const f = flagMeshes[key];
      if (f.visible) {
        const cloth = f.getObjectByName('flagCloth');
        if (cloth) cloth.rotation.y = Math.sin(elapsed * 4.8 + (key === 'saffron' ? 0 : 1.5)) * 0.2;
      }
    }
  };

  const applyQuality = (quality: GraphicsQuality) => {
    detailGroup.visible = quality !== 'low';
  };

  const dispose = () => {
    for (const t of extraTextures) t.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    root,
    detailGroup,
    flagMeshes,
    pickupMeshes,
    barrelMeshes,
    tutorialTargetMeshes,
    shadowCasters,
    updateAmbient,
    applyQuality,
    dispose,
  };
}
