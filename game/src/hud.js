// Arcade HUD renderer: slanted high-contrast health bars with delayed damage trails,
// Surge special meters, octagonal timer, round win gems, combo counters, and K.O. banners.

import { MAX_SURGE, PALETTE, ROUNDS_TO_WIN, SPECIAL_SURGE_COST, STAGE_HEIGHT, STAGE_WIDTH } from './constants.js';
import { getDisplayTimerSeconds } from './match.js';

export function renderHud(ctx, match) {
  if (match.phase === 'title') return;

  const [p1, p2] = match.fighters;

  // Top battle bar: health gauges, timer, names, and round win pips
  drawHealthGauge(ctx, p1, true, match.scores[0], match.tick);
  drawHealthGauge(ctx, p2, false, match.scores[1], match.tick);
  drawCenterTimer(ctx, match);

  // Move name & combo callouts under health bars
  drawCombatCallouts(ctx, p1, true);
  drawCombatCallouts(ctx, p2, false);

  // Bottom Surge special meters
  drawSurgeGauge(ctx, p1, true, match.tick);
  drawSurgeGauge(ctx, p2, false, match.tick);

  // Center dramatic round/fight/KO banners
  drawPhaseBanner(ctx, match);
}

function drawHealthGauge(ctx, fighter, isLeft, roundWins, tick) {
  const barWidth = 456;
  const barHeight = 28;
  const topY = 44;
  const outerX = isLeft ? 48 : STAGE_WIDTH - 48 - barWidth;
  const slant = 16;

  const hpRatio = Math.max(0, Math.min(1, fighter.hp / fighter.profile.maxHp));
  const trailRatio = Math.max(hpRatio, Math.min(1, fighter.displayHp / fighter.profile.maxHp));
  const lowHp = hpRatio > 0 && hpRatio <= 0.25;
  const hitPulse = fighter.hitFlash > 0;

  ctx.save();

  // Fighter emblem + identity header above health bar
  const emblemX = isLeft ? outerX + 12 : outerX + barWidth - 12;
  drawFighterEmblem(ctx, emblemX, topY - 19, fighter.profile.id, fighter.profile.colors.primary, fighter.profile.colors.secondary);

  ctx.font = '900 22px "Arial Black", "Trebuchet MS", system-ui, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = isLeft ? 'left' : 'right';
  const nameX = isLeft ? outerX + 28 : outerX + barWidth - 28;

  ctx.fillStyle = fighter.profile.colors.primary;
  ctx.fillText(fighter.profile.name, nameX, topY - 11);

  const nameWidth = ctx.measureText(fighter.profile.name).width;
  ctx.font = '700 12px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = PALETTE.textMuted;
  const titleX = isLeft ? nameX + nameWidth + 10 : nameX - nameWidth - 10;
  ctx.fillText(fighter.profile.title, titleX, topY - 12);

  // Slanted recessed chassis
  ctx.beginPath();
  if (isLeft) {
    ctx.moveTo(outerX, topY);
    ctx.lineTo(outerX + barWidth, topY);
    ctx.lineTo(outerX + barWidth - slant, topY + barHeight);
    ctx.lineTo(outerX - slant * 0.5, topY + barHeight);
  } else {
    ctx.moveTo(outerX, topY);
    ctx.lineTo(outerX + barWidth, topY);
    ctx.lineTo(outerX + barWidth + slant * 0.5, topY + barHeight);
    ctx.lineTo(outerX + slant, topY + barHeight);
  }
  ctx.closePath();

  ctx.fillStyle = hitPulse ? '#3B1D2A' : '#0B1222';
  ctx.fill();
  ctx.save();
  ctx.clip();

  // Delayed yellow damage drain trail (drains toward center)
  const trailW = barWidth * trailRatio;
  ctx.fillStyle = PALETTE.hpDamageTrail;
  if (isLeft) {
    ctx.fillRect(outerX + barWidth - trailW, topY, trailW, barHeight);
  } else {
    ctx.fillRect(outerX, topY, trailW, barHeight);
  }

  // Primary HP fill
  const fillW = barWidth * hpRatio;
  const hpGrad = ctx.createLinearGradient(outerX, topY, outerX + barWidth, topY);
  if (lowHp && Math.floor(tick / 8) % 2 === 0) {
    hpGrad.addColorStop(0, '#DC2626');
    hpGrad.addColorStop(1, '#FB7185');
  } else {
    hpGrad.addColorStop(0, fighter.profile.colors.hpStart);
    hpGrad.addColorStop(1, fighter.profile.colors.hpEnd);
  }
  ctx.fillStyle = hpGrad;
  if (isLeft) {
    ctx.fillRect(outerX + barWidth - fillW, topY, fillW, barHeight);
  } else {
    ctx.fillRect(outerX, topY, fillW, barHeight);
  }

  // Subtle glossy top highlight strip
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(outerX - 20, topY, barWidth + 40, 8);
  ctx.restore();

  // Crisp metallic frame border
  ctx.strokeStyle = hitPulse ? '#FFFFFF' : 'rgba(226, 232, 240, 0.48)';
  ctx.lineWidth = hitPulse ? 3 : 2;
  ctx.stroke();

  // Numeric HP counter inside outer edge
  ctx.font = '800 13px "Trebuchet MS", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = isLeft ? 'left' : 'right';
  ctx.fillStyle = '#FFFFFF';
  const hpLabel = `${Math.ceil(fighter.hp)} / ${fighter.profile.maxHp}`;
  ctx.fillText(hpLabel, isLeft ? outerX + 12 : outerX + barWidth - 12, topY + barHeight * 0.5 + 1);

  // Round win diamond pips below the inner edge of each bar
  for (let i = 0; i < ROUNDS_TO_WIN; i += 1) {
    const won = i < roundWins;
    const pipX = isLeft
      ? outerX + barWidth - 26 - i * 26
      : outerX + 26 + i * 26;
    const pipY = topY + barHeight + 16;
    drawRoundGem(ctx, pipX, pipY, won, fighter.profile.colors.primary);
  }

  ctx.restore();
}

