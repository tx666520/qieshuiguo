import { describe, expect, it } from 'vitest';
import { GameState } from '../src/engine/gameState';
import { getDifficulty, levels } from '../src/engine/levels';

describe('song-driven levels', () => {
  it('builds audible song events and spawn timelines for every level', () => {
    for (const level of levels) {
      expect(level.duration).toBeGreaterThanOrEqual(40);
      expect(level.duration).toBeLessThanOrEqual(45);
      expect(level.lyrics.length).toBeGreaterThanOrEqual(10);
      expect(level.song.events.length).toBeGreaterThan(40);
      expect(level.song.spawns.length).toBeGreaterThan(10);
      expect(level.song.spawns[0].time).toBeGreaterThan(0.5);
      expect(level.song.spawns.at(-1)!.time).toBeLessThanOrEqual(level.duration);
    }
  });

  it('uses the song spawn timeline to create fruit during a level', () => {
    const game = new GameState(1280, 720);
    game.startLevel(levels[0], getDifficulty('normal'));
    for (let i = 0; i < 150; i += 1) {
      game.update(1 / 60, [], { maxFruitCount: 8, particleQuality: 0 });
    }
    expect(game.snapshot().fruits.length).toBeGreaterThan(0);
  });
});
