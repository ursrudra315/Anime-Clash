/**
 * Lightweight 100% procedural Web Audio API Synth Battle Soundtrack:
 * Punchy driving bassline + heroic synth arpeggio + snare/kick groove.
 * Automatically speeds up by 15% when a Boss enters Phase 2!
 */
class BattleSynthMusicController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private step = 0;
  private isPlaying = false;
  private mode: 'battle' | 'menu' = 'battle';
  private isMuted = false;
  private isPhase2 = false;
  private volume = 0.16;

  // Energetic D-minor battle progression (16-step bar loop)
  private readonly bassNotes = [
    73.42, 73.42, 0, 73.42, 87.31, 0, 82.41, 73.42,
    65.41, 65.41, 0, 65.41, 58.27, 0, 65.41, 73.42,
  ];
  private readonly arpNotes = [
    293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63, 293.66,
    261.63, 329.63, 392.0, 523.25, 466.16, 440.0, 392.0, 329.63,
  ];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext})
          .webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    ctx: AudioContext,
    out: GainNode,
    freq: number,
    type: OscillatorType,
    dur: number,
    gainVal: number,
    cutoff = 2400,
  ) {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playDrum(ctx: AudioContext, out: GainNode, isSnare: boolean) {
    const now = ctx.currentTime;
    if (!isSnare) {
      // Punchy Kick
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.13);
    } else {
      // Crisp Snare Hit
      const bufSize = Math.floor(ctx.sampleRate * 0.09);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = 1100;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      src.connect(filt);
      filt.connect(g);
      g.connect(out);
      src.start(now);
    }
  }

  private readonly menuBassNotes = [
    55.0, 0, 55.0, 0, 65.41, 0, 61.74, 0,
    55.0, 0, 55.0, 0, 49.0, 0, 51.91, 0,
  ];

  private tick = () => {
    if (!this.isPlaying) return;
    if (!this.isMuted && this.ctx && this.masterGain && this.ctx.state === 'running') {
      const idx = this.step % 16;
      if (this.mode === 'menu') {
        // Subtle moody dark-synth pulsing bass groove for Character Select!
        const mb = this.menuBassNotes[idx];
        if (mb > 0) {
          this.playTone(this.ctx, this.masterGain, mb, 'sawtooth', 0.22, 0.14, 340);
          this.playTone(this.ctx, this.masterGain, mb * 0.5, 'sine', 0.24, 0.12, 220);
        }
        if (idx === 0 || idx === 8) {
          this.playDrum(this.ctx, this.masterGain, false);
        }
        if (idx === 12) {
          this.playTone(this.ctx, this.masterGain, 220, 'triangle', 0.35, 0.04, 800);
        }
      } else {
        const bass = this.bassNotes[idx];
        const arp = this.arpNotes[idx];

        if (bass > 0) {
          this.playTone(
            this.ctx,
            this.masterGain,
            bass,
            'sawtooth',
            0.14,
            0.22,
            this.isPhase2 ? 1200 : 720,
          );
        }
        if (arp > 0) {
          this.playTone(
            this.ctx,
            this.masterGain,
            this.isPhase2 ? arp * 1.122 : arp, // energetic pitch lift on Phase 2!
            'square',
            0.1,
            0.08,
            2600,
          );
        }
        if (idx % 4 === 0) {
          this.playDrum(this.ctx, this.masterGain, false);
        } else if (idx % 4 === 2) {
          this.playDrum(this.ctx, this.masterGain, true);
        }
      }
      this.step = (this.step + 1) % 16;
    }

    const baseStepMs = this.mode === 'menu' ? 148 : 110;
    const stepMs =
      this.mode === 'battle' && this.isPhase2
        ? Math.round(baseStepMs / 1.15)
        : baseStepMs;
    this.timerId = window.setTimeout(this.tick, stepMs);
  };

  public start(mode: 'battle' | 'menu' = 'battle') {
    this.mode = mode;
    this.ensureContext();
    if (this.masterGain && this.ctx) {
      const targetVol = this.isMuted ? 0 : mode === 'menu' ? 0.11 : this.volume;
      this.masterGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.08);
    }
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.tick();
  }

  public stop() {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public setPhase2(phase2: boolean) {
    this.isPhase2 = phase2;
  }
}

export const battleSynthMusic = new BattleSynthMusicController();
