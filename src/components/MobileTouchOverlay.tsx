import { useRef, useState } from 'react';
import { Crosshair, RotateCw, ArrowUp, Zap, Target } from 'lucide-react';

interface MobileTouchOverlayProps {
  ads: boolean;
  reloading: boolean;
  sprinting: boolean;
  onTouchMove: (x: number, y: number, sprint: boolean) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchFire: (active: boolean) => void;
  onTouchJump: () => void;
  onTouchSlide: () => void;
  onTouchReload: () => void;
  onTouchAds: () => void;
}

const MAX_STICK_RADIUS = 46;

export function MobileTouchOverlay({
  ads,
  reloading,
  sprinting,
  onTouchMove,
  onTouchLook,
  onTouchFire,
  onTouchJump,
  onTouchSlide,
  onTouchReload,
  onTouchAds,
}: MobileTouchOverlayProps) {
  // Left Virtual Analog Stick state (multi-touch tracked by pointerId)
  const stickPointerId = useRef<number | null>(null);
  const stickOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [stickDelta, setStickDelta] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [autoSprintActive, setAutoSprintActive] = useState(false);

  // Right Aim Touchpad state (multi-touch tracked by pointerId)
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Right Fire-and-Aim Button state (allows aiming while holding Fire!)
  const firePointerId = useRef<number | null>(null);
  const fireLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [firing, setFiring] = useState(false);

  // Left-side secondary Fire button state
  const leftFirePointerId = useRef<number | null>(null);

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== null) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    stickPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    stickOrigin.current = { x: cx, y: cy };
    setStickActive(true);
    updateStick(e.clientX, e.clientY);
  };

  const updateStick = (clientX: number, clientY: number) => {
    const rawDx = clientX - stickOrigin.current.x;
    const rawDy = clientY - stickOrigin.current.y;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(dist, MAX_STICK_RADIUS);
    const angle = Math.atan2(rawDy, rawDx);
    const dx = Math.cos(angle) * clampedDist;
    const dy = Math.sin(angle) * clampedDist;

    setStickDelta({ x: dx, y: dy });

    const nx = dx / MAX_STICK_RADIUS;
    const ny = dy / MAX_STICK_RADIUS;
    // Deadzone 10% for crisp control; pushing > 78% forward auto-engages high-speed Sprint!
    const mag = Math.hypot(nx, ny);
    if (mag < 0.1) {
      setAutoSprintActive(false);
      onTouchMove(0, 0, false);
    } else {
      const sprint = ny < -0.78 && Math.abs(nx) < 0.65;
      setAutoSprintActive(sprint);
      onTouchMove(nx, ny, sprint);
    }
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerId.current) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerId.current) return;
    e.stopPropagation();
    stickPointerId.current = null;
    setStickActive(false);
    setStickDelta({ x: 0, y: 0 });
    setAutoSprintActive(false);
    onTouchMove(0, 0, false);
  };

  // Full Right-Half Drag-to-Aim surface
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    onTouchLook(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    lookPointerId.current = null;
  };

  // Primary Right-Thumb Fire + Drag-to-Aim Button
  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    firePointerId.current = e.pointerId;
    fireLast.current = { x: e.clientX, y: e.clientY };
    setFiring(true);
    onTouchFire(true);
  };

  const handleFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== firePointerId.current) return;
    e.stopPropagation();
    const dx = e.clientX - fireLast.current.x;
    const dy = e.clientY - fireLast.current.y;
    fireLast.current = { x: e.clientX, y: e.clientY };
    if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
      onTouchLook(dx, dy);
    }
  };

  const handleFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== firePointerId.current) return;
    e.stopPropagation();
    firePointerId.current = null;
    setFiring(false);
    onTouchFire(false);
  };

  // Secondary Left-Side Fire Button (for aiming with right thumb + firing with left!)
  const handleLeftFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    leftFirePointerId.current = e.pointerId;
    setFiring(true);
    onTouchFire(true);
  };

  const handleLeftFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== leftFirePointerId.current) return;
    e.stopPropagation();
    leftFirePointerId.current = null;
    if (firePointerId.current === null) {
      setFiring(false);
      onTouchFire(false);
    }
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none" style={{ touchAction: 'none' }}>
      {/* RIGHT HALF FULL-AREA TOUCH AIM PAD (behind action buttons) */}
      <div
        aria-label="Touch Drag to Aim"
        data-testid="mobile-aim-pad"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="fixed top-14 right-0 bottom-0 w-[56%] pointer-events-auto"
        style={{ touchAction: 'none' }}
      />

      {/* LEFT SIDE: Secondary Quick Fire Button (above joystick) */}
      <button
        type="button"
        aria-label="Left Fire Button"
        onPointerDown={handleLeftFireDown}
        onPointerUp={handleLeftFireUp}
        onPointerCancel={handleLeftFireUp}
        className="fixed left-5 bottom-44 max-[540px]:bottom-60 max-[540px]:left-4 w-13 h-13 rounded-full pointer-events-auto flex flex-col items-center justify-center bg-[#F4B41A]/85 active:scale-95 border-2 border-[#FFF4D2]/70 text-[#111316] shadow-lg"
        style={{ touchAction: 'none' }}
      >
        <Crosshair className="w-5 h-5 stroke-[2.5]" />
        <span className="text-[8px] font-extrabold uppercase leading-none mt-0.5">Fire</span>
      </button>

      {/* LEFT SIDE: Analog Virtual Joystick (360° Movement + Auto-Sprint Lock) */}
      <div
        aria-label="Virtual Movement Joystick"
        data-testid="mobile-joystick"
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="fixed left-5 bottom-6 max-[540px]:bottom-24 max-[540px]:left-4 w-32 h-32 max-[540px]:w-28 max-[540px]:h-28 rounded-full pointer-events-auto flex items-center justify-center bg-[#14171D]/60 border-2 border-white/25 shadow-xl"
        style={{ touchAction: 'none' }}
      >
        {/* Sprint Threshold Indicator at top of joystick ring */}
        <div
          className={`absolute -top-5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider border ${
            autoSprintActive || sprinting
              ? 'bg-[#F4B41A] text-[#111316] border-[#F4B41A]'
              : 'bg-[#14171D]/75 text-[#B8AFA2] border-white/15'
          }`}
        >
          {autoSprintActive || sprinting ? 'Sprinting' : 'Sprint ▲'}
        </div>

        {/* Directional Subtle Guide Cross */}
        <div className="w-16 h-16 rounded-full border border-white/12 pointer-events-none" />

        {/* Analog Thumb Puck */}
        <div
          className={`absolute w-12 h-12 rounded-full border-2 pointer-events-none transition-colors ${
            autoSprintActive
              ? 'bg-[#FF9933] border-[#FFF4D2]'
              : stickActive
                ? 'bg-[#F4B41A] border-white'
                : 'bg-[#F4B41A]/75 border-white/60'
          }`}
          style={{
            transform: `translate(${stickDelta.x}px, ${stickDelta.y}px)`,
          }}
        />
      </div>

      {/* RIGHT SIDE: Ergonomic Mobile FPS Action Arc */}
      <div className="fixed right-4 bottom-5 max-[540px]:bottom-24 max-[540px]:right-3 w-52 h-52 max-[540px]:w-48 max-[540px]:h-48 pointer-events-none">
        {/* Primary Big FIRE + Drag-to-Aim Trigger */}
        <button
          type="button"
          aria-label="Fire and Aim"
          data-testid="mobile-fire-btn"
          onPointerDown={handleFireDown}
          onPointerMove={handleFireMove}
          onPointerUp={handleFireUp}
          onPointerCancel={handleFireUp}
          className={`absolute right-2 bottom-10 w-20 h-20 rounded-full pointer-events-auto flex flex-col items-center justify-center border-2 shadow-xl transition-transform ${
            firing
              ? 'bg-[#FF6B1A] border-white scale-95 text-white'
              : 'bg-[#F4B41A]/92 border-[#FFF3C4] text-[#111316]'
          }`}
          style={{ touchAction: 'none' }}
        >
          <Crosshair className="w-7 h-7 stroke-[2.6]" />
          <span className="text-[10px] font-extrabold uppercase tracking-wider leading-none mt-1">
            Fire
          </span>
        </button>

        {/* JUMP / DOUBLE-JUMP Button (top-right of arc) */}
        <button
          type="button"
          aria-label="Jump or Double-Jump"
          data-testid="mobile-jump-btn"
          onPointerDown={(e) => {
            e.stopPropagation();
            onTouchJump();
          }}
          className="absolute right-2 top-1 w-14 h-14 rounded-full pointer-events-auto flex flex-col items-center justify-center bg-[#14171D]/85 active:bg-[#22C55E] active:text-[#111316] border border-white/30 text-[#F5EFE6] shadow-lg"
          style={{ touchAction: 'none' }}
        >
          <ArrowUp className="w-5 h-5 stroke-[2.5]" />
          <span className="text-[8px] font-bold uppercase leading-none mt-0.5">Jump</span>
        </button>

        {/* SLIDE-BOOST Button (bottom-left of Fire) */}
        <button
          type="button"
          aria-label="Kinetic Slide Boost"
          data-testid="mobile-slide-btn"
          onPointerDown={(e) => {
            e.stopPropagation();
            onTouchSlide();
          }}
          className="absolute right-24 bottom-2 w-14 h-14 rounded-full pointer-events-auto flex flex-col items-center justify-center bg-[#14171D]/85 active:bg-[#FF9933] active:text-[#111316] border border-[#FF9933]/55 text-[#FF9933] shadow-lg"
          style={{ touchAction: 'none' }}
        >
          <Zap className="w-4 h-4 stroke-[2.5]" />
          <span className="text-[8px] font-bold uppercase leading-none mt-0.5">Slide</span>
        </button>

        {/* ADS / SCOPE Toggle (left of Jump) */}
        <button
          type="button"
          aria-label="Toggle Aim Down Sights"
          data-testid="mobile-ads-btn"
          onPointerDown={(e) => {
            e.stopPropagation();
            onTouchAds();
          }}
          className={`absolute right-22 top-5 w-13 h-13 rounded-full pointer-events-auto flex flex-col items-center justify-center border shadow-lg ${
            ads
              ? 'bg-[#1E6F5C] border-[#4BFFA5] text-white'
              : 'bg-[#14171D]/85 border-white/25 text-[#F5EFE6]'
          }`}
          style={{ touchAction: 'none' }}
        >
          <Target className="w-4 h-4" />
          <span className="text-[8px] font-bold uppercase leading-none mt-0.5">Scope</span>
        </button>

        {/* RELOAD Button (far left of arc) */}
        <button
          type="button"
          aria-label="Reload Weapon"
          data-testid="mobile-reload-btn"
          onPointerDown={(e) => {
            e.stopPropagation();
            onTouchReload();
          }}
          className={`absolute right-36 bottom-16 w-12 h-12 rounded-full pointer-events-auto flex flex-col items-center justify-center border shadow-lg ${
            reloading
              ? 'bg-[#F4B41A] border-white text-[#111316]'
              : 'bg-[#14171D]/85 border-white/25 text-[#F5EFE6]'
          }`}
          style={{ touchAction: 'none' }}
        >
          <RotateCw className={`w-4 h-4 ${reloading ? 'animate-spin' : ''}`} />
          <span className="text-[8px] font-bold uppercase leading-none mt-0.5">Reload</span>
        </button>
      </div>
    </div>
  );
}
