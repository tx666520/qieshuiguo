import type { Vec2 } from '../types';
import { clamp } from './math';

export type Circle = {
  center: Vec2;
  radius: number;
};

export type SegmentCircleHit = {
  hit: boolean;
  point: Vec2 | null;
  distance: number;
};

export function segmentCircleCollision(from: Vec2, to: Vec2, circle: Circle): SegmentCircleHit {
  const ab = { x: to.x - from.x, y: to.y - from.y };
  const ac = { x: circle.center.x - from.x, y: circle.center.y - from.y };
  const abLenSq = ab.x * ab.x + ab.y * ab.y;

  if (abLenSq === 0) {
    const distance = Math.hypot(circle.center.x - from.x, circle.center.y - from.y);
    return {
      hit: distance <= circle.radius,
      point: distance <= circle.radius ? { ...from } : null,
      distance
    };
  }

  const projection = clamp((ac.x * ab.x + ac.y * ab.y) / abLenSq, 0, 1);
  const closest = {
    x: from.x + ab.x * projection,
    y: from.y + ab.y * projection
  };
  const distance = Math.hypot(circle.center.x - closest.x, circle.center.y - closest.y);

  return {
    hit: distance <= circle.radius,
    point: distance <= circle.radius ? closest : null,
    distance
  };
}
