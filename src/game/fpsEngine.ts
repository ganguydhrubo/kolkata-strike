import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { audioEngine } from './audio';
import { createBotAgent, stepBots, type BotAgent, type TargetCandidate } from './botAI';
import { createCharacterVisual, type CharacterVisual } from './characterModel';
import {
  EXPLOSIVE_BARRELS,
  FLAG_BASES,
  JUMP_PADS,
  PICKUP_SPAWNS,
  RAMPS,
  SPAWN_POINTS,
  STATIC_COLLIDERS,
  TUTORIAL_TARGETS,
} from './mapData';
import { multiplayerClient, type RemotePlayerSnapshot, type RoomStatePayload } from './network';
import {
  createInitialMovementState,
  PLAYER_EYE_HEIGHT,
  raycastWorld,
  SLIDE_EYE_HEIGHT,
  stepPlayerMovement,
  type MovementState,
} from './physics';
import {
  applyDamageWithArmor,
  canDamageTarget,
  evaluateMatchWin,
  FLAG_RETURN_TIMEOUT,
  MATCH_DURATION_SEC,
  processFlagInteraction,
  RESPAWN_DELAY_SEC,
  sortScoreboard,
} from './rules';
import { createProceduralTexturePack, type ProceduralTexturePack } from './textures';
import type {
  BotDifficulty,
  CombatantStats,
  FlagState,
  GameMode,
  GamePhase,
  GameSettings,
  HudSnapshot,
  KillFeedEntry,
  MatchSummary,
  PickupItem,
  TeamId,
  TutorialStep,
  Vec3,
  WeaponId,
  WeaponRuntimeState,
} from './types';
import { createViewModelRig, type ViewModelRig } from './weaponModels';
import {
  applyReload,
  computeWeaponDamage,
  createInitialLoadout,
  getFireIntervalSeconds,
  refillAmmo,
  WEAPON_ORDER,
  WEAPONS,
} from './weapons';
import { buildKolkataWorld, type WorldVisualHandles } from './worldBuilder';

interface TracerBeam {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface ExplosionFlash {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface BarrelRuntime {
  id: string;
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface RemoteVisualActor {
  snapshot: RemotePlayerSnapshot;
  interpPos: THREE.Vector3;
  interpYaw: number;
  visual: CharacterVisual;
  hitFlashTimer: number;
  koTimer: number;
}

export interface EngineCallbacks {
  onPhaseChange: (phase: GamePhase) => void;
  onHudUpdate: (hud: HudSnapshot) => void;
  onMatchSummary: (summary: MatchSummary) => void;
  onLoadProgress: (progress: number, label: string) => void;
}

// Reusable scratch math objects (Zero GC inside render loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _dummy = new THREE.Object3D();

export class KolkataFpsEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private settings: GameSettings;

  private isSoftwareGl = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private keyLight!: THREE.DirectionalLight;
  private skyMat!: THREE.ShaderMaterial;
  private textures!: ProceduralTexturePack;
  private world!: WorldVisualHandles;
  private viewModel!: ViewModelRig;

  // Pooled 3D tracer beams, explosion fireballs & impact sparks (Zero GC)
  private tracers: TracerBeam[] = [];
  private explosions: ExplosionFlash[] = [];
  private sparkPool: SparkParticle[] = [];
  private sparkInst!: THREE.InstancedMesh;

  // Lifecycle & loop
  private disposed = false;
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private hudEmitAcc = 0;
  private fpsFrames = 0;
  private fpsTimer = 0;
  private currentFps = 60;

  // Core game state
  private phase: GamePhase = 'loading';
  private mode: GameMode = 'ffa';
  private isMultiplayer = false;
  private roomName: string | null = null;
  private botDifficulty: BotDifficulty = 'normal';
  private botCount = 6;
  private matchTimeRemaining = 180;
  private matchElapsed = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private pingMs: number | null = null;

  // Local player state
  private playerId = 'local_player';
  private playerTeam: TeamId = 'none';
  private playerMove: MovementState = createInitialMovementState(0, 0, 16);
  private playerYaw = 0;
  private playerPitch = 0;
  private playerHp = 100;
  private playerMaxHp = 100;
  private playerArmor = 50;
  private playerMaxArmor = 50;
  private playerAlive = true;
  private playerRespawnTimer = 0;
  private playerKills = 0;
  private playerDeaths = 0;
  private playerCaptures = 0;
  private playerScore = 0;
  private playerStreak = 0;
  private multiKillCount = 0;
  private multiKillTimer = 0;
  private stamina = 100;
  private footstepAcc = 0;
  private jumpPadCooldown = 0;
  private currentEyeHeight = PLAYER_EYE_HEIGHT;
  private cameraRoll = 0;
  private fovPulse = 0;
  private swayX = 0;
  private swayY = 0;

  // Weapons state
  private activeWeapon: WeaponId = 'agni7';
  private loadout: Record<WeaponId, WeaponRuntimeState> = createInitialLoadout();
  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private ads = false;
  private semiAutoLock = false;

  // Feedback overlays
  private hitMarker: 'none' | 'normal' | 'headshot' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private damageFlash = 0;
  private damageDirectionAngle: number | null = null;
  private bannerText: string | null = null;
  private bannerTimer = 0;

  // Entities & scoring
  private bots: BotAgent[] = [];
  private botVisuals = new Map<string, CharacterVisual>();
  private botJumpPadCooldowns = new Map<string, number>();
  private remotePlayers = new Map<string, RemoteVisualActor>();
  private killFeed: KillFeedEntry[] = [];
  private teamScores = { saffron: 0, emerald: 0 };
  private flags: Record<'saffron' | 'emerald', FlagState> = this.createFreshFlags();
  private pickups: PickupItem[] = [];
  private barrels: BarrelRuntime[] = [];
  private mpSendAcc = 0;

  // Tutorial state
  private tutorialSteps: TutorialStep[] = [];
  private tutorialTargetsHit = new Set<string>();
  private tutorialMovedDist = 0;
  private tutorialJumped = false;
  private tutorialReloaded = false;
  private tutorialSwitched = false;

  // Input state
  private keys = new Set<string>();
  private jumpQueued = false;
  private crouchQueued = false;
  private mouseDown = false;
  private pointerLocked = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private touchMove = { x: 0, y: 0 };
  private touchSprint = false;
  private touchSlideHoldTimer = 0;
  private touchFiring = false;

  constructor(container: HTMLElement, initialSettings: GameSettings, callbacks: EngineCallbacks) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.initScene();
    this.bindEvents();
    this.startLoop();
  }

  private createFreshFlags(): Record<'saffron' | 'emerald', FlagState> {
    return {
      saffron: {
        team: 'saffron',
        position: { ...FLAG_BASES.saffron },
        homePosition: { ...FLAG_BASES.saffron },
        carrierId: null,
        droppedTimer: 0,
        atBase: true,
      },
      emerald: {
        team: 'emerald',
        position: { ...FLAG_BASES.emerald },
        homePosition: { ...FLAG_BASES.emerald },
        carrierId: null,
        droppedTimer: 0,
        atBase: true,
      },
    };
  }

  private detectSoftwareGl(): boolean {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initScene() {
    this.callbacks.onLoadProgress(15, 'Initializing high-speed 3D renderer...');
    this.isSoftwareGl = this.detectSoftwareGl();

    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.quality === 'high',
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const horizonHex = 0xe9b784;
    this.scene.background = new THREE.Color(horizonHex);
    this.scene.fog = new THREE.FogExp2(horizonHex, 0.0058);

    this.camera = new THREE.PerspectiveCamera(this.settings.fov, width / height, 0.1, 260);
    this.scene.add(this.camera);

    // Subtle studio reflection map (kept low intensity so shaded building faces preserve strong 3D depth)
    this.callbacks.onLoadProgress(35, 'Sculpting golden-hour Kolkata lighting...');
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    // Rich Sunset Sky Dome with glowing low sun disc & stylized drifting monsoon clouds (1 draw call!)
    const sunDir = new THREE.Vector3(58, 38, 28).normalize();
    const skyGeo = new THREE.SphereGeometry(220, 22, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x1f4b82) },
        midColor: { value: new THREE.Color(0x88b4d0) },
        bottomColor: { value: new THREE.Color(0xf0b27a) },
        sunDir: { value: sunDir },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        uniform float uTime;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = h < 0.22
            ? mix(bottomColor, midColor, clamp(h / 0.22, 0.0, 1.0))
            : mix(midColor, topColor, clamp((h - 0.22) / 0.62, 0.0, 1.0));

          // Golden-hour sun disc & atmospheric halo
          float sunDot = max(dot(d, normalize(sunDir)), 0.0);
          col += vec3(1.0, 0.72, 0.36) * pow(sunDot, 10.0) * 0.48;
          col += vec3(1.0, 0.94, 0.78) * smoothstep(0.9965, 0.9992, sunDot) * 1.4;

          // Lightweight layered sunset cloud ribbons
          if (d.y > 0.06) {
            vec2 uv = d.xz / (d.y + 0.16);
            float c1 = sin(uv.x * 1.6 + uTime * 0.03) * cos(uv.y * 1.9 - uTime * 0.02);
            float c2 = sin(uv.x * 3.7 - uv.y * 2.4 + uTime * 0.05) * 0.5;
            float cloud = smoothstep(0.32, 0.85, c1 + c2) * smoothstep(0.06, 0.28, d.y) * 0.38;
            vec3 cloudCol = mix(vec3(1.0, 0.82, 0.62), vec3(0.96, 0.95, 0.98), clamp(d.y * 1.6, 0.0, 1.0));
            col = mix(col, cloudCol, cloud);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));

