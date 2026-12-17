import voiceManifest from './voiceManifest.json';

export type ReactionJoinMode = 'clitic' | 'pause';

export type ReactionSetId = 'like' | 'play' | 'ride' | 'eat' | 'wear' | 'greet';

export type ThemeId =
  | 'animals'
  | 'vehicles'
  | 'fruits'
  | 'foods'
  | 'colors'
  | 'seasons'
  | 'insects'
  | 'sea'
  | 'instruments'
  | 'sports'
  | 'weather'
  | 'playground'
  | 'clothes'
  | 'family'
  | 'greetings';

export interface ChoiceOption {
  id: string;
  wordId: string;
  label: string;
  emoji: string;
  /** TODO: 画像差し替え用パス (例: './images/animals/inu.png') */
  imagePath?: string;
  audioUrl: string;
  accentBg: string;
  accentBorder: string;
}

export interface RallyQuestion {
  id: string;
  questionAudioUrl: string;
  questionText: string;
  reactionSetId: ReactionSetId;
  choices: [ChoiceOption, ChoiceOption, ChoiceOption];
}

export interface BridgeHalf {
  id: string;
  themeId: ThemeId;
  part: 'outro' | 'intro';
  audioUrl: string;
  text: string;
}

export interface ConversationTheme {
  id: ThemeId;
  title: string;
  emoji: string;
  /** TODO: 画像差し替え用パス (テーマ背景やアイコン用) */
  bannerImagePath?: string;
  accentColor: string;
  softSurface: string;
  bridgeOutro: BridgeHalf;
  bridgeIntro: BridgeHalf;
  rallies: RallyQuestion[];
}

export interface ReactionPattern {
  id: string;
  patternLabel: 'A' | 'B' | 'C' | 'D';
  setId: ReactionSetId;
  joinMode: ReactionJoinMode;
  audioUrl: string;
  displaySuffix: string;
}

// 相対パス基準（GitHub Pages サブディレクトリ展開・オフラインキャッシュ対応）
const AUDIO_BASE = './audio/';

const wordMap = new Map(
  voiceManifest.words.map((w) => [
    w.id,
    {
      ...w,
      audioUrl: `${AUDIO_BASE}${w.file}`,
    },
  ])
);

const questionMap = new Map(
  voiceManifest.questions.map((q) => [
    q.id,
    {
      ...q,
      audioUrl: `${AUDIO_BASE}${q.file}`,
    },
  ])
);

const bridgeOutroMap = new Map(
  voiceManifest.bridgeOutros.map((b) => [
    b.themeId as ThemeId,
    {
      ...b,
      part: 'outro' as const,
      audioUrl: `${AUDIO_BASE}${b.file}`,
    },
  ])
);

const bridgeIntroMap = new Map(
  voiceManifest.bridgeIntros.map((b) => [
    b.themeId as ThemeId,
    {
      ...b,
      part: 'intro' as const,
      audioUrl: `${AUDIO_BASE}${b.file}`,
    },
  ])
);

export const INTRO_GREETING = {
  id: voiceManifest.intro[0].id,
  audioUrl: `${AUDIO_BASE}${voiceManifest.intro[0].file}`,
  text: voiceManifest.intro[0].displayText,
};

const PATTERN_LETTERS: Record<string, 'A' | 'B' | 'C' | 'D'> = {
  a: 'A',
  b: 'B',
  c: 'C',
  d: 'D',
};

export const REACTION_PATTERNS: ReactionPattern[] = voiceManifest.reactions.map((r) => {
  const suffixLetter = r.id.split('_').pop() || 'a';
  return {
    id: r.id,
    patternLabel: PATTERN_LETTERS[suffixLetter] || 'A',
    setId: r.setId as ReactionSetId,
    joinMode: r.joinMode as ReactionJoinMode,
    audioUrl: `${AUDIO_BASE}${r.file}`,
    displaySuffix: r.displaySuffix,
  };
});

