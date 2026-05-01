export type DifficultyId = 'chill' | 'normal' | 'hard';

export type DifficultyConfig = {
  id: DifficultyId;
  label: string;
  rhythmScale: number;
  scoreMultiplier: number;
  targetMultiplier: number;
  fruitMultiplier: number;
  bombMultiplier: number;
  speedMultiplier: number;
  fruitSizeMultiplier: number;
  bombEvery: number;
  bombChance: number;
  livesBonus: number;
};

export type LevelConfig = {
  id: string;
  index: number;
  title: string;
  description: string;
  source?: 'builtin' | 'imported' | 'generated';
  bpm: number;
  duration: number;
  targetScore: number;
  baseDifficulty: number;
  lives: number;
  palette: [string, string];
  tree: { x: number; y: number; parent?: string };
  lyrics: LyricLine[];
  song: SongProfile;
  audioUrl?: string;
  audioBuffer?: AudioBuffer;
  vocalMode?: 'off' | 'speech';
  style?: string;
  category?: string;
  karaoke?: boolean;
  playMode?: 'solo' | 'duo' | 'endless';
  playModeLabel?: string;
  playModeFruitMultiplier?: number;
  endless?: boolean;
  credits?: {
    artist: string;
    license: string;
    sourceUrl: string;
  };
};

export type LyricLine = {
  time: number;
  duration: number;
  text: string;
};

export type SongEventType = 'kick' | 'snare' | 'hat' | 'melody' | 'bass' | 'accent' | 'break' | 'pad' | 'chord' | 'vocal';

export type SongEvent = {
  time: number;
  type: SongEventType;
  strength: number;
  pitch: number;
};

export type SpawnEvent = {
  time: number;
  count: number;
  allowBomb: boolean;
  strength: number;
};

export type SongProfile = {
  root: number;
  scale: number[];
  sections: Array<{
    start: number;
    end: number;
    density: number;
    energy: number;
    melody: number[];
    drums: number[];
    bombAccent: number;
  }>;
  events: SongEvent[];
  spawns: SpawnEvent[];
};

export const difficulties: DifficultyConfig[] = [
  {
    id: 'chill',
    label: 'Chill',
    rhythmScale: 0.8,
    scoreMultiplier: 1.08,
    targetMultiplier: 0.72,
    fruitMultiplier: 0.68,
    bombMultiplier: 0.35,
    speedMultiplier: 0.86,
    fruitSizeMultiplier: 1.14,
    bombEvery: 10,
    bombChance: 0,
    livesBonus: 3
  },
  {
    id: 'normal',
    label: 'Normal',
    rhythmScale: 1,
    scoreMultiplier: 1,
    targetMultiplier: 1,
    fruitMultiplier: 1,
    bombMultiplier: 1,
    speedMultiplier: 1,
    fruitSizeMultiplier: 1,
    bombEvery: 10,
    bombChance: 0.02,
    livesBonus: 0
  },
  {
    id: 'hard',
    label: 'Hard',
    rhythmScale: 1.2,
    scoreMultiplier: 1,
    targetMultiplier: 1.28,
    fruitMultiplier: 1.65,
    bombMultiplier: 1.8,
    speedMultiplier: 1.22,
    fruitSizeMultiplier: 0.88,
    bombEvery: 10,
    bombChance: 0.12,
    livesBonus: -1
  }
];

type SongRecipe = Omit<SongProfile, 'events' | 'spawns'>;

