// Combat resolution: pushbox separation, hitbox-vs-hurtbox intersection,
// stand/crouch guard validation, counter-hits, hitstop, combo scaling, and K.O. triggers.

import { MAX_SURGE, STAGE_LEFT, STAGE_RIGHT } from './constants.js';
import { getFighterActiveHitbox, getFighterHurtbox, isGrounded } from './fighter.js';
import { getMovePhase } from './moves.js';

export function boxesOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function resolvePushboxes(f1, f2) {
  if (f1.state === 'ko' || f2.state === 'ko') return;
  const verticalGap = Math.abs(f1.y - f2.y);
  if (verticalGap > 125) return;

  const minSpacing = (f1.profile.bodyWidth + f2.profile.bodyWidth) * 0.52;
  const dx = f2.x - f1.x;
  const dist = Math.abs(dx);

  if (dist < minSpacing) {
    const overlap = (minSpacing - dist) * 0.5;
    const dir = dx >= 0 ? 1 : -1;
    f1.x -= dir * overlap;
    f2.x += dir * overlap;

    // Keep inside arena bounds
    const half1 = f1.profile.bodyWidth * 0.5;
    const half2 = f2.profile.bodyWidth * 0.5;
    if (f1.x < STAGE_LEFT + half1) {
      f1.x = STAGE_LEFT + half1;
      f2.x = Math.max(f2.x, f1.x + minSpacing);
    }
    if (f2.x > STAGE_RIGHT - half2) {
      f2.x = STAGE_RIGHT - half2;
      f1.x = Math.min(f1.x, f2.x - minSpacing);
    }
  }
}

export function canBlockMove(defender, move) {
  if (!defender.isGuarding && defender.state !== 'blockstun') return false;
  if (!isGrounded(defender)) return false;

  // High (jumping overhead) beats crouch-guard; low sweep beats stand-guard.
  if (move.height === 'high' && defender.guardStance === 'crouch') {
    return false;
  }
  if (move.height === 'low' && defender.guardStance === 'stand') {
    return false;
  }
  return true;
}

export function resolveCombatExchange(f1, f2, events) {
  let maxHitstop = 0;
  const pairs = [
    [f1, f2],
    [f2, f1],
  ];

  for (const [attacker, defender] of pairs) {
    if (attacker.state !== 'attack' || !attacker.activeMove || attacker.moveHasHit) {
      continue;
    }
    if (defender.state === 'ko' || defender.state === 'knockdown') {
      continue;
    }

    const hitbox = getFighterActiveHitbox(attacker);
    if (!hitbox) continue;

    const hurtbox = getFighterHurtbox(defender);
    if (!boxesOverlap(hitbox, hurtbox)) continue;

    const move = attacker.activeMove;
    attacker.moveHasHit = true;

    const contactX = (Math.max(hitbox.x, hurtbox.x) + Math.min(hitbox.x + hitbox.w, hurtbox.x + hurtbox.w)) * 0.5;
    const contactY = (Math.max(hitbox.y, hurtbox.y) + Math.min(hitbox.y + hitbox.h, hurtbox.y + hurtbox.h)) * 0.5;

    const blocked = canBlockMove(defender, move);
    if (blocked) {
      attacker.moveBlocked = true;
      const chip = defender.hp > 1 ? Math.min(move.chip, defender.hp - 1) : 0;
      defender.hp = Math.max(1, defender.hp - chip);
      defender.state = 'blockstun';
      defender.stateFrame = 0;
      defender.stunFrames = move.blockstun;
      defender.guardFlash = 14;
      defender.vx = attacker.facing * (move.pushback * 0.72);

      // Corner pushback transfers recoil to attacker
      const nearWall = (defender.x <= STAGE_LEFT + 70 && attacker.facing === -1) ||
        (defender.x >= STAGE_RIGHT - 70 && attacker.facing === 1);
      if (nearWall) {
        attacker.vx = -attacker.facing * (move.pushback * 0.65);
      }

      attacker.surge = Math.min(MAX_SURGE, attacker.surge + Math.ceil(move.meterGain * 0.45));
      defender.surge = Math.min(MAX_SURGE, defender.surge + Math.ceil(move.meterGain * 0.6));

      const blockStop = Math.max(3, Math.floor(move.hitstop * 0.7));
      if (blockStop > maxHitstop) maxHitstop = blockStop;

      events.push({
        type: 'block',
        attacker,
        defender,
        move,
        damage: chip,
        x: contactX,
        y: contactY,
      });
      continue;
    }

    // Clean hit! Check for Counter Hit (catching opponent during attack startup).
    const isCounter = defender.state === 'attack' &&
      defender.activeMove &&
      getMovePhase(defender.activeMove, defender.moveFrame) === 'startup';

    attacker.lastHitConnected = true;
    const nextCombo = defender.state === 'hitstun' ? attacker.comboCount + 1 : 1;
    attacker.comboCount = nextCombo;
    attacker.comboTimer = 58;

    const scale = Math.pow(0.88, Math.max(0, nextCombo - 1));
    const counterMult = isCounter ? 1.2 : 1.0;
    const damage = Math.max(1, Math.round(move.damage * scale * counterMult));

    defender.hp = Math.max(0, defender.hp - damage);
    defender.hitFlash = 14;
    defender.activeMove = null;
    defender.moveFrame = 0;
    defender.vx = attacker.facing * move.pushback;

    attacker.surge = Math.min(MAX_SURGE, attacker.surge + move.meterGain);
    defender.surge = Math.min(MAX_SURGE, defender.surge + Math.ceil(damage * 0.55));

    if (defender.hp <= 0) {
      defender.state = 'ko';
      defender.stateFrame = 0;
      defender.vy = -9.4;
      defender.vx = attacker.facing * 18.5;
      maxHitstop = Math.max(maxHitstop, 16);
      events.push({
        type: 'hit',
        attacker,
        defender,
        move,
        damage,
        isCounter,
        combo: nextCombo,
        isKo: true,
        x: contactX,
        y: contactY,
      });
    } else if (move.knockdown) {
      defender.state = 'knockdown';
      defender.stateFrame = 0;
      defender.stunFrames = 30;
      defender.vy = -7.2;
      maxHitstop = Math.max(maxHitstop, move.hitstop + (isCounter ? 3 : 0));
      events.push({
        type: 'hit',
        attacker,
        defender,
        move,
        damage,
        isCounter,
        combo: nextCombo,
        isKo: false,
        x: contactX,
        y: contactY,
      });
    } else {
      defender.state = 'hitstun';
      defender.stateFrame = 0;
      defender.stunFrames = move.hitstun + (isCounter ? 4 : 0);
      maxHitstop = Math.max(maxHitstop, move.hitstop + (isCounter ? 2 : 0));
      events.push({
        type: 'hit',
        attacker,
        defender,
        move,
        damage,
        isCounter,
        combo: nextCombo,
        isKo: false,
        x: contactX,
        y: contactY,
      });
    }
  }

  return maxHitstop;
}
