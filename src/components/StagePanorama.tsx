import React from 'react';
import { motion } from 'motion/react';
import type { ChoiceOption, ThemeId } from '../data/conversationData';
import { THEME_VISUALS } from '../data/themeVisuals';

interface StagePanoramaProps {
  themeId: ThemeId;
  accentColor: string;
  mood: 'idle' | 'asking' | 'celebrating' | 'bridging';
  rallyChoices?: readonly ChoiceOption[];
  selectedChoice?: ChoiceOption | null;
  volumeLevel?: number;
  rallyKey?: string;
}

export const StagePanorama: React.FC<StagePanoramaProps> = ({
  themeId,
  accentColor,
  mood,
  rallyChoices = [],
  selectedChoice = null,
  volumeLevel = 0,
  rallyKey = '',
}) => {
  const visual = THEME_VISUALS[themeId];
  const isCelebrating = mood === 'celebrating';
  const isBridging = mood === 'bridging';
  const voicePulse = 1 + Math.min(0.12, volumeLevel * 0.16);

  const leftProp = isCelebrating && selectedChoice
    ? selectedChoice.emoji
    : rallyChoices[0]?.emoji ?? visual.ambientEmojis[0];
  const rightProp = isCelebrating && selectedChoice
    ? selectedChoice.emoji
    : rallyChoices[1]?.emoji ?? visual.ambientEmojis[1];
  const upperProp = isCelebrating && selectedChoice
    ? '🎉'
    : rallyChoices[2]?.emoji ?? visual.ambientEmojis[2];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden transition-all duration-700"
      style={{ background: visual.stageSkyGradient }}
    >
      {/* Celebratory rotating sunburst beams */}
      <motion.div
        className="absolute -inset-24 transition-opacity duration-300"
        style={{
          opacity: isCelebrating ? 0.55 : isBridging ? 0.28 : 0,
          background:
            'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.6) 0deg 12deg, transparent 12deg 28deg)',
        }}
        animate={{ rotate: [0, 360] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
      />

      {/* Wide Landscape SVG Layer spanning the entire stage width */}
      <svg
        viewBox="0 0 600 320"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full"
      >
        {/* Warm sun */}
        {(visual.motif === 'meadow' ||
          visual.motif === 'sky' ||
          visual.motif === 'park' ||
          visual.motif === 'sunrise' ||
          visual.motif === 'stadium' ||
          visual.motif === 'garden' ||
          visual.motif === 'road') && (
          <g>
            <circle cx="515" cy="54" r="38" fill="#FDE047" opacity="0.32" />
            <circle cx="515" cy="54" r="24" fill="#FDE047" opacity="0.82" />
          </g>
        )}

        {/* Wide sweeping rainbow arc across sky */}
        {(visual.motif === 'rainbow' || visual.motif === 'sky') && (
          <g opacity="0.52" fill="none" strokeWidth="9">
            <path d="M 30 220 A 270 210 0 0 1 570 220" stroke="#FCA5A5" />
            <path d="M 40 220 A 260 200 0 0 1 560 220" stroke="#FCD34D" />
            <path d="M 50 220 A 250 190 0 0 1 550 220" stroke="#86EFAC" />
            <path d="M 60 220 A 240 180 0 0 1 540 220" stroke="#93C5FD" />
          </g>
        )}

        {/* Stage spotlights for instruments & closet */}
        {(visual.motif === 'stage' || visual.motif === 'closet') && (
          <g opacity="0.34" fill="#FFFFFF">
            <polygon points="75,0 185,260 15,260" />
            <polygon points="525,0 585,260 415,260" />
          </g>
        )}

        {/* Underwater light rays */}
        {visual.motif === 'ocean' && (
          <g opacity="0.28" fill="#FFFFFF">
            <polygon points="45,0 120,0 195,320 70,320" />
            <polygon points="450,0 520,0 570,320 465,320" />
          </g>
        )}

        {/* Festive bunting flags in upper corners for home/closet/picnic/orchard */}
        {(visual.motif === 'closet' ||
          visual.motif === 'home' ||
          visual.motif === 'picnic' ||
          visual.motif === 'orchard') && (
          <g opacity="0.82">
            <path d="M 0 12 Q 95 44 190 14" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <polygon points="22,19 42,24 29,44" fill="#FB7185" />
            <polygon points="62,27 82,30 70,50" fill="#FBBF24" />
            <polygon points="104,31 124,31 114,51" fill="#34D399" />
            <polygon points="145,27 165,24 157,44" fill="#60A5FA" />

            <path d="M 410 14 Q 505 44 600 12" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <polygon points="435,24 455,27 443,45" fill="#A78BFA" />
            <polygon points="476,30 496,31 486,51" fill="#FBBF24" />
            <polygon points="518,30 538,27 530,48" fill="#FB7185" />
            <polygon points="558,24 578,19 571,44" fill="#34D399" />
          </g>
        )}

        {/* Soft white clouds in upper left & right sky */}
        {visual.motif !== 'ocean' && visual.motif !== 'stage' && (
          <g fill="#FFFFFF" opacity="0.82">
            <ellipse cx="86" cy="54" rx="34" ry="15" />
            <ellipse cx="110" cy="48" rx="22" ry="14" />
            <ellipse cx="478" cy="76" rx="28" ry="13" />
            <ellipse cx="498" cy="71" rx="18" ry="11" />
          </g>
        )}

        {/* Panorama Horizon / Ground Layers */}
        {visual.motif === 'ocean' ? (
          <>
            <path
              d="M0 192 Q 75 174 150 192 T 300 192 T 450 192 T 600 192 L 600 320 L 0 320 Z"
              fill={visual.groundFill}
              opacity="0.65"
            />
            <path
              d="M0 218 Q 75 202 150 218 T 300 218 T 450 218 T 600 218 L 600 320 L 0 320 Z"
              fill={visual.groundSecondary}
              opacity="0.72"
            />
          </>
        ) : visual.motif === 'road' ? (
          <>
            <path d="M0 190 Q 300 166 600 190 L 600 320 L 0 320 Z" fill="#86EFAC" />
            <rect x="0" y="212" width="600" height="108" fill={visual.groundFill} />
            <line
              x1="12"
              y1="242"
              x2="588"
              y2="242"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeDasharray="22 16"
            />
          </>
        ) : (
          <>
            <path
              d="M0 196 Q 150 162 300 190 T 600 184 L 600 320 L 0 320 Z"
              fill={visual.groundFill}
              opacity="0.86"
            />
            <path
              d="M0 220 Q 175 198 340 220 T 600 212 L 600 320 L 0 320 Z"
              fill={visual.groundSecondary}
              opacity="0.52"
            />
          </>
        )}
      </svg>

      {/* Subtle voice-reactive radial glow behind Hinata-sensei's center position */}
      <div
        className="absolute left-1/2 top-[34%] -translate-x-1/2 -translate-y-1/2 w-56 h-56 sm:w-64 sm:h-64 rounded-full transition-transform duration-150"
        style={{
          background: `radial-gradient(circle, rgba(255,255,255,0.85) 0%, ${accentColor}1E 55%, transparent 78%)`,
          transform: `scale(${voicePulse})`,
        }}
      />

      {/* LEFT WING: Topic & current-question linked animated character/prop */}
      <motion.div
        key={`left-${themeId}-${rallyKey}-${leftProp}`}
        className="absolute left-[4%] sm:left-[8%] top-[24%] sm:top-[22%] flex flex-col items-center gap-1"
        initial={{ opacity: 0, scale: 0.7 }}
        animate={
          visual.motif === 'ocean'
            ? { opacity: 0.95, x: [0, 16, 0, -8, 0], y: [0, -10, 4, -6, 0], scale: voicePulse }
            : visual.motif === 'road'
            ? { opacity: 0.95, x: [-10, 18, -10], y: [0, -4, 0], scale: voicePulse }
            : visual.motif === 'stadium' || visual.motif === 'park'
            ? { opacity: 0.95, y: [0, -18, 0, -9, 0], rotate: [-8, 8, -8], scale: voicePulse }
            : { opacity: 0.95, y: [0, -11, 0], rotate: [-6, 6, -6], scale: voicePulse }
        }
        transition={{
          duration: visual.motif === 'stadium' || visual.motif === 'park' ? 2.1 : 3.4,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        <span className="text-4xl sm:text-5xl drop-shadow-sm select-none">{leftProp}</span>
      </motion.div>

      {/* LOWER-LEFT ACCENT */}
      <motion.span
        key={`laccent-${themeId}`}
        className="absolute left-[9%] sm:left-[15%] top-[50%] sm:top-[48%] text-xl sm:text-2xl opacity-80 select-none"
        animate={{ y: [0, -8, 0], rotate: [0, 12, 0] }}
        transition={{ duration: 2.9, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }}
      >
        {visual.ambientEmojis[2]}
      </motion.span>

      {/* RIGHT WING: Topic & current-question linked animated character/prop */}
      <motion.div
        key={`right-${themeId}-${rallyKey}-${rightProp}`}
        className="absolute right-[4%] sm:right-[8%] top-[28%] sm:top-[26%] flex flex-col items-center gap-1"
        initial={{ opacity: 0, scale: 0.7 }}
        animate={
          visual.motif === 'ocean'
            ? { opacity: 0.95, x: [0, -16, 0, 8, 0], y: [0, -12, 3, -7, 0], scale: voicePulse }
            : visual.motif === 'road'
            ? { opacity: 0.95, x: [12, -16, 12], y: [0, -6, 0], scale: voicePulse }
            : visual.motif === 'stadium' || visual.motif === 'park'
            ? { opacity: 0.95, y: [0, -20, 0, -10, 0], rotate: [8, -8, 8], scale: voicePulse }
            : { opacity: 0.95, y: [0, -12, 0], rotate: [6, -6, 6], scale: voicePulse }
        }
        transition={{
          duration: visual.motif === 'stadium' || visual.motif === 'park' ? 2.3 : 3.7,
          repeat: Infinity,
          ease: 'easeInOut',
          delay: 0.45,
        }}
      >
        <span className="text-4xl sm:text-5xl drop-shadow-sm select-none">{rightProp}</span>
      </motion.div>

      {/* UPPER-RIGHT SKY / CELEBRATION PROP */}
      <motion.span
        key={`upper-${themeId}-${rallyKey}-${upperProp}`}
        className="absolute right-[10%] sm:right-[16%] top-[10%] text-2xl sm:text-3xl opacity-85 select-none"
        animate={{ y: [0, -10, 0], x: [0, -6, 0], rotate: [-10, 10, -10], scale: [0.95, 1.08, 0.95] }}
        transition={{ duration: 4.1, repeat: Infinity, ease: 'easeInOut', delay: 0.25 }}
      >
        {upperProp}
      </motion.span>

      {/* UPPER-LEFT SKY MOTIF */}
      <motion.span
        key={`uleft-${themeId}`}
        className="absolute left-[11%] sm:left-[16%] top-[9%] text-xl sm:text-2xl opacity-80 select-none"
        animate={{ y: [0, -8, 0], x: [0, 6, 0], scale: [0.95, 1.08, 0.95] }}
        transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
      >
        {visual.ambientEmojis[0]}
      </motion.span>
    </div>
  );
};
