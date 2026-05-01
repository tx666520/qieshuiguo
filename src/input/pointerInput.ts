import type { Vec2 } from '../types';
import { mapClientToCanvas } from './coordinateMapping';

export class PointerInput {
  private active = false;
  private position: Vec2 | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  destroy(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }

  getPosition(): Vec2 | null {
    return this.active ? this.position : null;
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.active = true;
    this.canvas.setPointerCapture(event.pointerId);
    this.position = this.toCanvasPoint(event);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.active) {
      return;
    }
    this.position = this.toCanvasPoint(event);
  };

  private readonly onPointerUp = (): void => {
    this.active = false;
    this.position = null;
  };

  private toCanvasPoint(event: PointerEvent): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    return mapClientToCanvas({ x: event.clientX, y: event.clientY }, rect);
  }
}
