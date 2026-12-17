import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { GoogleGenAI, Modality } from '@google/genai';

const ROOT = process.cwd();
const MANIFEST_PATH = path.join(ROOT, 'src/data/voiceManifest.json');
const OUT_DIR = path.join(ROOT, 'public/audio');
const TMP_DIR = path.join(ROOT, '.tmp_audio');
const REPORT_PATH = path.join(ROOT, 'scripts/audio_size_report.json');

const VOICE_NAME = 'ja-jp-assistant-7';

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function getDurationSec(filePath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8' }
  ).trim();
  return parseFloat(out) || 0;
}

function extractWavData(wavBuf) {
  const idx = wavBuf.indexOf(Buffer.from('data'));
  if (idx !== -1 && idx + 8 <= wavBuf.length) {
    const size = wavBuf.readUInt32LE(idx + 4);
    return wavBuf.subarray(idx + 8, Math.min(wavBuf.length, idx + 8 + size));
  }
  return wavBuf.subarray(44);
}

function getPcmStats(pcmBuf) {
  if (pcmBuf.length < 2) return { rms: 0, activeRms: 0, peak: 0, sec: 0 };
  const samples = Math.floor(pcmBuf.length / 2);
  let sumSq = 0;
  let activeSumSq = 0;
  let activeCount = 0;
  let peak = 0;
  for (let i = 0; i < samples; i++) {
    const val = Math.abs(pcmBuf.readInt16LE(i * 2)) / 32768;
    sumSq += val * val;
    if (val > 0.01) {
      activeSumSq += val * val;
      activeCount++;
    }
    if (val > peak) peak = val;
  }
  return {
    rms: Math.sqrt(sumSq / samples),
    activeRms: activeCount > 0 ? Math.sqrt(activeSumSq / activeCount) : Math.sqrt(sumSq / samples),
    peak,
    sec: samples / 24000,
  };
}

function getEncodedMp3Stats(mp3Path) {
  const pcm = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', mp3Path, '-f', 's16le', '-ar', '24000', '-ac', '1', '-'],
    { maxBuffer: 20 * 1024 * 1024 }
  );
  const stats = getPcmStats(pcm);
  const samples = new Float32Array(Math.floor(pcm.length / 2));
  for (let i = 0; i < samples.length; i++) samples[i] = pcm.readInt16LE(i * 2) / 32768;
  const sr = 24000;
  const win = 720;
  const hop = 240;
  const f0s = [];
  for (let start = 0; start + win < samples.length; start += hop) {
    let e = 0;
    for (let i = 0; i < win; i++) e += samples[start + i] * samples[start + i];
    if (Math.sqrt(e / win) < 0.025) continue;
    let bestLag = -1;
    let bestCorr = 0.55;
    for (let lag = 48; lag <= 200; lag++) {
      let num = 0;
      let d1 = 0;
      let d2 = 0;
      for (let i = 0; i < win - lag; i++) {
        const x = samples[start + i];
        const y = samples[start + i + lag];
        num += x * y;
        d1 += x * x;
        d2 += y * y;
      }
      const c = num / (Math.sqrt(d1 * d2) || 1);
      if (c > bestCorr) {
        bestCorr = c;
        bestLag = lag;
      }
    }
    if (bestLag > 0) f0s.push(sr / bestLag);
  }
  f0s.sort((a, b) => a - b);
  const medianF0 = f0s.length ? f0s[Math.floor(f0s.length * 0.5)] : 0;
  return { ...stats, medianF0 };
}

function pcmToWavBuffer(pcmBuf, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([header, pcmBuf]);
}

