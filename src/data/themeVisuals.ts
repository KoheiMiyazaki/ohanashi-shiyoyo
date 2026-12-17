import type { ThemeId } from './conversationData';

export type SceneMotif =
  | 'meadow'
  | 'road'
  | 'orchard'
  | 'picnic'
  | 'rainbow'
  | 'sakura'
  | 'garden'
  | 'ocean'
  | 'stage'
  | 'stadium'
  | 'sky'
  | 'park'
  | 'closet'
  | 'home'
  | 'sunrise';

export interface ThemeVisualConfig {
  pageBgGradient: string;
  stageSkyGradient: string;
  groundFill: string;
  groundSecondary: string;
  motif: SceneMotif;
  ambientEmojis: [string, string, string];
  tapEmojis: [string, string, string, string];
}

export const THEME_VISUALS: Record<ThemeId, ThemeVisualConfig> = {
  animals: {
    pageBgGradient: 'linear-gradient(180deg, #EFFAF3 0%, #F7FAF6 55%, #ECFDF3 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #CBEFFF 0%, #EAF9F0 68%, #D8F5DF 100%)',
    groundFill: '#86EFAC',
    groundSecondary: '#4ADE80',
    motif: 'meadow',
    ambientEmojis: ['🐾', '🦋', '🌿'],
    tapEmojis: ['🐾', '🌿', '🦋', '✨'],
  },
  vehicles: {
    pageBgGradient: 'linear-gradient(180deg, #E8F5FF 0%, #F4FAFF 55%, #E0F2FE 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #BAE6FD 0%, #E0F2FE 65%, #F0F9FF 100%)',
    groundFill: '#CBD5E1',
    groundSecondary: '#94A3B8',
    motif: 'road',
    ambientEmojis: ['☁️', '🚗', '✨'],
    tapEmojis: ['🚗', '🚌', '☁️', '⭐'],
  },
  fruits: {
    pageBgGradient: 'linear-gradient(180deg, #FFF1F3 0%, #FFF8F9 55%, #FFE4E8 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #FFE4E6 0%, #FFF1F2 65%, #FEF3C7 100%)',
    groundFill: '#FDE68A',
    groundSecondary: '#FDA4AF',
    motif: 'orchard',
    ambientEmojis: ['🍎', '🍓', '🍃'],
    tapEmojis: ['🍎', '🍇', '🍓', '✨'],
  },
  foods: {
    pageBgGradient: 'linear-gradient(180deg, #FFF8EB 0%, #FFFDF7 55%, #FEF3C7 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #FDE68A 0%, #FEF3C7 62%, #FFFBEB 100%)',
    groundFill: '#FDBA74',
    groundSecondary: '#FB923C',
    motif: 'picnic',
    ambientEmojis: ['🍙', '🍞', '✨'],
    tapEmojis: ['🍙', '🍰', '🍓', '✨'],
  },
  colors: {
    pageBgGradient: 'linear-gradient(180deg, #FDF2F8 0%, #FAF5FF 52%, #EFF6FF 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #FBCFE8 0%, #E9D5FF 52%, #DBEAFE 100%)',
    groundFill: '#DDD6FE',
    groundSecondary: '#F9A8D4',
    motif: 'rainbow',
    ambientEmojis: ['🌈', '🎨', '⭐'],
    tapEmojis: ['🌈', '🎨', '💖', '⭐'],
  },
  seasons: {
    pageBgGradient: 'linear-gradient(180deg, #FFF0F6 0%, #FFF9FB 55%, #FEF3C7 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #FBCFE8 0%, #FFE4E6 60%, #FEF9C3 100%)',
    groundFill: '#BBF7D0',
    groundSecondary: '#F9A8D4',
    motif: 'sakura',
    ambientEmojis: ['🌸', '🍁', '✨'],
    tapEmojis: ['🌸', '🌻', '🍁', '❄️'],
  },
  insects: {
    pageBgGradient: 'linear-gradient(180deg, #ECFDF5 0%, #F7FEE7 55%, #DCFCE7 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #D9F99D 0%, #ECFCCB 60%, #BBF7D0 100%)',
    groundFill: '#86EFAC',
    groundSecondary: '#4ADE80',
    motif: 'garden',
    ambientEmojis: ['🐞', '🦋', '🌼'],
    tapEmojis: ['🦋', '🐞', '🌼', '🌿'],
  },
  sea: {
    pageBgGradient: 'linear-gradient(180deg, #E0F2FE 0%, #ECFEFF 55%, #CFFAFE 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #7DD3FC 0%, #BAE6FD 55%, #A5F3FC 100%)',
    groundFill: '#38BDF8',
    groundSecondary: '#0EA5E9',
    motif: 'ocean',
    ambientEmojis: ['🫧', '🐠', '🌊'],
    tapEmojis: ['🫧', '🐬', '🐠', '⭐'],
  },
  instruments: {
    pageBgGradient: 'linear-gradient(180deg, #F5F3FF 0%, #FAF5FF 55%, #FEF9C3 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #DDD6FE 0%, #EDE9FE 60%, #FEF3C7 100%)',
    groundFill: '#C4B5FD',
    groundSecondary: '#A78BFA',
    motif: 'stage',
    ambientEmojis: ['🎵', '🎶', '✨'],
    tapEmojis: ['🎵', '🎶', '🎹', '⭐'],
  },
  sports: {
    pageBgGradient: 'linear-gradient(180deg, #FFF7ED 0%, #FFFBEB 55%, #ECFDF5 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #BAE6FD 0%, #E0F2FE 58%, #DCFCE7 100%)',
    groundFill: '#86EFAC',
    groundSecondary: '#34D399',
    motif: 'stadium',
    ambientEmojis: ['⚽', '⭐', '✨'],
    tapEmojis: ['⚽', '🏃', '⭐', '🎉'],
  },
  weather: {
    pageBgGradient: 'linear-gradient(180deg, #FEFCE8 0%, #F0F9FF 55%, #E0F2FE 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #93C5FD 0%, #DBEAFE 58%, #FEF08A 100%)',
    groundFill: '#BBF7D0',
    groundSecondary: '#86EFAC',
    motif: 'sky',
    ambientEmojis: ['☀️', '☁️', '🌈'],
    tapEmojis: ['☀️', '☁️', '🌈', '💧'],
  },
  playground: {
    pageBgGradient: 'linear-gradient(180deg, #ECFDF5 0%, #F0FDFA 55%, #CCFBF1 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #BAE6FD 0%, #CCFBF1 62%, #D1FAE5 100%)',
    groundFill: '#6EE7B7',
    groundSecondary: '#34D399',
    motif: 'park',
    ambientEmojis: ['🫧', '🛝', '🌿'],
    tapEmojis: ['🫧', '🎈', '🌿', '✨'],
  },
  clothes: {
    pageBgGradient: 'linear-gradient(180deg, #EEF2FF 0%, #F5F3FF 55%, #FCE7F3 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #E0E7FF 0%, #EEF2FF 60%, #FCE7F3 100%)',
    groundFill: '#C7D2FE',
    groundSecondary: '#FBCFE8',
    motif: 'closet',
    ambientEmojis: ['👕', '🎀', '✨'],
    tapEmojis: ['🎀', '👕', '🧦', '✨'],
  },
  family: {
    pageBgGradient: 'linear-gradient(180deg, #FFF7ED 0%, #FFFBF5 55%, #FFEDD5 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #FED7AA 0%, #FFEDD5 60%, #FEF3C7 100%)',
    groundFill: '#FDBA74',
    groundSecondary: '#FB923C',
    motif: 'home',
    ambientEmojis: ['💛', '🏠', '✨'],
    tapEmojis: ['💛', '🏠', '😊', '✨'],
  },
  greetings: {
    pageBgGradient: 'linear-gradient(180deg, #ECFDF5 0%, #FEFCE8 55%, #D1FAE5 100%)',
    stageSkyGradient: 'linear-gradient(180deg, #FDE68A 0%, #ECFDF5 62%, #A7F3D0 100%)',
    groundFill: '#6EE7B7',
    groundSecondary: '#34D399',
    motif: 'sunrise',
    ambientEmojis: ['🌅', '🌸', '✨'],
    tapEmojis: ['🙌', '🌸', '☀️', '✨'],
  },
};
