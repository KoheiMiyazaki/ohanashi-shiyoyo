# 音声シームレス連結・PWA再生アーキテクチャ設計書

本ドキュメントは、「おはなししようよ！」における全355本（15テーマ）のプリレンダリング音声の資産構成、Web Audio APIを用いたゼロレイテンシ連結再生、ランダム話題ブリッジ、再生速度調整、およびオフラインPWAキャッシュ設計をまとめた技術仕様書です。

---

## 1. 音声アセット総覧（全15テーマ / 355ファイル）

すべての音声は `public/audio/` 配下に配置され、`src/data/voiceManifest.json` で一元管理されています（アプリ内では `./audio/...` の相対パスで参照し、GitHub Pages サブディレクトリ配信にも対応）。

| カテゴリ | 本数 | 合計容量 (KB) | 合計尺 (秒) | 格納ディレクトリ | 用途 |
| :--- | ---: | ---: | ---: | :--- | :--- |
| あいさつ (`intro`) | 1 | 21.7 KB | 4.4s | `public/audio/intro/` | 初回「あそぶ！」押下時の挨拶 |
| 選択肢単語 (`words`) | 225 | 927.6 KB | 179.3s | `public/audio/words/` | 15テーマ × 5問 × 3択の名詞・語彙 |
| 質問お題 (`questions`) | 75 | 1,439.9 KB | 291.3s | `public/audio/questions/` | 15テーマ × 5ラリーの問いかけ |
| リアクション (`reactions`) | 24 | 297.4 KB | 59.8s | `public/audio/reactions/` | 6種（`like/play/ride/eat/wear/greet`）× 4パターン（A〜D） |
| ブリッジ上の句 (`bridgeOutros`) | 15 | 217.2 KB | 43.8s | `public/audio/bridges/` | 各テーマ終了時の振り返り前半フレーズ |
| ブリッジ下の句 (`bridgeIntros`) | 15 | 229.4 KB | 46.3s | `public/audio/bridges/` | 次のランダムテーマへの導入後半フレーズ |
| **合計** | **355** | **3,133.1 KB (3.06 MB)** | **624.8s** | — | — |

---

## 2. Web Audio API シームレス音響エンジン (`src/audio/seamlessAudioEngine.ts`)

### 2.1 ハードウェアプリロード＆デコード無音除去
- **先読み（Preload）**：選択中テーマの全音声（`getAllAudioUrlsForTheme(currentTheme)`）に加え、ランダム移行先への即時再生のため全15本の `bridgeIntros`（`ALL_BRIDGE_INTRO_URLS`）を起動・テーマ切替時にメモリへデコード済みキャッシュします。また、ブリッジ再生開始と同時に次テーマの前半6本を先読みします。
- **ランタイムPCMトリム（`analyzeSilenceBounds`）**：
  - MP3エンコーダのプライミング遅延・末尾ゼロパディングをサンプル精度で除去し、連結時の不自然な無音を排除します。
  - しきい値：`PCM_SILENCE_THRESHOLD = 0.002`（約 `-54dB`）
  - 安全マージン：`HEAD_SAFETY_SEC = 0.008`（8ms）、`TAIL_SAFETY_SEC = 0.025`（25ms）— 語頭子音・母音アタックや語尾の余韻欠けを防止。
- **モバイルスピーカー保護オーディオグラフ**：
  `BufferSource -> GainNode -> masterGain (1.25x) -> DynamicsCompressor (threshold -5dB, ratio 4) -> AnalyserNode (fftSize 256) -> destination`

### 2.2 二音声ハードウェアクロック連結（`playStitchedPair`）
`AudioContext.currentTime` 基準で2クリップをスケジュールし、`setTimeout` によるJSメインスレッド遅延を排除しています。

1. **選択肢 ＋ リアクション結合（`playStitchedReaction`）**：
   - 構成：`[選択肢単語]` →（間合い `reactionGapSec`）→ `[反応フレーズ A〜D]`
   - デフォルト間合い：`DEFAULT_REACTION_GAP_SEC = 0.5` 秒（おとな用メニューで `0.0 〜 1.5` 秒を `0.1` 秒刻み調整可能、`localStorage` 保存）。
   - 前クリップ終端 12ms で滑らかフェードアウトし、クリップノイズを防止。