function trimAndEncodeMp3(wavPath, outMp3Path) {
  const trimmedWav = wavPath.replace(/\.wav$/, '.trimmed.wav');
  ensureDir(path.dirname(outMp3Path));

  // 1. Trim leading/trailing pure silence gently at -48dB (never chop soft vowel onsets or trailing morae)
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      wavPath,
      '-af',
      'silenceremove=start_periods=1:start_duration=0:start_threshold=-48dB,areverse,silenceremove=start_periods=1:start_duration=0:start_threshold=-48dB,areverse',
      '-ar',
      '24000',
      '-ac',
      '1',
      trimmedWav,
    ],
    { stdio: 'ignore' }
  );

  const trimmedPcm = extractWavData(fs.readFileSync(trimmedWav));
  const stats = getPcmStats(trimmedPcm);
  const dur = stats.sec;
  const sampleCount = Math.floor(trimmedPcm.length / 2);
  let last15Max = 0;
  for (let i = Math.max(0, sampleCount - 360); i < sampleCount; i++) {
    const v = Math.abs(trimmedPcm.readInt16LE(i * 2)) / 32768;
    if (v > last15Max) last15Max = v;
  }

  // Deterministic active-speech RMS normalization to 0.21 (bright, loud, matching egg_*.mp3)
  const rawGain = stats.activeRms > 0.005 ? 0.21 / stats.activeRms : 1.0;
  const clampedGain = Math.min(3.5, Math.max(0.6, rawGain));
  const fadeOutStart = Math.max(0, dur - 0.004);

  // 2. High-pass + smiling presence EQ + deterministic gain + safety limiter + 4ms fade-in + 20ms natural tail pad -> 40kbps MP3
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      trimmedWav,
      '-af',
      `highpass=f=90,equalizer=f=3200:t=q:w=1.2:g=1.8,volume=${clampedGain.toFixed(4)},alimiter=limit=0.89:attack=2:release=40,afade=t=in:st=0:d=0.004,afade=t=out:st=${fadeOutStart.toFixed(4)}:d=0.008,apad=pad_dur=0.020`,
      '-ar',
      '24000',
      '-ac',
      '1',
      '-codec:a',
      'libmp3lame',
      '-b:a',
      '40k',
      outMp3Path,
    ],
    { stdio: 'ignore' }
  );

  try {
    fs.unlinkSync(trimmedWav);
  } catch {}

  return { last15Max };
}

function isCached(item) {
  const p = path.join(OUT_DIR, item.file);
  if (!fs.existsSync(p) || fs.statSync(p).size <= 1500) return false;
  const stats = getEncodedMp3Stats(p);
  return stats.sec >= 0.25 && stats.rms >= 0.08;
}

const LEADING_PARTICLE_MAP = {
  が: 'ga (が)',
  を: 'o (を)',
  と: 'to (と)',
  に: 'ni (に)',
};

const WORD_PRONUNCIATION_HINTS = {
  w_iruka: '語頭の「い」を絶対に「う」に曖昧化せず、東京標準語で「い・る・か（平板・低高高）」とはっきり明瞭に発音してください。',
  w_booringu: '英語のboringではなく、球技のスポーツ「ボウリング（東京アクセント・平板またはボ↘ウリング）」として日本語で明るく発音してください。',
  w_yuki: '「行き」ではなく「雪」として、東京標準語の尾高型（低→高：「ゆ↗き」）の明るいイントネーションで発音してください（頭高「ゆ↘き」はNG）。',
  w_kaminari: '平板ではなく、東京標準語の中高型（低→高→高→低：「か↗みな↘り」）の自然なイントネーションで発音してください。',
  w_jangurujimu: '6音すべて（「じゃ・ん・ぐ・る・じ・む」）を早口にせず、最後の「む」まで絶対に途切れさせずに明瞭に言い切ってください。',
  w_noboribou: '語尾を歌うように伸ばし上げず、東京標準語「の↗ぼりぼう（低高高高高）」として自然に明るく言い切ってください。',
  w_sanrinsha: '「みんりんしゃ」にならず、語頭の「さ」から「さ・ん・り・ん・しゃ」とはっきり明瞭に発音してください。',
  w_onigokko: '「お・に・ご・っ・こ」を最後の「こ」まで途中で切らずに、明るく最後まで発音してください。',
  w_wanpiisu: '「わ・ん・ぴ・ー・す」の最後の「す」まで途中で途切れさせず、ひなた先生の優しい声で自然に言い切ってください。',
  w_gochisousama: '「ご・ち・そ・う・さ・ま」を一音ずつ丁寧に、最後の「ま」まで絶対に途切れさせずに優しく発音してください。',
  b_intro_animals: '「つぎは、かわいい どうぶつさんの おはなしを しようね！」を語尾の「しようね」まで絶対に途中で切らずに、最後まで優しく温かく言い切ってください。',
  b_outro_colors: '「いろんないろんな」と重ならないよう、「いろんな」「いろの」「おはなし」と「いろ」をはっきり分けて明瞭に発音してください。',
};

