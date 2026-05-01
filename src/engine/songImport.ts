import type { LevelConfig, LyricLine, SongEvent, SongProfile, SpawnEvent } from './levels';

type ImportOptions = {
  title: string;
  audioBuffer: AudioBuffer;
  lyricsText?: string;
  index: number;
  parentId?: string;
  durationLimit?: number;
};

type EnergyFrame = {
  time: number;
  energy: number;
  flux: number;
};

const MAX_IMPORTED_DURATION = 90;

export function createImportedLevel(options: ImportOptions): LevelConfig {
  const duration = Math.max(8, Math.min(options.durationLimit ?? MAX_IMPORTED_DURATION, options.audioBuffer.duration));
  const frames = extractEnergyFrames(options.audioBuffer, duration);
  const peaks = pickPeaks(frames);
  const bpm = estimateBpm(peaks);
  const lyrics = parseLyrics(options.lyricsText ?? '', duration);
  const song = mergeSongProfiles(buildSongProfileFromPeaks(peaks, bpm, duration), createTimelineSongProfile(duration, bpm, lyrics));
  const title = normalizeTitle(options.title);
  const targetScore = Math.max(100, Math.round(song.spawns.reduce((sum, spawn) => sum + spawn.count, 0) * 7.5));

  return {
    id: `imported-${Date.now()}`,
    index: options.index,
    title,
    description: '导入歌曲自动节拍关卡',
    source: 'imported',
    bpm,
    duration,
    targetScore,
    baseDifficulty: 3.6,
    lives: 5,
    palette: ['#182126', '#273845'],
    tree: { x: 50, y: 14, parent: options.parentId },
    lyrics,
    song,
    audioBuffer: options.audioBuffer,
    vocalMode: 'off',
    style: 'Local Import',
    category: '导入歌曲',
    karaoke: lyrics.length > 0
  };
}

function mergeSongProfiles(primary: SongProfile, support: SongProfile): SongProfile {
  const supportSpawns = support.spawns.filter((spawn, index) => index % 2 === 0 || spawn.strength > 0.75);
  const spawns = [...primary.spawns, ...supportSpawns]
    .sort((a, b) => a.time - b.time)
    .filter((spawn, index, list) => index === 0 || spawn.time - list[index - 1].time > 0.24);

  return {
    ...primary,
    events: [...support.events, ...primary.events].sort((a, b) => a.time - b.time),
    spawns
  };
}

export function createTimelineSongProfile(duration: number, bpm: number, lyrics: LyricLine[]): SongProfile {
  const beat = 60 / bpm;
  const events: SongEvent[] = [];
  const spawns: SpawnEvent[] = [];
  const totalBeats = Math.floor(duration / beat);

  for (let beatIndex = 0; beatIndex < totalBeats; beatIndex += 1) {
    const time = Number((beatIndex * beat).toFixed(3));
    const barBeat = beatIndex % 4;
    const strength = barBeat === 0 ? 0.78 : 0.42;
    events.push({ time, type: barBeat === 2 ? 'snare' : 'kick', strength, pitch: barBeat === 2 ? 220 : 180 });
    if (beatIndex % 4 === 0 && time > 1 && time < duration - 0.8) {
      spawns.push({
        time: Number((time + beat * 0.35).toFixed(3)),
        count: 1,
        allowBomb: false,
        strength
      });
    }
  }

  for (const [index, line] of lyrics.entries()) {
    if (line.time < duration - 0.8) {
      spawns.push({
        time: Number((line.time + 0.42).toFixed(3)),
        count: index % 4 === 3 ? 2 : 1,
        allowBomb: false,
        strength: index % 4 === 3 ? 0.84 : 0.62
      });
    }
  }

  return {
    root: 196,
    scale: [1, 1.125, 1.25, 1.5, 1.667, 2],
    sections: [
      { start: 0, end: duration * 0.33, density: 0.78, energy: 0.68, melody: [], drums: [], bombAccent: 1.8 },
      { start: duration * 0.33, end: duration * 0.72, density: 1, energy: 0.84, melody: [], drums: [], bombAccent: 1.5 },
      { start: duration * 0.72, end: duration, density: 1.08, energy: 0.9, melody: [], drums: [], bombAccent: 1.4 }
    ],
    events,
    spawns: spawns.sort((a, b) => a.time - b.time)
  };
}

