import * as THREE from 'three';
import type { SurfaceMaterial, Vec3, WeaponId } from '../../shared/types.ts';

const _listenerPos = new THREE.Vector3();
const _listenerFwd = new THREE.Vector3();

// Real CC0 recordings in public/audio (see LICENSE.txt there)
const DEATH_FILES = [0, 1, 2, 4];
const SAMPLE_FILES: [string, string][] = [
  ['reload_rifle', 'reload_rifle.wav'],
  ['reload_pistol', 'reload_pistol.wav'],
  ...DEATH_FILES.map((i): [string, string] => [`death_${i}`, `death_${i}.ogg`])
];

export class SpatialAudio {
  private samples = new Map<string, AudioBuffer>();
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const ctx = new AudioContext();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 14;
      compressor.ratio.value = 4.5;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.14;

      const master = ctx.createGain();
      master.gain.value = 0.78;
      master.connect(compressor);
      compressor.connect(ctx.destination);
      this.masterGain = master;

      const dry = ctx.createGain();
      dry.gain.value = 1.0;
      dry.connect(master);
      this.dryBus = dry;

      const reverb = ctx.createConvolver();
      reverb.buffer = this.createWarehouseImpulse(ctx, 0.92);
      const wetFilter = ctx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.value = 2600;
      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.28;

      reverb.connect(wetFilter);
      wetFilter.connect(wetGain);
      wetGain.connect(master);

