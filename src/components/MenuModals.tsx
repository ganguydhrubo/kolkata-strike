import { useState } from 'react';
import { X, RefreshCw, Plus, Users, Play, Volume2, VolumeX } from 'lucide-react';
import type { BotDifficulty, GameMode, GameSettings, GraphicsQuality, RoomSummary } from '../game/types';
import { WEAPON_ORDER, WEAPONS } from '../game/weapons';
import type { MenuModalType } from './MainMenu';

interface MenuModalsProps {
  activeModal: MenuModalType;
  onClose: () => void;
  selectedMode: Exclude<GameMode, 'tutorial'>;
  onSelectMode: (mode: Exclude<GameMode, 'tutorial'>) => void;
  botCount: number;
  onBotCountChange: (count: number) => void;
  botDifficulty: BotDifficulty;
  onBotDifficultyChange: (diff: BotDifficulty) => void;
  onLaunchOffline: () => void;
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  wsStatus: 'connecting' | 'connected' | 'disconnected' | 'error';
  rooms: RoomSummary[];
  mpError: string | null;
  onRefreshRooms: () => void;
  onCreateRoom: (name: string, mode: Exclude<GameMode, 'tutorial'>, maxPlayers: number) => void;
  onJoinRoom: (roomId: string) => void;
  onQuickMatch: (mode: Exclude<GameMode, 'tutorial'>) => void;
}

