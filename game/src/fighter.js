// Fighter state machine: movement, jumping, dashing, guarding, attack phases,
// input buffering, hurtbox/hitbox geometry, and combo tracking.

import {
  AIR_FRICTION,
  FLOOR_Y,
  FRICTION,
  GRAVITY,
  INPUT_BUFFER_FRAMES,
  MAX_SURGE,
  SPECIAL_SURGE_COST,
  STAGE_LEFT,
  STAGE_RIGHT,
} from './constants.js';
import { getMovePhase, getMoveTotalFrames } from './moves.js';

export function createFighter(slot, profile, startX, facing) {
  return {
    slot,
    profile,
    x: startX,
    y: FLOOR_Y,
    vx: 0,
    vy: 0,
    facing,
    hp: profile.maxHp,
    displayHp: profile.maxHp,
    surge: 25,
    state: 'idle', // idle | walk | crouch | jump | dash | attack | hitstun | blockstun | knockdown | ko | victory
    stateFrame: 0,
    stunFrames: 0,
    activeMove: null,
    moveFrame: 0,
    moveHasHit: false,
    moveBlocked: false,
    lastHitConnected: false,
    comboCount: 0,
    comboTimer: 0,
    hitFlash: 0,
    guardFlash: 0,
    dashDir: 0,
    bufferedAction: null,
    bufferTimer: 0,
    isGuarding: false,
    guardStance: 'stand', // stand | crouch
    lastMoveName: '',
    moveBannerTimer: 0,
    afterimages: [],
    animClock: 0,
  };
}

export function resetFighterForRound(fighter, startX, facing, keepSurge = true) {
  fighter.x = startX;
  fighter.y = FLOOR_Y;
  fighter.vx = 0;
  fighter.vy = 0;
  fighter.facing = facing;
  fighter.hp = fighter.profile.maxHp;
  fighter.displayHp = fighter.profile.maxHp;
  if (!keepSurge) {
    fighter.surge = 25;
  } else {
    fighter.surge = Math.min(MAX_SURGE, Math.max(25, fighter.surge));
  }
  fighter.state = 'idle';
  fighter.stateFrame = 0;
  fighter.stunFrames = 0;
  fighter.activeMove = null;
  fighter.moveFrame = 0;
  fighter.moveHasHit = false;
  fighter.moveBlocked = false;
  fighter.lastHitConnected = false;
  fighter.comboCount = 0;
  fighter.comboTimer = 0;
  fighter.hitFlash = 0;
  fighter.guardFlash = 0;
  fighter.dashDir = 0;
  fighter.bufferedAction = null;
  fighter.bufferTimer = 0;
  fighter.isGuarding = false;
  fighter.guardStance = 'stand';
  fighter.lastMoveName = '';
  fighter.moveBannerTimer = 0;
  fighter.afterimages = [];
}

export function isGrounded(fighter) {
  return fighter.y >= FLOOR_Y - 0.5;
}

export function getFighterHurtbox(fighter) {
  const crouched = fighter.state === 'crouch' || (fighter.state === 'blockstun' && fighter.guardStance === 'crouch');
  const h = fighter.state === 'knockdown' || fighter.state === 'ko'
    ? 64
    : crouched
      ? fighter.profile.crouchHeight
      : fighter.profile.bodyHeight;
  const w = fighter.profile.bodyWidth;
  return {
    x: fighter.x - w / 2,
    y: fighter.y - h,
    w,
    h,
  };
}

export function getFighterActiveHitbox(fighter) {
  if (fighter.state !== 'attack' || !fighter.activeMove) return null;
  const phase = getMovePhase(fighter.activeMove, fighter.moveFrame);
  if (phase !== 'active') return null;

  const move = fighter.activeMove;
  const startOffset = fighter.profile.bodyWidth * 0.22;
  const boxWidth = move.reach;
  const x = fighter.facing === 1
    ? fighter.x + startOffset
    : fighter.x - startOffset - boxWidth;
  return {
    x,
    y: fighter.y + move.hitboxY,
    w: boxWidth,
    h: move.hitboxHeight,
  };
}

export function canStartAction(fighter, action) {
  if (fighter.state === 'ko' || fighter.state === 'victory' || fighter.state === 'knockdown') {
    return false;
  }
  if (fighter.state === 'hitstun' || fighter.state === 'blockstun') {
    return false;
  }
  if (fighter.state === 'attack') {
    if (
      fighter.activeMove &&
      fighter.activeMove.cancelable &&
      fighter.lastHitConnected &&
      (action === 'heavy' || action === 'special')
    ) {
      if (action === 'special' && fighter.surge < SPECIAL_SURGE_COST) return false;
      return true;
    }
    return false;
  }
  if (action === 'special' && fighter.surge < SPECIAL_SURGE_COST) {
    return false;
  }
  return true;
}