function makeChoice(
  wordId: string,
  emoji: string,
  accentBg: string,
  accentBorder: string
): ChoiceOption {
  const w = wordMap.get(wordId);
  if (!w) {
    throw new Error(`Missing word in manifest: ${wordId}`);
  }
  return {
    id: wordId,
    wordId,
    label: w.label,
    emoji,
    /* TODO: 画像差し替え用パス — 本番画像を使う場合はここにパスを設定 */
    imagePath: undefined,
    audioUrl: w.audioUrl,
    accentBg,
    accentBorder,
  };
}

function makeRally(
  questionId: string,
  reactionSetId: ReactionSetId,
  choices: [ChoiceOption, ChoiceOption, ChoiceOption]
): RallyQuestion {
  const q = questionMap.get(questionId);
  if (!q) {
    throw new Error(`Missing question in manifest: ${questionId}`);
  }
  return {
    id: q.id,
    questionAudioUrl: q.audioUrl,
    questionText: q.displayText,
    reactionSetId,
    choices,
  };
}

function getBridgeOutro(themeId: ThemeId): BridgeHalf {
  const b = bridgeOutroMap.get(themeId);
  if (!b) {
    throw new Error(`Missing bridgeOutro in manifest: ${themeId}`);
  }
  return {
    id: b.id,
    themeId,
    part: 'outro',
    audioUrl: b.audioUrl,
    text: b.displayText,
  };
}

function getBridgeIntro(themeId: ThemeId): BridgeHalf {
  const b = bridgeIntroMap.get(themeId);
  if (!b) {
    throw new Error(`Missing bridgeIntro in manifest: ${themeId}`);
  }
  return {
    id: b.id,
    themeId,
    part: 'intro',
    audioUrl: b.audioUrl,
    text: b.displayText,
  };
}

// 3カードごとに幼児が識別しやすい明快なパステルカラー枠を割り当て
const CARD_PALETTE = {
  amber: { bg: 'bg-amber-50/90 hover:bg-amber-100/80', border: 'border-amber-200' },
  sky: { bg: 'bg-sky-50/90 hover:bg-sky-100/80', border: 'border-sky-200' },
  rose: { bg: 'bg-rose-50/90 hover:bg-rose-100/80', border: 'border-rose-200' },
  emerald: { bg: 'bg-emerald-50/90 hover:bg-emerald-100/80', border: 'border-emerald-200' },
};

/**
 * 拡張性ハーネス：全15テーマ・問題・選択肢のすべての可変データをロジックから分離定義
 */
