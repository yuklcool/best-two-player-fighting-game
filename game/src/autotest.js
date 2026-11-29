// Automated scripted verification (?autotest=1) and deterministic live-engine
// showcase scenes (?shot=cover|guard|title|ko) for headless Chromium validation.

import { ROUND_INTRO_FRAMES } from './constants.js';
import { createEmptyFrameInput } from './input.js';
import { startNewMatch, stepMatch } from './match.js';
import { spawnBlockVfx, spawnDustVfx, spawnHitVfx, updateEffects } from './effects.js';

export function dispatchCombatVisualEvents(events, effects) {
  for (const ev of events) {
    if (ev.type === 'hit') spawnHitVfx(effects, ev);
    else if (ev.type === 'block') spawnBlockVfx(effects, ev);
    else if (ev.type === 'dash') spawnDustVfx(effects, ev.fighter.x, ev.dir, ev.fighter.profile.colors.primary);
    else if (ev.type === 'jump') spawnDustVfx(effects, ev.fighter.x, 0, '#94A3B8');
  }
}

/**
 * Runs a complete scripted 2-player match on the real simulation engine.
 * Logs HP transitions, hit counts, block counts, round endings, and winner,
 * ending with "AUTOTEST PASS" or "AUTOTEST FAIL".
 */
export function runAutotest(match, effects) {
  console.log('[AUTOTEST] Starting scripted VOLT & BASALT verification match');
  startNewMatch(match, '2p');

  let p1Hits = 0;
  let p2Hits = 0;
  let blocks = 0;
  let specialsUsed = 0;
  let roundsCompleted = 0;
  let p1TookDamage = false;
  let p2TookDamage = false;

  const p1StartHp = match.fighters[0].hp;
  const p2StartHp = match.fighters[1].hp;

  // Step through up to 2400 simulated frames (40 seconds of fighting)
  for (let frame = 0; frame < 2400; frame += 1) {
    const p1In = createEmptyFrameInput();
    const p2In = createEmptyFrameInput();

    if (match.phase === 'fight') {
      const f1 = match.fighters[0];
      const f2 = match.fighters[1];
      const dist = Math.abs(f2.x - f1.x);

      if (match.roundNumber === 1) {
        // Phase A: close distance and test P2 blocking P1's jab
        if (match.phaseFrame < 42) {
          p1In.right = true;
          p2In.left = dist > 145;
        } else if (match.phaseFrame >= 42 && match.phaseFrame < 80) {
          // P2 holds back to guard while P1 jabs
          p2In.right = true;
          if (match.phaseFrame === 46) p1In.lightPressed = true;
          if (match.phaseFrame === 64) p1In.heavyPressed = true;
        } else if (match.phaseFrame >= 80 && match.phaseFrame < 145) {
          // P2 counter-attacks so P1 takes real damage
          if (dist > 135) p2In.left = true;
          if (match.phaseFrame % 24 === 8) p2In.heavyPressed = true;
          if (match.phaseFrame % 24 === 20) p2In.lightPressed = true;
        } else {
          // P1 takes over with combos and Storm Surge to finish Round 1
          if (dist > 125) p1In.right = true;
          if (f1.surge >= 50 && dist < 220 && match.phaseFrame % 36 === 0) {
            p1In.specialPressed = true;
          } else if (match.phaseFrame % 26 === 0) {
            p1In.lightPressed = true;
          } else if (match.phaseFrame % 26 === 9) {
            p1In.heavyPressed = true;
          }
        }
      } else {
        // Round 2: P1 presses aggressively with jabs, sweeps, and specials to win the match
        if (dist > 128) p1In.right = true;
        if (dist > 260) p2In.left = true;
        if (f1.surge >= 50 && dist < 220 && match.phaseFrame % 32 === 4) {
          p1In.specialPressed = true;
        } else if (match.phaseFrame % 22 === 0) {
          p1In.lightPressed = true;
        } else if (match.phaseFrame % 22 === 8) {
          p1In.heavyPressed = true;
        }
      }
    }

    const events = stepMatch(match, p1In, p2In);
    dispatchCombatVisualEvents(events, effects);
    updateEffects(effects, match.tick);

    for (const ev of events) {
      if (ev.type === 'attack_start' && ev.move.id === 'special') {
        specialsUsed += 1;
      }
      if (ev.type === 'block') {
        blocks += 1;
        console.log(
          `[AUTOTEST] BLOCK: ${ev.defender.profile.name} guarded ${ev.move.name} (chip=${ev.damage}, P1_HP=${match.fighters[0].hp}, P2_HP=${match.fighters[1].hp})`,
        );
      }
      if (ev.type === 'hit') {
        if (ev.attacker.slot === 0) p1Hits += 1;
        else p2Hits += 1;
        if (match.fighters[0].hp < p1StartHp) p1TookDamage = true;
        if (match.fighters[1].hp < p2StartHp) p2TookDamage = true;
        console.log(
          `[AUTOTEST] HIT: ${ev.attacker.profile.name} landed ${ev.move.name} for ${ev.damage} dmg (P1_HP=${match.fighters[0].hp}, P2_HP=${match.fighters[1].hp}, combo=${ev.combo})`,
        );
      }
      if (ev.type === 'round_ko') {
        roundsCompleted += 1;
        console.log(
          `[AUTOTEST] ROUND END: reason=${ev.reason} winnerSlot=${ev.winnerSlot} scores=${ev.scores.join('-')}`,
        );
      }
      if (ev.type === 'match_over') {
        const winnerName = match.fighters[ev.winnerSlot].profile.name;
        console.log(
          `[AUTOTEST] MATCH OVER: winner=${winnerName} finalScore=${ev.scores.join('-')} p1Hits=${p1Hits} p2Hits=${p2Hits} blocks=${blocks} specials=${specialsUsed}`,
        );
      }
    }

    if (match.phase === 'match_over') break;
  }

  const passed =
    p1Hits >= 4 &&
    p2Hits >= 1 &&
    p1TookDamage &&
    p2TookDamage &&
    blocks >= 1 &&
    specialsUsed >= 1 &&
    roundsCompleted >= 2 &&
    match.phase === 'match_over' &&
    match.matchWinnerSlot !== null;

  console.log(
    `[AUTOTEST] Summary: p1Hits=${p1Hits}, p2Hits=${p2Hits}, blocks=${blocks}, specials=${specialsUsed}, rounds=${roundsCompleted}, phase=${match.phase}`,
  );
  if (passed) {
    console.log('AUTOTEST PASS');
  } else {
    console.error('AUTOTEST FAIL');
  }
  return passed;
}

