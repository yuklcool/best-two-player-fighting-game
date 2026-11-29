// Core arena dimensions, physics constants, round rules, and visual design tokens.

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
export const STAGE_LEFT = 110;
export const STAGE_RIGHT = 1170;
export const FLOOR_Y = 604;

export const FIXED_FPS = 60;
export const FIXED_DT = 1 / FIXED_FPS;

export const GRAVITY = 0.88;
export const FRICTION = 0.82;
export const AIR_FRICTION = 0.96;

export const ROUNDS_TO_WIN = 2;
export const ROUND_TIME_SECONDS = 99;
export const MAX_SURGE = 100;
export const SPECIAL_SURGE_COST = 50;

export const INPUT_BUFFER_FRAMES = 7;
export const DOUBLE_TAP_WINDOW = 14;
export const ROUND_INTRO_FRAMES = 78;
export const KO_SLOWMO_FRAMES = 72;
export const ROUND_OVER_FRAMES = 96;

export const PALETTE = {
  bgDeep: '#090D1A',
  bgMid: '#131B31',
  bgHorizon: '#1F2B49',
  floorTop: '#1A243D',
  floorEdge: '#2E4068',
  hudPanel: '#0F172A',
  hudBorder: 'rgba(226, 232, 240, 0.22)',
  textPrimary: '#F8FAFC',
  textMuted: '#94A3B8',
  hpDamageTrail: '#FDE047',
  hpDanger: '#EF4444',
  guardShield: '#38BDF8',
  counterGold: '#FACC15',
  koCrimson: '#F43F5E',
};
