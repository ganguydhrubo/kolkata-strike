import * as THREE from 'three';

export interface ProceduralTexturePack {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  plasterMap: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  shutterMap: THREE.CanvasTexture;
  brickMap: THREE.CanvasTexture;
  steelMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  muzzleFlash: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  const disposables: THREE.Texture[] = [];

  // 1. Gritty Weathered Kolkata Asphalt Road (rich depth, tire lanes, tar seams)
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = '#26282d';
  rctx.fillRect(0, 0, 512, 512);

  // Subtle darker tire-track bands for 3D road perspective depth
  const tireGrad = rctx.createLinearGradient(0, 0, 0, 512);
  tireGrad.addColorStop(0, 'rgba(12,13,16,0.38)');
  tireGrad.addColorStop(0.25, 'rgba(48,46,42,0.12)');
  tireGrad.addColorStop(0.5, 'rgba(14,15,18,0.34)');
  tireGrad.addColorStop(0.75, 'rgba(54,50,44,0.14)');
  tireGrad.addColorStop(1, 'rgba(12,13,16,0.38)');
  rctx.fillStyle = tireGrad;
  rctx.fillRect(0, 0, 512, 512);

  // Mineral aggregate speckle
  for (let i = 0; i < 9000; i++) {
    const x = (i * 97 + (i >> 5) * 13) % 512;
    const y = (i * 193 + (i >> 3) * 29) % 512;
    const v = 26 + ((i * 31) % 38);
    rctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    rctx.fillRect(x, y, 2, 2);
  }

  // Tar cracks & warm Kolkata dust pockets
  rctx.strokeStyle = 'rgba(10,11,13,0.65)';
  rctx.lineWidth = 2;
  rctx.beginPath();
  rctx.moveTo(40, 0);
  rctx.lineTo(75, 160);
  rctx.lineTo(52, 340);
  rctx.lineTo(90, 512);
  rctx.moveTo(310, 0);
  rctx.lineTo(285, 220);
  rctx.lineTo(340, 512);
  rctx.stroke();

  const asphaltMap = configureTexture(new THREE.CanvasTexture(roadCanvas), true, maxAnisotropy, 18, 18);
  disposables.push(asphaltMap);