export const CONVERSATION_THEMES: ConversationTheme[] = [
  {
    id: 'animals',
    title: 'どうぶつ',
    emoji: '🐾',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#10B981',
    softSurface: '#ECFDF5',
    bridgeOutro: getBridgeOutro('animals'),
    bridgeIntro: getBridgeIntro('animals'),
    rallies: [
      makeRally('q_animals_1', 'like', [
        makeChoice('w_inu', '🐶', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_neko', '🐱', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_usagi', '🐰', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_animals_2', 'play', [
        makeChoice('w_zou', '🐘', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_kirin', '🦒', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_panda', '🐼', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_animals_3', 'play', [
        makeChoice('w_kuma', '🐻', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_koara', '🐨', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_raion', '🦁', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_animals_4', 'play', [
        makeChoice('w_pengin', '🐧', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_kaeru', '🐸', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_saru', '🐒', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_animals_5', 'like', [
        makeChoice('w_hitsuji', '🐑', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_hiyoko', '🐣', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_kame', '🐢', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
    ],
  },
  {
    id: 'vehicles',
    title: 'のりもの',
    emoji: '🚗',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#0EA5E9',
    softSurface: '#F0F9FF',
    bridgeOutro: getBridgeOutro('vehicles'),
    bridgeIntro: getBridgeIntro('vehicles'),
    rallies: [
      makeRally('q_vehicles_1', 'ride', [
        makeChoice('w_kuruma', '🚗', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_basu', '🚌', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_takushii', '🚕', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_vehicles_2', 'ride', [
        makeChoice('w_densha', '🚃', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_shinkansen', '🚅', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_kikansha', '🚂', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_vehicles_3', 'like', [
        makeChoice('w_shoubousha', '🚒', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_patokaa', '🚓', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_kyuukyuusha', '🚑', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_vehicles_4', 'ride', [
        makeChoice('w_hikouki', '✈️', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_herikoputaa', '🚁', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_fune', '🚢', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_vehicles_5', 'like', [
        makeChoice('w_torakutaa', '🚜', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_jitensha', '🚲', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_torakku', '🚚', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
    ],
  },
  {
    id: 'fruits',
    title: 'くだもの',
    emoji: '🍎',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#F43F5E',
    softSurface: '#FFF1F2',
    bridgeOutro: getBridgeOutro('fruits'),
    bridgeIntro: getBridgeIntro('fruits'),
    rallies: [
      makeRally('q_fruits_1', 'eat', [
        makeChoice('w_ringo', '🍎', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_banana', '🍌', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_ichigo', '🍓', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_fruits_2', 'eat', [
        makeChoice('w_mikan', '🍊', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_budou', '🍇', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_momo', '🍑', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_fruits_3', 'eat', [
        makeChoice('w_meron', '🍈', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_suika', '🍉', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_sakuranbo', '🍒', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_fruits_4', 'like', [
        makeChoice('w_kiui', '🥝', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_painappuru', '🍍', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_nashi', '🍐', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_fruits_5', 'eat', [
        makeChoice('w_remon', '🍋', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_mangoo', '🥭', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_buruuberii', '🫐', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
    ],
  },
  {
    id: 'foods',
    title: 'たべもの',
    emoji: '🍙',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#F59E0B',
    softSurface: '#FFFBEB',
    bridgeOutro: getBridgeOutro('foods'),
    bridgeIntro: getBridgeIntro('foods'),
    rallies: [
      makeRally('q_foods_1', 'eat', [
        makeChoice('w_onigiri', '🍙', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_karee', '🍛', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_osushi', '🍣', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_foods_2', 'eat', [
        makeChoice('w_udon', '🍲', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_raamen', '🍜', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_supageti', '🍝', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_foods_3', 'eat', [
        makeChoice('w_pan', '🍞', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_hanbaagu', '🍔', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_tamagoyaki', '🍳', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_foods_4', 'eat', [
        makeChoice('w_keeki', '🍰', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_purin', '🍮', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_aisukuriimu', '🍨', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_foods_5', 'like', [
        makeChoice('w_kukkii', '🍪', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_doonatsu', '🍩', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_poppukoon', '🍿', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
    ],
  },
  {
    id: 'colors',
    title: 'いろ',
    emoji: '🎨',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#EC4899',
    softSurface: '#FDF2F8',
    bridgeOutro: getBridgeOutro('colors'),
    bridgeIntro: getBridgeIntro('colors'),
    rallies: [
      makeRally('q_colors_1', 'like', [
        makeChoice('w_aka', '🔴', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_ao', '🔵', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_kiiro', '🟡', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_colors_2', 'like', [
        makeChoice('w_midori', '🟢', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_pinku', '🩷', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_orenji', '🟠', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_colors_3', 'like', [
        makeChoice('w_mizuiro', '🩵', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_murasaki', '🟣', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_shiro', '⚪', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_colors_4', 'like', [
        makeChoice('w_kuro', '⚫', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_chairo', '🟤', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_guree', '🩶', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_colors_5', 'like', [
        makeChoice('w_kiniro', '🌟', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_giniro', '🪙', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_nijiiro', '🌈', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
    ],
  },
  {
    id: 'seasons',
    title: 'きせつ',
    emoji: '🌸',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#F472B6',
    softSurface: '#FDF2F8',
    bridgeOutro: getBridgeOutro('seasons'),
    bridgeIntro: getBridgeIntro('seasons'),
    rallies: [
      makeRally('q_seasons_1', 'like', [
        makeChoice('w_sakura', '🌸', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_chuurippu', '🌷', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_tanpopo', '🌼', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_seasons_2', 'play', [
        makeChoice('w_himawari', '🌻', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_kakigoori', '🍧', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_hanabi', '🎆', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_seasons_3', 'like', [
        makeChoice('w_momiji', '🍁', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_donguri', '🌰', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_yakiimo', '🍠', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_seasons_4', 'play', [
        makeChoice('w_kurisumasu', '🎄', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_yukidaruma', '⛄', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_oshougatsu', '🎍', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_seasons_5', 'like', [
        makeChoice('w_koinobori', '🎏', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_tanabata', '🎋', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_ohinasama', '🎎', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
    ],
  },
  {
    id: 'insects',
    title: 'むし',
    emoji: '🐞',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#22C55E',
    softSurface: '#F0FDF4',
    bridgeOutro: getBridgeOutro('insects'),
    bridgeIntro: getBridgeIntro('insects'),
    rallies: [
      makeRally('q_insects_1', 'like', [
        makeChoice('w_choucho', '🦋', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_mitsubachi', '🐝', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_tentoumushi', '🐞', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_insects_2', 'play', [
        makeChoice('w_batta', '🦗', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_ari', '🐜', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_katatsumuri', '🐌', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_insects_3', 'like', [
        makeChoice('w_kabutomushi', '🪲', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_aomushi', '🐛', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_hotaru', '✨', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_insects_4', 'play', [
        makeChoice('w_tonbo', '🌾', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_semi', '🌳', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_suzumushi', '🎵', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_insects_5', 'like', [
        makeChoice('w_koorogi', '🍂', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_kamakiri', '🍃', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_mimizu', '🪱', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
    ],
  },
  {
    id: 'sea',
    title: 'うみのいきもの',
    emoji: '🐬',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#0284C7',
    softSurface: '#F0F9FF',
    bridgeOutro: getBridgeOutro('sea'),
    bridgeIntro: getBridgeIntro('sea'),
    rallies: [
      makeRally('q_sea_1', 'like', [
        makeChoice('w_iruka', '🐬', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_kujira', '🐳', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_same', '🦈', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_sea_2', 'like', [
        makeChoice('w_tako', '🐙', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_ika', '🦑', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_kani', '🦀', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_sea_3', 'play', [
        makeChoice('w_osakana', '🐟', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_kumanomi', '🐠', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_fugu', '🐡', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_sea_4', 'like', [
        makeChoice('w_kurage', '🪼', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_azarashi', '🦭', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_ebi', '🦐', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_sea_5', 'like', [
        makeChoice('w_kaigara', '🐚', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_hitode', '⭐', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_sango', '🪸', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
    ],
  },
  {
    id: 'instruments',
    title: 'がっき',
    emoji: '🎹',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#8B5CF6',
    softSurface: '#F5F3FF',
    bridgeOutro: getBridgeOutro('instruments'),
    bridgeIntro: getBridgeIntro('instruments'),
    rallies: [
      makeRally('q_instruments_1', 'play', [
        makeChoice('w_piano', '🎹', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_rappa', '🎺', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_taiko', '🥁', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_instruments_2', 'play', [
        makeChoice('w_marakasu', '🪇', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_suzu', '🔔', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_wadaiko', '🪘', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_instruments_3', 'play', [
        makeChoice('w_gitaa', '🎸', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_baiorin', '🎻', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_fue', '🪈', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_instruments_4', 'play', [
        makeChoice('w_sakkusu', '🎷', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_akoodeion', '🪗', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_toraianguru', '🔺', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_instruments_5', 'like', [
        makeChoice('w_maiku', '🎤', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_uta', '🎵', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_ongaku', '🎶', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
    ],
  },
  {
    id: 'sports',
    title: 'すぽーつ',
    emoji: '⚽',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#EA580C',
    softSurface: '#FFF7ED',
    bridgeOutro: getBridgeOutro('sports'),
    bridgeIntro: getBridgeIntro('sports'),
    rallies: [
      makeRally('q_sports_1', 'play', [
        makeChoice('w_sakkaa', '⚽', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_yakyuu', '⚾', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_basuketto', '🏀', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_sports_2', 'play', [
        makeChoice('w_tenisu', '🎾', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_bareebooru', '🏐', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_takkyuu', '🏓', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_sports_3', 'play', [
        makeChoice('w_kakekko', '🏃', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_suiei', '🏊', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_taisou', '🤸', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_sports_4', 'play', [
        makeChoice('w_sukeeto', '⛸️', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_sukii', '🎿', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_saafin', '🏄', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_sports_5', 'like', [
        makeChoice('w_booringu', '🎳', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_gorufu', '⛳', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_kinmedaru', '🥇', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
    ],
  },
  {
    id: 'weather',
    title: 'おてんき',
    emoji: '☀️',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#EAB308',
    softSurface: '#FEFCE8',
    bridgeOutro: getBridgeOutro('weather'),
    bridgeIntro: getBridgeIntro('weather'),
    rallies: [
      makeRally('q_weather_1', 'like', [
        makeChoice('w_hare', '☀️', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_kumori', '☁️', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_ame', '☔', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_weather_2', 'like', [
        makeChoice('w_niji', '🌈', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_ohisama', '🌞', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_kaze', '🍃', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_weather_3', 'play', [
        makeChoice('w_yuki', '❄️', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_yukiasobi', '☃️', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_mizutamari', '💧', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_weather_4', 'like', [
        makeChoice('w_otsukisama', '🌙', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_ohoshisama', '⭐', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_nagareboshi', '🌠', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_weather_5', 'like', [
        makeChoice('w_asayake', '🌅', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_yuuyake', '🌇', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_kaminari', '⚡', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
    ],
  },
  {
    id: 'playground',
    title: 'こうえんのゆうぐ',
    emoji: '🛝',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#14B8A6',
    softSurface: '#F0FDFA',
    bridgeOutro: getBridgeOutro('playground'),
    bridgeIntro: getBridgeIntro('playground'),
    rallies: [
      makeRally('q_playground_1', 'play', [
        makeChoice('w_suberidai', '🛝', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_sunaba', '🏖️', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_shabondama', '🫧', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_playground_2', 'play', [
        makeChoice('w_jangurujimu', '🪜', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_shiisoo', '⚖️', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_noboribou', '🧗', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_playground_3', 'play', [
        makeChoice('w_fuusen', '🎈', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_takoage', '🪁', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_booru', '⚽', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_playground_4', 'ride', [
        makeChoice('w_sanrinsha', '🚲', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_kikkuboodo', '🛹', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_meriigoorando', '🎠', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_playground_5', 'play', [
        makeChoice('w_onigokko', '🏃', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_kakurenbo', '🙈', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_mizuasobi', '💦', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
    ],
  },
  {
    id: 'clothes',
    title: 'ふく',
    emoji: '👕',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#6366F1',
    softSurface: '#EEF2FF',
    bridgeOutro: getBridgeOutro('clothes'),
    bridgeIntro: getBridgeIntro('clothes'),
    rallies: [
      makeRally('q_clothes_1', 'wear', [
        makeChoice('w_tiishatsu', '👕', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_zubon', '👖', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_wanpiisu', '👗', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_clothes_2', 'wear', [
        makeChoice('w_boushi', '🧢', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_ribon', '🎀', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_megane', '👓', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_clothes_3', 'wear', [
        makeChoice('w_kutsu', '👟', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_kutsushita', '🧦', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_nagagutsu', '🥾', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_clothes_4', 'wear', [
        makeChoice('w_kooto', '🧥', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_mafuraa', '🧣', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_tebukuro', '🧤', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_clothes_5', 'wear', [
        makeChoice('w_pajama', '👚', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_mizugi', '🩱', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_kimono', '👘', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
    ],
  },
  {
    id: 'family',
    title: 'かぞく',
    emoji: '👨‍👩‍👧',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#F97316',
    softSurface: '#FFF7ED',
    bridgeOutro: getBridgeOutro('family'),
    bridgeIntro: getBridgeIntro('family'),
    rallies: [
      makeRally('q_family_1', 'like', [
        makeChoice('w_mama', '👩', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_papa', '👨', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_akachan', '👶', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_family_2', 'play', [
        makeChoice('w_ojiichan', '👴', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_obaachan', '👵', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_kazoku', '👨‍👩‍👧', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_family_3', 'play', [
        makeChoice('w_oniichan', '👦', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_oneechan', '👧', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_futago', '👯', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
      ]),
      makeRally('q_family_4', 'play', [
        makeChoice('w_sensei', '👩‍🏫', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_otomodachi', '🧑‍🤝‍🧑', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_oishasan', '👨‍⚕️', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_family_5', 'like', [
        makeChoice('w_gyuu', '🫂', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_egao', '😊', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_purezento', '🎁', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
    ],
  },
  {
    id: 'greetings',
    title: 'あいさつ',
    emoji: '🙋',
    /* TODO: 画像差し替え用パス */
    bannerImagePath: undefined,
    accentColor: '#10B981',
    softSurface: '#ECFDF5',
    bridgeOutro: getBridgeOutro('greetings'),
    bridgeIntro: getBridgeIntro('greetings'),
    rallies: [
      makeRally('q_greetings_1', 'greet', [
        makeChoice('w_ohayou', '🌞', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_konnichiwa', '🙋', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_konbanwa', '🌙', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
      makeRally('q_greetings_2', 'greet', [
        makeChoice('w_arigatou', '💐', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_gomennasai', '🙇', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_iiyo', '🙆', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
      ]),
      makeRally('q_greetings_3', 'greet', [
        makeChoice('w_itadakimasu', '🙏', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_gochisousama', '🍽️', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
        makeChoice('w_oishii', '😋', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_greetings_4', 'greet', [
        makeChoice('w_ittekimasu', '👋', CARD_PALETTE.amber.bg, CARD_PALETTE.amber.border),
        makeChoice('w_tadaima', '🏠', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_okaeri', '🤗', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
      ]),
      makeRally('q_greetings_5', 'greet', [
        makeChoice('w_baibai', '🖐️', CARD_PALETTE.rose.bg, CARD_PALETTE.rose.border),
        makeChoice('w_matane', '🤝', CARD_PALETTE.emerald.bg, CARD_PALETTE.emerald.border),
        makeChoice('w_oyasumi', '😴', CARD_PALETTE.sky.bg, CARD_PALETTE.sky.border),
      ]),
    ],
  },
];

export const ALL_BRIDGE_INTRO_URLS: string[] = CONVERSATION_THEMES.map(
  (t) => t.bridgeIntro.audioUrl
);

export function pickRandomNextTheme(
  currentThemeId: ThemeId,
  recentThemeIds: ThemeId[] = []
): ConversationTheme {
  const nonCurrent = CONVERSATION_THEMES.filter((t) => t.id !== currentThemeId);
  const recentSet = new Set(recentThemeIds.slice(-3));
  const freshPool = nonCurrent.filter((t) => !recentSet.has(t.id));
  const pool = freshPool.length > 0 ? freshPool : nonCurrent;
  return pool[Math.floor(Math.random() * pool.length)] ?? CONVERSATION_THEMES[0];
}

export function getAllAudioUrlsForTheme(theme: ConversationTheme): string[] {
  const urls = new Set<string>();
  urls.add(INTRO_GREETING.audioUrl);
  urls.add(theme.bridgeOutro.audioUrl);
  urls.add(theme.bridgeIntro.audioUrl);
  for (const rally of theme.rallies) {
    urls.add(rally.questionAudioUrl);
    for (const c of rally.choices) {
      urls.add(c.audioUrl);
    }
    for (const r of REACTION_PATTERNS) {
      if (r.setId === rally.reactionSetId) {
        urls.add(r.audioUrl);
      }
    }
  }
  return Array.from(urls);
}

export type AudioDebugCategory = 'questions' | 'words' | 'reactions' | 'bridges' | 'intro';

export interface AudioDebugEntry {
  id: string;
  category: AudioDebugCategory;
  file: string;
  audioUrl: string;
  displayText: string;
  ttsText: string;
  themeId?: ThemeId;
  themeTitle?: string;
  themeEmoji?: string;
  rallyNumber?: number;
  reactionSetId?: ReactionSetId;
  patternLabel?: 'A' | 'B' | 'C' | 'D';
  bridgePart?: 'outro' | 'intro';
  emoji?: string;
}

const rawTtsMap = new Map<string, { ttsText: string; file: string }>();
for (const x of [
  ...voiceManifest.intro,
  ...voiceManifest.questions,
  ...voiceManifest.words,
  ...voiceManifest.reactions,
  ...voiceManifest.bridgeOutros,
  ...voiceManifest.bridgeIntros,
]) {
  rawTtsMap.set(x.id, { ttsText: x.ttsText, file: x.file });
}

export function getAudioDebugEntries(): AudioDebugEntry[] {
  const entries: AudioDebugEntry[] = [];

  // 1. Intro
  const introMeta = rawTtsMap.get(INTRO_GREETING.id);
  entries.push({
    id: INTRO_GREETING.id,
    category: 'intro',
    file: introMeta?.file ?? 'intro/intro_welcome.mp3',
    audioUrl: INTRO_GREETING.audioUrl,
    displayText: INTRO_GREETING.text,
    ttsText: introMeta?.ttsText ?? INTRO_GREETING.text,
    emoji: '👋',
  });

  // 2. Questions, Words, Bridge Outros/Intros grouped by Theme & Rally order
  for (const theme of CONVERSATION_THEMES) {
    theme.rallies.forEach((rally, rIdx) => {
      const rallyNumber = rIdx + 1;
      const qMeta = rawTtsMap.get(rally.id);
      entries.push({
        id: rally.id,
        category: 'questions',
        file: qMeta?.file ?? `questions/${rally.id}.mp3`,
        audioUrl: rally.questionAudioUrl,
        displayText: rally.questionText,
        ttsText: qMeta?.ttsText ?? rally.questionText,
        themeId: theme.id,
        themeTitle: theme.title,
        themeEmoji: theme.emoji,
        rallyNumber,
        reactionSetId: rally.reactionSetId,
        emoji: theme.emoji,
      });

      for (const choice of rally.choices) {
        const wMeta = rawTtsMap.get(choice.wordId);
        entries.push({
          id: choice.wordId,
          category: 'words',
          file: wMeta?.file ?? `words/${choice.wordId}.mp3`,
          audioUrl: choice.audioUrl,
          displayText: choice.label,
          ttsText: wMeta?.ttsText ?? choice.label,
          themeId: theme.id,
          themeTitle: theme.title,
          themeEmoji: theme.emoji,
          rallyNumber,
          reactionSetId: rally.reactionSetId,
          emoji: choice.emoji,
        });
      }
    });

    const outroMeta = rawTtsMap.get(theme.bridgeOutro.id);
    entries.push({
      id: theme.bridgeOutro.id,
      category: 'bridges',
      file: outroMeta?.file ?? `bridges/${theme.bridgeOutro.id}.mp3`,
      audioUrl: theme.bridgeOutro.audioUrl,
      displayText: `[上の句] ${theme.bridgeOutro.text}`,
      ttsText: outroMeta?.ttsText ?? theme.bridgeOutro.text,
      themeId: theme.id,
      themeTitle: theme.title,
      themeEmoji: theme.emoji,
      bridgePart: 'outro',
      emoji: theme.emoji,
    });

    const introMeta = rawTtsMap.get(theme.bridgeIntro.id);
    entries.push({
      id: theme.bridgeIntro.id,
      category: 'bridges',
      file: introMeta?.file ?? `bridges/${theme.bridgeIntro.id}.mp3`,
      audioUrl: theme.bridgeIntro.audioUrl,
      displayText: `[下の句] ${theme.bridgeIntro.text}`,
      ttsText: introMeta?.ttsText ?? theme.bridgeIntro.text,
      themeId: theme.id,
      themeTitle: theme.title,
      themeEmoji: theme.emoji,
      bridgePart: 'intro',
      emoji: theme.emoji,
    });
  }

  // 3. Reactions
  for (const r of REACTION_PATTERNS) {
    const rMeta = rawTtsMap.get(r.id);
    entries.push({
      id: r.id,
      category: 'reactions',
      file: rMeta?.file ?? `reactions/${r.id}.mp3`,
      audioUrl: r.audioUrl,
      displayText: r.displaySuffix.replace(/^！\s*/, ''),
      ttsText: rMeta?.ttsText ?? r.displaySuffix,
      reactionSetId: r.setId,
      patternLabel: r.patternLabel,
      emoji: '💬',
    });
  }

  return entries;
}

