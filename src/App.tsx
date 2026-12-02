import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { MainMenu, type MenuModalType } from './components/MainMenu';
import { MenuModals } from './components/MenuModals';
import { GameOverModal, PauseModal } from './components/StatusModals';
import { KolkataFpsEngine } from './game/fpsEngine';
import { multiplayerClient } from './game/network';
import type {
  BotDifficulty,
  GameMode,
  GamePhase,
  GameSettings,
  HudSnapshot,
  MatchSummary,
  RoomSummary,
  WeaponId,
} from './game/types';

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('mobile') === '1') return true;
  if (params.get('mobile') === '0') return false;
  const coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const touchCapable = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return coarse || (touchCapable && window.innerWidth <= 1024);
}

const IS_MOBILE_INITIAL = detectMobileDevice();

const DEFAULT_SETTINGS: GameSettings = {
  quality: IS_MOBILE_INITIAL ? 'low' : 'medium',
  sensitivity: 1.0,
  fov: 75,
  volume: 0.7,
  muted: false,
  showPerf: true,
  touchControls: IS_MOBILE_INITIAL,
  playerName: 'Kolkata Striker',
};

function loadSavedSettings(): GameSettings {
  try {
    const raw = localStorage.getItem('kolkata_strike_settings_v1');
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const base = raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
    if (params?.get('mobile') === '1') base.touchControls = true;
    if (params?.get('mobile') === '0') base.touchControls = false;
    return base;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KolkataFpsEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('loading');
  const [loadProgress, setLoadProgress] = useState(10);
  const [loadLabel, setLoadLabel] = useState('Preparing Kolkata battlefield...');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [summary, setSummary] = useState<MatchSummary | null>(null);

  const [selectedMode, setSelectedMode] = useState<Exclude<GameMode, 'tutorial'>>('ffa');
  const [botCount, setBotCount] = useState(6);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('normal');
  const [settings, setSettings] = useState<GameSettings>(loadSavedSettings);
  const [activeModal, setActiveModal] = useState<MenuModalType>(null);
  const [showScoreboard, setShowScoreboard] = useState(false);

  // Multiplayer WebSocket state
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'error'>('connecting');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [mpError, setMpError] = useState<string | null>(null);

  // Keep latest values accessible inside once-mounted engine/keyboard callbacks
  const stateRef = useRef({
    phase,
    selectedMode,
    botCount,
    botDifficulty,
    settings,
    activeModal,
  });
  stateRef.current = { phase, selectedMode, botCount, botDifficulty, settings, activeModal };

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
    try {
      localStorage.setItem('kolkata_strike_settings_v1', JSON.stringify(next));
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const handlePlayNow = useCallback(() => {
    const { selectedMode: m, botCount: bc, botDifficulty: bd } = stateRef.current;
    setActiveModal(null);
    setShowScoreboard(false);
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.startOfflineMatch(m, bc, bd);
  }, []);

  const handleStartTutorial = useCallback(() => {
    setActiveModal(null);
    setShowScoreboard(false);
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.startTutorial();
  }, []);

  // Mount Three.js FPS Engine & WebSocket Multiplayer Client ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new KolkataFpsEngine(container, stateRef.current.settings, {
      onPhaseChange: (nextPhase) => {
        setPhase(nextPhase);
        if (nextPhase !== 'playing') {
          setShowScoreboard(false);
        }
      },
      onHudUpdate: (snapshot) => setHud(snapshot),
      onMatchSummary: (matchSummary) => setSummary(matchSummary),
      onLoadProgress: (progress, label) => {
        setLoadProgress(progress);
        setLoadLabel(label);
      },
    });
    engineRef.current = engine;

    // Wire real WebSocket multiplayer callbacks
    multiplayerClient.setCallbacks({
      onStatusChange: (status) => setWsStatus(status),
      onRoomsList: (list) => setRooms(list),
      onRoomJoined: (playerId, roomState) => {
        setMpError(null);
        setActiveModal(null);
        engine.startMultiplayerSession(playerId, roomState);
      },
      onRoomState: (roomState) => engine.applyMultiplayerState(roomState),
      onPlayerShot: (data) => engine.handleRemoteShot(data),
      onPlayerDamaged: (data) => engine.handleRemoteDamaged(data),
      onKillEvent: (entry, teamScores) => engine.handleRemoteKill(entry, teamScores),
      onMatchOver: (data) => engine.handleRemoteMatchOver(data),
      onPingUpdate: (ms) => engine.setPing(ms),
      onServerBanner: (text) => engine.showBanner(text, 3.0),
      onError: (msg) => setMpError(msg),
    });
    multiplayerClient.connect();

    // Support ?autostart=1 to jump directly into active gameplay
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const modeParam = params.get('mode');
      if (modeParam === 'tutorial') {
        engine.startTutorial();
      } else {
        const mode: Exclude<GameMode, 'tutorial'> =
          modeParam === 'tdm' || modeParam === 'ctf' ? modeParam : 'ffa';
        engine.startOfflineMatch(mode, stateRef.current.botCount, stateRef.current.botDifficulty, false);
      }
    }

    return () => {
      multiplayerClient.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Global hotkeys: Enter/Space start handshake on Title, M mute toggle, Tab scoreboard
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const { phase: p, activeModal: modal, settings: s } = stateRef.current;

      if (p === 'title' && !modal && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handlePlayNow();
        return;
      }

      if (e.code === 'KeyM') {
        handleUpdateSettings({ ...s, muted: !s.muted });
      }

      if (p === 'playing' && e.code === 'Tab') {
        e.preventDefault();
        setShowScoreboard(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        setShowScoreboard(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Auto-enable mobile touch controls seamlessly on first finger touch if currently off
    const onFirstTouch = () => {
      if (!stateRef.current.settings.touchControls) {
        handleUpdateSettings({ ...stateRef.current.settings, touchControls: true });
      }
      window.removeEventListener('touchstart', onFirstTouch);
    };
    window.addEventListener('touchstart', onFirstTouch, { passive: true });

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('touchstart', onFirstTouch);
    };
  }, [handlePlayNow, handleUpdateSettings]);

  const handleSelectWeapon = useCallback((id: WeaponId) => {
    engineRef.current?.selectWeapon(id);
  }, []);

  return (
    <div className="relative w-full h-full bg-[#111316] overflow-hidden">
      {/* Isolated WebGL Canvas Mount Container (never unmounted on HUD re-renders) */}
      <div
        ref={mountRef}
        data-testid="game-canvas-container"
        className="fixed inset-0 w-full h-full"
      />

      {/* Loading Progress Overlay */}
      {phase === 'loading' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#111316] p-6">
          <div className="w-full max-w-md space-y-4 text-center">
            <div className="font-bengali text-2xl font-bold text-[#F4B41A]">কলকাতা স্ট্রাইক</div>
            <h1 className="font-display text-5xl font-extrabold uppercase tracking-tight text-[#F5EFE6]">
              KOLKATA STRIKE
            </h1>
            <div className="h-2 w-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#F4B41A] transition-all duration-200"
                style={{ width: `${loadProgress}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[#A8A095]">
              <span>{loadLabel}</span>
              <span className="font-mono-num font-bold text-[#F4B41A]">{loadProgress}%</span>
            </div>
            <div className="text-xs text-[#7D766D] pt-2">Built by Dhrubo AI</div>
          </div>
        </div>
      )}

      {/* Title Screen Main Menu */}
      {phase === 'title' && (
        <MainMenu
          selectedMode={selectedMode}
          touchControls={settings.touchControls}
          onToggleTouchControls={() =>
            handleUpdateSettings({ ...settings, touchControls: !settings.touchControls })
          }
          onPlayNow={handlePlayNow}
          onStartTutorial={handleStartTutorial}
          onOpenModal={(m) => {
            setMpError(null);
            if (m === 'multiplayer') multiplayerClient.requestRooms();
            setActiveModal(m);
          }}
        />
      )}

      {/* Active Gameplay HUD */}
      {phase === 'playing' && hud && (
        <GameHud
          hud={hud}
          muted={settings.muted}
          showPerf={settings.showPerf}
          showScoreboard={showScoreboard}
          touchControls={settings.touchControls}
          onToggleMute={() => handleUpdateSettings({ ...settings, muted: !settings.muted })}
          onToggleTouchControls={() =>
            handleUpdateSettings({ ...settings, touchControls: !settings.touchControls })
          }
          onPause={() => engineRef.current?.pause()}
          onToggleScoreboard={() => setShowScoreboard((v) => !v)}
          onSelectWeapon={handleSelectWeapon}
          onTouchMove={(x, y, sprint) => engineRef.current?.setTouchMove(x, y, sprint)}
          onTouchLook={(dx, dy) => engineRef.current?.applyTouchLook(dx, dy)}
          onTouchFire={(active) => engineRef.current?.setTouchFire(active)}
          onTouchJump={() => engineRef.current?.triggerTouchJump()}
          onTouchSlide={() => engineRef.current?.triggerTouchSlide()}
          onTouchReload={() => engineRef.current?.triggerReload()}
          onTouchAds={() => engineRef.current?.toggleTouchAds()}
          onRequestLock={() => engineRef.current?.requestPointerLockSafe()}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && !activeModal && (
        <PauseModal
          onResume={() => engineRef.current?.resume()}
          onRestart={() => engineRef.current?.restartCurrentMode()}
          onOpenSettings={() => setActiveModal('settings')}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Victory / Defeat Match Summary */}
      {phase === 'gameover' && summary && (
        <GameOverModal
          summary={summary}
          onPlayAgain={() => engineRef.current?.restartCurrentMode()}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Sub-Menu Modals (Multiplayer, Practice, Game Modes, Settings, Controls, Credits) */}
      <MenuModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        selectedMode={selectedMode}
        onSelectMode={setSelectedMode}
        botCount={botCount}
        onBotCountChange={setBotCount}
        botDifficulty={botDifficulty}
        onBotDifficultyChange={setBotDifficulty}
        onLaunchOffline={handlePlayNow}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        wsStatus={wsStatus}
        rooms={rooms}
        mpError={mpError}
        onRefreshRooms={() => multiplayerClient.requestRooms()}
        onCreateRoom={(name, mode, maxPlayers) =>
          multiplayerClient.createRoom(name, mode, maxPlayers, settings.playerName)
        }
        onJoinRoom={(roomId) => multiplayerClient.joinRoom(roomId, settings.playerName)}
        onQuickMatch={(mode) => multiplayerClient.quickMatch(mode, settings.playerName)}
      />
    </div>
  );
}
