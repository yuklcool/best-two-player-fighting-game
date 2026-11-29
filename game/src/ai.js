// Tactical CPU opponent for 1P vs CPU practice mode.
// Uses deterministic pseudo-random decisions for spacing, blocking, whiff-punishing, and specials.

import { SPECIAL_SURGE_COST } from './constants.js';
import { createEmptyFrameInput } from './input.js';
import { getMovePhase } from './moves.js';

export function createCpuController(seed = 1337) {
  let rngState = seed >>> 0;
  let decisionCooldown = 0;
  let intent = 'approach'; // approach | retreat | guard | crouch_guard | pressure
  let intentTimer = 20;

  function nextRand() {
    rngState = (1664525 * rngState + 1013904223) >>> 0;
    return rngState / 0xffffffff;
  }

  function computeInput(self, opponent) {
    const input = createEmptyFrameInput();
    const dx = opponent.x - self.x;
    const dist = Math.abs(dx);
    const towardRight = dx > 0;

    if (decisionCooldown > 0) decisionCooldown -= 1;
    if (intentTimer > 0) intentTimer -= 1;

    // Reactive blocking when opponent attacks within threat range
    const opponentAttacking = opponent.state === 'attack' && opponent.activeMove;
    if (opponentAttacking && dist < opponent.activeMove.reach + 44) {
      const phase = getMovePhase(opponent.activeMove, opponent.moveFrame);
      if (phase === 'startup' || phase === 'active') {
        const roll = nextRand();
        if (roll < 0.62) {
          if (opponent.activeMove.height === 'low') {
            input.down = true;
          } else {
            input.left = towardRight;
            input.right = !towardRight;
          }
          return input;
        }
      }
    }

    // Re-evaluate tactical intent periodically
    if (intentTimer <= 0) {
      const r = nextRand();
      if (dist > 260) {
        intent = 'approach';
        intentTimer = 24;
      } else if (dist < 115) {
        intent = r < 0.55 ? 'pressure' : r < 0.8 ? 'guard' : 'retreat';
        intentTimer = 18;
      } else {
        intent = r < 0.45 ? 'approach' : r < 0.72 ? 'pressure' : 'retreat';
        intentTimer = 22;
      }
    }

    // Attack choices when in range
    if (decisionCooldown <= 0) {
      if (self.surge >= SPECIAL_SURGE_COST && dist < self.profile.moves.special.reach - 15 && dist > 110 && nextRand() < 0.34) {
        input.specialPressed = true;
        decisionCooldown = 26;
        return input;
      }
      if (dist < self.profile.moves.light.reach + 8 && nextRand() < 0.58) {
        if (nextRand() < 0.32) input.down = true;
        input.lightPressed = true;
        decisionCooldown = 14;
        return input;
      }
      if (dist < self.profile.moves.heavy.reach + 10 && nextRand() < 0.44) {
        if (nextRand() < 0.35) input.down = true;
        input.heavyPressed = true;
        decisionCooldown = 20;
        return input;
      }
      if (dist > 150 && dist < 245 && nextRand() < 0.08) {
        input.upPressed = true;
        input.left = !towardRight;
        input.right = towardRight;
        decisionCooldown = 24;
        return input;
      }
    }

    // Apply movement intent
    if (intent === 'approach') {
      input.right = towardRight;
      input.left = !towardRight;
      if (dist > 340 && nextRand() < 0.06) {
        input.dashDir = towardRight ? 1 : -1;
      }
    } else if (intent === 'retreat' || intent === 'guard') {
      input.left = towardRight;
      input.right = !towardRight;
    } else if (intent === 'pressure') {
      if (dist > 125) {
        input.right = towardRight;
        input.left = !towardRight;
      }
    }

    return input;
  }

  return { computeInput };
}
