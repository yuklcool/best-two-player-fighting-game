// Skybridge Observatory twilight arena renderer.
// Designed with low-contrast atmospheric depth so both fighters and hit sparks pop cleanly.

import { FLOOR_Y, PALETTE, STAGE_HEIGHT, STAGE_LEFT, STAGE_RIGHT, STAGE_WIDTH } from './constants.js';

const STAR_POINTS = [
  [84, 72, 1.3], [162, 118, 1.1], [238, 64, 1.6], [312, 140, 1.0],
  [418, 86, 1.4], [520, 62, 1.1], [610, 112, 1.2], [728, 76, 1.5],
  [834, 128, 1.0], [922, 68, 1.4], [1038, 108, 1.3], [1142, 80, 1.5],
  [1218, 134, 1.1], [190, 184, 1.0], [472, 168, 1.2], [796, 174, 1.1],
  [1092, 178, 1.2], [356, 204, 0.9], [954, 198, 1.0],
];

export function renderStage(ctx, match, effects) {
  const tick = match.tick;

  // 1. Deep twilight sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  sky.addColorStop(0, PALETTE.bgDeep);
  sky.addColorStop(0.55, PALETTE.bgMid);
  sky.addColorStop(1, PALETTE.bgHorizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, STAGE_WIDTH, FLOOR_Y);

  // Subtle starfield
  for (let i = 0; i < STAR_POINTS.length; i += 1) {
    const [sx, sy, sr] = STAR_POINTS[i];
    const twinkle = 0.35 + 0.35 * Math.sin(tick * 0.03 + i * 1.7);
    ctx.fillStyle = `rgba(226, 232, 240, ${twinkle.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Muted ringed observatory moon/eclipse centerpiece (low contrast, never competes with sprites)
  const moonX = STAGE_WIDTH * 0.5;
  const moonY = 235;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 190);
  moonGlow.addColorStop(0, 'rgba(148, 180, 255, 0.14)');
  moonGlow.addColorStop(0.55, 'rgba(56, 189, 248, 0.05)');
  moonGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 190, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 84, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
  ctx.beginPath();
  ctx.ellipse(moonX, moonY, 152, 34, -0.14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Subtle twilight horizon warmth behind distant peaks (muted so fighters pop)
  const horizonGlow = ctx.createRadialGradient(STAGE_WIDTH * 0.5, FLOOR_Y - 120, 40, STAGE_WIDTH * 0.5, FLOOR_Y - 100, 560);
  horizonGlow.addColorStop(0, 'rgba(99, 102, 241, 0.16)');
  horizonGlow.addColorStop(0.55, 'rgba(234, 88, 12, 0.06)');
  horizonGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 180, STAGE_WIDTH, FLOOR_Y - 180);

  // 3. Distant silhouetted mountain skyline and viaduct arches
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y);
  ctx.lineTo(0, 412);
  ctx.lineTo(148, 360);
  ctx.lineTo(295, 426);
  ctx.lineTo(448, 344);
  ctx.lineTo(598, 408);
  ctx.lineTo(740, 352);
  ctx.lineTo(895, 418);
  ctx.lineTo(1062, 338);
  ctx.lineTo(1280, 398);
  ctx.lineTo(1280, FLOOR_Y);
  ctx.closePath();
  ctx.fill();

  // Distant observatory bridge towers (clean symmetrical framing)
  drawSkybridgePylons(ctx);

  // Subtle horizon mist band separating background from fighters
  const mist = ctx.createLinearGradient(0, FLOOR_Y - 140, 0, FLOOR_Y);
  mist.addColorStop(0, 'rgba(30, 41, 73, 0)');
  mist.addColorStop(1, 'rgba(38, 56, 98, 0.34)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, FLOOR_Y - 140, STAGE_WIDTH, 140);

  // Impact flash lighting wash on specials/K.O.
  if (effects.screenFlash > 0) {
    ctx.fillStyle = effects.flashColor.replace('ALPHA', (effects.screenFlash * 0.24).toFixed(3));
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  }

  // 4. Illuminated Skybridge Arena Floor
  renderArenaFloor(ctx, match);
}

function drawSkybridgePylons(ctx) {
  ctx.save();
  const pylonXs = [155, 410, 870, 1125];
  for (const px of pylonXs) {
    ctx.fillStyle = '#141E36';
    ctx.beginPath();
    ctx.moveTo(px - 24, FLOOR_Y);
    ctx.lineTo(px - 15, 290);
    ctx.lineTo(px + 15, 290);
    ctx.lineTo(px + 24, FLOOR_Y);
    ctx.closePath();
    ctx.fill();

    // Vertical muted light strip
    ctx.fillStyle = 'rgba(100, 130, 180, 0.16)';
    ctx.fillRect(px - 2, 308, 4, FLOOR_Y - 320);
  }

  // Low horizontal bridge rail behind fighters
  ctx.fillStyle = '#16213B';
  ctx.fillRect(0, FLOOR_Y - 46, STAGE_WIDTH, 10);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.fillRect(0, FLOOR_Y - 46, STAGE_WIDTH, 2);

  // Rail balusters
  ctx.fillStyle = '#131C33';
  for (let x = 40; x < STAGE_WIDTH; x += 68) {
    ctx.fillRect(x, FLOOR_Y - 36, 6, 36);
  }
  ctx.restore();
}

function renderArenaFloor(ctx, match) {
  const floorHeight = STAGE_HEIGHT - FLOOR_Y;

  // Base stone surface
  const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, STAGE_HEIGHT);
  floorGrad.addColorStop(0, '#1E2A47');
  floorGrad.addColorStop(0.28, '#151E34');
  floorGrad.addColorStop(1, '#0A0F1D');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, FLOOR_Y, STAGE_WIDTH, floorHeight);

  // Subtle perspective tile seams
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1.25;
  const centerX = STAGE_WIDTH * 0.5;
  for (let i = -7; i <= 7; i += 1) {
    const topX = centerX + i * 86;
    const botX = centerX + i * 136;
    ctx.beginPath();
    ctx.moveTo(topX, FLOOR_Y);
    ctx.lineTo(botX, STAGE_HEIGHT);
    ctx.stroke();
  }

  // Horizontal perspective lines
  const rowYs = [FLOOR_Y + 22, FLOOR_Y + 52, FLOOR_Y + 90];
  for (const ry of rowYs) {
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(STAGE_WIDTH, ry);
    ctx.stroke();
  }

  // Etched center dueling ring on deck for visual footsies spacing reference
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(centerX, FLOOR_Y + 42, 210, 26, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.ellipse(centerX, FLOOR_Y + 42, 132, 16, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Crisp glowing horizon deck edge
  ctx.fillStyle = '#3B5284';
  ctx.fillRect(0, FLOOR_Y - 2, STAGE_WIDTH, 4);
  ctx.fillStyle = 'rgba(186, 230, 253, 0.25)';
  ctx.fillRect(STAGE_LEFT, FLOOR_Y - 1, STAGE_RIGHT - STAGE_LEFT, 2);

  // Arena corner boundary beacons
  const beacons = [
    { x: STAGE_LEFT, color: '#22D3EE' },
    { x: STAGE_RIGHT, color: '#F97316' },
  ];
  for (const b of beacons) {
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x - 4, FLOOR_Y - 14, 8, 14);
    const glow = ctx.createRadialGradient(b.x, FLOOR_Y, 2, b.x, FLOOR_Y, 38);
    glow.addColorStop(0, `${b.color}66`);
    glow.addColorStop(1, `${b.color}00`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(b.x, FLOOR_Y, 38, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle floor reflections under each fighter
  for (const fighter of match.fighters) {
    const color = fighter.profile.colors.primary;
    const refGrad = ctx.createRadialGradient(fighter.x, FLOOR_Y + 8, 6, fighter.x, FLOOR_Y + 8, 92);
    refGrad.addColorStop(0, `${color}38`);
    refGrad.addColorStop(1, `${color}00`);
    ctx.fillStyle = refGrad;
    ctx.beginPath();
    ctx.ellipse(fighter.x, FLOOR_Y + 10, 92, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
