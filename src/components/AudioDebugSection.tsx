import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, Search, Square, Volume2 } from 'lucide-react';
import { DEFAULT_BRIDGE_GAP_SEC, audioEngine } from '../audio/seamlessAudioEngine';
import {
  CONVERSATION_THEMES,
  REACTION_PATTERNS,
  getAudioDebugEntries,
  type AudioDebugCategory,
  type AudioDebugEntry,
  type ReactionSetId,
  type ThemeId,
} from '../data/conversationData';

interface AudioDebugSectionProps {
  currentThemeId: ThemeId;
  reactionGapSec: number;
  playbackRate: number;
  onStopParentPlayback: () => void;
}

const CATEGORY_TABS: { id: AudioDebugCategory; label: string }[] = [
  { id: 'questions', label: 'お題' },
  { id: 'words', label: '選択肢' },
  { id: 'reactions', label: '反応' },
  { id: 'bridges', label: 'ブリッジ' },
  { id: 'intro', label: 'あいさつ' },
];

const REACTION_SET_LABELS: Record<ReactionSetId, string> = {
  like: 'すき (like)',
  play: 'あそぶ (play)',
  ride: 'のる (ride)',
  eat: 'たべる (eat)',
  wear: 'きる (wear)',
  greet: 'あいさつ (greet)',
};

