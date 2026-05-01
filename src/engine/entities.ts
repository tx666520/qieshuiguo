import type { Vec2 } from '../types';
import { randomRange } from './math';

export type EntityKind = 'fruit' | 'bomb';
export type FruitVisual = 'apple' | 'orange' | 'lime' | 'berry' | 'plum';

export type FruitEntity = {
  id: number;
  kind: EntityKind;
  position: Vec2;
  previousPosition: Vec2;
  velocity: Vec2;
  radius: number;
  color: string;
  accent: string;
  visual?: FruitVisual;
  rotation: number;
  rotationSpeed: number;
  sliced: boolean;
  missed: boolean;
};

export type Particle = {
  position: Vec2;
  velocity: Vec2;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
  kind?: 'juice' | 'spark' | 'smoke' | 'ring';
};

export type SlicePiece = {
  position: Vec2;
  velocity: Vec2;
  radius: number;
  color: string;
  accent: string;
  visual?: FruitVisual;
  rotation: number;
  rotationSpeed: number;
  side: -1 | 1;
  life: number;
  maxLife: number;
};

export type HitMarker = {
  position: Vec2;
  angle: number;
  length: number;
  life: number;
  maxLife: number;
  kind: 'slice' | 'bomb';
};

export type FloatingText = {
  position: Vec2;
  velocity: Vec2;
  text: string;
  color: string;
  tone: 'score' | 'combo' | 'danger';
  size: number;
  life: number;
  maxLife: number;
};

const fruitSkins: Array<{ visual: FruitVisual; color: string; accent: string }> = [
  { visual: 'apple', color: '#e63946', accent: '#ffcad4' },
  { visual: 'orange', color: '#ff9f1c', accent: '#ffe066' },
  { visual: 'lime', color: '#55a630', accent: '#d9ed92' },
  { visual: 'berry', color: '#3a86ff', accent: '#bde0fe' },
  { visual: 'plum', color: '#9d4edd', accent: '#ffc8dd' }
] as const;

export function createLaunchEntity(
  id: number,
  width: number,
  height: number,
  difficulty: number,
  allowBomb = true,
  forceBomb = false,
  sizeMultiplier = 1
): FruitEntity {
  const isBomb = forceBomb || (allowBomb && Math.random() < Math.min(0.2, 0.08 + difficulty * 0.02));
  const areaScale = Math.sqrt((width * height) / (1280 * 720));
  const isNarrowScreen = Math.min(width, height) < 560;
  const viewportScale = Math.min(1.18, Math.max(isNarrowScreen ? 0.58 : 0.74, areaScale * 1.02));
  const mobileSpeedScale = isNarrowScreen ? 0.84 : Math.min(width, height) < 720 ? 0.92 : 1;
  const radius = (isBomb ? randomRange(44, 58) : randomRange(68, 92)) * viewportScale * sizeMultiplier;
  const x = randomRange(radius + 20, width - radius - 20);
  const targetX = width * 0.5 + randomRange(-width * 0.3, width * 0.3);
  const gravity = 1500;
  const apexDistance = height * randomRange(0.68, 0.9);
  const speedY = (Math.sqrt(2 * gravity * apexDistance) + difficulty * 28) * mobileSpeedScale;
  const flightTime = (speedY / gravity) * randomRange(1.55, 1.9);
  const speedX = ((targetX - x) / flightTime) * randomRange(0.9, 1.14) * mobileSpeedScale;
  const skin = fruitSkins[Math.floor(Math.random() * fruitSkins.length)];

  return {
    id,
    kind: isBomb ? 'bomb' : 'fruit',
    position: { x, y: height + radius + 12 },
    previousPosition: { x, y: height + radius + 12 },
    velocity: { x: speedX, y: -speedY },
    radius,
    color: isBomb ? '#20242c' : skin.color,
    accent: isBomb ? '#ffda77' : skin.accent,
    visual: isBomb ? undefined : skin.visual,
    rotation: randomRange(0, Math.PI * 2),
    rotationSpeed: randomRange(-3.2, 3.2),
    sliced: false,
    missed: false
  };
}

export function createJuiceBurst(position: Vec2, color: string, quality: number, cutDirection?: Vec2): Particle[] {
  const count = Math.round(26 * quality);
  const particles: Particle[] = [];
  const baseAngle = cutDirection ? Math.atan2(cutDirection.y, cutDirection.x) + Math.PI / 2 : Math.random() * Math.PI * 2;
  for (let i = 0; i < count; i += 1) {
    const side = i % 2 === 0 ? 1 : -1;
    const angle = baseAngle + side * randomRange(0.18, 1.05) + randomRange(-0.22, 0.22);
    const speed = randomRange(180, 680);
    particles.push({
      position: { ...position },
      velocity: {
        x: Math.cos(angle) * speed,
        y: Math.sin(angle) * speed - randomRange(40, 120)
      },
      radius: randomRange(2, 6),
      color,
      kind: 'juice',
      life: randomRange(0.28, 0.62),
      maxLife: 0.62
    });
  }
  return particles;
}

