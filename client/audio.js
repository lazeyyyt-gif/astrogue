class ProceduralAudio {
  constructor() {
    this.context = null;
    this.enabled = localStorage.getItem('astrogue-sound') !== 'off';
    this.lastPlayed = new Map();
    document.addEventListener('pointerdown', () => this.unlock(), { once: true });
    document.addEventListener('keydown', () => this.unlock(), { once: true });
    document.addEventListener('click', event => {
      if (event.target.closest('button')) this.play('ui');
    });
    window.addEventListener('astrogue:soundToggle', event => { this.enabled = event.detail === true; });
  }

  unlock() {
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) this.context = new AudioContext();
    }
    if (this.context && this.context.state === 'suspended') this.context.resume();
  }

  tone(frequency, duration, type, volume, slide = 0) {
    if (!this.enabled || !this.context) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const now = this.context.currentTime;
    oscillator.type = type || 'sine';
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, frequency + slide), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  noise(duration, volume, frequency) {
    if (!this.enabled || !this.context) return;
    const length = Math.max(1, Math.floor(this.context.sampleRate * duration));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) channel[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = frequency || 1800;
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.context.destination);
    source.start();
  }

  play(name) {
    if (!this.enabled || !this.context) return;
    const now = performance.now();
    const minimum = name === 'fire' ? 100 : 55;
    if (now - (this.lastPlayed.get(name) || 0) < minimum) return;
    this.lastPlayed.set(name, now);
    if (name === 'ui') this.tone(620, 0.055, 'square', 0.035, 180);
    if (name === 'fire') this.tone(420, 0.075, 'triangle', 0.018, -190);
    if (name === 'dash') { this.noise(0.16, 0.045, 2400); this.tone(180, 0.2, 'sawtooth', 0.04, 420); }
    if (name === 'hit') { this.noise(0.12, 0.055, 900); this.tone(110, 0.18, 'square', 0.035, -60); }
    if (name === 'kill') this.tone(760, 0.1, 'triangle', 0.035, 380);
    if (name === 'level') { this.tone(440, 0.15, 'sine', 0.04, 220); setTimeout(() => this.tone(660, 0.18, 'sine', 0.04, 260), 90); }
    if (name === 'boss') { this.noise(0.75, 0.11, 550); this.tone(70, 0.9, 'sawtooth', 0.09, -25); }
    if (name === 'purchase') { this.tone(520, 0.1, 'triangle', 0.04, 220); setTimeout(() => this.tone(820, 0.16, 'sine', 0.04, 180), 90); }
  }
}

window.astrogueSound = new ProceduralAudio();
