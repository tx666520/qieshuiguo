import { describe, expect, it } from 'vitest';
import { GameState } from '../src/engine/gameState';
import { getDifficulty, levels } from '../src/engine/levels';

describe('GameState', () => {
  it('scores when a fruit is sliced by a segment', () => {
    const game = new GameState(800, 600);
    game.fruits.push({
      id: 1,
      kind: 'fruit',
      position: { x: 200, y: 200 },
      previousPosition: { x: 200, y: 200 },
      velocity: { x: 0, y: 0 },
      radius: 30,
      color: '#ff4f6d',
      accent: '#ffd166',
      rotation: 0,
      rotationSpeed: 0,
      sliced: false,
      missed: false
    });

    const events = game.update(0.016, [{ from: { x: 160, y: 200, t: 0, pressure: 1 }, to: { x: 240, y: 200, t: 16, pressure: 1 } }], {
      maxFruitCount: 5,
      particleQuality: 0
    });
    expect(events.sliced).toBe(1);
    expect(game.score).toBe(10);
  });

  it('loses a life when a fruit is missed', () => {
    const game = new GameState(800, 600);
    game.fruits.push({
      id: 1,
      kind: 'fruit',
      position: { x: 200, y: 650 },
      previousPosition: { x: 200, y: 650 },
      velocity: { x: 0, y: 100 },
      radius: 20,
      color: '#ff4f6d',
      accent: '#ffd166',
      rotation: 0,
      rotationSpeed: 0,
      sliced: false,
      missed: false
    });

    const events = game.update(3.1, [], { maxFruitCount: 0, particleQuality: 0 });
    expect(events.misses).toBe(1);
    expect(game.lives).toBe(2);
  });

  it('does not end a level early when the target score is reached', () => {
    const game = new GameState(800, 600);
    game.startLevel({ ...levels[0], targetScore: 10 }, getDifficulty('normal'));
    game.score = 10;
    game.update(0.016, [], { maxFruitCount: 0, particleQuality: 0 });
    expect(game.snapshot().levelComplete).toBe(false);
    expect(game.snapshot().isPaused).toBe(false);
  });

  it('marks a level complete at song end when the target score is reached', () => {
    const game = new GameState(800, 600);
    game.startLevel({ ...levels[0], duration: 1, targetScore: 10 }, getDifficulty('normal'));
    game.score = 10;
    game.update(1.1, [], { maxFruitCount: 0, particleQuality: 0 });
    expect(game.snapshot().levelComplete).toBe(true);
    expect(game.snapshot().isPaused).toBe(true);
  });

  it('marks a level failed when time runs out below the target score', () => {
    const game = new GameState(800, 600);
    game.startLevel({ ...levels[0], duration: 1, targetScore: 999 }, getDifficulty('normal'));
    game.update(1.1, [], { maxFruitCount: 0, particleQuality: 0 });
    expect(game.snapshot().levelFailed).toBe(true);
    expect(game.snapshot().isGameOver).toBe(true);
  });

  it('makes difficulty change lives and spawn pressure', () => {
    const level = {
      ...levels[0],
      song: {
        ...levels[0].song,
        spawns: Array.from({ length: 8 }, (_, index) => ({
          time: 0.1 + index * 0.05,
          count: 1,
          allowBomb: false,
          strength: 0.5
        }))
      }
    };
    const chill = new GameState(1280, 720);
    const hard = new GameState(1280, 720);

    chill.startLevel(level, getDifficulty('chill'));
    hard.startLevel(level, getDifficulty('hard'));
    chill.update(0.7, [], { maxFruitCount: 20, particleQuality: 0 });
    hard.update(0.7, [], { maxFruitCount: 20, particleQuality: 0 });

    expect(chill.snapshot().lives).toBeGreaterThan(hard.snapshot().lives);
    expect(hard.snapshot().fruits.length).toBeGreaterThan(chill.snapshot().fruits.length);
  });

  it('spawns one bomb after every ten launched fruits', () => {
    const game = new GameState(1280, 720);
    game.startLevel(
      {
        ...levels[0],
        song: {
          ...levels[0].song,
          spawns: [{ time: 0.1, count: 11, allowBomb: false, strength: 0.5 }]
        }
      },
      getDifficulty('normal')
    );

    game.update(0.2, [], { maxFruitCount: 20, particleQuality: 0 });

    const snapshot = game.snapshot();
    expect(snapshot.fruits.filter((fruit) => fruit.kind === 'fruit')).toHaveLength(10);
    expect(snapshot.fruits.filter((fruit) => fruit.kind === 'bomb')).toHaveLength(1);
  });

  it('keeps endless mode running after the song duration and loops spawns', () => {
    const game = new GameState(1280, 720);
    game.startLevel(
      {
        ...levels[0],
        duration: 4,
        targetScore: 50,
        endless: true,
        playMode: 'endless',
        playModeFruitMultiplier: 1.2,
        song: {
          ...levels[0].song,
          spawns: [{ time: 0.1, count: 1, allowBomb: false, strength: 0.5 }]
        }
      },
      getDifficulty('normal')
    );

    for (let i = 0; i < 300; i += 1) {
      game.update(1 / 60, [], { maxFruitCount: 12, particleQuality: 0, suppressMissPenalty: true });
    }

    const snapshot = game.snapshot();
    expect(snapshot.levelComplete).toBe(false);
    expect(snapshot.levelFailed).toBe(false);
    expect(snapshot.levelTimeLeft).toBeGreaterThan(1);
    expect(snapshot.fruits.length).toBeGreaterThan(0);
  });
});