export const AudioDebugSection: React.FC<AudioDebugSectionProps> = ({
  currentThemeId,
  reactionGapSec,
  playbackRate,
  onStopParentPlayback,
}) => {
  const allEntries = useMemo(() => getAudioDebugEntries(), []);

  const [category, setCategory] = useState<AudioDebugCategory>('questions');
  const [themeFilter, setThemeFilter] = useState<'all' | ThemeId>(currentThemeId);
  const [rallyFilter, setRallyFilter] = useState<'all' | number>('all');
  const [reactionSetFilter, setReactionSetFilter] = useState<'all' | ReactionSetId>('all');
  const [patternFilter, setPatternFilter] = useState<'all' | 'A' | 'B' | 'C' | 'D'>('all');
  const [bridgePartFilter, setBridgePartFilter] = useState<'all' | 'outro' | 'intro'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [selectedId, setSelectedId] = useState<string>('');
  const [stitchReactionPatternId, setStitchReactionPatternId] = useState<string>('none');
  const [stitchWordId, setStitchWordId] = useState<string>('none');
  const [stitchBridgePartnerThemeId, setStitchBridgePartnerThemeId] = useState<string>('none');

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const wordEntries = useMemo(
    () => allEntries.filter((e) => e.category === 'words'),
    [allEntries]
  );

  // Narrow candidates step-by-step across multiple categories
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (entry.category !== category) return false;

      if ((category === 'questions' || category === 'words' || category === 'bridges') && themeFilter !== 'all') {
        if (entry.themeId !== themeFilter) return false;
      }

      if ((category === 'questions' || category === 'words') && rallyFilter !== 'all') {
        if (entry.rallyNumber !== rallyFilter) return false;
      }

      if (category === 'bridges' && bridgePartFilter !== 'all') {
        if (entry.bridgePart !== bridgePartFilter) return false;
      }

      if (category === 'reactions') {
        if (reactionSetFilter !== 'all' && entry.reactionSetId !== reactionSetFilter) return false;
        if (patternFilter !== 'all' && entry.patternLabel !== patternFilter) return false;
      }

      if (q) {
        const haystack = `${entry.id} ${entry.file} ${entry.displayText} ${entry.ttsText} ${entry.themeTitle ?? ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [allEntries, category, themeFilter, rallyFilter, bridgePartFilter, reactionSetFilter, patternFilter, searchQuery]);

  // Keep selectedId synced to filtered list
  useEffect(() => {
    if (filteredEntries.length === 0) {
      setSelectedId('');
      return;
    }
    if (!filteredEntries.some((e) => e.id === selectedId)) {
      setSelectedId(filteredEntries[0].id);
    }
  }, [filteredEntries, selectedId]);

  const selectedIndex = useMemo(
    () => filteredEntries.findIndex((e) => e.id === selectedId),
    [filteredEntries, selectedId]
  );

  const selectedEntry: AudioDebugEntry | null =
    selectedIndex >= 0 ? filteredEntries[selectedIndex] : null;

  // Compatible reaction patterns when inspecting a choice word
  const compatibleReactions = useMemo(() => {
    if (!selectedEntry || selectedEntry.category !== 'words' || !selectedEntry.reactionSetId) {
      return REACTION_PATTERNS;
    }
    return REACTION_PATTERNS.filter((r) => r.setId === selectedEntry.reactionSetId);
  }, [selectedEntry]);

  // Reset incompatible stitch reaction when switching word
  useEffect(() => {
    if (stitchReactionPatternId === 'none') return;
    if (!compatibleReactions.some((r) => r.id === stitchReactionPatternId)) {
      setStitchReactionPatternId('none');
    }
  }, [compatibleReactions, stitchReactionPatternId]);

  useEffect(() => {
    if (stitchBridgePartnerThemeId !== 'none' && selectedEntry?.themeId === stitchBridgePartnerThemeId) {
      setStitchBridgePartnerThemeId('none');
    }
  }, [selectedEntry, stitchBridgePartnerThemeId]);

  const stopDebugAudio = () => {
    audioEngine.stopAll();
    setPlayingId(null);
  };

  const playEntry = async (entry: AudioDebugEntry) => {
    onStopParentPlayback();
    setPlaybackError(null);
    setPlayingId(entry.id);

    try {
      await audioEngine.unlock();

      if (entry.category === 'words' && stitchReactionPatternId !== 'none') {
        const reaction = REACTION_PATTERNS.find((r) => r.id === stitchReactionPatternId);
        if (reaction) {
          await audioEngine.playStitchedReaction(entry.audioUrl, reaction.audioUrl, reaction.joinMode, {
            gapSec: reactionGapSec,
            wordFallbackText: entry.displayText,
            reactionFallbackText: reaction.displaySuffix.replace(/^！\s*/, ''),
          });
          setPlayingId((prev) => (prev === entry.id ? null : prev));
          return;
        }
      }

      if (entry.category === 'reactions' && stitchWordId !== 'none') {
        const word = wordEntries.find((w) => w.id === stitchWordId);
        const reaction = REACTION_PATTERNS.find((r) => r.id === entry.id);
        if (word && reaction) {
          await audioEngine.playStitchedReaction(word.audioUrl, reaction.audioUrl, reaction.joinMode, {
            gapSec: reactionGapSec,
            wordFallbackText: word.displayText,
            reactionFallbackText: entry.displayText,
          });
          setPlayingId((prev) => (prev === entry.id ? null : prev));
          return;
        }
      }

      if (entry.category === 'bridges' && stitchBridgePartnerThemeId !== 'none' && entry.bridgePart) {
        const partnerTheme = CONVERSATION_THEMES.find((t) => t.id === stitchBridgePartnerThemeId);
        if (partnerTheme) {
          if (entry.bridgePart === 'outro') {
            await audioEngine.playBridgePair(entry.audioUrl, partnerTheme.bridgeIntro.audioUrl, {
              gapSec: DEFAULT_BRIDGE_GAP_SEC,
              outroFallbackText: entry.ttsText,
              introFallbackText: partnerTheme.bridgeIntro.text,
            });
          } else {
            await audioEngine.playBridgePair(partnerTheme.bridgeOutro.audioUrl, entry.audioUrl, {
              gapSec: DEFAULT_BRIDGE_GAP_SEC,
              outroFallbackText: partnerTheme.bridgeOutro.text,
              introFallbackText: entry.ttsText,
            });
          }
          setPlayingId((prev) => (prev === entry.id ? null : prev));
          return;
        }
      }

      await audioEngine.playSingle(entry.audioUrl, entry.displayText);
    } catch (err) {
      console.error('Debug audio playback error:', err);
      setPlaybackError(`再生エラー: ${entry.file}`);
    } finally {
      setPlayingId((prev) => (prev === entry.id ? null : prev));
    }
  };

  const handleStepAndPlay = (delta: -1 | 1) => {
    if (filteredEntries.length === 0) return;
    const base = selectedIndex >= 0 ? selectedIndex : 0;
    const nextIdx = (base + delta + filteredEntries.length) % filteredEntries.length;
    const nextEntry = filteredEntries[nextIdx];
    setSelectedId(nextEntry.id);
    void playEntry(nextEntry);
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<AudioDebugCategory, number> = {
      questions: 0,
      words: 0,
      reactions: 0,
      bridges: 0,
      intro: 0,
    };
    for (const e of allEntries) counts[e.category] += 1;
    return counts;
  }, [allEntries]);

  return (
    <section
      aria-label="音声妥当性チェック・デバッグ再生"
      className="mt-4 pt-4 border-t border-slate-100"
    >
      <div className="flex items-center justify-between mb-2">
        <div>
          <p className="text-sm font-bold text-slate-800">音声チェック・絞り込み再生</p>
          <p className="text-xs text-slate-500">
            カテゴリ・テーマ・ラリーで絞り込んで全音声を試聴（再生速度 {playbackRate.toFixed(2).replace(/0$/, '')}x）
          </p>
        </div>
        <span className="text-xs font-bold text-emerald-700 tabular-nums shrink-0">
          該当 {filteredEntries.length}件
        </span>
      </div>

      {/* Step 1: Primary Category Segmented Control */}
      <div className="grid grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1">
        {CATEGORY_TABS.map((tab) => {
          const active = tab.id === category;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`rounded-lg py-1.5 px-1 text-[11px] font-bold transition min-h-[36px] ${
                active
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <div>{tab.label}</div>
              <div className="text-[10px] font-medium text-slate-400 tabular-nums">
                {categoryCounts[tab.id]}
              </div>
            </button>
          );
        })}
      </div>

      {/* Step 2: Sub-category Narrowing Controls */}
      <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
        {(category === 'questions' || category === 'words' || category === 'bridges') && (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500">
              テーマ（お題）で絞り込み
            </span>
            <select
              value={themeFilter}
              onChange={(e) => setThemeFilter(e.target.value as 'all' | ThemeId)}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 min-h-[40px]"
            >
              <option value="all">すべてのテーマ（{CONVERSATION_THEMES.length}）</option>
              {CONVERSATION_THEMES.map((t, idx) => (
                <option key={t.id} value={t.id}>
                  {idx + 1}. {t.emoji} {t.title}
                </option>
              ))}
            </select>
          </label>
        )}

        {category === 'bridges' && (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500">句のパートで絞り込み</span>
            <select
              value={bridgePartFilter}
              onChange={(e) => setBridgePartFilter(e.target.value as 'all' | 'outro' | 'intro')}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 min-h-[40px]"
            >
              <option value="all">すべて（上の句＋下の句 30本）</option>
              <option value="outro">前半・上の句のみ（15本）</option>
              <option value="intro">後半・下の句のみ（15本）</option>
            </select>
          </label>
        )}

        {(category === 'questions' || category === 'words') && (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500">質問ラリー番号で絞り込み</span>
            <select
              value={rallyFilter === 'all' ? 'all' : String(rallyFilter)}
              onChange={(e) =>
                setRallyFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 min-h-[40px]"
            >
              <option value="all">すべての質問（第1〜5問）</option>
              {[1, 2, 3, 4, 5].map((num) => (
                <option key={num} value={String(num)}>
                  第{num}問のみ
                </option>
              ))}
            </select>
          </label>
        )}

        {category === 'reactions' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-bold text-slate-500">反応セットで絞り込み</span>
              <select
                value={reactionSetFilter}
                onChange={(e) => setReactionSetFilter(e.target.value as 'all' | ReactionSetId)}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 min-h-[40px]"
              >
                <option value="all">すべてのセット（6種）</option>
                {(Object.keys(REACTION_SET_LABELS) as ReactionSetId[]).map((setId) => (
                  <option key={setId} value={setId}>
                    {REACTION_SET_LABELS[setId]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-bold text-slate-500">パターン（A〜D）</span>
              <select
                value={patternFilter}
                onChange={(e) =>
                  setPatternFilter(e.target.value as 'all' | 'A' | 'B' | 'C' | 'D')
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 min-h-[40px]"
              >
                <option value="all">すべてのパターン（A〜D）</option>
                {(['A', 'B', 'C', 'D'] as const).map((letter) => (
                  <option key={letter} value={letter}>
                    パターン {letter}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>

      {/* Keyword Search Filter */}
      <div className="mt-2 relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="キーワード・IDでさらに絞り込み（例: いぬ / w_inu / なにかな）"
          aria-label="キーワードで音声を絞り込む"
          className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 min-h-[40px]"
        />
      </div>

      {/* Step 3: Narrowed Audio Selector */}
      <div className="mt-2.5">
        <label className="block text-[11px] font-bold text-slate-500 mb-1">
          再生する音声を選択（{filteredEntries.length}件中）
        </label>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          disabled={filteredEntries.length === 0}
          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-900 min-h-[44px]"
        >
          {filteredEntries.length === 0 ? (
            <option value="">一致する音声がありません</option>
          ) : (
            filteredEntries.map((entry, idx) => (
              <option key={entry.id} value={entry.id}>
                {idx + 1}. {entry.emoji ? `${entry.emoji} ` : ''}
                {entry.themeTitle ? `[${entry.themeTitle}${entry.rallyNumber ? ` Q${entry.rallyNumber}` : ''}] ` : ''}
                {entry.patternLabel ? `[${entry.reactionSetId} ${entry.patternLabel}] ` : ''}
                {entry.displayText} ({entry.id})
              </option>
            ))
          )}
        </select>
      </div>

      {/* Optional Stitch Preview Selector (Word + Reaction or Word + Selected Reaction) */}
      {category === 'words' && selectedEntry && (
        <div className="mt-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500">
              結合テスト（単体 または 反応フレーズとつなげて再生 · 間合い {reactionGapSec.toFixed(1)}秒）
            </span>
            <select
              value={stitchReactionPatternId}
              onChange={(e) => setStitchReactionPatternId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 min-h-[40px]"
            >
              <option value="none">単語のみ単体再生</option>
              {compatibleReactions.map((r) => (
                <option key={r.id} value={r.id}>
                  ＋ [{r.setId} {r.patternLabel}] {r.displaySuffix.replace(/^！\s*/, '')}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {category === 'reactions' && selectedEntry && (
        <div className="mt-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500">
              結合テスト（先頭につなぐ選択肢単語 · 間合い {reactionGapSec.toFixed(1)}秒）
            </span>
            <select
              value={stitchWordId}
              onChange={(e) => setStitchWordId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 min-h-[40px]"
            >
              <option value="none">反応フレーズのみ単体再生</option>
              {wordEntries.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.emoji} {w.displayText} [{w.themeTitle}] ＋ この反応
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {category === 'bridges' && selectedEntry && (
        <div className="mt-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500">
              {selectedEntry.bridgePart === 'outro'
                ? `結合テスト（＋ ${DEFAULT_BRIDGE_GAP_SEC.toFixed(1)}秒 後に続ける下の句）`
                : `結合テスト（${DEFAULT_BRIDGE_GAP_SEC.toFixed(1)}秒 前におく上の句）`}
            </span>
            <select
              value={stitchBridgePartnerThemeId}
              onChange={(e) => setStitchBridgePartnerThemeId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 min-h-[40px]"
            >
              <option value="none">この句のみ単体再生</option>
              {CONVERSATION_THEMES.filter((t) => t.id !== selectedEntry.themeId).map((t) => (
                <option key={t.id} value={t.id}>
                  {selectedEntry.bridgePart === 'outro'
                    ? `＋ ${t.emoji} ${t.title}の下の句：${t.bridgeIntro.text}`
                    : `${t.emoji} ${t.title}の上の句：${t.bridgeOutro.text} ＋`}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {/* Step 4: Selected Audio Details & Play/Step Controls */}
      {selectedEntry && (
        <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
          <div className="flex items-start justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700">
                  {selectedEntry.id}
                </span>
                <span className="font-mono text-[10px] text-slate-500 truncate">
                  {selectedEntry.file}
                </span>
              </div>
              <p className="font-bold text-slate-900 leading-snug">
                {selectedEntry.emoji ? `${selectedEntry.emoji} ` : ''}
                {selectedEntry.displayText}
              </p>
              {selectedEntry.ttsText !== selectedEntry.displayText && (
                <p className="mt-0.5 text-[11px] text-slate-500">
                  収録原稿: {selectedEntry.ttsText}
                </p>
              )}
            </div>
          </div>

          {playbackError && (
            <p className="mt-2 text-xs font-bold text-rose-600">{playbackError}</p>
          )}

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleStepAndPlay(-1)}
              aria-label="前の音声を再生"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 active:scale-95 transition min-h-[44px]"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>前</span>
            </button>

            {playingId === selectedEntry.id ? (
              <button
                type="button"
                onClick={stopDebugAudio}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 text-white px-4 py-2 text-xs font-bold hover:bg-rose-700 active:scale-95 transition min-h-[44px]"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>再生を停止</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void playEntry(selectedEntry)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white px-4 py-2 text-xs font-bold hover:bg-emerald-700 active:scale-95 transition min-h-[44px]"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>
                  {((category === 'words' && stitchReactionPatternId !== 'none') ||
                    (category === 'reactions' && stitchWordId !== 'none') ||
                    (category === 'bridges' && stitchBridgePartnerThemeId !== 'none'))
                    ? '結合して再生'
                    : 'この音声を再生'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleStepAndPlay(1)}
              aria-label="次の音声を再生"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 active:scale-95 transition min-h-[44px]"
            >
              <span>次</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Compact Quick-Tap List for Rapid Auditing */}
      {filteredEntries.length > 1 && (
        <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white">
          {filteredEntries.map((entry, idx) => {
            const isSelected = entry.id === selectedId;
            const isPlaying = playingId === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => {
                  setSelectedId(entry.id);
                  void playEntry(entry);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition min-h-[40px] ${
                  isSelected ? 'bg-emerald-50/90 text-emerald-950 font-bold' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">
                  <span className="text-slate-400 tabular-nums mr-1.5">{idx + 1}.</span>
                  {entry.emoji ? `${entry.emoji} ` : ''}
                  {entry.displayText}
                </span>
                <Volume2
                  className={`w-4 h-4 shrink-0 ${
                    isPlaying ? 'text-emerald-600 animate-pulse' : 'text-slate-400'
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
