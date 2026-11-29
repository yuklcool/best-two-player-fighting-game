// Match and round lifecycle controller: title screen, best-of-3 rounds,
// timer countdown, hitstop freeze frames, K.O. slow-motion, and match winner state.

import {
  FIXED_FPS,
  KO_SLOWMO_FRAMES,
  ROUND_INTRO_FRAMES,
  ROUND_OVER_FRAMES,
  ROUND_TIME_SECONDS,
  ROUNDS_TO_WIN,
} from './constants.js';
import { FIGHTER_PROFILES } from './moves.js';
import { createFighter, resetFighterForRound, updateFighter } from './fighter.js';
import { resolveCombatExchange, resolvePushboxes } from './combat.js';
import { createEmptyFrameInput } from './input.js';

export function createMatchState(mode = '2p') {
  const p1 = createFighter(0, FIGHTER_PROFILES.volta, 390, 1);
  const p2 = createFighter(1, FIGHTER_PROFILES.basalt, 890, -1);

  return {
    mode, // '2p' | 'cpu'
    phase: 'title', // title | intro | fight | ko | round_over | match_over
    phaseFrame: 0,
    roundNumber: 1,
    scores: [0, 0],
    timerFrames: ROUND_TIME_SECONDS * FIXED_FPS,
    hitstopFrames: 0,
    koSlowmoFrames: 0,
    winnerSlot: null, // 0 | 1 | 'draw'
    matchWinnerSlot: null,
    winReason: '', // 'K.O.' | 'TIME OVER' | 'DOUBLE K.O.'
    fighters: [p1, p2],
    tick: 0,
  };
}

export function startNewMatch(match, mode) {
  match.mode = mode;
  match.roundNumber = 1;
  match.scores = [0, 0];
  match.matchWinnerSlot = null;
  match.winnerSlot = null;
  match.winReason = '';
  startRound(match, false);
}

export function startRound(match, keepSurge = true) {
  match.phase = 'intro';
  match.phaseFrame = 0;
  match.timerFrames = ROUND_TIME_SECONDS * FIXED_FPS;
  match.hitstopFrames = 0;
  match.koSlowmoFrames = 0;
  match.winnerSlot = null;
  match.winReason = '';
  resetFighterForRound(match.fighters[0], 390, 1, keepSurge);
  resetFighterForRound(match.fighters[1], 890, -1, keepSurge);
}

export function stepMatch(match, inputP1, inputP2) {
  const events = [];
  match.tick += 1;

  if (match.phase === 'title') {
    match.fighters[0].animClock += 1;
    match.fighters[1].animClock += 1;
    return events;
  }

  // Hitstop freezes fighter physics briefly on impact for unmistakable fighting feel
  if (match.hitstopFrames > 0) {
    match.hitstopFrames -= 1;
    return events;
  }

  match.phaseFrame += 1;

  if (match.phase === 'intro') {
    match.fighters[0].animClock += 1;
    match.fighters[1].animClock += 1;
    if (match.phaseFrame === 1) {
      events.push({ type: 'round_intro', roundNumber: match.roundNumber });
    }
    if (match.phaseFrame >= ROUND_INTRO_FRAMES) {
      match.phase = 'fight';
      match.phaseFrame = 0;
      events.push({ type: 'fight_start', roundNumber: match.roundNumber });
    }
    return events;
  }

  if (match.phase === 'fight') {
    updateFighter(match.fighters[0], match.fighters[1], inputP1, events);
    updateFighter(match.fighters[1], match.fighters[0], inputP2, events);
    resolvePushboxes(match.fighters[0], match.fighters[1]);

    const hitstop = resolveCombatExchange(match.fighters[0], match.fighters[1], events);
    if (hitstop > 0) {
      match.hitstopFrames = hitstop;
    }

    if (match.timerFrames > 0) {
      match.timerFrames -= 1;
    }

    const p1Dead = match.fighters[0].hp <= 0;
    const p2Dead = match.fighters[1].hp <= 0;
    const timeUp = match.timerFrames <= 0;

    if (p1Dead || p2Dead || timeUp) {
      concludeRound(match, p1Dead, p2Dead, events);
    }
    return events;
  }

  if (match.phase === 'ko') {
    // Dramatic slow-motion knockdown follow-through
    if (match.phaseFrame % 2 === 0) {
      const idle = createEmptyFrameInput();
      updateFighter(match.fighters[0], match.fighters[1], idle, events);
      updateFighter(match.fighters[1], match.fighters[0], idle, events);
    }
    if (match.phaseFrame >= KO_SLOWMO_FRAMES) {
      const reachedMatchWin =
        match.scores[0] >= ROUNDS_TO_WIN || match.scores[1] >= ROUNDS_TO_WIN;
      if (reachedMatchWin) {
        match.phase = 'match_over';
        match.phaseFrame = 0;
        match.matchWinnerSlot = match.scores[0] >= ROUNDS_TO_WIN ? 0 : 1;
        events.push({
          type: 'match_over',
          winnerSlot: match.matchWinnerSlot,
          scores: [...match.scores],
        });
      } else {
        match.phase = 'round_over';
        match.phaseFrame = 0;
      }
    }
    return events;
  }

  if (match.phase === 'round_over') {
    match.fighters[0].animClock += 1;
    match.fighters[1].animClock += 1;
    if (match.phaseFrame >= ROUND_OVER_FRAMES) {
      match.roundNumber += 1;
      startRound(match, true);
      events.push({ type: 'round_intro', roundNumber: match.roundNumber });
    }
    return events;
  }

  if (match.phase === 'match_over') {
    match.fighters[0].animClock += 1;
    match.fighters[1].animClock += 1;
    return events;
  }

  return events;
}

function concludeRound(match, p1Dead, p2Dead, events) {
  const f1 = match.fighters[0];
  const f2 = match.fighters[1];

  if (p1Dead && p2Dead) {
    match.winnerSlot = 'draw';
    match.winReason = 'DOUBLE K.O.';
  } else if (p2Dead) {
    match.winnerSlot = 0;
    match.winReason = 'K.O.';
    match.scores[0] += 1;
    f1.state = 'victory';
    f1.stateFrame = 0;
  } else if (p1Dead) {
    match.winnerSlot = 1;
    match.winReason = 'K.O.';
    match.scores[1] += 1;
    f2.state = 'victory';
    f2.stateFrame = 0;
  } else {
    match.winReason = 'TIME OVER';
    const ratio1 = f1.hp / f1.profile.maxHp;
    const ratio2 = f2.hp / f2.profile.maxHp;
    if (Math.abs(ratio1 - ratio2) < 0.001) {
      match.winnerSlot = 'draw';
    } else if (ratio1 > ratio2) {
      match.winnerSlot = 0;
      match.scores[0] += 1;
      f1.state = 'victory';
    } else {
      match.winnerSlot = 1;
      match.scores[1] += 1;
      f2.state = 'victory';
    }
  }

  match.phase = 'ko';
  match.phaseFrame = 0;
  events.push({
    type: 'round_ko',
    winnerSlot: match.winnerSlot,
    reason: match.winReason,
    scores: [...match.scores],
  });
}

export function getDisplayTimerSeconds(match) {
  return Math.ceil(match.timerFrames / FIXED_FPS);
}
