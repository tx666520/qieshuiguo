import './style.css';
import { GameAudio } from './engine/audio';
import { publicAssetUrl } from './engine/assets';
import { GameState } from './engine/gameState';
import { KnifeTrail } from './engine/knifeTrail';
import { difficulties, getDifficulty, levels, type DifficultyId, type LevelConfig } from './engine/levels';
import { getLyricState } from './engine/lyrics';
import { PerformanceMonitor } from './engine/performance';
import { Renderer } from './engine/renderer';
import { createImportedLevel } from './engine/songImport';
import { loadSongPackLevels } from './engine/songPack';
import { PointerInput } from './input/pointerInput';
import { HandTracker } from './tracking/handTracker';
import type { DebugFlags, HandTrackingResult, InputMode, KnifeSegment } from './types';
import { DebugPanel } from './ui/debugPanel';

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Missing required DOM node: ${selector}`);
  }
  return element;
}

const canvas = requireElement<HTMLCanvasElement>('#gameCanvas');
const video = requireElement<HTMLVideoElement>('#cameraPreview');
const scoreValue = requireElement<HTMLElement>('#scoreValue');
const comboValue = requireElement<HTMLElement>('#comboValue');
const livesValue = requireElement<HTMLElement>('#livesValue');
const timeValue = requireElement<HTMLElement>('#timeValue');
const goalValue = requireElement<HTMLElement>('#goalValue');
const levelTitleValue = requireElement<HTMLElement>('#levelTitleValue');
const difficultyValue = requireElement<HTMLElement>('#difficultyValue');
const currentLyric = requireElement<HTMLElement>('#currentLyric');
const nextLyric = requireElement<HTMLElement>('#nextLyric');
const lyricProgressFill = requireElement<HTMLElement>('#lyricProgressFill');
const modeOverlay = requireElement<HTMLElement>('#modeOverlay');
const resultOverlay = requireElement<HTMLElement>('#resultOverlay');
const resultTitle = requireElement<HTMLElement>('#resultTitle');
const resultSummary = requireElement<HTMLElement>('#resultSummary');
const retryButton = requireElement<HTMLButtonElement>('#retryButton');
const nextLevelButton = requireElement<HTMLButtonElement>('#nextLevelButton');
const levelMenuButton = requireElement<HTMLButtonElement>('#levelMenuButton');
const difficultySelect = requireElement<HTMLElement>('#difficultySelect');
const playModeSelect = requireElement<HTMLElement>('#playModeSelect');
const categorySelect = requireElement<HTMLElement>('#categorySelect');
const levelGrid = requireElement<HTMLElement>('#levelGrid');
const levelPreview = requireElement<HTMLElement>('#levelPreview');
const songFileInput = requireElement<HTMLInputElement>('#songFileInput');
const songUrlInput = requireElement<HTMLInputElement>('#songUrlInput');
const loadSongUrlButton = requireElement<HTMLButtonElement>('#loadSongUrlButton');
const lyricsInput = requireElement<HTMLTextAreaElement>('#lyricsInput');
const clearCustomSongButton = requireElement<HTMLButtonElement>('#clearCustomSongButton');
const songImportStatus = requireElement<HTMLElement>('#songImportStatus');
const overlayHint = requireElement<HTMLElement>('#overlayHint');
const toast = requireElement<HTMLElement>('#toast');
const mouseModeButton = requireElement<HTMLButtonElement>('#mouseModeButton');
const cameraModeButton = requireElement<HTMLButtonElement>('#cameraModeButton');
const menuButton = requireElement<HTMLButtonElement>('#menuButton');
const pauseButton = requireElement<HTMLButtonElement>('#pauseButton');
const restartButton = requireElement<HTMLButtonElement>('#restartButton');
const debugButton = requireElement<HTMLButtonElement>('#debugButton');
const debugRoot = requireElement<HTMLElement>('#debugPanel');

const ctx = canvas.getContext('2d', { alpha: false });
if (!ctx) {
  throw new Error('Canvas 2D is not available.');
}
const context = ctx;

const debugFlags: DebugFlags = {
  showHandLandmarks: true,
  showKnifeTrail: false,
  showCollisionCircles: false,
  showHitPoints: true
};

const monitor = new PerformanceMonitor();
const renderer = new Renderer(canvas, ctx);
const game = new GameState(1, 1);
const audio = new GameAudio();
const pointerInput = new PointerInput(canvas);
const debugPanel = new DebugPanel(debugRoot, debugFlags);
let handTracker: HandTracker | null = null;
let handResult: HandTrackingResult | null = null;
let activeHandBlades: KnifeSegment[] = [];
let inputMode: InputMode = 'mouse';
const pointerTrail = new KnifeTrail();
const handTrails = [new KnifeTrail(), new KnifeTrail()];
let selectedLevel: LevelConfig = levels[0];
let songPackLevels: LevelConfig[] = [];
let importedLevels: LevelConfig[] = [];
let selectedDifficultyId: DifficultyId = 'normal';
type PlayModeId = NonNullable<LevelConfig['playMode']>;
type PlayModeConfig = {
  id: PlayModeId;
  label: string;
  shortLabel: string;
  description: string;
  fruitMultiplier: number;
  targetMultiplier: number;
  livesBonus: number;
  endless: boolean;
};
const playModes: PlayModeConfig[] = [
  {
    id: 'solo',
    label: '单人 Live',
    shortLabel: 'Solo',
    description: '标准歌单挑战，听完整首歌后结算。',
    fruitMultiplier: 1,
    targetMultiplier: 1,
    livesBonus: 0,
    endless: false
  },
  {
    id: 'duo',
    label: '双人合奏',
    shortLabel: 'Duo',
    description: '摄像头模式可同时识别两只手刀；指针模式仍是一条刀光，适合轮流切或触屏接力。',
    fruitMultiplier: 1.35,
    targetMultiplier: 1.45,
    livesBonus: 1,
    endless: false
  },
  {
    id: 'endless',
    label: '无尽电台',
    shortLabel: 'Endless',
    description: '当前歌曲节奏和音频循环播放，不按目标分结算，生命耗尽才结束。',
    fruitMultiplier: 1.12,
    targetMultiplier: 1,
    livesBonus: 0,
    endless: true
  }
];
let selectedPlayMode: PlayModeId = 'solo';
let selectedCategory = 'all';
let lastFrameTime = performance.now();
let lastHandUpdate = 0;
let missingHandSince: number | null = null;
let waitingForHandToStart = false;
let lastLevelComplete = false;
let lastLevelFailed = false;
let toastTimer = 0;
let renderedMenuKey = '';
let renderedCategoryKey = '';

function resizeCanvas(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(320, window.innerWidth);
  const height = Math.max(480, window.innerHeight);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  game.resize(width, height);
}

function showToast(message: string, timeout = 2800): void {
  toast.textContent = message;
  toast.classList.add('visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('visible'), timeout);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function describeLevelKind(level: LevelConfig): string {
  if (level.source === 'imported') {
    return '本地导入歌曲';
  }
  if (level.karaoke === false) {
    return '纯音乐节奏关卡';
  }
  if (level.audioUrl || level.audioBuffer) {
    return '演唱歌曲 + 歌词';
  }
  return '歌曲关卡';
}

function setMode(mode: InputMode): void {
  inputMode = mode;
  monitor.metrics.inputMode = mode;
  document.body.dataset.inputMode = mode;
  if (mode === 'mouse') {
    handTracker?.stop();
    handTracker = null;
    handResult = null;
    resetHandTrails();
  }
}

function resetPointerTrail(): void {
  pointerTrail.reset();
}

function resetHandTrails(): void {
  for (const handTrail of handTrails) {
    handTrail.reset();
  }
  activeHandBlades = [];
}

function resetInputTrails(): void {
  resetPointerTrail();
  resetHandTrails();
}

function pruneInputTrails(now: number): void {
  pointerTrail.prune(now);
  for (const handTrail of handTrails) {
    handTrail.prune(now);
  }
}

function getKnifeSegments(): KnifeSegment[] {
  if (inputMode === 'hand') {
    return [...handTrails.flatMap((handTrail) => handTrail.getSegments()), ...activeHandBlades];
  }
  return pointerTrail.getSegments();
}

function getVisibleKnifeTrails() {
  if (inputMode === 'hand') {
    return handTrails.map((handTrail) => handTrail.getPoints()).filter((points) => points.length > 0);
  }
  const points = pointerTrail.getPoints();
  return points.length > 0 ? [points] : [];
}

function getPlayableLevels(): LevelConfig[] {
  const baseLevels = songPackLevels.length > 0 ? songPackLevels : levels.filter((level) => level.audioUrl || level.audioBuffer);
  return [...baseLevels, ...importedLevels];
}

function getVisibleLevels(playableLevels = getPlayableLevels()): LevelConfig[] {
  const difficulty = getDifficulty(selectedDifficultyId);
  const playMode = getPlayMode();
  const levelsInCategory =
    selectedCategory === 'all' ? playableLevels : playableLevels.filter((level) => (level.category ?? '其他舞台') === selectedCategory);
  return [...levelsInCategory].sort((a, b) => {
    const difficultyDelta = getDisplayedDifficulty(a, difficulty, playMode) - getDisplayedDifficulty(b, difficulty, playMode);
    if (difficultyDelta !== 0) {
      return difficultyDelta;
    }
    const bpmDelta = a.bpm - b.bpm;
    if (bpmDelta !== 0) {
      return bpmDelta;
    }
    return a.index - b.index;
  });
}

function getLevelRecord(level: LevelConfig, difficultyId = selectedDifficultyId, playModeId = selectedPlayMode): { stars: number; score: number } | null {
  try {
    const raw = window.localStorage.getItem(`fruit-beat-record:${level.id}:${difficultyId}:${playModeId}`);
    return raw ? (JSON.parse(raw) as { stars: number; score: number }) : null;
  } catch {
    return null;
  }
}

function saveLevelRecord(level: LevelConfig, stars: number, score: number, difficultyId = selectedDifficultyId, playModeId = selectedPlayMode): void {
  const previous = getLevelRecord(level, difficultyId, playModeId);
  if (previous && previous.stars > stars) {
    return;
  }
  if (previous && previous.stars === stars && previous.score >= score) {
    return;
  }
  window.localStorage.setItem(`fruit-beat-record:${level.id}:${difficultyId}:${playModeId}`, JSON.stringify({ stars, score }));
}

function renderStars(stars: number): string {
  return '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
}

function getPlayMode(id: PlayModeId = selectedPlayMode): PlayModeConfig {
  return playModes.find((mode) => mode.id === id) ?? playModes[0];
}

function getDisplayedDifficulty(level: LevelConfig, difficulty = getDifficulty(selectedDifficultyId), playMode = getPlayMode()): number {
  const modePressure = playMode.id === 'duo' ? 0.55 : playMode.id === 'endless' ? 0.35 : 0;
  const score =
    level.baseDifficulty * difficulty.rhythmScale +
    (difficulty.fruitMultiplier - 1) * 1.55 +
    (difficulty.speedMultiplier - 1) * 1.35 +
    (playMode.fruitMultiplier - 1) * 1.25 +
    modePressure;
  return Math.max(0.8, Math.min(9.9, Number(score.toFixed(1))));
}

function describeDifficulty(level: LevelConfig, difficulty = getDifficulty(selectedDifficultyId), playMode = getPlayMode()): string {
  const score = getDisplayedDifficulty(level, difficulty, playMode);
  const tier = score < 2.4 ? '治愈' : score < 4.4 ? '轻快' : score < 6.4 ? '热歌' : score < 8.2 ? '高燃' : '魔王';
  return `${tier} ${score.toFixed(1)}`;
}

function describeSongMeta(level: LevelConfig, difficulty = getDifficulty(selectedDifficultyId), playMode = getPlayMode()): string {
  const targetScore = Math.round(level.targetScore * difficulty.targetMultiplier * playMode.targetMultiplier);
  const lives = Math.max(1, level.lives + difficulty.livesBonus + playMode.livesBonus);
  const goalText = playMode.endless ? '目标 无尽' : `目标 ${targetScore} 分`;
  return `节拍 ${level.bpm} BPM · 难度 ${describeDifficulty(level, difficulty, playMode)} · ${goalText} · 生命 ${lives} 条`;
}

function renderMenus(): void {
  const difficulty = getDifficulty(selectedDifficultyId);
  const playMode = getPlayMode();
  const playableLevels = getPlayableLevels();
  const categories = ['all', ...Array.from(new Set(playableLevels.map((level) => level.category ?? '其他舞台')))];
  if (!categories.includes(selectedCategory)) {
    selectedCategory = 'all';
  }
  const visibleLevels = getVisibleLevels(playableLevels);
  if (visibleLevels.length > 0 && !visibleLevels.some((level) => level.id === selectedLevel.id)) {
    selectedLevel = visibleLevels[0];
    previewSelectedLevel();
  }
  const menuKey = `${selectedDifficultyId}|${selectedPlayMode}|${visibleLevels.map((level) => `${level.id}:${level.index}:${level.source ?? 'builtin'}:${level.audioUrl ?? ''}:${level.category ?? ''}`).join('|')}`;
  const categoryKey = categories.join('|');

  if (difficultySelect.childElementCount !== difficulties.length) {
    difficultySelect.innerHTML = difficulties
      .map((item) => {
        const sample = describeDifficulty(selectedLevel, item, playMode);
        return `<button type="button" data-difficulty="${item.id}"><strong>${item.label}</strong><small>${sample}</small></button>`;
      })
      .join('');
  } else {
    for (const button of difficultySelect.querySelectorAll<HTMLButtonElement>('button[data-difficulty]')) {
      const item = getDifficulty(button.dataset.difficulty as DifficultyId);
      const small = button.querySelector('small');
      if (small) {
        small.textContent = describeDifficulty(selectedLevel, item, playMode);
      }
    }
  }

  if (playModeSelect.childElementCount !== playModes.length) {
    playModeSelect.innerHTML = playModes
      .map((mode) => `<button type="button" data-play-mode="${mode.id}"><strong>${mode.label}</strong><small>${mode.description}</small></button>`)
      .join('');
  }

  if (renderedCategoryKey !== categoryKey) {
    categorySelect.innerHTML = categories
      .map((category) => {
        const label = category === 'all' ? '全部曲库' : category;
        const count = category === 'all' ? playableLevels.length : playableLevels.filter((level) => (level.category ?? '其他舞台') === category).length;
        return `<button type="button" data-category="${escapeHtml(category)}">${escapeHtml(label)} <span>${count}</span></button>`;
      })
      .join('');
    renderedCategoryKey = categoryKey;
  }

  if (renderedMenuKey !== menuKey) {
    const nodes = visibleLevels
      .map((level) => {
        const numberLabel = level.source === 'imported' ? '♪' : String(level.index);
        const kindLabel = [describeLevelKind(level), level.style].filter(Boolean).join(' · ');
        const record = getLevelRecord(level);
        const stars = record ? `<span class="songStars">${renderStars(record.stars)}</span>` : '<span class="songStars empty">☆☆☆</span>';
        return `
          <button type="button" class="songCard" data-level="${level.id}">
            <span class="songNumber">${escapeHtml(numberLabel)}</span>
            <span class="songInfo">
              <strong>${escapeHtml(level.title)}</strong>
              <small>${escapeHtml(kindLabel)}</small>
            </span>
            ${stars}
            <span class="songMeta" data-level-meta="${level.id}"></span>
          </button>
        `;
      })
      .join('');
    levelGrid.innerHTML = nodes;
    renderedMenuKey = menuKey;
  }

  for (const button of difficultySelect.querySelectorAll<HTMLButtonElement>('button[data-difficulty]')) {
    button.classList.toggle('active', button.dataset.difficulty === selectedDifficultyId);
  }
  for (const button of playModeSelect.querySelectorAll<HTMLButtonElement>('button[data-play-mode]')) {
    button.classList.toggle('active', button.dataset.playMode === selectedPlayMode);
  }
  for (const button of categorySelect.querySelectorAll<HTMLButtonElement>('button[data-category]')) {
    button.classList.toggle('active', button.dataset.category === selectedCategory);
  }

  for (const button of levelGrid.querySelectorAll<HTMLButtonElement>('button[data-level]')) {
    const level = playableLevels.find((item) => item.id === button.dataset.level);
    if (!level) {
      continue;
    }
    button.classList.toggle('active', level.id === selectedLevel.id);
    const meta = button.querySelector<HTMLElement>('[data-level-meta]');
    if (meta) {
      meta.textContent = describeSongMeta(level, difficulty, playMode);
    }
  }
  renderLevelPreview(difficulty);

  if (importedLevels.length > 0) {
    songImportStatus.textContent = `已导入 ${importedLevels.length} 首本地歌曲。`;
  }
  clearCustomSongButton.disabled = importedLevels.length === 0;
  difficultyValue.textContent = difficulty.label;
}

function renderLevelPreview(difficulty = getDifficulty(selectedDifficultyId)): void {
  const playMode = getPlayMode();
  const targetScore = Math.round(selectedLevel.targetScore * difficulty.targetMultiplier * playMode.targetMultiplier);
  const lives = Math.max(1, selectedLevel.lives + difficulty.livesBonus + playMode.livesBonus);
  const songKind = selectedLevel.karaoke === false
    ? '纯音乐节奏关卡'
    : selectedLevel.audioUrl || selectedLevel.audioBuffer
      ? '演唱歌曲 + 同步歌词'
      : '歌曲关卡';
  const styleText = selectedLevel.style ? `风格：${selectedLevel.style}` : '风格：自动';
  const lyricPreview = selectedLevel.karaoke === false
    ? '<li>无 LRC 歌词：水果会按音频节拍、能量峰值和 BPM 生成。</li>'
    : selectedLevel.lyrics.slice(0, 3).map((line) => `<li>${escapeHtml(line.text)}</li>`).join('');
  const difficultyText = `显示难度 ${describeDifficulty(selectedLevel, difficulty, playMode)} · 水果 x${(difficulty.fruitMultiplier * playMode.fruitMultiplier).toFixed(2)} · 速度 x${difficulty.speedMultiplier.toFixed(2)} · 每 ${difficulty.bombEvery} 个普通水果后固定 1 个炸弹`;
  const goalText = playMode.endless ? '无尽' : String(targetScore);
  levelPreview.innerHTML = `
    <div class="previewStage">
      <span class="previewBadge">${songKind}</span>
      <strong>${selectedLevel.index}. ${escapeHtml(selectedLevel.title)}</strong>
      <p>${escapeHtml(selectedLevel.description)}</p>
      <p>${escapeHtml(styleText)}</p>
      <dl>
        <div><dt>节拍 BPM</dt><dd>${selectedLevel.bpm}</dd></div>
        <div><dt>显示难度</dt><dd>${getDisplayedDifficulty(selectedLevel, difficulty, playMode).toFixed(1)}</dd></div>
        <div><dt>Goal</dt><dd>${goalText}</dd></div>
        <div><dt>Lives</dt><dd>${lives}</dd></div>
      </dl>
      <p><strong>${playMode.label}</strong>：${escapeHtml(playMode.description)}</p>
      <p>BPM 表示每分钟节拍数，数值越高歌曲通常越快；显示难度会综合歌曲节奏、当前难度和玩法模式。</p>
      <p>${difficultyText}</p>
      <ol>${lyricPreview}</ol>
    </div>
  `;
}

function prepareSelectedLevel(): void {
  const difficulty = getDifficulty(selectedDifficultyId);
  const playMode = getPlayMode();
  const adjustedLevel = {
    ...selectedLevel,
    audioUrl: selectedLevel.audioUrl ? publicAssetUrl(selectedLevel.audioUrl) : undefined,
    lives: Math.max(1, selectedLevel.lives + playMode.livesBonus),
    targetScore: Math.round(selectedLevel.targetScore * difficulty.targetMultiplier * playMode.targetMultiplier),
    playMode: playMode.id,
    playModeLabel: playMode.label,
    playModeFruitMultiplier: playMode.fruitMultiplier,
    endless: playMode.endless
  };
  game.startLevel(adjustedLevel, difficulty);
  lastLevelComplete = false;
  lastLevelFailed = false;
}

function formatLyricTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const wholeSeconds = Math.floor(seconds % 60);
  const centiseconds = Math.floor((seconds % 1) * 100);
  return `${String(minutes).padStart(2, '0')}:${String(wholeSeconds).padStart(2, '0')}.${String(centiseconds).padStart(2, '0')}`;
}

function lyricsToLrc(level: LevelConfig): string {
  return level.lyrics.map((line) => `[${formatLyricTime(line.time)}]${line.text}`).join('\n');
}

async function ensureSelectedLevelReady(): Promise<void> {
  if (!selectedLevel.audioUrl || selectedLevel.audioBuffer) {
    return;
  }
  const audioUrl = publicAssetUrl(selectedLevel.audioUrl);
  if (/^https?:\/\//i.test(audioUrl) && !audioUrl.startsWith(window.location.origin)) {
    return;
  }

  showToast(`正在准备真人声歌曲：${selectedLevel.title}`, 2200);
  try {
    const response = await fetch(audioUrl);
    if (!response.ok) {
      throw new Error(`Audio request failed: ${response.status}`);
    }
    const buffer = await audio.decodeAudioData(await response.arrayBuffer());
    const analyzed = createImportedLevel({
      title: selectedLevel.title,
      audioBuffer: buffer,
      lyricsText: lyricsToLrc(selectedLevel),
      index: selectedLevel.index,
      parentId: selectedLevel.tree.parent,
      durationLimit: selectedLevel.duration
    });
    Object.assign(selectedLevel, {
      audioBuffer: buffer,
      bpm: analyzed.bpm,
      song: analyzed.song
    });
    renderMenus();
  } catch (error) {
    console.warn(error);
    showToast('真人声歌曲加载失败，先使用节奏合成音继续。', 3600);
  }
}

function previewSelectedLevel(): void {
  if (modeOverlay.classList.contains('hidden')) {
    return;
  }
  prepareSelectedLevel();
  game.setPaused(true);
  updateHud();
}

function startCurrentMusic(): void {
  const snapshot = game.snapshot();
  audio.startMusic(snapshot.level ?? selectedLevel, snapshot.levelElapsed);
}

function showResultOverlay(passed: boolean): void {
  const snapshot = game.snapshot();
  audio.stopMusic();
  if (passed) {
    audio.playLevelComplete();
  } else {
    audio.playLevelFailed();
  }
  const stars = computeStars(snapshot.score, snapshot.targetScore, snapshot.lives, passed);
  if (snapshot.level) {
    saveLevelRecord(snapshot.level, stars, snapshot.score);
    renderedMenuKey = '';
  }
  resultTitle.textContent = passed ? 'Level Clear' : selectedPlayMode === 'endless' ? 'Endless Result' : 'Try Again';
  const scoreTarget = snapshot.level?.endless ? `Score ${snapshot.score}` : `Score ${snapshot.score}/${snapshot.targetScore}`;
  resultSummary.innerHTML = `
    <span class="resultStars">${renderStars(stars)}</span>
    <span>${escapeHtml(selectedLevel.title)} · ${scoreTarget}</span>
  `;
  const playableLevels = getPlayableLevels();
  const hasNext = playableLevels.findIndex((level) => level.id === selectedLevel.id) < playableLevels.length - 1;
  nextLevelButton.hidden = !passed || !hasNext;
  resultOverlay.classList.remove('hidden');
}

function computeStars(score: number, targetScore: number, lives: number, passed: boolean): number {
  if (!passed) {
    return score >= targetScore * 0.7 ? 1 : 0;
  }
  const ratio = score / Math.max(1, targetScore);
  if (ratio >= 1.35 && lives >= 3) {
    return 3;
  }
  if (ratio >= 1.12 || lives >= 2) {
    return 2;
  }
  return 1;
}

function hideResultOverlay(): void {
  resultOverlay.classList.add('hidden');
}

function openLevelMenu(): void {
  audio.stopMusic();
  hideResultOverlay();
  resetInputTrails();
  prepareSelectedLevel();
  game.setPaused(true);
  waitingForHandToStart = false;
  modeOverlay.classList.remove('hidden');
  renderMenus();
}

async function startCameraMode(): Promise<void> {
  audio.unlock();
  hideResultOverlay();
  try {
    const tracker = new HandTracker({
      video,
      mirror: true,
      maxHands: selectedPlayMode === 'duo' ? 2 : 1,
      getCanvasSize: () => ({ width: window.innerWidth, height: window.innerHeight })
    });
    overlayHint.textContent = '正在加载本地手势模型...';
    await tracker.start();
    handTracker = tracker;
    setMode('hand');
    resetInputTrails();
    await ensureSelectedLevelReady();
    prepareSelectedLevel();
    game.setPaused(false);
    waitingForHandToStart = true;
    startCurrentMusic();
    modeOverlay.classList.add('hidden');
    showToast('歌曲已开始播放。摆出手刀后会从头正式开局。');
  } catch (error) {
    console.warn(error);
    setMode('mouse');
    resetInputTrails();
    await ensureSelectedLevelReady();
    prepareSelectedLevel();
    waitingForHandToStart = false;
    startCurrentMusic();
    modeOverlay.classList.add('hidden');
    showToast('摄像头不可用或权限被拒绝，已切换到鼠标/触屏模式。', 4200);
  }
}

async function startMouseMode(): Promise<void> {
  audio.unlock();
  hideResultOverlay();
  setMode('mouse');
  resetInputTrails();
  await ensureSelectedLevelReady();
  prepareSelectedLevel();
  waitingForHandToStart = false;
  startCurrentMusic();
  modeOverlay.classList.add('hidden');
  showToast('鼠标/触屏模式已开启。按住拖动刀光切水果。');
}

async function retryCurrentLevel(): Promise<void> {
  audio.unlock();
  audio.stopMusic();
  hideResultOverlay();
  resetInputTrails();
  await ensureSelectedLevelReady();
  prepareSelectedLevel();
  if (inputMode === 'hand') {
    game.setPaused(false);
    waitingForHandToStart = true;
    startCurrentMusic();
    showToast('伸出食指后重新开始。', 1800);
  } else {
    waitingForHandToStart = false;
    startCurrentMusic();
  }
}

async function goToNextLevel(): Promise<void> {
  const playableLevels = getPlayableLevels();
  const currentIndex = playableLevels.findIndex((level) => level.id === selectedLevel.id);
  const nextLevel = playableLevels[currentIndex + 1];
  if (nextLevel) {
    selectedLevel = nextLevel;
  }
  renderMenus();
  await retryCurrentLevel();
}

async function importSongFromArrayBuffer(name: string, data: ArrayBuffer): Promise<void> {
  audio.unlock();
  songImportStatus.textContent = '正在解码和分析歌曲...';
  try {
    const buffer = await audio.decodeAudioData(data);
    const parentId = levels.at(-1)?.id;
    const importedLevel = createImportedLevel({
      title: name,
      audioBuffer: buffer,
      lyricsText: lyricsInput.value,
      index: getPlayableLevels().length + 1,
      parentId
    });
    importedLevels = [...importedLevels, importedLevel];
    selectedLevel = importedLevel;
    renderedMenuKey = '';
    renderMenus();
    showToast(`已生成歌曲关卡：${importedLevel.title}`, 2600);
  } catch (error) {
    console.warn(error);
    songImportStatus.textContent = '导入失败，请换一个浏览器能解码的音频文件。';
    showToast('歌曲导入失败。', 3200);
  }
}

async function importSongFiles(files: FileList): Promise<void> {
  const audioFiles = Array.from(files).filter((file) => file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/i.test(file.name));
  const lyricFiles = Array.from(files).filter((file) => /\.lrc$/i.test(file.name));
  const lyricsByName = new Map<string, string>();
  for (const file of lyricFiles) {
    lyricsByName.set(file.name.replace(/\.lrc$/i, '').toLowerCase(), await file.text());
  }

  if (audioFiles.length === 0) {
    showToast('请选择音频文件，LRC 可以一起多选。', 2600);
    return;
  }

  audio.unlock();
  songImportStatus.textContent = `正在导入 ${audioFiles.length} 首歌曲...`;
  for (const file of audioFiles) {
    const key = file.name.replace(/\.[a-z0-9]{2,5}$/i, '').toLowerCase();
    const lyricsText = lyricsByName.get(key) ?? lyricsInput.value;
    try {
      const buffer = await audio.decodeAudioData(await file.arrayBuffer());
      const importedLevel = createImportedLevel({
        title: file.name,
        audioBuffer: buffer,
        lyricsText,
        index: getPlayableLevels().length + 1,
        parentId: levels.at(-1)?.id
      });
      importedLevels = [...importedLevels, importedLevel];
      selectedLevel = importedLevel;
    } catch (error) {
      console.warn(error);
      showToast(`${file.name} 导入失败。`, 2600);
    }
  }
  renderedMenuKey = '';
  renderMenus();
  previewSelectedLevel();
  songImportStatus.textContent = `已导入 ${importedLevels.length} 首本地歌曲。`;
}

async function importSongFromUrl(): Promise<void> {
  const url = songUrlInput.value.trim();
  if (!/^https?:\/\//i.test(url)) {
    showToast('请输入 http 或 https 音频链接。', 2200);
    return;
  }

  songImportStatus.textContent = '正在读取音频 URL...';
  try {
    const response = await fetch(url, { mode: 'cors' });
    if (!response.ok) {
      throw new Error(`Audio request failed: ${response.status}`);
    }
    const data = await response.arrayBuffer();
    const name = decodeURIComponent(url.split('/').pop()?.split('?')[0] || '在线歌曲');
    await importSongFromArrayBuffer(name, data);
  } catch (error) {
    console.warn(error);
    songImportStatus.textContent = 'URL 读取失败，可下载后用本地文件导入。';
    showToast('这个音频链接不允许浏览器直接读取，建议下载后导入。', 4200);
  }
}

async function initializeSongPack(): Promise<void> {
  const loadedLevels = await loadSongPackLevels(1);
  if (loadedLevels.length === 0) {
    return;
  }
  songPackLevels = loadedLevels;
  selectedLevel = getVisibleLevels(songPackLevels)[0] ?? songPackLevels[0];
  renderedMenuKey = '';
  renderMenus();
  previewSelectedLevel();
  showToast(`已加载 ${songPackLevels.length} 首授权歌曲。`, 2600);
}

function updateHud(): void {
  const snapshot = game.snapshot();
  scoreValue.textContent = String(snapshot.score);
  comboValue.textContent = `x${snapshot.combo}`;
  livesValue.textContent = String(snapshot.lives);
  timeValue.textContent = snapshot.level ? `${Math.ceil(snapshot.levelTimeLeft)}s` : '-';
  goalValue.textContent = snapshot.level ? (snapshot.level.endless ? '∞' : String(snapshot.targetScore)) : '-';
  levelTitleValue.textContent = snapshot.level ? `${snapshot.level.index}. ${snapshot.level.title}` : 'Level Select';
  difficultyValue.textContent = snapshot.difficulty?.label ?? getDifficulty(selectedDifficultyId).label;
  const lyricState = getLyricState(snapshot.level, snapshot.levelElapsed);
  currentLyric.textContent = lyricState.current?.text ?? (snapshot.isPaused ? '准备好了吗，一起唱着切水果' : '听前奏，跟着节奏来');
  nextLyric.textContent = lyricState.next ? `下一句：${lyricState.next.text}` : '这一段唱完就到终点';
  lyricProgressFill.style.width = `${Math.round(lyricState.progress * 100)}%`;
  pauseButton.textContent = snapshot.isPaused ? 'Resume' : 'Pause';
  document.body.dataset.gameState = waitingForHandToStart
    ? 'waiting-for-hand'
    : snapshot.isGameOver
      ? 'game-over'
      : snapshot.isPaused
        ? 'paused'
        : 'running';
  document.body.dataset.fruitCount = String(snapshot.fruits.length);
  document.body.dataset.playMode = snapshot.level?.playMode ?? selectedPlayMode;
}

function feedInput(now: number): void {
  if (inputMode === 'hand' && handTracker) {
    const profile = monitor.getProfile();
    if (now - lastHandUpdate >= profile.handIntervalMs) {
      try {
        handResult = handTracker.update(now);
      } catch (error) {
        console.warn(error);
        setMode('mouse');
        resetInputTrails();
        showToast('手势识别运行异常，已切换到鼠标/触屏模式。', 4200);
        return;
      }
      lastHandUpdate = now;
      monitor.metrics.handTrackingMs = handResult.handTrackingMs;
      monitor.metrics.isHandVisible = handResult.isHandVisible;
      monitor.metrics.fingerPosition = handResult.fingerPosition;
      monitor.metrics.velocity = handResult.velocity;
      monitor.metrics.isBladeGesture = handResult.isBladeGesture;
    }

    const hands = handResult?.hands.slice(0, handTrails.length) ?? [];
    const bladeHands = hands.filter((hand) => hand.bladeSegment && hand.isBladeGesture && hand.confidence > 0.4);
    if (bladeHands.length > 0) {
      if (waitingForHandToStart) {
        waitingForHandToStart = false;
        resetInputTrails();
        prepareSelectedLevel();
        startCurrentMusic();
        showToast(bladeHands.length > 1 ? '已识别到双手刀光，开始切水果。' : '已识别到手，开始切水果。', 1800);
      }
      activeHandBlades = [];
      hands.forEach((hand, index) => {
        const handTrail = handTrails[index];
        if (!handTrail) {
          return;
        }
        if (hand.bladeSegment && hand.isBladeGesture && hand.confidence > 0.4) {
          activeHandBlades.push({
            from: { ...hand.bladeSegment.from, t: now, pressure: hand.bladeConfidence },
            to: { ...hand.bladeSegment.to, t: now, pressure: hand.bladeConfidence }
          });
          handTrail.push(hand.bladeSegment.center, now, hand.bladeConfidence);
        } else {
          handTrail.prune(now);
        }
      });
      missingHandSince = null;
      return;
    }

    for (const handTrail of handTrails) {
      handTrail.prune(now);
    }
    if (!missingHandSince) {
      missingHandSince = now;
    } else if (now - missingHandSince > 2400) {
      showToast('暂时没有识别到手，请让食指出现在画面中央。', 1200);
      missingHandSince = now;
    }
    return;
  }

  const pointer = pointerInput.getPosition();
  if (pointer) {
    pointerTrail.push(pointer, now);
    monitor.metrics.velocity = pointerTrail.getVelocity();
    monitor.metrics.fingerPosition = pointer;
  } else {
    pointerTrail.prune(now);
    monitor.metrics.fingerPosition = null;
    monitor.metrics.velocity = { x: 0, y: 0 };
    monitor.metrics.isBladeGesture = false;
  }
}

function frame(now: number): void {
  const deltaMs = Math.min(48, now - lastFrameTime);
  lastFrameTime = now;
  monitor.updateFrame(deltaMs);
  pruneInputTrails(now);
  activeHandBlades = [];
  feedInput(now);

  const profile = monitor.getProfile();
  const knifeSegments = getKnifeSegments();
  const events = game.update(deltaMs / 1000, knifeSegments, {
    ...profile,
    suppressMissPenalty: waitingForHandToStart,
    suppressLevelEnd: waitingForHandToStart
  });
  if (events.sliced > 0) {
    audio.playSlice(game.combo);
    navigator.vibrate?.(18);
  }
  if (events.bombHits > 0) {
    audio.playBomb();
    navigator.vibrate?.([30, 40, 60]);
  }
  if (events.misses > 0) {
    audio.playMiss();
  }

  const snapshot = game.snapshot();
  if (snapshot.levelComplete && !lastLevelComplete) {
    lastLevelComplete = true;
    showResultOverlay(true);
  }
  if (snapshot.levelFailed && !lastLevelFailed) {
    lastLevelFailed = true;
    showResultOverlay(false);
  }
  monitor.metrics.collisionMs = game.lastCollisionMs;
  monitor.metrics.fruitCount = snapshot.fruits.length;
  monitor.metrics.renderMs = renderer.render(
    snapshot,
    getVisibleKnifeTrails(),
    debugFlags,
    handResult,
    inputMode === 'hand' ? video : null,
    waitingForHandToStart ? { title: 'Make a Knife Hand', subtitle: 'Keep fingers together and swipe like a kitchen knife' } : undefined
  );
  updateHud();

  if (debugPanel.isVisible()) {
    debugPanel.render(monitor.metrics);
  }
  requestAnimationFrame(frame);
}

window.addEventListener('resize', resizeCanvas);
difficultySelect.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-difficulty]');
  if (!button) {
    return;
  }
  selectedDifficultyId = button.dataset.difficulty as DifficultyId;
  renderMenus();
  previewSelectedLevel();
});
playModeSelect.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-play-mode]');
  if (!button) {
    return;
  }
  selectedPlayMode = button.dataset.playMode as PlayModeId;
  renderMenus();
  previewSelectedLevel();
});
categorySelect.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-category]');
  if (!button) {
    return;
  }
  selectedCategory = button.dataset.category ?? 'all';
  renderedMenuKey = '';
  renderMenus();
  previewSelectedLevel();
});
levelGrid.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-level]');
  if (!button) {
    return;
  }
  selectedLevel = getPlayableLevels().find((level) => level.id === button.dataset.level) ?? selectedLevel;
  renderMenus();
  previewSelectedLevel();
});
songFileInput.addEventListener('change', () => {
  const files = songFileInput.files;
  if (!files?.length) {
    return;
  }
  void importSongFiles(files);
  songFileInput.value = '';
});
loadSongUrlButton.addEventListener('click', () => void importSongFromUrl());
clearCustomSongButton.addEventListener('click', () => {
  if (importedLevels.some((level) => level.id === selectedLevel.id)) {
    selectedLevel = getPlayableLevels().find((level) => !importedLevels.some((imported) => imported.id === level.id)) ?? levels[0];
  }
  importedLevels = [];
  renderedMenuKey = '';
  renderedCategoryKey = '';
  songImportStatus.textContent = '支持 mp3 / wav / ogg / m4a，本地分析节拍';
  renderMenus();
  previewSelectedLevel();
});
mouseModeButton.addEventListener('click', () => void startMouseMode());
cameraModeButton.addEventListener('click', () => void startCameraMode());
menuButton.addEventListener('click', openLevelMenu);
pauseButton.addEventListener('click', () => {
  const paused = !game.isPaused;
  game.setPaused(paused);
  if (paused) {
    audio.stopMusic();
  } else if (!waitingForHandToStart) {
    startCurrentMusic();
  }
});
restartButton.addEventListener('click', () => {
  void retryCurrentLevel();
});
retryButton.addEventListener('click', () => void retryCurrentLevel());
nextLevelButton.addEventListener('click', () => void goToNextLevel());
levelMenuButton.addEventListener('click', openLevelMenu);
debugButton.addEventListener('click', () => debugPanel.toggle());
window.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() === 'd') {
    debugPanel.toggle();
  }
  if (event.code === 'Space') {
    const paused = !game.isPaused;
    game.setPaused(paused);
    if (paused) {
      audio.stopMusic();
    } else if (!waitingForHandToStart) {
      startCurrentMusic();
    }
  }
});

resizeCanvas();
renderMenus();
prepareSelectedLevel();
game.setPaused(true);
void initializeSongPack();
requestAnimationFrame(frame);
