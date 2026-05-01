import type { KnifePoint, KnifeSegment, Vec2 } from '../types';
import { distance } from './math';

export class KnifeTrail {
  private points: KnifePoint[] = [];

  constructor(
    private readonly maxAgeMs = 140,
    private readonly minDistance = 5
  ) {}

  reset(): void {
    this.points = [];
  }

  push(position: Vec2, time: number, pressure = 1): void {
    const last = this.points.at(-1);
    if (last && distance(last, position) < this.minDistance) {
      return;
    }

    this.points.push({ ...position, t: time, pressure });
    this.prune(time);
  }

  prune(time: number): void {
    const cutoff = time - this.maxAgeMs;
    this.points = this.points.filter((point) => point.t >= cutoff);
  }

  getPoints(): KnifePoint[] {
    return this.points;
  }

  getSegments(): KnifeSegment[] {
    const segments: KnifeSegment[] = [];
    for (let i = 1; i < this.points.length; i += 1) {
      segments.push({ from: this.points[i - 1], to: this.points[i] });
    }
    return segments;
  }

  getVelocity(): Vec2 {
    const last = this.points.at(-1);
    const previous = this.points.at(-2);
    if (!last || !previous || last.t === previous.t) {
      return { x: 0, y: 0 };
    }

    const seconds = (last.t - previous.t) / 1000;
    return {
      x: (last.x - previous.x) / seconds,
      y: (last.y - previous.y) / seconds
    };
  }
}