function makeSong(bpm: number, duration: number, recipe: SongRecipe): SongProfile {
  const beat = 60 / bpm;
  const events: SongEvent[] = [];
  const spawns: SpawnEvent[] = [];
  const totalBeats = Math.floor(duration / beat);

  for (let beatIndex = 0; beatIndex < totalBeats; beatIndex += 1) {
    const time = Number((beatIndex * beat).toFixed(3));
    const section = recipe.sections.find((item) => time >= item.start && time < item.end) ?? recipe.sections.at(-1)!;
    const step = beatIndex % 16;
    const barBeat = beatIndex % 4;
    const drum = section.drums[step] ?? 0;
    const melodyDegree = section.melody[step] ?? -1;
    const downbeat = barBeat === 0;
    const backbeat = barBeat === 2;

    if (drum > 0 || downbeat) {
      events.push({ time, type: 'kick', strength: downbeat ? 0.9 * section.energy : 0.48 * drum * section.energy, pitch: recipe.root });
    }
    if (backbeat && section.energy > 0.6) {
      events.push({ time: time + beat * 0.02, type: 'snare', strength: 0.62 * section.energy, pitch: 220 });
    }
    if (step % 2 === 1 && section.density > 0.8) {
      events.push({ time: time + beat * 0.5, type: 'hat', strength: 0.22 * section.energy, pitch: 2200 });
    }
    if (melodyDegree >= 0) {
      const pitch = recipe.root * recipe.scale[melodyDegree % recipe.scale.length];
      events.push({ time: time + beat * 0.12, type: 'melody', strength: 0.42 * section.energy, pitch });
    }
    if (downbeat) {
      events.push({ time: time + beat * 0.04, type: 'bass', strength: 0.42 * section.energy, pitch: recipe.root * 0.5 });
    }

    const shouldSpawn = time > 1.2 && (beatIndex % 4 === 0 || (melodyDegree >= 0 && beatIndex % 8 === 2));
    if (shouldSpawn) {
      const accent = drum >= section.bombAccent || (downbeat && section.energy > 0.86);
      const count = Math.min(2, Math.max(1, Math.round((drum + section.density + (melodyDegree >= 0 ? 0.35 : 0)) / 1.65)));
      spawns.push({
        time: Number((time + beat * 0.42).toFixed(3)),
        count,
        allowBomb: time > 6 && accent,
        strength: Math.min(1, section.energy * (accent ? 1 : 0.72))
      });
    }
  }

  return {
    ...recipe,
    events,
    spawns
  };
}

function lyricSong(bpm: number, duration: number, recipe: SongRecipe, lyrics: LyricLine[], intensity: number): SongProfile {
  const song = makeSong(bpm, duration, recipe);
  const beat = 60 / bpm;
  const lyricSpawns = lyrics.flatMap((line, index): SpawnEvent[] => {
    const phraseStart = Number((line.time + 0.45).toFixed(3));
    const phraseMiddle = Number((line.time + line.duration * 0.58).toFixed(3));
    const emphasis = index % 4 === 3 || line.text.includes('啦') || line.text.includes('光');
    return [
      {
        time: phraseStart,
        count: emphasis ? 2 : 1,
        allowBomb: false,
        strength: emphasis ? 0.78 : 0.58
      },
      ...(line.duration > 3.4 && intensity > 0.8
        ? [
            {
              time: phraseMiddle,
              count: 1,
              allowBomb: false,
              strength: 0.48
            }
          ]
        : [])
    ];
  });
  const supportingSpawns = song.spawns
    .filter((spawn, index) => index % (intensity > 1.1 ? 5 : 7) === 0)
    .map((spawn, index) => ({
      ...spawn,
      count: 1,
      allowBomb: intensity > 1.15 && index % 5 === 4 && spawn.time > 16,
      strength: spawn.strength * 0.7
    }));

  const vocalMelody = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 5, 4, 2, 1, 0];
  const vocalEvents = lyrics.flatMap((line, lineIndex): SongEvent[] => {
    const noteCount = Math.max(4, Math.min(12, Math.ceil(line.text.length * 0.64)));
    const noteGap = line.duration / noteCount;
    return Array.from({ length: noteCount }, (_, noteIndex) => {
      const degree = vocalMelody[(lineIndex * 3 + noteIndex) % vocalMelody.length];
      return {
        time: Number((line.time + noteIndex * noteGap).toFixed(3)),
        type: 'vocal',
        strength: Math.min(1, 0.38 + intensity * 0.2 + (lineIndex % 4 === 3 ? 0.12 : 0)),
        pitch: recipe.root * recipe.scale[degree % recipe.scale.length]
      };
    });
  });
  const chordProgression = [
    [0, 2, 4],
    [4, 1, 2],
    [5, 2, 4],
    [3, 0, 2]
  ];
  const harmonyEvents: SongEvent[] = [];
  for (let beatIndex = 0; beatIndex * beat < duration; beatIndex += 4) {
    const time = Number((beatIndex * beat + beat * 0.04).toFixed(3));
    const section = recipe.sections.find((item) => time >= item.start && time < item.end) ?? recipe.sections.at(-1)!;
    const chord = chordProgression[Math.floor(beatIndex / 4) % chordProgression.length];
    for (const degree of chord) {
      harmonyEvents.push({
        time,
        type: 'pad',
        strength: Math.min(1, 0.22 + section.energy * 0.18),
        pitch: recipe.root * recipe.scale[degree % recipe.scale.length]
      });
    }
  }

  return {
    ...song,
    events: [...song.events, ...harmonyEvents, ...vocalEvents].sort((a, b) => a.time - b.time),
    spawns: [...lyricSpawns, ...supportingSpawns].sort((a, b) => a.time - b.time)
  };
}