      this.reverbNode = reverb;
      this.reverbSend = wetGain;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
      for (const [name, file] of SAMPLE_FILES) {
        fetch(`/audio/${file}`)
          .then((r) => r.arrayBuffer())
          .then((b) => ctx.decodeAudioData(b))
          .then((buf) => this.samples.set(name, buf))
          .catch((e) => console.warn(`audio sample ${file} failed`, e));
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate * 1.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private createWarehouseImpulse(ctx: AudioContext, duration: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    const earlyMs = [0.014, 0.029, 0.047, 0.072];

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / ctx.sampleRate;
        const decay = Math.exp(-t * 4.8);
        data[i] = (Math.random() * 2 - 1) * decay * 0.35;
      }
      for (const tap of earlyMs) {
        const idx = Math.floor((tap + ch * 0.004) * ctx.sampleRate);
        if (idx < len) {
          data[idx] += (ch === 0 ? 0.55 : -0.5) * (1 - tap * 4);
        }
      }
    }
    return impulse;
  }

  public updateListener(camera: THREE.Camera): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    camera.getWorldPosition(_listenerPos);
    camera.getWorldDirection(_listenerFwd);

    const listener = this.ctx.listener;
    if (listener.positionX) {
      listener.positionX.value = _listenerPos.x;
      listener.positionY.value = _listenerPos.y;
      listener.positionZ.value = _listenerPos.z;
      listener.forwardX.value = _listenerFwd.x;
      listener.forwardY.value = _listenerFwd.y;
      listener.forwardZ.value = _listenerFwd.z;
      listener.upX.value = 0;
      listener.upY.value = 1;
      listener.upZ.value = 0;
    }
  }

  private createPanner(pos?: Vec3, reverbAmount = 0.25): AudioNode {
    if (!this.ctx || !this.dryBus) throw new Error('AudioContext not initialized');
    if (!pos) {
      if (this.reverbNode && reverbAmount > 0) {
        const localNode = this.ctx.createGain();
        localNode.gain.value = 1.0;
        localNode.connect(this.dryBus);
        const wetTap = this.ctx.createGain();
        wetTap.gain.value = reverbAmount;
        localNode.connect(wetTap);
        wetTap.connect(this.reverbNode);
        this.releaseLater(localNode, wetTap);
        return localNode;
      }
      return this.dryBus;
    }

    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 2.4;
    panner.maxDistance = 60;
    panner.rolloffFactor = 1.1;
    panner.positionX.value = pos.x;
    panner.positionY.value = pos.y;
    panner.positionZ.value = pos.z;
    panner.connect(this.dryBus);

    if (this.reverbNode && this.reverbSend && reverbAmount > 0) {
      const wetTap = this.ctx.createGain();
      wetTap.gain.value = reverbAmount;
      panner.connect(wetTap);
      wetTap.connect(this.reverbNode);
      this.releaseLater(wetTap);
    }
    this.releaseLater(panner);
    return panner;
  }

  // Per-sound nodes stay wired to the shared buses forever otherwise; HRTF panners pile up
  // until the audio thread can't render in real time and the sound drops out.
  private releaseLater(...nodes: AudioNode[]): void {
    setTimeout(() => nodes.forEach((n) => n.disconnect()), 2500);
  }

  private playFilteredNoiseBurst(
    dest: AudioNode,
    offset: number,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    gainPeak: number
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime + offset;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.92 + Math.random() * 0.16;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.004, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(t0, Math.random() * 0.35, duration + 0.02);
    src.stop(t0 + duration + 0.03);
  }

  public playGunshot(weaponId: WeaponId, pos?: Vec3): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const isRemote = Boolean(pos);
    const dest = this.createPanner(pos, isRemote ? 0.55 : 0.28);
    const scale = isRemote ? 0.85 : 1.0;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    if (weaponId === 'rifle') {
      // 1. High-pressure supersonic crack
      this.playFilteredNoiseBurst(
        dest,
        0,
        0.055,
        'bandpass',
        4400 * pitchJitter,
        900,
        0.9,
        0.62 * scale
      );
      // 2. Chamber & muzzle blast body
      this.playFilteredNoiseBurst(
        dest,
        0.003,
        0.19,
        'lowpass',
        2600 * pitchJitter,
        280,
        0.65,
        0.48 * scale
      );
      // 3. Chest sub-punch
      const punch = this.ctx.createOscillator();
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(165 * pitchJitter, now);
      punch.frequency.exponentialRampToValueAtTime(38, now + 0.075);
      const punchGain = this.ctx.createGain();
      punchGain.gain.setValueAtTime(0.42 * scale, now);
      punchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      punch.connect(punchGain);
      punchGain.connect(dest);
      punch.start(now);
      punch.stop(now + 0.09);

      // 4. Mechanical bolt snap
      this.playFilteredNoiseBurst(dest, 0.018, 0.022, 'highpass', 3200, 2200, 1.4, 0.18 * scale);
    } else {
      // P9 Tactical Sidearm: sharper, snappier 9mm crack
      this.playFilteredNoiseBurst(
        dest,
        0,
        0.042,
        'bandpass',
        5200 * pitchJitter,
        1150,
        1.0,
        0.54 * scale
      );
      this.playFilteredNoiseBurst(
        dest,
        0.002,
        0.135,
        'lowpass',
        3100 * pitchJitter,
        360,
        0.7,
        0.38 * scale
      );
      const punch = this.ctx.createOscillator();
      punch.type = 'sine';
      punch.frequency.setValueAtTime(220 * pitchJitter, now);
      punch.frequency.exponentialRampToValueAtTime(52, now + 0.065);
      const punchGain = this.ctx.createGain();
      punchGain.gain.setValueAtTime(0.36 * scale, now);
      punchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      punch.connect(punchGain);
      punchGain.connect(dest);
      punch.start(now);
      punch.stop(now + 0.08);
    }

    // 5. Subtle spent brass casing clink on concrete for local shots
    if (!isRemote && this.dryBus) {
      const clinkDelay = 0.22 + Math.random() * 0.12;
      for (const [bIdx, delayOff] of [0, 0.055].entries()) {
        const t = now + clinkDelay + delayOff;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime((4900 + Math.random() * 1100) * (bIdx === 0 ? 1 : 1.08), t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(bIdx === 0 ? 0.024 : 0.012, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
        osc.connect(g);
        g.connect(this.dryBus);
        osc.start(t);
        osc.stop(t + 0.032);
      }
    }
  }

  public playDryFire(): void {
    if (!this.ctx || !this.dryBus || this.ctx.state !== 'running') return;
    this.playFilteredNoiseBurst(this.dryBus, 0, 0.018, 'bandpass', 3600, 1800, 2.2, 0.2);
  }

  public playFootstep(pos?: Vec3, sprint = false): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dest = this.createPanner(pos, 0.08);
    const vol = pos ? (sprint ? 0.24 : 0.16) : sprint ? 0.2 : 0.12;
    const jitter = 0.88 + Math.random() * 0.24;

    // Boot heel concrete thud
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime((sprint ? 115 : 92) * jitter, now);
    thud.frequency.exponentialRampToValueAtTime(36, now + 0.05);
    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(vol * 0.85, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    thud.connect(thudGain);
    thudGain.connect(dest);
    thud.start(now);
    thud.stop(now + 0.06);

    // Concrete grit & sole scuff
    this.playFilteredNoiseBurst(
      dest,
      0.004,
      sprint ? 0.065 : 0.05,
      'bandpass',
      (sprint ? 1250 : 920) * jitter,
      520,
      1.1,
      vol * 0.75
    );
  }

  public playReload(weaponId: WeaponId = 'rifle', pos?: Vec3): void {
    this.playSample(`reload_${weaponId}`, pos, 0.1, pos ? 0.8 : 1);
  }

  private playSample(name: string, pos: Vec3 | undefined, reverb: number, gain: number): void {
    const buffer = this.samples.get(name);
    if (!this.ctx || !buffer || this.ctx.state !== 'running') return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.createPanner(pos, reverb));
    src.start();
  }

  public playEquip(weaponId: WeaponId): void {
    if (!this.ctx || !this.dryBus || this.ctx.state !== 'running') return;
    const dest = this.createPanner(undefined, 0.06);
    // Tactical sling / holster brush + safety click
    this.playFilteredNoiseBurst(dest, 0, 0.09, 'bandpass', 850, 520, 0.9, 0.12);
    this.playFilteredNoiseBurst(
      dest,
      weaponId === 'pistol' ? 0.07 : 0.14,
      0.022,
      'highpass',
      2900,
      2000,
      2.0,
      0.18
    );
  }

  public playAmmoPickup(): void {
    if (!this.ctx || !this.dryBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Heavy canvas pouch unzip/rustle + brass cartridge clatter
    this.playFilteredNoiseBurst(this.dryBus, 0, 0.11, 'bandpass', 1700, 2600, 1.2, 0.22);
    for (const [offset, freq] of [
      [0.03, 2150],
      [0.075, 2850],
      [0.12, 2420]
    ]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + offset + 0.045);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.09, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.05);
      osc.connect(gain);
      gain.connect(this.dryBus);
      osc.start(now + offset);
      osc.stop(now + offset + 0.055);
    }
  }

  public playImpact(material: SurfaceMaterial | 'flesh', pos: Vec3): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dest = this.createPanner(pos, material === 'metal' ? 0.35 : 0.16);

    if (material === 'flesh') {
      // Muffled kevlar/body thump
      const thump = this.ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(155, now);
      thump.frequency.exponentialRampToValueAtTime(48, now + 0.065);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      thump.connect(g);
      g.connect(dest);
      thump.start(now);
      thump.stop(now + 0.075);
      this.playFilteredNoiseBurst(dest, 0, 0.055, 'lowpass', 620, 220, 0.8, 0.22);
      return;
    }

    if (material === 'metal') {
      const baseFreq = 1850 + Math.random() * 650;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.14);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.16);

      // High-velocity ricochet zing on ~35% of metal hits
      if (Math.random() < 0.35) {
        const zing = this.ctx.createOscillator();
        zing.type = 'sine';
        zing.frequency.setValueAtTime(3400 + Math.random() * 800, now);
        zing.frequency.exponentialRampToValueAtTime(1100, now + 0.18);
        const zg = this.ctx.createGain();
        zg.gain.setValueAtTime(0.08, now);
        zg.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
        zing.connect(zg);
        zg.connect(dest);
        zing.start(now);
        zing.stop(now + 0.2);
      }
      this.playFilteredNoiseBurst(dest, 0, 0.04, 'highpass', 2600, 1500, 1.4, 0.18);
    } else if (material === 'crate') {
      // Woody hollow knock + splinter snap
      this.playFilteredNoiseBurst(dest, 0, 0.06, 'bandpass', 420, 180, 2.2, 0.28);
      this.playFilteredNoiseBurst(dest, 0.005, 0.045, 'bandpass', 1900, 900, 1.2, 0.16);
    } else {
      // Concrete chip + dusty spall
      this.playFilteredNoiseBurst(dest, 0, 0.03, 'highpass', 2100, 1100, 1.3, 0.22);
      this.playFilteredNoiseBurst(dest, 0.008, 0.085, 'bandpass', 720, 320, 1.0, 0.18);
    }
  }

  public playDamageTaken(): void {
    if (!this.ctx || !this.dryBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(g);
    g.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.13);
    this.playFilteredNoiseBurst(this.dryBus, 0, 0.08, 'lowpass', 580, 190, 0.8, 0.22);
  }

  public playHitConfirm(headshot: boolean): void {
    if (!this.ctx || !this.dryBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (headshot) {
      // Crisp helmet crunch + sharp double tick
      this.playFilteredNoiseBurst(this.dryBus, 0, 0.045, 'bandpass', 2400, 1200, 1.6, 0.2);
    }
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(headshot ? 1320 : 840, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 1760 : 620, now + 0.045);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playDeath(pos?: Vec3): void {
    this.playSample(`death_${DEATH_FILES[Math.floor(Math.random() * DEATH_FILES.length)]}`, pos, 0.3, pos ? 0.9 : 1);
  }

  public playKillConfirm(): void {
    if (!this.ctx || !this.dryBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Subtle tactical radio squelch + clean confirmation tone
    this.playFilteredNoiseBurst(this.dryBus, 0, 0.035, 'bandpass', 2200, 2600, 2.5, 0.08);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now + 0.015);
    osc.frequency.setValueAtTime(880, now + 0.07);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.dryBus);
    osc.start(now + 0.015);
    osc.stop(now + 0.17);
  }
}
