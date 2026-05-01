import type { Vec2 } from '../types';

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const length = (v: Vec2): number => Math.hypot(v.x, v.y);

export const randomRange = (min: number, max: number): number => min + Math.random() * (max - min);

export const normalize = (v: Vec2): Vec2 => {
  const len = length(v);
  return len > 0 ? { x: v.x / len, y: v.y / len } : { x: 0, y: 0 };
};

export const scale = (v: Vec2, amount: number): Vec2 => ({ x: v.x * amount, y: v.y * amount });

export const subtract = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
