import React, { useId } from 'react';

interface TeacherCharacterProps {
  mood: 'idle' | 'asking' | 'celebrating' | 'bridging';
  volumeLevel: number; // 0..1 from Web Audio AnalyserNode
  accentColor?: string;
}

const SPRITE_SHEET_SRC = './assets/aistudio/shared_image_d234d0bc.jpg';
const SHEET_WIDTH = 1344;
const SHEET_HEIGHT = 756;
const VIEW_WIDTH = 272;
const VIEW_HEIGHT = 364;
const VIEW_CENTER_X = VIEW_WIDTH / 2;

interface PoseConfig {
  faceCX: number;
  bottomY: number;
  mouthCX: number;
  mouthCY: number;
  skinHex: string;
}

const POSES = {
  idle: {
    // Row 0, Col 0: gentle calm smile
    faceCX: 135,
    bottomY: 383,
    mouthCX: 134.5,
    mouthCY: 179.0,
    skinHex: '#FEE2CF',
  },
  asking: {
    // Row 1, Col 3: friendly pointing / asking pose
    faceCX: 943,
    bottomY: 755,
    mouthCX: 942.0,
    mouthCY: 557.0,
    skinHex: '#FFE0D1',
  },
  celebrating: {
    // Row 0, Col 1: joyful closed-eye clapping pose
    faceCX: 405,
    bottomY: 383,
    mouthCX: 403.0,
    mouthCY: 178.5,
    skinHex: '#FFE3D1',
  },
  bridging: {
    // Row 0, Col 4: waving hand transition pose
    faceCX: 1213,
    bottomY: 383,
    mouthCX: 1211.5,
    mouthCY: 179.5,
    skinHex: '#FFE1CE',
  },
} satisfies Record<TeacherCharacterProps['mood'], PoseConfig>;

type MouthFrameKey = 'closed' | 'small' | 'medium' | 'wide';

interface MouthSpriteSource {
  mouthCX: number;
  mouthCY: number;
  scaleX: number;
  scaleY: number;
}

// Mouth sprite frames sampled directly from the sprite sheet for seamless style & lip-sync matching
const MOUTH_SPRITES: Record<MouthFrameKey, MouthSpriteSource> = {
  closed: {
    // Row 0, Col 0 closed smile
    mouthCX: 134.5,
    mouthCY: 179.0,
    scaleX: 1,
    scaleY: 1,
  },
  small: {
    // Row 1, Col 2 rounded vowel open mouth scaled softly for subtle syllables
    mouthCX: 671.5,
    mouthCY: 558.0,
    scaleX: 0.9,
    scaleY: 0.72,
  },
  medium: {
    // Row 0, Col 2 warm open smiling mouth
    mouthCX: 671.5,
    mouthCY: 179.0,
    scaleX: 0.98,
    scaleY: 0.92,
  },
  wide: {
    // Row 0, Col 1 bright wide open laughing mouth
    mouthCX: 403.0,
    mouthCY: 178.5,
    scaleX: 1.02,
    scaleY: 1.04,
  },
};

