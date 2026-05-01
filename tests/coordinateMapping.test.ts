import { describe, expect, it } from 'vitest';
import { mapClientToCanvas, mapNormalizedToCanvas, mapNormalizedVideoCoverToCanvas } from '../src/input/coordinateMapping';

describe('coordinate mapping', () => {
  it('maps pointer client coordinates into CSS-pixel canvas coordinates', () => {
    const rect = { left: 20, top: 50 } as DOMRect;
    expect(mapClientToCanvas({ x: 120, y: 250 }, rect)).toEqual({ x: 100, y: 200 });
  });

  it('mirrors camera landmarks before mapping to canvas coordinates', () => {
    const mapped = mapNormalizedToCanvas({ x: 0.2, y: 0.5 }, { width: 1000, height: 600 }, true);
    expect(mapped.x).toBeCloseTo(800);
    expect(mapped.y).toBeCloseTo(300);
  });

  it('maps covered video landmarks with the same crop used by rendering', () => {
    const mapped = mapNormalizedVideoCoverToCanvas(
      { x: 0.5, y: 0.5 },
      { width: 1000, height: 1000 },
      { width: 1920, height: 1080 },
      false
    );
    expect(mapped.x).toBeCloseTo(500);
    expect(mapped.y).toBeCloseTo(500);

    const leftVisibleEdge = mapNormalizedVideoCoverToCanvas(
      { x: 0.21875, y: 0.5 },
      { width: 1000, height: 1000 },
      { width: 1920, height: 1080 },
      false
    );
    expect(leftVisibleEdge.x).toBeCloseTo(0);
  });
});
