import { describe, expect, it } from 'vitest';
import { generatedMusicStyles, generateThemedLevel } from '../src/engine/musicGenerator';

describe('original music generator', () => {
  it('creates a playable generated level from a theme and style', () => {
    const level = generateThemedLevel('夏天', 'citypop', 7);

    expect(level.source).toBe('generated');
    expect(level.index).toBe(7);
    expect(level.title).toContain('夏天');
    expect(level.lyrics.length).toBeGreaterThanOrEqual(12);
    expect(level.song.events.length).toBeGreaterThan(120);
    expect(level.song.spawns.length).toBeGreaterThan(20);
    expect(level.song.events.some((event) => event.type === 'vocal')).toBe(true);
    expect(level.song.events.some((event) => event.type === 'pad')).toBe(true);
    expect(level.song.spawns[0].time).toBeGreaterThan(0.5);
    expect(level.song.spawns.at(-1)!.time).toBeLessThanOrEqual(level.duration);
  });

  it('exposes selectable styles for the one-click generator', () => {
    expect(generatedMusicStyles.map((style) => style.id)).toEqual(['mandopop', 'citypop', 'electro', 'rock', 'ballad']);
    expect(generatedMusicStyles.every((style) => style.label.length > 0)).toBe(true);
  });
});
