# ひなた先生 ペルソナ・音声生成ガイド（定量仕様書）

本ドキュメントは、1〜3歳児向け対話型PWAアプリ「おはなししようよ！」に登場する保育士キャラクター **「ひなた先生」** のキャラクター設定、音声生成パラメータ、日本語発音・アクセント制御、品質保証（QA）基準を定義した仕様書です。

---

## 1. キャラクターペルソナ設定

| 項目 | 定義 |
| :--- | :--- |
| 名前 | ひなた先生 |
| 役割 | 1〜3歳の幼児に優しく話しかける日本の保育園の先生 |
| 性格・トーン | 温かく、明るく、笑顔で子どもと目線を合わせて語りかける雰囲気 |
| 話し方 | 東京標準語（共通語アクセント）。語尾を極端に歌い上げず、かつロボット風（カタコト）にならない自然な抑揚 |
| 禁止表現 | 甲高いアニメ裏声（ファルセット）、低い男性風の声、英語訛り、語尾の途切れ、指示外の前置き・あいさつ・言い換え |

### ビジュアル仕様（スプライト連携）
- スプライトシート：`public/assets/aistudio/shared_image_d234d0bc.jpg`（1344×756px / 5列×2行・10ポーズ）
- 状態別ポーズ割り当て（`src/components/TeacherCharacter.tsx`）：
  - `idle`（待機）：1行目1列（優しい正面の笑顔）
  - `asking`（質問・あいさつ）：2行目4列（指をさしてやさしく問いかけるポーズ）
  - `celebrating`（選択後の反応）：1行目2列（目を閉じて拍手する満面の笑顔）
  - `bridging`（次のテーマへ移行）：1行目5列（手を振って次の話題へ誘うポーズ）
- 口パク（リップシンク）：Web Audio `AnalyserNode` の音量レベル（`0..1`）に応じて、スプライト上の口の周囲（フェザーマスク `rx=22, ry=14`）のみを **閉じ口 / 小 / 中 / 大** の4スプライトで切り替える（`opacity`切替によるゼロフリッカー描画）。

---

## 2. 音声モデル・定量音響プロファイル

`scripts/generate_audio.mjs` における生成条件および実測済み「ひなた先生」音声の定量範囲は以下の通りです。

### TTSモデル・エンコード仕様
- **モデル / API**：`gemini-4-live`（`v1beta` / `Modality.AUDIO`）
- **プリセットボイス**：`ja-jp-assistant-7`
- **収録サンプリング**：24kHz / 16bit PCM（モノラル）
- **後処理フィルタチェーン（`ffmpeg`）**：
  1. 無音トリム：`silenceremove=start_periods=1:start_duration=0:start_threshold=-48dB`（前後両方。語頭の軟らかな母音「い」や語尾モーラが削れないよう `-48dB` に緩和）
  2. ローカット＆笑顔の明瞭度補正：`highpass=f=90,equalizer=f=3200:t=q:w=1.2:g=1.8`
  3. 発話区間RMS正規化：目標 `activeRms = 0.21`（ゲインクランプ `0.6x 〜 3.5x`）
  4. リミッター・フェード・末尾余白：`alimiter=limit=0.89:attack=2:release=40,afade=t=in:st=0:d=0.004,afade=t=out:st=(dur-0.004):d=0.008,apad=pad_dur=0.020`
  5. 最終エンコード：MP3 `40kbps` / `24kHz` / `mono`