export function startMove(fighter, action, grounded, downHeld) {
  let moveKey = action;
  if (!grounded && (action === 'light' || action === 'heavy')) {
    moveKey = 'air';
  } else if (grounded && downHeld && (action === 'light' || action === 'heavy')) {
    moveKey = 'low';
  }
  const move = fighter.profile.moves[moveKey];
  if (!move) return false;
  if (move.cost > 0 && fighter.surge < move.cost) return false;

  fighter.surge = Math.max(0, fighter.surge - move.cost);
  fighter.state = 'attack';
  fighter.stateFrame = 0;
  fighter.activeMove = move;
  fighter.moveFrame = 0;
  fighter.moveHasHit = false;
  fighter.moveBlocked = false;
  fighter.lastHitConnected = false;
  fighter.isGuarding = false;
  fighter.lastMoveName = move.name;
  fighter.moveBannerTimer = 46;
  if (grounded) {
    fighter.vx = fighter.facing * move.lunge;
  } else {
    fighter.vx += fighter.facing * (move.lunge * 0.45);
  }
  return true;
}

export function updateFighter(fighter, opponent, input, events) {
  fighter.animClock += 1;
  fighter.stateFrame += 1;

  if (fighter.hitFlash > 0) fighter.hitFlash -= 1;
  if (fighter.guardFlash > 0) fighter.guardFlash -= 1;
  if (fighter.moveBannerTimer > 0) fighter.moveBannerTimer -= 1;

  // Smooth delayed damage bar chase
  if (fighter.displayHp > fighter.hp) {
    fighter.displayHp = Math.max(fighter.hp, fighter.displayHp - 0.85);
  } else if (fighter.displayHp < fighter.hp) {
    fighter.displayHp = fighter.hp;
  }

  // Decay afterimages
  for (let i = fighter.afterimages.length - 1; i >= 0; i -= 1) {
    fighter.afterimages[i].alpha -= 0.1;
    if (fighter.afterimages[i].alpha <= 0) {
      fighter.afterimages.splice(i, 1);
    }
  }

  if (fighter.comboTimer > 0) {
    fighter.comboTimer -= 1;
    if (fighter.comboTimer === 0) {
      fighter.comboCount = 0;
    }
  }

  const grounded = isGrounded(fighter);

  // Buffer incoming attack presses for crisp responsiveness
  if (input.specialPressed) {
    fighter.bufferedAction = 'special';
    fighter.bufferTimer = INPUT_BUFFER_FRAMES;
  } else if (input.heavyPressed) {
    fighter.bufferedAction = 'heavy';
    fighter.bufferTimer = INPUT_BUFFER_FRAMES;
  } else if (input.lightPressed) {
    fighter.bufferedAction = 'light';
    fighter.bufferTimer = INPUT_BUFFER_FRAMES;
  } else if (fighter.bufferTimer > 0) {
    fighter.bufferTimer -= 1;
    if (fighter.bufferTimer === 0) {
      fighter.bufferedAction = null;
    }
  }

  // Auto-face opponent whenever neutral on ground
  if (grounded && (fighter.state === 'idle' || fighter.state === 'walk' || fighter.state === 'crouch')) {
    if (Math.abs(opponent.x - fighter.x) > 4) {
      fighter.facing = opponent.x >= fighter.x ? 1 : -1;
    }
  }

  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const holdingBack = moveDir !== 0 && moveDir === -fighter.facing;

  // Guard eligibility: hold Back or Down while grounded and neutral
  if (grounded && (fighter.state === 'idle' || fighter.state === 'walk' || fighter.state === 'crouch')) {
    fighter.isGuarding = holdingBack || input.down;
    fighter.guardStance = input.down ? 'crouch' : 'stand';
  } else if (fighter.state !== 'blockstun') {
    fighter.isGuarding = false;
  }

  // Handle locked states first
  if (fighter.state === 'ko' || fighter.state === 'victory') {
    fighter.vx *= FRICTION;
    applyPhysics(fighter);
    return;
  }

  if (fighter.state === 'hitstun' || fighter.state === 'blockstun') {
    fighter.stunFrames -= 1;
    if (fighter.stunFrames <= 0) {
      fighter.state = grounded ? (input.down ? 'crouch' : 'idle') : 'jump';
      fighter.stateFrame = 0;
    }
    applyPhysics(fighter);
    return;
  }

  if (fighter.state === 'knockdown') {
    fighter.stunFrames -= 1;
    if (fighter.stunFrames <= 0 && grounded) {
      fighter.state = 'idle';
      fighter.stateFrame = 0;
    }
    applyPhysics(fighter);
    return;
  }

  // Check buffered attack launch (including hit-cancels)
  if (fighter.bufferedAction && canStartAction(fighter, fighter.bufferedAction)) {
    const launched = startMove(fighter, fighter.bufferedAction, grounded, input.down);
    if (launched) {
      fighter.bufferedAction = null;
      fighter.bufferTimer = 0;
      events.push({
        type: 'attack_start',
        fighter,
        move: fighter.activeMove,
      });
    }
  }

  if (fighter.state === 'attack' && fighter.activeMove) {
    fighter.moveFrame += 1;
    if (fighter.activeMove.id === 'special' && fighter.moveFrame % 2 === 0 && fighter.moveFrame < 18) {
      fighter.afterimages.push({
        x: fighter.x,
        y: fighter.y,
        facing: fighter.facing,
        state: fighter.state,
        moveId: fighter.activeMove.id,
        alpha: 0.55,
      });
    }
    if (fighter.moveFrame >= getMoveTotalFrames(fighter.activeMove)) {
      fighter.activeMove = null;
      fighter.moveFrame = 0;
      fighter.state = grounded ? (input.down ? 'crouch' : 'idle') : 'jump';
      fighter.stateFrame = 0;
    }
    applyPhysics(fighter);
    return;
  }

  if (fighter.state === 'dash') {
    fighter.vx = fighter.dashDir * fighter.profile.dashSpeed;
    if (fighter.stateFrame % 3 === 0) {
      fighter.afterimages.push({
        x: fighter.x,
        y: fighter.y,
        facing: fighter.facing,
        state: 'dash',
        moveId: null,
        alpha: 0.45,
      });
    }
    if (fighter.stateFrame >= fighter.profile.dashFrames) {
      fighter.state = 'idle';
      fighter.stateFrame = 0;
      fighter.vx *= 0.45;
    }
    applyPhysics(fighter);
    return;
  }

  // Ground movement, jump, crouch, and double-tap dash
  if (grounded) {
    if (input.dashDir !== 0 && !input.down) {
      fighter.state = 'dash';
      fighter.stateFrame = 0;
      fighter.dashDir = input.dashDir;
      fighter.vx = input.dashDir * fighter.profile.dashSpeed;
      events.push({ type: 'dash', fighter, dir: input.dashDir });
    } else if (input.upPressed) {
      fighter.vy = fighter.profile.jumpVelocity;
      fighter.vx = moveDir * fighter.profile.walkSpeed * 0.92;
      fighter.state = 'jump';
      fighter.stateFrame = 0;
      fighter.isGuarding = false;
      events.push({ type: 'jump', fighter });
    } else if (input.down) {
      fighter.state = 'crouch';
      fighter.vx *= 0.7;
    } else if (moveDir !== 0) {
      const speed = moveDir === fighter.facing
        ? fighter.profile.walkSpeed
        : fighter.profile.backWalkSpeed;
      fighter.vx = moveDir * speed;
      fighter.state = 'walk';
    } else {
      fighter.state = 'idle';
      fighter.vx *= 0.72;
    }
  } else {
    // Slight air steering
    fighter.vx += moveDir * 0.22;
    const maxAirVx = fighter.profile.walkSpeed * 1.15;
    if (fighter.vx > maxAirVx) fighter.vx = maxAirVx;
    if (fighter.vx < -maxAirVx) fighter.vx = -maxAirVx;
  }

  applyPhysics(fighter);
}

