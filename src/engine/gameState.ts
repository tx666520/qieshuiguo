import type { DebugFlags, KnifeSegment, Vec2 } from '../types';
import { segmentCircleCollision } from './collision';
import {
  createFloatingText,
  createComboBurst,
  createExplosionBurst,
  createJuiceBurst,
  createLaunchEntity,
  createSlicePieces,
  type FloatingText,
  type FruitEntity,
  type HitMarker,
  type Particle,
  type SlicePiece
} from './entities';
import type { DifficultyConfig, LevelConfig } from './levels';

export type GameSnapshot = {
  score: number;
  lives: number;
  combo: number;
  fruits: FruitEntity[];
  particles: Particle[];
  slicePieces: SlicePiece[];
  hitMarkers: HitMarker[];
  floatingTexts: FloatingText[];
  isGameOver: boolean;
  isPaused: boolean;
  shake: number;
  flash: number;
  level: LevelConfig | null;
  difficulty: DifficultyConfig | null;
  levelElapsed: number;
  levelTimeLeft: number;
  targetScore: number;
  levelComplete: boolean;
  levelFailed: boolean;
};

export type GameEvents = {
  sliced: number;
  bombHits: number;
  misses: number;
};

export class GameState {
  private nextId = 1;
  private spawnTimer = 0;
  private elapsed = 0;
  private nextBeatTime = 0;
  private beatIndex = 0;
  private spawnCursor = 0;
  private spawnLoopOffset = 0;
  private spawnCarry = 0;
  private fruitSinceBomb = 0;
  private readonly gravity = 1500;
  private level: LevelConfig | null = null;
  private difficulty: DifficultyConfig | null = null;

  score = 0;
  lives = 3;
  combo = 1;
  fruits: FruitEntity[] = [];
  particles: Particle[] = [];
  slicePieces: SlicePiece[] = [];
  hitMarkers: HitMarker[] = [];
  floatingTexts: FloatingText[] = [];
  isGameOver = false;
  isPaused = false;
  levelComplete = false;
  levelFailed = false;
  shake = 0;
  flash = 0;
  lastCollisionMs = 0;

  constructor(
    private width: number,
    private height: number
  ) {}

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  restart(): void {
    this.nextId = 1;
    this.spawnTimer = 0;
    this.elapsed = 0;
    this.nextBeatTime = 0;
    this.beatIndex = 0;
    this.spawnCursor = 0;
    this.spawnLoopOffset = 0;
    this.spawnCarry = 0;
    this.fruitSinceBomb = 0;
    this.score = 0;
    this.lives = this.level && this.difficulty ? Math.max(1, this.level.lives + this.difficulty.livesBonus) : 3;
    this.combo = 1;
    this.fruits = [];
    this.particles = [];
    this.slicePieces = [];
    this.hitMarkers = [];
    this.floatingTexts = [];
    this.isGameOver = false;
    this.isPaused = false;
    this.levelComplete = false;
    this.levelFailed = false;
    this.shake = 0;
    this.flash = 0;
  }

  startLevel(level: LevelConfig, difficulty: DifficultyConfig): void {
    this.level = level;
    this.difficulty = difficulty;
    this.restart();
  }

  setPaused(paused: boolean): void {
    if (!this.isGameOver) {
      this.isPaused = paused;
    }
  }

