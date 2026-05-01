import { describe, expect, it } from 'vitest';
import { KnifeTrail } from '../src/engine/knifeTrail';

describe('KnifeTrail', () => {
  it('builds line segments from accepted points', () => {
    const trail = new KnifeTrail(200, 0);
    trail.push({ x: 0, y: 0 }, 0);
    trail.push({ x: 20, y: 0 }, 16);
    trail.push({ x: 40, y: 0 }, 32);
    expect(trail.getSegments()).toHaveLength(2);
  });

  it('prunes old points', () => {
    const trail = new KnifeTrail(50, 0);
    trail.push({ x: 0, y: 0 }, 0);
    trail.push({ x: 20, y: 0 }, 30);
    trail.prune(80);
    expect(trail.getPoints()).toHaveLength(1);
  });

  it('computes velocity in px/s', () => {
    const trail = new KnifeTrail(200, 0);
    trail.push({ x: 0, y: 0 }, 0);
    trail.push({ x: 100, y: 0 }, 100);
    expect(trail.getVelocity().x).toBeCloseTo(1000);
  });
});
