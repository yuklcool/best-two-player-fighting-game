// Combat VFX manager: directional hit sparks, guard shield shatter bursts,
// shockwave rings, ground fissures, floating damage numbers, and screen shake.

import { FLOOR_Y, PALETTE } from './constants.js';

export function createEffectsState() {
  return {
    sparks: [],
    rings: [],
    popups: [],
    slashes: [],
    shakeMag: 0,
    shakeX: 0,
    shakeY: 0,
    screenFlash: 0,
    flashColor: 'rgba(255, 255, 255, ALPHA)',
  };
}

export function spawnHitVfx(effects, event) {
  const { x, y, attacker, move, damage, isCounter, isKo } = event;
  const primary = attacker.profile.colors.primary;
  const secondary = attacker.profile.colors.secondary;
  const dir = attacker.facing;

  const isHeavy = move.id === 'heavy' || move.id === 'special' || isKo;
  const rayCount = isKo ? 22 : isHeavy ? 16 : 10;

  // Directional diamond spark rays bursting from exact contact point
  for (let i = 0; i < rayCount; i += 1) {
    const spread = (i / rayCount) * Math.PI * 2 + (i % 3) * 0.14;
    const bias = Math.cos(spread) * dir > -0.35 ? 1.25 : 0.75;
    const speed = (isHeavy ? 7.5 : 5.0) * bias + (i % 4) * 2.1;
    effects.sparks.push({
      x,
      y,
      vx: Math.cos(spread) * speed + dir * 2.2,
      vy: Math.sin(spread) * speed - 1.2,
      length: isHeavy ? 24 + (i % 4) * 9 : 14 + (i % 3) * 6,
      width: isHeavy ? 4.4 : 3.0,
      color: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? primary : secondary,
      life: isKo ? 26 : isHeavy ? 20 : 14,
      maxLife: isKo ? 26 : isHeavy ? 20 : 14,
      kind: 'ray',
    });
  }

  // Expanding impact shockwave rings
  effects.rings.push({
    x,
    y,
    radius: 14,
    maxRadius: isKo ? 165 : isHeavy ? 112 : 64,
    color: '#FFFFFF',
    accent: primary,
    lineWidth: isHeavy ? 6 : 3.5,
    life: isKo ? 22 : isHeavy ? 16 : 11,
    maxLife: isKo ? 22 : isHeavy ? 16 : 11,
    kind: 'impact',
  });

  if (isHeavy) {
    effects.rings.push({
      x,
      y,
      radius: 8,
      maxRadius: isKo ? 120 : 78,
      color: secondary,
      accent: '#FFFFFF',
      lineWidth: 4,
      life: 14,
      maxLife: 14,
      kind: 'star',
    });
  }

  // Impact slash streaks
  effects.slashes.push({
    x,
    y,
    angle: dir === 1 ? -0.42 : Math.PI + 0.42,
    length: isKo ? 190 : isHeavy ? 140 : 88,
    color: primary,
    life: 10,
    maxLife: 10,
  });

  // Floating damage popup
  effects.popups.push({
    x: x + dir * 12,
    y: y - 24,
    vy: -1.7,
    text: isCounter ? `COUNTER -${damage}` : `-${damage}`,
    color: isCounter ? PALETTE.counterGold : '#FFFFFF',
    stroke: isCounter ? '#78350F' : '#0F172A',
    size: isKo ? 30 : isHeavy ? 25 : 20,
    life: 44,
    maxLife: 44,
  });

  // Screen shake and impact flash
  effects.shakeMag = Math.max(effects.shakeMag, isKo ? 18 : isHeavy ? 11 : 5);
  if (move.id === 'special' || isKo) {
    effects.screenFlash = isKo ? 1.0 : 0.72;
    effects.flashColor = isKo
      ? 'rgba(255, 255, 255, ALPHA)'
      : attacker.slot === 0
        ? 'rgba(34, 211, 238, ALPHA)'
        : 'rgba(249, 115, 22, ALPHA)';
  }
}

export function spawnBlockVfx(effects, event) {
  const { x, y, attacker, damage } = event;
  const dir = attacker.facing;

  // Hexagonal guard shield pulse ring
  effects.rings.push({
    x,
    y,
    radius: 18,
    maxRadius: 96,
    color: '#E0F2FE',
    accent: PALETTE.guardShield,
    lineWidth: 5,
    life: 16,
    maxLife: 16,
    kind: 'hex',
  });

  // Crisp cyan-white deflection sparks
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2;
    const speed = 4.2 + (i % 3) * 2.2;
    effects.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed - dir * 1.5,
      vy: Math.sin(angle) * speed,
      length: 14 + (i % 3) * 5,
      width: 3.2,
      color: i % 2 === 0 ? '#FFFFFF' : PALETTE.guardShield,
      life: 14,
      maxLife: 14,
      kind: 'ray',
    });
  }

  effects.popups.push({
    x: x - dir * 14,
    y: y - 34,
    vy: -1.35,
    text: damage > 0 ? `BLOCKED (-${damage})` : 'BLOCKED',
    color: '#7DD3FC',
    stroke: '#0C4A6E',
    size: 19,
    life: 38,
    maxLife: 38,
  });

  effects.shakeMag = Math.max(effects.shakeMag, 5);
}

