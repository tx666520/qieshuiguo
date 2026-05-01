import type { LevelConfig, LyricLine, SongEvent, SongProfile, SpawnEvent } from './levels';

export type GeneratedMusicStyle = 'mandopop' | 'citypop' | 'electro' | 'rock' | 'ballad';

export const generatedMusicStyles: Array<{ id: GeneratedMusicStyle; label: string }> = [
  { id: 'mandopop', label: '华语流行' },
  { id: 'citypop', label: '城市律动' },
  { id: 'electro', label: '电子舞台' },
  { id: 'rock', label: '热血摇滚' },
  { id: 'ballad', label: '抒情慢歌' }
];

type StyleConfig = {
  bpm: number;
  root: number;
  scale: number[];
  palette: [string, string];
  density: number;
  energy: number;
  baseDifficulty: number;
  titlePrefix: string;
  drumSteps: number[];
  chordDegrees: number[][];
};

const major = [1, 1.122, 1.26, 1.335, 1.498, 1.682, 1.888, 2];
const minor = [1, 1.122, 1.189, 1.335, 1.498, 1.587, 1.782, 2];
const pentatonic = [1, 1.125, 1.25, 1.5, 1.667, 2];

const styleConfigs: Record<GeneratedMusicStyle, StyleConfig> = {
  mandopop: {
    bpm: 108,
    root: 196,
    scale: major,
    palette: ['#172033', '#33415c'],
    density: 0.92,
    energy: 0.78,
    baseDifficulty: 3.8,
    titlePrefix: '流行',
    drumSteps: [1, 0, 0.35, 0, 1, 0.2, 0.45, 0, 1, 0, 0.45, 0.25, 1, 0, 0.55, 0],
    chordDegrees: [
      [0, 2, 4],
      [4, 6, 1],
      [5, 0, 2],
      [3, 5, 0]
    ]
  },
  citypop: {
    bpm: 116,
    root: 220,
    scale: major,
    palette: ['#14252f', '#31515f'],
    density: 1.05,
    energy: 0.84,
    baseDifficulty: 4.4,
    titlePrefix: '霓虹',
    drumSteps: [1, 0.25, 0.55, 0, 1, 0.35, 0.55, 0.25, 1, 0.25, 0.7, 0, 1, 0.35, 0.75, 0.25],
    chordDegrees: [
      [0, 2, 5],
      [3, 5, 0],
      [4, 6, 1],
      [1, 3, 5]
    ]
  },
  electro: {
    bpm: 132,
    root: 185,
    scale: minor,
    palette: ['#171426', '#3a285a'],
    density: 1.18,
    energy: 0.94,
    baseDifficulty: 5.4,
    titlePrefix: '电音',
    drumSteps: [1, 0.35, 0.55, 0.25, 1, 0.5, 0.75, 0.35, 1, 0.35, 0.8, 0.35, 1, 0.55, 0.9, 0.4],
    chordDegrees: [
      [0, 2, 4],
      [5, 0, 2],
      [3, 5, 0],
      [4, 6, 1]
    ]
  },
  rock: {
    bpm: 124,
    root: 174.61,
    scale: minor,
    palette: ['#241715', '#51312d'],
    density: 1.08,
    energy: 0.92,
    baseDifficulty: 5,
    titlePrefix: '热血',
    drumSteps: [1, 0.4, 0.6, 0.2, 1, 0.5, 0.8, 0.35, 1, 0.4, 0.7, 0.35, 1, 0.65, 0.9, 0.45],
    chordDegrees: [
      [0, 2, 4],
      [6, 1, 3],
      [5, 0, 2],
      [3, 5, 0]
    ]
  },
  ballad: {
    bpm: 84,
    root: 207.65,
    scale: pentatonic,
    palette: ['#18212b', '#2f4655'],
    density: 0.72,
    energy: 0.62,
    baseDifficulty: 2.6,
    titlePrefix: '温柔',
    drumSteps: [1, 0, 0.2, 0, 0.6, 0, 0.2, 0, 1, 0, 0.25, 0, 0.6, 0, 0.25, 0],
    chordDegrees: [
      [0, 2, 4],
      [4, 1, 2],
      [5, 2, 4],
      [3, 0, 2]
    ]
  }
};

export function generateThemedLevel(themeInput: string, style: GeneratedMusicStyle, index: number): LevelConfig {
  const theme = normalizeTheme(themeInput);
  const config = styleConfigs[style];
  const duration = style === 'ballad' ? 56 : 48;
  const lyrics = makeLyrics(theme, style, duration);
  const song = makeGeneratedSong(config, lyrics, duration);

  return {
    id: `generated-${style}-${Date.now()}`,
    index,
    title: `${config.titlePrefix} · ${theme}`,
    description: `按“${theme}”生成的原创中文音乐关卡。`,
    source: 'generated',
    bpm: config.bpm,
    duration,
    targetScore: Math.max(180, Math.round(song.spawns.length * 8.5)),
    baseDifficulty: config.baseDifficulty,
    lives: style === 'electro' || style === 'rock' ? 4 : 5,
    palette: config.palette,
    tree: { x: 50, y: 12 },
    lyrics,
    song,
    vocalMode: 'off'
  };
}

