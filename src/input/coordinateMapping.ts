import type { Vec2 } from '../types';

export function mapClientToCanvas(client: Vec2, rect: DOMRect): Vec2 {
  return {
    x: client.x - rect.left,
    y: client.y - rect.top
  };
}

export function mapNormalizedToCanvas(normalized: Vec2, canvasSize: { width: number; height: number }, mirror: boolean): Vec2 {
  const x = mirror ? 1 - normalized.x : normalized.x;
  return {
    x: x * canvasSize.width,
    y: normalized.y * canvasSize.height
  };
}

export function mapNormalizedVideoCoverToCanvas(
  normalized: Vec2,
  canvasSize: { width: number; height: number },
  videoSize: { width: number; height: number },
  mirror: boolean
): Vec2 {
  const x = mirror ? 1 - normalized.x : normalized.x;
  const videoAspect = videoSize.width / videoSize.height;
  const canvasAspect = canvasSize.width / canvasSize.height;
  let sourceWidth = videoSize.width;
  let sourceHeight = videoSize.height;
  let sourceX = 0;
  let sourceY = 0;

  if (videoAspect > canvasAspect) {
    sourceWidth = videoSize.height * canvasAspect;
    sourceX = (videoSize.width - sourceWidth) / 2;
  } else {
    sourceHeight = videoSize.width / canvasAspect;
    sourceY = (videoSize.height - sourceHeight) / 2;
  }

  return {
    x: ((x * videoSize.width - sourceX) / sourceWidth) * canvasSize.width,
    y: ((normalized.y * videoSize.height - sourceY) / sourceHeight) * canvasSize.height
  };
}