  // Asphalt bump
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const x = (i * 53) % 256;
    const y = (i * 101) % 256;
    const v = 70 + ((i * 43) % 115);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(x, y, 2, 2);
  }
  const asphaltBump = configureTexture(new THREE.CanvasTexture(bumpCanvas), false, maxAnisotropy, 18, 18);
  disposables.push(asphaltBump);

  // 2. Rich Deep Organic Kolkata Maidan Grass (natural earth variation, zero cartoon lime!)
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 512;
  grassCanvas.height = 512;
  const gctx = grassCanvas.getContext('2d')!;
  gctx.fillStyle = '#2d4623';
  gctx.fillRect(0, 0, 512, 512);

  // Organic soil & lush turf mottled patches
  for (let i = 0; i < 140; i++) {
    const cx = (i * 137) % 512;
    const cy = (i * 211) % 512;
    const rad = 22 + ((i * 29) % 44);
    const grd = gctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    if (i % 4 === 0) {
      grd.addColorStop(0, 'rgba(72, 62, 38, 0.42)'); // worn Kolkata footpath earth
    } else if (i % 2 === 0) {
      grd.addColorStop(0, 'rgba(56, 86, 38, 0.48)');
    } else {
      grd.addColorStop(0, 'rgba(32, 54, 24, 0.45)');
    }
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.fillStyle = grd;
    gctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }

  // Crisp grass blade directional strokes
  for (let i = 0; i < 8000; i++) {
    const x = (i * 83 + (i >> 4) * 19) % 512;
    const y = (i * 157 + (i >> 3) * 11) % 512;
    const shade = i % 3;
    gctx.fillStyle = shade === 0 ? '#3b5b2c' : shade === 1 ? '#243a1b' : '#4a6030';
    gctx.fillRect(x, y, 2, 5);
  }
  const grassMap = configureTexture(new THREE.CanvasTexture(grassCanvas), true, maxAnisotropy, 8, 6);
  disposables.push(grassMap);

  // 3. Weathered Kolkata Heritage Stucco Plaster with Base Monsoon Grime AO & Brick Reveals
  const plasterColorCanvas = document.createElement('canvas');
  plasterColorCanvas.width = 512;
  plasterColorCanvas.height = 512;
  const pc = plasterColorCanvas.getContext('2d')!;
  pc.fillStyle = '#e5dfd3';
  pc.fillRect(0, 0, 512, 512);

  // Subtle vertical weathered rain streaks & warm plaster patina
  for (let i = 0; i < 240; i++) {
    const x = (i * 37) % 512;
    const y = (i * 71) % 512;
    const w = 8 + ((i * 17) % 34);
    const h = 30 + ((i * 29) % 110);
    pc.fillStyle = i % 2 === 0 ? 'rgba(92, 74, 54, 0.08)' : 'rgba(255, 250, 240, 0.09)';
    pc.fillRect(x, y, w, h);
  }

  // Horizontal masonry shadow grooves (classic colonial Kolkata plaster rustication)
  for (let y = 0; y < 512; y += 32) {
    pc.fillStyle = 'rgba(40, 32, 24, 0.14)';
    pc.fillRect(0, y, 512, 2);
    pc.fillStyle = 'rgba(255, 250, 240, 0.14)';
    pc.fillRect(0, y + 2, 512, 1);
  }

  // Ground-contact Ambient Occlusion grime gradient (makes walls feel heavy and 3D!)
  const grime = pc.createLinearGradient(0, 0, 0, 512);
  grime.addColorStop(0, 'rgba(38, 30, 22, 0.28)'); // top cornice shadow
  grime.addColorStop(0.12, 'rgba(0,0,0,0)');
  grime.addColorStop(0.75, 'rgba(0,0,0,0)');
  grime.addColorStop(1, 'rgba(32, 24, 18, 0.48)'); // street-level monsoon patina
  pc.fillStyle = grime;
  pc.fillRect(0, 0, 512, 512);

  const plasterMap = configureTexture(new THREE.CanvasTexture(plasterColorCanvas), true, maxAnisotropy, 2, 1);
  disposables.push(plasterMap);

  const plasterBumpCanvas = document.createElement('canvas');
  plasterBumpCanvas.width = 256;
  plasterBumpCanvas.height = 256;
  const pb = plasterBumpCanvas.getContext('2d')!;
  pb.fillStyle = '#808080';
  pb.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    pb.fillStyle = '#484848';
    pb.fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 2400; i++) {
    const x = (i * 41) % 256;
    const y = (i * 83) % 256;
    const v = 100 + ((i * 23) % 55);
    pb.fillStyle = `rgb(${v},${v},${v})`;
    pb.fillRect(x, y, 3, 2);
  }
  const plasterBump = configureTexture(new THREE.CanvasTexture(plasterBumpCanvas), false, maxAnisotropy, 2, 1);
  disposables.push(plasterBump);

  // 4. Authentic Bengali Wooden Louvered Shutter Texture (deep slatted depth!)
  const shutterCanvas = document.createElement('canvas');
  shutterCanvas.width = 128;
  shutterCanvas.height = 256;
  const sh = shutterCanvas.getContext('2d')!;
  // Outer dark recessed frame
  sh.fillStyle = '#0e1b16';
  sh.fillRect(0, 0, 128, 256);
  // Twin wooden shutter doors
  sh.fillStyle = '#1d5e48';
  sh.fillRect(8, 8, 52, 240);
  sh.fillRect(68, 8, 52, 240);
  // Horizontal louvered slats with deep shadow under each slat
  for (let y = 20; y < 236; y += 11) {
    sh.fillStyle = '#2c7a5f';
    sh.fillRect(14, y, 40, 4);
    sh.fillRect(74, y, 40, 4);
    sh.fillStyle = '#0c2b21';
    sh.fillRect(14, y + 4, 40, 4);
    sh.fillRect(74, y + 4, 40, 4);
  }
  // Center vertical divider shadow
  sh.fillStyle = '#07130f';
  sh.fillRect(60, 0, 8, 256);
  const shutterMap = configureTexture(new THREE.CanvasTexture(shutterCanvas), true, maxAnisotropy, 1, 1);
  disposables.push(shutterMap);

  // 5. Detailed Terracotta Kolkata Red Brick Texture (varied fired clay + deep mortar)
  const brickCanvas = document.createElement('canvas');
  brickCanvas.width = 256;
  brickCanvas.height = 256;
  const kctx = brickCanvas.getContext('2d')!;
  kctx.fillStyle = '#7c7060';
  kctx.fillRect(0, 0, 256, 256);
  const bh = 16;
  const bw = 32;
  for (let row = 0; row < 16; row++) {
    const offset = (row % 2) * (bw / 2);
    for (let col = -1; col < 9; col++) {
      const shade = 112 + ((row * 23 + col * 37) % 48);
      kctx.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.42)}, ${Math.round(shade * 0.28)})`;
      kctx.fillRect(col * bw + offset + 2, row * bh + 2, bw - 3, bh - 3);
      // Top brick highlight edge
      kctx.fillStyle = 'rgba(255,220,180,0.16)';
      kctx.fillRect(col * bw + offset + 2, row * bh + 2, bw - 3, 2);
    }
  }
  const brickMap = configureTexture(new THREE.CanvasTexture(brickCanvas), true, maxAnisotropy, 3, 2);
  disposables.push(brickMap);

  // 6. Riveted Industrial Howrah Bridge Steel Plate Texture
  const steelCanvas = document.createElement('canvas');
  steelCanvas.width = 256;
  steelCanvas.height = 256;
  const st = steelCanvas.getContext('2d')!;
  st.fillStyle = '#4e5863';
  st.fillRect(0, 0, 256, 256);
  // Subtle industrial weathering & seams
  st.strokeStyle = 'rgba(22,26,32,0.5)';
  st.lineWidth = 3;
  st.strokeRect(4, 4, 248, 248);
  st.beginPath();
  st.moveTo(0, 128);
  st.lineTo(256, 128);
  st.stroke();
  // Steel rivets along girder edges
  for (let i = 16; i < 256; i += 28) {
    for (const ry of [14, 118, 138, 242]) {
      st.fillStyle = '#2d343c';
      st.beginPath();
      st.arc(i, ry, 4, 0, Math.PI * 2);
      st.fill();
      st.fillStyle = '#7e8c99';
      st.beginPath();
      st.arc(i - 1, ry - 1, 1.8, 0, Math.PI * 2);
      st.fill();
    }
  }
  const steelMap = configureTexture(new THREE.CanvasTexture(steelCanvas), true, maxAnisotropy, 2, 2);
  disposables.push(steelMap);

  // 7. Soft Radial Contact Shadow Disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.8)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.38)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.needsUpdate = true;
  disposables.push(contactShadow);

  // 8. Crisp Starburst Muzzle Flash Texture
  const flashCanvas = document.createElement('canvas');
  flashCanvas.width = 128;
  flashCanvas.height = 128;
  const fctx = flashCanvas.getContext('2d')!;
  const fg = fctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  fg.addColorStop(0, 'rgba(255, 255, 240, 1)');
  fg.addColorStop(0.3, 'rgba(255, 210, 90, 0.94)');
  fg.addColorStop(0.7, 'rgba(255, 110, 20, 0.45)');
  fg.addColorStop(1, 'rgba(255, 80, 0, 0)');
  fctx.fillStyle = fg;
  fctx.fillRect(0, 0, 128, 128);
  const muzzleFlash = new THREE.CanvasTexture(flashCanvas);
  muzzleFlash.colorSpace = THREE.SRGBColorSpace;
  muzzleFlash.needsUpdate = true;
  disposables.push(muzzleFlash);

  return {
    asphaltMap,
    asphaltBump,
    grassMap,
    plasterMap,
    plasterBump,
    shutterMap,
    brickMap,
    steelMap,
    contactShadow,
    muzzleFlash,
    dispose: () => {
      for (const t of disposables) t.dispose();
    },
  };
}

/**
 * Creates a crisp bilingual Bengali + English Kolkata signboard texture.
 */
export function createSignboardTexture(
  bnText: string,
  enText: string,
  bgColor: string,
  fgColor: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = fgColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = '#FF9933';
  ctx.fillRect(16, 16, 160, 5);
  ctx.fillStyle = '#F5EFE6';
  ctx.fillRect(176, 16, 160, 5);
  ctx.fillStyle = '#138808';
  ctx.fillRect(336, 16, 160, 5);

  ctx.fillStyle = fgColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 44px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
  ctx.fillText(bnText, 256, 66);

  ctx.font = '700 26px "Barlow Condensed", sans-serif';
  ctx.fillStyle = fgColor;
  ctx.globalAlpha = 0.92;
  ctx.fillText(enText, 256, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a compact nameplate sprite texture for bots and multiplayer players.
 */
export function createNameplateTexture(name: string, teamColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(14, 17, 22, 0.82)';
  ctx.fillRect(10, 8, 236, 40);
  ctx.fillStyle = teamColor;
  ctx.fillRect(10, 44, 236, 4);

  ctx.fillStyle = '#F5EFE6';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 16), 128, 27);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