function makeGeneratedSong(config: StyleConfig, lyrics: LyricLine[], duration: number): SongProfile {
  const beat = 60 / config.bpm;
  const totalBeats = Math.floor(duration / beat);
  const events: SongEvent[] = [];
  const spawns: SpawnEvent[] = [];
  const melodyDegrees = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 3, 4, 5, 4, 2, 0];

  for (let beatIndex = 0; beatIndex < totalBeats; beatIndex += 1) {
    const time = Number((beatIndex * beat).toFixed(3));
    const step = beatIndex % 16;
    const barBeat = beatIndex % 4;
    const bar = Math.floor(beatIndex / 4);
    const drum = config.drumSteps[step] ?? 0;
    const sectionBoost = time > duration * 0.34 && time < duration * 0.82 ? 1.16 : 0.92;
    const energy = Math.min(1, config.energy * sectionBoost);

    if (barBeat === 0 || drum > 0.7) {
      events.push({ time, type: 'kick', strength: 0.75 * energy, pitch: config.root });
    }
    if (barBeat === 2) {
      events.push({ time: time + beat * 0.02, type: 'snare', strength: 0.58 * energy, pitch: 220 });
    }
    if (step % 2 === 1 || config.density > 1) {
      events.push({ time: time + beat * 0.48, type: 'hat', strength: 0.18 * energy, pitch: 2400 });
    }
    if (barBeat === 0) {
      const chord = config.chordDegrees[bar % config.chordDegrees.length];
      for (const degree of chord) {
        events.push({ time: time + beat * 0.05, type: 'pad', strength: 0.18 * energy, pitch: config.root * config.scale[degree % config.scale.length] });
      }
      events.push({ time: time + beat * 0.02, type: 'bass', strength: 0.5 * energy, pitch: config.root * 0.5 * config.scale[chord[0] % config.scale.length] });
    }
    if (step % (config.density > 1.05 ? 2 : 4) === 0) {
      const degree = melodyDegrees[(beatIndex + bar) % melodyDegrees.length];
      events.push({ time: time + beat * 0.12, type: 'melody', strength: 0.32 * energy, pitch: config.root * config.scale[degree % config.scale.length] });
    }
    if (time > 1.1 && barBeat === 0) {
      spawns.push({ time: Number((time + beat * 0.42).toFixed(3)), count: energy > 0.9 ? 2 : 1, allowBomb: false, strength: energy });
    }
  }

  for (const [lineIndex, line] of lyrics.entries()) {
    const syllableCount = Math.max(4, Math.min(10, line.text.length));
    const noteGap = line.duration / syllableCount;
    for (let note = 0; note < syllableCount; note += 1) {
      const degree = melodyDegrees[(lineIndex * 3 + note) % melodyDegrees.length];
      events.push({
        time: Number((line.time + note * noteGap).toFixed(3)),
        type: 'vocal',
        strength: 0.34 + (lineIndex % 4 === 3 ? 0.12 : 0),
        pitch: config.root * config.scale[degree % config.scale.length]
      });
    }
    spawns.push({
      time: Number((line.time + 0.45).toFixed(3)),
      count: lineIndex % 4 === 3 ? 2 : 1,
      allowBomb: false,
      strength: lineIndex % 4 === 3 ? 0.9 : 0.65
    });
  }

  return {
    root: config.root,
    scale: config.scale,
    sections: [
      { start: 0, end: duration * 0.35, density: config.density * 0.82, energy: config.energy * 0.78, melody: [], drums: config.drumSteps, bombAccent: 1.8 },
      { start: duration * 0.35, end: duration * 0.82, density: config.density, energy: config.energy, melody: [], drums: config.drumSteps, bombAccent: 1.5 },
      { start: duration * 0.82, end: duration, density: config.density * 1.05, energy: Math.min(1, config.energy * 1.08), melody: [], drums: config.drumSteps, bombAccent: 1.35 }
    ],
    events: events.sort((a, b) => a.time - b.time),
    spawns: spawns.sort((a, b) => a.time - b.time)
  };
}

function makeLyrics(theme: string, style: GeneratedMusicStyle, duration: number): LyricLine[] {
  const lineStep = duration / 12;
  const hooks = style === 'ballad'
    ? ['轻轻唱', '慢慢亮', '别遗忘']
    : style === 'rock'
      ? ['一起闯', '别退让', '向前唱']
      : style === 'electro'
        ? ['跟着光', '跟着浪', '跟着节拍摇晃']
        : ['啦啦啦', '跟着唱', '心发光'];
  const lines = [
    `${theme}在夜色里开场`,
    `第一拍落在手掌`,
    `把心事切成一道光`,
    `${hooks[0]} ${theme}不慌张`,
    `风吹过熟悉的街巷`,
    `鼓点把笑声点亮`,
    `${hooks[1]} 水果飞到中央`,
    `手刀划过新的方向`,
    `副歌再高一点点`,
    `${theme}陪我唱到明天`,
    `${hooks[2]} 收住这一刀`,
    `最后一拍赢下全场`
  ];

  return lines.map((text, index) => ({
    time: Number((0.6 + index * lineStep).toFixed(2)),
    duration: Math.max(2.4, Math.min(4.6, lineStep * 0.82)),
    text
  }));
}

function normalizeTheme(theme: string): string {
  const cleaned = theme.trim().replace(/\s+/g, ' ').slice(0, 12);
  return cleaned || '夏日果园';
}