export function createExplosionBurst(position: Vec2, quality: number, cutDirection?: Vec2): Particle[] {
  const count = Math.round(46 * quality);
  const particles: Particle[] = [];
  const slashAngle = cutDirection ? Math.atan2(cutDirection.y, cutDirection.x) : Math.random() * Math.PI * 2;

  particles.push({
    position: { ...position },
    velocity: { x: 0, y: 0 },
    radius: 76,
    color: '#fff0a8',
    kind: 'ring',
    life: 0.34,
    maxLife: 0.34
  });

  for (let i = 0; i < count; i += 1) {
    const isSmoke = i > count * 0.68;
    const spread = isSmoke ? Math.PI * 2 : Math.PI * 1.35;
    const angle = slashAngle + Math.PI + randomRange(-spread / 2, spread / 2);
    const speed = isSmoke ? randomRange(80, 260) : randomRange(260, 920);
    const color = isSmoke
      ? ['rgba(65, 70, 78, 0.92)', 'rgba(33, 38, 48, 0.9)', 'rgba(120, 120, 130, 0.72)'][i % 3]
      : ['#ff4d6d', '#ff9f1c', '#ffe066', '#ffffff'][i % 4];
    particles.push({
      position: { ...position },
      velocity: {
        x: Math.cos(angle) * speed,
        y: Math.sin(angle) * speed - randomRange(30, 170)
      },
      radius: isSmoke ? randomRange(8, 18) : randomRange(3, 9),
      color,
      kind: isSmoke ? 'smoke' : 'spark',
      life: isSmoke ? randomRange(0.48, 0.9) : randomRange(0.22, 0.58),
      maxLife: isSmoke ? 0.9 : 0.58
    });
  }

  return particles;
}

export function createComboBurst(position: Vec2, combo: number, quality: number): Particle[] {
  const count = Math.round(Math.min(34, 10 + combo * 2) * quality);
  const particles: Particle[] = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / Math.max(1, count) + randomRange(-0.14, 0.14);
    const speed = randomRange(160, 420 + combo * 10);
    particles.push({
      position: { ...position },
      velocity: {
        x: Math.cos(angle) * speed,
        y: Math.sin(angle) * speed - randomRange(40, 120)
      },
      radius: randomRange(2.5, 6.5),
      color: ['#ffe066', '#ff9fc1', '#80ed99', '#8ecae6'][i % 4],
      kind: 'spark',
      life: randomRange(0.24, 0.52),
      maxLife: 0.52
    });
  }
  return particles;
}

export function createSlicePieces(fruit: FruitEntity, cutFrom: Vec2, cutTo: Vec2): SlicePiece[] {
  const dx = cutTo.x - cutFrom.x;
  const dy = cutTo.y - cutFrom.y;
  const length = Math.hypot(dx, dy) || 1;
  const normal = { x: -dy / length, y: dx / length };
  const baseLife = 0.82;

  return [-1, 1].map((side) => ({
    position: {
      x: fruit.position.x + normal.x * side * fruit.radius * 0.2,
      y: fruit.position.y + normal.y * side * fruit.radius * 0.2
    },
    velocity: {
      x: fruit.velocity.x * 0.28 + normal.x * side * randomRange(160, 260),
      y: fruit.velocity.y * 0.18 + normal.y * side * randomRange(160, 260) - randomRange(60, 140)
    },
    radius: fruit.radius,
    color: fruit.color,
    accent: fruit.accent,
    visual: fruit.visual,
    rotation: fruit.rotation,
    rotationSpeed: fruit.rotationSpeed + side * randomRange(3, 5.4),
    side: side as -1 | 1,
    life: baseLife,
    maxLife: baseLife
  }));
}

export function createFloatingText(
  position: Vec2,
  text: string,
  color = '#f8fbff',
  tone: FloatingText['tone'] = 'score',
  size = 22
): FloatingText {
  return {
    position: { ...position },
    velocity: { x: randomRange(-22, 22), y: tone === 'danger' ? -135 : -110 },
    text,
    color,
    tone,
    size,
    life: tone === 'combo' ? 0.92 : 0.72,
    maxLife: tone === 'combo' ? 0.92 : 0.72
  };
}
