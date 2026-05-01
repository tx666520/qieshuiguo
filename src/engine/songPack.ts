import type { LevelConfig } from './levels';
import { publicAssetUrl } from './assets';
import { createTimelineSongProfile, parseLyrics } from './songImport';

export type SongPackEntry = {
  id: string;
  title: string;
  artist?: string;
  audio: string;
  lrc?: string;
  lyrics?: string;
  bpm?: number;
  duration?: number;
  targetScore?: number;
  baseDifficulty?: number;
  lives?: number;
  description?: string;
  license?: string;
  sourceUrl?: string;
  style?: string;
  category?: string;
  karaoke?: boolean;
};

export type SongPack = {
  songs: SongPackEntry[];
};

export async function loadSongPackLevels(startIndex: number): Promise<LevelConfig[]> {
  const pack = await fetchJson<SongPack>(publicAssetUrl('songs/song-pack.json'));
  if (!pack?.songs?.length) {
    return [];
  }

  const levels: LevelConfig[] = [];
  for (const [offset, entry] of pack.songs.entries()) {
    if (!entry.id || !entry.title || !entry.audio) {
      continue;
    }
    const duration = Math.max(8, Math.min(180, entry.duration ?? 60));
    const lyricsText = entry.lyrics ?? (entry.lrc ? await fetchText(publicAssetUrl(entry.lrc)) : '');
    const lyrics = parseLyrics(lyricsText, duration);
    const hasKaraokeLyrics = entry.karaoke ?? lyricsText.trim().length > 0;
    const bpm = Math.max(70, Math.min(190, entry.bpm ?? 112));
    const song = createTimelineSongProfile(duration, bpm, lyrics);
    const musicDifficulty = estimateMusicDifficulty(song.spawns.reduce((sum, spawn) => sum + spawn.count, 0), duration, bpm, entry.style);

    levels.push({
      id: `pack-${entry.id}`,
      index: startIndex + offset,
      title: entry.title,
      description: entry.description ?? `${entry.artist ? `${entry.artist} · ` : ''}授权歌曲关卡`,
      source: 'builtin',
      bpm,
      duration,
      targetScore: entry.targetScore ?? Math.max(120, Math.round(song.spawns.reduce((sum, spawn) => sum + spawn.count, 0) * (6.5 + musicDifficulty * 0.5))),
      baseDifficulty: entry.baseDifficulty ?? musicDifficulty,
      lives: entry.lives ?? (musicDifficulty > 5.6 ? 4 : 5),
      palette: ['#171923', '#2d3748'],
      tree: { x: 50, y: 10 + offset * 8 },
      lyrics,
      song,
      audioUrl: publicAssetUrl(entry.audio),
      vocalMode: 'off',
      style: entry.style,
      category: entry.category,
      karaoke: hasKaraokeLyrics,
      credits: entry.license || entry.sourceUrl || entry.artist
        ? {
            artist: entry.artist ?? 'Authorized song',
            license: entry.license ?? 'User provided authorization',
            sourceUrl: entry.sourceUrl ?? ''
          }
        : undefined
    });
  }

  return levels;
}

function estimateMusicDifficulty(spawnCount: number, duration: number, bpm: number, style = ''): number {
  const spawnRate = spawnCount / Math.max(1, duration);
  const bpmScore = Math.max(0, (bpm - 82) / 24);
  const densityScore = spawnRate * 2.8;
  const styleScore = /hard|dark|battle|rock|action|epic|electronic|电音|热血|暗夜/i.test(style)
    ? 0.6
    : /chill|calm|治愈|folk|民歌/i.test(style)
      ? -0.35
      : 0;
  return Math.max(1.2, Math.min(7.8, Number((1.25 + bpmScore + densityScore + styleScore).toFixed(1))));
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function fetchText(url: string): Promise<string> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      return '';
    }
    return await response.text();
  } catch {
    return '';
  }
}
