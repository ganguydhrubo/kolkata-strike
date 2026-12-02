import { Crosshair, Globe, Bot, Layers, Compass, SlidersHorizontal, Keyboard, Award, Smartphone } from 'lucide-react';
import { TitleEmblem } from './TitleEmblem';
import type { GameMode } from '../game/types';

export type MenuModalType = null | 'multiplayer' | 'practice' | 'modes' | 'settings' | 'controls' | 'credits';

interface MainMenuProps {
  selectedMode: Exclude<GameMode, 'tutorial'>;
  touchControls: boolean;
  onToggleTouchControls: () => void;
  onPlayNow: () => void;
  onStartTutorial: () => void;
  onOpenModal: (modal: MenuModalType) => void;
}

const MODE_LABELS: Record<Exclude<GameMode, 'tutorial'>, string> = {
  ffa: 'Free-for-All Deathmatch',
  tdm: 'Team Deathmatch',
  ctf: 'Capture the Flag',
};

export function MainMenu({
  selectedMode,
  touchControls,
  onToggleTouchControls,
  onPlayNow,
  onStartTutorial,
  onOpenModal,
}: MainMenuProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between overflow-y-auto ks-scroll">
      {/* Left-side warm dark contrast scrim leaving right 60% clear for the 3D Kolkata skyline flyover */}
      <div
        className="fixed inset-y-0 left-0 w-full sm:w-[540px] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(14,16,20,0.94) 0%, rgba(14,16,20,0.82) 66%, rgba(14,16,20,0) 100%)',
        }}
      />

      {/* Main Content Stage */}
      <div className="relative z-10 flex flex-col justify-center flex-1 px-5 sm:px-12 py-4 sm:py-8 [@media(max-height:500px)]:py-2.5 max-w-lg pointer-events-auto">
        <TitleEmblem />

        {/* Primary Action Stack */}
        <nav aria-label="Main Menu" className="mt-4 sm:mt-8 [@media(max-height:500px)]:mt-3 flex flex-col gap-2 sm:gap-2.5 [@media(max-height:500px)]:gap-1.5 w-full max-w-sm">
          <button
            type="button"
            data-start="true"
            onClick={onPlayNow}
            className="group flex items-center justify-between px-5 py-3 sm:py-3.5 [@media(max-height:500px)]:py-2 bg-[#F4B41A] hover:bg-[#FFC433] active:scale-[0.99] text-[#111316] font-display text-xl sm:text-2xl font-extrabold tracking-wide uppercase transition-all cursor-pointer shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B41A]"
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <Crosshair className="w-5 h-5" />
              Play Now
            </span>
            <span className="font-sans text-xs font-bold tracking-normal normal-case opacity-85 whitespace-nowrap">
              {MODE_LABELS[selectedMode]}
            </span>
          </button>

          <div className="grid grid-cols-1 [@media(max-height:500px)]:grid-cols-2 gap-2 [@media(max-height:500px)]:gap-1.5">
            <button
              type="button"
              onClick={() => onOpenModal('multiplayer')}
              className="flex items-center justify-between px-3.5 py-2.5 sm:py-3 [@media(max-height:500px)]:py-2 bg-[#1A1E24]/92 hover:bg-[#252A33] text-[#F5EFE6] border border-white/12 hover:border-[#F4B41A]/50 font-semibold text-sm [@media(max-height:500px)]:text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-[#F4B41A]" />
                Multiplayer
              </span>
              <span className="text-xs text-[#9E968A] [@media(max-height:500px)]:hidden">Live Rooms</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenModal('practice')}
              className="flex items-center justify-between px-3.5 py-2.5 sm:py-3 [@media(max-height:500px)]:py-2 bg-[#1A1E24]/92 hover:bg-[#252A33] text-[#F5EFE6] border border-white/12 hover:border-[#F4B41A]/50 font-semibold text-sm [@media(max-height:500px)]:text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5">
                <Bot className="w-4 h-4 text-[#FF9933]" />
                Practice Bots
              </span>
              <span className="text-xs text-[#9E968A] [@media(max-height:500px)]:hidden">Offline Match</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:gap-2.5 [@media(max-height:500px)]:gap-1.5">
            <button
              type="button"
              onClick={() => onOpenModal('modes')}
              className="flex items-center gap-2 px-3.5 py-2.5 [@media(max-height:500px)]:py-2 bg-[#1A1E24]/92 hover:bg-[#252A33] text-[#F5EFE6] border border-white/12 hover:border-[#F4B41A]/50 font-semibold text-sm [@media(max-height:500px)]:text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-4 h-4 text-[#22C55E]" />
              Game Modes
            </button>

            <button
              type="button"
              onClick={onStartTutorial}
              className="flex items-center gap-2 px-3.5 py-2.5 [@media(max-height:500px)]:py-2 bg-[#1A1E24]/92 hover:bg-[#252A33] text-[#F5EFE6] border border-white/12 hover:border-[#F4B41A]/50 font-semibold text-sm [@media(max-height:500px)]:text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-[#F4B41A]" />
              Tutorial
            </button>
          </div>

          <div className="mt-1 pt-2 border-t border-white/10 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#C8C0B4]">
            <button
              type="button"
              onClick={onToggleTouchControls}
              className={`flex items-center gap-1.5 transition-colors cursor-pointer py-0.5 whitespace-nowrap ${
                touchControls ? 'text-[#F4B41A]' : 'hover:text-[#F4B41A]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Touch: {touchControls ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onOpenModal('settings')}
              className="flex items-center gap-1.5 hover:text-[#F4B41A] transition-colors cursor-pointer py-0.5 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Settings
            </button>
            <button
              type="button"
              onClick={() => onOpenModal('controls')}
              className="flex items-center gap-1.5 hover:text-[#F4B41A] transition-colors cursor-pointer py-0.5 whitespace-nowrap"
            >
              <Keyboard className="w-3.5 h-3.5" />
              Controls
            </button>
            <button
              type="button"
              onClick={() => onOpenModal('credits')}
              className="flex items-center gap-1.5 hover:text-[#F4B41A] transition-colors cursor-pointer py-0.5 whitespace-nowrap"
            >
              <Award className="w-3.5 h-3.5" />
              Credits
            </button>
          </div>
        </nav>
      </div>

      {/* Flat, borderless bottom control hint line */}
      <div className="relative z-10 px-5 sm:px-12 pb-3 sm:pb-5 [@media(max-height:500px)]:pb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-[#CFC7BA] hud-text-shadow">
        <span>
          {touchControls
            ? 'Left Stick Move/Auto-Sprint · Drag Right to Aim · Drag Fire to Aim & Shoot · Tap Slide / Double-Jump'
            : 'WASD Move · Shift Sprint · C Slide-Boost · Double-Space Jump · Mouse Aim & Shoot · 1–5 Weapons'}
        </span>
        {!touchControls && <span className="font-semibold text-[#F4B41A]">Enter / Space to Deploy</span>}
      </div>
    </div>
  );
}