export function parseLyrics(text: string, duration: number): LyricLine[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const timedLines = lines
    .map((line) => {
      const match = line.match(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]\s*(.+)/);
      if (!match) {
        return null;
      }
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fraction = Number((match[3] ?? '0').padEnd(3, '0'));
      return {
        time: minutes * 60 + seconds + fraction / 1000,
        text: match[4].trim()
      };
    })
    .filter((line): line is { time: number; text: string } => Boolean(line))
    .filter((line) => line.time < duration && line.text.length > 0)
    .sort((a, b) => a.time - b.time);

  if (timedLines.length > 0) {
    return timedLines.map((line, index) => {
      const nextTime = timedLines[index + 1]?.time ?? duration;
      return {
        time: line.time,
        duration: Math.max(1.2, Math.min(5.2, nextTime - line.time)),
        text: line.text
      };
    });
  }

  const plainLines = lines.filter((line) => !line.startsWith('[')).slice(0, 16);
  if (plainLines.length > 0) {
    const usableDuration = Math.max(plainLines.length * 2.4, duration - 2);
    const step = usableDuration / plainLines.length;
    return plainLines.map((line, index) => ({
      time: Number((0.8 + index * step).toFixed(2)),
      duration: Math.max(2, Math.min(5, step * 0.86)),
      text: line
    }));
  }

  return [
    { time: 0.5, duration: 3.2, text: '听前奏，找节拍' },
    { time: duration * 0.2, duration: 3.4, text: '跟着鼓点轻轻切' },
    { time: duration * 0.4, duration: 3.4, text: '副歌来了，别着急' },
    { time: duration * 0.6, duration: 3.4, text: '看到炸弹先躲开' },
    { time: duration * 0.78, duration: 3.8, text: '最后一段稳稳收刀' }
  ].filter((line) => line.time < duration);
}

function extractEnergyFrames(buffer: AudioBuffer, duration: number): EnergyFrame[] {
  const sampleRate = buffer.sampleRate;
  const frameSize = Math.max(512, Math.round(sampleRate * 0.08));
  const hopSize = Math.max(256, Math.round(sampleRate * 0.045));
  const maxSamples = Math.min(buffer.length, Math.floor(duration * sampleRate));
  const channels = Math.min(buffer.numberOfChannels, 2);
  const channelData = Array.from({ length: channels }, (_, index) => buffer.getChannelData(index));
  const energies: number[] = [];

  for (let start = 0; start + frameSize < maxSamples; start += hopSize) {
    let sum = 0;
    let count = 0;
    for (let sample = start; sample < start + frameSize; sample += 4) {
      let mixed = 0;
      for (const channel of channelData) {
        mixed += channel[sample] ?? 0;
      }
      mixed /= channels;
      sum += mixed * mixed;
      count += 1;
    }
    energies.push(Math.sqrt(sum / Math.max(1, count)));
  }

  const maxEnergy = Math.max(0.0001, ...energies);
  let previous = 0;
  return energies.map((energy, index) => {
    const normalized = energy / maxEnergy;
    const smoothed = normalized * 0.72 + previous * 0.28;
    const flux = Math.max(0, smoothed - previous);
    previous = smoothed;
    return {
      time: Number(((index * hopSize) / sampleRate).toFixed(3)),
      energy: smoothed,
      flux
    };
  });
}

