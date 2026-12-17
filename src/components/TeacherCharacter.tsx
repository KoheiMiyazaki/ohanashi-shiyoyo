import React, { useEffect, useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ThemeId } from '../data/conversationData';
import { THEME_VISUALS } from '../data/themeVisuals';

interface TeacherCharacterProps {
  mood: 'idle' | 'asking' | 'celebrating' | 'bridging';
  volumeLevel: number; // 0..1 from Web Audio AnalyserNode
  isSpeaking?: boolean;
  accentColor?: string;
  themeId?: ThemeId;
  onTeacherTap?: () => void;
}

const SPRITE_SHEET_SRC = './assets/aistudio/shared_image_d234d0bc.jpg';
const SHEET_WIDTH = 1344;
const SHEET_HEIGHT = 756;
const VIEW_WIDTH = 272;
const VIEW_HEIGHT = 364;
const VIEW_CENTER_X = VIEW_WIDTH / 2;

let cachedCutoutUrl: string | null = null;
let cutoutPromise: Promise<string> | null = null;

/**
 * Removes only the exterior studio white background from each pose cell via perimeter flood-fill,
 * preserving Hinata-sensei's cream sleeves, skin tones, flower badge, and eye sclera intact.
 */
function loadCutoutSpriteSheet(): Promise<string> {
  if (cachedCutoutUrl) return Promise.resolve(cachedCutoutUrl);
  if (cutoutPromise) return cutoutPromise;

  cutoutPromise = new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(SPRITE_SHEET_SRC);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || SHEET_WIDTH;
        const h = img.naturalHeight || SHEET_HEIGHT;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(SPRITE_SHEET_SRC);
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        const isOuterWhite = (idx: number): boolean => {
          const p = idx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
          const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
          return r >= 238 && g >= 238 && b >= 238 && max - min <= 14;
        };

        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);

        const cols = 5;
        const rows = 2;
        for (let row = 0; row < rows; row++) {
          const y0 = Math.floor((row * h) / rows);
          const y1 = Math.floor(((row + 1) * h) / rows) - 1;
          for (let col = 0; col < cols; col++) {
            const x0 = Math.floor((col * w) / cols);
            const x1 = Math.floor(((col + 1) * w) / cols) - 1;

            let head = 0;
            let tail = 0;
            const pushSeed = (sx: number, sy: number) => {
              const idx = sy * w + sx;
              if (!visited[idx] && isOuterWhite(idx)) {
                visited[idx] = 1;
                queue[tail++] = idx;
              }
            };

            // Seed top border & upper left/right margins of the cell
            for (let x = x0; x <= x1; x++) {
              pushSeed(x, y0);
            }
            const sideLimit = Math.max(y0, y1 - 8);
            for (let y = y0; y <= sideLimit; y++) {
              pushSeed(x0, y);
              pushSeed(x1, y);
            }

            while (head < tail) {
              const curr = queue[head++];
              data[curr * 4 + 3] = 0;
              const cx = curr % w;
              const cy = (curr - cx) / w;

              if (cx > x0) {
                const n = curr - 1;
                if (!visited[n] && isOuterWhite(n)) {
                  visited[n] = 1;
                  queue[tail++] = n;
                }
              }
              if (cx < x1) {
                const n = curr + 1;
                if (!visited[n] && isOuterWhite(n)) {
                  visited[n] = 1;
                  queue[tail++] = n;
                }
              }
              if (cy > y0) {
                const n = curr - w;
                if (!visited[n] && isOuterWhite(n)) {
                  visited[n] = 1;
                  queue[tail++] = n;
                }
              }
              if (cy < y1) {
                const n = curr + w;
                if (!visited[n] && isOuterWhite(n)) {
                  visited[n] = 1;
                  queue[tail++] = n;
                }
              }
            }
          }
        }

        // Soft 1px anti-aliased edge feather for pixels touching transparent background
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const idx = y * w + x;
            const p = idx * 4;
            if (data[p + 3] === 0) continue;
            const touchesBg =
              visited[idx - 1] === 1 ||
              visited[idx + 1] === 1 ||
              visited[idx - w] === 1 ||
              visited[idx + w] === 1;
            if (!touchesBg) continue;
            const r = data[p];
            const g = data[p + 1];
            const b = data[p + 2];
            const lum = (r + g + b) / 3;
            const sat = Math.max(r, g, b) - Math.min(r, g, b);
            if (lum > 205 && sat < 22) {
              data[p + 3] = Math.max(24, Math.round(((255 - lum) / 50) * 255));
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              cachedCutoutUrl = URL.createObjectURL(blob);
              resolve(cachedCutoutUrl);
            } else {
              resolve(SPRITE_SHEET_SRC);
            }
          },
          'image/png'
        );
      } catch {
        resolve(SPRITE_SHEET_SRC);
      }
    };
    img.onerror = () => resolve(SPRITE_SHEET_SRC);
    img.src = SPRITE_SHEET_SRC;
  });

  return cutoutPromise;
}