    // High-contrast 3D directional sunlight vs cool shaded faces (eliminates flat "2D" appearance)
    const hemi = new THREE.HemisphereLight(0x88bae8, 0x563925, 0.42);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffd28e, 2.45);
    this.keyLight.position.set(58, 38, 28);
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 180;
    const d = 58;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);

    // Batched Procedural Textures & Kolkata Battlefield Geometry (~20 total draw calls!)
    this.callbacks.onLoadProgress(65, 'Building batched Kolkata streets, jump pads & fuel barrels...');
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTexturePack(maxAniso);
    this.world = buildKolkataWorld(this.textures, maxAniso);
    this.scene.add(this.world.root);

    // First-person Weapon Viewmodel attached to camera
    this.callbacks.onLoadProgress(85, 'Equipping high-impact Kolkata arsenal...');
    this.viewModel = createViewModelRig(this.textures.muzzleFlash);
    this.camera.add(this.viewModel.root);
    this.viewModel.root.visible = false;

    // Pooled 3D Volumetric Tracer Bolts (16 bright visible beams, zero GC)
    const tracerGeo = new THREE.BoxGeometry(0.055, 1, 0.055);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe07d,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(tracerGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.tracers.push({ mesh, mat, life: 0, maxLife: 0.085 });
    }

    // Pooled Explosive Shockwave Fireballs (4 simultaneous explosions)
    const expGeo = new THREE.SphereGeometry(1, 14, 10);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff7b1c,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(expGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.explosions.push({ mesh, mat, life: 0, maxLife: 0.36 });
    }

    // Pooled Impact & Explosion Sparks (140 instances, single draw call)
    const sparkCount = 140;
    const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    this.sparkInst.frustumCulled = false;
    this.scene.add(this.sparkInst);
    for (let i = 0; i < sparkCount; i++) {
      this.sparkPool.push({
        active: false,
        x: 0, y: -50, z: 0,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 0.3,
        color: new THREE.Color(0xffb84d),
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0.001, 0.001, 0.001);
      _dummy.updateMatrix();
      this.sparkInst.setMatrixAt(i, _dummy.matrix);
    }

    this.resetBarrels();
    this.applyQualitySettings();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Frame 0: Position Title Camera over Kolkata immediately & draw so first paint is crisp
    this.camera.fov = 60;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(-14, 11.5, 22);
    this.camera.lookAt(8, 5.2, -18);
    this.renderer.render(this.scene, this.camera);

    this.callbacks.onLoadProgress(100, 'Ready for deployment');
    this.setPhase('title');
  }

  private applyQualitySettings() {
    const q = this.settings.quality;
    if (this.isSoftwareGl || q === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
    } else if (q === 'medium') {
      // Keep real-time shadows OFF on Medium for ultra-smooth 60+ FPS on integrated laptop GPUs
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      this.renderer.shadowMap.enabled = true;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
    }
    this.world.applyQuality(q);
    audioEngine.setVolume(this.settings.volume);
    audioEngine.setMuted(this.settings.muted);
  }

  public updateSettings(next: GameSettings) {
    this.settings = { ...next };
    this.applyQualitySettings();
    if (!this.ads) {
      this.camera.fov = this.settings.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private setPhase(next: GamePhase) {
    this.phase = next;
    document.body.dataset.state = next;
    if (next !== 'playing') {
      this.clearInputs();
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }
    this.viewModel.root.visible = next === 'playing' || next === 'paused';
    this.callbacks.onPhaseChange(next);
    this.emitHud();
  }

  private clearInputs() {
    this.keys.clear();
    this.mouseDown = false;
    this.ads = false;
    this.jumpQueued = false;
    this.crouchQueued = false;
    this.touchFiring = false;
    this.touchSprint = false;
    this.touchSlideHoldTimer = 0;
    this.touchMove = { x: 0, y: 0 };
  }

  private resetPickups() {
    this.pickups = PICKUP_SPAWNS.map((p) => ({
      id: p.id,
      type: p.type,
      position: { ...p.position },
      active: true,
      respawnTimer: 0,
    }));
    for (const p of this.pickups) {
      const m = this.world.pickupMeshes.get(p.id);
      if (m) m.visible = true;
    }
  }

  private resetBarrels() {
    this.barrels = EXPLOSIVE_BARRELS.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      z: b.z,
      active: true,
      respawnTimer: 0,
    }));
    for (const b of this.barrels) {
      const m = this.world.barrelMeshes.get(b.id);
      if (m) m.visible = true;
    }
  }

  private clearBotsAndRemotes() {
    this.botVisuals.forEach((v) => {
      this.scene.remove(v.root);
      v.dispose();
    });
    this.botVisuals.clear();
    this.botJumpPadCooldowns.clear();
    this.bots = [];

    this.remotePlayers.forEach((r) => {
      this.scene.remove(r.visual.root);
      r.visual.dispose();
    });
    this.remotePlayers.clear();
  }

  private resetPlayerAtSpawn(team: TeamId, usePrimaryVista = false) {
    const matching = usePrimaryVista
      ? [SPAWN_POINTS[0]]
      : SPAWN_POINTS.filter((sp) => (team === 'none' ? true : sp.team === team));
    const chosen = matching[Math.floor(Math.random() * matching.length)] || SPAWN_POINTS[0];

    this.playerMove = createInitialMovementState(chosen.x, chosen.y, chosen.z);
    this.playerYaw = chosen.yaw;
    this.playerPitch = 0;
    this.playerHp = this.playerMaxHp;
    this.playerArmor = this.playerMaxArmor;
    this.playerAlive = true;
    this.playerRespawnTimer = 0;
    this.stamina = 100;
    this.jumpPadCooldown = 0;
    this.currentEyeHeight = PLAYER_EYE_HEIGHT;
    this.cameraRoll = 0;
    this.fovPulse = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.loadout = createInitialLoadout();
    this.activeWeapon = 'agni7';
    this.viewModel.selectWeapon('agni7');
  }

  public startOfflineMatch(mode: Exclude<GameMode, 'tutorial'>, botCount: number, difficulty: BotDifficulty, fromUserGesture = true) {
    if (fromUserGesture) audioEngine.unlock();
    this.clearBotsAndRemotes();
    this.isMultiplayer = false;
    this.roomName = null;
    this.mode = mode;
    this.botCount = Math.max(1, Math.min(10, botCount));
    this.botDifficulty = difficulty;
    this.playerId = 'local_player';
    this.playerTeam = mode === 'ffa' ? 'none' : 'saffron';
    this.playerKills = 0;
    this.playerDeaths = 0;
    this.playerCaptures = 0;
    this.playerScore = 0;
    this.playerStreak = 0;
    this.multiKillCount = 0;
    this.multiKillTimer = 0;
    this.killFeed = [];
    this.teamScores = { saffron: 0, emerald: 0 };
    this.flags = this.createFreshFlags();
    this.matchTimeRemaining = MATCH_DURATION_SEC[mode];
    this.matchElapsed = 0;
    this.tutorialSteps = [];

    this.world.flagMeshes.saffron.visible = mode === 'ctf';
    this.world.flagMeshes.emerald.visible = mode === 'ctf';
    this.world.tutorialTargetMeshes.forEach((m) => (m.visible = false));

    this.resetPickups();
    this.resetBarrels();
    this.resetPlayerAtSpawn(this.playerTeam, true);

    // Spawn bots close enough to central lanes for immediate action!
    for (let i = 0; i < this.botCount; i++) {
      let bTeam: TeamId = 'none';
      if (mode !== 'ffa') {
        bTeam = i % 2 === 0 ? 'emerald' : 'saffron';
      }
      const spList = SPAWN_POINTS.filter((s) => (bTeam === 'none' ? s !== SPAWN_POINTS[0] : s.team === bTeam));
      const sp = spList[i % spList.length] || SPAWN_POINTS[(i + 1) % SPAWN_POINTS.length];
      const bot = createBotAgent(i, bTeam, { x: sp.x + (i % 3) * 1.2 - 1.2, y: sp.y, z: sp.z }, sp.yaw);
      this.bots.push(bot);

      const vis = createCharacterVisual(bot.stats.name, bot.stats.team, bot.archetype, this.textures.contactShadow);
      vis.root.position.set(bot.move.x, bot.move.y, bot.move.z);
      this.scene.add(vis.root);
      this.botVisuals.set(bot.stats.id, vis);
    }

    this.showBanner(
      mode === 'ctf'
        ? 'CAPTURE THE FLAG — SEIZE THE EMERALD BANNER'
        : mode === 'tdm'
          ? 'TEAM DEATHMATCH — SAFFRON SQUAD VS EMERALD GUARD'
          : 'FREE-FOR-ALL — SLIDE, LAUNCH & DOMINATE KOLKATA',
      3.0,
    );
    audioEngine.playMatchStart();
    this.setPhase('playing');
    this.requestPointerLockSafe();
  }

  public startTutorial() {
    audioEngine.unlock();
    this.clearBotsAndRemotes();
    this.isMultiplayer = false;
    this.roomName = 'Kolkata Training Range';
    this.mode = 'tutorial';
    this.playerId = 'local_player';
    this.playerTeam = 'saffron';
    this.playerKills = 0;
    this.playerDeaths = 0;
    this.playerCaptures = 0;
    this.playerScore = 0;
    this.playerStreak = 0;
    this.multiKillCount = 0;
    this.multiKillTimer = 0;
    this.killFeed = [];
    this.teamScores = { saffron: 0, emerald: 0 };
    this.matchTimeRemaining = MATCH_DURATION_SEC.tutorial;
    this.matchElapsed = 0;
    this.tutorialTargetsHit.clear();
    this.tutorialMovedDist = 0;
    this.tutorialJumped = false;
    this.tutorialReloaded = false;
    this.tutorialSwitched = false;

    this.tutorialSteps = [
      { id: 'move', title: 'Sprint & Slide Maidan', instruction: 'Use WASD + Shift to sprint, C to slide-boost', completed: false },
      { id: 'jump', title: 'Double-Jump / Pad', instruction: 'Tap Space twice to double-jump or hit a Jump Pad', completed: false },
      { id: 'targets', title: 'Hit 3 Training Targets', instruction: 'Aim & Left-Click to shatter the 3 targets ahead', completed: false },
      { id: 'reload', title: 'Tactical Reload', instruction: 'Press R to reload your magazine', completed: false },
      { id: 'switch', title: 'Switch Weapons', instruction: 'Press 2, 3, 4, or 5 to equip another weapon', completed: false },
      { id: 'bot', title: 'Eliminate Practice Bot', instruction: 'Defeat the enemy bot or blast a red fuel barrel!', completed: false },
    ];

    this.world.flagMeshes.saffron.visible = false;
    this.world.flagMeshes.emerald.visible = false;
    this.world.tutorialTargetMeshes.forEach((m) => (m.visible = true));

    this.resetPickups();
    this.resetBarrels();
    this.resetPlayerAtSpawn('saffron', true);

    const bot = createBotAgent(0, 'emerald', { x: 8, y: 0, z: -12 }, 0);
    this.bots.push(bot);
    const vis = createCharacterVisual(bot.stats.name, 'emerald', bot.archetype, this.textures.contactShadow);
    vis.root.position.set(bot.move.x, bot.move.y, bot.move.z);
    this.scene.add(vis.root);
    this.botVisuals.set(bot.stats.id, vis);

    this.showBanner('KOLKATA COMBAT TRAINING — FOLLOW OBJECTIVES ON LEFT', 3.5);
    audioEngine.playMatchStart();
    this.setPhase('playing');
    this.requestPointerLockSafe();
  }

  public startMultiplayerSession(playerId: string, state: RoomStatePayload) {
    audioEngine.unlock();
    this.clearBotsAndRemotes();
    this.isMultiplayer = true;
    this.playerId = playerId;
    this.roomName = state.roomName;
    this.mode = state.mode;
    this.matchTimeRemaining = state.timeRemaining;
    this.matchElapsed = 0;
    this.killFeed = [];
    this.tutorialSteps = [];

    this.world.flagMeshes.saffron.visible = state.mode === 'ctf';
    this.world.flagMeshes.emerald.visible = state.mode === 'ctf';
    this.world.tutorialTargetMeshes.forEach((m) => (m.visible = false));

    this.resetPickups();
    this.resetBarrels();
    const me = state.players.find((p) => p.id === playerId);
    this.playerTeam = me ? me.team : 'none';
    this.resetPlayerAtSpawn(this.playerTeam, false);
    if (me) {
      this.playerMove.x = me.x;
      this.playerMove.y = me.y;
      this.playerMove.z = me.z;
      this.playerYaw = me.yaw;
    }

    this.applyMultiplayerState(state);
    this.showBanner(`CONNECTED TO ${state.roomName.toUpperCase()}`, 3.2);
    audioEngine.playMatchStart();
    this.setPhase('playing');
    this.requestPointerLockSafe();
  }

  public applyMultiplayerState(state: RoomStatePayload) {
    if (!this.isMultiplayer) return;
    this.matchTimeRemaining = state.timeRemaining;
    this.teamScores = { ...state.teamScores };
    this.flags = {
      saffron: { ...state.flags.saffron, position: { ...state.flags.saffron.position }, homePosition: { ...state.flags.saffron.homePosition } },
      emerald: { ...state.flags.emerald, position: { ...state.flags.emerald.position }, homePosition: { ...state.flags.emerald.homePosition } },
    };

    const seenIds = new Set<string>();
    for (const p of state.players) {
      if (p.id === this.playerId) {
        const wasAlive = this.playerAlive;
        this.playerTeam = p.team;
        this.playerHp = p.hp;
        this.playerArmor = p.armor;
        this.playerAlive = p.alive;
        this.playerKills = p.kills;
        this.playerDeaths = p.deaths;
        this.playerCaptures = p.captures;
        this.playerScore = p.score;
        if (!wasAlive && p.alive) {
          this.playerMove = createInitialMovementState(p.x, p.y, p.z);
          this.playerYaw = p.yaw;
          this.loadout = createInitialLoadout();
        }
        continue;
      }

      seenIds.add(p.id);
      let existing = this.remotePlayers.get(p.id);
      if (!existing) {
        const visual = createCharacterVisual(p.name, p.team, undefined, this.textures.contactShadow);
        visual.root.position.set(p.x, p.y, p.z);
        this.scene.add(visual.root);
        existing = {
          snapshot: p,
          interpPos: new THREE.Vector3(p.x, p.y, p.z),
          interpYaw: p.yaw,
          visual,
          hitFlashTimer: 0,
          koTimer: 0,
        };
        this.remotePlayers.set(p.id, existing);
      } else {
        if (existing.snapshot.alive && !p.alive) {
          existing.koTimer = 0;
        }
        existing.snapshot = p;
      }
    }

    for (const [id, actor] of this.remotePlayers.entries()) {
      if (!seenIds.has(id)) {
        this.scene.remove(actor.visual.root);
        actor.visual.dispose();
        this.remotePlayers.delete(id);
      }
    }
  }

  public handleRemoteShot(data: { shooterId: string; weaponId: WeaponId; origin: Vec3; end: Vec3 }) {
    this.spawnTracer(data.origin, data.end, 0xffaa44);
    const dist = Math.hypot(data.origin.x - this.playerMove.x, data.origin.z - this.playerMove.z);
    audioEngine.playGunshot(data.weaponId, Math.max(0.08, 1 - dist / 65));
  }

  public handleRemoteDamaged(data: { victimId: string; hp: number; armor: number; attackerPos: Vec3 }) {
    if (data.victimId === this.playerId) {
      this.playerHp = data.hp;
      this.playerArmor = data.armor;
      this.triggerPlayerHurtFeedback(data.attackerPos);
    } else {
      const remote = this.remotePlayers.get(data.victimId);
      if (remote) remote.hitFlashTimer = 0.08;
    }
  }

  public handleRemoteKill(entry: KillFeedEntry, teamScores: { saffron: number; emerald: number }) {
    this.teamScores = { ...teamScores };
    this.pushKillFeed(entry);
    if (entry.killerName === this.settings.playerName) {
      audioEngine.playElimination();
      this.hitMarker = 'kill';
      this.hitMarkerTimer = 0.25;
      this.hitstopTimer = 0.032;
    }
  }

  public handleRemoteMatchOver(data: {
    winnerTeam: TeamId | null;
    winnerPlayerId: string | null;
    scoreboard: CombatantStats[];
    teamScores: { saffron: number; emerald: number };
  }) {
    const victory =
      this.mode === 'ffa'
        ? data.winnerPlayerId === this.playerId
        : data.winnerTeam === this.playerTeam;
    audioEngine.playMatchEnd(victory);
    this.callbacks.onMatchSummary({
      victory,
      headline: victory ? 'VICTORY IN KOLKATA' : 'MATCH COMPLETE',
      subline:
        this.mode === 'ffa'
          ? victory
            ? 'You dominated the streets of Kolkata!'
            : 'Another contender claimed the top spot.'
          : `${data.teamScores.saffron} Saffron — ${data.teamScores.emerald} Emerald`,
      mode: this.mode,
      durationSec: Math.round(this.matchElapsed),
      playerKills: this.playerKills,
      playerDeaths: this.playerDeaths,
      playerScore: this.playerScore,
      teamScores: data.teamScores,
      scoreboard: data.scoreboard,
      isMultiplayer: true,
    });
    this.setPhase('gameover');
  }

  public setPing(ms: number) {
    this.pingMs = ms;
  }

  public showBanner(text: string, duration = 2.6) {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  public pause() {
    if (this.phase === 'playing') {
      this.setPhase('paused');
    }
  }

  public resume() {
    if (this.phase === 'paused') {
      this.setPhase('playing');
      this.requestPointerLockSafe();
    }
  }

  public restartCurrentMode() {
    if (this.mode === 'tutorial') {
      this.startTutorial();
    } else if (!this.isMultiplayer) {
      this.startOfflineMatch(this.mode, this.botCount, this.botDifficulty);
    } else {
      this.resume();
    }
  }

  public returnToTitle() {
    if (this.isMultiplayer) {
      multiplayerClient.leaveRoom();
      this.isMultiplayer = false;
      this.roomName = null;
    }
    this.clearBotsAndRemotes();
    this.world.flagMeshes.saffron.visible = false;
    this.world.flagMeshes.emerald.visible = false;
    this.world.tutorialTargetMeshes.forEach((m) => (m.visible = false));
    this.setPhase('title');
  }

  public selectWeapon(id: WeaponId) {
    if (this.activeWeapon === id) return;
    this.activeWeapon = id;
    this.reloading = false;
    this.reloadTimer = 0;
    this.ads = false;
    this.viewModel.selectWeapon(id);
    if (this.mode === 'tutorial') {
      this.tutorialSwitched = true;
    }
    this.emitHud();
  }

  public triggerReload() {
    if (!this.playerAlive || this.reloading) return;
    const wState = this.loadout[this.activeWeapon];
    const spec = WEAPONS[this.activeWeapon];
    if (wState.ammoInMag >= spec.magSize || wState.ammoReserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = spec.reloadTime;
    this.ads = false;
    audioEngine.playReload();
    if (this.mode === 'tutorial') {
      this.tutorialReloaded = true;
    }
    this.emitHud();
  }

  public requestPointerLockSafe() {
    try {
      if (this.phase === 'playing' && !this.settings.touchControls && document.pointerLockElement !== this.renderer.domElement) {
        const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Headless or iframe pointer-lock decline is harmless
    }
  }

  // Mobile touch control hooks (multi-touch dual-thumb FPS controls)
  public setTouchMove(x: number, y: number, sprint = false) {
    this.touchMove.x = Math.max(-1, Math.min(1, x));
    this.touchMove.y = Math.max(-1, Math.min(1, y));
    this.touchSprint = sprint;
  }

  public applyTouchLook(dx: number, dy: number) {
    if (this.phase !== 'playing') return;
    const adsScale = this.ads && this.activeWeapon === 'hooghly' ? 0.34 : this.ads ? 0.62 : 1.0;
    const sens = 0.0052 * this.settings.sensitivity * adsScale;
    this.playerYaw -= dx * sens;
    this.playerPitch = Math.max(-1.42, Math.min(1.42, this.playerPitch - dy * sens));
    this.swayX = Math.max(-1, Math.min(1, this.swayX - dx * 0.006));
    this.swayY = Math.max(-1, Math.min(1, this.swayY + dy * 0.006));
  }

  public setTouchFire(active: boolean) {
    if (active) {
      audioEngine.unlock();
      this.touchFiring = true;
      if (this.phase === 'playing') {
        this.fireActiveWeapon();
      }
    } else {
      this.touchFiring = false;
      this.semiAutoLock = false;
    }
  }

  public triggerTouchJump() {
    audioEngine.unlock();
    this.jumpQueued = true;
  }

  public triggerTouchSlide() {
    audioEngine.unlock();
    this.crouchQueued = true;
    this.touchSlideHoldTimer = 0.45;
  }

  public toggleTouchAds() {
    audioEngine.unlock();
    this.ads = !this.ads;
    this.emitHud();
  }

  private pushKillFeed(entry: KillFeedEntry) {
    this.killFeed = [entry, ...this.killFeed].slice(0, 5);
  }

  private triggerPlayerHurtFeedback(attackerPos: Vec3) {
    this.damageFlash = 1.0;
    this.trauma = Math.min(1, this.trauma + 0.42);
    audioEngine.playHurt();

    const toAttacker = Math.atan2(attackerPos.x - this.playerMove.x, attackerPos.z - this.playerMove.z);
    this.damageDirectionAngle = toAttacker + this.playerYaw;
  }

  private spawnTracer(from: Vec3, to: Vec3, hexColor = 0xffe484) {
    const slot = this.tracers.find((t) => t.life <= 0) || this.tracers[0];
    _vA.set(from.x, from.y, from.z);
    _vB.set(to.x, to.y, to.z);
    _vC.subVectors(_vB, _vA);
    const len = _vC.length();
    if (len < 0.05) return;

    _vMid.addVectors(_vA, _vB).multiplyScalar(0.5);
    slot.mesh.position.copy(_vMid);
    _vC.divideScalar(len);
    _quat.setFromUnitVectors(_vUp, _vC);
    slot.mesh.quaternion.copy(_quat);
    slot.mesh.scale.set(1, Math.min(len, 110), 1);
    slot.mat.color.setHex(hexColor);
    slot.mat.opacity = 0.92;
    slot.mesh.visible = true;
    slot.life = slot.maxLife;
  }

  private spawnExplosionVisual(pos: Vec3) {
    const slot = this.explosions.find((e) => e.life <= 0) || this.explosions[0];
    slot.mesh.position.set(pos.x, pos.y + 0.7, pos.z);
    slot.mesh.scale.setScalar(0.6);
    slot.mat.opacity = 0.92;
    slot.mesh.visible = true;
    slot.life = slot.maxLife;
  }

  private spawnSparks(pos: Vec3, count: number, hexColor: number, speedScale = 1.0) {
    const capped = this.settings.quality === 'low' ? Math.min(6, count) : count;
    let spawned = 0;
    for (const p of this.sparkPool) {
      if (!p.active) {
        p.active = true;
        p.x = pos.x;
        p.y = pos.y;
        p.z = pos.z;
        p.vx = (Math.random() - 0.5) * 8.5 * speedScale;
        p.vy = (2.2 + Math.random() * 5.8) * speedScale;
        p.vz = (Math.random() - 0.5) * 8.5 * speedScale;
        p.maxLife = 0.24 + Math.random() * 0.28;
        p.life = p.maxLife;
        p.color.setHex(hexColor);
        spawned++;
        if (spawned >= capped) break;
      }
    }
  }

  private detonateBarrel(barrel: BarrelRuntime, killerIsLocalPlayer: boolean) {
    if (!barrel.active) return;
    barrel.active = false;
    barrel.respawnTimer = 15;
    const mesh = this.world.barrelMeshes.get(barrel.id);
    if (mesh) mesh.visible = false;

    const pos: Vec3 = { x: barrel.x, y: barrel.y + 0.65, z: barrel.z };
    this.spawnExplosionVisual(pos);
    this.spawnSparks(pos, 28, 0xff6b1a, 1.9);
    this.spawnSparks(pos, 14, 0xffe46b, 1.5);

    const distToPlayer = Math.hypot(pos.x - this.playerMove.x, pos.z - this.playerMove.z);
    audioEngine.playExplosion(Math.max(0.2, 1 - distToPlayer / 55));
    this.trauma = Math.min(1, this.trauma + Math.max(0.25, 0.85 - distToPlayer / 30));
    this.fovPulse = Math.max(this.fovPulse, distToPlayer < 16 ? 7 : 3);

    const blastRadius = 8.2;
    let blastKills = 0;

    // Damage enemy bots in splash radius
    if (!this.isMultiplayer) {
      for (const bot of this.bots) {
        if (!bot.stats.alive) continue;
        const d = Math.hypot(bot.move.x - pos.x, bot.move.y + 1.0 - pos.y, bot.move.z - pos.z);
        if (d < blastRadius) {
          const dmg = Math.round(145 * (1 - (d / blastRadius) * 0.65));
          const res = applyDamageWithArmor(bot.stats.hp, bot.stats.armor, dmg);
          bot.stats.hp = res.hp;
          bot.stats.armor = res.armor;
          bot.hitFlashTimer = 0.14;
          // Knockback velocity!
          const nx = (bot.move.x - pos.x) / Math.max(0.3, d);
          const nz = (bot.move.z - pos.z) / Math.max(0.3, d);
          bot.move.vx += nx * 12;
          bot.move.vy += 6.5;
          bot.move.vz += nz * 12;

          if (res.eliminated) {
            blastKills++;
            this.eliminateBot(
              bot,
              killerIsLocalPlayer ? this.playerId : 'env_barrel',
              killerIsLocalPlayer ? this.settings.playerName : 'Fuel Blast',
              killerIsLocalPlayer ? this.playerTeam : 'none',
              'Fuel Barrel',
              false,
              true,
            );
          }
        }
      }
    }

    // Light self-knockback & splash if standing right next to barrel
    if (this.playerAlive && distToPlayer < 5.5) {
      const dmg = Math.round(45 * (1 - distToPlayer / 5.5));
      const res = applyDamageWithArmor(this.playerHp, this.playerArmor, dmg);
      this.playerHp = res.hp;
      this.playerArmor = res.armor;
      this.triggerPlayerHurtFeedback(pos);
      const nx = (this.playerMove.x - pos.x) / Math.max(0.4, distToPlayer);
      const nz = (this.playerMove.z - pos.z) / Math.max(0.4, distToPlayer);
      this.playerMove.vx += nx * 13;
      this.playerMove.vy = Math.max(this.playerMove.vy, 7.5);
      this.playerMove.vz += nz * 13;
      if (res.eliminated) {
        this.eliminateLocalPlayer('Fuel Barrel', 'none', 'Fuel Barrel', false);
      }
    }

    // Chain reaction on nearby barrels
    for (const other of this.barrels) {
      if (!other.active || other.id === barrel.id) continue;
      if (Math.hypot(other.x - pos.x, other.z - pos.z) < 6.5) {
        this.detonateBarrel(other, killerIsLocalPlayer);
      }
    }

    if (blastKills > 0) {
      this.hitMarker = 'kill';
      this.hitMarkerTimer = 0.3;
      this.hitstopTimer = 0.04;
      audioEngine.playElimination();
    }
  }

  private fireActiveWeapon() {
    if (!this.playerAlive || this.reloading || this.fireCooldown > 0) return;
    const spec = WEAPONS[this.activeWeapon];
    const state = this.loadout[this.activeWeapon];

    if (state.ammoInMag <= 0) {
      this.triggerReload();
      return;
    }

    if (!spec.automatic && this.semiAutoLock) return;
    if (!spec.automatic) this.semiAutoLock = true;

    state.ammoInMag -= 1;
    this.fireCooldown = getFireIntervalSeconds(spec);
    this.viewModel.triggerRecoil(this.activeWeapon);
    audioEngine.playGunshot(this.activeWeapon, 1.0);

    // Crisp recoil kick & impact camera shake
    this.playerPitch = Math.min(1.42, this.playerPitch + spec.recoilPitch * (this.ads ? 0.55 : 0.92));
    this.playerYaw += (Math.random() - 0.5) * spec.recoilYaw * (this.ads ? 0.55 : 0.92);
    this.trauma = Math.min(0.75, this.trauma + (this.activeWeapon === 'hooghly' || this.activeWeapon === 'dakshina12' ? 0.38 : 0.14));

    const origin: Vec3 = {
      x: this.playerMove.x,
      y: this.playerMove.y + this.currentEyeHeight,
      z: this.playerMove.z,
    };

    const spread = this.ads ? spec.spreadAds : spec.spreadHip;
    _vA.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    let anyHit = false;
    let anyHeadshot = false;
    let anyKill = false;
    let mpSentHit = false;

    for (let p = 0; p < spec.pellets; p++) {
      _vB.copy(_vA);
      _vB.x += (Math.random() - 0.5) * spread;
      _vB.y += (Math.random() - 0.5) * spread;
      _vB.z += (Math.random() - 0.5) * spread;
      _vB.normalize();

      const wallDist = raycastWorld(origin, _vB, spec.range, STATIC_COLLIDERS);

      // Check Explosive Fuel Barrels!
      let hitBarrel: BarrelRuntime | null = null;
      let hitBarrelDist = wallDist;
      for (const b of this.barrels) {
        if (!b.active) continue;
        const d = this.raySphereDistance(origin, _vB, { x: b.x, y: b.y + 0.65, z: b.z }, 0.68);
        if (d !== null && d < hitBarrelDist) {
          hitBarrelDist = d;
          hitBarrel = b;
        }
      }

      // Check Tutorial Targets if in tutorial mode
      if (this.mode === 'tutorial') {
        for (const t of TUTORIAL_TARGETS) {
          const mesh = this.world.tutorialTargetMeshes.get(t.id);
          if (!mesh || !mesh.visible) continue;
          const dist = this.raySphereDistance(origin, _vB, { x: t.x, y: t.y, z: t.z }, 0.72);
          if (dist !== null && dist < wallDist) {
            this.tutorialTargetsHit.add(t.id);
            mesh.visible = false;
            this.spawnSparks({ x: t.x, y: t.y, z: t.z }, 16, 0xf4b41a, 1.3);
            anyHit = true;
            anyHeadshot = true;
          }
        }
      }

      // Test bots or remote multiplayer targets along ray
      let hitTargetId: string | null = null;
      let hitTargetDist = hitBarrel ? hitBarrelDist : wallDist;
      let hitIsHead = false;
      let hitPoint: Vec3 = {
        x: origin.x + _vB.x * hitTargetDist,
        y: origin.y + _vB.y * hitTargetDist,
        z: origin.z + _vB.z * hitTargetDist,
      };

      if (this.isMultiplayer) {
        for (const [id, remote] of this.remotePlayers.entries()) {
          if (!remote.snapshot.alive) continue;
          if (!canDamageTarget(this.mode, this.playerId, this.playerTeam, id, remote.snapshot.team)) continue;
          const res = this.rayHitCharacter(origin, _vB, remote.interpPos, hitTargetDist);
          if (res) {
            hitTargetDist = res.dist;
            hitTargetId = id;
            hitIsHead = res.headshot;
            hitPoint = res.point;
            hitBarrel = null;
          }
        }
      } else {
        for (const bot of this.bots) {
          if (!bot.stats.alive) continue;
          if (!canDamageTarget(this.mode, this.playerId, this.playerTeam, bot.stats.id, bot.stats.team)) continue;
          const res = this.rayHitCharacter(origin, _vB, bot.move, hitTargetDist);
          if (res) {
            hitTargetDist = res.dist;
            hitTargetId = bot.stats.id;
            hitIsHead = res.headshot;
            hitPoint = res.point;
            hitBarrel = null;
          }
        }
      }

      // Bright 3D tracer bolt from muzzle to impact point
      const muzzleOrigin: Vec3 = {
        x: origin.x + Math.cos(this.playerYaw) * 0.22 - Math.sin(this.playerYaw) * 0.55,
        y: origin.y - 0.14,
        z: origin.z - Math.sin(this.playerYaw) * 0.22 - Math.cos(this.playerYaw) * 0.55,
      };
      this.spawnTracer(muzzleOrigin, hitPoint, this.activeWeapon === 'hooghly' ? 0x67e8f9 : 0xffe484);

      if (hitBarrel) {
        anyHit = true;
        this.detonateBarrel(hitBarrel, true);
      } else if (hitTargetId) {
        anyHit = true;
        if (hitIsHead) anyHeadshot = true;
        this.spawnSparks(hitPoint, hitIsHead ? 18 : 10, hitIsHead ? 0xffe066 : 0xff5a36, 1.3);

        if (this.isMultiplayer) {
          if (!mpSentHit) {
            mpSentHit = true;
            multiplayerClient.sendShoot({
              weaponId: this.activeWeapon,
              origin: muzzleOrigin,
              end: hitPoint,
              hitPlayerId: hitTargetId,
              headshot: hitIsHead,
              distance: hitTargetDist,
            });
          }
        } else {
          const bot = this.bots.find((b) => b.stats.id === hitTargetId);
          if (bot && bot.stats.alive) {
            const dmg = computeWeaponDamage(spec, hitTargetDist, hitIsHead);
            const result = applyDamageWithArmor(bot.stats.hp, bot.stats.armor, dmg);
            bot.stats.hp = result.hp;
            bot.stats.armor = result.armor;
            bot.hitFlashTimer = 0.08;
            if (result.eliminated) {
              anyKill = true;
              this.eliminateBot(bot, this.playerId, this.settings.playerName, this.playerTeam, spec.name, hitIsHead, false);
            }
          }
        }
      } else {
        this.spawnSparks(hitPoint, 5, 0xffd78a, 0.9);
      }
    }

    if (this.isMultiplayer && !mpSentHit) {
      const endPoint: Vec3 = {
        x: origin.x + _vA.x * Math.min(spec.range, 60),
        y: origin.y + _vA.y * Math.min(spec.range, 60),
        z: origin.z + _vA.z * Math.min(spec.range, 60),
      };
      multiplayerClient.sendShoot({
        weaponId: this.activeWeapon,
        origin,
        end: endPoint,
        hitPlayerId: null,
        headshot: false,
        distance: 60,
      });
    }

    if (anyKill) {
      this.hitMarker = 'kill';
      this.hitMarkerTimer = 0.28;
      this.hitstopTimer = 0.032;
      audioEngine.playElimination();
    } else if (anyHit) {
      this.hitMarker = anyHeadshot ? 'headshot' : 'normal';
      this.hitMarkerTimer = 0.16;
      audioEngine.playHitMarker(anyHeadshot);
    }

    if (state.ammoInMag === 0 && state.ammoReserve > 0) {
      this.triggerReload();
    }
    this.emitHud();
  }

  private raySphereDistance(origin: Vec3, dir: Vec3, center: Vec3, radius: number): number | null {
    const ocx = origin.x - center.x;
    const ocy = origin.y - center.y;
    const ocz = origin.z - center.z;
    const b = ocx * dir.x + ocy * dir.y + ocz * dir.z;
    const c = ocx * ocx + ocy * ocy + ocz * ocz - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t >= 0 ? t : null;
  }

  private rayHitCharacter(
    origin: Vec3,
    dir: Vec3,
    feetPos: Vec3,
    maxDist: number,
  ): { dist: number; headshot: boolean; point: Vec3 } | null {
    const headDist = this.raySphereDistance(origin, dir, { x: feetPos.x, y: feetPos.y + 1.62, z: feetPos.z }, 0.34);
    if (headDist !== null && headDist < maxDist) {
      return {
        dist: headDist,
        headshot: true,
        point: { x: origin.x + dir.x * headDist, y: origin.y + dir.y * headDist, z: origin.z + dir.z * headDist },
      };
    }
    const torsoDist = this.raySphereDistance(origin, dir, { x: feetPos.x, y: feetPos.y + 1.05, z: feetPos.z }, 0.54);
    if (torsoDist !== null && torsoDist < maxDist) {
      return {
        dist: torsoDist,
        headshot: false,
        point: { x: origin.x + dir.x * torsoDist, y: origin.y + dir.y * torsoDist, z: origin.z + dir.z * torsoDist },
      };
    }
    const legDist = this.raySphereDistance(origin, dir, { x: feetPos.x, y: feetPos.y + 0.48, z: feetPos.z }, 0.46);
    if (legDist !== null && legDist < maxDist) {
      return {
        dist: legDist,
        headshot: false,
        point: { x: origin.x + dir.x * legDist, y: origin.y + dir.y * legDist, z: origin.z + dir.z * legDist },
      };
    }
    return null;
  }

  private eliminateBot(
    victim: BotAgent,
    killerId: string,
    killerName: string,
    killerTeam: TeamId,
    weaponName: string,
    headshot: boolean,
    fromExplosion = false,
  ) {
    victim.stats.alive = false;
    victim.stats.deaths += 1;
    victim.respawnTimer = RESPAWN_DELAY_SEC;
    victim.koTimer = 0;

    for (const f of [this.flags.saffron, this.flags.emerald]) {
      if (f.carrierId === victim.stats.id) {
        f.carrierId = null;
        f.position = { x: victim.move.x, y: 0, z: victim.move.z };
        f.droppedTimer = FLAG_RETURN_TIMEOUT;
      }
    }

    if (killerId === this.playerId) {
      this.playerKills += 1;
      this.playerStreak += 1;
      this.multiKillCount = this.multiKillTimer > 0 ? this.multiKillCount + 1 : 1;
      this.multiKillTimer = 4.6;

      // Adrenaline Kill Siphon (+25 HP, +15 Armor, +25% mag ammo refill + FOV kick!)
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 25);
      this.playerArmor = Math.min(this.playerMaxArmor, this.playerArmor + 15);
      const spec = WEAPONS[this.activeWeapon];
      const wState = this.loadout[this.activeWeapon];
      wState.ammoInMag = Math.min(spec.magSize, wState.ammoInMag + Math.max(1, Math.ceil(spec.magSize * 0.25)));
      this.fovPulse = Math.max(this.fovPulse, 5.5);

      const midAir = !this.playerMove.grounded && this.playerMove.y > 0.9;
      this.playerScore += (headshot ? 135 : 100) + (midAir ? 40 : 0) + (fromExplosion ? 50 : 0);

      if (this.multiKillCount >= 4) {
        this.showBanner(`KOLKATA RAMPAGE! (${this.multiKillCount}x MULTIKILL)`, 2.5);
      } else if (this.multiKillCount === 3) {
        this.showBanner('TRIPLE KILL! +25 HP SIPHON', 2.3);
      } else if (this.multiKillCount === 2) {
        this.showBanner('DOUBLE KILL! +25 HP SIPHON', 2.0);
      } else if (fromExplosion) {
        this.showBanner('BARREL BOOM! +50 BONUS', 2.0);
      } else if (midAir) {
        this.showBanner('MID-AIR ELIMINATION! +40', 2.0);
      } else if (this.playerStreak >= 3) {
        this.showBanner(`${this.playerStreak}x KILL STREAK!`, 2.0);
      }
    } else {
      const killerBot = this.bots.find((b) => b.stats.id === killerId);
      if (killerBot) {
        killerBot.stats.kills += 1;
        killerBot.stats.score += 100;
      }
    }

    if (this.mode === 'tdm' && (killerTeam === 'saffron' || killerTeam === 'emerald')) {
      this.teamScores[killerTeam] += 1;
    }

    this.pushKillFeed({
      id: `kf_${Date.now()}_${Math.random()}`,
      killerName,
      killerTeam,
      victimName: victim.stats.name,
      victimTeam: victim.stats.team,
      weaponName,
      headshot,
      timestamp: Date.now(),
    });
  }

  private eliminateLocalPlayer(killerName: string, killerTeam: TeamId, weaponName: string, headshot: boolean) {
    if (!this.playerAlive) return;
    this.playerAlive = false;
    this.playerDeaths += 1;
    this.playerStreak = 0;
    this.multiKillCount = 0;
    this.multiKillTimer = 0;
    this.playerRespawnTimer = RESPAWN_DELAY_SEC;
    this.ads = false;
    this.reloading = false;
    this.trauma = 0.85;

    for (const f of [this.flags.saffron, this.flags.emerald]) {
      if (f.carrierId === this.playerId) {
        f.carrierId = null;
        f.position = { x: this.playerMove.x, y: 0, z: this.playerMove.z };
        f.droppedTimer = FLAG_RETURN_TIMEOUT;
      }
    }

    if (this.mode === 'tdm' && (killerTeam === 'saffron' || killerTeam === 'emerald')) {
      this.teamScores[killerTeam] += 1;
    }

    this.pushKillFeed({
      id: `kf_${Date.now()}_${Math.random()}`,
      killerName,
      killerTeam,
      victimName: this.settings.playerName,
      victimTeam: this.playerTeam,
      weaponName,
      headshot,
      timestamp: Date.now(),
    });
  }

  private getAllCombatantStats(): CombatantStats[] {
    const list: CombatantStats[] = [
      {
        id: this.playerId,
        name: this.settings.playerName,
        team: this.playerTeam,
        isBot: false,
        kills: this.playerKills,
        deaths: this.playerDeaths,
        captures: this.playerCaptures,
        score: this.playerScore,
        hp: this.playerHp,
        maxHp: this.playerMaxHp,
        armor: this.playerArmor,
        maxArmor: this.playerMaxArmor,
        alive: this.playerAlive,
        weaponId: this.activeWeapon,
        ping: this.pingMs ?? undefined,
      },
    ];

    if (this.isMultiplayer) {
      this.remotePlayers.forEach((r) => {
        list.push({
          id: r.snapshot.id,
          name: r.snapshot.name,
          team: r.snapshot.team,
          isBot: false,
          kills: r.snapshot.kills,
          deaths: r.snapshot.deaths,
          captures: r.snapshot.captures,
          score: r.snapshot.score,
          hp: r.snapshot.hp,
          maxHp: r.snapshot.maxHp,
          armor: r.snapshot.armor,
          maxArmor: r.snapshot.maxArmor,
          alive: r.snapshot.alive,
          weaponId: r.snapshot.weaponId,
        });
      });
    } else {
      for (const b of this.bots) {
        list.push({ ...b.stats });
      }
    }

    return sortScoreboard(list);
  }

  private stepSimulation(dt: number) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.matchElapsed += dt;
    if (!this.isMultiplayer && this.mode !== 'tutorial') {
      this.matchTimeRemaining = Math.max(0, this.matchTimeRemaining - dt);
    }

    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
      if (this.hitMarkerTimer === 0) this.hitMarker = 'none';
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.bannerText = null;
    }
    if (this.multiKillTimer > 0) {
      this.multiKillTimer = Math.max(0, this.multiKillTimer - dt);
      if (this.multiKillTimer === 0) this.multiKillCount = 0;
    }
    if (this.jumpPadCooldown > 0) {
      this.jumpPadCooldown = Math.max(0, this.jumpPadCooldown - dt);
    }

    // Explosive barrel respawns
    for (const b of this.barrels) {
      if (!b.active) {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          b.active = true;
          const m = this.world.barrelMeshes.get(b.id);
          if (m) m.visible = true;
        }
      }
    }

    // 1. Local Player Respawn or High-Speed Movement
    if (!this.playerAlive) {
      if (!this.isMultiplayer) {
        this.playerRespawnTimer = Math.max(0, this.playerRespawnTimer - dt);
        if (this.playerRespawnTimer <= 0) {
          this.resetPlayerAtSpawn(this.playerTeam, false);
        }
      }
    } else {
      const fwd =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) -
        this.touchMove.y;
      const right =
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
        this.touchMove.x;

      if (this.keys.has('KeyQ')) this.playerYaw += dt * 2.4;
      if (this.keys.has('KeyE')) this.playerYaw -= dt * 2.4;

      if (this.touchSlideHoldTimer > 0) {
        this.touchSlideHoldTimer = Math.max(0, this.touchSlideHoldTimer - dt);
      }

      const wantsSprint =
        (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint) &&
        fwd > 0.15 &&
        !this.ads &&
        this.stamina > 6;
      if (wantsSprint) {
        this.stamina = Math.max(0, this.stamina - dt * 16);
      } else {
        this.stamina = Math.min(100, this.stamina + dt * 24);
      }

      const jumpPressed = this.jumpQueued;
      this.jumpQueued = false;
      const crouchPressed = this.crouchQueued;
      this.crouchQueued = false;
      const crouchHeld = this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.touchSlideHoldTimer > 0;

      if (jumpPressed && this.mode === 'tutorial') {
        this.tutorialJumped = true;
      }

      const prevX = this.playerMove.x;
      const prevZ = this.playerMove.z;
      const prevJumps = this.playerMove.jumpsRemaining;
      const prevSlide = this.playerMove.slideTimer;
      const spec = WEAPONS[this.activeWeapon];

      this.playerMove = stepPlayerMovement(
        this.playerMove,
        {
          forward: Math.max(-1, Math.min(1, fwd)),
          right: Math.max(-1, Math.min(1, right)),
          yaw: this.playerYaw,
          sprint: wantsSprint,
          crouchPressed,
          crouchHeld,
          jumpPressed,
          jumpHeld: this.keys.has('Space'),
          speedMultiplier: spec.moveSpeedMultiplier * (this.ads ? 0.72 : 1),
        },
        dt,
        STATIC_COLLIDERS,
        RAMPS,
      );

      // Audio & FOV feedback for Slide-Boost and Mid-Air Double-Jump!
      if (prevSlide <= 0 && this.playerMove.slideTimer > 0) {
        audioEngine.playSlide();
        this.fovPulse = Math.max(this.fovPulse, 6);
      }
      if (prevJumps === 1 && this.playerMove.jumpsRemaining === 0 && !this.playerMove.grounded) {
        audioEngine.playDoubleJump();
        this.fovPulse = Math.max(this.fovPulse, 4.5);
      }

      // Kinetic Jump Pad Check!
      if (this.jumpPadCooldown <= 0) {
        for (const jp of JUMP_PADS) {
          const d = Math.hypot(this.playerMove.x - jp.x, this.playerMove.z - jp.z);
          if (d < 1.65 && Math.abs(this.playerMove.y - jp.y) < 1.35) {
            this.playerMove.vy = jp.boostY;
            this.playerMove.vx += jp.boostX;
            this.playerMove.vz += jp.boostZ;
            this.playerMove.grounded = false;
            this.playerMove.jumpsRemaining = 1;
            this.jumpPadCooldown = 0.45;
            this.fovPulse = 10;
            this.trauma = Math.min(0.6, this.trauma + 0.25);
            audioEngine.playJumpPad();
            this.spawnSparks({ x: jp.x, y: jp.y + 0.3, z: jp.z }, 14, 0xf4b41a, 1.3);
            if (this.mode === 'tutorial') this.tutorialJumped = true;
            break;
          }
        }
      }

      const stepDist = Math.hypot(this.playerMove.x - prevX, this.playerMove.z - prevZ);
      if (this.mode === 'tutorial') {
        this.tutorialMovedDist += stepDist;
      }

      if (this.playerMove.grounded && this.playerMove.slideTimer <= 0 && stepDist > 0.005) {
        this.footstepAcc += stepDist;
        const strideLen = wantsSprint ? 3.1 : 2.4;
        if (this.footstepAcc >= strideLen) {
          this.footstepAcc = 0;
          audioEngine.playFootstep(wantsSprint);
        }
      }

      // Weapon cooldown & reloading
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      if (this.reloading) {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          this.reloading = false;
          this.loadout[this.activeWeapon] = applyReload(this.loadout[this.activeWeapon]);
          this.emitHud();
        }
      }

      // Firing
      if (this.mouseDown || this.touchFiring) {
        this.fireActiveWeapon();
      }

      // Pickups check
      for (const pk of this.pickups) {
        if (!pk.active) {
          pk.respawnTimer -= dt;
          if (pk.respawnTimer <= 0) {
            pk.active = true;
            const m = this.world.pickupMeshes.get(pk.id);
            if (m) m.visible = true;
          }
          continue;
        }
        const d = Math.hypot(this.playerMove.x - pk.position.x, this.playerMove.z - pk.position.z);
        if (d < 1.8 && Math.abs(this.playerMove.y - pk.position.y) < 1.6) {
          let consumed = false;
          if (pk.type === 'health' && this.playerHp < this.playerMaxHp) {
            this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 50);
            consumed = true;
          } else if (pk.type === 'armor' && this.playerArmor < this.playerMaxArmor) {
            this.playerArmor = Math.min(this.playerMaxArmor, this.playerArmor + 40);
            consumed = true;
          } else if (pk.type === 'ammo') {
            this.loadout = refillAmmo(this.loadout);
            consumed = true;
          }
          if (consumed) {
            pk.active = false;
            pk.respawnTimer = 12;
            const m = this.world.pickupMeshes.get(pk.id);
            if (m) m.visible = false;
            audioEngine.playPickup();
          }
        }
      }
    }

    // 2. Multiplayer Outbound Position Sync (15Hz)
    if (this.isMultiplayer) {
      this.mpSendAcc += dt;
      if (this.mpSendAcc >= 0.066) {
        this.mpSendAcc = 0;
        multiplayerClient.sendMove(
          this.playerMove.x,
          this.playerMove.y,
          this.playerMove.z,
          this.playerYaw,
          this.activeWeapon,
        );
      }

      this.remotePlayers.forEach((actor) => {
        const s = actor.snapshot;
        const alpha = 1 - Math.exp(-14 * dt);
        const prevX = actor.interpPos.x;
        const prevZ = actor.interpPos.z;
        actor.interpPos.lerp(_vA.set(s.x, s.y, s.z), alpha);
        actor.interpYaw = THREE.MathUtils.lerp(actor.interpYaw, s.yaw, alpha);
        const spd = Math.hypot(actor.interpPos.x - prevX, actor.interpPos.z - prevZ) / Math.max(0.001, dt);

        actor.visual.root.position.copy(actor.interpPos);
        actor.visual.root.rotation.y = actor.interpYaw;
        if (actor.hitFlashTimer > 0) actor.hitFlashTimer = Math.max(0, actor.hitFlashTimer - dt);
        actor.visual.setHitFlash(actor.hitFlashTimer > 0);
        if (!s.alive) actor.koTimer += dt;
        actor.visual.updateAnimation(dt, spd, s.alive, actor.koTimer, false);
      });
    } else {
      // 3. Offline Bot AI Simulation
      const targets: TargetCandidate[] = [
        {
          id: this.playerId,
          team: this.playerTeam,
          pos: { x: this.playerMove.x, y: this.playerMove.y, z: this.playerMove.z },
          alive: this.playerAlive,
        },
        ...this.bots.map((b) => ({
          id: b.stats.id,
          team: b.stats.team,
          pos: { x: b.move.x, y: b.move.y, z: b.move.z },
          alive: b.stats.alive,
        })),
      ];

      for (const bot of this.bots) {
        if (!bot.stats.alive) {
          bot.respawnTimer -= dt;
          if (bot.respawnTimer <= 0 && this.mode !== 'tutorial') {
            const spPool = SPAWN_POINTS.filter((s) => (bot.stats.team === 'none' ? true : s.team === bot.stats.team));
            const sp = spPool[Math.floor(Math.random() * spPool.length)] || SPAWN_POINTS[1];
            bot.stats.alive = true;
            bot.stats.hp = bot.stats.maxHp;
            bot.stats.armor = bot.stats.maxArmor;
            bot.move = createInitialMovementState(sp.x, sp.y, sp.z);
            bot.yaw = sp.yaw;
            bot.koTimer = 0;
          }
        } else {
          // Let bots launch off Jump Pads too for thrilling vertical firefights!
          const cd = Math.max(0, (this.botJumpPadCooldowns.get(bot.stats.id) ?? 0) - dt);
          this.botJumpPadCooldowns.set(bot.stats.id, cd);
          if (cd <= 0) {
            for (const jp of JUMP_PADS) {
              if (Math.hypot(bot.move.x - jp.x, bot.move.z - jp.z) < 1.5 && Math.abs(bot.move.y - jp.y) < 1.2) {
                bot.move.vy = jp.boostY;
                bot.move.vx += jp.boostX;
                bot.move.vz += jp.boostZ;
                bot.move.grounded = false;
                this.botJumpPadCooldowns.set(bot.stats.id, 1.4);
                break;
              }
            }
          }
        }
      }

      const botShots = stepBots(
        this.bots,
        targets,
        this.mode,
        this.mode === 'tutorial' ? 'easy' : this.botDifficulty,
        this.flags,
        dt,
        this.matchElapsed,
      );

      for (const shot of botShots) {
        const shooter = this.bots.find((b) => b.stats.id === shot.botId);
        if (!shooter) continue;
        this.spawnTracer(shot.origin, shot.targetPos, 0xff8a3d);

        const distToPlayer = Math.hypot(shot.origin.x - this.playerMove.x, shot.origin.z - this.playerMove.z);
        audioEngine.playGunshot(shot.weaponId, Math.max(0.06, 0.72 - distToPlayer / 75));

        if (!shot.hit) continue;
        const spec = WEAPONS[shot.weaponId];
        const rawDmg = Math.round(computeWeaponDamage(spec, shot.distance, shot.headshot) * (this.mode === 'tutorial' ? 0.35 : 0.72));

        if (shot.targetId === this.playerId && this.playerAlive) {
          const res = applyDamageWithArmor(this.playerHp, this.playerArmor, rawDmg);
          this.playerHp = res.hp;
          this.playerArmor = res.armor;
          this.triggerPlayerHurtFeedback(shot.origin);
          if (res.eliminated) {
            shooter.stats.kills += 1;
            shooter.stats.score += 100;
            this.eliminateLocalPlayer(shooter.stats.name, shooter.stats.team, spec.name, shot.headshot);
          }
        } else {
          const victimBot = this.bots.find((b) => b.stats.id === shot.targetId);
          if (victimBot && victimBot.stats.alive) {
            const res = applyDamageWithArmor(victimBot.stats.hp, victimBot.stats.armor, rawDmg);
            victimBot.stats.hp = res.hp;
            victimBot.stats.armor = res.armor;
            victimBot.hitFlashTimer = 0.06;
            if (res.eliminated) {
              this.eliminateBot(
                victimBot,
                shooter.stats.id,
                shooter.stats.name,
                shooter.stats.team,
                spec.name,
                shot.headshot,
                false,
              );
            }
          }
        }
      }

      for (const bot of this.bots) {
        const vis = this.botVisuals.get(bot.stats.id);
        if (!vis) continue;
        vis.root.position.set(bot.move.x, bot.move.y, bot.move.z);
        vis.root.rotation.y = bot.yaw;
        vis.setHitFlash(bot.hitFlashTimer > 0);
        vis.updateAnimation(dt, bot.speed, bot.stats.alive, bot.koTimer, bot.telegraphActive);
      }

      // 4. Offline CTF Flag Update
      if (this.mode === 'ctf') {
        for (const f of [this.flags.saffron, this.flags.emerald]) {
          if (f.carrierId === this.playerId && this.playerAlive) {
            f.position = { x: this.playerMove.x, y: this.playerMove.y, z: this.playerMove.z };
          } else if (f.carrierId) {
            const cb = this.bots.find((b) => b.stats.id === f.carrierId);
            if (cb && cb.stats.alive) {
              f.position = { x: cb.move.x, y: cb.move.y, z: cb.move.z };
            }
          } else if (!f.atBase) {
            f.droppedTimer -= dt;
            if (f.droppedTimer <= 0) {
              f.position = { ...f.homePosition };
              f.atBase = true;
              f.droppedTimer = 0;
            }
          }
        }

        const pCtf = processFlagInteraction(
          this.playerId,
          this.settings.playerName,
          this.playerTeam,
          this.playerMove,
          this.playerAlive,
          this.flags,
        );
        if (pCtf.eventMessage) this.showBanner(pCtf.eventMessage, 2.8);
        if (pCtf.capturedByTeam) {
          this.teamScores[pCtf.capturedByTeam] += 1;
          this.playerCaptures += 1;
          this.playerScore += 250;
          audioEngine.playMatchStart();
        }

        for (const b of this.bots) {
          const bCtf = processFlagInteraction(b.stats.id, b.stats.name, b.stats.team, b.move, b.stats.alive, this.flags);
          if (bCtf.eventMessage) this.showBanner(bCtf.eventMessage, 2.5);
          if (bCtf.capturedByTeam) {
            this.teamScores[bCtf.capturedByTeam] += 1;
            b.stats.captures += 1;
            b.stats.score += 250;
          }
        }
      }

      // 5. Tutorial Milestone Evaluation
      if (this.mode === 'tutorial') {
        this.tutorialSteps[0].completed = this.tutorialMovedDist >= 4.0;
        this.tutorialSteps[1].completed = this.tutorialJumped;
        this.tutorialSteps[2].completed = this.tutorialTargetsHit.size >= TUTORIAL_TARGETS.length;
        this.tutorialSteps[3].completed = this.tutorialReloaded;
        this.tutorialSteps[4].completed = this.tutorialSwitched;
        this.tutorialSteps[5].completed = this.playerKills >= 1;

        if (this.tutorialSteps.every((s) => s.completed)) {
          audioEngine.playMatchEnd(true);
          this.callbacks.onMatchSummary({
            victory: true,
            headline: 'TRAINING COMPLETE',
            subline: 'You are ready for live Kolkata combat!',
            mode: 'tutorial',
            durationSec: Math.round(this.matchElapsed),
            playerKills: this.playerKills,
            playerDeaths: this.playerDeaths,
            playerScore: 500,
            teamScores: this.teamScores,
            scoreboard: this.getAllCombatantStats(),
            isMultiplayer: false,
          });
          this.setPhase('gameover');
          return;
        }
      }

      // 6. Offline Match Win Condition Evaluation
      const combatants = this.getAllCombatantStats();
      const evalRes = evaluateMatchWin({
        mode: this.mode,
        timeRemaining: this.matchTimeRemaining,
        teamScores: this.teamScores,
        combatants,
      });
      if (evalRes.finished) {
        const victory =
          this.mode === 'ffa'
            ? evalRes.winnerPlayerId === this.playerId
            : evalRes.winnerTeam === this.playerTeam;
        audioEngine.playMatchEnd(victory);
        this.callbacks.onMatchSummary({
          victory,
          headline: victory ? 'VICTORY IN KOLKATA' : 'DEFEAT',
          subline:
            this.mode === 'ffa'
              ? victory
                ? `Top Finisher with ${this.playerKills} Eliminations`
                : `Finished with ${this.playerKills} Eliminations`
              : `Saffron Squad ${this.teamScores.saffron} — ${this.teamScores.emerald} Emerald Guard`,
          mode: this.mode,
          durationSec: Math.round(this.matchElapsed),
          playerKills: this.playerKills,
          playerDeaths: this.playerDeaths,
          playerScore: this.playerScore,
          teamScores: { ...this.teamScores },
          scoreboard: combatants,
          isMultiplayer: false,
        });
        this.setPhase('gameover');
      }
    }

    // Update CTF 3D flag positions
    if (this.mode === 'ctf') {
      this.world.flagMeshes.saffron.position.set(
        this.flags.saffron.position.x,
        this.flags.saffron.position.y + (this.flags.saffron.carrierId ? 1.8 : 0),
        this.flags.saffron.position.z,
      );
      this.world.flagMeshes.emerald.position.set(
        this.flags.emerald.position.x,
        this.flags.emerald.position.y + (this.flags.emerald.carrierId ? 1.8 : 0),
        this.flags.emerald.position.z,
      );
    }
  }

  private updateEffectsAndCamera(dt: number) {
    this.skyMat.uniforms.uTime.value = this.elapsed;

    // Update 3D volumetric tracer beams
    for (const tr of this.tracers) {
      if (tr.life > 0) {
        tr.life -= dt;
        if (tr.life <= 0) {
          tr.mesh.visible = false;
        } else {
          tr.mat.opacity = (tr.life / tr.maxLife) * 0.92;
        }
      }
    }

    // Update explosion fireballs
    for (const ex of this.explosions) {
      if (ex.life > 0) {
        ex.life -= dt;
        if (ex.life <= 0) {
          ex.mesh.visible = false;
        } else {
          const prog = 1 - ex.life / ex.maxLife;
          const radius = 0.8 + prog * 6.5;
          ex.mesh.scale.setScalar(radius);
          ex.mat.opacity = (1 - prog) * 0.82;
        }
      }
    }

    // Update pooled spark particles
    let anySparkDirty = false;
    for (let i = 0; i < this.sparkPool.length; i++) {
      const p = this.sparkPool[i];
      if (!p.active) continue;
      anySparkDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        this.sparkInst.setMatrixAt(i, _dummy.matrix);
      } else {
        p.vy -= 16 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const s = (p.life / p.maxLife) * 1.2;
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.scale.set(s, s, s);
        _dummy.rotation.set(p.life * 9, p.life * 7, 0);
        _dummy.updateMatrix();
        this.sparkInst.setMatrixAt(i, _dummy.matrix);
        this.sparkInst.setColorAt(i, p.color);
      }
    }
    if (anySparkDirty) {
      this.sparkInst.instanceMatrix.needsUpdate = true;
      if (this.sparkInst.instanceColor) this.sparkInst.instanceColor.needsUpdate = true;
    }

    // Ambient world animations (flags, pickups, kinetic jump pads)
    this.world.updateAmbient(this.elapsed);

    // Camera choreography: Title flyover vs Active First-Person Rig
    if (this.phase === 'title' || this.phase === 'loading') {
      const angle = this.elapsed * 0.14;
      const camX = -14 + Math.sin(angle) * 16;
      const camZ = 22 + Math.cos(angle) * 10;
      const camY = 11.5 + Math.sin(angle * 1.4) * 1.8;
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(8, 5.2, -18);
      if (Math.abs(this.camera.fov - 60) > 0.2) {
        this.camera.fov = 60;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Active gameplay camera: speed-reactive FOV surge, dynamic strafe/slide banking & punchy shake!
    this.trauma = Math.max(0, this.trauma - dt * 2.9);
    this.fovPulse = Math.max(0, this.fovPulse - dt * 16);
    const shake = this.trauma * this.trauma;
    const shakePitch = (Math.random() - 0.5) * 0.075 * shake;
    const shakeYaw = (Math.random() - 0.5) * 0.075 * shake;

    const spec = WEAPONS[this.activeWeapon];
    const horizSpeed = Math.hypot(this.playerMove.vx, this.playerMove.vz);
    const isSliding = this.playerMove.slideTimer > 0;
    const speedFovBoost = !this.ads && this.playerAlive ? Math.max(0, (horizSpeed - 11.5) * 1.15) : 0;
    const targetFov =
      this.ads && this.playerAlive
        ? spec.adsFov
        : Math.min(112, this.settings.fov + speedFovBoost + this.fovPulse);

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-13 * dt));
      this.camera.updateProjectionMatrix();
    }

    // Smooth slide / crouch eye height drop
    const crouchHeld = this.keys.has('KeyC') || this.keys.has('ControlLeft');
    const desiredEye = isSliding || (crouchHeld && this.playerMove.grounded) ? SLIDE_EYE_HEIGHT : PLAYER_EYE_HEIGHT;
    this.currentEyeHeight = THREE.MathUtils.lerp(this.currentEyeHeight, desiredEye, 1 - Math.exp(-16 * dt));

    // Strafe & slide camera roll for exhilarating Repuls-style motion feel
    const strafeInput =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const targetRoll = !this.playerAlive
      ? 0.25
      : isSliding
        ? -0.068
        : -strafeInput * (this.ads ? 0.008 : 0.032);
    this.cameraRoll = THREE.MathUtils.lerp(this.cameraRoll, targetRoll, 1 - Math.exp(-12 * dt));

    const eyeY = this.playerAlive ? this.playerMove.y + this.currentEyeHeight : this.playerMove.y + 0.55;
    this.camera.position.set(this.playerMove.x, eyeY, this.playerMove.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.playerYaw + shakeYaw;
    this.camera.rotation.x = this.playerAlive ? this.playerPitch + shakePitch : -0.35;
    this.camera.rotation.z = this.cameraRoll;

    // Decay weapon mouse sway smoothly
    const swayDecay = 1 - Math.exp(-12 * dt);
    this.swayX = THREE.MathUtils.lerp(this.swayX, 0, swayDecay);
    this.swayY = THREE.MathUtils.lerp(this.swayY, 0, swayDecay);

    // Update 3D weapon viewmodel
    const moveRatio = Math.min(1.6, horizSpeed / 11.8);
    const reloadProg = this.reloading ? 1 - this.reloadTimer / spec.reloadTime : 0;
    const isSniperScoped = this.activeWeapon === 'hooghly' && this.ads && this.playerAlive && !this.reloading;
    this.viewModel.update(
      dt,
      moveRatio,
      this.playerMove.grounded,
      this.ads,
      this.reloading,
      reloadProg,
      isSniperScoped,
      isSliding,
      this.cameraRoll,
      this.swayX,
      this.swayY,
    );
  }

  private emitHud() {
    const spec = WEAPONS[this.activeWeapon];
    const wState = this.loadout[this.activeWeapon];
    const scoreboard = this.getAllCombatantStats();

    const minimapActors: HudSnapshot['minimapActors'] = [];
    if (this.isMultiplayer) {
      this.remotePlayers.forEach((r) => {
        minimapActors.push({
          id: r.snapshot.id,
          x: r.interpPos.x,
          z: r.interpPos.z,
          team: r.snapshot.team,
          alive: r.snapshot.alive,
        });
      });
    } else {
      for (const b of this.bots) {
        minimapActors.push({
          id: b.stats.id,
          x: b.move.x,
          z: b.move.z,
          team: b.stats.team,
          alive: b.stats.alive,
        });
      }
    }
    if (this.mode === 'ctf') {
      minimapActors.push(
        { id: 'flag_saffron', x: this.flags.saffron.position.x, z: this.flags.saffron.position.z, team: 'saffron', alive: true, isFlag: true },
        { id: 'flag_emerald', x: this.flags.emerald.position.x, z: this.flags.emerald.position.z, team: 'emerald', alive: true, isFlag: true },
      );
    }

    const findCarrierName = (carrierId: string | null) => {
      if (!carrierId) return null;
      if (carrierId === this.playerId) return this.settings.playerName;
      return scoreboard.find((s) => s.id === carrierId)?.name || 'Runner';
    };

    const sprinting =
      this.playerMove.slideTimer > 0 ||
      ((this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
        (this.keys.has('KeyW') || this.keys.has('ArrowUp')) &&
        this.stamina > 6 &&
        !this.ads);

    this.callbacks.onHudUpdate({
      hp: Math.round(this.playerHp),
      maxHp: this.playerMaxHp,
      armor: Math.round(this.playerArmor),
      maxArmor: this.playerMaxArmor,
      alive: this.playerAlive,
      respawnTimer: Number(this.playerRespawnTimer.toFixed(1)),
      weaponId: this.activeWeapon,
      ammoInMag: wState.ammoInMag,
      ammoReserve: wState.ammoReserve,
      reloading: this.reloading,
      reloadProgress: this.reloading ? Math.max(0, Math.min(1, 1 - this.reloadTimer / spec.reloadTime)) : 0,
      ads: this.ads,
      sprinting,
      stamina: Math.round(this.stamina),
      mode: this.mode,
      matchTimeRemaining: Math.ceil(this.matchTimeRemaining),
      playerTeam: this.playerTeam,
      teamScores: { ...this.teamScores },
      flagStatus: {
        saffron: { atBase: this.flags.saffron.atBase, carrierName: findCarrierName(this.flags.saffron.carrierId) },
        emerald: { atBase: this.flags.emerald.atBase, carrierName: findCarrierName(this.flags.emerald.carrierId) },
      },
      playerKills: this.playerKills,
      playerDeaths: this.playerDeaths,
      playerScore: this.playerScore,
      streak: this.playerStreak,
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      damageDirectionAngle: this.damageDirectionAngle,
      killFeed: this.killFeed,
      scoreboard,
      minimapPlayer: { x: this.playerMove.x, z: this.playerMove.z, yaw: this.playerYaw },
      minimapActors,
      fps: this.currentFps,
      pingMs: this.pingMs,
      isMultiplayer: this.isMultiplayer,
      roomName: this.roomName,
      pointerLocked: this.pointerLocked,
      tutorialSteps: this.tutorialSteps.map((s) => ({ ...s })),
      bannerText: this.bannerText,
      weaponStates: {
        agni7: { ...this.loadout.agni7 },
        banga9: { ...this.loadout.banga9 },
        hooghly: { ...this.loadout.hooghly },
        dakshina12: { ...this.loadout.dakshina12 },
        shakti45: { ...this.loadout.shakti45 },
      },
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    this.lastTime = performance.now();
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.elapsed += dt;

      this.fpsFrames += 1;
      this.fpsTimer += rawDt;
      if (this.fpsTimer >= 0.6) {
        this.currentFps = Math.min(144, Math.round(this.fpsFrames / this.fpsTimer));
        this.fpsFrames = 0;
        this.fpsTimer = 0;
      }

      if (this.phase === 'playing') {
        this.stepSimulation(dt);
      }
      this.updateEffectsAndCamera(dt);

      this.renderer.render(this.scene, this.camera);

      if (this.phase === 'playing') {
        this.hudEmitAcc += dt;
        if (this.hudEmitAcc >= 0.09) {
          this.hudEmitAcc = 0;
          this.emitHud();
        }
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  // Event listeners
  private onResize = () => {
    if (this.disposed) return;
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.render(this.scene, this.camera);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

    if (this.phase === 'playing') {
      if (e.code === 'Space' && !this.keys.has('Space')) {
        this.jumpQueued = true;
      }
      if ((e.code === 'KeyC' || e.code === 'ControlLeft') && !this.keys.has(e.code)) {
        this.crouchQueued = true;
      }
      this.keys.add(e.code);

      if (e.code === 'KeyR') this.triggerReload();
      if (e.code === 'Digit1') this.selectWeapon('agni7');
      if (e.code === 'Digit2') this.selectWeapon('banga9');
      if (e.code === 'Digit3') this.selectWeapon('hooghly');
      if (e.code === 'Digit4') this.selectWeapon('dakshina12');
      if (e.code === 'Digit5') this.selectWeapon('shakti45');
      if (e.code === 'KeyP' || e.code === 'Escape') {
        this.pause();
      }
    } else if (this.phase === 'paused') {
      if (e.code === 'KeyP' || e.code === 'Escape') {
        this.resume();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' || this.settings.touchControls) return;
    const scale = (this.ads && this.activeWeapon === 'hooghly' ? 0.35 : this.ads ? 0.65 : 1) * 0.0024 * this.settings.sensitivity;

    if (this.pointerLocked) {
      this.playerYaw -= e.movementX * scale;
      this.playerPitch = Math.max(-1.42, Math.min(1.42, this.playerPitch - e.movementY * scale));
      this.swayX = Math.max(-1, Math.min(1, this.swayX - e.movementX * 0.006));
      this.swayY = Math.max(-1, Math.min(1, this.swayY + e.movementY * 0.006));
    } else if (e.buttons !== 0) {
      // Smooth drag-to-aim fallback when iframe pointer lock is unavailable
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.playerYaw -= dx * scale * 1.4;
      this.playerPitch = Math.max(-1.42, Math.min(1.42, this.playerPitch - dy * scale * 1.4));
      this.swayX = Math.max(-1, Math.min(1, this.swayX - dx * 0.008));
      this.swayY = Math.max(-1, Math.min(1, this.swayY + dy * 0.008));
    }
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing' || this.settings.touchControls) return;
    if (e.target instanceof HTMLElement && e.target.closest('button')) return;

    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    audioEngine.unlock();
    if (!this.pointerLocked && !this.settings.touchControls) {
      this.requestPointerLockSafe();
    }

    if (e.button === 0) {
      this.mouseDown = true;
      this.fireActiveWeapon();
    } else if (e.button === 2) {
      this.ads = true;
      this.emitHud();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDown = false;
      this.semiAutoLock = false;
    } else if (e.button === 2) {
      this.ads = false;
      this.emitHud();
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    const idx = WEAPON_ORDER.indexOf(this.activeWeapon);
    const nextIdx = (idx + (e.deltaY > 0 ? 1 : -1) + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.selectWeapon(WEAPON_ORDER[nextIdx]);
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing') e.preventDefault();
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onWindowBlur = () => {
    this.keys.clear();
    this.mouseDown = false;
    this.ads = false;
  };

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    this.clearBotsAndRemotes();
    this.viewModel.dispose();
    this.world.dispose();
    this.textures.dispose();
    if (this.tracers.length > 0) {
      this.tracers[0].mesh.geometry.dispose();
      for (const tr of this.tracers) tr.mat.dispose();
    }
    if (this.explosions.length > 0) {
      this.explosions[0].mesh.geometry.dispose();
      for (const ex of this.explosions) ex.mat.dispose();
    }
    this.sparkInst.geometry.dispose();
    (this.sparkInst.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
