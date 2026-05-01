import type { LevelConfig, SongEvent } from './levels';

export class GameAudio {
  private context: AudioContext | null = null;
  private activeNodes: AudioScheduledSourceNode[] = [];
  private activeTimers: number[] = [];
  private activeMedia: HTMLAudioElement | null = null;
  private lyricVoice: SpeechSynthesisVoice | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  unlock(): void {
    if (!this.context) {
      this.context = new AudioContext();
      this.createOutputChain();
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => this.pickLyricVoice();
      this.pickLyricVoice();
    }
    void this.context.resume();
  }

  async decodeAudioData(data: ArrayBuffer): Promise<AudioBuffer> {
    this.unlock();
    if (!this.context) {
      throw new Error('Audio context is not available.');
    }
    return this.context.decodeAudioData(data.slice(0));
  }

  playSlice(combo = 1): void {
    this.playTone(620 + Math.min(combo, 10) * 42, 0.052, 'triangle', 0.18);
    this.playNoiseBurst(0.055, 0.11, 5200);
    window.setTimeout(() => this.playTone(1060, 0.04, 'sine', 0.1), 24);
    window.setTimeout(() => this.playTone(1780, 0.024, 'square', 0.055), 10);
  }

  playBomb(): void {
    this.playTone(82, 0.28, 'sawtooth', 0.28);
    this.playTone(44, 0.34, 'sine', 0.2);
    this.playNoiseBurst(0.36, 0.32, 420);
    window.setTimeout(() => this.playTone(128, 0.16, 'square', 0.18), 36);
  }

  playMiss(): void {
    this.playTone(180, 0.08, 'square', 0.05);
  }

  playLevelComplete(): void {
    this.playTone(660, 0.09, 'triangle', 0.08);
    window.setTimeout(() => this.playTone(880, 0.09, 'triangle', 0.08), 100);
    window.setTimeout(() => this.playTone(1180, 0.14, 'sine', 0.08), 210);
  }

  playLevelFailed(): void {
    this.playTone(220, 0.12, 'sawtooth', 0.06);
    window.setTimeout(() => this.playTone(150, 0.18, 'sawtooth', 0.07), 130);
  }

  startMusic(level: LevelConfig, offset = 0): void {
    if (!this.context) {
      return;
    }

    this.stopMusic();
    const musicOffset = level.endless ? offset % Math.max(0.1, level.duration) : offset;
    const startAt = this.context.currentTime + 0.08;
    if (level.audioBuffer) {
      this.scheduleAudioBuffer(level.audioBuffer, startAt, musicOffset, level.duration, Boolean(level.endless));
      return;
    }
    if (level.audioUrl) {
      this.startAudioElement(level.audioUrl, musicOffset, level.duration, Boolean(level.endless));
      return;
    }
    for (const event of level.song.events) {
      if (event.time >= musicOffset) {
        this.scheduleSongEvent(event, startAt + event.time - musicOffset);
      }
    }
    if (level.vocalMode === 'speech') {
      this.scheduleLyrics(level, musicOffset);
    }
  }

  stopMusic(): void {
    for (const timer of this.activeTimers) {
      window.clearTimeout(timer);
    }
    this.activeTimers = [];
    window.speechSynthesis?.cancel();
    if (this.activeMedia) {
      this.activeMedia.pause();
      this.activeMedia.src = '';
      this.activeMedia.load();
      this.activeMedia = null;
    }
    for (const node of this.activeNodes) {
      try {
        node.stop();
      } catch {
        // Already stopped.
      }
    }
    this.activeNodes = [];
  }

  private scheduleLyrics(level: LevelConfig, offset: number): void {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      return;
    }

