import React, { useEffect, useState } from 'react';

interface TeacherCharacterProps {
  mood: 'idle' | 'asking' | 'celebrating' | 'bridging';
  volumeLevel: number; // 0..1 from Web Audio AnalyserNode
  accentColor?: string;
}

export const TeacherCharacter: React.FC<TeacherCharacterProps> = ({
  mood,
  volumeLevel,
  accentColor = '#10B981',
}) => {
  const [isBlinking, setIsBlinking] = useState(false);

  // Natural periodic eye blink
  useEffect(() => {
    let timeoutId: number;
    const scheduleBlink = () => {
      const nextMs = 2400 + Math.random() * 2600;
      timeoutId = window.setTimeout(() => {
        setIsBlinking(true);
        window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 140);
      }, nextMs);
    };
    scheduleBlink();
    return () => window.clearTimeout(timeoutId);
  }, []);

  // Quantize vocal amplitude into expressive mouth aperture
  const mouthOpen =
    volumeLevel > 0.36 ? 'wide' : volumeLevel > 0.16 ? 'medium' : volumeLevel > 0.05 ? 'small' : 'closed';

  const isSpeaking = volumeLevel > 0.04 || mood === 'asking' || mood === 'celebrating' || mood === 'bridging';

  return (
    <div className="relative flex items-center justify-center select-none">
      {/* Soft warm halo behind character */}
      <div
        className="absolute w-40 h-40 sm:w-48 sm:h-48 rounded-full transition-transform duration-300"
        style={{
          background: `radial-gradient(circle, ${accentColor}22 0%, ${accentColor}05 70%, transparent 100%)`,
          transform: mood === 'celebrating' ? 'scale(1.08)' : 'scale(1)',
        }}
        aria-hidden="true"
      />

      {/* TODO: 画像差し替え用パス — 保育士イラストを独自PNG/SVGに差し替える場合はこのSVGコンポーネントを置換 */}
      <svg
        viewBox="0 0 220 220"
        className={`w-40 h-40 sm:w-48 sm:h-48 drop-shadow-sm transition-transform duration-300 ${
          mood === 'celebrating' ? '-translate-y-1 scale-[1.03]' : ''
        }`}
        role="img"
        aria-label="ひなた先生"
      >
        {/* Back hair */}
        <path
          d="M52 104 C44 150 54 185 72 192 L148 192 C166 185 176 150 168 104 C166 56 142 36 110 36 C78 36 54 56 52 104 Z"
          fill="#6B442A"
        />

        {/* Apron / Nursery teacher outfit */}
        <path
          d="M54 214 C56 172 78 158 110 158 C142 158 164 172 166 214 Z"
          fill="#FEF3C7"
        />
        <path
          d="M74 166 L146 166 L152 214 L68 214 Z"
          fill={accentColor}
          opacity="0.92"
        />
        {/* Apron pocket + tiny flower */}
        <rect x="92" y="185" width="36" height="22" rx="7" fill="#FFFFFF" opacity="0.9" />
        <circle cx="110" cy="196" r="4" fill="#FBBF24" />

        {/* Collar */}
        <path d="M90 158 L110 173 L130 158" fill="#FFFFFF" stroke="#FDE68A" strokeWidth="2" />

        {/* Neck */}
        <rect x="98" y="140" width="24" height="24" rx="10" fill="#FFE0C8" />

        {/* Ears */}
        <circle cx="57" cy="108" r="10" fill="#FFE0C8" />
        <circle cx="163" cy="108" r="10" fill="#FFE0C8" />

        {/* Face */}
        <ellipse cx="110" cy="102" rx="52" ry="48" fill="#FFE6D3" />

        {/* Hair bangs */}
        <path
          d="M56 96 C58 58 80 40 110 40 C140 40 162 58 164 96 C155 76 140 68 128 76 C122 65 108 64 96 76 C84 68 68 74 56 96 Z"
          fill="#784E32"
        />
        {/* Cute hair clip */}
        <rect x="142" y="64" width="16" height="7" rx="3.5" transform="rotate(20 150 67)" fill="#FB7185" />

        {/* Rosy cheeks */}
        <ellipse cx="77" cy="113" rx="9" ry="5.5" fill="#FDA4AF" opacity={mood === 'celebrating' ? '0.85' : '0.6'} />
        <ellipse cx="143" cy="113" rx="9" ry="5.5" fill="#FDA4AF" opacity={mood === 'celebrating' ? '0.85' : '0.6'} />

        {/* Eyebrows */}
        <path
          d="M78 86 Q87 81 96 86"
          fill="none"
          stroke="#5C3A21"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M124 86 Q133 81 142 86"
          fill="none"
          stroke="#5C3A21"
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Eyes */}
        {mood === 'celebrating' ? (
          <>
            <path d="M79 101 Q87 92 95 101" fill="none" stroke="#3F2718" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M125 101 Q133 92 141 101" fill="none" stroke="#3F2718" strokeWidth="3.5" strokeLinecap="round" />
          </>
        ) : isBlinking ? (
          <>
            <line x1="79" y1="100" x2="95" y2="100" stroke="#3F2718" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="125" y1="100" x2="141" y2="100" stroke="#3F2718" strokeWidth="3.5" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="87" cy="99" r="6.5" fill="#3F2718" />
            <circle cx="89" cy="96.5" r="2.2" fill="#FFFFFF" />
            <circle cx="133" cy="99" r="6.5" fill="#3F2718" />
            <circle cx="135" cy="96.5" r="2.2" fill="#FFFFFF" />
          </>
        )}

        {/* Nose */}
        <path d="M108 109 Q110 112 112 109" fill="none" stroke="#E0A589" strokeWidth="2.2" strokeLinecap="round" />

        {/* Dynamic Lip-Sync Mouth */}
        {mouthOpen === 'wide' && (
          <g>
            <ellipse cx="110" cy="126" rx="11" ry="9" fill="#E11D48" />
            <ellipse cx="110" cy="130" rx="7" ry="4" fill="#FB7185" />
          </g>
        )}
        {mouthOpen === 'medium' && (
          <ellipse cx="110" cy="125" rx="9" ry="6" fill="#E11D48" />
        )}
        {mouthOpen === 'small' && (
          <ellipse cx="110" cy="125" rx="6" ry="3.5" fill="#E11D48" />
        )}
        {mouthOpen === 'closed' && (
          <path
            d={
              mood === 'celebrating'
                ? 'M98 122 Q110 133 122 122'
                : 'M100 123 Q110 130 120 123'
            }
            fill="none"
            stroke="#C2410C"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        )}

        {/* Floating musical cue while speaking */}
        {isSpeaking && (
          <g className="animate-bounce" style={{ transformOrigin: '180px 55px' }}>
            <text x="174" y="56" fontSize="22" fill={accentColor}>♪</text>
          </g>
        )}
      </svg>
    </div>
  );
};