function pickPeaks(frames: EnergyFrame[]): EnergyFrame[] {
  if (frames.length === 0) {
    return [];
  }

  const meanFlux = frames.reduce((sum, frame) => sum + frame.flux, 0) / frames.length;
  const sortedFlux = [...frames].map((frame) => frame.flux).sort((a, b) => a - b);
  const highFlux = sortedFlux[Math.floor(sortedFlux.length * 0.72)] ?? meanFlux;
  const threshold = Math.max(meanFlux * 1.28, highFlux * 0.82, 0.012);
  const peaks: EnergyFrame[] = [];
  let lastTime = -1;

  for (let index = 1; index < frames.length - 1; index += 1) {
    const frame = frames[index];
    const isLocalPeak = frame.flux >= frames[index - 1].flux && frame.flux >= frames[index + 1].flux;
    if (!isLocalPeak || frame.flux < threshold || frame.energy < 0.08 || frame.time - lastTime < 0.24) {
      continue;
    }
    peaks.push(frame);
    lastTime = frame.time;
  }

  if (peaks.length > 8) {
    return peaks;
  }

  return frames.filter((frame, index) => index % 12 === 0 && frame.time > 0.8 && frame.energy > 0.12);
}

function estimateBpm(peaks: EnergyFrame[]): number {
  const buckets = new Map<number, number>();
  for (let i = 0; i < peaks.length; i += 1) {
    for (let j = i + 1; j < Math.min(peaks.length, i + 8); j += 1) {
      const interval = peaks[j].time - peaks[i].time;
      if (interval < 0.28 || interval > 1.3) {
        continue;
      }
      let bpm = 60 / interval;
      while (bpm < 78) bpm *= 2;
      while (bpm > 168) bpm /= 2;
      const bucket = Math.round(bpm / 2) * 2;
      buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
    }
  }

  let bestBpm = 112;
  let bestScore = 0;
  for (const [bpm, score] of buckets) {
    if (score > bestScore) {
      bestBpm = bpm;
      bestScore = score;
    }
  }
  return Math.max(78, Math.min(168, bestBpm));
}

function buildSongProfileFromPeaks(peaks: EnergyFrame[], bpm: number, duration: number): SongProfile {
  const spawns: SpawnEvent[] = [];
  const events: SongEvent[] = [];
  let lastBombTime = -10;

  for (const peak of peaks) {
    if (peak.time < 1 || peak.time > duration - 0.8) {
      continue;
    }
    const strength = Math.max(0.38, Math.min(1, peak.energy * 0.75 + peak.flux * 5.5));
    const strongEnoughForBomb = strength > 0.82 && peak.time - lastBombTime > 8 && peak.time > duration * 0.32;
    const count = strength > 0.88 ? 2 : 1;
    spawns.push({
      time: Number((peak.time + 0.34).toFixed(3)),
      count,
      allowBomb: strongEnoughForBomb,
      strength
    });
    events.push({
      time: peak.time,
      type: strongEnoughForBomb ? 'accent' : 'kick',
      strength,
      pitch: 160 + strength * 220
    });
    if (strongEnoughForBomb) {
      lastBombTime = peak.time;
    }
  }

  return {
    root: 196,
    scale: [1, 1.125, 1.25, 1.5, 1.667, 2],
    sections: [
      { start: 0, end: duration * 0.33, density: 0.74, energy: 0.66, melody: [], drums: [], bombAccent: 1.8 },
      { start: duration * 0.33, end: duration * 0.72, density: 1, energy: 0.84, melody: [], drums: [], bombAccent: 1.5 },
      { start: duration * 0.72, end: duration, density: 1.08, energy: 0.88, melody: [], drums: [], bombAccent: 1.4 }
    ],
    events,
    spawns: spawns.length > 0 ? spawns : fallbackSpawns(duration, bpm)
  };
}

function fallbackSpawns(duration: number, bpm: number): SpawnEvent[] {
  const beat = 60 / bpm;
  const spawns: SpawnEvent[] = [];
  for (let time = 1.2; time < duration - 1; time += beat * 4) {
    spawns.push({
      time: Number(time.toFixed(3)),
      count: 1,
      allowBomb: time > duration * 0.45 && spawns.length % 6 === 5,
      strength: 0.56
    });
  }
  return spawns;
}

function normalizeTitle(title: string): string {
  const withoutExtension = title.replace(/\.[a-z0-9]{2,5}$/i, '').trim();
  return withoutExtension.slice(0, 24) || '导入歌曲';
}