    this.pickLyricVoice();
    for (const line of level.lyrics) {
      if (line.time + line.duration < offset) {
        continue;
      }
      const timer = window.setTimeout(() => {
        const utterance = new SpeechSynthesisUtterance(line.text);
        utterance.lang = 'zh-CN';
        utterance.pitch = 1.08;
        utterance.volume = 0.92;
        utterance.rate = Math.max(0.72, Math.min(1.05, line.text.length / Math.max(1, line.duration * 3.2)));
        if (this.lyricVoice) {
          utterance.voice = this.lyricVoice;
        }
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
      }, Math.max(0, (line.time - offset) * 1000));
      this.activeTimers.push(timer);
    }
  }

  private pickLyricVoice(): void {
    if (this.lyricVoice || !('speechSynthesis' in window)) {
      return;
    }

    const voices = window.speechSynthesis.getVoices();
    this.lyricVoice =
      voices.find((voice) => voice.lang.toLowerCase().startsWith('zh')) ??
      voices.find((voice) => voice.lang.toLowerCase().includes('cmn')) ??
      null;
  }

  private playTone(frequency: number, duration: number, type: OscillatorType, volume: number): void {
    if (!this.context) {
      return;
    }
    this.scheduleTone(this.context.currentTime, frequency, duration, type, volume);
  }

  private scheduleSongEvent(event: SongEvent, startAt: number): void {
    if (!this.context) {
      return;
    }

    if (event.type === 'kick') {
      this.scheduleTone(startAt, event.pitch * 0.42, 0.11, 'sine', 0.065 * event.strength, 0.002);
      return;
    }
    if (event.type === 'snare') {
      this.scheduleTone(startAt, event.pitch * 3.2, 0.045, 'triangle', 0.026 * event.strength, 0.003);
      return;
    }
    if (event.type === 'hat') {
      this.scheduleTone(startAt, event.pitch, 0.015, 'sine', 0.012 * event.strength, 0.001);
      return;
    }
    if (event.type === 'bass') {
      this.scheduleTone(startAt, event.pitch, 0.22, 'triangle', 0.045 * event.strength, 0.012);
      return;
    }
    if (event.type === 'pad' || event.type === 'chord') {
      this.scheduleTone(startAt, event.pitch, 0.72, 'triangle', 0.026 * event.strength, 0.05);
      this.scheduleTone(startAt + 0.008, event.pitch * 1.005, 0.7, 'sine', 0.014 * event.strength, 0.05);
      return;
    }
    if (event.type === 'vocal') {
      this.scheduleVocalTone(startAt, event.pitch, 0.24, 0.052 * event.strength);
      return;
    }
    this.scheduleTone(startAt, event.pitch, 0.26, 'triangle', 0.038 * event.strength, 0.018);
    this.scheduleTone(startAt + 0.006, event.pitch * 1.5, 0.2, 'sine', 0.012 * event.strength, 0.014);
  }

  private scheduleTone(startAt: number, frequency: number, duration: number, type: OscillatorType, volume: number, attack = 0.002): void {
    if (!this.context) {
      return;
    }

    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, startAt);
    oscillator.detune.setValueAtTime(Math.random() * 4 - 2, startAt);
    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.002, volume), startAt + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);
    oscillator.connect(gain);
    gain.connect(this.getOutput());
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.02);
    oscillator.addEventListener('ended', () => {
      this.activeNodes = this.activeNodes.filter((node) => node !== oscillator);
    });
    this.activeNodes.push(oscillator);
  }

  private scheduleVocalTone(startAt: number, frequency: number, duration: number, volume: number): void {
    if (!this.context) {
      return;
    }

    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const filter = this.context.createBiquadFilter();
    const vibrato = this.context.createOscillator();
    const vibratoGain = this.context.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(frequency, startAt);
    vibrato.frequency.setValueAtTime(5.6, startAt);
    vibratoGain.gain.setValueAtTime(5, startAt);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(Math.max(650, frequency * 3.2), startAt);
    filter.Q.setValueAtTime(5.4, startAt);
    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.002, volume), startAt + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);
    vibrato.connect(vibratoGain);
    vibratoGain.connect(oscillator.detune);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutput());
    oscillator.start(startAt);
    vibrato.start(startAt);
    oscillator.stop(startAt + duration + 0.02);
    vibrato.stop(startAt + duration + 0.02);
    oscillator.addEventListener('ended', () => {
      this.activeNodes = this.activeNodes.filter((node) => node !== oscillator && node !== vibrato);
    });
    this.activeNodes.push(oscillator, vibrato);
  }

  private scheduleAudioBuffer(buffer: AudioBuffer, startAt: number, offset: number, duration: number, loop = false): void {
    if (!this.context) {
      return;
    }

    const playableDuration = Math.min(duration, buffer.duration) - offset;
    if (playableDuration <= 0.05) {
      return;
    }

    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    source.loop = loop;
    source.loopStart = 0;
    source.loopEnd = Math.min(duration, buffer.duration);
    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.linearRampToValueAtTime(0.68, startAt + 0.22);
    if (!loop) {
      gain.gain.setValueAtTime(0.68, Math.max(startAt + 0.24, startAt + playableDuration - 0.35));
      gain.gain.linearRampToValueAtTime(0.001, startAt + Math.max(0.45, playableDuration));
    } else {
      gain.gain.setValueAtTime(0.68, startAt + 0.24);
    }
    source.connect(gain);
    gain.connect(this.getOutput());
    if (loop) {
      source.start(startAt, Math.max(0, offset));
    } else {
      source.start(startAt, Math.max(0, offset), Math.max(0.05, playableDuration));
    }
    source.addEventListener('ended', () => {
      this.activeNodes = this.activeNodes.filter((node) => node !== source);
    });
    this.activeNodes.push(source);
  }

  private startAudioElement(url: string, offset: number, duration: number, loop = false): void {
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.volume = 0.68;
    audio.loop = loop;
    audio.currentTime = Math.max(0, offset);
    if (loop) {
      const loopEnd = Math.max(0.1, duration);
      audio.addEventListener('timeupdate', () => {
        if (audio.currentTime >= loopEnd) {
          audio.currentTime = 0;
        }
      });
    }
    if (!loop) {
      const stopTimer = window.setTimeout(() => {
        audio.pause();
      }, Math.max(250, (duration - offset) * 1000));
      this.activeTimers.push(stopTimer);
    }
    audio.play().catch(() => {
      // Browser autoplay policies or network failures should not crash gameplay.
    });
    this.activeMedia = audio;
  }

  private createOutputChain(): void {
    if (!this.context) {
      return;
    }
    this.masterGain = this.context.createGain();
    this.masterGain.gain.value = 0.98;
    this.compressor = this.context.createDynamicsCompressor();
    this.compressor.threshold.value = -18;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 3;
    this.compressor.attack.value = 0.006;
    this.compressor.release.value = 0.18;
    this.masterGain.connect(this.compressor);
    this.compressor.connect(this.context.destination);
  }

  private getOutput(): AudioNode {
    if (!this.context) {
      throw new Error('Audio context is not available.');
    }
    if (!this.masterGain) {
      this.createOutputChain();
    }
    return this.masterGain ?? this.context.destination;
  }

  private playNoiseBurst(duration: number, volume: number, filterFrequency: number): void {
    if (!this.context) {
      return;
    }

    const sampleRate = this.context.sampleRate;
    const frameCount = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.context.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i += 1) {
      const fade = 1 - i / frameCount;
      data[i] = (Math.random() * 2 - 1) * fade;
    }

    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.value = filterFrequency;
    filter.Q.value = 1.4;
    const now = this.context.currentTime;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.002, volume), now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutput());
    source.start(now);
    source.stop(now + duration + 0.02);
    source.addEventListener('ended', () => {
      this.activeNodes = this.activeNodes.filter((node) => node !== source);
    });
    this.activeNodes.push(source);
  }
}