const majorPentatonic = [1, 1.125, 1.25, 1.5, 1.667, 2];
const minorPulse = [1, 1.189, 1.335, 1.498, 1.782, 2];

const morningLyrics: LyricLine[] = [
  { time: 0.6, duration: 3.6, text: '早安的风吹过窗边' },
  { time: 4.4, duration: 3.5, text: '一颗果子亮在眼前' },
  { time: 8.1, duration: 3.8, text: '跟着节拍轻轻挥刀' },
  { time: 12.0, duration: 3.7, text: '把甜甜心情切成片' },
  { time: 16.0, duration: 3.7, text: '啦啦啦 今天会更鲜' },
  { time: 20.0, duration: 3.6, text: '啦啦啦 唱到云里面' },
  { time: 23.9, duration: 3.9, text: '手心有光 刀锋有线' },
  { time: 28.0, duration: 4.0, text: '轻轻一划 快乐出现' },
  { time: 32.2, duration: 3.8, text: '别急别慌 跟着旋律' },
  { time: 36.2, duration: 4.2, text: '唱完这句 就到终点' }
];

const orangeLyrics: LyricLine[] = [
  { time: 0.5, duration: 3.2, text: '橘色灯光跳起来' },
  { time: 3.9, duration: 3.1, text: '小小舞台为你开' },
  { time: 7.2, duration: 3.4, text: '一拍一颗飞过来' },
  { time: 10.8, duration: 3.4, text: '唱着歌就切开' },
  { time: 14.4, duration: 3.5, text: '啦啦啦 节奏不算快' },
  { time: 18.1, duration: 3.3, text: '啦啦啦 笑声落下来' },
  { time: 21.6, duration: 3.4, text: '手刀划过风的海' },
  { time: 25.2, duration: 3.5, text: '果汁像星星盛开' },
  { time: 29.0, duration: 3.4, text: '副歌再唱一遍来' },
  { time: 32.6, duration: 3.2, text: '别怕炸弹慢慢躲开' },
  { time: 36.0, duration: 4.0, text: '最后一句 给你喝彩' }
];

const neonLyrics: LyricLine[] = [
  { time: 0.5, duration: 3.0, text: '霓虹在夜色里发光' },
  { time: 3.8, duration: 3.1, text: '你的手刀划过前方' },
  { time: 7.1, duration: 3.2, text: '别追太快 听见鼓响' },
  { time: 10.5, duration: 3.3, text: '一颗一颗稳稳接上' },
  { time: 14.0, duration: 3.2, text: '啦啦啦 光在转弯' },
  { time: 17.4, duration: 3.3, text: '啦啦啦 心在发烫' },
  { time: 21.0, duration: 3.4, text: '切开蓝色的月亮' },
  { time: 24.7, duration: 3.2, text: '躲开黑色的声响' },
  { time: 28.1, duration: 3.3, text: '最后一段慢慢唱' },
  { time: 31.7, duration: 3.4, text: '分数跟着旋律上涨' },
  { time: 35.4, duration: 4.4, text: '收住刀光 胜利登场' }
];

const moonLyrics: LyricLine[] = [
  { time: 0.6, duration: 3.2, text: '月光落进小厨房' },
  { time: 4.0, duration: 3.3, text: '砧板轻轻在发亮' },
  { time: 7.5, duration: 3.4, text: '慢半拍也没关系' },
  { time: 11.1, duration: 3.4, text: '听见鼓点再出刀' },
  { time: 14.8, duration: 3.4, text: '一颗苹果转个弯' },
  { time: 18.4, duration: 3.5, text: '一片星星落手上' },
  { time: 22.1, duration: 3.4, text: '啦啦啦 别切太慌' },
  { time: 25.8, duration: 3.5, text: '啦啦啦 跟着光晃' },
  { time: 29.5, duration: 3.4, text: '这一段留给副歌' },
  { time: 33.1, duration: 3.7, text: '果汁开成一束光' },
  { time: 37.0, duration: 4.2, text: '月亮也为你鼓掌' }
];