function drawFighterEmblem(ctx, cx, cy, id, primary, secondary) {
  ctx.save();
  ctx.translate(cx, cy);
  if (id === 'volta') {
    // Crisp electric bolt crest
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(2, -10);
    ctx.lineTo(-7, 1);
    ctx.lineTo(0, 1);
    ctx.lineTo(-3, 10);
    ctx.lineTo(7, -1);
    ctx.lineTo(0, -1);
    ctx.closePath();
    ctx.fill();
  } else {
    // Angular monolith diamond crest
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(9, 0);
    ctx.lineTo(0, 10);
    ctx.lineTo(-9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRoundGem(ctx, cx, cy, active, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(8, 0);
  ctx.lineTo(0, 8);
  ctx.lineTo(-8, 0);
  ctx.closePath();
  ctx.fillStyle = active ? color : '#1E293B';
  ctx.fill();
  ctx.strokeStyle = active ? '#FFFFFF' : 'rgba(148, 163, 184, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawCenterTimer(ctx, match) {
  const cx = STAGE_WIDTH * 0.5;
  const cy = 58;
  const seconds = getDisplayTimerSeconds(match);
  const urgent = seconds <= 15;

  ctx.save();
  // Round indicator pill above timer
  ctx.font = '800 12px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText(`ROUND ${match.roundNumber}`, cx, 18);

  // Octagonal timer medallion
  const r = 34;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (Math.PI / 4) * i + Math.PI / 8;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#0B1222';
  ctx.fill();
  ctx.strokeStyle = urgent ? PALETTE.koCrimson : 'rgba(226, 232, 240, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.font = '900 32px "Arial Black", "Trebuchet MS", system-ui, sans-serif';
  ctx.fillStyle = urgent ? '#FDA4AF' : '#F8FAFC';
  ctx.fillText(String(seconds).padStart(2, '0'), cx, cy + 2);
  ctx.restore();
}

function drawCombatCallouts(ctx, fighter, isLeft) {
  const baseX = isLeft ? 54 : STAGE_WIDTH - 54;
  let y = 114;

  ctx.save();
  ctx.textAlign = isLeft ? 'left' : 'right';
  ctx.textBaseline = 'middle';

  // Active combo counter badge
  if (fighter.comboCount >= 2 && fighter.comboTimer > 0) {
    const text = `${fighter.comboCount} HIT COMBO!`;
    ctx.font = '900 24px "Arial Black", "Trebuchet MS", system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#0F172A';
    ctx.strokeText(text, baseX, y);
    ctx.fillStyle = PALETTE.counterGold;
    ctx.fillText(text, baseX, y);
    y += 30;
  }

  // Last move name badge
  if (fighter.moveBannerTimer > 0 && fighter.lastMoveName) {
    const alpha = Math.min(1, fighter.moveBannerTimer / 14);
    ctx.globalAlpha = alpha;
    ctx.font = '800 14px "Trebuchet MS", system-ui, sans-serif';
    const label = fighter.lastMoveName;
    const w = ctx.measureText(label).width + 20;
    const boxX = isLeft ? baseX : baseX - w;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.strokeStyle = fighter.profile.colors.primary;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(boxX, y - 12, w, 24, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(label, isLeft ? boxX + 10 : boxX + w - 10, y + 1);
  }
  ctx.restore();
}

function drawSurgeGauge(ctx, fighter, isLeft, tick) {
  const w = 310;
  const h = 18;
  const x = isLeft ? 48 : STAGE_WIDTH - 48 - w;
  const y = STAGE_HEIGHT - 44;
  const ratio = Math.max(0, Math.min(1, fighter.surge / MAX_SURGE));
  const ready = fighter.surge >= SPECIAL_SURGE_COST;
  const pulse = ready ? 0.72 + 0.28 * Math.sin(tick * 0.22) : 1;

  ctx.save();
  // Label above bar
  ctx.font = '800 12px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = isLeft ? 'left' : 'right';
  ctx.textBaseline = 'alphabetic';
  const keyHint = isLeft ? 'H / F+G' : '; / K+L';
  ctx.fillStyle = ready ? PALETTE.counterGold : PALETTE.textMuted;
  ctx.fillText(
    ready ? `SURGE READY · ${keyHint}` : `SURGE METER  ${Math.floor(fighter.surge)}%`,
    isLeft ? x : x + w,
    y - 7,
  );

  // Bar background
  ctx.fillStyle = '#0B1222';
  ctx.fillRect(x, y, w, h);

  // Fill
  const fillW = w * ratio;
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  if (isLeft) {
    grad.addColorStop(0, '#0284C7');
    grad.addColorStop(1, ready ? '#FACC15' : '#22D3EE');
  } else {
    grad.addColorStop(0, ready ? '#FDE047' : '#F97316');
    grad.addColorStop(1, '#DC2626');
  }
  ctx.globalAlpha = pulse;
  ctx.fillStyle = grad;
  if (isLeft) {
    ctx.fillRect(x, y, fillW, h);
  } else {
    ctx.fillRect(x + w - fillW, y, fillW, h);
  }
  ctx.globalAlpha = 1;

  // 50% special threshold divider notch
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x + w * 0.5 - 1, y - 2, 2, h + 4);

  // Frame border
  ctx.strokeStyle = ready ? PALETTE.counterGold : 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = ready ? 2.2 : 1.5;
  ctx.strokeRect(x, y, w, h);

  ctx.restore();
}

function drawPhaseBanner(ctx, match) {
  const cx = STAGE_WIDTH * 0.5;
  const cy = STAGE_HEIGHT * 0.42;

  if (match.phase === 'intro') {
    const isFightCall = match.phaseFrame >= 46;
    const title = isFightCall ? 'FIGHT!' : `ROUND ${match.roundNumber}`;
    const sub = isFightCall ? '' : 'PREPARE FOR COMBAT';
    const accent = isFightCall ? PALETTE.counterGold : '#38BDF8';
    drawCenterBannerBox(ctx, cx, cy, title, sub, accent);
    return;
  }

  if (match.phase === 'ko' || match.phase === 'round_over') {
    const title = match.winReason || 'K.O.';
    let sub = 'DRAW ROUND';
    let accent = PALETTE.koCrimson;
    if (match.winnerSlot === 0) {
      sub = `${match.fighters[0].profile.name} TAKES THE ROUND`;
      accent = match.fighters[0].profile.colors.primary;
    } else if (match.winnerSlot === 1) {
      sub = `${match.fighters[1].profile.name} TAKES THE ROUND`;
      accent = match.fighters[1].profile.colors.primary;
    }
    drawCenterBannerBox(ctx, cx, cy - 20, title, sub, accent);
    return;
  }

  if (match.phase === 'match_over') {
    const winner = match.matchWinnerSlot !== null ? match.fighters[match.matchWinnerSlot] : null;
    const title = 'K.O.';
    const sub = winner ? `${winner.profile.name} WINS THE MATCH!` : 'MATCH COMPLETE';
    const accent = winner ? winner.profile.colors.primary : PALETTE.counterGold;
    drawCenterBannerBox(ctx, cx, cy - 42, title, sub, accent);
  }
}

function drawCenterBannerBox(ctx, cx, cy, title, subtitle, accent) {
  ctx.save();
  // Dark high-contrast horizontal ribbon behind banner text
  const bandH = subtitle ? 116 : 86;
  const grad = ctx.createLinearGradient(0, cy - bandH * 0.5, 0, cy + bandH * 0.5);
  grad.addColorStop(0, 'rgba(9, 13, 26, 0.0)');
  grad.addColorStop(0.18, 'rgba(9, 13, 26, 0.86)');
  grad.addColorStop(0.82, 'rgba(9, 13, 26, 0.86)');
  grad.addColorStop(1, 'rgba(9, 13, 26, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, cy - bandH * 0.5, STAGE_WIDTH, bandH);

  // Accent divider rules
  ctx.fillStyle = accent;
  ctx.fillRect(cx - 260, cy - bandH * 0.38, 520, 3);
  ctx.fillRect(cx - 260, cy + bandH * 0.38, 520, 3);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 66px "Arial Black", "Trebuchet MS", system-ui, sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#090D1A';
  ctx.strokeText(title, cx, subtitle ? cy - 12 : cy + 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(title, cx, subtitle ? cy - 12 : cy + 2);

  if (subtitle) {
    ctx.font = '800 22px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(subtitle, cx, cy + 34);
  }

  ctx.restore();
}