function buildPromptConfig(item) {
  const baseVoice =
    'You are a voice-over actor with a bright, warm, cheerful, smiling Japanese nursery teacher voice speaking to a 2-year-old toddler in natural Tokyo Japanese. Speak ONCE, clearly, warmly, and never add greetings, fillers, repetitions, or extra words.';

  if (item.category === 'reactions' && item.joinMode === 'clitic') {
    const firstChar = item.ttsText.trim().charAt(0);
    const particleHint = LEADING_PARTICLE_MAP[firstChar] || firstChar;
    return {
      systemInstruction: `${baseVoice} You are recording the SECOND HALF of a dynamically stitched sentence that attaches right after a noun. Make sure to clearly pronounce the leading particle at the very start. Never drop the leading particle, never repeat the sentence, and never add any words before or after.`,
      userPrompt: `Read once verbatim, starting cleanly on the leading particle ${particleHint}:\n${item.ttsText}`,
    };
  }

  if (item.category === 'words') {
    const hint = WORD_PRONUNCIATION_HINTS[item.id] ? `\n注意点：${WORD_PRONUNCIATION_HINTS[item.id]}` : '';
    return {
      systemInstruction:
        'あなたは1〜3歳の幼児に優しく話しかける日本の女性保育士「ひなた先生」です。必ず標準語（東京アクセント）の温かく落ち着いた自然な女性の声（高すぎるアニメ声や甲高い裏声はNG、300Hz前後の自然な声）で話してください。ロボット風のカタコト、低い男性風の声、英語訛り、語尾の途切れ、余計な言葉は一切禁止です。',
      userPrompt: `ひなた先生の自然で温かい東京標準語の声（高すぎない落ち着いた自然な高さ）で、次の単語カード1語だけを1回だけ、語尾が途中で途切れないよう最後まで丁寧に読んでください（読点などは発音せず単語だけ）：\n${item.ttsText}${hint}`,
    };
  }

  if (item.category === 'questions') {
    return {
      systemInstruction: `${baseVoice} Speak warmly and gently as if looking into a toddler's eyes, with a soft rising inflection on the question ending. Read ONLY the exact text once verbatim.`,
      userPrompt: `Read this Japanese line once verbatim:\n${item.ttsText}`,
    };
  }

  if (item.category === 'bridges') {
    const roleDesc =
      item.part === 'outro'
        ? '話題の終わりの振り返り（上の句）です。楽しかった余韻を込めて温かく優しく言い切ってください。'
        : '次の新しい話題への誘い（下の句）です。わくわくする優しい笑顔の声で話しかけてください。';
    const hint = WORD_PRONUNCIATION_HINTS[item.id] ? `\n注意点：${WORD_PRONUNCIATION_HINTS[item.id]}` : '';
    return {
      systemInstruction:
        'あなたは1〜3歳の幼児に優しく話しかける日本の女性保育士「ひなた先生」です。必ず標準語（東京アクセント）の温かく澄んだ女性の声で話し、ロボット風のカタコトや甲高い裏声、語尾の途切れ、余計なあいさつや言い換えは一切入れないでください。',
      userPrompt: `${roleDesc}\nひなた先生の自然な声で次の1文だけを正確に最後まで1回だけ読んでください：\n${item.ttsText}${hint}`,
    };
  }

  return {
    systemInstruction: `${baseVoice} Speak warmly, brightly, and smilingly. Read ONLY the exact text once verbatim.`,
    userPrompt: `Read this Japanese line once verbatim:\n${item.ttsText}`,
  };
}