interface PoseConfig {
  faceCX: number;
  bottomY: number;
  mouthCX: number;
  mouthCY: number;
  skinHex: string;
}

const POSES = {
  idle: {
    faceCX: 135,
    bottomY: 376,
    mouthCX: 134.5,
    mouthCY: 179.0,
    skinHex: '#FEE2CF',
  },
  asking: {
    faceCX: 943,
    bottomY: 755,
    mouthCX: 942.0,
    mouthCY: 557.0,
    skinHex: '#FFE0D1',
  },
  celebrating: {
    faceCX: 405,
    bottomY: 376,
    mouthCX: 403.0,
    mouthCY: 178.5,
    skinHex: '#FFE3D1',
  },
  bridging: {
    faceCX: 1213,
    bottomY: 376,
    mouthCX: 1211.5,
    mouthCY: 179.5,
    skinHex: '#FFE1CE',
  },
} satisfies Record<TeacherCharacterProps['mood'], PoseConfig>;

type MouthFrameKey = 'closed' | 'small' | 'medium' | 'wide';

interface MouthSpriteSource {
  key: MouthFrameKey;
  mouthCX: number;
  mouthCY: number;
  scaleX: number;
  scaleY: number;
}

const MOUTH_SPRITES: MouthSpriteSource[] = [
  { key: 'closed', mouthCX: 134.5, mouthCY: 179.0, scaleX: 1, scaleY: 1 },
  { key: 'small', mouthCX: 671.5, mouthCY: 558.0, scaleX: 0.9, scaleY: 0.72 },
  { key: 'medium', mouthCX: 671.5, mouthCY: 179.0, scaleX: 0.98, scaleY: 0.92 },
  { key: 'wide', mouthCX: 403.0, mouthCY: 178.5, scaleX: 1.02, scaleY: 1.04 },
];

