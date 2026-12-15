import type { ReactionJoinMode } from '../data/conversationData';

interface TrimmedBufferEntry {
  buffer: AudioBuffer;
  trimStartSec: number;
  trimEndSec: number;
  effectiveDurationSec: number;
}

interface ActivePlayback {
  sources: AudioBufferSourceNode[];
  gains: GainNode[];
  timers: number[];
  cancelled: boolean;
}

const PCM_SILENCE_THRESHOLD = 0.004; // ≈ -48 dB
const HEAD_SAFETY_SEC = 0.004; // 4ms safety margin so consonant attacks aren't clipped
const TAIL_SAFETY_SEC = 0.008; // 8ms safety margin for natural decay

/**
 * 選択肢音声と返事セリフ音声の間の待機時間（秒）のデフォルト閾値
 * 例：「しんかんせん！」 → (0.5秒の間) → 「のってみたいなあ！しゅっぱつしんこう！」
 */
export const DEFAULT_REACTION_GAP_SEC = 0.5;
export const MIN_REACTION_GAP_SEC = 0.0;
export const MAX_REACTION_GAP_SEC = 1.5;

// Playback gain & safety limiter tuned for mobile/tablet speakers
const MASTER_OUTPUT_GAIN = 1.25;

function clampReactionGapSec(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_REACTION_GAP_SEC;
  return Math.round(Math.min(MAX_REACTION_GAP_SEC, Math.max(MIN_REACTION_GAP_SEC, value)) * 100) / 100;
}

class SeamlessAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> | null = null;
  private isWebKitUnlocked = false;
  private reactionGapSec = DEFAULT_REACTION_GAP_SEC;

  private cache = new Map<string, TrimmedBufferEntry>();
  private inflight = new Map<string, Promise<TrimmedBufferEntry>>();
  private currentPlayback: ActivePlayback | null = null;

  public getReactionGapSec(): number {
    return this.reactionGapSec;
  }

  public setReactionGapSec(sec: number): number {
    this.reactionGapSec = clampReactionGapSec(sec);
    return this.reactionGapSec;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = MASTER_OUTPUT_GAIN;

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -5;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 4;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.1;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.55;
      this.freqBuffer = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  /**
   * Must be called inside a user gesture handler (e.g., button tap) for iOS Safari / Android Chrome
   */
  public async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state !== 'running') {
      await ctx.resume();
    }
    if (!this.isWebKitUnlocked) {
      this.isWebKitUnlocked = true;
      const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    }
  }

  /**
   * Runtime PCM Trimming:
   * Strips MP3 encoder priming delay & trailing frame padding down to sample accuracy (<1ms)
   */
  private analyzeSilenceBounds(buffer: AudioBuffer): TrimmedBufferEntry {
    const data = buffer.getChannelData(0);
    const sr = buffer.sampleRate;
    const len = data.length;

    let firstActive = 0;
    for (let i = 0; i < len; i++) {
      if (Math.abs(data[i]) > PCM_SILENCE_THRESHOLD) {
        firstActive = i;
        break;
      }
    }

    let lastActive = len - 1;
    for (let i = len - 1; i >= firstActive; i--) {
      if (Math.abs(data[i]) > PCM_SILENCE_THRESHOLD) {
        lastActive = i;
        break;
      }
    }

    const trimStartSec = Math.max(0, firstActive / sr - HEAD_SAFETY_SEC);
    const trimEndSec = Math.min(buffer.duration, (lastActive + 1) / sr + TAIL_SAFETY_SEC);
    const effectiveDurationSec = Math.max(0.05, trimEndSec - trimStartSec);

    return {
      buffer,
      trimStartSec,
      trimEndSec,
      effectiveDurationSec,
    };
  }

  private async fetchAndDecode(url: string): Promise<TrimmedBufferEntry> {
    const ctx = this.ensureContext();
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(url, {
          cache: attempt === 0 ? 'default' : 'reload',
        });
        if (!response.ok) {
          throw new Error(`Audio fetch failed (${response.status}): ${url}`);
        }
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('text/html')) {
          throw new Error(`Audio URL returned HTML instead of audio: ${url}`);
        }
        const arrayBuf = await response.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        if (decoded.duration < 0.12) {
          throw new Error(`Decoded audio unexpectedly short (${decoded.duration.toFixed(3)}s): ${url}`);
        }
        return this.analyzeSilenceBounds(decoded);
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError instanceof Error ? lastError : new Error(`Failed to load audio: ${url}`);
  }

  public async loadAudio(url: string): Promise<TrimmedBufferEntry> {
    const cached = this.cache.get(url);
    if (cached) return cached;

    const pending = this.inflight.get(url);
    if (pending) return pending;

    const promise = this.fetchAndDecode(url)
      .then((entry) => {
        this.cache.set(url, entry);
        this.inflight.delete(url);
        return entry;
      })
      .catch((err) => {
        this.inflight.delete(url);
        throw err;
      });

    this.inflight.set(url, promise);
    return promise;
  }

  public async preloadUrls(urls: string[]): Promise<void> {
    await Promise.allSettled(urls.map((u) => this.loadAudio(u)));
  }

  /**
   * Emergency offline Web Speech fallback when a pre-recorded MP3 is missing or fails to decode
   */
  public speakFallback(text: string): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
        window.setTimeout(resolve, 1400);
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'ja-JP';
        utter.pitch = 1.25;
        utter.rate = 0.95;

        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        const safetyTimer = window.setTimeout(finish, Math.max(1800, text.length * 160));
        utter.onend = () => {
          window.clearTimeout(safetyTimer);
          finish();
        };
        utter.onerror = () => {
          window.clearTimeout(safetyTimer);
          finish();
        };
        window.speechSynthesis.speak(utter);
      } catch {
        window.setTimeout(resolve, 1400);
      }
    });
  }

  public stopAll(): void {
    const active = this.currentPlayback;
    if (active) {
      active.cancelled = true;
      for (const id of active.timers) {
        window.clearTimeout(id);
      }
      const ctx = this.ctx;
      if (ctx) {
        const now = ctx.currentTime;
        for (const g of active.gains) {
          try {
            g.gain.cancelScheduledValues(now);
            g.gain.setValueAtTime(g.gain.value, now);
            g.gain.linearRampToValueAtTime(0, now + 0.015);
          } catch {}
        }
        for (const s of active.sources) {
          try {
            s.stop(now + 0.018);
          } catch {}
        }
      }
      this.currentPlayback = null;
    }

    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {}
  }

  public async playSingle(url: string, fallbackText?: string): Promise<void> {
    this.stopAll();
    await this.unlock();

    let entry: TrimmedBufferEntry;
    try {
      entry = await this.loadAudio(url);
    } catch (err) {
      console.error('Single audio load error, using fallback:', err);
      if (fallbackText) {
        await this.speakFallback(fallbackText);
        return;
      }
      throw err;
    }

    const ctx = this.ensureContext();
    if (ctx.state !== 'running') {
      await ctx.resume();
    }
    if (!this.masterGain) return;

    const playback: ActivePlayback = {
      sources: [],
      gains: [],
      timers: [],
      cancelled: false,
    };
    this.currentPlayback = playback;

    const now = ctx.currentTime + 0.015;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + 0.006);
    gain.connect(this.masterGain);

    const src = ctx.createBufferSource();
    src.buffer = entry.buffer;
    src.connect(gain);
    src.start(now, entry.trimStartSec, entry.effectiveDurationSec);

    playback.sources.push(src);
    playback.gains.push(gain);

    return new Promise((resolve) => {
      const timerId = window.setTimeout(() => {
        if (!playback.cancelled && this.currentPlayback === playback) {
          this.currentPlayback = null;
        }
        resolve();
      }, Math.ceil((entry.effectiveDurationSec + 0.05) * 1000));
      playback.timers.push(timerId);
    });
  }

  /**
   * Seamless Stitcher with configurable gap threshold (`reactionGapSec`, default 0.5s):
   * Schedules [wordAudio] -> (gapSec) -> [reactionPhraseAudio] on Web Audio hardware clock.
   * Uses Promise.allSettled so a single file failure never suppresses the companion clip.
   */
  public async playStitchedReaction(
    wordUrl: string,
    reactionUrl: string,
    _joinMode: ReactionJoinMode,
    options?: {
      gapSec?: number;
      wordFallbackText?: string;
      reactionFallbackText?: string;
    }
  ): Promise<{ totalDurationMs: number; usedFallback: boolean }> {
    this.stopAll();
    await this.unlock();

    const [wordRes, reactRes] = await Promise.allSettled([
      this.loadAudio(wordUrl),
      this.loadAudio(reactionUrl),
    ]);

    const wordEntry = wordRes.status === 'fulfilled' ? wordRes.value : null;
    const reactEntry = reactRes.status === 'fulfilled' ? reactRes.value : null;
    const gapSec = clampReactionGapSec(options?.gapSec ?? this.reactionGapSec);

    if (wordRes.status === 'rejected') {
      console.error('Word audio failed to load:', wordRes.reason);
    }
    if (reactRes.status === 'rejected') {
      console.error('Reaction audio failed to load:', reactRes.reason);
    }

    // Both failed -> full fallback
    if (!wordEntry && !reactEntry) {
      const fullText = [options?.wordFallbackText, options?.reactionFallbackText]
        .filter(Boolean)
        .join(' ');
      const tStart = performance.now();
      await this.speakFallback(fullText);
      return { totalDurationMs: Math.max(1500, Math.ceil(performance.now() - tStart)), usedFallback: true };
    }

    const ctx = this.ensureContext();
    if (ctx.state !== 'running') {
      await ctx.resume();
    }
    if (!this.masterGain) {
      return { totalDurationMs: 0, usedFallback: false };
    }

    const playback: ActivePlayback = {
      sources: [],
      gains: [],
      timers: [],
      cancelled: false,
    };
    this.currentPlayback = playback;

    // Only reaction succeeded (word failed)
    if (!wordEntry && reactEntry) {
      if (options?.wordFallbackText) {
        await this.speakFallback(options.wordFallbackText);
        if (playback.cancelled) return { totalDurationMs: 0, usedFallback: true };
        if (gapSec > 0) {
          await new Promise((r) => window.setTimeout(r, Math.round(gapSec * 1000)));
        }
        if (playback.cancelled) return { totalDurationMs: 0, usedFallback: true };
      }
      const reactDur = reactEntry.effectiveDurationSec;
      const tStart = ctx.currentTime + 0.015;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, tStart);
      gain.gain.linearRampToValueAtTime(1, tStart + 0.005);
      gain.connect(this.masterGain);
      const src = ctx.createBufferSource();
      src.buffer = reactEntry.buffer;
      src.connect(gain);
      src.start(tStart, reactEntry.trimStartSec, reactDur);
      playback.sources.push(src);
      playback.gains.push(gain);

      const ms = Math.ceil((reactDur + 0.05) * 1000);
      await new Promise<void>((resolve) => {
        const id = window.setTimeout(() => {
          if (!playback.cancelled && this.currentPlayback === playback) {
            this.currentPlayback = null;
          }
          resolve();
        }, ms);
        playback.timers.push(id);
      });
      return { totalDurationMs: ms, usedFallback: true };
    }

    // Word succeeded
    const t0 = ctx.currentTime + 0.012;
    const wordDur = wordEntry!.effectiveDurationSec;
    const wordEnd = t0 + wordDur;

    const wordGain = ctx.createGain();
    wordGain.gain.setValueAtTime(0, t0);
    wordGain.gain.linearRampToValueAtTime(1, t0 + 0.005);
    const wordFadeStart = Math.max(t0 + 0.02, wordEnd - 0.01);
    wordGain.gain.setValueAtTime(1, wordFadeStart);
    wordGain.gain.linearRampToValueAtTime(0, wordEnd);
    wordGain.connect(this.masterGain);

    const wordSrc = ctx.createBufferSource();
    wordSrc.buffer = wordEntry!.buffer;
    wordSrc.connect(wordGain);
    wordSrc.start(t0, wordEntry!.trimStartSec, wordDur);
    playback.sources.push(wordSrc);
    playback.gains.push(wordGain);

    // Only word succeeded (reaction failed) -> play word, wait gapSec, then fallback speech
    if (!reactEntry) {
      const waitMs = Math.ceil((wordDur + gapSec) * 1000);
      await new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, waitMs);
        playback.timers.push(id);
      });
      if (!playback.cancelled && options?.reactionFallbackText) {
        await this.speakFallback(options.reactionFallbackText);
      }
      if (!playback.cancelled && this.currentPlayback === playback) {
        this.currentPlayback = null;
      }
      return { totalDurationMs: waitMs + 1400, usedFallback: true };
    }

    // Standard path: both word & reaction loaded -> schedule with exact gapSec
    const t1 = wordEnd + gapSec;
    const reactDur = reactEntry.effectiveDurationSec;

    const reactGain = ctx.createGain();
    reactGain.gain.setValueAtTime(0, t1);
    reactGain.gain.linearRampToValueAtTime(1, t1 + 0.005);
    reactGain.connect(this.masterGain);

    const reactSrc = ctx.createBufferSource();
    reactSrc.buffer = reactEntry.buffer;
    reactSrc.connect(reactGain);
    reactSrc.start(t1, reactEntry.trimStartSec, reactDur);

    playback.sources.push(reactSrc);
    playback.gains.push(reactGain);

    const totalSec = t1 + reactDur - ctx.currentTime;
    const totalDurationMs = Math.max(200, Math.ceil(totalSec * 1000));

    await new Promise<void>((resolve) => {
      const timerId = window.setTimeout(() => {
        if (!playback.cancelled && this.currentPlayback === playback) {
          this.currentPlayback = null;
        }
        resolve();
      }, totalDurationMs + 30);
      playback.timers.push(timerId);
    });

    return { totalDurationMs, usedFallback: false };
  }

  /**
   * Returns 0..1 normalized vocal amplitude for 60fps nursery teacher lip-sync
   */
  public getVolumeLevel(): number {
    if (!this.analyser || !this.freqBuffer || !this.currentPlayback) {
      return 0;
    }
    this.analyser.getByteTimeDomainData(this.freqBuffer);
    let sumSq = 0;
    for (let i = 0; i < this.freqBuffer.length; i++) {
      const norm = (this.freqBuffer[i] - 128) / 128;
      sumSq += norm * norm;
    }
    const rms = Math.sqrt(sumSq / this.freqBuffer.length);
    return Math.min(1, rms * 4.2);
  }
}

export const audioEngine = new SeamlessAudioEngine();