  update(
    dt: number,
    knifeSegments: KnifeSegment[],
    options: { maxFruitCount: number; particleQuality: number; debugFlags?: DebugFlags; suppressMissPenalty?: boolean; suppressLevelEnd?: boolean }
  ): GameEvents {
    const events: GameEvents = { sliced: 0, bombHits: 0, misses: 0 };
    if (this.isPaused || this.isGameOver) {
      return events;
    }

    this.elapsed += dt;
    this.spawnTimer -= dt;
    this.spawnEntities(options.maxFruitCount);

    for (const fruit of this.fruits) {
      fruit.previousPosition = { ...fruit.position };
      fruit.velocity.y += this.gravity * dt;
      fruit.position.x += fruit.velocity.x * dt;
      fruit.position.y += fruit.velocity.y * dt;
      fruit.rotation += fruit.rotationSpeed * dt;
    }

    const collisionStart = performance.now();
    this.resolveCollisions(knifeSegments, options.particleQuality, events);
    this.lastCollisionMs = performance.now() - collisionStart;

    for (const fruit of this.fruits) {
      if (!fruit.sliced && !fruit.missed && fruit.position.y - fruit.radius > this.height + 24) {
        fruit.missed = true;
        if (fruit.kind === 'fruit' && this.elapsed > 3 && !options.suppressMissPenalty) {
          this.lives -= 1;
          this.combo = 1;
          events.misses += 1;
        }
      }
    }

    for (const particle of this.particles) {
      particle.velocity.y += this.gravity * 0.6 * dt;
      particle.position.x += particle.velocity.x * dt;
      particle.position.y += particle.velocity.y * dt;
      particle.life -= dt;
    }

    for (const piece of this.slicePieces) {
      piece.velocity.y += this.gravity * 0.72 * dt;
      piece.position.x += piece.velocity.x * dt;
      piece.position.y += piece.velocity.y * dt;
      piece.rotation += piece.rotationSpeed * dt;
      piece.life -= dt;
    }

    for (const marker of this.hitMarkers) {
      marker.life -= dt;
    }

    for (const text of this.floatingTexts) {
      text.position.x += text.velocity.x * dt;
      text.position.y += text.velocity.y * dt;
      text.velocity.y += 180 * dt;
      text.life -= dt;
    }

    this.shake = Math.max(0, this.shake - dt * 3.8);
    this.flash = Math.max(0, this.flash - dt * 2.8);
    this.particles = this.particles.filter((particle) => particle.life > 0);
    this.slicePieces = this.slicePieces.filter((piece) => piece.life > 0);
    this.hitMarkers = this.hitMarkers.filter((marker) => marker.life > 0);
    this.floatingTexts = this.floatingTexts.filter((text) => text.life > 0);
    this.fruits = this.fruits.filter((fruit) => !fruit.sliced && !fruit.missed);

    if (this.lives <= 0) {
      this.lives = 0;
      this.isGameOver = true;
      this.levelFailed = true;
    }

    if (this.level && !this.level.endless && !options.suppressLevelEnd && !this.levelComplete && !this.levelFailed && this.elapsed >= this.level.duration) {
      if (this.score >= this.level.targetScore) {
        this.levelComplete = true;
        this.isPaused = true;
      } else {
        this.levelFailed = true;
        this.isGameOver = true;
      }
    }

    return events;
  }

  snapshot(): GameSnapshot {
    return {
      score: this.score,
      lives: this.lives,
      combo: this.combo,
      fruits: this.fruits,
      particles: this.particles,
      slicePieces: this.slicePieces,
      hitMarkers: this.hitMarkers,
      floatingTexts: this.floatingTexts,
      isGameOver: this.isGameOver,
      isPaused: this.isPaused,
      shake: this.shake,
      flash: this.flash,
      level: this.level,
      difficulty: this.difficulty,
      levelElapsed: this.elapsed,
      levelTimeLeft: this.level?.endless ? this.elapsed : this.level ? Math.max(0, this.level.duration - this.elapsed) : 0,
      targetScore: this.level?.targetScore ?? 0,
      levelComplete: this.levelComplete,
      levelFailed: this.levelFailed
    };
  }

  private spawnEntities(maxFruitCount: number): void {
    if (this.level && this.difficulty) {
      this.spawnLevelEntities(maxFruitCount);
      return;
    }

    const difficulty = Math.min(8, this.elapsed / 22);
    const spawnEvery = Math.max(0.48, 1.08 - difficulty * 0.05);
    if (this.spawnTimer <= 0 && this.fruits.length < maxFruitCount) {
      const waveCount = Math.random() < 0.18 + difficulty * 0.02 ? 2 : 1;
      for (let i = 0; i < waveCount && this.fruits.length < maxFruitCount; i += 1) {
        this.addLaunchEntity(difficulty, this.elapsed > 6);
      }
      this.spawnTimer = spawnEvery;
    }
  }

  private spawnLevelEntities(maxFruitCount: number): void {
    if (!this.level || !this.difficulty) {
      return;
    }

    if (this.level.song.spawns.length === 0) {
      return;
    }

    while (this.spawnCursor < this.level.song.spawns.length && this.fruits.length < maxFruitCount) {
      const spawn = this.level.song.spawns[this.spawnCursor];
      const scheduledTime = spawn.time + this.spawnLoopOffset;
      if (scheduledTime > this.elapsed) {
        break;
      }
      const modeFruitMultiplier = this.level.playModeFruitMultiplier ?? 1;
      const scaledCount = spawn.count * this.difficulty.fruitMultiplier * modeFruitMultiplier + this.spawnCarry;
      const count = Math.max(0, Math.floor(scaledCount));
      this.spawnCarry = scaledCount - count;
      for (let i = 0; i < count && this.fruits.length < maxFruitCount; i += 1) {
        const bombEvery = Math.max(3, this.difficulty.bombEvery);
        const forceBomb = this.fruitSinceBomb >= bombEvery;
        const rhythmDifficulty = this.level.baseDifficulty * this.difficulty.rhythmScale;
        const launchDifficulty = (rhythmDifficulty + spawn.strength * 2.2) * this.difficulty.speedMultiplier;
        this.addLaunchEntity(launchDifficulty, spawn.allowBomb || this.elapsed > 3, forceBomb);
      }
      this.spawnCursor += 1;
      if (this.level.endless && this.spawnCursor >= this.level.song.spawns.length) {
        this.spawnCursor = 0;
        this.spawnLoopOffset += Math.max(4, this.level.duration);
      }
    }
  }

