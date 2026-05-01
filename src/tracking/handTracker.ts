import {
  FilesetResolver,
  HandLandmarker,
  type NormalizedLandmark
} from '@mediapipe/tasks-vision';
import type { BladeSegment, HandTrackingResult, TrackedHandResult, Vec2 } from '../types';
import { mapNormalizedVideoCoverToCanvas } from '../input/coordinateMapping';
import { publicAssetUrl } from '../engine/assets';

type HandTrackerOptions = {
  video: HTMLVideoElement;
  mirror: boolean;
  maxHands?: 1 | 2;
  getCanvasSize: () => { width: number; height: number };
};

const emptyResult = (handTrackingMs: number, error?: string): HandTrackingResult => ({
  fingerPosition: null,
  normalizedFinger: null,
  bladeSegment: null,
  isBladeGesture: false,
  bladeAngle: 0,
  bladeConfidence: 0,
  confidence: 0,
  isHandVisible: false,
  velocity: { x: 0, y: 0 },
  handTrackingMs,
  landmarks: [],
  hands: [],
  handCount: 0,
  error
});

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private lastVideoTime = -1;
  private lastFingers: Array<{ position: Vec2; time: number } | null> = [];

  constructor(private readonly options: HandTrackerOptions) {}

  async start(): Promise<void> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 960 },
          height: { ideal: 540 }
        },
        audio: false
      });
      this.stream = stream;
      this.options.video.srcObject = stream;
      await this.options.video.play();

      const fileset = await this.createFileset();
      const localModel = publicAssetUrl('mediapipe/hand_landmarker.task');
      const remoteModel = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
      this.landmarker = await this.createLandmarker(fileset, 'GPU', localModel)
        .catch(() => this.createLandmarker(fileset, 'CPU', localModel))
        .catch(() => this.createLandmarker(fileset, 'GPU', remoteModel))
        .catch(() => this.createLandmarker(fileset, 'CPU', remoteModel));
    } catch (error) {
      this.stop();
      throw error;
    }
  }

  stop(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.landmarker?.close();
    this.landmarker = null;
    this.lastFingers = [];
  }

  update(now: number): HandTrackingResult {
    const start = performance.now();
    if (!this.landmarker || this.options.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return emptyResult(performance.now() - start);
    }

    if (this.options.video.currentTime === this.lastVideoTime) {
      return emptyResult(performance.now() - start);
    }
    this.lastVideoTime = this.options.video.currentTime;

    const result = this.landmarker.detectForVideo(this.options.video, now);
    if (!result.landmarks.length) {
      this.lastFingers = [];
      return emptyResult(performance.now() - start);
    }

    const canvasSize = this.options.getCanvasSize();
    const hands = result.landmarks.slice(0, 2).map((landmarks, index) => this.toTrackedHand(landmarks, index, canvasSize, now));
    const primary = hands.find((hand) => hand.isBladeGesture && hand.bladeSegment) ?? hands[0];
    this.lastFingers = hands.map((hand) => (hand.fingerPosition ? { position: hand.fingerPosition, time: now } : null));

    return {
      ...primary,
      isHandVisible: hands.length > 0,
      handTrackingMs: performance.now() - start,
      hands,
      handCount: hands.length
    };
  }

  private toTrackedHand(
    landmarks: NormalizedLandmark[],
    index: number,
    canvasSize: { width: number; height: number },
    now: number
  ): TrackedHandResult {
    const mapped = landmarks.map((landmark) => this.mapLandmark(landmark, canvasSize.width, canvasSize.height));
    const tip = mapped[8];
    const blade = this.detectBladeGesture(mapped);
    const trackingPoint = blade.bladeSegment?.center ?? tip;
    const rawTip = landmarks[8];
    const previous = this.lastFingers[index];
    const seconds = previous ? Math.max(0.001, (now - previous.time) / 1000) : 1;
    const velocity = previous
      ? {
          x: (trackingPoint.x - previous.position.x) / seconds,
          y: (trackingPoint.y - previous.position.y) / seconds
        }
      : { x: 0, y: 0 };

    return {
      fingerPosition: trackingPoint,
      normalizedFinger: {
        x: this.options.mirror ? 1 - rawTip.x : rawTip.x,
        y: rawTip.y
      },
      bladeSegment: blade.bladeSegment,
      isBladeGesture: blade.isBladeGesture,
      bladeAngle: blade.bladeAngle,
      bladeConfidence: blade.bladeConfidence,
      confidence: 1,
      velocity,
      landmarks: mapped
    };
  }

  private mapLandmark(landmark: NormalizedLandmark, canvasWidth: number, canvasHeight: number): Vec2 {
    return mapNormalizedVideoCoverToCanvas(
      landmark,
      { width: canvasWidth, height: canvasHeight },
      { width: this.options.video.videoWidth || canvasWidth, height: this.options.video.videoHeight || canvasHeight },
      this.options.mirror
    );
  }

  private detectBladeGesture(points: Vec2[]): {
    bladeSegment: BladeSegment | null;
    isBladeGesture: boolean;
    bladeAngle: number;
    bladeConfidence: number;
  } {
    const tips = [points[8], points[12], points[16], points[20]];
    const mcps = [points[5], points[9], points[13], points[17]];
    if (tips.some((point) => !point) || mcps.some((point) => !point)) {
      return { bladeSegment: null, isBladeGesture: false, bladeAngle: 0, bladeConfidence: 0 };
    }

    const indexTip = tips[0];
    const pinkyTip = tips[3];
    const palmWidth = Math.max(1, this.distance(points[5], points[17]));
    const bladeLength = this.distance(indexTip, pinkyTip);
    const lineError =
      tips.reduce((sum, point) => sum + this.distanceToLine(point, indexTip, pinkyTip), 0) / Math.max(1, tips.length * palmWidth);
    const extension =
      tips.reduce((sum, point, index) => sum + this.distance(point, mcps[index]), 0) / Math.max(1, tips.length * palmWidth);
    const compactness = bladeLength / palmWidth;
    const alignmentScore = Math.max(0, 1 - lineError * 5.5);
    const extensionScore = Math.min(1, extension / 0.95);
    const compactScore = compactness > 0.55 && compactness < 1.75 ? 1 : 0.45;
    const bladeConfidence = Math.max(0, Math.min(1, alignmentScore * 0.48 + extensionScore * 0.34 + compactScore * 0.18));
    const isBladeGesture = bladeConfidence > 0.58 && bladeLength > palmWidth * 0.58;

    const dx = pinkyTip.x - indexTip.x;
    const dy = pinkyTip.y - indexTip.y;
    const len = Math.hypot(dx, dy) || 1;
    const extend = Math.min(34, palmWidth * 0.18);
    const from = {
      x: indexTip.x - (dx / len) * extend,
      y: indexTip.y - (dy / len) * extend
    };
    const to = {
      x: pinkyTip.x + (dx / len) * extend,
      y: pinkyTip.y + (dy / len) * extend
    };
    const center = {
      x: (from.x + to.x) / 2,
      y: (from.y + to.y) / 2
    };

    return {
      bladeSegment: isBladeGesture ? { from, to, center } : null,
      isBladeGesture,
      bladeAngle: Math.atan2(dy, dx),
      bladeConfidence
    };
  }

  private distance(a: Vec2, b: Vec2): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private distanceToLine(point: Vec2, a: Vec2, b: Vec2): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lenSq));
    const closest = { x: a.x + dx * t, y: a.y + dy * t };
    return this.distance(point, closest);
  }

  private createLandmarker(
    fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
    delegate: 'GPU' | 'CPU',
    modelAssetPath: string
  ): Promise<HandLandmarker> {
    return HandLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath,
        delegate
      },
      runningMode: 'VIDEO',
      numHands: this.options.maxHands ?? 1,
      minHandDetectionConfidence: 0.48,
      minHandPresenceConfidence: 0.48,
      minTrackingConfidence: 0.45
    });
  }

  private async createFileset(): Promise<Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>> {
    const localWasmPath = publicAssetUrl('mediapipe/wasm');
    try {
      return await FilesetResolver.forVisionTasks(localWasmPath);
    } catch {
      return FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/wasm');
    }
  }
}