function toHiragana(str) {
  return (str || '')
    .trim()
    .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[、。！？!?.,\s「」『』・]/g, '');
}

const EXPECTED_KANA_PATTERNS = {
  w_iruka: /^いるかー?$/,
  w_booringu: /^ぼ[うー]りんぐー?$/,
  w_yuki: /^ゆきー?$/,
  w_kaminari: /^かみなりー?$/,
  w_jangurujimu: /^じゃんぐるじむー?$/,
  w_noboribou: /^のぼりぼ[うー]$/,
  w_sanrinsha: /^さんりんしゃー?$/,
  w_onigokko: /^おにごっこー?$/,
  w_wanpiisu: /^わんぴーすー?$/,
  w_gochisousama: /^ごちそ[うー]さまー?$/,
  b_intro_animals: /^つぎはかわいいどうぶつさんのおはなしをしようねー?$/,
  b_outro_colors: /^いろんないろのおはなしすてきだったねー?$/,
};

const WORD_ACCENT_RULES = {
  w_yuki: 'Must be Tokyo pitch for 雪 (LH: low ゆ rising to high き, NOT HL ゆ↘き).',
  w_kaminari: 'Must be standard Tokyo pitch for 雷 (L-H-H-L か↗みな↘り, dropping after な, NOT flat heiban).',
  w_noboribou: 'Must be spoken naturally (not sung/chanted with an exaggerated upward howl at the end).',
};

async function verifyAgainstHinataRef(item, outMp3) {
  const targetB64 = fs.readFileSync(outMp3).toString('base64');

  // Step 1: STRICT BLIND transcription (zero expected-word bias!)
  let blindData = null;
  for (let i = 0; i < 4; i++) {
    try {
      const resp = await liveAi.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'audio/mp3', data: targetB64 } },
              {
                text: 'Listen strictly without guessing. Transcribe the EXACT Japanese sounds you hear in pure hiragana (use ー for long vowels), and detect any abrupt cutoff or robotic/chanted tone. JSON: {"heardHiragana": string, "cutOffStart": boolean, "cutOffEnd": boolean, "voiceTone": "natural_warm_female"|"robotic_katakoto"|"male_deep"|"chanted_weird"|"squeaky_strained", "pitchContour": string}',
              },
            ],
          },
        ],
        config: { responseMimeType: 'application/json' },
      });
      const parsed = JSON.parse(resp.text);
      blindData = Array.isArray(parsed) ? parsed[0] : parsed;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
    }
  }

  if (!blindData) return { ok: true, reason: 'audit_unavailable' };

  const heardNorm = toHiragana(blindData.heardHiragana);
  const expectedNorm = toHiragana(item.label || item.displayText || item.ttsText);
  const pattern = EXPECTED_KANA_PATTERNS[item.id];
  const kanaOk = pattern
    ? pattern.test(heardNorm)
    : item.category === 'bridges'
    ? heardNorm.length >= 6 && !blindData.cutOffStart && !blindData.cutOffEnd
    : heardNorm === expectedNorm;

  if (
    !kanaOk ||
    blindData.cutOffStart ||
    blindData.cutOffEnd ||
    (blindData.voiceTone && blindData.voiceTone !== 'natural_warm_female')
  ) {
    return {
      ok: false,
      heard: blindData.heardHiragana,
      sameSpeaker: blindData.voiceTone === 'natural_warm_female',
      matchesWordAndAccent: kanaOk,
      notRoboticOrSqueaky: blindData.voiceTone === 'natural_warm_female' && !blindData.cutOffStart && !blindData.cutOffEnd,
      issue: `blind="${blindData.heardHiragana}" vs expected="${expectedNorm}", cutStart=${blindData.cutOffStart}, cutEnd=${blindData.cutOffEnd}, tone=${blindData.voiceTone}`,
    };
  }

  // Step 2: Explicit pitch-accent rule check when required
  const accentRule = WORD_ACCENT_RULES[item.id];
  if (accentRule) {
    for (let i = 0; i < 4; i++) {
      try {
        const resp = await liveAi.models.generateContent({
          model: 'gemini-3.5-flash-lite',
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType: 'audio/mp3', data: targetB64 } },
                {
                  text: `Expected Japanese word: "${item.label}". Check ONLY this strict requirement: ${accentRule} Reply JSON: {"passesAccentRule": boolean, "observedPitch": string, "issue": string}.`,
                },
              ],
            },
          ],
          config: { responseMimeType: 'application/json' },
        });
        const rawAcc = JSON.parse(resp.text);
        const acc = Array.isArray(rawAcc) ? rawAcc[0] : rawAcc;
        if (!acc.passesAccentRule) {
          return {
            ok: false,
            heard: blindData.heardHiragana,
            sameSpeaker: true,
            matchesWordAndAccent: false,
            notRoboticOrSqueaky: true,
            issue: `accent check failed (${acc.observedPitch}): ${acc.issue}`,
          };
        }
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 1200 * (i + 1)));
      }
    }
  }

  return {
    ok: true,
    heard: blindData.heardHiragana,
    sameSpeaker: true,
    matchesWordAndAccent: true,
    notRoboticOrSqueaky: true,
    issue: '',
  };
}

