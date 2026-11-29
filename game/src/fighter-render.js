// Articulated Canvas 2D silhouette renderer for VOLTA (Storm Striker) and BASALT (Tectonic Titan).
// Renders distinct body proportions, martial-arts poses, elemental strike arcs,
// dash afterimages, and readable hexagonal guard shields.

import { FLOOR_Y, PALETTE } from './constants.js';
import { getMovePhase } from './moves.js';

export function renderFighter(ctx, fighter) {
  // 1. Ground contact shadow
  const altitude = Math.max(0, FLOOR_Y - fighter.y);
  const shadowScale = Math.max(0.42, 1 - altitude / 340);
  const shadowRx = fighter.profile.bodyWidth * 0.72 * shadowScale;
  ctx.save();
  ctx.fillStyle = `rgba(4, 8, 18, ${(0.56 * shadowScale).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(fighter.x, FLOOR_Y + 4, shadowRx, 12 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Dash / special afterimages
  for (const ghost of fighter.afterimages) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ghost.alpha * 0.55);
    drawFighterBody(ctx, fighter, ghost.x, ghost.y, ghost.facing, true);
    ctx.restore();
  }

  // 3. Primary fighter body
  drawFighterBody(ctx, fighter, fighter.x, fighter.y, fighter.facing, false);

  // 4. Elemental attack trails & active range visuals
  if (fighter.state === 'attack' && fighter.activeMove) {
    drawAttackTrail(ctx, fighter);
  }

  // 5. Readable guard barrier when guarding or in blockstun
  if (fighter.state === 'blockstun' || (fighter.isGuarding && fighter.guardFlash > 0)) {
    drawGuardShield(ctx, fighter, fighter.state === 'blockstun' ? 1.0 : 0.75);
  } else if (fighter.isGuarding && (fighter.state === 'crouch' || fighter.state === 'walk' || fighter.state === 'idle')) {
    drawGuardShield(ctx, fighter, 0.42);
  }
}

function computePose(fighter) {
  const t = fighter.animClock;
  const isVolta = fighter.profile.id === 'volta';
  const breath = Math.sin(t * 0.11) * 3.5;

  // Coordinates are in local facing-right space with (0, 0) at feet center
  const pose = {
    hipX: 0,
    hipY: isVolta ? -86 : -92,
    torsoLean: 0.08,
    headOffsetY: isVolta ? -156 : -168,
    backFoot: [-22, 0],
    frontFoot: [24, 0],
    backHand: [-22, isVolta ? -116 : -124],
    frontHand: [36, isVolta ? -120 : -126],
    bodyAngle: 0,
    crouched: false,
  };

  if (fighter.state === 'idle') {
    pose.hipY += breath * 0.7;
    pose.headOffsetY += breath;
    pose.frontHand[1] += breath * 0.9;
    pose.backHand[1] -= breath * 0.5;
  } else if (fighter.state === 'walk') {
    const stride = Math.sin(t * 0.28);
    pose.torsoLean = 0.16;
    pose.hipY += Math.abs(stride) * 4;
    pose.frontFoot = [16 + stride * 24, Math.min(0, -stride * 10)];
    pose.backFoot = [-16 - stride * 24, Math.min(0, stride * 10)];
    pose.frontHand = [34 - stride * 10, pose.hipY - 34];
    pose.backHand = [-18 + stride * 12, pose.hipY - 28];
  } else if (fighter.state === 'crouch') {
    pose.crouched = true;
    pose.hipY = isVolta ? -54 : -60;
    pose.headOffsetY = isVolta ? -112 : -122;
    pose.torsoLean = 0.24;
    pose.frontFoot = [32, 0];
    pose.backFoot = [-28, 0];
    pose.frontHand = [34, -84];
    pose.backHand = [-8, -76];
  } else if (fighter.state === 'jump') {
    pose.hipY = isVolta ? -98 : -102;
    pose.headOffsetY = isVolta ? -164 : -172;
    pose.frontFoot = [22, -24];
    pose.backFoot = [-20, -14];
    pose.frontHand = [32, -138];
    pose.backHand = [-26, -124];
  } else if (fighter.state === 'dash') {
    pose.torsoLean = fighter.dashDir === fighter.facing ? 0.42 : -0.25;
    pose.hipY += 8;
    pose.frontFoot = [36, -6];
    pose.backFoot = [-36, -10];
    pose.frontHand = [46, -110];
    pose.backHand = [-38, -116];
  } else if (fighter.state === 'blockstun') {
    const crouch = fighter.guardStance === 'crouch';
    pose.crouched = crouch;
    pose.torsoLean = -0.14;
    pose.hipY = crouch ? -58 : -84;
    pose.headOffsetY = crouch ? -114 : -152;
    pose.frontFoot = [28, 0];
    pose.backFoot = [-32, 0];
    pose.frontHand = [40, crouch ? -92 : -128];
    pose.backHand = [26, crouch ? -78 : -114];
  } else if (fighter.state === 'hitstun') {
    pose.torsoLean = -0.36;
    pose.hipX = -10;
    pose.headOffsetY += 8;
    pose.frontHand = [6, -138];
    pose.backHand = [-34, -122];
    pose.frontFoot = [16, 0];
    pose.backFoot = [-26, 0];
  } else if (fighter.state === 'knockdown' || fighter.state === 'ko') {
    const launching = fighter.vy < -2.0 || fighter.stateFrame <= 5;
    if (launching) {
      // Airborne reeling launch pose during impact hitstop and initial knockback
      pose.torsoLean = -0.44;
      pose.hipX = -12;
      pose.hipY = isVolta ? -92 : -98;
      pose.headOffsetY = isVolta ? -154 : -166;
      pose.frontHand = [14, -148];
      pose.backHand = [-36, -134];
      pose.frontFoot = [32, -16];
      pose.backFoot = [-14, -6];
    } else {
      pose.bodyAngle = -Math.PI * 0.47;
      pose.hipX = -18;
      pose.hipY = -28;
      pose.headOffsetY = -44;
      pose.frontFoot = [42, -6];
      pose.backFoot = [20, -18];
      pose.frontHand = [-14, -46];
      pose.backHand = [-40, -22];
    }
  } else if (fighter.state === 'victory') {
    const lift = Math.sin(t * 0.14) * 4;
    pose.torsoLean = -0.05;
    pose.frontHand = [26, (isVolta ? -188 : -204) + lift];
    pose.backHand = [-30, -124];
    pose.frontFoot = [26, 0];
    pose.backFoot = [-24, 0];
  } else if (fighter.state === 'attack' && fighter.activeMove) {
    applyAttackPose(pose, fighter.activeMove, fighter.moveFrame, isVolta);
  }

  return pose;
}

function applyAttackPose(pose, move, frame, isVolta) {
  const phase = getMovePhase(move, frame);
  const ext = phase === 'startup' ? 0.32 : phase === 'active' ? 1.0 : 0.48;

  if (move.id === 'light') {
    pose.torsoLean = 0.24 * ext;
    pose.frontHand = [36 + ext * (isVolta ? 72 : 76), isVolta ? -128 : -136];
    pose.backHand = [-26, isVolta ? -112 : -120];
    pose.frontFoot = [34, 0];
  } else if (move.id === 'heavy') {
    if (isVolta) {
      // High sweeping lightning roundhouse kick
      pose.torsoLean = -0.26 * ext;
      pose.hipY = -88;
      pose.frontFoot = [24 + ext * 114, -18 - ext * 98];
      pose.backFoot = [-14, 0];
      pose.frontHand = [-22, -118];
      pose.backHand = [24, -128];
    } else {
      // Crushing two-handed overhead magma hammer swing
      pose.torsoLean = phase === 'startup' ? -0.32 : 0.44 * ext;
      pose.frontHand = phase === 'startup' ? [-18, -198] : [48 + ext * 98, -108];
      pose.backHand = phase === 'startup' ? [-32, -190] : [36 + ext * 84, -120];
      pose.frontFoot = [44, 0];
      pose.backFoot = [-30, 0];
    }
  } else if (move.id === 'low') {
    pose.crouched = true;
    pose.hipY = -44;
    pose.headOffsetY = -98;
    pose.torsoLean = isVolta ? -0.22 : 0.38;
    if (isVolta) {
      pose.frontFoot = [32 + ext * 102, -8];
      pose.backFoot = [-34, 0];
      pose.frontHand = [-16, -68];
      pose.backHand = [-32, -48];
    } else {
      pose.frontFoot = [46 + ext * 54, phase === 'startup' ? -44 : 0];
      pose.frontHand = [52 + ext * 40, -56];
      pose.backHand = [-26, -82];
    }
  } else if (move.id === 'air') {
    pose.hipY = -96;
    pose.torsoLean = 0.28;
    pose.frontFoot = [28 + ext * 76, -24 - ext * 30];
    pose.backFoot = [-24, -42];
    pose.frontHand = [40 + ext * 44, -102];
    pose.backHand = [-28, -128];
  } else if (move.id === 'special') {
    pose.torsoLean = 0.45 * ext;
    pose.hipY = isVolta ? -82 : -88;
    pose.frontFoot = [46, 0];
    pose.backFoot = [-44, 0];
    pose.frontHand = [48 + ext * (isVolta ? 96 : 104), isVolta ? -126 : -128];
    pose.backHand = [18 + ext * 42, isVolta ? -118 : -112];
  }
}

function drawFighterBody(ctx, fighter, x, y, facing, isGhost) {
  const isVolta = fighter.profile.id === 'volta';
  const colors = fighter.profile.colors;
  const pose = computePose(fighter);
  const flashRim = !isGhost && fighter.hitFlash > 7;
  const renderScale = 1.15;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * renderScale, renderScale);

  if (pose.bodyAngle !== 0) {
    ctx.translate(0, -32);
    ctx.rotate(pose.bodyAngle);
    ctx.translate(0, 32);
  }

  const primary = flashRim ? colors.trim : colors.primary;
  const secondary = flashRim ? colors.glow : colors.secondary;
  const suit = isGhost ? colors.primary : flashRim ? (isVolta ? '#164E63' : '#431407') : colors.suit;
  const trim = flashRim ? '#FFFFFF' : colors.trim;

  const shoulderX = pose.hipX + Math.sin(pose.torsoLean) * (isVolta ? 58 : 66);
  const shoulderY = pose.hipY - Math.cos(pose.torsoLean) * (isVolta ? 58 : 66);

  // Back limbs first for clean depth layering
  drawArmorLimb(ctx, pose.hipX - 8, pose.hipY, pose.backFoot[0], pose.backFoot[1], isVolta ? 18 : 27, isVolta ? 13 : 20, suit, primary, isVolta ? 0.65 : 0.78, 1);
  drawArmorLimb(ctx, shoulderX - 10, shoulderY + 6, pose.backHand[0], pose.backHand[1], isVolta ? 14 : 23, isVolta ? 11 : 19, suit, secondary, 0.82, -1);

  // Flowing electric energy scarf behind VOLTA
  if (isVolta && !isGhost) {
    drawVoltaScarf(ctx, shoulderX - 10, shoulderY - 2, fighter.animClock, colors);
  }

  // Torso armor silhouette
  if (isVolta) {
    drawVoltaTorso(ctx, pose.hipX, pose.hipY, shoulderX, shoulderY, suit, primary, secondary, trim);
  } else {
    drawBasaltTorso(ctx, pose.hipX, pose.hipY, shoulderX, shoulderY, suit, primary, secondary, trim, colors.glow);
  }

  // Head & distinctive silhouette crest/visor
  const headX = shoulderX + Math.sin(pose.torsoLean) * 14;
  const headY = Math.min(shoulderY - 22, pose.headOffsetY);
  if (isVolta) {
    drawVoltaHead(ctx, headX, headY, suit, primary, secondary, trim);
  } else {
    drawBasaltHead(ctx, headX, headY, suit, primary, secondary, colors.glow);
  }

  // Front leg & front gauntlet arm
  drawArmorLimb(ctx, pose.hipX + 8, pose.hipY, pose.frontFoot[0], pose.frontFoot[1], isVolta ? 20 : 29, isVolta ? 14 : 22, suit, primary, 1.0, 1);
  drawArmorLimb(ctx, shoulderX + 8, shoulderY + 4, pose.frontHand[0], pose.frontHand[1], isVolta ? 15 : 25, isVolta ? 12 : 21, suit, primary, 1.0, -1);

  // Highlighted elemental gauntlets / boots
  if (!isGhost) {
    drawGauntlet(ctx, pose.frontHand[0], pose.frontHand[1], isVolta, primary, secondary, trim);
    drawGauntlet(ctx, pose.backHand[0], pose.backHand[1], isVolta, primary, secondary, trim, 0.86);
    drawBoot(ctx, pose.frontFoot[0], pose.frontFoot[1], isVolta, primary, trim);
    drawBoot(ctx, pose.backFoot[0], pose.backFoot[1], isVolta, primary, trim);
  }

  ctx.restore();
}

function drawArmorLimb(ctx, x1, y1, x2, y2, upperW, lowerW, fill, rim, alpha, bendSign) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const bend = Math.min(18, len * 0.14) * bendSign;
  const jx = (x1 + x2) * 0.5 + nx * bend;
  const jy = (y1 + y2) * 0.5 + ny * bend;

  drawTaperedSegment(ctx, x1, y1, jx, jy, upperW * 0.52, lowerW * 0.46, fill, rim);
  drawTaperedSegment(ctx, jx, jy, x2, y2, lowerW * 0.48, lowerW * 0.36, fill, rim);

  // Armored joint cap
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(jx, jy, lowerW * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTaperedSegment(ctx, ax, ay, bx, by, r1, r2, fill, rim) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.fillStyle = fill;
  ctx.strokeStyle = rim;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(ax + nx * r1, ay + ny * r1);
  ctx.lineTo(bx + nx * r2, by + ny * r2);
  ctx.lineTo(bx - nx * r2, by - ny * r2);
  ctx.lineTo(ax - nx * r1, ay - ny * r1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawVoltaScarf(ctx, sx, sy, clock, colors) {
  ctx.save();
  const wave1 = Math.sin(clock * 0.18) * 14;
  const wave2 = Math.cos(clock * 0.15) * 18;

  ctx.strokeStyle = colors.secondary;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.bezierCurveTo(sx - 28, sy - 10 + wave1, sx - 58, sy + 16 + wave2, sx - 94, sy + 4 + wave1 * 0.8);
  ctx.stroke();

  ctx.strokeStyle = colors.primary;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(sx - 2, sy + 4);
  ctx.bezierCurveTo(sx - 24, sy - 2 + wave1, sx - 52, sy + 20 + wave2, sx - 82, sy + 12 + wave1 * 0.7);
  ctx.stroke();
  ctx.restore();
}

function drawVoltaTorso(ctx, hx, hy, sx, sy, suit, primary, secondary, trim) {
  ctx.save();
  ctx.fillStyle = suit;
  ctx.strokeStyle = primary;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx - 22, sy - 4);
  ctx.lineTo(sx + 24, sy - 4);
  ctx.lineTo(hx + 16, hy + 6);
  ctx.lineTo(hx - 16, hy + 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Electric chevron core on chest
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(sx - 6, sy + 12);
  ctx.lineTo(sx + 14, sy + 16);
  ctx.lineTo(sx + 2, sy + 30);
  ctx.lineTo(sx + 10, sy + 32);
  ctx.lineTo(sx - 8, sy + 48);
  ctx.lineTo(sx - 2, sy + 28);
  ctx.closePath();
  ctx.fill();

  // Sharp shoulder fin
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.moveTo(sx - 18, sy - 4);
  ctx.lineTo(sx - 34, sy - 16);
  ctx.lineTo(sx - 8, sy - 12);
  ctx.closePath();
  ctx.fill();

  // Belt accent
  ctx.fillStyle = trim;
  ctx.fillRect(hx - 16, hy - 3, 32, 6);
  ctx.restore();
}

function drawVoltaHead(ctx, hx, hy, suit, primary, secondary, trim) {
  ctx.save();
  ctx.fillStyle = suit;
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(hx - 18, hy + 12);
  ctx.lineTo(hx - 22, hy - 8);
  ctx.lineTo(hx - 6, hy - 22);
  ctx.lineTo(hx + 16, hy - 14);
  ctx.lineTo(hx + 20, hy + 4);
  ctx.lineTo(hx + 6, hy + 15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Swept aerodynamic lightning crest
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.moveTo(hx - 8, hy - 18);
  ctx.lineTo(hx - 34, hy - 34);
  ctx.lineTo(hx - 16, hy - 8);
  ctx.closePath();
  ctx.fill();

  // Glowing cyan visor slit
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(hx - 2, hy - 5);
  ctx.lineTo(hx + 19, hy - 8);
  ctx.lineTo(hx + 18, hy + 1);
  ctx.lineTo(hx - 4, hy + 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBasaltTorso(ctx, hx, hy, sx, sy, suit, primary, secondary, trim, glow) {
  ctx.save();
  // Broad angular monolith torso
  ctx.fillStyle = suit;
  ctx.strokeStyle = primary;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(sx - 36, sy - 12);
  ctx.lineTo(sx + 38, sy - 10);
  ctx.lineTo(hx + 24, hy + 8);
  ctx.lineTo(hx - 24, hy + 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Asymmetric jagged basalt pauldron
  ctx.fillStyle = '#2E2623';
  ctx.strokeStyle = primary;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx - 44, sy - 24);
  ctx.lineTo(sx - 12, sy - 34);
  ctx.lineTo(sx + 6, sy - 8);
  ctx.lineTo(sx - 34, sy + 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing magma reactor core & fissures
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.moveTo(sx + 6, sy + 10);
  ctx.lineTo(sx + 20, sy + 24);
  ctx.lineTo(sx + 6, sy + 42);
  ctx.lineTo(sx - 8, sy + 24);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx + 6, sy + 24, 6, 0, Math.PI * 2);
  ctx.fill();

  // Heavy waist plate
  ctx.fillStyle = trim;
  ctx.fillRect(hx - 24, hy - 4, 48, 8);
  ctx.restore();
}

function drawBasaltHead(ctx, hx, hy, suit, primary, secondary, glow) {
  ctx.save();
  // Heavy angular horned monolith helm
  ctx.fillStyle = suit;
  ctx.strokeStyle = primary;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx - 20, hy + 16);
  ctx.lineTo(hx - 24, hy - 14);
  ctx.lineTo(hx, hy - 26);
  ctx.lineTo(hx + 22, hy - 14);
  ctx.lineTo(hx + 20, hy + 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Twin obsidian crown horns
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.moveTo(hx - 14, hy - 18);
  ctx.lineTo(hx - 28, hy - 44);
  ctx.lineTo(hx - 2, hy - 22);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(hx + 6, hy - 20);
  ctx.lineTo(hx + 24, hy - 42);
  ctx.lineTo(hx + 18, hy - 14);
  ctx.closePath();
  ctx.fill();

  // Burning ember eye slit
  ctx.fillStyle = glow;
  ctx.fillRect(hx - 2, hy - 6, 20, 7);
  ctx.restore();
}

function drawGauntlet(ctx, gx, gy, isVolta, primary, secondary, trim, scale = 1) {
  ctx.save();
  ctx.translate(gx, gy);
  ctx.scale(scale, scale);
  if (isVolta) {
    ctx.fillStyle = primary;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, -8);
    ctx.lineTo(14, -6);
    ctx.lineTo(16, 4);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Huge hexagonal stone titan fist
    ctx.fillStyle = '#292524';
    ctx.strokeStyle = primary;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(14, -16);
    ctx.lineTo(22, 0);
    ctx.lineTo(14, 16);
    ctx.lineTo(-14, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = secondary;
    ctx.fillRect(-4, -6, 14, 12);
  }
  ctx.restore();
}

function drawBoot(ctx, bx, by, isVolta, primary, trim) {
  ctx.save();
  ctx.translate(bx, by);
  ctx.fillStyle = isVolta ? primary : '#292524';
  ctx.strokeStyle = isVolta ? trim : primary;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-10, -10);
  ctx.lineTo(16, -6);
  ctx.lineTo(20, 0);
  ctx.lineTo(-12, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawAttackTrail(ctx, fighter) {
  const move = fighter.activeMove;
  const phase = getMovePhase(move, fighter.moveFrame);
  if (phase === 'startup' && fighter.moveFrame < move.startup - 2) return;

  const isVolta = fighter.profile.id === 'volta';
  const colors = fighter.profile.colors;
  const alpha = phase === 'active' ? 0.96 : phase === 'startup' ? 0.45 : 0.32;

  ctx.save();
  ctx.translate(fighter.x, fighter.y);
  ctx.scale(fighter.facing, 1);
  ctx.globalAlpha = alpha;

  const startX = fighter.profile.bodyWidth * 0.25;
  const endX = startX + move.reach;
  const cy = move.hitboxY + move.hitboxHeight * 0.5;

  if (move.id === 'special') {
    if (isVolta) {
      // Storm Surge piercing lightning lance & jagged arcs
      const grad = ctx.createLinearGradient(startX, cy, endX, cy);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.35, colors.primary);
      grad.addColorStop(1, 'rgba(34, 211, 238, 0.15)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(startX, cy - 22);
      ctx.lineTo(endX + 18, cy);
      ctx.lineTo(startX, cy + 22);
      ctx.closePath();
      ctx.fill();

      // Electric zigzag bolts
      ctx.strokeStyle = colors.secondary;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(startX, cy - 8);
      for (let i = 1; i <= 6; i += 1) {
        const px = startX + ((endX - startX) * i) / 6;
        const py = cy + (i % 2 === 0 ? -24 : 24);
        ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(startX, cy);
      ctx.lineTo(endX + 12, cy);
      ctx.stroke();
    } else {
      // Fault Breaker rising magma pillars & seismic wave
      const pillarCount = 4;
      for (let i = 0; i < pillarCount; i += 1) {
        const px = startX + 34 + i * ((move.reach - 40) / pillarCount);
        const h = 72 + (i % 2 === 0 ? 48 : 26);
        const grad = ctx.createLinearGradient(px, 0, px, -h);
        grad.addColorStop(0, colors.glow);
        grad.addColorStop(0.45, colors.primary);
        grad.addColorStop(1, colors.secondary);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(px - 26, 0);
        ctx.lineTo(px - 8, -h);
        ctx.lineTo(px + 10, -h * 0.85);
        ctx.lineTo(px + 28, 0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }
  } else if (move.id === 'heavy') {
    // Sweeping crescent strike arc showing exact reach
    ctx.strokeStyle = colors.primary;
    ctx.lineWidth = isVolta ? 16 : 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(startX + 12, cy + 16, move.reach - 18, -1.15, 0.35);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = isVolta ? 5 : 7;
    ctx.beginPath();
    ctx.arc(startX + 12, cy + 16, move.reach - 12, -1.0, 0.25);
    ctx.stroke();

    if (!isVolta) {
      // Secondary ember arc for Basalt's Magma Hammer
      ctx.strokeStyle = colors.glow;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(startX + 12, cy + 16, move.reach - 28, -0.95, 0.28);
      ctx.stroke();
    }
  } else if (move.id === 'low') {
    // Low ground-skimming sweep arc
    ctx.fillStyle = `${colors.primary}CC`;
    ctx.beginPath();
    ctx.moveTo(startX, -22);
    ctx.quadraticCurveTo((startX + endX) * 0.5, -48, endX, -12);
    ctx.quadraticCurveTo((startX + endX) * 0.5, -16, startX, -4);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    // Fast jab / air kick kinetic burst cone
    ctx.fillStyle = `${colors.primary}CC`;
    ctx.beginPath();
    ctx.moveTo(startX, cy - 12);
    ctx.lineTo(endX, cy);
    ctx.lineTo(startX, cy + 12);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(startX + 10, cy);
    ctx.lineTo(endX, cy);
    ctx.stroke();
  }

  ctx.restore();
}

function drawGuardShield(ctx, fighter, strength) {
  const crouch = fighter.guardStance === 'crouch';
  const shieldX = fighter.x + fighter.facing * (fighter.profile.bodyWidth * 0.62);
  const shieldY = fighter.y - (crouch ? 64 : 108);
  const radius = crouch ? 48 : 66;
  const pulse = fighter.guardFlash > 0 ? 1 + (fighter.guardFlash / 14) * 0.16 : 1;

  ctx.save();
  ctx.translate(shieldX, shieldY);
  ctx.scale(fighter.facing * pulse, pulse);
  ctx.globalAlpha = Math.min(1, strength + (fighter.guardFlash > 0 ? 0.3 : 0));

  // Translucent faceted guard barrier arc
  ctx.fillStyle = 'rgba(56, 189, 248, 0.26)';
  ctx.strokeStyle = fighter.guardFlash > 0 ? '#FFFFFF' : PALETTE.guardShield;
  ctx.lineWidth = fighter.guardFlash > 0 ? 5 : 3.2;

  ctx.beginPath();
  ctx.moveTo(-10, -radius);
  ctx.lineTo(18, -radius * 0.6);
  ctx.lineTo(26, 0);
  ctx.lineTo(18, radius * 0.6);
  ctx.lineTo(-10, radius);
  ctx.lineTo(4, radius * 0.52);
  ctx.lineTo(8, 0);
  ctx.lineTo(4, -radius * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner hex emblem
  ctx.strokeStyle = '#E0F2FE';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI / 3) * i;
    const px = 14 + Math.cos(a) * 18;
    const py = Math.sin(a) * 22;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  ctx.restore();
}
