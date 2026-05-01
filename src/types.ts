export type Vec2 = {
  x: number;
  y: number;
};

export type InputMode = 'mouse' | 'hand';

export type KnifePoint = Vec2 & {
  t: number;
  pressure: number;
};

export type KnifeSegment = {
  from: KnifePoint;
  to: KnifePoint;
};

export type BladeSegment = {
  from: Vec2;
  to: Vec2;
  center: Vec2;
};

export type DebugFlags = {
  showHandLandmarks: boolean;
  showKnifeTrail: boolean;
  showCollisionCircles: boolean;
  showHitPoints: boolean;
};

export type DebugMetrics = {
  fps: number;
  handTrackingMs: number;
  renderMs: number;
  collisionMs: number;
  fruitCount: number;
  isHandVisible: boolean;
  fingerPosition: Vec2 | null;
  velocity: Vec2;
  inputMode: InputMode;
  isBladeGesture: boolean;
};

export type TrackedHandResult = {
  fingerPosition: Vec2 | null;
  normalizedFinger: Vec2 | null;
  bladeSegment: BladeSegment | null;
  isBladeGesture: boolean;
  bladeAngle: number;
  bladeConfidence: number;
  confidence: number;
  velocity: Vec2;
  landmarks: Vec2[];
};

export type HandTrackingResult = TrackedHandResult & {
  isHandVisible: boolean;
  handTrackingMs: number;
  hands: TrackedHandResult[];
  handCount: number;
  error?: string;
};
