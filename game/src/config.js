// Neon Futsal — tuning constants. A fast 4-a-side indoor futsal game on a
// glowing court: small pitch, wall rebounds, quick restarts, 90-second matches.
// Shots charge while the mouse is held, so a held shot flies faster.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// Court: the walled playing area. Goals are gaps in the left/right walls.
export const COURT = {
  x: 76,
  y: 96,
  w: 1128,
  h: 552,
  wall: 10,
  goalWidth: 132,
  goalDepth: 26,
};

export const MATCH_SECONDS = 90;
export const GOAL_PAUSE_SECONDS = 1.4;

export const BALL_RADIUS = 8;
export const PLAYER_RADIUS = 13;
export const BALL_TRAIL_LENGTH = 10;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'NEON',
    short: 'NEO',
    color: '#ff2d95',
    glow: '#ff5db1',
    dark: '#7a0f4a',
    kit: '#ff2d95',
    trim: '#ffd7ef',
    goalX: COURT.x, // defends the left goal
    attackDir: 1,
  },
  away: {
    key: 'away',
    name: 'VOLT',
    short: 'VOL',
    color: '#00e5ff',
    glow: '#5df2ff',
    dark: '#0a4a5e',
    kit: '#00c8e0',
    trim: '#dcfbff',
    goalX: COURT.x + COURT.w, // defends the right goal
    attackDir: -1,
  },
};

// Formation spots (fractions of court w/h) for kickoff: keeper + 3 outfield.
export const FORMATION = {
  home: [
    { x: 0.06, y: 0.5, role: 'keeper' },
    { x: 0.3, y: 0.28, role: 'mid' },
    { x: 0.3, y: 0.72, role: 'mid' },
    { x: 0.42, y: 0.5, role: 'striker' },
  ],
  away: [
    { x: 0.94, y: 0.5, role: 'keeper' },
    { x: 0.7, y: 0.28, role: 'mid' },
    { x: 0.7, y: 0.72, role: 'mid' },
    { x: 0.58, y: 0.5, role: 'striker' },
  ],
};

export const PHYSICS = {
  ballFriction: 0.55, // velocity retained per second (exponential damp)
  ballStopSpeed: 6,
  wallRestitution: 0.74,
  playerSpeed: 265,
  dashSpeed: 430,
  dashTime: 0.16,
  dashCooldown: 1.1,
  shootSpeed: 620,
  shootChargeMax: 0.55, // seconds to full charge
  shootSpeedBonus: 260,
  passSpeed: 420,
  keeperSpeed: 300,
  aiSpeed: 245,
  dribbleDistance: 26,
  tackleDistance: 24,
  shootRange: 330,
  goalFreeze: 0.9,
};

export const COLORS = {
  bg: '#04050e',
  bgGlow: '#0b1030',
  court: '#0a1230',
  courtLine: '#2b3f9e',
  courtGlow: '#3d5bff',
  wall: '#8f7bff',
  centerText: '#eaf2ff',
  hint: '#9fb2e8',
  trail: 'rgba(255,255,255,0.55)',
};
