import type { LevelConfig, LyricLine } from './levels';

export type LyricState = {
  current: LyricLine | null;
  next: LyricLine | null;
  progress: number;
};

export function getLyricState(level: LevelConfig | null, elapsed: number): LyricState {
  if (!level || level.lyrics.length === 0) {
    return { current: null, next: null, progress: 0 };
  }

  const activeIndex = level.lyrics.findIndex((line) => elapsed >= line.time && elapsed < line.time + line.duration);
  if (activeIndex >= 0) {
    const current = level.lyrics[activeIndex];
    return {
      current,
      next: level.lyrics[activeIndex + 1] ?? null,
      progress: Math.min(1, Math.max(0, (elapsed - current.time) / current.duration))
    };
  }

  const nextIndex = level.lyrics.findIndex((line) => line.time > elapsed);
  if (nextIndex >= 0) {
    return {
      current: level.lyrics[nextIndex],
      next: level.lyrics[nextIndex + 1] ?? null,
      progress: 0
    };
  }

  const last = level.lyrics.at(-1) ?? null;
  return {
    current: last,
    next: null,
    progress: 1
  };
}
