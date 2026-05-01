import type { DebugFlags, DebugMetrics } from '../types';

const flagLabels: Record<keyof DebugFlags, string> = {
  showHandLandmarks: 'Hand landmarks',
  showKnifeTrail: 'Knife trail',
  showCollisionCircles: 'Collision circles',
  showHitPoints: 'Hit points'
};

const metricLabels: Array<[keyof DebugMetrics, string]> = [
  ['fps', 'FPS'],
  ['handTrackingMs', 'handTrackingMs'],
  ['renderMs', 'renderMs'],
  ['collisionMs', 'collisionMs'],
  ['fruitCount', 'fruitCount'],
  ['isHandVisible', 'isHandVisible'],
  ['fingerPosition', 'fingerPosition'],
  ['velocity', 'velocity'],
  ['inputMode', 'inputMode'],
  ['isBladeGesture', 'isBladeGesture']
];

export class DebugPanel {
  private readonly metricNodes = new Map<keyof DebugMetrics, HTMLElement>();

  constructor(
    private readonly root: HTMLElement,
    private readonly flags: DebugFlags
  ) {
    this.mount();
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  isVisible(): boolean {
    return !this.root.hidden;
  }

  toggle(): void {
    this.setVisible(this.root.hidden);
  }

  render(metrics: DebugMetrics): void {
    this.setMetric('fps', metrics.fps.toFixed(1));
    this.setMetric('handTrackingMs', metrics.handTrackingMs.toFixed(1));
    this.setMetric('renderMs', metrics.renderMs.toFixed(1));
    this.setMetric('collisionMs', metrics.collisionMs.toFixed(1));
    this.setMetric('fruitCount', String(metrics.fruitCount));
    this.setMetric('isHandVisible', String(metrics.isHandVisible));
    this.setMetric(
      'fingerPosition',
      metrics.fingerPosition ? `${metrics.fingerPosition.x.toFixed(0)}, ${metrics.fingerPosition.y.toFixed(0)}` : 'none'
    );
    this.setMetric('velocity', `${metrics.velocity.x.toFixed(0)}, ${metrics.velocity.y.toFixed(0)}`);
    this.setMetric('inputMode', metrics.inputMode);
    this.setMetric('isBladeGesture', String(metrics.isBladeGesture));
  }

  private mount(): void {
    const metricsMarkup = metricLabels
      .map(([key, label]) => `<div><dt>${label}</dt><dd data-metric="${key}">-</dd></div>`)
      .join('');
    const togglesMarkup = (Object.keys(this.flags) as Array<keyof DebugFlags>)
      .map((key) => {
        const checked = this.flags[key] ? 'checked' : '';
        return `<label><input data-flag="${key}" type="checkbox" ${checked} /> ${flagLabels[key]}</label>`;
      })
      .join('');

    this.root.innerHTML = `
      <h2>Debug</h2>
      <dl>${metricsMarkup}</dl>
      <div class="debugToggles">${togglesMarkup}</div>
    `;

    this.root.querySelectorAll<HTMLElement>('[data-metric]').forEach((node) => {
      this.metricNodes.set(node.dataset.metric as keyof DebugMetrics, node);
    });
    this.root.querySelectorAll<HTMLInputElement>('input[data-flag]').forEach((input) => {
      input.addEventListener('change', () => {
        const key = input.dataset.flag as keyof DebugFlags;
        this.flags[key] = input.checked;
      });
    });
  }

  private setMetric(key: keyof DebugMetrics, value: string): void {
    const node = this.metricNodes.get(key);
    if (node && node.textContent !== value) {
      node.textContent = value;
    }
  }
}
