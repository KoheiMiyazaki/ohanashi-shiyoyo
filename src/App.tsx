import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, RotateCcw, Shuffle, SlidersHorizontal, Sparkles, Volume2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  DEFAULT_BRIDGE_GAP_SEC,
  DEFAULT_PLAYBACK_RATE,
  DEFAULT_REACTION_GAP_SEC,
  MAX_PLAYBACK_RATE,
  MAX_REACTION_GAP_SEC,
  MIN_PLAYBACK_RATE,
  MIN_REACTION_GAP_SEC,
  audioEngine,
} from './audio/seamlessAudioEngine';
import { AudioDebugSection } from './components/AudioDebugSection';
import { HoldToActivateButton } from './components/HoldToActivateButton';
import { PWAInstallButton } from './components/PWAInstallButton';
import { StagePanorama } from './components/StagePanorama';
import { TeacherCharacter } from './components/TeacherCharacter';
import { ThemeBackdrop } from './components/ThemeBackdrop';
import {
  ALL_BRIDGE_INTRO_URLS,
  CONVERSATION_THEMES,
  INTRO_GREETING,
  REACTION_PATTERNS,
  getAllAudioUrlsForTheme,
  pickRandomNextTheme,
  type ChoiceOption,
  type ConversationTheme,
  type ReactionPattern,
  type ThemeId,
} from './data/conversationData';
import { THEME_VISUALS } from './data/themeVisuals';

const STORAGE_KEY = 'ohanashi_shiyouyo_progress_v1';

interface SavedProgress {
  themeId: ConversationTheme['id'];
  rallyIndex: number;
  totalTalks: number;
  reactionGapSec: number;
  playbackRate: number;
}

function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      const validTheme = CONVERSATION_THEMES.find((t) => t.id === parsed.themeId);
      const savedGap =
        typeof parsed.reactionGapSec === 'number' && Number.isFinite(parsed.reactionGapSec)
          ? Math.min(MAX_REACTION_GAP_SEC, Math.max(MIN_REACTION_GAP_SEC, parsed.reactionGapSec))
          : DEFAULT_REACTION_GAP_SEC;
      const savedRate =
        typeof parsed.playbackRate === 'number' && Number.isFinite(parsed.playbackRate)
          ? Math.round(Math.min(MAX_PLAYBACK_RATE, Math.max(MIN_PLAYBACK_RATE, parsed.playbackRate)) * 100) / 100
          : DEFAULT_PLAYBACK_RATE;
      if (validTheme) {
        const maxRally = validTheme.rallies.length - 1;
        return {
          themeId: validTheme.id,
          rallyIndex: Math.min(Math.max(0, parsed.rallyIndex ?? 0), maxRally),
          totalTalks: Math.max(0, parsed.totalTalks ?? 0),
          reactionGapSec: savedGap,
          playbackRate: savedRate,
        };
      }
    }
  } catch {}
  return {
    themeId: 'animals',
    rallyIndex: 0,
    totalTalks: 0,
    reactionGapSec: DEFAULT_REACTION_GAP_SEC,
    playbackRate: DEFAULT_PLAYBACK_RATE,
  };
}

type StagePhase = 'welcome' | 'intro' | 'asking' | 'reacting' | 'bridging';

