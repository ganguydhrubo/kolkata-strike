import { Volume2, VolumeX, Pause, Trophy, CheckCircle2, Circle, Smartphone, Maximize2 } from 'lucide-react';
import { ARENA_HALF_SIZE, BUILDINGS, TRAM_CAR } from '../game/mapData';
import type { HudSnapshot, WeaponId } from '../game/types';
import { WEAPON_ORDER, WEAPONS } from '../game/weapons';
import { MobileTouchOverlay } from './MobileTouchOverlay';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  showPerf: boolean;
  showScoreboard: boolean;
  touchControls: boolean;
  onToggleMute: () => void;
  onToggleTouchControls: () => void;
  onPause: () => void;
  onToggleScoreboard: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onTouchMove: (x: number, y: number, sprint: boolean) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchFire: (active: boolean) => void;
  onTouchJump: () => void;
  onTouchSlide: () => void;
  onTouchReload: () => void;
  onTouchAds: () => void;
  onRequestLock: () => void;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export function GameHud({
  hud,
  muted,
  showPerf,
  showScoreboard,
  touchControls,
  onToggleMute,
  onToggleTouchControls,
  onPause,
  onToggleScoreboard,
  onSelectWeapon,
  onTouchMove,
  onTouchLook,
  onTouchFire,
  onTouchJump,
  onTouchSlide,
  onTouchReload,
  onTouchAds,
  onRequestLock,
}: GameHudProps) {
  const activeSpec = WEAPONS[hud.weaponId];
  const isSniperScoped = hud.weaponId === 'hooghly' && hud.ads && hud.alive && !hud.reloading;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const armorPct = Math.max(0, Math.min(100, (hud.armor / hud.maxArmor) * 100));

  // Minimap scales down neatly in mobile touch layout so top viewport stays clear
  const mapSize = touchControls ? 86 : 136;
  const toMapX = (wx: number) => ((wx + ARENA_HALF_SIZE) / (ARENA_HALF_SIZE * 2)) * mapSize;
  const toMapY = (wz: number) => ((wz + ARENA_HALF_SIZE) / (ARENA_HALF_SIZE * 2)) * mapSize;

  const handleToggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // Ignore if fullscreen is blocked inside iframe
    }
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Low-HP & Damage Vignette */}
      {(hud.damageFlash > 0.02 || (hud.alive && hud.hp <= 30)) && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 ${hud.hp <= 30 ? '110px' : '85px'} rgba(210, 38, 30, ${Math.max(
              hud.damageFlash * 0.55,
              hud.alive && hud.hp <= 30 ? 0.34 : 0,
            )})`,
          }}
        />
      )}

      {/* MOBILE DUAL-THUMB MULTI-TOUCH OVERLAY (behind top/bottom HUD buttons) */}
      {touchControls && hud.alive && (
        <MobileTouchOverlay
          ads={hud.ads}
          reloading={hud.reloading}
          sprinting={hud.sprinting}
          onTouchMove={onTouchMove}
          onTouchLook={onTouchLook}
          onTouchFire={onTouchFire}
          onTouchJump={onTouchJump}
          onTouchSlide={onTouchSlide}
          onTouchReload={onTouchReload}
          onTouchAds={onTouchAds}
        />
      )}

      {/* Sniper Scope Optical Overlay */}
      {isSniperScoped && (
        <div className="fixed inset-0 z-10 pointer-events-none flex items-center justify-center">
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 28%, rgba(10, 12, 16, 0.96) 36%)',
            }}
          />
          <svg viewBox="0 0 200 200" className="w-[70vmin] h-[70vmin] relative z-10">
            <circle cx="100" cy="100" r="88" fill="none" stroke="#F4B41A" strokeWidth="1.2" strokeOpacity="0.65" />
            <line x1="12" y1="100" x2="88" y2="100" stroke="#111316" strokeWidth="1.5" />
            <line x1="112" y1="100" x2="188" y2="100" stroke="#111316" strokeWidth="1.5" />
            <line x1="100" y1="12" x2="100" y2="88" stroke="#111316" strokeWidth="1.5" />
            <line x1="100" y1="112" x2="100" y2="188" stroke="#111316" strokeWidth="1.5" />
            <circle cx="100" cy="100" r="2.2" fill="#EF4444" />
          </svg>
        </div>
      )}

      {/* Center Reticle + Hitmarker + Reload Bar (exact screen center) */}
      {hud.alive && !isSniperScoped && (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20"
          aria-hidden="true"
        >
          <svg viewBox="0 0 48 48" className="w-11 h-11">
            <g stroke="#0A0C10" strokeWidth="4" strokeLinecap="round" strokeOpacity="0.82">
              <line x1="24" y1={hud.ads ? '16' : '11'} x2="24" y2={hud.ads ? '21' : '19'} />
              <line x1="24" y1={hud.ads ? '27' : '29'} x2="24" y2={hud.ads ? '32' : '37'} />
              <line x1={hud.ads ? '16' : '11'} y1="24" x2={hud.ads ? '21' : '19'} y2="24" />
              <line x1={hud.ads ? '27' : '29'} y1="24" x2={hud.ads ? '32' : '37'} y2="24" />
            </g>
            <g stroke="#F5EFE6" strokeWidth="2" strokeLinecap="round">
              <line x1="24" y1={hud.ads ? '16' : '11'} x2="24" y2={hud.ads ? '21' : '19'} />
              <line x1="24" y1={hud.ads ? '27' : '29'} x2="24" y2={hud.ads ? '32' : '37'} />
              <line x1={hud.ads ? '16' : '11'} y1="24" x2={hud.ads ? '21' : '19'} y2="24" />
              <line x1={hud.ads ? '27' : '29'} y1="24" x2={hud.ads ? '32' : '37'} y2="24" />
            </g>
            <circle cx="24" cy="24" r="2.2" fill="#0A0C10" fillOpacity="0.85" />
            <circle cx="24" cy="24" r="1.4" fill="#F4B41A" />

            {hud.hitMarker !== 'none' && (
              <g
                stroke={
                  hud.hitMarker === 'kill'
                    ? '#EF4444'
                    : hud.hitMarker === 'headshot'
                      ? '#F4B41A'
                      : '#FFFFFF'
                }
                strokeWidth="2.4"
                strokeLinecap="round"
              >
                <line x1="14" y1="14" x2="20" y2="20" />
                <line x1="34" y1="14" x2="28" y2="20" />
                <line x1="14" y1="34" x2="20" y2="28" />
                <line x1="34" y1="34" x2="28" y2="28" />
              </g>
            )}
          </svg>

          {hud.reloading && (
            <div className="mt-1 w-16 mx-auto">
              <div className="h-1 bg-black/70 overflow-hidden">
                <div
                  className="h-full bg-[#F4B41A]"
                  style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                />
              </div>
              <div className="text-[10px] font-bold text-center text-[#F4B41A] tracking-wider uppercase mt-0.5 hud-text-shadow">
                Reloading
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOP-LEFT: Tactical Kolkata Minimap + Optional FPS/Ping */}
      <div className={`fixed z-20 flex flex-col gap-1 ${touchControls ? 'top-2.5 left-2.5' : 'top-4 left-4 gap-1.5'}`}>
        <div
          className="relative bg-[#14171D]/88 border border-white/15 shadow-lg overflow-hidden"
          style={{ width: mapSize, height: mapSize }}
          aria-label="Kolkata Tactical Minimap"
        >
          <svg viewBox={`0 0 ${mapSize} ${mapSize}`} className="w-full h-full">
            <rect x={mapSize * 0.2} y={toMapY(8)} width={mapSize * 0.6} height={mapSize * 0.38} fill="#274026" />
            <rect x={mapSize * 0.12} y={toMapY(-38)} width={mapSize * 0.76} height={Math.max(4, mapSize * 0.06)} fill="#525C68" />
            <rect
              x={toMapX(TRAM_CAR.x - TRAM_CAR.length / 2)}
              y={toMapY(TRAM_CAR.z - TRAM_CAR.width / 2)}
              width={(TRAM_CAR.length / (ARENA_HALF_SIZE * 2)) * mapSize}
              height={Math.max(2.5, (TRAM_CAR.width / (ARENA_HALF_SIZE * 2)) * mapSize)}
              fill="#2B72A8"
            />
            {BUILDINGS.map((b) => (
              <rect
                key={b.id}
                x={toMapX(b.x - b.w / 2)}
                y={toMapY(b.z - b.d / 2)}
                width={(b.w / (ARENA_HALF_SIZE * 2)) * mapSize}
                height={(b.d / (ARENA_HALF_SIZE * 2)) * mapSize}
                fill="#5A534B"
                stroke="#2A2622"
                strokeWidth="0.6"
              />
            ))}
            {hud.minimapActors.map((a) => {
              if (!a.alive) return null;
              const cx = toMapX(a.x);
              const cy = toMapY(a.z);
              if (a.isFlag) {
                return (
                  <rect
                    key={a.id}
                    x={cx - 2.5}
                    y={cy - 2.5}
                    width="5"
                    height="5"
                    fill={a.team === 'saffron' ? '#FF9933' : '#22C55E'}
                    stroke="#FFFFFF"
                    strokeWidth="0.8"
                  />
                );
              }
              const isAlly = hud.mode !== 'ffa' && a.team === hud.playerTeam && hud.playerTeam !== 'none';
              return (
                <circle
                  key={a.id}
                  cx={cx}
                  cy={cy}
                  r={touchControls ? '2.1' : '2.6'}
                  fill={isAlly ? '#38BDF8' : '#EF4444'}
                />
              );
            })}
            <g
              transform={`translate(${toMapX(hud.minimapPlayer.x)}, ${toMapY(hud.minimapPlayer.z)}) rotate(${(-hud.minimapPlayer.yaw * 180) / Math.PI})`}
            >
              <polygon
                points={touchControls ? '0,-4 2.8,3 0,1.4 -2.8,3' : '0,-5 3.6,3.8 0,1.8 -3.6,3.8'}
                fill="#F4B41A"
                stroke="#111316"
                strokeWidth="0.8"
              />
            </g>
          </svg>
          <span className="absolute top-0.5 left-1 text-[8px] font-bold text-[#F5EFE6]/70 tracking-wider">N</span>
        </div>

        {showPerf && (
          <div className="px-2 py-0.5 bg-[#14171D]/85 border border-white/12 text-[10px] font-mono-num text-[#D8D0C4] flex items-center gap-1.5">
            <span>{hud.fps} FPS</span>
            {hud.isMultiplayer && hud.pingMs !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span>{hud.pingMs} ms</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* TOP-CENTER: Match Scoreboard Strip + Event Banner */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 ${
          touchControls ? 'top-2.5 max-[540px]:top-12' : 'top-4 gap-2'
        }`}
      >
        <div
          className={`flex items-center bg-[#14171D]/90 border border-white/14 shadow-lg ${
            touchControls ? 'gap-2.5 px-3 py-1' : 'gap-4 px-5 py-2'
          }`}
        >
          {hud.mode === 'ffa' ? (
            <>
              <div className="flex items-baseline gap-1">
                <span className="text-[9px] uppercase tracking-wider text-[#9E968A]">Kills</span>
                <span className={`font-display font-extrabold text-[#F4B41A] font-mono-num ${touchControls ? 'text-lg' : 'text-2xl'}`}>
                  {hud.playerKills}
                </span>
                <span className="text-[10px] text-[#888076] font-mono-num">/15</span>
              </div>
              <div className="h-4 w-px bg-white/15" />
              <div className={`font-mono-num font-bold text-[#F5EFE6] ${touchControls ? 'text-sm' : 'text-lg'}`}>
                {formatTimer(hud.matchTimeRemaining)}
              </div>
              {!touchControls && (
                <>
                  <div className="h-5 w-px bg-white/15" />
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[10px] uppercase tracking-wider text-[#9E968A]">Score</span>
                    <span className="font-mono-num text-sm font-bold text-[#F5EFE6]">{hud.playerScore}</span>
                  </div>
                </>
              )}
            </>
          ) : hud.mode === 'tutorial' ? (
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#F4B41A]">
              <span>Training</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-[#F5EFE6]">
                {hud.tutorialSteps.filter((s) => s.completed).length}/{hud.tutorialSteps.length}
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase text-[#FF9933]">SAF</span>
                <span className={`font-display font-extrabold font-mono-num text-[#F5EFE6] ${touchControls ? 'text-lg' : 'text-2xl'}`}>
                  {hud.teamScores.saffron}
                </span>
              </div>
              <div className={`px-2 py-0.5 bg-[#20242D] font-mono-num font-bold text-[#F4B41A] ${touchControls ? 'text-xs' : 'text-base'}`}>
                {formatTimer(hud.matchTimeRemaining)}
              </div>
              <div className="flex items-center gap-1.5">
                <span className={`font-display font-extrabold font-mono-num text-[#F5EFE6] ${touchControls ? 'text-lg' : 'text-2xl'}`}>
                  {hud.teamScores.emerald}
                </span>
                <span className="text-[10px] font-bold uppercase text-[#22C55E]">EME</span>
              </div>
            </>
          )}
        </div>

        {/* CTF Flag Carrier Status */}
        {hud.mode === 'ctf' && (
          <div className="flex items-center gap-3 px-3 py-0.5 bg-[#14171D]/85 border border-white/10 text-[10px]">
            <span className="text-[#FF9933] font-semibold">
              Saffron: {hud.flagStatus.saffron.atBase ? 'Safe' : hud.flagStatus.saffron.carrierName ? hud.flagStatus.saffron.carrierName : 'Dropped'}
            </span>
            <span aria-hidden="true" className="text-white/30">·</span>
            <span className="text-[#22C55E] font-semibold">
              Emerald: {hud.flagStatus.emerald.atBase ? 'Safe' : hud.flagStatus.emerald.carrierName ? hud.flagStatus.emerald.carrierName : 'Dropped'}
            </span>
          </div>
        )}

        {/* Match Announcement Banner */}
        {hud.bannerText && (
          <div
            className={`px-3.5 py-1 bg-[#14171D]/92 border border-[#F4B41A]/50 text-[#F4B41A] font-display font-bold tracking-wider uppercase shadow-lg text-center ${
              touchControls ? 'text-xs max-w-[260px]' : 'text-base'
            }`}
          >
            {hud.bannerText}
          </div>
        )}

        {/* Click-to-aim prompt when desktop pointer lock is released */}
        {!hud.pointerLocked && !touchControls && hud.alive && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRequestLock();
            }}
            className="pointer-events-auto px-3 py-1 bg-[#14171D]/85 hover:bg-[#222730] border border-white/20 text-[11px] font-semibold text-[#F5EFE6] cursor-pointer"
          >
            Click Arena to Lock Mouse Aim · Press P to Pause
          </button>
        )}
      </div>

      {/* TOP-RIGHT: Utility Buttons + Live Kill Feed */}
      <div className={`fixed z-20 flex flex-col items-end gap-1.5 ${touchControls ? 'top-2.5 right-2.5' : 'top-4 right-4 gap-2'}`}>
        <div className="flex items-center gap-1 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label={touchControls ? 'Switch to Desktop Controls' : 'Enable Mobile Touch Controls'}
            title={touchControls ? 'Mobile Controls Active' : 'Enable Mobile Touch Controls'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTouchControls();
            }}
            className={`w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center border cursor-pointer ${
              touchControls
                ? 'bg-[#F4B41A] text-[#111316] border-[#F4B41A]'
                : 'bg-[#14171D]/88 hover:bg-[#252A34] border-white/15 text-[#F5EFE6]'
            }`}
          >
            <Smartphone className="w-4 h-4" />
          </button>

          {touchControls && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Toggle Fullscreen"
              title="Fullscreen"
              onClick={(e) => {
                e.currentTarget.blur();
                handleToggleFullscreen();
              }}
              className="w-8 h-8 flex items-center justify-center bg-[#14171D]/88 hover:bg-[#252A34] border border-white/15 text-[#F5EFE6] cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            title="Mute / Unmute (M)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#14171D]/88 hover:bg-[#252A34] border border-white/15 text-[#F5EFE6] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#EF4444]" /> : <Volume2 className="w-4 h-4 text-[#F4B41A]" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Toggle Scoreboard"
            title="Scoreboard (Tab)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleScoreboard();
            }}
            className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#14171D]/88 hover:bg-[#252A34] border border-white/15 text-[#F5EFE6] cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-[#F4B41A]" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause Game"
            title="Pause (P / Esc)"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center bg-[#14171D]/88 hover:bg-[#252A34] border border-white/15 text-[#F5EFE6] cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        {/* Kill Feed (trimmed to 3 on mobile to keep aim pad uncluttered) */}
        <div className="flex flex-col items-end gap-1">
          {hud.killFeed.slice(0, touchControls ? 3 : 5).map((kf) => (
            <div
              key={kf.id}
              className="px-2 py-0.5 bg-[#14171D]/85 border border-white/10 text-[10px] flex items-center gap-1"
            >
              <span
                className={
                  kf.killerTeam === 'saffron'
                    ? 'text-[#FF9933] font-semibold'
                    : kf.killerTeam === 'emerald'
                      ? 'text-[#22C55E] font-semibold'
                      : 'text-[#F4B41A] font-semibold'
                }
              >
                {kf.killerName}
              </span>
              <span className="text-[#9E968A]">
                [{kf.weaponName.split(' ')[0]}{kf.headshot ? ' HS' : ''}]
              </span>
              <span className="text-[#E2DBD0]">{kf.victimName}</span>
            </div>
          ))}
        </div>
      </div>

      {/* TUTORIAL CHECKLIST (Only in Tutorial Mode) */}
      {hud.mode === 'tutorial' && hud.tutorialSteps.length > 0 && (
        <div
          className={`fixed left-3 z-20 bg-[#14171D]/90 border border-white/14 p-2.5 space-y-1.5 ${
            touchControls ? 'top-28 w-52' : 'top-44 left-4 w-64 p-3.5 space-y-2'
          }`}
        >
          <div className="text-[11px] font-display font-bold uppercase tracking-wider text-[#F4B41A]">
            Training Objectives
          </div>
          {hud.tutorialSteps.map((step) => (
            <div key={step.id} className="flex items-start gap-1.5 text-[11px]">
              {step.completed ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E] shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-[#888076] shrink-0 mt-0.5" />
              )}
              <div>
                <div className={step.completed ? 'line-through text-[#888076]' : 'font-semibold text-[#F5EFE6]'}>
                  {step.title}
                </div>
                {!step.completed && !touchControls && (
                  <div className="text-[10px] text-[#B8AFA2]">{step.instruction}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MOBILE BOTTOM-CENTER COMPACT VITALS + WEAPON BAR (never overlaps joystick or fire buttons!) */}
      {touchControls ? (
        <div className="fixed bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[260px] w-[42vw] max-[540px]:w-[88vw] max-[540px]:max-w-[340px] min-w-[180px]">
          {/* Compact HP / Armor + Active Ammo Strip */}
          <div className="w-full bg-[#14171D]/90 border border-white/15 px-2.5 py-1.5 shadow-lg">
            <div className="flex items-center justify-between text-[11px] font-mono-num font-bold leading-none mb-1">
              <span className={hpPct <= 30 ? 'text-[#EF4444]' : 'text-[#22C55E]'}>HP {hud.hp}</span>
              <span className="text-[#38BDF8]">AR {hud.armor}</span>
              <span className={hud.ammoInMag === 0 ? 'text-[#EF4444]' : 'text-[#F4B41A]'}>
                {hud.ammoInMag}/{hud.ammoReserve}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="h-1.5 bg-black/70 overflow-hidden">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${hpPct}%`,
                    backgroundColor: hpPct <= 30 ? '#EF4444' : hpPct <= 60 ? '#F4B41A' : '#22C55E',
                  }}
                />
              </div>
              <div className="h-1.5 bg-black/70 overflow-hidden">
                <div className="h-full bg-[#38BDF8] transition-all duration-150" style={{ width: `${armorPct}%` }} />
              </div>
            </div>
          </div>

          {/* Tap-to-Switch 1-5 Compact Arsenal Strip */}
          <div className="flex items-center justify-center gap-1 pointer-events-auto">
            {WEAPON_ORDER.map((id) => {
              const spec = WEAPONS[id];
              const active = hud.weaponId === id;
              return (
                <button
                  key={id}
                  type="button"
                  tabIndex={-1}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectWeapon(id);
                  }}
                  className={`px-2 py-1 border text-[10px] font-mono-num font-bold leading-none cursor-pointer ${
                    active
                      ? 'bg-[#F4B41A] text-[#111316] border-[#F4B41A]'
                      : 'bg-[#14171D]/88 text-[#D7CFC2] border-white/15'
                  }`}
                >
                  {spec.slot}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          {/* DESKTOP BOTTOM-LEFT: Health, Armor & Stamina */}
          <div className="fixed bottom-5 left-5 w-60 bg-[#14171D]/90 border border-white/14 p-3.5 space-y-2.5 shadow-lg">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9E968A]">Health</div>
                <div className="font-display text-3xl font-extrabold leading-none font-mono-num text-[#F5EFE6]">
                  {hud.hp}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9E968A]">Armor</div>
                <div className="font-display text-2xl font-bold leading-none font-mono-num text-[#38BDF8]">
                  {hud.armor}
                </div>
              </div>
            </div>

            <div className="h-2 bg-black/60 overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${hpPct}%`,
                  backgroundColor: hpPct <= 30 ? '#EF4444' : hpPct <= 60 ? '#F4B41A' : '#22C55E',
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="h-1.5 bg-black/60 overflow-hidden">
                <div className="h-full bg-[#38BDF8] transition-all duration-150" style={{ width: `${armorPct}%` }} />
              </div>
              <div className="h-1.5 bg-black/60 overflow-hidden">
                <div className="h-full bg-[#F4B41A] transition-all duration-100" style={{ width: `${hud.stamina}%` }} />
              </div>
            </div>
          </div>

          {/* DESKTOP BOTTOM-RIGHT: Weapon Readout & 1-5 Arsenal Quickbar */}
          <div className="fixed bottom-5 right-5 flex flex-col items-end gap-2">
            <div className="bg-[#14171D]/90 border border-white/14 px-4 py-3 min-w-[210px] shadow-lg">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <div className="font-bengali text-xs font-semibold text-[#F4B41A] leading-none">
                    {activeSpec.bengaliName}
                  </div>
                  <div className="font-display text-lg font-bold uppercase text-[#F5EFE6] leading-tight">
                    {activeSpec.name}
                  </div>
                  <div className="text-[10px] text-[#9E968A]">{activeSpec.roleClue}</div>
                </div>
                <div className="text-right font-mono-num">
                  <span className={`font-display text-4xl font-extrabold leading-none ${hud.ammoInMag === 0 ? 'text-[#EF4444]' : 'text-[#F5EFE6]'}`}>
                    {hud.ammoInMag}
                  </span>
                  <span className="text-sm text-[#9E968A] ml-1">/ {hud.ammoReserve}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 pointer-events-auto">
              {WEAPON_ORDER.map((id) => {
                const spec = WEAPONS[id];
                const active = hud.weaponId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectWeapon(id);
                    }}
                    className={`px-2.5 py-1.5 border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F4B41A] text-[#111316] border-[#F4B41A]'
                        : 'bg-[#14171D]/88 text-[#D7CFC2] border-white/12 hover:border-white/35'
                    }`}
                  >
                    <div className="text-[10px] font-mono-num font-bold leading-none">
                      {spec.slot} · {spec.name.split(' ')[0]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* RESPAWN COUNTDOWN BANNER */}
      {!hud.alive && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-20">
          <div className="px-8 py-5 bg-[#14171D]/92 border border-[#EF4444]/60 text-center shadow-2xl">
            <div className="font-display text-3xl font-extrabold uppercase text-[#EF4444]">
              Eliminated
            </div>
            <div className="mt-1 text-sm text-[#DDD5C7] font-mono-num">
              Redeploying in Kolkata in {hud.respawnTimer.toFixed(1)}s...
            </div>
          </div>
        </div>
      )}

      {/* TAB SCOREBOARD OVERLAY */}
      {showScoreboard && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/65 pointer-events-auto">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-[#16191F] border border-white/15 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl font-bold uppercase text-[#F4B41A]">
                  Live Match Scoreboard
                </h3>
                <div className="text-xs text-[#9E968A]">
                  {hud.isMultiplayer ? `Multiplayer · ${hud.roomName}` : 'Offline Bot Match'} · {hud.mode.toUpperCase()}
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleScoreboard}
                className="text-xs px-3 py-1 bg-white/10 hover:bg-white/20 text-[#F5EFE6] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="overflow-y-auto ks-scroll">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#111316] text-[#9E968A] uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Fighter</th>
                    <th className="px-3 py-2.5">Team</th>
                    <th className="px-3 py-2.5 text-right">Kills</th>
                    <th className="px-3 py-2.5 text-right">Deaths</th>
                    <th className="px-4 py-2.5 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {hud.scoreboard.map((row) => (
                    <tr key={row.id} className={!row.isBot ? 'bg-[#F4B41A]/10' : ''}>
                      <td className="px-4 py-2 font-semibold text-[#F5EFE6]">
                        {row.name}
                      </td>
                      <td className="px-3 py-2 capitalize text-[#B8AFA2]">
                        {row.team === 'none' ? 'FFA' : row.team}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num text-[#F5EFE6]">{row.kills}</td>
                      <td className="px-3 py-2 text-right font-mono-num text-[#B8AFA2]">{row.deaths}</td>
                      <td className="px-4 py-2 text-right font-mono-num font-bold text-[#F4B41A]">{row.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