export const TeacherCharacter: React.FC<TeacherCharacterProps> = ({
  mood,
  volumeLevel,
  accentColor = '#10B981',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bodyClipId = `hinata-body-clip-${uid}`;
  const skinPatchGradId = `hinata-skin-patch-${uid}`;
  const mouthMaskGradId = `hinata-mouth-mask-grad-${uid}`;
  const mouthMaskId = `hinata-mouth-mask-${uid}`;

  const pose = POSES[mood];
  const baseOffsetX = VIEW_CENTER_X - pose.faceCX;
  const baseOffsetY = VIEW_HEIGHT - pose.bottomY;

  // Target mouth center in local 272x364 coordinates
  const targetMouthX = pose.mouthCX + baseOffsetX;
  const targetMouthY = pose.mouthCY + baseOffsetY;

  // Quantize Web Audio RMS amplitude into 4 crisp mouth sprite states
  const mouthFrame: MouthFrameKey =
    volumeLevel > 0.32
      ? 'wide'
      : volumeLevel > 0.14
      ? 'medium'
      : volumeLevel > 0.04
      ? 'small'
      : 'closed';

  const activeMouth = MOUTH_SPRITES[mouthFrame];
  const isSpeaking = volumeLevel > 0.04;

  // Check if current mouth frame natively matches the active base pose (avoid unnecessary patch when resting)
  const isNativeClosedPose = mood === 'idle' || mood === 'asking' || mood === 'bridging';
  const useNativeMouth = mouthFrame === 'closed' && isNativeClosedPose;

  return (
    <div className="relative flex items-center justify-center select-none">
      {/* Soft warm halo behind character portrait */}
      <div
        className="absolute w-44 h-44 sm:w-52 sm:h-52 rounded-full transition-transform duration-300"
        style={{
          background: `radial-gradient(circle, ${accentColor}26 0%, ${accentColor}08 68%, transparent 100%)`,
          transform: mood === 'celebrating' ? 'scale(1.08)' : 'scale(1)',
        }}
        aria-hidden="true"
      />

      {/* Framed nursery teacher portrait with mouth-only sprite lip-sync */}
      <div
        className={`relative w-40 h-48 sm:w-48 sm:h-56 rounded-3xl bg-white border border-slate-200/80 shadow-xs overflow-hidden transition-transform duration-300 ${
          mood === 'celebrating' ? '-translate-y-1 scale-[1.03]' : ''
        }`}
        style={{
          boxShadow: `0 6px 20px -6px ${accentColor}30`,
        }}
      >
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          className="w-full h-full block"
          role="img"
          aria-label="ひなた先生"
        >
          <defs>
            <clipPath id={bodyClipId}>
              <rect x="0" y="0" width={VIEW_WIDTH} height={VIEW_HEIGHT} />
            </clipPath>

            <radialGradient id={skinPatchGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={pose.skinHex} stopOpacity="1" />
              <stop offset="78%" stopColor={pose.skinHex} stopOpacity="1" />
              <stop offset="100%" stopColor={pose.skinHex} stopOpacity="0" />
            </radialGradient>

            <radialGradient id={mouthMaskGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="72%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>

            <mask id={mouthMaskId}>
              <ellipse cx={targetMouthX} cy={targetMouthY} rx="22" ry="14" fill={`url(#${mouthMaskGradId})`} />
            </mask>
          </defs>

          {/* Base teacher pose from sprite sheet */}
          <g clipPath={`url(#${bodyClipId})`}>
            <image
              href={SPRITE_SHEET_SRC}
              x={baseOffsetX}
              y={baseOffsetY}
              width={SHEET_WIDTH}
              height={SHEET_HEIGHT}
            />
          </g>

          {/* Mouth-only animated sprite replacement */}
          {!useNativeMouth && (
            <g>
              {/* Soft feathered skin base covering the static base mouth */}
              <ellipse
                cx={targetMouthX}
                cy={targetMouthY}
                rx="22"
                ry="14"
                fill={`url(#${skinPatchGradId})`}
              />

              {/* Masked mouth sprite aligned to exact mouth center */}
              <g mask={`url(#${mouthMaskId})`}>
                <g
                  transform={`translate(${targetMouthX}, ${targetMouthY}) scale(${activeMouth.scaleX}, ${activeMouth.scaleY}) translate(${-targetMouthX}, ${-targetMouthY})`}
                >
                  <image
                    href={SPRITE_SHEET_SRC}
                    x={targetMouthX - activeMouth.mouthCX}
                    y={targetMouthY - activeMouth.mouthCY}
                    width={SHEET_WIDTH}
                    height={SHEET_HEIGHT}
                  />
                </g>
              </g>
            </g>
          )}
        </svg>

        {/* Subtle musical cue while Hinata-sensei is speaking */}
        {isSpeaking && (
          <span
            aria-hidden="true"
            className="absolute top-2.5 right-3 text-lg sm:text-xl font-black animate-bounce pointer-events-none"
            style={{ color: accentColor }}
          >
            ♪
          </span>
        )}
      </div>
    </div>
  );
};