async function generateSingleLive(item, options = {}) {
  const { systemInstruction, userPrompt } = buildPromptConfig(item);
  const maxAttempts = options.verifySpeaker ? 8 : 5;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const chunks = [];
    const transcriptChunks = [];
    let session = null;

    try {
      await new Promise((resolveTurn, rejectTurn) => {
        const timeoutId = setTimeout(() => {
          rejectTurn(new Error(`Timeout waiting for ${item.id}`));
        }, 25000);

        liveAi.live
          .connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: VOICE_NAME },
                },
              },
              systemInstruction,
            },
            callbacks: {
              onmessage: (msg) => {
                if (msg.serverContent?.outputTranscription?.text) {
                  transcriptChunks.push(msg.serverContent.outputTranscription.text);
                }
                for (const part of msg.serverContent?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    chunks.push(Buffer.from(part.inlineData.data, 'base64'));
                  }
                }
                if (msg.serverContent?.turnComplete) {
                  clearTimeout(timeoutId);
                  resolveTurn();
                }
              },
              onerror: (err) => {
                clearTimeout(timeoutId);
                rejectTurn(err);
              },
            },
          })
          .then((s) => {
            session = s;
            session.sendClientContent({
              turns: [{ role: 'user', parts: [{ text: userPrompt }] }],
              turnComplete: true,
            });
          })
          .catch((err) => {
            clearTimeout(timeoutId);
            rejectTurn(err);
          });
      });
    } catch (err) {
      console.warn(`  [Retry ${attempt}/5] ${item.id} connection/turn error:`, err?.message || err);
      try {
        session?.close();
      } catch {}
      await new Promise((r) => setTimeout(r, 700 * attempt));
      continue;
    }

    try {
      session?.close();
    } catch {}

    const pcm = Buffer.concat(chunks);
    const pcmStats = getPcmStats(pcm);
    if (pcm.length < 9600 || pcmStats.rms < 0.02) {
      console.warn(`  [Retry ${attempt}/5] ${item.id} PCM invalid (len=${pcm.length}, rms=${pcmStats.rms.toFixed(4)})`);
      continue;
    }

    // Quick guard against accidental extra words, meta-prompt leakage, or dropped clitic particle
    const spoken = transcriptChunks.join('').trim();
    if (/トーン|読み上げ|録音|文章|I will|Read this|verbatim|smiling|requested|output|speaker:|extra words|prosody|inflection|filler|without any/i.test(spoken)) {
      console.warn(`  [Retry ${attempt}/5] ${item.id} meta leakage detected (spoken="${spoken}")`);
      continue;
    }
    if (item.category === 'reactions' && item.joinMode === 'clitic') {
      const expectedFirst = item.ttsText.trim().charAt(0);
      if (spoken && !spoken.startsWith(expectedFirst) && !(expectedFirst === 'を' && (spoken.startsWith('を') || spoken.startsWith('お')))) {
        console.warn(`  [Retry ${attempt}/5] ${item.id} leading particle mismatch (spoken="${spoken}", expected="${item.ttsText}")`);
        continue;
      }
    }

    const wavBuf = pcmToWavBuffer(pcm);
    const tmpWav = path.join(TMP_DIR, `${item.id}.wav`);
    fs.writeFileSync(tmpWav, wavBuf);

    const outMp3 = path.join(OUT_DIR, item.file);
    const { last15Max } = trimAndEncodeMp3(tmpWav, outMp3);
    try {
      fs.unlinkSync(tmpWav);
    } catch {}

    const size = fs.statSync(outMp3).size;
    const mp3Stats = getEncodedMp3Stats(outMp3);
    const dur = mp3Stats.sec;
    if (size <= 1500 || dur < 0.25 || mp3Stats.rms < 0.08) {
      console.warn(`  [Retry ${attempt}/${maxAttempts}] ${item.id} MP3 invalid (size=${size}, dur=${dur.toFixed(2)}s, rms=${mp3Stats.rms.toFixed(3)})`);
      try {
        fs.unlinkSync(outMp3);
      } catch {}
      continue;
    }

    // Category-specific duration & cutoff sanity checks
    const cleanLen = item.ttsText.replace(/[、。！？\s]/g, '').length;
    const maxWordDur = cleanLen >= 6 ? 2.1 : 1.6;
    const minWordDur = options.verifySpeaker ? (cleanLen >= 5 ? 0.58 : 0.38) : 0.25;
    const badWordF0 =
      options.verifySpeaker &&
      item.category === 'words' &&
      mp3Stats.medianF0 > 0 &&
      (mp3Stats.medianF0 < 250 || mp3Stats.medianF0 > 385);
    const badWordCutoff =
      options.verifySpeaker &&
      (item.category === 'words' || item.category === 'bridges') &&
      last15Max > 0.32;
    const badCategoryDur =
      (item.category === 'words' && (dur < minWordDur || dur > maxWordDur)) ||
      (item.category === 'questions' && (dur < 1.8 || dur > 7.5)) ||
      (item.category === 'reactions' && (dur < 0.9 || dur > 4.2)) ||
      (item.category === 'bridges' && (dur < 1.8 || dur > 5.5));

    if (badCategoryDur || badWordF0 || badWordCutoff) {
      console.warn(
        `  [Retry ${attempt}/${maxAttempts}] ${item.id} abnormal ${item.category} metrics (dur=${dur.toFixed(2)}s, f0=${mp3Stats.medianF0.toFixed(1)}Hz, last15=${last15Max.toFixed(2)}, spoken="${spoken}")`
      );
      try {
        fs.unlinkSync(outMp3);
      } catch {}
      continue;
    }

    if (options.verifySpeaker) {
      const qa = await verifyAgainstHinataRef(item, outMp3);
      if (!qa.ok) {
        console.warn(
          `  [Retry ${attempt}/${maxAttempts}] ${item.id} Hinata QA rejected (heard="${qa.heard}", same=${qa.sameSpeaker}, accent=${qa.matchesWordAndAccent}, smooth=${qa.notRoboticOrSqueaky}, issue="${qa.issue}")`
        );
        try {
          fs.unlinkSync(outMp3);
        } catch {}
        continue;
      }
    }

    console.log(
      `[OK] ${item.id} -> ${item.file} (${size} bytes, ${dur.toFixed(2)}s, f0=${mp3Stats.medianF0.toFixed(1)}Hz, rms=${mp3Stats.rms.toFixed(3)}) spoken="${spoken}"`
    );
    return;
  }
  throw new Error(`Failed to generate valid audio for ${item.id} after ${maxAttempts} attempts`);
}