export default function App() {
  const initial = useMemo(() => loadProgress(), []);

  const [themeId, setThemeId] = useState<ConversationTheme['id']>(initial.themeId);
  const [rallyIndex, setRallyIndex] = useState<number>(initial.rallyIndex);
  const [totalTalks, setTotalTalks] = useState<number>(initial.totalTalks);
  const [reactionGapSec, setReactionGapSec] = useState<number>(initial.reactionGapSec);
  const [playbackRate, setPlaybackRate] = useState<number>(initial.playbackRate);

  const [phase, setPhase] = useState<StagePhase>('welcome');
  const [choicesReady, setChoicesReady] = useState<boolean>(false);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [speechBubbleText, setSpeechBubbleText] = useState<string>(INTRO_GREETING.text);
  const [volumeLevel, setVolumeLevel] = useState<number>(0);
  const [audioError, setAudioError] = useState<boolean>(false);
  const [showAdultMenu, setShowAdultMenu] = useState<boolean>(false);
  const [showThemePicker, setShowThemePicker] = useState<boolean>(false);
  const [holdHint, setHoldHint] = useState<string | null>(null);
  const [floatingBursts, setFloatingBursts] = useState<
    Array<{ id: number; x: number; y: number; emoji: string; dx: number; dy: number }>
  >([]);
  const [activeBridgePair, setActiveBridgePair] = useState<{
    from: ConversationTheme;
    to: ConversationTheme;
  } | null>(null);
  const [bridgeTestFromId, setBridgeTestFromId] = useState<ThemeId>(initial.themeId);
  const [bridgeTestToId, setBridgeTestToId] = useState<ThemeId>(
    () => CONVERSATION_THEMES.find((t) => t.id !== initial.themeId)?.id ?? 'vehicles'
  );

  const lastPatternIdRef = useRef<string | null>(null);
  const recentThemeIdsRef = useRef<ThemeId[]>([initial.themeId]);
  const flowTokenRef = useRef<number>(0);
  const holdHintTimerRef = useRef<number | null>(null);
  const burstIdRef = useRef<number>(0);

  const currentTheme = useMemo(
    () => CONVERSATION_THEMES.find((t) => t.id === themeId) ?? CONVERSATION_THEMES[0],
    [themeId]
  );
  const currentRally = currentTheme.rallies[rallyIndex] ?? currentTheme.rallies[0];
  const selectedChoice = useMemo(
    () => currentRally.choices.find((c) => c.id === selectedChoiceId) ?? null,
    [currentRally, selectedChoiceId]
  );

  // Sync gap threshold & playback rate to audio engine + persist progress to localStorage
  useEffect(() => {
    audioEngine.setReactionGapSec(reactionGapSec);
    audioEngine.setPlaybackRate(playbackRate);
    try {
      const payload: SavedProgress = {
        themeId,
        rallyIndex,
        totalTalks,
        reactionGapSec,
        playbackRate,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }, [themeId, rallyIndex, totalTalks, reactionGapSec, playbackRate]);

  const triggerHoldHint = useCallback((message: string) => {
    setHoldHint(message);
    if (holdHintTimerRef.current !== null) {
      window.clearTimeout(holdHintTimerRef.current);
    }
    holdHintTimerRef.current = window.setTimeout(() => {
      setHoldHint(null);
      holdHintTimerRef.current = null;
    }, 1800);
  }, []);

  const spawnBurstAt = useCallback(
    (clientX: number, clientY: number, emojis: string[], count = 3, spread = 56) => {
      const created = Array.from({ length: count }, (_, i) => {
        const id = ++burstIdRef.current;
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        return {
          id,
          x: clientX,
          y: clientY,
          emoji: emojis[i % emojis.length],
          dx: Math.cos(angle) * spread,
          dy: -48 - Math.random() * 54,
        };
      });
      setFloatingBursts((prev) => [...prev.slice(-18), ...created]);
      window.setTimeout(() => {
        const ids = new Set(created.map((c) => c.id));
        setFloatingBursts((prev) => prev.filter((item) => !ids.has(item.id)));
      }, 950);
    },
    []
  );

  const handleStageBackgroundTap = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.closest('button, select, input, a, [role="dialog"]')) {
        return;
      }
      const emojis = THEME_VISUALS[currentTheme.id].tapEmojis;
      spawnBurstAt(e.clientX, e.clientY, emojis, 3, 44);
    },
    [currentTheme.id, spawnBurstAt]
  );

  // Preload current theme + all 15 bridge intros for zero-latency random transitions
  useEffect(() => {
    const urls = [
      ...getAllAudioUrlsForTheme(currentTheme),
      ...ALL_BRIDGE_INTRO_URLS,
    ];
    void audioEngine.preloadUrls(urls);
  }, [currentTheme]);

  // 60fps Web Audio RMS lip-sync loop
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const v = audioEngine.getVolumeLevel();
      setVolumeLevel((prev) => (Math.abs(prev - v) > 0.015 ? v : prev));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const playRallyQuestion = useCallback(
    async (targetTheme: ConversationTheme, targetRallyIdx: number, token: number) => {
      const rally = targetTheme.rallies[targetRallyIdx];
      if (!rally || flowTokenRef.current !== token) return;

      setSelectedChoiceId(null);
      setChoicesReady(false);
      setPhase('asking');
      setSpeechBubbleText(rally.questionText);
      setAudioError(false);

      try {
        await audioEngine.playSingle(rally.questionAudioUrl, rally.questionText);
      } catch (err) {
        console.error('Question audio playback error:', err);
        setAudioError(true);
      } finally {
        if (flowTokenRef.current === token) {
          setChoicesReady(true);
        }
      }
    },
    []
  );

  const handleStartApp = async () => {
    const token = ++flowTokenRef.current;
    await audioEngine.unlock();

    setChoicesReady(false);
    setSelectedChoiceId(null);
    setPhase('intro');
    setSpeechBubbleText(INTRO_GREETING.text);
    setAudioError(false);
    try {
      await audioEngine.playSingle(INTRO_GREETING.audioUrl, INTRO_GREETING.text);
    } catch (err) {
      console.error('Intro audio playback error:', err);
      setAudioError(true);
    }

    if (flowTokenRef.current !== token) return;
    await new Promise((r) => setTimeout(r, 350));
    if (flowTokenRef.current !== token) return;

    await playRallyQuestion(currentTheme, rallyIndex, token);
  };

  const handleReplayQuestion = async () => {
    if (phase === 'welcome' || phase === 'reacting' || phase === 'intro') return;
    const token = ++flowTokenRef.current;
    await audioEngine.unlock();
    setAudioError(false);
    if (phase === 'bridging' && activeBridgePair) {
      try {
        await audioEngine.playBridgePair(
          activeBridgePair.from.bridgeOutro.audioUrl,
          activeBridgePair.to.bridgeIntro.audioUrl,
          {
            gapSec: DEFAULT_BRIDGE_GAP_SEC,
            outroFallbackText: activeBridgePair.from.bridgeOutro.text,
            introFallbackText: activeBridgePair.to.bridgeIntro.text,
          }
        );
      } catch (err) {
        console.error('Bridge audio replay error:', err);
        setAudioError(true);
      }
      return;
    }
    setChoicesReady(false);
    setPhase('asking');
    setSpeechBubbleText(currentRally.questionText);
    try {
      await audioEngine.playSingle(currentRally.questionAudioUrl, currentRally.questionText);
    } catch (err) {
      console.error('Question audio replay error:', err);
      setAudioError(true);
    } finally {
      if (flowTokenRef.current === token) {
        setChoicesReady(true);
      }
    }
  };

  const pickReactionPattern = useCallback(
    (setId: ReactionPattern['setId']): ReactionPattern => {
      const candidates = REACTION_PATTERNS.filter((p) => p.setId === setId);
      const filtered = candidates.filter((c) => c.id !== lastPatternIdRef.current);
      const pool = filtered.length > 0 ? filtered : candidates;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      lastPatternIdRef.current = chosen.id;
      return chosen;
    },
    []
  );

  const handleSelectChoice = async (choice: ChoiceOption) => {
    if (phase !== 'asking' || !choicesReady) return;

    const token = ++flowTokenRef.current;
    const pattern = pickReactionPattern(currentRally.reactionSetId);

    setChoicesReady(false);
    setSelectedChoiceId(choice.id);
    setPhase('reacting');
    setSpeechBubbleText(`${choice.label}${pattern.displaySuffix}`);
    setTotalTalks((n) => n + 1);
    setAudioError(false);

    if (typeof window !== 'undefined') {
      spawnBurstAt(
        window.innerWidth / 2,
        window.innerHeight * 0.62,
        [choice.emoji, '✨', '🎉', currentTheme.emoji],
        8,
        Math.min(160, window.innerWidth * 0.34)
      );
    }

    const tReactionStart = performance.now();
    try {
      const result = await audioEngine.playStitchedReaction(
        choice.audioUrl,
        pattern.audioUrl,
        pattern.joinMode,
        {
          gapSec: reactionGapSec,
          wordFallbackText: choice.label,
          reactionFallbackText: pattern.displaySuffix.replace(/^！\s*/, ''),
        }
      );
      if (result.usedFallback) {
        console.warn('Audio reaction partially or fully used speech fallback');
      }
    } catch (err) {
      console.error('Stitched audio error:', err);
      setAudioError(true);
    }

    // 音声読み込み失敗時でも即座に次問題へ飛ばないよう最低表示時間を確保
    const elapsed = performance.now() - tReactionStart;
    if (elapsed < 1600) {
      await new Promise((r) => setTimeout(r, 1600 - elapsed));
    }

    if (flowTokenRef.current !== token) return;
    await new Promise((r) => setTimeout(r, 650));
    if (flowTokenRef.current !== token) return;

    const runBridgeTransition = async (
      fromTheme: ConversationTheme,
      nextTheme: ConversationTheme,
      bridgeToken: number
    ) => {
      recentThemeIdsRef.current = [...recentThemeIdsRef.current.slice(-5), nextTheme.id];
      setActiveBridgePair({ from: fromTheme, to: nextTheme });
      setSelectedChoiceId(null);
      setChoicesReady(false);
      setPhase('bridging');
      setSpeechBubbleText(`${fromTheme.bridgeOutro.text} ${nextTheme.bridgeIntro.text}`);
      setAudioError(false);

      // Next theme's first rally audio is preloaded while the split bridge plays
      void audioEngine.preloadUrls(getAllAudioUrlsForTheme(nextTheme).slice(0, 6));

      try {
        await audioEngine.playBridgePair(
          fromTheme.bridgeOutro.audioUrl,
          nextTheme.bridgeIntro.audioUrl,
          {
            gapSec: DEFAULT_BRIDGE_GAP_SEC,
            outroFallbackText: fromTheme.bridgeOutro.text,
            introFallbackText: nextTheme.bridgeIntro.text,
          }
        );
      } catch (err) {
        console.error('Bridge audio playback error:', err);
        setAudioError(true);
      }

      if (flowTokenRef.current !== bridgeToken) return;
      await new Promise((r) => setTimeout(r, 450));
      if (flowTokenRef.current !== bridgeToken) return;

      setActiveBridgePair(null);
      setThemeId(nextTheme.id);
      setRallyIndex(0);
      await playRallyQuestion(nextTheme, 0, bridgeToken);
    };

    const nextIdx = rallyIndex + 1;
    if (nextIdx < currentTheme.rallies.length) {
      setRallyIndex(nextIdx);
      await playRallyQuestion(currentTheme, nextIdx, token);
    } else {
      // End of 5 rallies -> randomly pick next theme and stitch 上の句 + 0.5s + 下の句
      const nextTheme = pickRandomNextTheme(currentTheme.id, recentThemeIdsRef.current);
      await runBridgeTransition(currentTheme, nextTheme, token);
    }
  };

  const handleSwitchTheme = async (targetId: ConversationTheme['id']) => {
    const targetTheme = CONVERSATION_THEMES.find((t) => t.id === targetId);
    if (!targetTheme) return;

    const token = ++flowTokenRef.current;
    audioEngine.stopAll();
    recentThemeIdsRef.current = [...recentThemeIdsRef.current.slice(-5), targetTheme.id];
    setActiveBridgePair(null);
    setThemeId(targetTheme.id);
    setRallyIndex(0);
    setSelectedChoiceId(null);
    setChoicesReady(false);

    if (phase === 'welcome') {
      await audioEngine.unlock();
    }
    await playRallyQuestion(targetTheme, 0, token);
  };

  const handlePlayBridgeTest = async (
    fromThemeId: ConversationTheme['id'],
    toThemeId: ConversationTheme['id']
  ) => {
    const fromTheme = CONVERSATION_THEMES.find((t) => t.id === fromThemeId);
    const toTheme = CONVERSATION_THEMES.find((t) => t.id === toThemeId);
    if (!fromTheme || !toTheme) return;

    const token = ++flowTokenRef.current;
    setShowAdultMenu(false);
    await audioEngine.unlock();
    recentThemeIdsRef.current = [...recentThemeIdsRef.current.slice(-5), toTheme.id];
    setThemeId(fromTheme.id);
    setActiveBridgePair({ from: fromTheme, to: toTheme });
    setSelectedChoiceId(null);
    setChoicesReady(false);
    setPhase('bridging');
    setSpeechBubbleText(`${fromTheme.bridgeOutro.text} ${toTheme.bridgeIntro.text}`);
    setAudioError(false);

    void audioEngine.preloadUrls(getAllAudioUrlsForTheme(toTheme).slice(0, 6));

    try {
      await audioEngine.playBridgePair(
        fromTheme.bridgeOutro.audioUrl,
        toTheme.bridgeIntro.audioUrl,
        {
          gapSec: DEFAULT_BRIDGE_GAP_SEC,
          outroFallbackText: fromTheme.bridgeOutro.text,
          introFallbackText: toTheme.bridgeIntro.text,
        }
      );
    } catch (err) {
      console.error('Bridge test playback error:', err);
      setAudioError(true);
    }

    if (flowTokenRef.current !== token) return;
    await new Promise((r) => setTimeout(r, 450));
    if (flowTokenRef.current !== token) return;

    setActiveBridgePair(null);
    setThemeId(toTheme.id);
    setRallyIndex(0);
    await playRallyQuestion(toTheme, 0, token);
  };

  const handleRandomizeBridgeTest = () => {
    const randomFrom =
      CONVERSATION_THEMES[Math.floor(Math.random() * CONVERSATION_THEMES.length)] ??
      CONVERSATION_THEMES[0];
    const randomTo = pickRandomNextTheme(randomFrom.id, [randomFrom.id]);
    setBridgeTestFromId(randomFrom.id);
    setBridgeTestToId(randomTo.id);
  };

  const handleResetProgress = () => {
    audioEngine.stopAll();
    flowTokenRef.current += 1;
    localStorage.removeItem(STORAGE_KEY);
    recentThemeIdsRef.current = ['animals'];
    setActiveBridgePair(null);
    setThemeId('animals');
    setRallyIndex(0);
    setTotalTalks(0);
    setSelectedChoiceId(null);
    setChoicesReady(false);
    setPhase('welcome');
    setSpeechBubbleText(INTRO_GREETING.text);
    setShowAdultMenu(false);
  };

  const teacherMood =
    phase === 'reacting'
      ? 'celebrating'
      : phase === 'bridging'
      ? 'bridging'
      : phase === 'asking' || phase === 'intro'
      ? 'asking'
      : 'idle';

  const isTeacherSpeaking =
    phase === 'intro' ||
    (phase === 'asking' && !choicesReady) ||
    phase === 'reacting' ||
    phase === 'bridging' ||
    volumeLevel > 0.04;

  return (
    <div
      onPointerDown={handleStageBackgroundTap}
      className="relative min-h-dvh flex flex-col text-slate-900 overflow-x-hidden"
    >
      <ThemeBackdrop themeId={currentTheme.id} accentColor={currentTheme.accentColor} />

      {/* Tap-anywhere & celebration floating emoji layer */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        {floatingBursts.map((b) => (
          <motion.span
            key={b.id}
            className="fixed text-2xl sm:text-3xl select-none"
            style={{ left: b.x, top: b.y, marginLeft: '-0.5em', marginTop: '-0.5em' }}
            initial={{ opacity: 0.95, scale: 0.55, x: 0, y: 0 }}
            animate={{ opacity: 0, scale: 1.35, x: b.dx, y: b.dy, rotate: b.dx > 0 ? 18 : -18 }}
            transition={{ duration: 0.85, ease: 'easeOut' }}
          >
            {b.emoji}
          </motion.span>
        ))}
      </div>

      {/* Compact 3-zone Top Bar (<= 56px, 1.5s long-press child lock on theme & adult buttons) */}
      <header className="sticky top-0 z-30 h-14 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Brand Title */}
        <span className="font-display text-sm sm:text-lg font-black tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          おはなししようよ！
        </span>

        {/* Zone 2: Child-locked Theme Selector Button (1.5s hold) */}
        <HoldToActivateButton
          holdDurationMs={1500}
          onActivate={() => {
            setHoldHint(null);
            setShowThemePicker(true);
          }}
          onShortTap={() => triggerHoldHint('わだいを かえるときは 1.5秒 ながおししてね')}
          ariaLabel="わだいをえらぶ（1.5秒長押し）"
          className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50/90 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-800 hover:bg-slate-100 min-w-0 max-w-[152px] sm:max-w-none min-h-[40px]"
        >
          <span className="shrink-0">{currentTheme.emoji}</span>
          <span className="truncate">{currentTheme.title}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        </HoldToActivateButton>

        {/* Zone 3: Child-locked Adult Menu Button (1.5s hold) */}
        <HoldToActivateButton
          holdDurationMs={1500}
          onActivate={() => {
            setHoldHint(null);
            setShowAdultMenu(true);
          }}
          onShortTap={() => triggerHoldHint('おとな用メニューは 1.5秒 ながおししてね')}
          ariaLabel="おとな用メニュー（1.5秒長押し）"
          className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>おとな用</span>
        </HoldToActivateButton>
      </header>

      {/* Non-blocking feedback when top-bar child-lock buttons are quick-tapped */}
      <AnimatePresence>
        {holdHint && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.16 }}
            className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-40 rounded-xl bg-slate-900/90 px-3.5 py-2 text-xs font-bold text-white shadow-lg whitespace-nowrap"
          >
            {holdHint}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Responsive Stage */}
      <main className="relative z-10 flex-1 flex flex-col justify-center w-full max-w-5xl mx-auto px-3 sm:px-6 py-2.5 sm:py-6">
        {phase === 'welcome' ? (
          <section className="relative w-full max-w-3xl mx-auto overflow-hidden rounded-3xl border-2 border-white/90 px-3.5 sm:px-6 pt-4 pb-5 shadow-md flex flex-col items-center">
            <StagePanorama
              themeId={currentTheme.id}
              accentColor={currentTheme.accentColor}
              mood="idle"
              rallyChoices={currentRally.choices}
              volumeLevel={0}
              rallyKey={`welcome-${currentTheme.id}`}
            />

            <div className="relative z-10 -mb-1">
              <TeacherCharacter
                mood="idle"
                volumeLevel={0}
                accentColor={currentTheme.accentColor}
                themeId={currentTheme.id}
              />
            </div>

            <div className="relative z-20 w-full rounded-2xl bg-white/94 backdrop-blur-xs border border-white p-5 sm:p-7 text-center shadow-sm flex flex-col items-center gap-3.5">
              <p className="text-xs font-bold text-slate-500 tracking-wide">
                ひなたせんせいと まいにちのおしゃべり
              </p>
              <h1 className="font-display text-2xl sm:text-4xl font-black text-slate-900 leading-tight text-balance">
                すきな ものを タップして、いっしょに おはなししよう！
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg">
                どうぶつ・のりもの・たべもの・おてんきなど 全15テーマ！ どれを えらんでも せんせいが やさしく こたえてくれるよ。
              </p>

              <div className="mt-1 flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleStartApp}
                  className="w-full sm:w-auto min-w-[240px] min-h-[64px] px-10 py-3.5 rounded-2xl bg-emerald-600 text-white font-display text-2xl font-black shadow-md shadow-emerald-600/20 border-b-4 border-emerald-700 hover:bg-emerald-700 active:scale-[0.97] active:border-b-0 transition"
                >
                  あそぶ！
                </button>
                <PWAInstallButton variant="button" className="w-full sm:w-auto" />
              </div>
            </div>
          </section>
        ) : (
          <div className="w-full max-w-3xl mx-auto flex flex-col items-center gap-3 sm:gap-5">
            {/* Top Zone: Teacher Character + Speech Bubble + Progress */}
            <section className="w-full flex flex-col items-center gap-2 sm:gap-3">
              {/* Clean unboxed theme + rally step metadata */}
              <div className="w-full flex items-center justify-between px-1">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <span>{currentTheme.emoji}</span>
                  <span>{currentTheme.title}のおはなし</span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="tabular-nums text-slate-600">
                    {rallyIndex + 1} / {currentTheme.rallies.length}
                  </span>
                </div>

                {/* Tactile step dots */}
                <div className="flex items-center gap-1.5" aria-label="しんこう状況">
                  {currentTheme.rallies.map((r, idx) => (
                    <span
                      key={r.id}
                      className={`h-2.5 rounded-full transition-all duration-200 ${
                        idx === rallyIndex
                          ? 'w-6 bg-emerald-600'
                          : idx < rallyIndex
                          ? 'w-2.5 bg-emerald-400'
                          : 'w-2.5 bg-white/80 border border-slate-300/70'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Full-Width Illustrated Theme Panorama + Borderless Hinata-sensei + Speech Bubble */}
              <div className="relative w-full overflow-hidden rounded-3xl border-2 border-white/90 px-3.5 sm:px-5 pt-3 pb-4 shadow-md flex flex-col items-center">
                <StagePanorama
                  themeId={currentTheme.id}
                  accentColor={currentTheme.accentColor}
                  mood={teacherMood}
                  rallyChoices={currentRally.choices}
                  selectedChoice={selectedChoice}
                  volumeLevel={volumeLevel}
                  rallyKey={currentRally.id}
                />

                <div className="relative z-10 -mb-1">
                  <TeacherCharacter
                    mood={teacherMood}
                    volumeLevel={volumeLevel}
                    isSpeaking={isTeacherSpeaking}
                    accentColor={currentTheme.accentColor}
                    themeId={currentTheme.id}
                  />
                </div>

                {/* Speech Bubble (fixed height based on longest 57-char bridge + buffer so stage never shifts) */}
                <div className="relative z-20 w-full rounded-2xl bg-white/94 backdrop-blur-xs border border-white px-3.5 py-2.5 sm:px-5 sm:py-3.5 text-center shadow-sm">
                  <div className="h-[118px] sm:h-[104px] md:h-[108px] flex items-center justify-center overflow-y-auto px-1">
                    <p className="font-display text-[15px] min-[390px]:text-base sm:text-xl font-bold text-slate-900 leading-relaxed text-balance">
                      {speechBubbleText}
                    </p>
                  </div>

                  <div className="mt-1.5 h-[44px] flex items-center justify-center">
                    {phase === 'asking' && !choicesReady ? (
                      <div className="inline-flex items-center justify-center gap-2 text-xs font-bold text-emerald-700 whitespace-nowrap">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                        <span>せんせいの おはなしを きいてね…</span>
                      </div>
                    ) : phase === 'intro' ? (
                      <div className="inline-flex items-center justify-center gap-2 text-xs font-bold text-emerald-700 whitespace-nowrap">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span>もうすぐ はじまるよ…</span>
                      </div>
                    ) : phase === 'reacting' ? (
                      <div className="inline-flex items-center justify-center text-xs font-bold text-emerald-700 whitespace-nowrap">
                        <span>すてきな おはなし できたね！</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleReplayQuestion}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold active:scale-95 transition min-h-[44px] whitespace-nowrap ${
                          audioError
                            ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                        }`}
                      >
                        <Volume2 className={`w-4 h-4 shrink-0 ${audioError ? 'text-amber-700' : 'text-emerald-600'}`} />
                        <span>{audioError ? 'おとが きこえないときは タップしてね' : 'もういちど きく'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Bottom Zone: Fixed height across asking & reacting so upper stage never shifts vertically */}
            <div className="w-full h-[176px] min-[390px]:h-[188px] sm:h-[212px] flex items-stretch justify-center">
              <AnimatePresence mode="wait">
                {phase === 'asking' && choicesReady && (
                  <motion.section
                    key={`choices-${currentRally.id}`}
                    aria-label="３つのせんたくし"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.14 } }}
                    transition={{ duration: 0.24, ease: 'easeOut' }}
                    className="w-full h-full grid grid-cols-3 gap-2 sm:gap-4"
                  >
                    {currentRally.choices.map((choice, idx) => (
                      <motion.button
                        key={choice.id}
                        type="button"
                        onClick={() => handleSelectChoice(choice)}
                        initial={{ opacity: 0, y: 22, scale: 0.92 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        whileHover={{ scale: 1.04, y: -3 }}
                        whileTap={{ scale: 0.93, y: 4 }}
                        transition={{
                          delay: idx * 0.06,
                          type: 'spring',
                          stiffness: 340,
                          damping: 22,
                        }}
                        className={`group relative overflow-hidden h-full flex flex-col items-center justify-center gap-1.5 sm:gap-3 rounded-3xl border-2 border-b-[6px] active:border-b-2 px-2 py-3 sm:p-5 shadow-sm hover:shadow-md transition-shadow ${choice.accentBg} ${choice.accentBorder}`}
                      >
                        {/* Gentle inviting shimmer sweep */}
                        <motion.span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent -skew-x-12"
                          animate={{ x: ['-120%', '340%'] }}
                          transition={{
                            duration: 1.4,
                            repeat: Infinity,
                            repeatDelay: 2.6,
                            delay: idx * 0.65,
                            ease: 'easeInOut',
                          }}
                        />

                        {/* Animated visual illustration slot */}
                        <div className="relative flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20">
                          <motion.span
                            aria-hidden="true"
                            className="absolute inset-0 rounded-full bg-white/75"
                            animate={{
                              scale: [0.92, 1.1, 0.92],
                              opacity: [0.55, 0.95, 0.55],
                            }}
                            transition={{
                              duration: 2.2,
                              repeat: Infinity,
                              delay: idx * 0.35,
                              ease: 'easeInOut',
                            }}
                          />
                          <motion.span
                            className="relative z-10 text-5xl sm:text-6xl leading-none inline-block select-none drop-shadow-xs"
                            aria-hidden="true"
                            animate={{
                              y: [0, -7, 0],
                              rotate: [-4, 4, -4],
                              scale: [1, 1.07, 1],
                            }}
                            transition={{
                              duration: 2.3,
                              repeat: Infinity,
                              delay: idx * 0.32,
                              ease: 'easeInOut',
                            }}
                          >
                            {choice.emoji}
                          </motion.span>
                        </div>

                        <span className="relative z-10 h-[2.6em] flex items-center justify-center font-display text-sm min-[390px]:text-base sm:text-xl font-black text-slate-900 text-center leading-tight line-clamp-2">
                          {choice.label}
                        </span>
                      </motion.button>
                    ))}
                  </motion.section>
                )}

                {phase === 'reacting' && selectedChoice && (
                  <motion.section
                    key={`selected-${selectedChoice.id}`}
                    aria-label={`えらんだもの: ${selectedChoice.label}`}
                    initial={{ opacity: 0, y: 26, scale: 0.84 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.16 } }}
                    transition={{ type: 'spring', stiffness: 280, damping: 20 }}
                    className="w-full h-full flex justify-center"
                  >
                    <div
                      className={`relative w-full h-full max-w-lg rounded-3xl border-4 border-emerald-500 ring-4 ring-emerald-400/25 shadow-lg p-4 sm:p-6 flex flex-col items-center justify-center gap-2 sm:gap-3 overflow-hidden ${selectedChoice.accentBg}`}
                    >
                      {/* Animated decorative sparkles (explicit z-20 foreground above emoji scale layer) */}
                      <motion.div
                        aria-hidden="true"
                        className="absolute z-20 top-4 left-6 text-amber-400 pointer-events-none"
                        animate={{ scale: [0.8, 1.25, 0.8], rotate: [0, 15, 0], opacity: [0.6, 1, 0.6] }}
                        transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                      >
                        <Sparkles className="w-7 h-7" />
                      </motion.div>
                      <motion.div
                        aria-hidden="true"
                        className="absolute z-20 bottom-4 right-6 text-emerald-500 pointer-events-none"
                        animate={{ scale: [1.1, 0.8, 1.1], rotate: [0, -15, 0], opacity: [0.6, 1, 0.6] }}
                        transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut', delay: 0.25 }}
                      >
                        <Sparkles className="w-7 h-7" />
                      </motion.div>

                      {/* Lively animated selected emoji */}
                      <motion.span
                        aria-hidden="true"
                        className="relative z-10 text-7xl sm:text-8xl leading-none inline-block select-none drop-shadow-xs"
                        animate={{
                          y: [0, -14, 0, -9, 0],
                          rotate: [0, -9, 9, -5, 0],
                          scale: [1, 1.18, 1.04, 1.14, 1],
                        }}
                        transition={{
                          duration: 1.35,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                      >
                        {selectedChoice.emoji}
                      </motion.span>

                      <span className="relative z-10 font-display text-2xl sm:text-4xl font-black text-slate-900 tracking-wide text-center">
                        {selectedChoice.label}
                      </span>
                    </div>
                  </motion.section>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}

      </main>

      {/* Adult / Developer Verification Menu */}
      {showAdultMenu && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-black text-slate-900">
                おとな・動作確認メニュー
              </h2>
              <button
                type="button"
                onClick={() => {
                  audioEngine.stopAll();
                  setShowAdultMenu(false);
                }}
                aria-label="とじる"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Stats from localStorage */}
            <div className="mt-4 pb-4 border-b border-slate-100 flex items-center justify-between text-sm">
              <span className="text-slate-600">これまでのおはなし回数</span>
              <span className="font-bold text-slate-900 tabular-nums">{totalTalks} かい</span>
            </div>

            <PWAInstallButton variant="card" className="mt-4" />

            {/* Toddler Audio Playback Speed Setting */}
            <div className="mt-4 pb-4 border-b border-slate-100">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div>
                  <p className="text-sm font-bold text-slate-800">音声の再生スピード</p>
                  <p className="text-xs text-slate-500">声の高さ（声色）を変えずに話す速さだけを調整します</p>
                </div>
                <span className="font-bold text-sm text-emerald-700 tabular-nums whitespace-nowrap shrink-0">
                  {playbackRate.toFixed(2).replace(/0$/, '')}x
                  {Math.abs(playbackRate - DEFAULT_PLAYBACK_RATE) < 0.01 ? '（標準）' : ''}
                </span>
              </div>

              <input
                type="range"
                min={MIN_PLAYBACK_RATE}
                max={MAX_PLAYBACK_RATE}
                step={0.05}
                value={playbackRate}
                onChange={(e) => {
                  const nextRate = parseFloat(e.target.value);
                  setPlaybackRate(nextRate);
                  audioEngine.setPlaybackRate(nextRate);
                }}
                aria-label="音声の再生スピード（倍率）"
                className="w-full accent-emerald-600 cursor-pointer"
              />

              <div className="mt-2 grid grid-cols-5 gap-1">
                {[
                  { rate: 0.75, label: '超ゆっくり' },
                  { rate: 0.85, label: 'ゆっくり' },
                  { rate: 1.0, label: 'ふつう' },
                  { rate: 1.25, label: '速め' },
                  { rate: 1.5, label: '1.5倍' },
                ].map((preset) => (
                  <button
                    key={preset.rate}
                    type="button"
                    onClick={() => {
                      setPlaybackRate(preset.rate);
                      audioEngine.setPlaybackRate(preset.rate);
                    }}
                    className={`py-1.5 px-1 rounded-lg text-[11px] font-bold border transition min-h-[40px] leading-tight ${
                      Math.abs(playbackRate - preset.rate) < 0.025
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className="tabular-nums">{preset.rate}x</div>
                    <div className="text-[10px] font-medium">{preset.label}</div>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={async () => {
                  flowTokenRef.current += 1;
                  await audioEngine.unlock();
                  audioEngine.setPlaybackRate(playbackRate);
                  await audioEngine.playSingle(currentRally.questionAudioUrl, currentRally.questionText);
                }}
                className="mt-2 w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 py-2 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100/80 active:scale-[0.98] transition min-h-[40px]"
              >
                <Volume2 className="w-4 h-4 text-emerald-600" />
                <span>今のスピードでサンプル再生（{playbackRate.toFixed(2).replace(/0$/, '')}x）</span>
              </button>
            </div>

            {/* Theme Jump */}
            <div className="mt-4">
              <p className="text-xs font-bold text-slate-500 mb-2">わだいを切り替える</p>
              <div className="grid grid-cols-3 gap-2">
                {CONVERSATION_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setShowAdultMenu(false);
                      void handleSwitchTheme(t.id);
                    }}
                    className={`py-2.5 px-2 rounded-xl border text-xs font-bold transition min-h-[44px] ${
                      t.id === currentTheme.id
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t.emoji} {t.title}
                  </button>
                ))}
              </div>
            </div>

            {/* Audio Validation Debug Player (multi-category narrowing) */}
            <AudioDebugSection
              currentThemeId={currentTheme.id}
              reactionGapSec={reactionGapSec}
              playbackRate={playbackRate}
              onStopParentPlayback={() => {
                flowTokenRef.current += 1;
                audioEngine.stopAll();
              }}
            />

            {/* Random Split-Bridge Combination Test */}
            <div className="mt-4 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="text-sm font-bold text-slate-800">ランダムブリッジ組み合わせテスト</p>
                  <p className="text-xs text-slate-500">
                    上の句 ＋ {DEFAULT_BRIDGE_GAP_SEC.toFixed(1)}秒の間合い ＋ 下の句（全210通り）
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRandomizeBridgeTest}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 active:scale-95 transition min-h-[36px]"
                >
                  <Shuffle className="w-3.5 h-3.5 text-emerald-600" />
                  <span>ランダム選択</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold text-slate-500">前半・上の句（いまのテーマ）</span>
                  <select
                    value={bridgeTestFromId}
                    onChange={(e) => {
                      const nextFrom = e.target.value as ThemeId;
                      setBridgeTestFromId(nextFrom);
                      if (nextFrom === bridgeTestToId) {
                        setBridgeTestToId(pickRandomNextTheme(nextFrom, [nextFrom]).id);
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 min-h-[40px]"
                  >
                    {CONVERSATION_THEMES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.emoji} {t.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold text-slate-500">後半・下の句（つぎのテーマ）</span>
                  <select
                    value={bridgeTestToId}
                    onChange={(e) => setBridgeTestToId(e.target.value as ThemeId)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 min-h-[40px]"
                  >
                    {CONVERSATION_THEMES.filter((t) => t.id !== bridgeTestFromId).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.emoji} {t.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {(() => {
                const fromT = CONVERSATION_THEMES.find((t) => t.id === bridgeTestFromId);
                const toT = CONVERSATION_THEMES.find((t) => t.id === bridgeTestToId);
                if (!fromT || !toT) return null;
                return (
                  <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 text-xs text-slate-700">
                    <p className="leading-relaxed">
                      <span className="font-bold text-slate-900">{fromT.bridgeOutro.text}</span>
                      <span className="mx-1.5 inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                        +{DEFAULT_BRIDGE_GAP_SEC.toFixed(1)}秒
                      </span>
                      <span className="font-bold text-slate-900">{toT.bridgeIntro.text}</span>
                    </p>
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={() => void handlePlayBridgeTest(bridgeTestFromId, bridgeTestToId)}
                className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white py-2.5 px-3 text-xs font-bold hover:bg-emerald-700 active:scale-[0.98] transition min-h-[44px]"
              >
                <Volume2 className="w-4 h-4" />
                <span>この組み合わせで試聴＋次のテーマへ移動</span>
              </button>
            </div>

            {/* Reaction Gap Threshold Control */}
            <div className="mt-4 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between mb-1.5">
                <div>
                  <p className="text-sm font-bold text-slate-800">選択肢と返事の間の待ち時間</p>
                  <p className="text-xs text-slate-500">例：「しんかんせん！」の後の間合い</p>
                </div>
                <span className="font-bold text-sm text-emerald-700 tabular-nums">
                  {reactionGapSec.toFixed(1)} 秒
                </span>
              </div>
              <input
                type="range"
                min={MIN_REACTION_GAP_SEC}
                max={MAX_REACTION_GAP_SEC}
                step={0.1}
                value={reactionGapSec}
                onChange={(e) => setReactionGapSec(parseFloat(e.target.value))}
                aria-label="選択肢と返事の間の待ち時間（秒）"
                className="w-full accent-emerald-600 cursor-pointer"
              />
              <div className="mt-2 flex items-center gap-2">
                {[0.2, 0.5, 0.8].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setReactionGapSec(sec)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition min-h-[36px] ${
                      Math.abs(reactionGapSec - sec) < 0.05
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {sec.toFixed(1)}秒{sec === DEFAULT_REACTION_GAP_SEC ? '（標準）' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* Reset Progress */}
            <div className="mt-4 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={handleResetProgress}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>きろくをリセットして最初から</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Theme Picker Modal (All 15 Themes) */}
      {showThemePicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xl max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-lg font-black text-slate-900">
                  どの おはなしに する？（全{CONVERSATION_THEMES.length}テーマ）
                </h2>
                <p className="text-xs text-slate-500">えらんだ テーマの さいしょから はじまるよ</p>
              </div>
              <button
                type="button"
                onClick={() => setShowThemePicker(false)}
                aria-label="とじる"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {CONVERSATION_THEMES.map((t, index) => {
                const active = t.id === currentTheme.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setShowThemePicker(false);
                      void handleSwitchTheme(t.id);
                    }}
                    className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-2 p-3 text-center transition active:scale-95 min-h-[84px] ${
                      active
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-2xl leading-none" aria-hidden="true">
                      {t.emoji}
                    </span>
                    <span className="font-display text-xs sm:text-sm font-black leading-tight">
                      {t.title}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                      {index + 1}/{CONVERSATION_THEMES.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
