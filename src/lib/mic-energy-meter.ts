// src/lib/mic-energy-meter.ts
//
// Lightweight microphone input-energy meter for foreground/background
// discrimination. It taps the EXISTING realtime mic MediaStream via Web Audio
// (a read-only AnalyserNode — it never alters the audio sent to OpenAI) and
// tracks two numbers:
//   • the ambient noise floor (slow EMA of RMS while NOT in a speech window)
//   • the peak RMS observed during the current VAD speech window
//
// The decision lives in isForegroundSpeech() (realtime-turn-gate.ts). This class
// is pure measurement. It is intentionally fail-safe: if the Web Audio graph
// can't be built (older browser, autoplay policy, etc.) the meter stays inert and
// windowPeak() returns 0, which makes the caller fail OPEN — i.e. behave exactly
// as before this gate existed. It can therefore never drop a real patient turn.

export class MicEnergyMeter {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private buf: Float32Array | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  private peak = 0; // max RMS within the current speech window
  private floor = 0; // EMA of ambient RMS while NOT in a speech window
  private windowActive = false;

  /** Begin metering on the given mic stream. Safe to call once per connection. */
  start(stream: MediaStream): void {
    try {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC || stream.getAudioTracks().length === 0) return;
      this.ctx = new AC();
      this.source = this.ctx.createMediaStreamSource(stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.buf = new Float32Array(this.analyser.fftSize);
      this.source.connect(this.analyser);
      // 20 Hz sampling is ample for an RMS envelope and, unlike rAF, keeps
      // running even if the embed tab is not actively painting.
      this.timer = setInterval(this.sample, 50);
    } catch {
      this.stop();
    }
  }

  private sample = (): void => {
    if (!this.analyser || !this.buf) return;
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(sum / this.buf.length);
    if (this.windowActive) {
      if (rms > this.peak) this.peak = rms;
    } else {
      // Slow EMA so the ambient floor tracks the room, not transient blips.
      this.floor = this.floor === 0 ? rms : this.floor * 0.95 + rms * 0.05;
    }
  };

  /** Call on VAD speech_started — start capturing this turn's peak. */
  beginWindow(): void {
    this.windowActive = true;
    this.peak = 0;
  }

  /** Peak RMS since beginWindow(); 0 if never started / metering unavailable. */
  windowPeak(): number {
    return this.peak;
  }

  /** Slow EMA of ambient RMS between turns; 0 until warmed. */
  noiseFloor(): number {
    return this.floor;
  }

  /** Call after the transcript decision — resume ambient-floor tracking. */
  endWindow(): void {
    this.windowActive = false;
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    try {
      this.source?.disconnect();
    } catch {
      /* noop */
    }
    try {
      this.analyser?.disconnect();
    } catch {
      /* noop */
    }
    try {
      void this.ctx?.close();
    } catch {
      /* noop */
    }
    this.ctx = null;
    this.analyser = null;
    this.source = null;
    this.buf = null;
    this.peak = 0;
    this.floor = 0;
    this.windowActive = false;
  }
}
