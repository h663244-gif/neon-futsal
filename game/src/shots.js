// Deterministic staged scenes for screenshots. Each shot builds an exact,
// hand-placed state (no simulation), so a headless capture is identical on
// every run. Shot names: start, play, action, end. The seed only nudges the
// idle drift of off-ball players, so seed 1 is the canonical set.

import { COURT, MATCH_SECONDS } from './config.js';
import { createWorld, resetKickoff } from './world.js';
import { makeRng } from './rng.js';

function place(world, teamKey, role, x, y) {
  const p = world.players.find((q) => q.team === teamKey && q.role === role);
  if (p) {
    p.x = x;
    p.y = y;
    p.homeX = x;
    p.homeY = y;
    p.vx = 0;
    p.vy = 0;
  }
  return p;
}

function fx(x) {
  return COURT.x + x * COURT.w;
}
function fy(y) {
  return COURT.y + y * COURT.h;
}

function drift(world, seed) {
  // Tiny seeded offsets for the supporting players, so captures vary
  // honestly with the seed without moving the staged action.
  const rng = makeRng(seed * 7919 + 13);
  for (const p of world.players) {
    if (p.role === 'mid') {
      p.x += rng.jitter(9);
      p.y += rng.jitter(9);
    }
  }
}

export function stageShot(name, seed = 1) {
  const world = createWorld(seed);

  if (name === 'start') {
    // Title cover over the kickoff formation.
    world.state = 'title';
    world.clock = MATCH_SECONDS;
    world.scoreHome = 0;
    world.scoreAway = 0;
    return world;
  }

  if (name === 'play') {
    // Live open play: NEON striker carrying the ball up the left lane,
    // VOLT pressing, clock running, score 0-0.
    world.state = 'playing';
    world.clock = 72;
    world.scoreHome = 0;
    world.scoreAway = 0;
    resetKickoff(world, null);
    place(world, 'home', 'keeper', fx(0.06), fy(0.5));
    place(world, 'home', 'striker', fx(0.44), fy(0.4));
    const mids = world.players.filter((p) => p.team === 'home' && p.role === 'mid');
    if (mids[0]) { mids[0].x = fx(0.3); mids[0].y = fy(0.25); }
    if (mids[1]) { mids[1].x = fx(0.34); mids[1].y = fy(0.68); }
    place(world, 'away', 'keeper', fx(0.94), fy(0.5));
    place(world, 'away', 'striker', fx(0.52), fy(0.46));
    const amids = world.players.filter((p) => p.team === 'away' && p.role === 'mid');
    if (amids[0]) { amids[0].x = fx(0.62); amids[0].y = fy(0.3); }
    if (amids[1]) { amids[1].x = fx(0.66); amids[1].y = fy(0.7); }
    const striker = world.players.find((p) => p.team === 'home' && p.role === 'striker');
    world.controlled = striker;
    world.ball.x = striker.x + 24;
    world.ball.y = striker.y + 6;
    world.ball.vx = 40;
    world.ball.vy = 8;
    world.ball.trail = [
      { x: world.ball.x - 34, y: world.ball.y - 8 },
      { x: world.ball.x - 22, y: world.ball.y - 5 },
      { x: world.ball.x - 10, y: world.ball.y - 2 },
    ];
    drift(world, seed);
    return world;
  }

  if (name === 'action') {
    // The shot: a charged NEON strike flying at the VOLT goal, keeper
    // diving, trail streaking, score 1-0, clock under a minute.
    world.state = 'playing';
    world.clock = 47;
    world.scoreHome = 1;
    world.scoreAway = 0;
    resetKickoff(world, null);
    place(world, 'home', 'keeper', fx(0.06), fy(0.5));
    place(world, 'home', 'striker', fx(0.68), fy(0.44));
    const mids = world.players.filter((p) => p.team === 'home' && p.role === 'mid');
    if (mids[0]) { mids[0].x = fx(0.55); mids[0].y = fy(0.24); }
    if (mids[1]) { mids[1].x = fx(0.58); mids[1].y = fy(0.72); }
    place(world, 'away', 'keeper', fx(0.9), fy(0.38));
    const keeper = world.players.find((p) => p.team === 'away' && p.role === 'keeper');
    if (keeper) keeper.dive = 0.2;
    place(world, 'away', 'striker', fx(0.6), fy(0.55));
    const amids = world.players.filter((p) => p.team === 'away' && p.role === 'mid');
    if (amids[0]) { amids[0].x = fx(0.72); amids[0].y = fy(0.3); }
    if (amids[1]) { amids[1].x = fx(0.76); amids[1].y = fy(0.66); }
    const striker = world.players.find((p) => p.team === 'home' && p.role === 'striker');
    world.controlled = striker;
    world.ball.x = fx(0.8);
    world.ball.y = fy(0.42);
    world.ball.vx = 620;
    world.ball.vy = -30;
    world.ball.trail = [];
    for (let i = 9; i >= 1; i--) {
      world.ball.trail.push({ x: world.ball.x - i * 18, y: world.ball.y + i * 1.2 });
    }
    drift(world, seed);
    return world;
  }

  if (name === 'end') {
    // Full time: the final whistle, 2-1, PLAY AGAIN on screen.
    world.state = 'fulltime';
    world.clock = 0;
    world.scoreHome = 2;
    world.scoreAway = 1;
    world.message = 'NEON WINS!';
    resetKickoff(world, null);
    place(world, 'home', 'striker', fx(0.44), fy(0.4));
    place(world, 'away', 'striker', fx(0.58), fy(0.58));
    world.ball.x = fx(0.5);
    world.ball.y = fy(0.5);
    world.ball.trail = [];
    return world;
  }

  // Unknown shot name: fall back to the title scene.
  world.state = 'title';
  return world;
}

export function listShots() {
  return ['start', 'play', 'action', 'end'];
}