### 定量基準値（実測プロファイル）
| 指標 | 基準レンジ / 目標値 | 代表クリップ実測例 |
| :--- | :--- | :--- |
| 基本周波数 `medianF0` | **250 Hz 〜 385 Hz**（中心 ~300–350 Hz） | `intro_welcome`: `272.7 Hz`, `q_foods_3`: `315.8 Hz`, `b_intro_animals`: `338.0 Hz` |
| 有声区間実効音量 `activeRms` | **0.20 〜 0.23**（目標 `0.21`） | `q_vehicles_2`: `0.223`, `w_inu`: `0.227`, `b_outro_colors`: `0.221` |
| 全体RMS `rms` | **>= 0.08**（通常 `0.17 〜 0.22`） | `w_iruka`: `0.205`, `r_like_a`: `0.198` |
| 末尾15ms最大振幅 `last15Max` | **<= 0.32**（急峻な語尾途切れ防止） | `words` / `bridges` ともに検証 |
| カテゴリ別再生時間 | 単語 `0.38〜2.1s` / 質問 `1.8〜7.5s` / 反応 `0.9〜4.2s` / ブリッジ `1.8〜5.5s` | — |

---

## 3. 原稿表記・発音制御ルール（カタコト／誤読対策）

1. **漢字・カタカナ誤読のひらがな化（`ttsText` と `displayText` の分離）**
   - 画面表示（`displayText`）と録音原稿（`ttsText`）を `src/data/voiceManifest.json` で分離管理する。
   - 漢字の読み揺れやアクセント崩れが起きやすい語は、`ttsText` 側を純ひらがな（または長音・読点付き）にして発音を固定する。
     - 例：「今日」→ `きょうの`（「こんの」誤読防止）
     - 例：「雪」→ `ゆき、`（「行き」とのアクセント混同防止 + 東京標準語 尾高型 `ゆ↗き` 指定）
     - 例：「三輪車」→ `さんりんしゃ、`（「みんりんしゃ」防止）
     - 例：「色んな色」→ `いろんな いろの`（「いろんないろんな」防止）
     - 例：「ボーリング」→ `ボウリング、`（英語 boring 回避）
2. **プロンプトの日本語統一**
   - 単語（`words`）およびブリッジ（`bridges`）はシステム・ユーザープロンプトともに日本語で指示し、300Hz前後の落ち着いた東京標準語の保育士トーンを指定する。
   - 助詞連結型リアクション（`reactions` / `joinMode: "clitic"`）は先頭助詞（「が」「を」「と」「に」）の脱落を防ぐ専用プロンプトを付与する。
3. **ピンポイント発音ヒント（`WORD_PRONUNCIATION_HINTS`）**
   - 過去不具合が出た語彙（`w_iruka`, `w_booringu`, `w_yuki`, `w_kaminari`, `w_jangurujimu`, `w_noboribou`, `w_sanrinsha`, `w_onigokko`, `w_wanpiisu`, `w_gochisousama`, `b_intro_animals`, `b_outro_colors`）は、個別の東京アクセント・語尾完遂ヒントを付与する。

---

## 4. 自動品質検査（`--verify-speaker`）ワークフロー

音声生成時は以下の2段階自動QAを通過したもののみを採用します。

1. **音響メトリクス検査**：サイズ `> 1500B`、再生時間レンジ、`rms >= 0.08`、`medianF0 ∈ [250, 385] Hz`（単語）、`last15Max <= 0.32`（単語・ブリッジの語尾切れ検知）。
2. **ブラインド文字起こし＆音質検査（`gemini-3.5-flash-lite`）**：
   - 正解テキストを伏せた状態で音声をひらがな書き起こしさせ、期待値（または `EXPECTED_KANA_PATTERNS`）と完全一致すること。
   - `cutOffStart === false` かつ `cutOffEnd === false`。
   - `voiceTone === "natural_warm_female"`（`robotic_katakoto` / `male_deep` / `chanted_weird` / `squeaky_strained` は自動リジェクト＆再生成）。
   - アクセント指定語（`WORD_ACCENT_RULES`：`w_yuki`, `w_kaminari`, `w_noboribou`）はピッチ型を個別検証。

### 再生成コマンド例
```bash
# 特定IDのみひなた先生QA付きで再生成
node scripts/generate_audio.mjs --force --verify-speaker --concurrency=2 --filter=b_intro_animals,b_outro_colors

# 不足分のみ補完生成
node scripts/generate_audio.mjs --concurrency=4
```