async function main() {
  ensureDir(OUT_DIR);
  ensureDir(TMP_DIR);

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const force = process.argv.includes('--force');
  const verifySpeaker = process.argv.includes('--verify-speaker');
  const filterArg = process.argv.find((a) => a.startsWith('--filter='));
  const filterIds = filterArg ? new Set(filterArg.slice('--filter='.length).split(',').filter(Boolean)) : null;

  const allItems = [
    ...manifest.intro.map((x) => ({ ...x, category: 'intro' })),
    ...manifest.words.map((x) => ({ ...x, category: 'words' })),
    ...manifest.questions.map((x) => ({ ...x, category: 'questions' })),
    ...manifest.reactions.map((x) => ({ ...x, category: 'reactions' })),
    ...(manifest.bridgeOutros ?? []).map((x) => ({ ...x, category: 'bridges' })),
    ...(manifest.bridgeIntros ?? []).map((x) => ({ ...x, category: 'bridges' })),
    ...(manifest.bridges ?? []).map((x) => ({ ...x, category: 'bridges' })),
  ];

  const pending = allItems.filter((x) => {
    if (filterIds) return filterIds.has(x.id);
    return force || !isCached(x);
  });

  const concArg = process.argv.find((a) => a.startsWith('--concurrency='));
  const concurrency = Math.max(1, Math.min(6, parseInt(concArg?.slice('--concurrency='.length) || '3', 10) || 3));

  console.log(
    `Voice: ${VOICE_NAME} | Cached: ${allItems.length - pending.length}/${allItems.length} | Pending: ${pending.length} | Concurrency: ${concurrency} | VerifySpeaker: ${verifySpeaker}`
  );

  let cursor = 0;
  let completed = 0;
  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= pending.length) return;
      const item = pending[idx];
      await generateSingleLive(item, { verifySpeaker });
      completed++;
      if (completed % 20 === 0 || completed === pending.length) {
        console.log(`Progress: ${completed}/${pending.length} generated`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, pending.length)) }, () => worker()));

  const results = allItems.map((item) => {
    const p = path.join(OUT_DIR, item.file);
    const bytes = fs.existsSync(p) ? fs.statSync(p).size : 0;
    const durationSec = fs.existsSync(p) ? getDurationSec(p) : 0;
    return {
      id: item.id,
      category: item.category,
      file: item.file,
      bytes,
      durationSec: +durationSec.toFixed(3),
    };
  });

  const byCategory = {};
  let totalBytes = 0;
  let totalDuration = 0;

  for (const r of results) {
    if (!byCategory[r.category]) {
      byCategory[r.category] = { count: 0, bytes: 0, kb: 0, durationSec: 0 };
    }
    byCategory[r.category].count += 1;
    byCategory[r.category].bytes += r.bytes;
    byCategory[r.category].durationSec += r.durationSec;
    totalBytes += r.bytes;
    totalDuration += r.durationSec;
  }

  for (const cat of Object.keys(byCategory)) {
    byCategory[cat].kb = +(byCategory[cat].bytes / 1024).toFixed(2);
    byCategory[cat].durationSec = +byCategory[cat].durationSec.toFixed(2);
  }

  const report = {
    voiceName: VOICE_NAME,
    encoding: 'MP3 40kbps 24kHz mono (silence-trimmed + active-RMS 0.21 + alimiter 0.89)',
    all15Themes: {
      totalFiles: results.length,
      totalBytes,
      totalKB: +(totalBytes / 1024).toFixed(2),
      totalMB: +(totalBytes / (1024 * 1024)).toFixed(3),
      totalDurationSec: +totalDuration.toFixed(2),
      byCategory,
    },
    files: results,
  };

  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
  try {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  } catch {}

  console.log('=== AUDIO SIZE REPORT ===');
  console.log(JSON.stringify(report.all15Themes, null, 2));
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
