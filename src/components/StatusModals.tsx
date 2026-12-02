import { Play, RotateCcw, Home, SlidersHorizontal } from 'lucide-react';
import type { MatchSummary } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  onResume,
  onRestart,
  onOpenSettings,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
    >
      <div className="w-full max-w-sm bg-[#16191F] border border-white/15 shadow-2xl overflow-hidden">
        <div className="h-1 w-full flex">
          <div className="flex-1 bg-[#FF9933]" />
          <div className="flex-1 bg-[#F5EFE6]" />
          <div className="flex-1 bg-[#138808]" />
        </div>
        <div className="p-6 space-y-5">
          <div>
            <div className="font-bengali text-xs font-semibold text-[#F4B41A]">কলকাতা স্ট্রাইক</div>
            <h2 className="font-display text-3xl font-extrabold uppercase text-[#F5EFE6]">
              Match Paused
            </h2>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="flex items-center justify-center gap-2 px-4 py-3 bg-[#F4B41A] hover:bg-[#FFC433] text-[#111316] font-display text-xl font-extrabold uppercase tracking-wide cursor-pointer"
            >
              <Play className="w-4 h-4" />
              Resume Match
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#222730] hover:bg-[#2C323E] text-[#F5EFE6] text-sm font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Restart Match
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#222730] hover:bg-[#2C323E] text-[#F5EFE6] text-sm font-semibold cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Settings
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#12151A] hover:bg-[#1E232B] border border-white/12 text-[#CFC7BA] text-sm font-semibold cursor-pointer"
            >
              <Home className="w-4 h-4" />
              Main Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  summary: MatchSummary;
  onPlayAgain: () => void;
  onReturnTitle: () => void;
}

export function GameOverModal({ summary, onPlayAgain, onReturnTitle }: GameOverModalProps) {
  const kd = summary.playerDeaths === 0 ? summary.playerKills.toFixed(1) : (summary.playerKills / summary.playerDeaths).toFixed(2);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-label={summary.headline}
    >
      <div className="w-full max-w-xl bg-[#16191F] border border-white/15 shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full flex">
          <div className="flex-1 bg-[#FF9933]" />
          <div className="flex-1 bg-[#F5EFE6]" />
          <div className="flex-1 bg-[#138808]" />
        </div>

        <div className="p-6 space-y-6">
          <div className="text-center space-y-1">
            <div className="font-bengali text-sm font-semibold text-[#F4B41A]">কলকাতা স্ট্রাইক</div>
            <h2
              className={`font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight ${
                summary.victory ? 'text-[#F4B41A]' : 'text-[#EF4444]'
              }`}
            >
              {summary.headline}
            </h2>
            <p className="text-sm text-[#C8C0B4]">{summary.subline}</p>
          </div>

          {/* 3 Tabular Stat Tiles */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 bg-[#111316] border border-white/10 text-center">
              <div className="text-[11px] uppercase tracking-wider text-[#9E968A]">Eliminations</div>
              <div className="font-display text-3xl font-extrabold font-mono-num text-[#F5EFE6] mt-0.5">
                {summary.playerKills}
              </div>
            </div>
            <div className="p-3.5 bg-[#111316] border border-white/10 text-center">
              <div className="text-[11px] uppercase tracking-wider text-[#9E968A]">K/D Ratio</div>
              <div className="font-display text-3xl font-extrabold font-mono-num text-[#F4B41A] mt-0.5">
                {kd}
              </div>
            </div>
            <div className="p-3.5 bg-[#111316] border border-white/10 text-center">
              <div className="text-[11px] uppercase tracking-wider text-[#9E968A]">Match Score</div>
              <div className="font-display text-3xl font-extrabold font-mono-num text-[#22C55E] mt-0.5">
                {summary.playerScore}
              </div>
            </div>
          </div>

          {/* Top 5 Final Standings */}
          <div className="border border-white/10 max-h-44 overflow-y-auto ks-scroll">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#111316] text-[#9E968A] uppercase">
                <tr>
                  <th className="px-3.5 py-2">Fighter</th>
                  <th className="px-3 py-2 text-right">K / D</th>
                  <th className="px-3.5 py-2 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {summary.scoreboard.slice(0, 6).map((row) => (
                  <tr key={row.id} className={!row.isBot ? 'bg-[#F4B41A]/10' : ''}>
                    <td className="px-3.5 py-2 font-semibold text-[#F5EFE6]">{row.name}</td>
                    <td className="px-3 py-2 text-right font-mono-num text-[#C8C0B4]">
                      {row.kills} / {row.deaths}
                    </td>
                    <td className="px-3.5 py-2 text-right font-mono-num font-bold text-[#F4B41A]">{row.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="flex items-center justify-center gap-2 px-4 py-3 bg-[#F4B41A] hover:bg-[#FFC433] text-[#111316] font-display text-xl font-extrabold uppercase tracking-wide cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="flex items-center justify-center gap-2 px-4 py-3 bg-[#222730] hover:bg-[#2C323E] text-[#F5EFE6] font-display text-xl font-bold uppercase tracking-wide cursor-pointer"
            >
              <Home className="w-4 h-4" />
              Main Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