const radioLyrics: LyricLine[] = [
  { time: 0.5, duration: 3.0, text: '电波穿过水果摊' },
  { time: 3.8, duration: 3.2, text: '今晚频道有点甜' },
  { time: 7.2, duration: 3.1, text: '左边一拍右边一闪' },
  { time: 10.6, duration: 3.3, text: '手刀别追得太远' },
  { time: 14.2, duration: 3.1, text: '啦啦啦 声音转圈' },
  { time: 17.6, duration: 3.2, text: '啦啦啦 亮过夏天' },
  { time: 21.1, duration: 3.3, text: '炸弹来了先躲开' },
  { time: 24.7, duration: 3.2, text: '甜的节拍再切开' },
  { time: 28.2, duration: 3.4, text: '副歌还在往前飞' },
  { time: 31.9, duration: 3.4, text: '分数慢慢追上来' },
  { time: 35.6, duration: 4.5, text: '最后一拍 刀光收回来' }
];

const westLyrics: LyricLine[] = [
  { time: 0.4, duration: 3.2, text: '真人声歌曲开始' },
  { time: 3.8, duration: 3.2, text: '听见伴奏和歌声' },
  { time: 7.2, duration: 3.2, text: '水果跟着节奏飞' },
  { time: 10.6, duration: 3.2, text: '副歌来了再挥刀' },
  { time: 14.0, duration: 3.4, text: '别急着乱切' },
  { time: 17.6, duration: 3.3, text: '跟着人声走' },
  { time: 21.2, duration: 3.4, text: '鼓点亮了就出手' },
  { time: 24.9, duration: 3.4, text: '看到炸弹先让开' },
  { time: 28.6, duration: 3.5, text: '最后一段继续唱' },
  { time: 32.4, duration: 3.5, text: '保持节奏别慌张' },
  { time: 36.2, duration: 4.2, text: '唱完收刀赢下这一场' }
];

