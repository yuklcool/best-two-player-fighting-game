// Main game entry point: fixed-timestep 60fps simulation loop, DPR-aware canvas rendering,
// menu UI wiring, touch control buttons, and ?autotest=1 / ?shot= support.

import { FIXED_DT, STAGE_HEIGHT, STAGE_WIDTH } from './constants.js';
import { createMatchState, startNewMatch, stepMatch } from './match.js';
import { createInputController, createEmptyFrameInput } from './input.js';
import { createCpuController } from './ai.js';
import { createAudioEngine } from './audio.js';
import { createEffectsState, updateEffects, renderEffects } from './effects.js';
import { renderStage } from './stage.js';
import { renderFighter } from './fighter-render.js';
import { renderHud } from './hud.js';
import { dispatchCombatVisualEvents, prepareShowcaseShot, runAutotest } from './autotest.js';

const canvas = document.getElementById('arena-canvas');
const ctx = canvas.getContext('2d');

const stageFrame = document.querySelector('.stage-frame');
const titleOverlay = document.getElementById('title-overlay');
const victoryOverlay = document.getElementById('victory-overlay');
const victoryMeta = document.getElementById('victory-meta');
const soundToggleBtn = document.getElementById('btn-sound');
const menuToggleBtn = document.getElementById('btn-menu');
const modeLabel = document.getElementById('mode-pill');
const touchControls = document.getElementById('touch-controls');

const match = createMatchState('2p');
const effects = createEffectsState();
const inputController = createInputController();
const cpuController = createCpuController(20261129);
const audio = createAudioEngine();

const virtualP1State = {
  left: false,
  right: false,
  down: false,
  upQueued: false,
  lightQueued: false,
  heavyQueued: false,
  specialQueued: false,
};

let frozenForShot = false;

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = STAGE_WIDTH * dpr;
  canvas.height = STAGE_HEIGHT * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function syncOverlays() {
  const onTitle = match.phase === 'title';
  const onMatchOver = match.phase === 'match_over';

  stageFrame.classList.toggle('in-match', !onTitle);
  titleOverlay.classList.toggle('is-hidden', !onTitle);
  victoryOverlay.classList.toggle('is-hidden', !onMatchOver);
  menuToggleBtn.classList.toggle('is-hidden', onTitle);
  modeLabel.textContent = match.mode === 'cpu' ? '1P VS CPU' : '2P VERSUS';

  if (onMatchOver && match.matchWinnerSlot !== null) {
    const winner = match.fighters[match.matchWinnerSlot];
    victoryMeta.textContent = `${winner.profile.name} (${winner.profile.title}) · FINAL SCORE ${match.scores[0]} – ${match.scores[1]}`;
  }
}

function beginMode(mode) {
  audio.unlock();
  audio.playUiClick();
  frozenForShot = false;
  startNewMatch(match, mode);
  syncOverlays();
}

function returnToTitle() {
  audio.unlock();
  audio.playUiClick();
  frozenForShot = false;
  match.phase = 'title';
  match.phaseFrame = 0;
  syncOverlays();
}