2. **ランダム話題ブリッジ結合（`playBridgePair`）**：
   - 5ラリー終了後、`pickRandomNextTheme(currentThemeId, recentThemeIds)` により直近履歴と重複しない次テーマをランダム選出（15 × 14 = **210通り** の会話展開）。
   - 構成：`[現テーマ 上の句 (bridgeOutro)]` →（固定 **`DEFAULT_BRIDGE_GAP_SEC = 0.5` 秒**）→ `[次テーマ 下の句 (bridgeIntro)]`
   - 吹き出し表示は `${fromTheme.bridgeOutro.text} ${nextTheme.bridgeIntro.text}` を連結表示し、`bridging` 中の「もういちど きく」でも同一ペアを再生します。

### 2.3 音程維持・幼児向け再生速度調整（WSOLA タイムストレッチ）
- **設定範囲**：`MIN_PLAYBACK_RATE = 0.7` 〜 `MAX_PLAYBACK_RATE = 1.5`（`0.05` 刻み、標準 `1.0x`）。
- **プリセット**：`0.75x（超ゆっくり）` / `0.85x（ゆっくり）` / `1.0x（ふつう）` / `1.25x（速め）` / `1.5x（1.5倍）`。
- **声色維持方式（`timeStretchBufferWSOLA`）**：
  - 単純な `AudioBufferSourceNode.playbackRate` 変更はピッチとフォルマントが変化してしまうため、28ms周期ハニング窓（50% COLA重畳加算＋±10msピッチ周期相関探索）の **WSOLA（Waveform Similarity Overlap-Add）** を実装。
  - トリム済みPCMのフォルマント・基本周波数（F0）を保ったまま発話時間のみを `1 / rate` 倍に伸縮した `AudioBuffer` をオンメモリ生成・キャッシュし、標準 `1.0` で再生します。
  - そのため「0.5秒の間合い」や60fpsリップシンクを厳密に保ちつつ、YouTubeやTVレコーダー同様に声色を変えずスピードのみ調整できます。
- **Web Speech フォールバック**：MP3読込失敗時も `SpeechSynthesisUtterance`（`ja-JP`）の `rate` に `playbackRate` を反映して会話を継続します。

### 2.4 60fps リップシンク出力（`getVolumeLevel`）
- `AnalyserNode.getByteTimeDomainData` からリアルタイムRMSを算出し、`min(1, rms * 4.2)` を `0..1` に正規化して返却します。
- UI側は発話フェーズ情報（`isSpeaking`）と音量の短期ホールドにより、音節間の無音瞬間でも音符アイコン（♪）がちらつかず、口周囲スプライトのみ滑らかに連動します。

---

## 3. 動作確認・デバッグツール（おとな用メニュー）

- **音声の再生スピード調整**：スライダー＋4プリセット＋現スピードでの即時サンプル再生（`localStorage` 永続化）。
- **音声チェック・絞り込み再生（`src/components/AudioDebugSection.tsx`）**：
  - カテゴリ（お題 75 / 選択肢 225 / 反応 24 / ブリッジ 30 / あいさつ 1）
  - テーマ（全15種）、ラリー番号（第1〜5問）、反応セット・パターン、ブリッジ句パート（上の句 / 下の句）、キーワード検索による段階的絞り込み。
  - 単体再生に加え、単語＋反応結合テスト、反応＋単語結合テスト、ブリッジ上の句＋0.5秒＋下の句結合テストに対応。
- **ランダムブリッジ組み合わせテスト**：任意の上の句×下の句（または🎲ランダム選択）を指定して `0.5秒` 結合試聴＋次テーマ遷移を即座にテスト可能。
- **音声結合モニター表示（`showTesterBar`）**：最後に再生された結合ID・パターン・間合い・速度を画面下部に表示し、A〜Dパターン固定テストが可能。

---

## 4. 完全オフラインPWA・GitHub Pagesデプロイ設計

- `vite.config.ts`（`vite-plugin-pwa` / `base: './'`）：
  - Workbox `cacheId: 'ohanashi-shiyouyo-v4'`、`registerType: 'autoUpdate'`、`skipWaiting: true`、`clientsClaim: true`、`cleanupOutdatedCaches: true`。
  - `globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,mp3,woff,woff2}']`（全355 MP3およびひなた先生スプライトJPGを含めプリキャッシュ、`maximumFileSizeToCacheInBytes: 5MB`）。
- `.github/workflows/deploy.yml`：`main` / `master` push時に `npm install` → `npm run build` → `actions/deploy-pages` で `./dist` を自動公開。
