import React, { useCallback, useEffect, useRef, useState } from 'react';

interface HoldToActivateButtonProps {
  holdDurationMs?: number;
  onActivate: () => void;
  onShortTap?: () => void;
  ariaLabel?: string;
  className?: string;
  progressColorClass?: string;
  children: React.ReactNode;
}

export const HoldToActivateButton: React.FC<HoldToActivateButtonProps> = ({
  holdDurationMs = 1500,
  onActivate,
  onShortTap,
  ariaLabel,
  className = '',
  progressColorClass = 'bg-emerald-500/25',
  children,
}) => {
  const [progress, setProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const activePointerIdRef = useRef<number | null>(null);
  const keyboardHoldingRef = useRef<boolean>(false);
  const activatedThisHoldRef = useRef<boolean>(false);

  const stopHold = useCallback((notifyShortTap: boolean) => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const wasHolding = activePointerIdRef.current !== null || keyboardHoldingRef.current;
    const wasActivated = activatedThisHoldRef.current;

    activePointerIdRef.current = null;
    keyboardHoldingRef.current = false;
    activatedThisHoldRef.current = false;
    setIsHolding(false);
    setProgress(0);

    if (notifyShortTap && wasHolding && !wasActivated) {
      onShortTap?.();
    }
  }, [onShortTap]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const beginHold = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    activatedThisHoldRef.current = false;
    startTimeRef.current = performance.now();
    setIsHolding(true);
    setProgress(0.02);

    const tick = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const ratio = Math.min(1, elapsed / holdDurationMs);
      setProgress(ratio);

      if (ratio >= 1) {
        activatedThisHoldRef.current = true;
        activePointerIdRef.current = null;
        keyboardHoldingRef.current = false;
        rafRef.current = null;
        setIsHolding(false);
        setProgress(0);
        onActivate();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [holdDurationMs, onActivate]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    beginHold();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const margin = 18;
    const outside =
      e.clientX < rect.left - margin ||
      e.clientX > rect.right + margin ||
      e.clientY < rect.top - margin ||
      e.clientY > rect.bottom + margin;
    if (outside) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
      stopHold(false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    stopHold(true);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    stopHold(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (e.repeat || keyboardHoldingRef.current) return;
    keyboardHoldingRef.current = true;
    beginHold();
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (keyboardHoldingRef.current) {
      stopHold(true);
    }
  };

  return (
    <button
      ref={btnRef}
      type="button"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onClick={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative overflow-hidden select-none touch-none transition-transform ${
        isHolding ? 'scale-[0.97]' : ''
      } ${className}`}
    >
      {/* Smooth 1.5s hold fill background */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 origin-left transition-opacity duration-100 ${progressColorClass} ${
          isHolding ? 'opacity-100' : 'opacity-0'
        }`}
        style={{ transform: `scaleX(${progress})` }}
      />

      {/* Crisp bottom progress bar */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 right-0 h-[3px] origin-left bg-emerald-600 transition-opacity duration-100 ${
          isHolding ? 'opacity-100' : 'opacity-0'
        }`}
        style={{ transform: `scaleX(${progress})` }}
      />

      <span className="relative z-10 inline-flex items-center justify-center gap-1 sm:gap-1.5 min-w-0 w-full">
        {children}
      </span>
    </button>
  );
};
