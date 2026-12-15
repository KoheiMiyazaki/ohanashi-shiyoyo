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
  return getPcmStats(pcm);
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

  // 1. Trim leading/trailing silence at -42dB
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      wavPath,
      '-af',
      'silenceremove=start_periods=1:start_duration=0:start_threshold=-42dB,areverse,silenceremove=start_periods=1:start_duration=0:start_threshold=-42dB,areverse',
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

  // Deterministic active-speech RMS normalization to 0.21 (bright, loud, matching egg_*.mp3)
  const rawGain = stats.activeRms > 0.005 ? 0.21 / stats.activeRms : 1.0;
  const clampedGain = Math.min(3.5, Math.max(0.6, rawGain));
  const fadeOutStart = Math.max(0, dur - 0.006);

  // 2. High-pass + smiling presence EQ + deterministic gain + safety limiter + 4ms/6ms fades -> 40kbps MP3
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      trimmedWav,
      '-af',
      `highpass=f=90,equalizer=f=3200:t=q:w=1.2:g=1.8,volume=${clampedGain.toFixed(4)},alimiter=limit=0.89:attack=2:release=40,afade=t=in:st=0:d=0.004,afade=t=out:st=${fadeOutStart.toFixed(4)}:d=0.006`,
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
    return {
      systemInstruction: `${baseVoice} You are recording a single vocabulary word card that will be followed immediately by another phrase. Pronounce ONLY the single word clearly with a light, slightly lifted open ending. Never add any honorifics, particles, or extra phrases.`,
      userPrompt: `Read this single Japanese word once verbatim:\n${item.ttsText}`,
    };
  }

  if (item.category === 'questions') {
    return {
      systemInstruction: `${baseVoice} Speak warmly and gently as if looking into a toddler's eyes, with a soft rising inflection on the question ending. Read ONLY the exact text once verbatim.`,
      userPrompt: `Read this Japanese line once verbatim:\n${item.ttsText}`,
    };
  }

  return {
    systemInstruction: `${baseVoice} Speak warmly, brightly, and smilingly. Read ONLY the exact text once verbatim.`,
    userPrompt: `Read this Japanese line once verbatim:\n${item.ttsText}`,
  };
}

async function generateSingleLive(item) {
  const { systemInstruction, userPrompt } = buildPromptConfig(item);

  for (let attempt = 1; attempt <= 5; attempt++) {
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
    if (/トーン|読み上げ|録音|文章|I will|Read this|verbatim|smiling|requested|output|speaker:|extra words/i.test(spoken)) {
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
    trimAndEncodeMp3(tmpWav, outMp3);
    try {
      fs.unlinkSync(tmpWav);
    } catch {}

    const size = fs.statSync(outMp3).size;
    const mp3Stats = getEncodedMp3Stats(outMp3);
    const dur = mp3Stats.sec;
    if (size <= 1500 || dur < 0.25 || mp3Stats.rms < 0.08) {
      console.warn(`  [Retry ${attempt}/5] ${item.id} MP3 invalid (size=${size}, dur=${dur.toFixed(2)}s, rms=${mp3Stats.rms.toFixed(3)})`);
      try {
        fs.unlinkSync(outMp3);
      } catch {}
      continue;
    }

    // Category-specific duration sanity checks to catch truncated or double-spoken clips
    const maxWordDur = item.ttsText.replace(/[、。！？\s]/g, '').length >= 6 ? 2.1 : 1.6;
    const badCategoryDur =
      (item.category === 'words' && dur > maxWordDur) ||
      (item.category === 'questions' && (dur < 1.8 || dur > 7.5)) ||
      (item.category === 'reactions' && (dur < 0.9 || dur > 4.2)) ||
      (item.category === 'bridges' && (dur < 3.5 || dur > 9.5));

    if (badCategoryDur) {
      console.warn(`  [Retry ${attempt}/5] ${item.id} abnormal ${item.category} duration (${dur.toFixed(2)}s, spoken="${spoken}")`);
      try {
        fs.unlinkSync(outMp3);
      } catch {}
      continue;
    }

    console.log(`[OK] ${item.id} -> ${item.file} (${size} bytes, ${dur.toFixed(2)}s, rms=${mp3Stats.rms.toFixed(3)}) spoken="${spoken}"`);
    return;
  }
  throw new Error(`Failed to generate valid audio for ${item.id} after 5 attempts`);
}

async function main() {
  ensureDir(OUT_DIR);
  ensureDir(TMP_DIR);

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const force = process.argv.includes('--force');
  const filterArg = process.argv.find((a) => a.startsWith('--filter='));
  const filterIds = filterArg ? new Set(filterArg.slice('--filter='.length).split(',').filter(Boolean)) : null;

  const allItems = [
    ...manifest.intro.map((x) => ({ ...x, category: 'intro' })),
    ...manifest.words.map((x) => ({ ...x, category: 'words' })),
    ...manifest.questions.map((x) => ({ ...x, category: 'questions' })),
    ...manifest.reactions.map((x) => ({ ...x, category: 'reactions' })),
    ...manifest.bridges.map((x) => ({ ...x, category: 'bridges' })),
  ];

  const pending = allItems.filter((x) => {
    if (filterIds) return filterIds.has(x.id);
    return force || !isCached(x);
  });

  const concArg = process.argv.find((a) => a.startsWith('--concurrency='));
  const concurrency = Math.max(1, Math.min(6, parseInt(concArg?.slice('--concurrency='.length) || '3', 10) || 3));

  console.log(
    `Voice: ${VOICE_NAME} | Cached: ${allItems.length - pending.length}/${allItems.length} | Pending: ${pending.length} | Concurrency: ${concurrency}`
  );

  let cursor = 0;
  let completed = 0;
  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= pending.length) return;
      const item = pending[idx];
      await generateSingleLive(item);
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