function bindMenuControls() {
  document.getElementById('btn-2p').addEventListener('click', () => beginMode('2p'));
  document.getElementById('btn-cpu').addEventListener('click', () => beginMode('cpu'));
  document.getElementById('btn-rematch').addEventListener('click', () => beginMode(match.mode));
  document.getElementById('btn-title').addEventListener('click', () => returnToTitle());
  menuToggleBtn.addEventListener('click', () => returnToTitle());

  soundToggleBtn.addEventListener('click', () => {
    audio.unlock();
    const nextMuted = !audio.isMuted();
    audio.setMuted(nextMuted);
    soundToggleBtn.setAttribute('aria-pressed', String(!nextMuted));
    soundToggleBtn.dataset.muted = String(nextMuted);
    soundToggleBtn.querySelector('.btn-label').textContent = nextMuted ? 'MUTED' : 'SFX ON';
    if (!nextMuted) audio.playUiClick();
  });

  // Compact viewport touch/pointer controls for Player 1
  if (touchControls) {
    touchControls.querySelectorAll('button[data-action]').forEach((btn) => {
      const action = btn.dataset.action;
      const press = (ev) => {
        ev.preventDefault();
        audio.unlock();
        if (action === 'left') virtualP1State.left = true;
        else if (action === 'right') virtualP1State.right = true;
        else if (action === 'down') virtualP1State.down = true;
        else if (action === 'up') virtualP1State.upQueued = true;
        else if (action === 'light') virtualP1State.lightQueued = true;
        else if (action === 'heavy') virtualP1State.heavyQueued = true;
        else if (action === 'special') virtualP1State.specialQueued = true;
      };
      const release = () => {
        if (action === 'left') virtualP1State.left = false;
        else if (action === 'right') virtualP1State.right = false;
        else if (action === 'down') virtualP1State.down = false;
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('pointercancel', release);
    });
  }
}

function mergeVirtualInput(p1Input) {
  if (virtualP1State.left) p1Input.left = true;
  if (virtualP1State.right) p1Input.right = true;
  if (virtualP1State.down) p1Input.down = true;
  if (virtualP1State.upQueued) {
    p1Input.upPressed = true;
    virtualP1State.upQueued = false;
  }
  if (virtualP1State.lightQueued) {
    p1Input.lightPressed = true;
    virtualP1State.lightQueued = false;
  }
  if (virtualP1State.heavyQueued) {
    p1Input.heavyPressed = true;
    virtualP1State.heavyQueued = false;
  }
  if (virtualP1State.specialQueued) {
    p1Input.specialPressed = true;
    virtualP1State.specialQueued = false;
  }
}

function renderScene() {
  ctx.save();
  ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  ctx.translate(effects.shakeX, effects.shakeY);

  renderStage(ctx, match, effects);

  // Draw attacking fighter on top so weapon arcs and impact poses read clearly
  const [f1, f2] = match.fighters;
  if (f1.state === 'attack' && f2.state !== 'attack') {
    renderFighter(ctx, f2);
    renderFighter(ctx, f1);
  } else {
    renderFighter(ctx, f1);
    renderFighter(ctx, f2);
  }

  renderEffects(ctx, effects);
  ctx.restore();

  renderHud(ctx, match);
}

function stepSimulationFrame() {
  if (frozenForShot) return;

  const sampled = inputController.sample();

  if (match.phase === 'title') {
    if (sampled.confirmPressed) {
      beginMode('2p');
      return;
    }
    stepMatch(match, createEmptyFrameInput(), createEmptyFrameInput());
    return;
  }

  if (sampled.pausePressed) {
    returnToTitle();
    return;
  }

  if (match.phase === 'match_over') {
    if (sampled.confirmPressed) {
      beginMode(match.mode);
      return;
    }
    stepMatch(match, createEmptyFrameInput(), createEmptyFrameInput());
    return;
  }

  mergeVirtualInput(sampled.p1);
  const p2Input = match.mode === 'cpu'
    ? cpuController.computeInput(match.fighters[1], match.fighters[0])
    : sampled.p2;

  const prevPhase = match.phase;
  const events = stepMatch(match, sampled.p1, p2Input);
  dispatchCombatVisualEvents(events, effects);
  audio.handleEvents(events);
  updateEffects(effects, match.tick);

  if (match.phase !== prevPhase) {
    syncOverlays();
  }
}

function boot() {
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  inputController.attach(window);
  bindMenuControls();

  const params = new URLSearchParams(window.location.search);
  const isAutotest = params.get('autotest') === '1';
  const shotMode = params.get('shot');

  if (isAutotest) {
    runAutotest(match, effects);
    syncOverlays();
    renderScene();
    frozenForShot = true;
    return;
  }

  if (shotMode && prepareShowcaseShot(shotMode, match, effects)) {
    syncOverlays();
    renderScene();
    frozenForShot = true;
    return;
  }

  syncOverlays();

  let accumulator = 0;
  let lastTime = performance.now();

  function frameLoop(now) {
    const delta = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += delta;

    while (accumulator >= FIXED_DT) {
      stepSimulationFrame();
      accumulator -= FIXED_DT;
    }

    renderScene();
    window.requestAnimationFrame(frameLoop);
  }

  window.requestAnimationFrame(frameLoop);
}

boot();