export const TeacherCharacter: React.FC<TeacherCharacterProps> = ({
  mood,
  volumeLevel,
  isSpeaking: isSpeakingProp,
  accentColor = '#10B981',
  themeId = 'animals',
  onTeacherTap,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bodyClipId = `hinata-body-clip-${uid}`;
  const skinPatchGradId = `hinata-skin-patch-${uid}`;
  const mouthMaskGradId = `hinata-mouth-mask-grad-${uid}`;
  const mouthMaskId = `hinata-mouth-mask-${uid}`;

  const [spriteSrc, setSpriteSrc] = useState<string>(cachedCutoutUrl ?? SPRITE_SHEET_SRC);
  const [tapCount, setTapCount] = useState<number>(0);
  const [showTapHearts, setShowTapHearts] = useState<boolean>(false);

  useEffect(() => {
    let mounted = true;
    void loadCutoutSpriteSheet().then((url) => {
      if (mounted) setSpriteSrc(url);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Hold speaking state briefly across inter-syllable pauses so the musical note never flickers
  const [recentAudioActive, setRecentAudioActive] = useState(false);
  useEffect(() => {
    if (volumeLevel > 0.04) {
      setRecentAudioActive(true);
      return;
    }
    const timer = window.setTimeout(() => setRecentAudioActive(false), 450);
    return () => window.clearTimeout(timer);
  }, [volumeLevel]);

  const handleTeacherClick = () => {
    setTapCount((c) => c + 1);
    setShowTapHearts(true);
    onTeacherTap?.();
  };

  useEffect(() => {
    if (!showTapHearts) return;
    const t = window.setTimeout(() => setShowTapHearts(false), 780);
    return () => window.clearTimeout(t);
  }, [showTapHearts, tapCount]);

  const pose = POSES[mood];
  const visual = THEME_VISUALS[themeId];
  const baseOffsetX = VIEW_CENTER_X - pose.faceCX;
  const baseOffsetY = VIEW_HEIGHT - pose.bottomY;

  const targetMouthX = pose.mouthCX + baseOffsetX;
  const targetMouthY = pose.mouthCY + baseOffsetY;

  const mouthFrame: MouthFrameKey =
    volumeLevel > 0.32
      ? 'wide'
      : volumeLevel > 0.14
      ? 'medium'
      : volumeLevel > 0.04
      ? 'small'
      : 'closed';

  const showMusicalCue = Boolean(isSpeakingProp) || recentAudioActive || volumeLevel > 0.04;
  const isNativeClosedPose = mood === 'idle' || mood === 'asking' || mood === 'bridging';
  const useNativeMouth = mouthFrame === 'closed' && isNativeClosedPose;

  return (
    <div className="relative flex items-center justify-center select-none isolate">
      {/* Middle layer (z-10): Interactive Hinata-sensei cutout & mouth lip-sync */}
      <motion.button
        type="button"
        onClick={handleTeacherClick}
        aria-label="ひなたせんせい"
        key={`tap-${tapCount}`}
        initial={tapCount > 0 ? { scale: 0.94, y: 2 } : false}
        animate={{
          scale: mood === 'celebrating' ? 1.03 : 1,
        }}
        whileTap={{ scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 360, damping: 18 }}
        style={{ transformOrigin: 'bottom center' }}
        className="relative z-10 w-36 h-44 min-[390px]:w-40 min-[390px]:h-48 sm:w-44 sm:h-52 md:w-48 md:h-56 bg-transparent overflow-visible focus-visible:outline-sky-500 drop-shadow-[0_6px_14px_rgba(15,23,42,0.12)]"
      >

        {/* Bottom-anchored character breathing / celebratory motion (keeps waist flush on speech bubble) */}
        <motion.div
          className="relative z-10 w-full h-full"
          style={{ transformOrigin: 'bottom center' }}
          animate={
            mood === 'celebrating'
              ? { scaleY: [1, 1.03, 1], scaleX: [1, 0.99, 1], rotate: [-1.6, 1.6, -1.6] }
              : mood === 'bridging'
              ? { scaleY: [1, 1.02, 1], rotate: [-2.0, 2.0, -2.0] }
              : { scaleY: [1, 1.015, 1], rotate: [-0.4, 0.4, -0.4] }
          }
          transition={{
            duration: mood === 'celebrating' ? 0.95 : mood === 'bridging' ? 1.8 : 3.2,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          <svg
            viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
            className="w-full h-full block"
            aria-hidden="true"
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

            {/* Base teacher pose from transparent cutout sprite sheet */}
            <g clipPath={`url(#${bodyClipId})`}>
              <image
                href={spriteSrc}
                x={baseOffsetX}
                y={baseOffsetY}
                width={SHEET_WIDTH}
                height={SHEET_HEIGHT}
              />
            </g>

            {/* Pre-mounted mouth sprite frames toggled purely by opacity to avoid SVG re-rasterization flicker */}
            <g style={{ opacity: useNativeMouth ? 0 : 1 }}>
              <ellipse
                cx={targetMouthX}
                cy={targetMouthY}
                rx="22"
                ry="14"
                fill={`url(#${skinPatchGradId})`}
              />

              <g mask={`url(#${mouthMaskId})`}>
                {MOUTH_SPRITES.map((sprite) => (
                  <g
                    key={sprite.key}
                    style={{ opacity: mouthFrame === sprite.key ? 1 : 0 }}
                    transform={`translate(${targetMouthX}, ${targetMouthY}) scale(${sprite.scaleX}, ${sprite.scaleY}) translate(${-targetMouthX}, ${-targetMouthY})`}
                  >
                    <image
                      href={spriteSrc}
                      x={targetMouthX - sprite.mouthCX}
                      y={targetMouthY - sprite.mouthCY}
                      width={SHEET_WIDTH}
                      height={SHEET_HEIGHT}
                    />
                  </g>
                ))}
              </g>
            </g>
          </svg>
        </motion.div>
      </motion.button>

      {/* Foreground layer (z-20): Dedicated overlay outside SVG overflow-hidden so ♪ is never occluded */}
      <div
        aria-hidden="true"
        className={`absolute z-20 top-1.5 right-1.5 sm:top-2 sm:right-2 pointer-events-none select-none transition-opacity duration-200 ${
          showMusicalCue ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <span
          className="inline-block text-xl sm:text-2xl font-black animate-bounce drop-shadow-xs"
          style={{ color: accentColor }}
        >
          ♪
        </span>
      </div>

      {/* Happy pop burst when toddler taps Hinata-sensei */}
      <AnimatePresence>
        {showTapHearts && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
            {['💛', '✨', visual.tapEmojis[0]].map((icon, i) => (
              <motion.span
                key={`${tapCount}-${i}`}
                className="absolute text-lg sm:text-xl"
                style={{
                  left: i === 0 ? '14%' : i === 1 ? '48%' : '76%',
                  top: '18%',
                }}
                initial={{ opacity: 0, y: 8, scale: 0.5 }}
                animate={{ opacity: [0, 1, 0], y: -34 - i * 8, scale: [0.6, 1.25, 0.9] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.72, delay: i * 0.06, ease: 'easeOut' }}
              >
                {icon}
              </motion.span>
            ))}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
