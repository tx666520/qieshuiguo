import type { DebugMetrics } from '../types';

export type PerformanceProfile = {
  maxFruitCount: number;
  particleQuality: number;
  handIntervalMs: number;
};

export class PerformanceMonitor {
  metrics: DebugMetrics = {
    fps: 60,
    handTrackingMs: 0,
    renderMs: 0,
    collisionMs: 0,
    fruitCount: 0,
    isHandVisible: false,
    fingerPosition: null,
    velocity: { x: 0, y: 0 },
    inputMode: 'mouse',
    isBladeGesture: false
  };

  private frameSamples: number[] = [];

  updateFrame(deltaMs: number): void {
    const fps = deltaMs > 0 ? 1000 / deltaMs : 60;
    this.frameSamples.push(fps);
    if (this.frameSamples.length > 50) {
      this.frameSamples.shift();
    }
    this.metrics.fps = this.frameSamples.reduce((sum, sample) => sum + sample, 0) / this.frameSamples.length;
  }

  getProfile(): PerformanceProfile {
    if (this.metrics.fps < 34) {
      return { maxFruitCount: 5, particleQuality: 0.25, handIntervalMs: 96 };
    }

    if (this.metrics.fps < 48) {
      return { maxFruitCount: 7, particleQuality: 0.55, handIntervalMs: 66 };
    }

    return { maxFruitCount: 10, particleQuality: 1, handIntervalMs: 33 };
  }
}
