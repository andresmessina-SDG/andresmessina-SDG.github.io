// The game's sound: recorded public-domain sounds (sounds/make.py builds them, sounds/CREDITS.md
// lists them), a music-box score played on a sampled glockenspiel and vibraphone, and a soft room
// reverb, all mixed through Web Audio.
import manifest from '../sounds/manifest.json';

type Note = number | null;

const DAY: { mel: Note[]; bass: number[]; step: number; base: number } = {
  // 3/4, eight bars, in C major pentatonic (base: the MIDI note the tune is written from)
  mel: [7, null, 4, 5, 4, 2, 0, null, 2, 4, null, null, 7, null, 9, 7, 4, 2, 4, 2, 0, 2, null, null],
  bass: [0, -3, -7, -5, 0, -3, -7, -5],
  step: 0.3,
  base: 72,
};
const NIGHT: typeof DAY = {
  mel: [0, null, 3, 5, 3, 0, -2, null, 0, 3, null, null, 7, null, 5, 3, 0, -2, 0, null, null, null, null, null],
  bass: [0, -4, 3, -5, 0, -4, -2, -5],
  step: 0.42,
  base: 69,
};

/**
 * The whole mix, in dB. Every recording is levelled to -20 LUFS when it is built, so these numbers
 * are the balance. Measured in the game: the music sits near -28 LUFS, the weather -36 to -28,
 * footsteps and dialogue below the music, pickups a few dB above it, and nothing past -22.
 */
const LEVELS = {
  melody: -11, accomp: -17, step: -12.5, rustle: -13, fold: -9, page: -7, bump: -14.5, chime: -8.5, flare: -8.5,
  shimmer: -14.5, blip: -5.5, grumble: -6, splash: -5.5, crack: -9.5, gust: -8, honk: -8.5, bell: -3.5,
  wind: -16, waves: -13, rain: -14.5, blizzard: -8.5,
  slide: -10, bubbles: -12, swim: -11, pop: -7, munch: -12, shutter: -5,
};
type Bank = keyof typeof manifest;
type Loop = 'wind' | 'waves' | 'rain' | 'blizzard';

const urls = import.meta.glob<string>('../sounds/*.mp3', { query: '?url', import: 'default', eager: true });
const db = (d: number) => Math.pow(10, d / 20);
const midiOf = (hz: number) => 69 + 12 * Math.log2(hz / 440);

// Start downloading straight away (no audio context is needed for that), so the sounds are
// ready by the time the book is opened.
const files: Partial<Record<Bank, Promise<ArrayBuffer>>> = {};
for (const [path, url] of Object.entries(urls)) {
  const name = path.split('/').pop()!.replace('.mp3', '') as Bank;
  files[name] = fetch(url).then((r) => r.arrayBuffer());
}

export class Sound {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private amb!: GainNode;
  private verb!: GainNode;
  private bufs: Partial<Record<Bank, AudioBuffer>> = {};
  private loops: Partial<Record<Loop, GainNode>> = {};
  private last: Partial<Record<Bank, number>> = {};
  private night = false;
  private waving = false;
  private raining = false;
  private blizzarding = 0;
  private nextT = 0;
  private stepI = 0;
  private score = DAY;
  private glide: GainNode | null = null;
  private glideEnd = 0;
  muted = false;

  start() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    this.ctx = ctx;
    // every sound is levelled already, so the only processing is a limiter that stops a pile-up
    // of sounds from ever getting harsh (Web Audio's compressor adds make-up gain, about +1.6 dB
    // for these settings, which the trim takes back off)
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.002;
    lim.release.value = 0.12;
    lim.connect(ctx.destination);
    const trim = this.gain(db(-1.6), lim);
    this.master = this.gain(this.muted ? 0 : 1, trim);
    this.music = this.gain(1, this.master);
    this.sfx = this.gain(1, this.master);
    this.amb = this.gain(1, this.master);
    // a small warm room: the music box and the bells ring on in it, the paper sounds barely
    const room = ctx.createConvolver();
    room.buffer = this.roomTone(2.4);
    this.verb = this.gain(0.32, room);
    room.connect(this.master);
    this.music.connect(this.verb);