export function spawnDustVfx(effects, x, dir, color = '#94A3B8') {
  for (let i = 0; i < 5; i += 1) {
    effects.sparks.push({
      x: x + (i - 2) * 8,
      y: FLOOR_Y - 4,
      vx: -dir * (1.8 + i * 0.7),
      vy: -1.2 - (i % 3) * 0.8,
      length: 8 + i * 2,
      width: 4,
      color,
      life: 14,
      maxLife: 14,
      kind: 'dust',
    });
  }
}

export function updateEffects(effects, tick) {
  if (effects.shakeMag > 0.25) {
    effects.shakeX = Math.sin(tick * 2.9) * effects.shakeMag;
    effects.shakeY = Math.cos(tick * 3.7) * effects.shakeMag * 0.65;
    effects.shakeMag *= 0.8;
  } else {
    effects.shakeMag = 0;
    effects.shakeX = 0;
    effects.shakeY = 0;
  }

  if (effects.screenFlash > 0) {
    effects.screenFlash = Math.max(0, effects.screenFlash - 0.08);
  }

  for (let i = effects.sparks.length - 1; i >= 0; i -= 1) {
    const s = effects.sparks[i];
    s.x += s.vx;
    s.y += s.vy;
    s.vx *= 0.9;
    s.vy = s.vy * 0.9 + (s.kind === 'dust' ? -0.05 : 0.16);
    s.life -= 1;
    if (s.life <= 0) effects.sparks.splice(i, 1);
  }

  for (let i = effects.rings.length - 1; i >= 0; i -= 1) {
    const r = effects.rings[i];
    r.life -= 1;
    const t = 1 - r.life / r.maxLife;
    r.radius = 12 + (r.maxRadius - 12) * (1 - Math.pow(1 - t, 3));
    if (r.life <= 0) effects.rings.splice(i, 1);
  }

  for (let i = effects.slashes.length - 1; i >= 0; i -= 1) {
    const sl = effects.slashes[i];
    sl.life -= 1;
    if (sl.life <= 0) effects.slashes.splice(i, 1);
  }

  for (let i = effects.popups.length - 1; i >= 0; i -= 1) {
    const p = effects.popups[i];
    p.y += p.vy;
    p.vy *= 0.95;
    p.life -= 1;
    if (p.life <= 0) effects.popups.splice(i, 1);
  }
}

export function renderEffects(ctx, effects) {
  ctx.save();

  // Impact & guard rings
  for (const r of effects.rings) {
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (r.kind === 'hex') {
      drawHexagon(ctx, r.x, r.y, r.radius, r.accent, r.color, r.lineWidth * alpha + 1.5);
    } else if (r.kind === 'star') {
      drawImpactStar(ctx, r.x, r.y, r.radius, r.color);
    } else {
      ctx.strokeStyle = r.accent;
      ctx.lineWidth = r.lineWidth * alpha + 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1.5, r.lineWidth * 0.55 * alpha);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * 0.88, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Impact cross-slashes
  for (const sl of effects.slashes) {
    const alpha = sl.life / sl.maxLife;
    ctx.save();
    ctx.translate(sl.x, sl.y);
    ctx.rotate(sl.angle);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-sl.length * 0.55, 0);
    ctx.lineTo(0, -6 * alpha);
    ctx.lineTo(sl.length * 0.55, 0);
    ctx.lineTo(0, 6 * alpha);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = sl.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // Directional diamond sparks & dust
  for (const s of effects.sparks) {
    const alpha = Math.max(0, s.life / s.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (s.kind === 'dust') {
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.width * alpha + 1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const angle = Math.atan2(s.vy, s.vx);
      const len = s.length * (0.45 + 0.55 * alpha);
      ctx.translate(s.x, s.y);
      ctx.rotate(angle);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(len * 0.6, 0);
      ctx.lineTo(0, s.width * 0.55);
      ctx.lineTo(-len * 0.65, 0);
      ctx.lineTo(0, -s.width * 0.55);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Floating combat callouts & damage numbers
  for (const p of effects.popups) {
    const alpha = Math.min(1, (p.life / p.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${p.size}px "Arial Black", "Trebuchet MS", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = p.stroke;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  ctx.restore();
}

function drawHexagon(ctx, cx, cy, radius, outerColor, innerColor, lineWidth) {
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const px = cx + Math.cos(a) * radius;
    const py = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
  ctx.fill();
  ctx.strokeStyle = outerColor;
  ctx.lineWidth = lineWidth;
  ctx.stroke();

  ctx.strokeStyle = innerColor;
  ctx.lineWidth = Math.max(1.2, lineWidth * 0.45);
  ctx.stroke();
}

function drawImpactStar(ctx, cx, cy, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  const points = 8;
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? radius : radius * 0.28;
    const a = (Math.PI / points) * i;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
