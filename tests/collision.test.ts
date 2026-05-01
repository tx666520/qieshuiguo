import { describe, expect, it } from 'vitest';
import { segmentCircleCollision } from '../src/engine/collision';

describe('segmentCircleCollision', () => {
  it('detects when a knife segment crosses a fruit circle', () => {
    const result = segmentCircleCollision({ x: 0, y: 0 }, { x: 100, y: 0 }, { center: { x: 50, y: 8 }, radius: 12 });
    expect(result.hit).toBe(true);
    expect(result.point?.x).toBeCloseTo(50);
    expect(result.point?.y).toBeCloseTo(0);
  });

  it('does not detect a far segment', () => {
    const result = segmentCircleCollision({ x: 0, y: 0 }, { x: 100, y: 0 }, { center: { x: 50, y: 40 }, radius: 12 });
    expect(result.hit).toBe(false);
  });

  it('handles zero-length segments', () => {
    const result = segmentCircleCollision({ x: 5, y: 5 }, { x: 5, y: 5 }, { center: { x: 7, y: 6 }, radius: 4 });
    expect(result.hit).toBe(true);
  });
});