    for (const [name, data] of Object.entries(files) as [Bank, Promise<ArrayBuffer>][]) {
      data
        .then((d) => ctx.decodeAudioData(d.slice(0)))
        .then((b) => {
          this.bufs[name] = b;
          if (name in LEVELS && 'loop' in manifest[name]) this.startLoop(name as Loop);
        })
        .catch((e) => console.warn(`sound ${name} unavailable`, e));
    }
    this.nextT = ctx.currentTime + 0.4;
    setInterval(() => this.schedule(), 60);
  }

  private gain(v: number, to: AudioNode) {
    const g = this.ctx!.createGain();
    g.gain.value = v;
    g.connect(to);
    return g;
  }

  /** An impulse response for a small, soft room: decaying noise that loses its highs as it fades. */
  private roomTone(len: number) {
    const ctx = this.ctx!;
    const n = Math.floor(len * ctx.sampleRate);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / ctx.sampleRate;
        const k = 0.35 + 0.6 * Math.exp(-t * 2.2); // darker as it decays
        lp += k * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.exp(-t * 3.1) * (t < 0.012 ? t / 0.012 : 1);
      }
    }
    return b;
  }

  // ------------------------------------------------------------------ playing recordings

  /** Plays one piece of a bank (a random one, never the same twice running, unless `i` is given). */
  private play(bank: Bank, level: number, o: { i?: number; rate?: number; at?: number; pan?: number; out?: AudioNode; len?: number; dry?: boolean } = {}) {
    const ctx = this.ctx, buf = this.bufs[bank];
    if (!ctx || !buf || this.muted) return;
    const segs = (manifest[bank] as { segs: number[][] }).segs;
    let i = o.i;
    if (i === undefined) {
      i = Math.floor(Math.random() * segs.length);
      if (segs.length > 1 && i === this.last[bank]) i = (i + 1) % segs.length;
      this.last[bank] = i;
    }
    const [start, dur] = segs[i];
    const t = o.at ?? ctx.currentTime, rate = o.rate ?? 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = db(level);
    let node: AudioNode = src.connect(g);
    if (o.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      node = node.connect(p);
    }
    node.connect(o.out ?? this.sfx);
    if (!o.dry && !o.out) node.connect(this.verb);
    if (o.len !== undefined) {
      // a short tap of a longer note: let it ring off quickly
      g.gain.setValueAtTime(db(level), t + o.len * 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, t + o.len);
    }
    // (the length to play is measured in the recording's own time, not the retuned time)
    src.start(t, start, Math.min(dur, o.len === undefined ? dur : (o.len + 0.01) * rate));
  }

  /** One instrument note: the nearest recorded note, retuned. */
  private note(bank: 'glock' | 'vibes' | 'chime', midi: number, level: number, o: { at?: number; pan?: number; out?: AudioNode; len?: number } = {}) {
    const ms = manifest[bank].midi;
    let i = 0;
    for (let k = 1; k < ms.length; k++) if (Math.abs(ms[k] - midi) < Math.abs(ms[i] - midi)) i = k;
    this.play(bank, level, { ...o, i, rate: Math.pow(2, (midi - ms[i]) / 12) });
  }

  private startLoop(name: Loop) {
    const ctx = this.ctx!;
    const [a, b] = manifest[name].loop;
    const src = ctx.createBufferSource();
    src.buffer = this.bufs[name]!;
    src.loop = true;
    src.loopStart = a;
    src.loopEnd = b;
    const g = this.gain(0, this.amb);
    src.connect(g);
    src.start(ctx.currentTime, a + Math.random() * (b - a));
    this.loops[name] = g;
    this.ambience(0.5);
  }

  /** Fades each ambience loop toward what the page needs now. */
  private ambience(fade = 1.5) {
    if (!this.ctx) return;
    const want: Record<Loop, number> = {
      wind: (this.night ? 0.75 : 1) * (1 - 0.5 * this.blizzarding),
      waves: this.waving ? 1 : this.night ? 0.8 : 0,
      rain: this.raining ? 1 : 0,
      blizzard: this.blizzarding,
    };
    for (const [k, g] of Object.entries(this.loops) as [Loop, GainNode][]) {
      g.gain.setTargetAtTime(want[k] * db(LEVELS[k]), this.ctx.currentTime, fade);
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) {
      if (!m && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05);
    }
  }

  setNight(night: boolean) {
    this.night = night;
    this.score = night ? NIGHT : DAY;
    this.stepI = 0;
    this.ambience(1);
  }

  /** The music box: a slow waltz, melody on the glockenspiel and a soft vibraphone underneath. */
  private schedule() {
    const ctx = this.ctx!;
    if (ctx.state !== 'running' || !this.bufs.glock || !this.bufs.vibes) return;
    if (this.nextT < ctx.currentTime - 0.1) this.nextT = ctx.currentTime + 0.05;
    while (this.nextT < ctx.currentTime + 0.25) {
      const s = this.score, t = this.nextT;
      const i = this.stepI % s.mel.length;
      const n = s.mel[i];
      // a player's touch: each note a little louder or softer, a hair early or late
      const human = () => (Math.random() - 0.5) * 2.5;
      if (n !== null) this.note('glock', s.base + 12 + n, LEVELS.melody + human(), { at: t + Math.random() * 0.012, out: this.music });
      if (i % 3 === 0) {
        const root = s.bass[Math.floor(i / 3) % s.bass.length];
        this.note('vibes', s.base - 12 + root, LEVELS.accomp + 2 + human(), { at: t, out: this.music });
        this.note('vibes', s.base - 12 + root + 7, LEVELS.accomp - 3 + human(), { at: t + s.step, out: this.music });
        this.note('vibes', s.base - 12 + root + (s === NIGHT ? 3 : 4), LEVELS.accomp - 3 + human(), { at: t + s.step * 2, out: this.music });
      }
      this.nextT += s.step;
      this.stepI++;
    }
  }

  // ------------------------------------------------------------------ the game's sounds

  /** Paper crinkling (`amount` 0.2 for a nudge, 1 and more for a big rustle). */
  rustle(amount = 1) {
    this.play('rustle', LEVELS.rustle + 20 * Math.log10(Math.max(0.15, Math.min(amount, 1))), { rate: 0.95 + Math.random() * 0.1, dry: true });
    if (amount > 1) this.play('rustle', LEVELS.rustle - 4, { at: (this.ctx?.currentTime ?? 0) + 0.12, dry: true });
  }

  /** A pop-up crease snapping flat, with a soft card thump. */
  fold(vol = 1) {
    this.play('fold', LEVELS.fold + 20 * Math.log10(Math.max(vol, 0.1)), { rate: 0.94 + Math.random() * 0.12 });
  }

  /** A big page turning over: it lifts quietly, so the swish comes as the page swings across. */
  pageTurn() {
    this.play('page', LEVELS.page, { at: (this.ctx?.currentTime ?? 0) + 0.4 });
  }

  /** Belly-sliding on the ice: call it every hop of the slide; the glide fades out once the calls stop. */
  slide() {
    const ctx = this.ctx;
    if (!ctx || this.muted || !this.bufs.slide) return;
    if (!this.glide) {
      this.glide = this.gain(1, this.sfx);
      this.play('slide', LEVELS.slide, { out: this.glide, rate: 0.92 + Math.random() * 0.16 });
    }
    const g = this.glide;
    window.clearTimeout(this.glideEnd);
    this.glideEnd = window.setTimeout(() => {
      g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      window.setTimeout(() => g.disconnect(), 600);
      if (this.glide === g) this.glide = null;
    }, 170);
  }

  /** Bubbles rising: Grimfin is underneath, about to come up. */
  bubbles() {
    this.play('bubbles', LEVELS.bubbles, { rate: 0.75 + Math.random() * 0.1 });
  }

  /** Grimfin swimming along at the surface. */
  swim() {
    this.play('swim', LEVELS.swim, { rate: 0.9 + Math.random() * 0.2, len: 1 });
  }

  /** Grimfin munching a fish. */
  munch() {
    this.play('munch', LEVELS.munch, { rate: 0.72 + Math.random() * 0.1, dry: true });
  }

  /** Confetti: a little pop and a flutter of paper. */
  pop() {
    this.play('pop', LEVELS.pop, { rate: 0.9 + Math.random() * 0.2 });
    this.rustle(0.35);
  }

  /** The camera taking a chapter's photo. */
  shutter() {
    this.play('shutter', LEVELS.shutter, { dry: true });
  }

  step(snow = true) {
    this.play(snow ? 'step_snow' : 'step_ground', LEVELS.step, { rate: 0.93 + Math.random() * 0.14, dry: true });
  }

  /** A little tune on the glockenspiel; notes are semitones above G5. */
  chime(notes = [0, 4, 7, 12]) {
    const t = this.ctx?.currentTime ?? 0;
    notes.forEach((n, i) => this.note('glock', 79 + n, LEVELS.chime - i * 0.6, { at: t + i * 0.09 }));
  }

  /** A soft tap at a character's voice pitch (dialogue, and small surprises). */
  blip(pitch: number) {
    const m = midiOf(pitch * (0.97 + Math.random() * 0.06));
    const low = pitch < 200, glock = pitch >= 700;
    this.note(glock ? 'glock' : 'vibes', m, LEVELS.blip - (low ? 10 : glock ? 4 : 0), { len: low ? 0.22 : 0.13 });
  }

  /** Grimfin's grumble. */
  growl() {
    this.play('grumble', LEVELS.grumble, { rate: 0.92 + Math.random() * 0.08 });
  }

  splash(vol = 1) {
    this.play('splash', LEVELS.splash + 20 * Math.log10(Math.max(vol, 0.1)), { rate: 0.9 + Math.random() * 0.2 });
  }

  /** A lantern lit: a rising glockenspiel run in a shimmer of wind chimes. */
  flare() {
    const t = this.ctx?.currentTime ?? 0;
    [0, 4, 7, 11, 14, 19].forEach((n, i) => this.note('glock', 84 + n, LEVELS.flare - i * 0.5, { at: t + i * 0.07 }));
    this.play('shimmer', LEVELS.shimmer);
  }

  bump() {
    this.play('fold', LEVELS.bump, { i: 1 + Math.floor(Math.random() * 2), rate: 0.8, dry: true });
  }

  /** Ice giving way. */
  crack(vol = 1) {
    this.play('crack', LEVELS.crack + 20 * Math.log10(Math.max(vol, 0.1)), { rate: 0.95 + Math.random() * 0.1 });
  }

  /** Summer: the slow wash of waves on the beach. */
  setWaves(on: boolean) {
    this.waving = on;
    this.ambience();
  }

  /** An autumn gust, with leaves skittering in it. */
  gust() {
    this.play('gust', LEVELS.gust, { rate: 0.9 + Math.random() * 0.2, dry: true });
    this.rustle(0.4);
  }

  /** A goose's honk, twice. */
  honk() {
    const t = this.ctx?.currentTime ?? 0;
    this.play('honk', LEVELS.honk);
    this.play('honk', LEVELS.honk - 2, { at: t + 0.42, rate: 1.06 });
  }

  /** Winter: the blizzard's howl over the usual breeze (0 = calm). */
  setBlizzard(k: number) {
    this.blizzarding = k;
    this.ambience(1.2);
  }

  /** A marker bell ringing out in the snow: `pan` is left (-1) to right (1), `vol` falls off with distance. */
  bell(pan: number, vol = 1) {
    this.note('chime', 96, LEVELS.bell + 20 * Math.log10(Math.max(vol, 0.05)), { pan });
  }

  /** Spring rain: a soft hiss that comes and goes. */
  setRain(on: boolean) {
    this.raining = on;
    this.ambience();
  }
}