function applyPhysics(fighter) {
  const wasAirborne = !isGrounded(fighter);
  fighter.x += fighter.vx;
  fighter.y += fighter.vy;

  if (fighter.y < FLOOR_Y) {
    fighter.vy += GRAVITY;
    fighter.vx *= AIR_FRICTION;
  } else {
    fighter.y = FLOOR_Y;
    fighter.vy = 0;
    if (fighter.state === 'jump' || (wasAirborne && fighter.state === 'attack' && fighter.activeMove?.id === 'air')) {
      fighter.state = 'idle';
      fighter.activeMove = null;
      fighter.moveFrame = 0;
      fighter.stateFrame = 0;
    }
    if (fighter.state !== 'walk' && fighter.state !== 'dash') {
      fighter.vx *= FRICTION;
    }
  }

  // Clamp within arena walls
  const halfWidth = fighter.profile.bodyWidth * 0.5;
  if (fighter.x < STAGE_LEFT + halfWidth) {
    fighter.x = STAGE_LEFT + halfWidth;
    if (fighter.vx < 0) fighter.vx = 0;
  } else if (fighter.x > STAGE_RIGHT - halfWidth) {
    fighter.x = STAGE_RIGHT - halfWidth;
    if (fighter.vx > 0) fighter.vx = 0;
  }
}
