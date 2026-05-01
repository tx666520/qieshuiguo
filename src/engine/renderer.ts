import type { DebugFlags, HandTrackingResult, KnifePoint } from '../types';
import { publicAssetUrl } from './assets';
import type { GameSnapshot } from './gameState';

export class Renderer {
  private readonly fruitImages = this.createFruitImages();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ctx: CanvasRenderingContext2D
  ) {}

  render(
    snapshot: GameSnapshot,
    knifeTrails: KnifePoint[][],
    debugFlags: DebugFlags,
    handResult: HandTrackingResult | null,
    backgroundVideo: HTMLVideoElement | null,
    centerMessage?: { title: string; subtitle: string }
  ): number {
    const start = performance.now();
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const shakeAmount = snapshot.shake * 8;
    const offsetX = snapshot.shake > 0 ? (Math.random() - 0.5) * shakeAmount : 0;
    const offsetY = snapshot.shake > 0 ? (Math.random() - 0.5) * shakeAmount : 0;

    this.ctx.save();
    this.ctx.clearRect(0, 0, width, height);
    this.drawBackground(width, height, backgroundVideo);
    this.ctx.translate(offsetX, offsetY);
    this.drawParticles(snapshot);
    this.drawSlicePieces(snapshot);
    this.drawFruits(snapshot, debugFlags);
    this.drawKnife(knifeTrails, debugFlags);
    this.drawHitMarkers(snapshot, debugFlags);
    this.drawFloatingTexts(snapshot);
    if (handResult?.bladeSegment) {
      this.drawHandBlade(handResult);
    }
    if (handResult && debugFlags.showHandLandmarks) {
      this.drawHandLandmarks(handResult);
    }
    this.ctx.restore();
    this.drawImpactFlash(snapshot, width, height);

    if (centerMessage || snapshot.isPaused || snapshot.isGameOver) {
      this.drawCenterMessage(
        centerMessage?.title ?? (snapshot.isGameOver ? 'Game Over' : 'Paused'),
        centerMessage?.subtitle ?? (snapshot.isGameOver ? 'Restart to play again' : 'Tap Pause to resume')
      );
    }

    return performance.now() - start;
  }

  private drawBackground(width: number, height: number, backgroundVideo: HTMLVideoElement | null): void {
    if (backgroundVideo && backgroundVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && backgroundVideo.videoWidth > 0) {
      this.drawCameraBackground(width, height, backgroundVideo);
      return;
    }

    const gradient = this.ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#111820');
    gradient.addColorStop(0.5, '#17212a');
    gradient.addColorStop(1, '#22313a');
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, width, height);

    this.ctx.globalAlpha = 0.18;
    this.ctx.fillStyle = '#f6f1df';
    for (let y = 80; y < height; y += 120) {
      this.ctx.fillRect(0, y, width, 1);
    }
    this.ctx.globalAlpha = 1;
  }

  private drawCameraBackground(width: number, height: number, video: HTMLVideoElement): void {
    const videoAspect = video.videoWidth / video.videoHeight;
    const canvasAspect = width / height;
    let sourceWidth = video.videoWidth;
    let sourceHeight = video.videoHeight;
    let sourceX = 0;
    let sourceY = 0;

    if (videoAspect > canvasAspect) {
      sourceWidth = video.videoHeight * canvasAspect;
      sourceX = (video.videoWidth - sourceWidth) / 2;
    } else {
      sourceHeight = video.videoWidth / canvasAspect;
      sourceY = (video.videoHeight - sourceHeight) / 2;
    }

    this.ctx.save();
    this.ctx.translate(width, 0);
    this.ctx.scale(-1, 1);
    this.ctx.drawImage(video, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height);
    this.ctx.restore();

    const shade = this.ctx.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0.28)');
    shade.addColorStop(0.45, 'rgba(0, 0, 0, 0.08)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    this.ctx.fillStyle = shade;
    this.ctx.fillRect(0, 0, width, height);
  }

  private drawFruits(snapshot: GameSnapshot, debugFlags: DebugFlags): void {
    for (const fruit of snapshot.fruits) {
      this.ctx.save();
      this.ctx.translate(fruit.position.x, fruit.position.y);
      this.ctx.rotate(fruit.rotation);

      if (fruit.kind === 'bomb') {
        this.drawBomb(fruit.radius, fruit.color, fruit.accent);
      } else {
        this.drawFruitBody(fruit.radius, fruit.color, fruit.accent, fruit.visual ?? 'apple');
      }

      if (debugFlags.showCollisionCircles) {
        this.ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.arc(0, 0, fruit.radius, 0, Math.PI * 2);
        this.ctx.stroke();
      }
      this.ctx.restore();
    }
  }

  private drawFruitBody(radius: number, color: string, accent: string, visual: string): void {
    const image = this.fruitImages.get(visual);
    if (image?.complete && image.naturalWidth > 0) {
      this.ctx.save();
      this.ctx.shadowColor = 'rgba(255, 255, 255, 0.36)';
      this.ctx.shadowBlur = 18;
      this.ctx.drawImage(image, -radius * 1.18, -radius * 1.18, radius * 2.36, radius * 2.36);
      this.ctx.shadowColor = 'transparent';
      this.ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      this.ctx.beginPath();
      this.ctx.ellipse(-radius * 0.36, -radius * 0.42, radius * 0.2, radius * 0.3, -0.7, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
      return;
    }

    this.ctx.save();
    this.ctx.shadowColor = 'rgba(255, 255, 255, 0.42)';
    this.ctx.shadowBlur = 18;
    this.ctx.shadowOffsetY = 0;

    const squash = visual === 'orange' ? 0.96 : visual === 'lime' ? 0.9 : 1.02;
    const gradient = this.ctx.createRadialGradient(-radius * 0.32, -radius * 0.36, radius * 0.12, 0, radius * 0.05, radius);
    gradient.addColorStop(0, accent);
    gradient.addColorStop(0.18, color);
    gradient.addColorStop(0.78, color);
    gradient.addColorStop(1, this.mixWithBlack(color, 0.38));
    this.ctx.fillStyle = gradient;
    this.ctx.beginPath();
    this.ctx.ellipse(0, radius * 0.04, radius * 0.94, radius * squash, 0, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.shadowColor = 'transparent';

    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    this.ctx.lineWidth = Math.max(5, radius * 0.1);
    this.ctx.stroke();
    this.ctx.strokeStyle = this.mixWithBlack(color, 0.42);
    this.ctx.lineWidth = Math.max(2, radius * 0.04);
    this.ctx.stroke();

    if (visual === 'orange' || visual === 'lime') {
      this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      this.ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        this.ctx.rotate(Math.PI / 6);
        this.ctx.beginPath();
        this.ctx.moveTo(0, -radius * 0.72);
        this.ctx.quadraticCurveTo(radius * 0.12, 0, 0, radius * 0.72);
        this.ctx.stroke();
      }
    }

    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    this.ctx.beginPath();
    this.ctx.ellipse(-radius * 0.34, -radius * 0.36, radius * 0.16, radius * 0.24, -0.65, 0, Math.PI * 2);
    this.ctx.fill();

    this.ctx.strokeStyle = '#5a321b';
    this.ctx.lineCap = 'round';
    this.ctx.lineWidth = Math.max(4, radius * 0.1);
    this.ctx.beginPath();
    this.ctx.moveTo(-radius * 0.04, -radius * 0.84);
    this.ctx.quadraticCurveTo(radius * 0.02, -radius * 1.08, radius * 0.2, -radius * 1.18);
    this.ctx.stroke();

    this.ctx.fillStyle = '#2f9e44';
    this.ctx.beginPath();
    this.ctx.ellipse(radius * 0.28, -radius * 1.02, radius * 0.18, radius * 0.34, 0.85, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.restore();
  }

  private drawBomb(radius: number, color: string, accent: string): void {
    this.ctx.save();
    this.ctx.shadowColor = 'rgba(255, 218, 119, 0.65)';
    this.ctx.shadowBlur = 20;
    this.ctx.shadowOffsetY = 0;
    const gradient = this.ctx.createRadialGradient(-radius * 0.34, -radius * 0.38, radius * 0.1, 0, 0, radius);
    gradient.addColorStop(0, '#69707a');
    gradient.addColorStop(0.35, color);
    gradient.addColorStop(1, '#05070a');
    this.ctx.fillStyle = gradient;
    this.ctx.beginPath();
    this.ctx.arc(0, 0, radius, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.shadowColor = 'transparent';
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    this.ctx.lineWidth = Math.max(5, radius * 0.12);
    this.ctx.stroke();
    this.ctx.strokeStyle = '#8b95a1';
    this.ctx.lineWidth = Math.max(3, radius * 0.05);
    this.ctx.stroke();
    this.ctx.fillStyle = accent;
    this.ctx.fillRect(-5, -radius - 14, 10, 17);
    this.ctx.fillStyle = '#ff4d6d';
    this.ctx.beginPath();
    this.ctx.arc(5, -radius - 18, 5, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.restore();
  }

  private drawParticles(snapshot: GameSnapshot): void {
    for (const particle of snapshot.particles) {
      const alpha = Math.max(0, particle.life / particle.maxLife);
      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      if (particle.kind === 'ring') {
        this.ctx.strokeStyle = particle.color;
        this.ctx.shadowColor = 'rgba(255, 218, 119, 0.78)';
        this.ctx.shadowBlur = 24;
        this.ctx.lineWidth = 8 * alpha;
        this.ctx.beginPath();
        this.ctx.arc(particle.position.x, particle.position.y, particle.radius * (1.15 - alpha * 0.35), 0, Math.PI * 2);
        this.ctx.stroke();
      } else if (particle.kind === 'spark') {
        this.ctx.translate(particle.position.x, particle.position.y);
        this.ctx.rotate(Math.atan2(particle.velocity.y, particle.velocity.x));
        this.ctx.shadowColor = particle.color;
        this.ctx.shadowBlur = 16;
        this.ctx.fillStyle = particle.color;
        this.ctx.beginPath();
        this.ctx.roundRect(-particle.radius * 1.9, -particle.radius * 0.42, particle.radius * 3.8, particle.radius * 0.84, particle.radius * 0.42);
        this.ctx.fill();
      } else if (particle.kind === 'smoke') {
        this.ctx.fillStyle = particle.color;
        this.ctx.beginPath();
        this.ctx.arc(particle.position.x, particle.position.y, particle.radius * (1.2 - alpha * 0.25), 0, Math.PI * 2);
        this.ctx.fill();
      } else {
        this.ctx.fillStyle = particle.color;
        this.ctx.beginPath();
        this.ctx.arc(particle.position.x, particle.position.y, particle.radius, 0, Math.PI * 2);
        this.ctx.fill();
      }
      this.ctx.restore();
    }
    this.ctx.globalAlpha = 1;
  }

  private drawSlicePieces(snapshot: GameSnapshot): void {
    for (const piece of snapshot.slicePieces) {
      const alpha = Math.max(0, piece.life / piece.maxLife);
      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      this.ctx.translate(piece.position.x, piece.position.y);
      this.ctx.rotate(piece.rotation);
      this.ctx.beginPath();
      if (piece.side === -1) {
        this.ctx.ellipse(-piece.radius * 0.18, 0, piece.radius * 0.7, piece.radius, Math.PI * 0.08, Math.PI * 0.5, Math.PI * 1.5);
      } else {
        this.ctx.ellipse(piece.radius * 0.18, 0, piece.radius * 0.7, piece.radius, Math.PI * 0.08, -Math.PI * 0.5, Math.PI * 0.5);
      }
      this.ctx.closePath();
      const gradient = this.ctx.createRadialGradient(-piece.radius * 0.25, -piece.radius * 0.25, 2, 0, 0, piece.radius);
      gradient.addColorStop(0, piece.accent);
      gradient.addColorStop(0.5, piece.color);
      gradient.addColorStop(1, this.mixWithBlack(piece.color, 0.34));
      this.ctx.fillStyle = gradient;
      this.ctx.fill();
      this.ctx.strokeStyle = 'rgba(255,255,255,0.38)';
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.moveTo(0, -piece.radius * 0.82);
      this.ctx.lineTo(0, piece.radius * 0.82);
      this.ctx.stroke();
      this.ctx.restore();
    }
    this.ctx.globalAlpha = 1;
  }

  private mixWithBlack(hex: string, amount: number): string {
    const value = hex.replace('#', '');
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return `rgb(${Math.round(r * (1 - amount))}, ${Math.round(g * (1 - amount))}, ${Math.round(b * (1 - amount))})`;
  }

  private drawKnife(trails: KnifePoint[][], debugFlags: DebugFlags): void {
    if (trails.every((points) => points.length < 2)) {
      return;
    }

    this.ctx.save();
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    const colors = [
      { glow: '190, 245, 255', tip: '#f8fbff', debug: '#ffef8a' },
      { glow: '255, 188, 229', tip: '#fff0fa', debug: '#80ed99' }
    ];
    trails.forEach((points, trailIndex) => {
      if (points.length < 2) {
        return;
      }
      const color = colors[trailIndex % colors.length];
      for (let i = 1; i < points.length; i += 1) {
        const alpha = i / points.length;
        this.ctx.strokeStyle = `rgba(${color.glow}, ${0.1 + alpha * 0.68})`;
        this.ctx.lineWidth = 4 + alpha * 10;
        this.ctx.beginPath();
        this.ctx.moveTo(points[i - 1].x, points[i - 1].y);
        this.ctx.lineTo(points[i].x, points[i].y);
        this.ctx.stroke();
      }

      const tip = points.at(-1);
      if (tip) {
        this.ctx.fillStyle = color.tip;
        this.ctx.beginPath();
        this.ctx.arc(tip.x, tip.y, 5, 0, Math.PI * 2);
        this.ctx.fill();
      }

      if (debugFlags.showKnifeTrail) {
        this.ctx.strokeStyle = color.debug;
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();
        points.forEach((point, index) => {
          if (index === 0) {
            this.ctx.moveTo(point.x, point.y);
          } else {
            this.ctx.lineTo(point.x, point.y);
          }
        });
        this.ctx.stroke();
      }
    });
    this.ctx.restore();
  }

  private drawHitMarkers(snapshot: GameSnapshot, debugFlags: DebugFlags): void {
    if (!debugFlags.showHitPoints) {
      return;
    }

    for (const marker of snapshot.hitMarkers) {
      const alpha = marker.life / marker.maxLife;
      this.ctx.save();
      this.ctx.translate(marker.position.x, marker.position.y);
      this.ctx.rotate(marker.angle);
      this.ctx.shadowColor = marker.kind === 'bomb' ? 'rgba(255, 84, 84, 0.95)' : 'rgba(255, 255, 255, 0.82)';
      this.ctx.shadowBlur = marker.kind === 'bomb' ? 34 : 18;
      this.ctx.strokeStyle = marker.kind === 'bomb' ? `rgba(255, 84, 84, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
      this.ctx.lineWidth = marker.kind === 'bomb' ? 13 : 7;
      this.ctx.lineCap = 'round';
      this.ctx.beginPath();
      this.ctx.moveTo(-marker.length / 2, 0);
      this.ctx.lineTo(marker.length / 2, 0);
      this.ctx.stroke();
      this.ctx.shadowBlur = 0;
      this.ctx.strokeStyle = marker.kind === 'bomb' ? `rgba(255, 218, 119, ${alpha})` : `rgba(255, 245, 170, ${alpha})`;
      this.ctx.lineWidth = marker.kind === 'bomb' ? 4 : 2;
      this.ctx.beginPath();
      this.ctx.moveTo(-marker.length / 2, 0);
      this.ctx.lineTo(marker.length / 2, 0);
      this.ctx.stroke();
      this.ctx.restore();
      this.ctx.strokeStyle = marker.kind === 'bomb' ? `rgba(255, 84, 84, ${alpha * 0.9})` : `rgba(255, 245, 170, ${alpha * 0.8})`;
      this.ctx.lineWidth = marker.kind === 'bomb' ? 6 : 3;
      this.ctx.beginPath();
      this.ctx.arc(marker.position.x, marker.position.y, (1 - alpha) * (marker.kind === 'bomb' ? 92 : 34), 0, Math.PI * 2);
      this.ctx.stroke();
    }
  }

  private drawImpactFlash(snapshot: GameSnapshot, width: number, height: number): void {
    if (snapshot.flash <= 0) {
      return;
    }

    const alpha = Math.min(0.38, snapshot.flash * 0.32);
    this.ctx.save();
    const gradient = this.ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.72);
    gradient.addColorStop(0, `rgba(255, 248, 210, ${alpha})`);
    gradient.addColorStop(0.55, `rgba(255, 82, 82, ${alpha * 0.46})`);
    gradient.addColorStop(1, 'rgba(255, 82, 82, 0)');
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, width, height);
    this.ctx.restore();
  }

  private drawFloatingTexts(snapshot: GameSnapshot): void {
    this.ctx.save();
    this.ctx.textAlign = 'center';
    for (const text of snapshot.floatingTexts) {
      const alpha = Math.max(0, text.life / text.maxLife);
      const scale = text.tone === 'combo' ? 1 + (1 - alpha) * 0.22 : text.tone === 'danger' ? 1 + (1 - alpha) * 0.12 : 1;
      this.ctx.globalAlpha = alpha;
      this.ctx.font = `900 ${Math.round(text.size * scale)}px system-ui, sans-serif`;
      this.ctx.fillStyle = text.color;
      this.ctx.strokeStyle = text.tone === 'danger' ? 'rgba(66, 0, 18, 0.86)' : 'rgba(9, 14, 18, 0.78)';
      this.ctx.lineWidth = text.tone === 'combo' ? 6 : 4;
      this.ctx.shadowColor = text.tone === 'combo' ? 'rgba(255, 224, 102, 0.8)' : text.tone === 'danger' ? 'rgba(255, 77, 109, 0.7)' : 'rgba(255, 255, 255, 0.34)';
      this.ctx.shadowBlur = text.tone === 'score' ? 10 : 18;
      this.ctx.strokeText(text.text, text.position.x, text.position.y);
      this.ctx.fillText(text.text, text.position.x, text.position.y);
    }
    this.ctx.restore();
    this.ctx.globalAlpha = 1;
  }

  private drawHandLandmarks(result: HandTrackingResult): void {
    const colors = [
      { fill: '#84f7c5', stroke: 'rgba(132,247,197,0.5)' },
      { fill: '#ff9fc1', stroke: 'rgba(255,159,193,0.5)' }
    ];
    const hands = result.hands.length > 0 ? result.hands : [result];
    hands.forEach((hand, index) => {
      const color = colors[index % colors.length];
      this.ctx.fillStyle = color.fill;
      this.ctx.strokeStyle = color.stroke;
      this.ctx.lineWidth = 2;
      for (const point of hand.landmarks) {
        this.ctx.beginPath();
        this.ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
        this.ctx.fill();
      }
      if (hand.fingerPosition) {
        this.ctx.strokeStyle = '#ffffff';
        this.ctx.beginPath();
        this.ctx.arc(hand.fingerPosition.x, hand.fingerPosition.y, 12, 0, Math.PI * 2);
        this.ctx.stroke();
      }
    });
  }

  private drawHandBlade(result: HandTrackingResult): void {
    const hands = result.hands.length > 0 ? result.hands : [result];
    const bladeHands = hands.filter((hand) => hand.bladeSegment);
    if (bladeHands.length === 0) {
      return;
    }

    const colors = [
      { glow: 'rgba(214, 245, 255, 0.82)', wide: '230, 250, 255', core: '#f8fbff' },
      { glow: 'rgba(255, 185, 229, 0.82)', wide: '255, 205, 238', core: '#fff0fa' }
    ];
    this.ctx.save();
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    bladeHands.forEach((hand, index) => {
      if (!hand.bladeSegment) {
        return;
      }
      const { from, to } = hand.bladeSegment;
      const alpha = 0.35 + hand.bladeConfidence * 0.5;
      const color = colors[index % colors.length];
      this.ctx.shadowColor = color.glow;
      this.ctx.shadowBlur = 18;
      this.ctx.strokeStyle = `rgba(${color.wide}, ${alpha})`;
      this.ctx.lineWidth = 22;
      this.ctx.beginPath();
      this.ctx.moveTo(from.x, from.y);
      this.ctx.lineTo(to.x, to.y);
      this.ctx.stroke();
      this.ctx.shadowBlur = 0;
      this.ctx.strokeStyle = color.core;
      this.ctx.lineWidth = 5;
      this.ctx.beginPath();
      this.ctx.moveTo(from.x, from.y);
      this.ctx.lineTo(to.x, to.y);
      this.ctx.stroke();
    });
    this.ctx.restore();
  }

  private drawCenterMessage(title: string, subtitle: string): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    this.ctx.save();
    this.ctx.fillStyle = 'rgba(9, 14, 18, 0.36)';
    this.ctx.fillRect(0, 0, width, height);
    this.ctx.textAlign = 'center';
    this.ctx.fillStyle = '#f8fbff';
    this.ctx.font = '700 42px system-ui, sans-serif';
    this.ctx.fillText(title, width / 2, height / 2 - 10);
    this.ctx.fillStyle = '#cfe7ee';
    this.ctx.font = '500 18px system-ui, sans-serif';
    this.ctx.fillText(subtitle, width / 2, height / 2 + 28);
    this.ctx.restore();
  }

  private createFruitImages(): Map<string, HTMLImageElement> {
    const images = new Map<string, HTMLImageElement>();
    if (typeof Image === 'undefined') {
      return images;
    }

    for (const visual of ['apple', 'orange', 'lime', 'berry', 'plum']) {
      const image = new Image();
      image.decoding = 'async';
      image.src = publicAssetUrl(`fruits/${visual}.svg`);
      images.set(visual, image);
    }
    return images;
  }
}