export const levels: LevelConfig[] = [
  {
    id: 'groove-garden',
    index: 1,
    title: '早安果园',
    description: '轻松开嗓，跟着歌词慢慢切。',
    bpm: 92,
    duration: 45,
    targetScore: 130,
    baseDifficulty: 1.2,
    lives: 5,
    palette: ['#13251f', '#253b31'],
    tree: { x: 50, y: 84 },
    lyrics: morningLyrics,
    vocalMode: 'off',
    song: lyricSong(92, 45, {
      root: 196,
      scale: majorPentatonic,
      sections: [
        { start: 0, end: 12, density: 0.62, energy: 0.52, melody: [0, -1, 2, -1, 4, -1, 2, -1, 0, -1, 1, -1, 2, -1, -1, -1], drums: [1, 0, 0, 0, 1, 0, 0, 0.4, 1, 0, 0.5, 0, 1, 0, 0, 0], bombAccent: 2 },
        { start: 12, end: 31, density: 0.86, energy: 0.74, melody: [0, 1, 2, -1, 4, -1, 2, 1, 0, -1, 2, 4, 5, -1, 4, -1], drums: [1, 0, 0.5, 0, 1, 0.5, 0, 0.5, 1, 0, 0.5, 0, 1, 0, 0.75, 0], bombAccent: 1.8 },
        { start: 31, end: 45, density: 0.92, energy: 0.82, melody: [0, 2, 4, -1, 5, 4, 2, 1, 0, 2, -1, 4, 5, -1, 2, -1], drums: [1, 0.5, 0.5, 0, 1, 0.75, 0.5, 0, 1, 0, 0.75, 0.5, 1, 0.5, 0.75, 0], bombAccent: 1.65 }
      ]
    }, morningLyrics, 0.7)
  },
  {
    id: 'citrus-sprint',
    index: 2,
    title: '橘子舞台',
    description: '副歌更亮，但仍然适合边唱边玩。',
    bpm: 118,
    duration: 42,
    targetScore: 210,
    baseDifficulty: 3.3,
    lives: 5,
    palette: ['#1f1a12', '#3a2c19'],
    tree: { x: 30, y: 62, parent: 'groove-garden' },
    lyrics: orangeLyrics,
    vocalMode: 'off',
    song: lyricSong(118, 42, {
      root: 220,
      scale: majorPentatonic,
      sections: [
        { start: 0, end: 10, density: 0.78, energy: 0.66, melody: [0, -1, 2, 3, -1, 4, 2, -1, 0, 2, -1, 3, 4, -1, 2, -1], drums: [1, 0, 0.5, 0, 1, 0, 0.5, 0.5, 1, 0, 0.5, 0, 1, 0, 0.75, 0], bombAccent: 1.75 },
        { start: 10, end: 30, density: 1.08, energy: 0.86, melody: [0, 2, 4, 2, 5, -1, 4, 2, 0, 2, 4, -1, 5, 4, 2, -1], drums: [1, 0.5, 0.5, 0, 1, 0.5, 0.75, 0.5, 1, 0, 0.75, 0.5, 1, 0.5, 1, 0], bombAccent: 1.55 },
        { start: 30, end: 42, density: 1.18, energy: 0.92, melody: [5, 4, 2, 0, 4, 2, 1, -1, 5, 4, 2, 0, 4, -1, 2, -1], drums: [1, 0.75, 0.5, 0.5, 1, 0.75, 0.75, 0, 1, 0.5, 1, 0.5, 1, 0.75, 1, 0], bombAccent: 1.45 }
      ]
    }, orangeLyrics, 0.95)
  },
  {
    id: 'moon-kitchen',
    index: 3,
    title: '月光厨房',
    description: '更稳的中速曲，适合练手刀节奏。',
    bpm: 104,
    duration: 43,
    targetScore: 230,
    baseDifficulty: 3.8,
    lives: 5,
    palette: ['#151d25', '#263746'],
    tree: { x: 70, y: 62, parent: 'groove-garden' },
    lyrics: moonLyrics,
    vocalMode: 'off',
    song: lyricSong(104, 43, {
      root: 207.65,
      scale: majorPentatonic,
      sections: [
        { start: 0, end: 12, density: 0.72, energy: 0.62, melody: [0, -1, 1, -1, 2, -1, 4, -1, 2, -1, 1, -1, 0, -1, -1, -1], drums: [1, 0, 0.4, 0, 1, 0, 0.4, 0, 1, 0, 0.4, 0, 1, 0, 0.6, 0], bombAccent: 1.8 },
        { start: 12, end: 31, density: 0.98, energy: 0.8, melody: [0, 1, 2, -1, 4, 2, 1, -1, 0, 2, 4, -1, 5, 4, 2, -1], drums: [1, 0.5, 0.5, 0, 1, 0.5, 0.6, 0, 1, 0, 0.7, 0.5, 1, 0.5, 0.7, 0], bombAccent: 1.55 },
        { start: 31, end: 43, density: 1.04, energy: 0.86, melody: [5, 4, 2, 1, 4, 2, 1, -1, 5, 4, 2, 0, 4, -1, 2, -1], drums: [1, 0.5, 0.7, 0.5, 1, 0.7, 0.7, 0, 1, 0.5, 0.8, 0.5, 1, 0.5, 0.8, 0], bombAccent: 1.45 }
      ]
    }, moonLyrics, 0.86)
  },
  {
    id: 'neon-frenzy',
    index: 4,
    title: '霓虹手刀',
    description: '稍快一点的收官曲，炸弹依然克制。',
    bpm: 146,
    duration: 44,
    targetScore: 320,
    baseDifficulty: 6.2,
    lives: 4,
    palette: ['#171426', '#292039'],
    tree: { x: 35, y: 32, parent: 'citrus-sprint' },
    lyrics: neonLyrics,
    vocalMode: 'off',
    song: lyricSong(146, 44, {
      root: 174.61,
      scale: minorPulse,
      sections: [
        { start: 0, end: 9, density: 0.9, energy: 0.74, melody: [0, 2, -1, 3, 4, -1, 3, 2, 0, 2, 4, -1, 5, -1, 4, -1], drums: [1, 0.5, 0.5, 0, 1, 0.5, 0.75, 0, 1, 0.5, 0.75, 0.5, 1, 0, 0.75, 0], bombAccent: 1.55 },
        { start: 9, end: 31, density: 1.28, energy: 0.96, melody: [0, 2, 3, 4, 5, 4, 3, 2, 0, 2, 3, -1, 5, 4, 3, -1], drums: [1, 0.75, 0.75, 0.5, 1, 1, 0.75, 0.5, 1, 0.75, 1, 0.5, 1, 0.75, 1, 0.5], bombAccent: 1.35 },
        { start: 31, end: 44, density: 1.42, energy: 1, melody: [5, 4, 3, 2, 5, 4, 3, 2, 0, 2, 3, 4, 5, -1, 4, -1], drums: [1, 1, 0.75, 0.75, 1, 1, 1, 0.5, 1, 0.75, 1, 0.75, 1, 1, 1, 0.5], bombAccent: 1.25 }
      ]
    }, neonLyrics, 1.15)
  },
  {
    id: 'radio-juice',
    index: 5,
    title: '电波果汁',
    description: '节奏更亮，保持可玩但更有舞感。',
    bpm: 132,
    duration: 44,
    targetScore: 330,
    baseDifficulty: 5.4,
    lives: 4,
    palette: ['#161827', '#28324d'],
    tree: { x: 72, y: 28, parent: 'moon-kitchen' },
    lyrics: radioLyrics,
    vocalMode: 'off',
    song: lyricSong(132, 44, {
      root: 185,
      scale: minorPulse,
      sections: [
        { start: 0, end: 10, density: 0.84, energy: 0.72, melody: [0, 2, -1, 3, 4, -1, 3, -1, 0, 2, 4, -1, 5, -1, 4, -1], drums: [1, 0.5, 0.5, 0, 1, 0.5, 0.5, 0, 1, 0, 0.7, 0.5, 1, 0, 0.7, 0], bombAccent: 1.6 },
        { start: 10, end: 31, density: 1.16, energy: 0.9, melody: [0, 2, 3, -1, 5, 4, 3, 2, 0, 2, 3, -1, 5, 4, 3, -1], drums: [1, 0.7, 0.7, 0.4, 1, 0.8, 0.7, 0.4, 1, 0.5, 0.9, 0.5, 1, 0.7, 0.9, 0.4], bombAccent: 1.38 },
        { start: 31, end: 44, density: 1.24, energy: 0.94, melody: [5, 4, 3, 2, 5, 4, 3, -1, 0, 2, 3, 4, 5, -1, 4, -1], drums: [1, 0.8, 0.8, 0.5, 1, 0.9, 0.8, 0.5, 1, 0.7, 1, 0.5, 1, 0.8, 1, 0.5], bombAccent: 1.3 }
      ]
    }, radioLyrics, 1.05)
  },
  {
    id: 'west-forgotten-vocal',
    index: 6,
    title: 'West Forgotten',
    description: '真实人声和伴奏歌曲，进入时按音频能量重新生成节奏。',
    source: 'builtin',
    bpm: 112,
    duration: 42,
    targetScore: 280,
    baseDifficulty: 4.6,
    lives: 5,
    palette: ['#1d1714', '#3a2820'],
    tree: { x: 50, y: 12, parent: 'radio-juice' },
    lyrics: westLyrics,
    audioUrl: '/songs/west-forgotten-vocal.mp3',
    vocalMode: 'off',
    credits: {
      artist: 'Retimer / WrathGames Studio',
      license: 'CC-BY 3.0',
      sourceUrl: 'https://opengameart.org/content/wgs-music-31-west-forgotten-loops'
    },
    song: lyricSong(112, 42, {
      root: 196,
      scale: minorPulse,
      sections: [
        { start: 0, end: 10, density: 0.76, energy: 0.66, melody: [0, -1, 2, -1, 3, -1, 2, -1, 0, -1, 2, -1, 4, -1, -1, -1], drums: [1, 0, 0.4, 0, 1, 0, 0.4, 0, 1, 0, 0.5, 0, 1, 0, 0.6, 0], bombAccent: 1.7 },
        { start: 10, end: 30, density: 1.06, energy: 0.86, melody: [0, 2, 3, -1, 5, 4, 3, -1, 0, 2, 3, -1, 5, 4, 3, -1], drums: [1, 0.6, 0.6, 0.3, 1, 0.7, 0.7, 0, 1, 0.4, 0.8, 0.5, 1, 0.7, 0.8, 0], bombAccent: 1.45 },
        { start: 30, end: 42, density: 1.14, energy: 0.9, melody: [5, 4, 3, 2, 5, 4, 3, -1, 0, 2, 3, 4, 5, -1, 4, -1], drums: [1, 0.8, 0.7, 0.4, 1, 0.8, 0.8, 0.4, 1, 0.6, 1, 0.5, 1, 0.8, 1, 0.4], bombAccent: 1.34 }
      ]
    }, westLyrics, 1)
  }
];

export function getDifficulty(id: DifficultyId): DifficultyConfig {
  return difficulties.find((difficulty) => difficulty.id === id) ?? difficulties.find((difficulty) => difficulty.id === 'normal') ?? difficulties[0];
}

export function getLevel(id: string): LevelConfig {
  return levels.find((level) => level.id === id) ?? levels[0];
}