export function MenuModals({
  activeModal,
  onClose,
  selectedMode,
  onSelectMode,
  botCount,
  onBotCountChange,
  botDifficulty,
  onBotDifficultyChange,
  onLaunchOffline,
  settings,
  onUpdateSettings,
  wsStatus,
  rooms,
  mpError,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onQuickMatch,
}: MenuModalsProps) {
  const [roomName, setRoomName] = useState('Howrah Street Clash');
  const [roomMode, setRoomMode] = useState<Exclude<GameMode, 'tutorial'>>('ffa');
  const [roomMax, setRoomMax] = useState(8);

  if (!activeModal) return null;

  const titles: Record<Exclude<MenuModalType, null>, string> = {
    multiplayer: 'Multiplayer Rooms',
    practice: 'Practice with Bots',
    modes: 'Game Modes & Arsenal',
    settings: 'Game & Graphics Settings',
    controls: 'Controls Reference',
    credits: 'Credits & Attribution',
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label={titles[activeModal]}
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-[#16191F] border border-white/14 shadow-2xl overflow-hidden">
        {/* Top Tricolor Hairline */}
        <div className="h-1 w-full flex">
          <div className="flex-1 bg-[#FF9933]" />
          <div className="flex-1 bg-[#F5EFE6]" />
          <div className="flex-1 bg-[#138808]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h2 className="font-display text-2xl font-bold tracking-wide uppercase text-[#F5EFE6]">
            {titles[activeModal]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-[#A8A095] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto ks-scroll space-y-6 text-sm text-[#DDD5C7]">
          {activeModal === 'multiplayer' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div className="space-y-1">
                  <div className="text-xs text-[#9E968A]">
                    Server Connection:{' '}
                    <span className={wsStatus === 'connected' ? 'text-[#22C55E] font-semibold' : 'text-[#F4B41A] font-semibold'}>
                      {wsStatus === 'connected' ? 'Connected (Real-Time WebSocket)' : wsStatus === 'connecting' ? 'Connecting...' : 'Offline — Use Practice with Bots'}
                    </span>
                  </div>
                  <div className="text-xs text-[#9E968A]">
                    All players shown in Multiplayer rooms are real connected players — bots are never disguised as online humans.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onRefreshRooms}
                    className="flex items-center gap-1.5 px-3 py-2 bg-[#222730] hover:bg-[#2C323E] text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Refresh
                  </button>
                  <button
                    type="button"
                    disabled={wsStatus !== 'connected'}
                    onClick={() => onQuickMatch(selectedMode)}
                    className="px-4 py-2 bg-[#F4B41A] hover:bg-[#FFC433] disabled:opacity-40 text-[#111316] font-bold text-xs uppercase tracking-wide cursor-pointer"
                  >
                    Quick Matchmaking
                  </button>
                </div>
              </div>

              {mpError && (
                <div className="px-4 py-2.5 bg-red-950/60 border border-red-500/40 text-red-200 text-xs">
                  {mpError}
                </div>
              )}

              {/* Callsign input */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                <label htmlFor="mp-callsign" className="text-xs font-semibold text-[#B8AFA2] w-32 shrink-0">
                  Player Callsign
                </label>
                <input
                  id="mp-callsign"
                  type="text"
                  maxLength={18}
                  value={settings.playerName}
                  onChange={(e) => onUpdateSettings({ ...settings, playerName: e.target.value })}
                  className="flex-1 px-3 py-2 bg-[#111316] border border-white/15 text-[#F5EFE6] text-sm focus:outline-none focus:border-[#F4B41A]"
                />
              </div>

              {/* Create Room Form */}
              <div className="pt-4 border-t border-white/10 space-y-3">
                <h3 className="font-display text-lg font-bold uppercase text-[#F4B41A]">Create New Room</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="room-name" className="block text-xs text-[#9E968A] mb-1">
                      Room Name
                    </label>
                    <input
                      id="room-name"
                      type="text"
                      maxLength={28}
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      className="w-full px-3 py-2 bg-[#111316] border border-white/15 text-[#F5EFE6] text-sm focus:outline-none focus:border-[#F4B41A]"
                    />
                  </div>
                  <div>
                    <label htmlFor="room-mode" className="block text-xs text-[#9E968A] mb-1">
                      Mode
                    </label>
                    <select
                      id="room-mode"
                      value={roomMode}
                      onChange={(e) => setRoomMode(e.target.value as Exclude<GameMode, 'tutorial'>)}
                      className="w-full px-3 py-2 bg-[#111316] border border-white/15 text-[#F5EFE6] text-sm focus:outline-none focus:border-[#F4B41A]"
                    >
                      <option value="ffa">Free-for-All</option>
                      <option value="tdm">Team Deathmatch</option>
                      <option value="ctf">Capture the Flag</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="room-max" className="block text-xs text-[#9E968A] mb-1">
                      Max Players
                    </label>
                    <select
                      id="room-max"
                      value={roomMax}
                      onChange={(e) => setRoomMax(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-[#111316] border border-white/15 text-[#F5EFE6] text-sm focus:outline-none focus:border-[#F4B41A]"
                    >
                      {[2, 4, 6, 8, 10, 12].map((n) => (
                        <option key={n} value={n}>
                          {n} Players
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={wsStatus !== 'connected'}
                  onClick={() => onCreateRoom(roomName, roomMode, roomMax)}
                  className="flex items-center gap-2 px-4 py-2.5 bg-[#1E6F5C] hover:bg-[#24856E] disabled:opacity-40 text-white font-semibold text-xs uppercase tracking-wide cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create &amp; Deploy Room
                </button>
              </div>

              {/* Active Rooms List */}
              <div className="pt-4 border-t border-white/10 space-y-2.5">
                <h3 className="font-display text-lg font-bold uppercase text-[#F5EFE6]">
                  Active Public Rooms ({rooms.length})
                </h3>
                {rooms.length === 0 ? (
                  <p className="text-xs text-[#9E968A] py-4">
                    No active public rooms right now. Create a room above or click Quick Matchmaking to start one, or practice offline with bots.
                  </p>
                ) : (
                  <div className="divide-y divide-white/10 border border-white/10">
                    {rooms.map((r) => (
                      <div key={r.id} className="flex items-center justify-between px-4 py-3 bg-[#12151A]">
                        <div>
                          <div className="font-semibold text-[#F5EFE6]">{r.name}</div>
                          <div className="text-xs text-[#9E968A] flex items-center gap-2">
                            <span>{r.mode.toUpperCase()}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">
                              <Users className="w-3 h-3 inline mr-1" />
                              {r.playerCount}/{r.maxPlayers}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={r.playerCount >= r.maxPlayers}
                          onClick={() => onJoinRoom(r.id)}
                          className="px-4 py-1.5 bg-[#F4B41A] hover:bg-[#FFC433] disabled:opacity-40 text-[#111316] font-bold text-xs uppercase cursor-pointer"
                        >
                          {r.playerCount >= r.maxPlayers ? 'Full' : 'Join'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeModal === 'practice' && (
            <div className="space-y-5">
              <p className="text-xs text-[#B8AFA2]">
                Train offline on the Kolkata Battlefield against intelligent AI squads (Rusher, Tactician, and Marksman archetypes).
              </p>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#B8AFA2]">Match Mode</span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['ffa', 'Free-for-All'],
                      ['tdm', 'Team Deathmatch'],
                      ['ctf', 'Capture the Flag'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectMode(id)}
                      className={`px-3 py-2.5 text-xs font-semibold border transition-colors cursor-pointer ${
                        selectedMode === id
                          ? 'bg-[#F4B41A] text-[#111316] border-[#F4B41A]'
                          : 'bg-[#12151A] text-[#DDD5C7] border-white/12 hover:border-white/30'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <label htmlFor="bot-count" className="font-semibold text-[#B8AFA2]">
                    Bot Count
                  </label>
                  <span className="font-mono-num font-bold text-[#F4B41A]">{botCount} Bots</span>
                </div>
                <input
                  id="bot-count"
                  type="range"
                  min={2}
                  max={10}
                  value={botCount}
                  onChange={(e) => onBotCountChange(Number(e.target.value))}
                  className="w-full accent-[#F4B41A]"
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#B8AFA2]">Bot Difficulty</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['easy', 'normal', 'hard'] as BotDifficulty[]).map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => onBotDifficultyChange(diff)}
                      className={`px-3 py-2 text-xs font-semibold capitalize border cursor-pointer ${
                        botDifficulty === diff
                          ? 'bg-[#1E6F5C] text-white border-[#1E6F5C]'
                          : 'bg-[#12151A] text-[#DDD5C7] border-white/12 hover:border-white/30'
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={onLaunchOffline}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-[#F4B41A] hover:bg-[#FFC433] text-[#111316] font-display text-xl font-extrabold uppercase tracking-wide cursor-pointer"
                >
                  <Play className="w-5 h-5" />
                  Launch Offline Bot Match
                </button>
              </div>
            </div>
          )}

          {activeModal === 'modes' && (
            <div className="space-y-6">
              <div className="space-y-2.5">
                {(
                  [
                    {
                      id: 'ffa',
                      title: 'Free-for-All Deathmatch',
                      meta: 'Target: 15 Kills · 3:00 Timer',
                      desc: 'Every fighter for themselves across North Kolkata lanes, Ambassador taxis, rooftops, and the Howrah Overpass.',
                    },
                    {
                      id: 'tdm',
                      title: 'Team Deathmatch',
                      meta: 'Saffron Squad vs Emerald Guard · Target: 25 Kills',
                      desc: 'Coordinate pushes across the Tram Boulevard and Maidan pavilion to outscore the opposing squad.',
                    },
                    {
                      id: 'ctf',
                      title: 'Capture the Flag',
                      meta: 'First to 3 Captures · 4:00 Timer',
                      desc: 'Infiltrate the rival heritage quarter, seize their banner, and sprint back to your home base.',
                    },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSelectMode(m.id);
                      onClose();
                    }}
                    className={`w-full text-left p-4 border transition-colors cursor-pointer ${
                      selectedMode === m.id
                        ? 'bg-[#222730] border-[#F4B41A]'
                        : 'bg-[#12151A] border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-bold uppercase text-[#F5EFE6]">{m.title}</span>
                      <span className="text-xs font-mono-num text-[#F4B41A]">{m.meta}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#B8AFA2]">{m.desc}</p>
                  </button>
                ))}
              </div>

              <div className="pt-4 border-t border-white/10 space-y-2.5">
                <h3 className="font-display text-lg font-bold uppercase text-[#F5EFE6]">Kolkata Arsenal (Keys 1–5)</h3>
                <div className="divide-y divide-white/10 border border-white/10">
                  {WEAPON_ORDER.map((id) => {
                    const w = WEAPONS[id];
                    return (
                      <div key={id} className="flex items-center justify-between px-3.5 py-2.5 bg-[#12151A] text-xs">
                        <div>
                          <span className="font-mono-num text-[#F4B41A] mr-2">[{w.slot}]</span>
                          <span className="font-semibold text-[#F5EFE6]">{w.name}</span>
                          <span className="font-bengali text-[#9E968A] ml-2">{w.bengaliName}</span>
                        </div>
                        <div className="text-[#B8AFA2] font-mono-num">
                          DMG {w.damage}{w.pellets > 1 ? `x${w.pellets}` : ''} · {w.fireRateRpm} RPM · MAG {w.magSize}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeModal === 'settings' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#B8AFA2]">
                  Graphics Quality (Optimized for Low-End Indian Laptops)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['low', 'Low (Max FPS)'],
                      ['medium', 'Medium (Balanced)'],
                      ['high', 'High (Full Detail)'],
                    ] as Array<[GraphicsQuality, string]>
                  ).map(([q, label]) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, quality: q })}
                      className={`px-3 py-2.5 text-xs font-semibold border cursor-pointer ${
                        settings.quality === q
                          ? 'bg-[#F4B41A] text-[#111316] border-[#F4B41A]'
                          : 'bg-[#12151A] text-[#DDD5C7] border-white/12 hover:border-white/30'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <label htmlFor="set-sens" className="font-semibold text-[#B8AFA2]">
                    Mouse Sensitivity
                  </label>
                  <span className="font-mono-num text-[#F4B41A]">{settings.sensitivity.toFixed(1)}x</span>
                </div>
                <input
                  id="set-sens"
                  type="range"
                  min={0.3}
                  max={2.5}
                  step={0.1}
                  value={settings.sensitivity}
                  onChange={(e) => onUpdateSettings({ ...settings, sensitivity: Number(e.target.value) })}
                  className="w-full accent-[#F4B41A]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <label htmlFor="set-fov" className="font-semibold text-[#B8AFA2]">
                    Field of View (FOV)
                  </label>
                  <span className="font-mono-num text-[#F4B41A]">{settings.fov}°</span>
                </div>
                <input
                  id="set-fov"
                  type="range"
                  min={65}
                  max={100}
                  step={1}
                  value={settings.fov}
                  onChange={(e) => onUpdateSettings({ ...settings, fov: Number(e.target.value) })}
                  className="w-full accent-[#F4B41A]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="set-vol" className="font-semibold text-[#B8AFA2]">
                    Master Audio Volume
                  </label>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#F4B41A] cursor-pointer"
                  >
                    {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    {settings.muted ? 'Muted' : `${Math.round(settings.volume * 100)}%`}
                  </button>
                </div>
                <input
                  id="set-vol"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  onChange={(e) => onUpdateSettings({ ...settings, volume: Number(e.target.value), muted: false })}
                  className="w-full accent-[#F4B41A]"
                />
              </div>

              <div className="pt-2 border-t border-white/10 flex flex-col gap-3">
                <label className="flex items-center justify-between cursor-pointer text-xs">
                  <span>Show Performance Monitor (FPS &amp; Ping)</span>
                  <input
                    type="checkbox"
                    checked={settings.showPerf}
                    onChange={(e) => onUpdateSettings({ ...settings, showPerf: e.target.checked })}
                    className="w-4 h-4 accent-[#F4B41A]"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer text-xs">
                  <span>Enable On-Screen Mobile Touch Controls</span>
                  <input
                    type="checkbox"
                    checked={settings.touchControls}
                    onChange={(e) => onUpdateSettings({ ...settings, touchControls: e.target.checked })}
                    className="w-4 h-4 accent-[#F4B41A]"
                  />
                </label>
              </div>
            </div>
          )}

          {activeModal === 'controls' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                ['W / A / S / D', 'Move & Strafe'],
                ['Mouse Move', 'Aim Camera (Click canvas to lock)'],
                ['Left Click', 'Fire Active Weapon'],
                ['Right Click', 'Aim Down Sights / Sniper Scope'],
                ['Space (x2)', 'Jump / Mid-Air Double-Jump'],
                ['Shift', 'High-Speed Sprint'],
                ['C / Ctrl', 'Kinetic Slide-Boost'],
                ['R', 'Reload Magazine'],
                ['1 – 5 / Scroll', 'Switch Kolkata Weapons'],
                ['Q / E', 'Keyboard Turn Left / Right'],
                ['Tab', 'Hold for Live Scoreboard'],
                ['M / P', 'Mute Audio / Pause Match'],
              ].map(([key, action]) => (
                <div key={key} className="flex items-center justify-between px-3.5 py-2.5 bg-[#12151A] border border-white/10">
                  <span className="font-mono-num font-bold text-[#F4B41A]">{key}</span>
                  <span className="text-[#DDD5C7]">{action}</span>
                </div>
              ))}
            </div>
          )}

          {activeModal === 'credits' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="font-bengali text-lg font-bold text-[#F4B41A]">কলকাতা স্ট্রাইক · KOLKATA STRIKE</div>
                <p className="text-sm font-semibold text-[#F5EFE6]">Built by Dhrubo AI</p>
                <p className="text-xs text-[#B8AFA2] leading-relaxed">
                  An original, lightweight Indian browser-based 3D multiplayer FPS set in a stylized Kolkata battlefield featuring Howrah-inspired cantilever bridge architecture, North Kolkata heritage streets, yellow Ambassador taxis, tram tracks, tea stalls, and the Maidan.
                </p>
              </div>
              <div className="pt-3 border-t border-white/10 text-xs text-[#9E968A] space-y-1.5">
                <p>3D Rendering: Three.js WebGL2 (100% procedural zero-404 geometry &amp; textures)</p>
                <p>Multiplayer: Authoritative Express + WebSocket (ws) room engine</p>
                <p>Audio: Original Web Audio API procedural sound synthesis</p>
                <p>All map geometry, weapon designs, bot AI, and audio are 100% original creations.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