/**
 * Advances the real simulation engine deterministically to a highlight moment
 * for authentic browser screenshot capture (?shot=cover|guard|title|ko).
 */
export function prepareShowcaseShot(shotName, match, effects) {
  if (shotName === 'title') {
    match.phase = 'title';
    match.tick = 42;
    match.fighters[0].animClock = 42;
    match.fighters[1].animClock = 42;
    return true;
  }

  if (shotName === 'cover') {
    // Round 2 mid-match climax: VOLTA chains Spark Jab -> Storm Surge into BASALT
    startNewMatch(match, '2p');
    match.roundNumber = 2;
    match.scores = [1, 0];

    // Skip intro cleanly
    for (let i = 0; i < ROUND_INTRO_FRAMES; i += 1) {
      stepMatch(match, createEmptyFrameInput(), createEmptyFrameInput());
    }

    // Position fighters in realistic mid-round exchange with prior battle damage
    const [p1, p2] = match.fighters;
    p1.x = 505;
    p2.x = 718;
    p1.hp = 68;
    p1.displayHp = 75;
    p1.surge = 88;
    p2.hp = 72;
    p2.displayHp = 84;
    p2.surge = 64;
    match.timerFrames = 74 * 60;

    // Run real combat frames: P1 lands Spark Jab, cancels into Storm Surge!
    for (let f = 0; f < 40; f += 1) {
      const i1 = createEmptyFrameInput();
      const i2 = createEmptyFrameInput();
      if (f < 4) {
        i1.right = true;
        i2.left = true;
      }
      if (f === 4) i1.lightPressed = true;
      if (f === 12) i1.specialPressed = true;
      if (f === 15) i2.heavyPressed = true; // Basalt starts heavy -> Counter Hit!

      const events = stepMatch(match, i1, i2);
      dispatchCombatVisualEvents(events, effects);
      updateEffects(effects, match.tick);

      // Freeze right on the explosive impact peak frame of Storm Surge!
      const specialHit = events.find((e) => e.type === 'hit' && e.move.id === 'special');
      if (specialHit) {
        // Advance 2 visual effect frames so shockwave & rays bloom nicely while hitstop holds pose
        updateEffects(effects, match.tick + 1);
        updateEffects(effects, match.tick + 2);
        break;
      }
    }
    return true;
  }

  if (shotName === 'guard') {
    // Tactical neutral guard showcase: BASALT swings Magma Hammer into VOLTA's guard shield
    startNewMatch(match, '2p');
    match.roundNumber = 1;
    match.scores = [0, 0];
    for (let i = 0; i < ROUND_INTRO_FRAMES; i += 1) {
      stepMatch(match, createEmptyFrameInput(), createEmptyFrameInput());
    }

    const [p1, p2] = match.fighters;
    p1.x = 528;
    p2.x = 708;
    p1.hp = 82;
    p1.displayHp = 88;
    p1.surge = 44;
    p2.hp = 79;
    p2.displayHp = 90;
    p2.surge = 56;
    match.timerFrames = 83 * 60;

    for (let f = 0; f < 40; f += 1) {
      const i1 = createEmptyFrameInput();
      const i2 = createEmptyFrameInput();
      // P1 holds back (left) to stand-guard Basalt's heavy overhead Magma Hammer
      i1.left = f >= 2;
      if (f === 3) i2.heavyPressed = true;

      const events = stepMatch(match, i1, i2);
      dispatchCombatVisualEvents(events, effects);
      updateEffects(effects, match.tick);

      const blockEv = events.find((e) => e.type === 'block');
      if (blockEv) {
        updateEffects(effects, match.tick + 1);
        updateEffects(effects, match.tick + 2);
        break;
      }
    }
    return true;
  }

  if (shotName === 'ko') {
    // Dramatic decisive Round 3 K.O. match victory screen
    startNewMatch(match, '2p');
    match.roundNumber = 3;
    match.scores = [1, 1];
    for (let i = 0; i < ROUND_INTRO_FRAMES; i += 1) {
      stepMatch(match, createEmptyFrameInput(), createEmptyFrameInput());
    }

    const [p1, p2] = match.fighters;
    p1.x = 390;
    p2.x = 550;
    p1.hp = 31;
    p1.displayHp = 31;
    p1.surge = 72;
    p2.hp = 12;
    p2.displayHp = 26;
    p2.surge = 45;
    match.timerFrames = 41 * 60;

    for (let f = 0; f < 160; f += 1) {
      const i1 = createEmptyFrameInput();
      const i2 = createEmptyFrameInput();
      if (f === 2) i1.heavyPressed = true;
      const events = stepMatch(match, i1, i2);
      dispatchCombatVisualEvents(events, effects);
      updateEffects(effects, match.tick);
      if (match.phase === 'match_over') {
        break;
      }
    }
    return true;
  }

  return false;
}