  private addLaunchEntity(difficulty: number, allowBomb: boolean, forceBomb = false): void {
    const bombEvery = this.difficulty?.bombEvery ?? 10;
    const randomBombChance = this.difficulty ? this.difficulty.bombChance * this.difficulty.bombMultiplier : Math.min(0.2, 0.08 + difficulty * 0.02);
    const shouldForceBomb = forceBomb || (allowBomb && this.fruitSinceBomb >= bombEvery);
    const shouldRandomBomb = allowBomb && this.fruitSinceBomb >= 3 && Math.random() < randomBombChance;
    const shouldBomb = shouldForceBomb || shouldRandomBomb;
    const sizeMultiplier = this.difficulty?.fruitSizeMultiplier ?? 1;
    const entity = createLaunchEntity(this.nextId, this.width, this.height, difficulty, false, shouldBomb, sizeMultiplier);
    if (entity.kind === 'bomb') {
      this.fruitSinceBomb = 0;
    } else {
      this.fruitSinceBomb += 1;
    }
    this.fruits.push(entity);
    this.nextId += 1;
  }

  private resolveCollisions(knifeSegments: KnifeSegment[], particleQuality: number, events: GameEvents): void {
    if (knifeSegments.length === 0) {
      return;
    }

    for (const fruit of this.fruits) {
      if (fruit.sliced) {
        continue;
      }

      for (const segment of knifeSegments) {
        const hit = segmentCircleCollision(segment.from, segment.to, {
          center: fruit.position,
          radius: fruit.radius
        });
        if (!hit.hit || !hit.point) {
          continue;
        }

        fruit.sliced = true;
        const cutDirection = { x: segment.to.x - segment.from.x, y: segment.to.y - segment.from.y };
        const cutLength = Math.hypot(cutDirection.x, cutDirection.y);
        this.hitMarkers.push({
          position: hit.point,
          angle: Math.atan2(cutDirection.y, cutDirection.x),
          length: Math.max(fruit.radius * 1.7, Math.min(fruit.radius * 3.2, cutLength)),
          life: fruit.kind === 'bomb' ? 0.5 : 0.32,
          maxLife: fruit.kind === 'bomb' ? 0.5 : 0.32,
          kind: fruit.kind === 'bomb' ? 'bomb' : 'slice'
        });
        if (fruit.kind === 'bomb') {
          this.lives -= 1;
          this.combo = 1;
          this.shake = 1;
          this.flash = 0.9;
          events.bombHits += 1;
          this.particles.push(...createExplosionBurst(hit.point, Math.max(0.85, particleQuality * 1.35), cutDirection));
          this.floatingTexts.push(createFloatingText({ x: hit.point.x, y: hit.point.y - fruit.radius * 0.24 }, 'BOOM!', '#ff4d6d', 'danger', 36));
          this.floatingTexts.push(createFloatingText({ x: hit.point.x, y: hit.point.y + fruit.radius * 0.34 }, '-1 LIFE', '#ffda77', 'danger', 24));
        } else {
          events.sliced += 1;
          const comboBefore = this.combo;
          const awarded = Math.round(10 * comboBefore * (this.difficulty?.scoreMultiplier ?? 1));
          this.score += awarded;
          this.slicePieces.push(...createSlicePieces(fruit, segment.from, segment.to));
          this.floatingTexts.push(createFloatingText(hit.point, `+${awarded}`, fruit.accent, 'score', 24));
          this.combo = Math.min(12, comboBefore + 1);
          if (this.combo >= 3) {
            this.floatingTexts.push(createFloatingText({ x: hit.point.x, y: hit.point.y - fruit.radius * 0.62 }, `COMBO x${this.combo}`, '#ffe066', 'combo', 30));
            this.particles.push(...createComboBurst(hit.point, this.combo, particleQuality));
          }
          this.flash = Math.max(this.flash, 0.18);
          this.particles.push(...createJuiceBurst(hit.point, fruit.color, particleQuality, cutDirection));
        }
        break;
      }
    }
  }
}
