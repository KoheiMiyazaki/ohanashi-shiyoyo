import React from 'react';
import { motion } from 'motion/react';
import type { ThemeId } from '../data/conversationData';
import { THEME_VISUALS } from '../data/themeVisuals';

interface ThemeBackdropProps {
  themeId: ThemeId;
  accentColor: string;
}

const AMBIENT_SLOTS = [
  { left: '6%', top: '14%', size: 'text-2xl sm:text-3xl', dx: 18, dy: -22, duration: 7.5, delay: 0 },
  { left: '84%', top: '16%', size: 'text-2xl sm:text-3xl', dx: -16, dy: -20, duration: 8.2, delay: 0.9 },
  { left: '12%', top: '44%', size: 'text-xl sm:text-2xl', dx: 14, dy: -18, duration: 6.8, delay: 1.7 },
  { left: '88%', top: '48%', size: 'text-xl sm:text-2xl', dx: -14, dy: -24, duration: 7.9, delay: 0.4 },
  { left: '8%', top: '76%', size: 'text-2xl sm:text-3xl', dx: 16, dy: -16, duration: 8.6, delay: 1.3 },
  { left: '82%', top: '78%', size: 'text-2xl sm:text-3xl', dx: -18, dy: -20, duration: 7.2, delay: 2.1 },
];

export const ThemeBackdrop: React.FC<ThemeBackdropProps> = ({ themeId, accentColor }) => {
  const visual = THEME_VISUALS[themeId];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-all duration-700"
      style={{ background: visual.pageBgGradient }}
    >
      {/* Soft themed horizon glow */}
      <div
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[120vw] max-w-4xl h-72 rounded-full blur-3xl opacity-35 transition-colors duration-700"
        style={{ backgroundColor: accentColor }}
      />
      <div
        className="absolute -bottom-28 left-1/2 -translate-x-1/2 w-[130vw] max-w-5xl h-64 rounded-full blur-3xl opacity-25 transition-colors duration-700"
        style={{ backgroundColor: visual.groundFill }}
      />

      {/* Gentle ambient floating theme motifs */}
      {AMBIENT_SLOTS.map((slot, idx) => {
        const emoji = visual.ambientEmojis[idx % visual.ambientEmojis.length];
        return (
          <motion.span
            key={`${themeId}-${idx}`}
            className={`absolute select-none opacity-45 sm:opacity-55 ${slot.size}`}
            style={{ left: slot.left, top: slot.top }}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{
              opacity: [0.32, 0.62, 0.32],
              x: [0, slot.dx, 0],
              y: [0, slot.dy, 0],
              rotate: [-8, 8, -8],
              scale: [0.95, 1.08, 0.95],
            }}
            transition={{
              duration: slot.duration,
              repeat: Infinity,
              delay: slot.delay,
              ease: 'easeInOut',
            }}
          >
            {emoji}
          </motion.span>
        );
      })}
    </div>
  );
};
