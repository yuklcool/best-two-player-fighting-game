// Dual-player keyboard input handler with edge triggers, double-tap dash detection,
// and chord shortcuts (F+G -> P1 Special, K+L -> P2 Special).

import { DOUBLE_TAP_WINDOW } from './constants.js';

export function createEmptyFrameInput() {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    upPressed: false,
    lightPressed: false,
    heavyPressed: false,
    specialPressed: false,
    dashDir: 0,
  };
}

export function createInputController() {
  const held = new Set();
  const justPressed = new Set();
  const lastTapFrame = new Map();
  let tick = 0;

  const P1_BINDINGS = {
    left: 'KeyA',
    right: 'KeyD',
    up: 'KeyW',
    down: 'KeyS',
    light: 'KeyF',
    heavy: 'KeyG',
    special: 'KeyH',
  };

  const P2_BINDINGS = {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    up: 'ArrowUp',
    down: 'ArrowDown',
    light: 'KeyK',
    heavy: 'KeyL',
    special: 'Semicolon',
  };

  const GAME_KEYS = new Set([
    ...Object.values(P1_BINDINGS),
    ...Object.values(P2_BINDINGS),
    'Space',
    'Enter',
    'Escape',
  ]);

  function onKeyDown(event) {
    if (GAME_KEYS.has(event.code)) {
      event.preventDefault();
    }
    if (!held.has(event.code)) {
      justPressed.add(event.code);
    }
    held.add(event.code);
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onBlur() {
    held.clear();
    justPressed.clear();
  }

  function attach(win) {
    win.addEventListener('keydown', onKeyDown, { passive: false });
    win.addEventListener('keyup', onKeyUp);
    win.addEventListener('blur', onBlur);
  }

  function detach(win) {
    win.removeEventListener('keydown', onKeyDown);
    win.removeEventListener('keyup', onKeyUp);
    win.removeEventListener('blur', onBlur);
  }

  function readPlayerInput(bindings) {
    const frame = createEmptyFrameInput();
    frame.left = held.has(bindings.left);
    frame.right = held.has(bindings.right);
    frame.up = held.has(bindings.up);
    frame.down = held.has(bindings.down);
    frame.upPressed = justPressed.has(bindings.up);

    const lightEdge = justPressed.has(bindings.light);
    const heavyEdge = justPressed.has(bindings.heavy);
    const specialEdge = justPressed.has(bindings.special);

    // Allow F+G or K+L chord as an intuitive alternative to H / ;
    const chordSpecial =
      (lightEdge && (held.has(bindings.heavy) || heavyEdge)) ||
      (heavyEdge && held.has(bindings.light));

    frame.specialPressed = specialEdge || chordSpecial;
    frame.lightPressed = lightEdge && !chordSpecial;
    frame.heavyPressed = heavyEdge && !chordSpecial;

    // Detect double-tap dashes
    if (justPressed.has(bindings.left)) {
      const prev = lastTapFrame.get(bindings.left) ?? -999;
      if (tick - prev <= DOUBLE_TAP_WINDOW) {
        frame.dashDir = -1;
        lastTapFrame.set(bindings.left, -999);
      } else {
        lastTapFrame.set(bindings.left, tick);
      }
    }
    if (justPressed.has(bindings.right)) {
      const prev = lastTapFrame.get(bindings.right) ?? -999;
      if (tick - prev <= DOUBLE_TAP_WINDOW) {
        frame.dashDir = 1;
        lastTapFrame.set(bindings.right, -999);
      } else {
        lastTapFrame.set(bindings.right, tick);
      }
    }

    return frame;
  }

  function sample() {
    tick += 1;
    const p1 = readPlayerInput(P1_BINDINGS);
    const p2 = readPlayerInput(P2_BINDINGS);
    const confirmPressed = justPressed.has('Enter') || justPressed.has('Space');
    const pausePressed = justPressed.has('Escape');
    justPressed.clear();
    return { p1, p2, confirmPressed, pausePressed };
  }

  return { attach, detach, sample };
}
