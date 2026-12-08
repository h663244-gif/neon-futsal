// Neon Futsal world: entities, physics, AI, match state machine.
// States: 'title' -> 'playing' -> 'goal' -> 'playing' ... -> 'fulltime'.
// The ball rebounds off the walls except through the two goal gaps; a goal
// counts the moment the ball's centre crosses the line inside the mouth,
// so a slow ball can never get stranded in the net channel.

import { COURT, MATCH_SECONDS, GOAL_PAUSE_SECONDS, BALL_RADIUS, PLAYER_RADIUS, TEAMS, FORMATION, PHYSICS } from './config.js';
import { makeRng } from './rng.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function makePlayer(team, role, x, y, number) {
  return {
    team: team.key,
    role,
    number,
    x,
    y,
    vx: 0,
    vy: 0,
    homeX: x,
    homeY: y,
    dash: 0,
    dashCd: 0,
    stun: 0,
    kickCd: 0,
    dive: 0,
    diveDir: 0,
  };
}

export function createWorld(seed = 1) {
  const rng = makeRng(seed);
  const world = {
    seed,
    rng,
    state: 'title',
    stateTime: 0,
    paused: false,
    clock: MATCH_SECONDS,
    scoreHome: 0,
    scoreAway: 0,
    goalScorer: null,
    lastTouch: null,
    message: '',
    messageTime: 0,
    ball: { x: 0, y: 0, vx: 0, vy: 0, trail: [] },
    players: [],
    controlled: null,
    possessor: null,
    charge: 0,
    charging: false,
    time: 0,
    goalFlash: 0,
  };

  resetKickoff(world, null);
  world.state = 'title';
  return world;
}

export function resetKickoff(world, concedingTeam) {
  const { x, y, w, h } = COURT;
  world.players = [];
  for (const key of ['home', 'away']) {
    const team = TEAMS[key];
    let num = 1;
    for (const spot of FORMATION[key]) {
      world.players.push(
        makePlayer(team, spot.role, x + spot.x * w, y + spot.y * h, num++),
      );
    }
  }
  // Ball at centre for the kickoff. The user always controls NEON (home),
  // whichever team conceded and restarts.
  world.ball.x = x + w / 2;
  world.ball.y = y + h / 2;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.trail = [];
  world.controlled = world.players.find(
    (p) => p.team === 'home' && p.role === 'striker',
  );
  world.possessor = null;
  world.charge = 0;
  world.charging = false;
  void concedingTeam;
}

function goalMouthY() {
  const { y, h, goalWidth } = COURT;
  return { top: y + h / 2 - goalWidth / 2, bottom: y + h / 2 + goalWidth / 2 };
}

function scoreGoal(world, teamKey) {
  if (teamKey === 'home') world.scoreHome += 1;
  else world.scoreAway += 1;
  world.goalScorer = teamKey;
  world.possessor = null;
  world.state = 'goal';
  world.stateTime = 0;
  world.goalFlash = 1;
  world.message = teamKey === 'home' ? 'NEON SCORES!' : 'VOLT SCORES!';
  world.messageTime = GOAL_PAUSE_SECONDS;
}

function nearestTeammate(world, player) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== player.team || p === player) continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function ballCarrier(world) {
  for (const p of world.players) {
    if (dist(p.x, p.y, world.ball.x, world.ball.y) <= PHYSICS.dribbleDistance + 4) {
      return p;
    }
  }
  return null;
}

function moveToward(p, tx, ty, speed, dt) {
  const d = dist(p.x, p.y, tx, ty);
  if (d < 1) return;
  const s = Math.min(speed, d / Math.max(dt, 0.0001));
  p.vx = ((tx - p.x) / d) * s;
  p.vy = ((ty - p.y) / d) * s;
}

function clampToCourt(p, radius) {
  const { x, y, w, h } = COURT;
  p.x = clamp(p.x, x + radius, x + w - radius);
  p.y = clamp(p.y, y + radius, y + h - radius);
}

function updateKeeper(world, p, dt) {
  const team = TEAMS[p.team];
  const gx = team.goalX + (p.team === 'home' ? 14 : -14);
  const { top, bottom } = goalMouthY();
  const ball = world.ball;

  // Distribution: a keeper holding the ball plays it out to the nearest
  // teammate after a beat instead of standing on it.
  if (world.possessor === p) {
    p.hold = (p.hold || 0) + dt;
    if (p.hold > 0.6) {
      const mate = world.players
        .filter((q) => q.team === p.team && q !== p)
        .reduce((a, b) => (dist(a.x, a.y, p.x, p.y) <= dist(b.x, b.y, p.x, p.y) ? a : b));
      if (mate) {
        const ang = Math.atan2(mate.y - p.y, mate.x - p.x);
        ball.vx = Math.cos(ang) * PHYSICS.passSpeed;
        ball.vy = Math.sin(ang) * PHYSICS.passSpeed;
        ball.x = p.x + Math.cos(ang) * (PLAYER_RADIUS + BALL_RADIUS + 2);
        ball.y = p.y + Math.sin(ang) * (PLAYER_RADIUS + BALL_RADIUS + 2);
        world.possessor = null;
        world.lastTouch = p;
      }
      p.hold = 0;
    }
  } else {
    p.hold = 0;
  }
  // Track the ball along the line, staying inside the mouth.
  const targetY = clamp(ball.y, top + 16, bottom - 16);
  const danger =
    Math.abs(ball.x - team.goalX) < 260 &&
    Math.sign(ball.vx) === (p.team === 'home' ? -1 : 1) &&
    Math.hypot(ball.vx, ball.vy) > 120;
  if (danger && p.dive === 0) {
    p.dive = 0.32;
    p.diveDir = Math.sign(ball.y - p.y) || 1;
  }
  if (p.dive > 0) {
    p.dive -= dt;
    // Dive toward the ball's line but never overshoot it: the keeper stops
    // on the ball's height instead of flying past it.
    const dy = ball.y - p.y;
    const step = PHYSICS.keeperSpeed * 1.7 * dt;
    p.y += Math.abs(dy) <= step ? dy : Math.sign(dy) * step;
    p.x = gx;
    p.y = clamp(p.y, top - 6, bottom + 6);
  } else if (Math.abs(ball.x - team.goalX) < 190 && Math.hypot(ball.vx, ball.vy) < 420) {
    // Rush: a slow or dribbled ball close to the goal is cut off — the
    // keeper steps out toward it instead of waiting on the line, so a
    // dribbler cannot simply walk around a stationary keeper.
    const out = p.team === 'home' ? 52 : -52;
    moveToward(p, gx + out, ball.y, PHYSICS.keeperSpeed * 1.15, dt);
    p.x = clamp(p.x, Math.min(gx, gx + out), Math.max(gx, gx + out));
    p.y = clamp(p.y, top - 30, bottom + 30);
  } else {
    moveToward(p, gx, targetY, PHYSICS.keeperSpeed, dt);
    p.x = gx;
    p.y = clamp(p.y, top - 6, bottom + 6);
  }
}

function updateAi(world, p, dt) {
  const team = TEAMS[p.team];
  const oppGoalX = p.team === 'home' ? COURT.x + COURT.w : COURT.x;
  const goalY = COURT.y + COURT.h / 2;
  const carrier = ballCarrier(world);
  const hasBall = carrier === p;
  const ball = world.ball;

  // A tackled player stands still until the stun wears off.
  if (p.stun > 0) {
    p.stun -= dt;
    p.vx = 0;
    p.vy = 0;
    return;
  }

  if (p.role === 'keeper') {
    updateKeeper(world, p, dt);
    return;
  }

  if (hasBall) {
    // Dribble toward the opponent goal; shoot in range.
    const dGoal = dist(p.x, p.y, oppGoalX, goalY);
    if (dGoal < PHYSICS.shootRange && p.kickCd <= 0) {
      const ang = Math.atan2(goalY - p.y, oppGoalX - p.x) + world.rng.range(-0.06, 0.06);
      ball.vx = Math.cos(ang) * PHYSICS.shootSpeed;
      ball.vy = Math.sin(ang) * PHYSICS.shootSpeed;
      ball.x = p.x + Math.cos(ang) * (PLAYER_RADIUS + BALL_RADIUS + 2);
      ball.y = p.y + Math.sin(ang) * (PLAYER_RADIUS + BALL_RADIUS + 2);
      p.kickCd = 0.5;
      world.lastTouch = p;
      world.possessor = null;
    } else {
      moveToward(p, oppGoalX, goalY, PHYSICS.aiSpeed, dt);
    }
    return;
  }

  const myTeamHasBall = carrier && carrier.team === p.team;
  if (myTeamHasBall) {
    // Support: take a lane ahead of the carrier, off the ball line.
    const laneY = p.role === 'striker' ? goalY + (p.number % 2 === 0 ? -120 : 120) : p.homeY;
    const tx = clamp(carrier.x + team.attackDir * 170, COURT.x + 40, COURT.x + COURT.w - 40);
    moveToward(p, tx, clamp(laneY, COURT.y + 30, COURT.y + COURT.h - 30), PHYSICS.aiSpeed * 0.85, dt);
    return;
  }

  // Opponent has the ball (or it is loose): closest outfielder presses.
  const mates = world.players.filter((q) => q.team === p.team && q.role !== 'keeper');
  const closest = mates.reduce((a, b) =>
    dist(a.x, a.y, ball.x, ball.y) <= dist(b.x, b.y, ball.x, ball.y) ? a : b,
  );
  if (closest === p) {
    moveToward(p, ball.x, ball.y, PHYSICS.aiSpeed, dt);
  } else {
    // Mark space between ball and own goal.
    const gx = team.goalX;
    const tx = (ball.x + gx) / 2;
    const ty = (ball.y + goalY) / 2;
    moveToward(p, tx, ty, PHYSICS.aiSpeed * 0.8, dt);
  }
}

function updateBall(world, dt) {
  const ball = world.ball;
  const { x, y, w, h, wall, goalDepth } = COURT;
  const { top, bottom } = goalMouthY();
  const inMouth = ball.y > top && ball.y < bottom;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Damping.
  const damp = Math.exp(-PHYSICS.ballFriction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < PHYSICS.ballStopSpeed) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Trail for the glow streak.
  ball.trail.push({ x: ball.x, y: ball.y });
  if (ball.trail.length > 10) ball.trail.shift();

  // Goal: the ball's centre crosses the line inside the mouth.
  if (inMouth && ball.x < x) {
    scoreGoal(world, 'away');
    return;
  }
  if (inMouth && ball.x > x + w) {
    scoreGoal(world, 'home');
    return;
  }

  // Walls: top/bottom always rebound; ends rebound outside the mouth.
  if (ball.y - BALL_RADIUS < y + wall) {
    ball.y = y + wall + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * PHYSICS.wallRestitution;
  } else if (ball.y + BALL_RADIUS > y + h - wall) {
    ball.y = y + h - wall - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * PHYSICS.wallRestitution;
  }
  if (!inMouth) {
    if (ball.x - BALL_RADIUS < x + wall) {
      ball.x = x + wall + BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * PHYSICS.wallRestitution;
    } else if (ball.x + BALL_RADIUS > x + w - wall) {
      ball.x = x + w - wall - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * PHYSICS.wallRestitution;
    }
  } else {
    // Inside the mouth channel the ball is already a goal once its centre
    // crosses the line (handled above); keep it from tunnelling deep.
    if (ball.x - BALL_RADIUS < x - goalDepth) ball.x = x - goalDepth + BALL_RADIUS;
    if (ball.x + BALL_RADIUS > x + w + goalDepth) ball.x = x + w + goalDepth - BALL_RADIUS;
  }
}

function collidePlayers(world, dt) {
  const ball = world.ball;
  for (const p of world.players) {
    // Player separation.
    for (const q of world.players) {
      if (q === p) continue;
      const d = dist(p.x, p.y, q.x, q.y);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const nx = (p.x - q.x) / d;
        const ny = (p.y - q.y) / d;
        p.x += nx * push;
        p.y += ny * push;
      }
    }
    clampToCourt(p, PLAYER_RADIUS + 2);

    // Ball contact: dribble (carry), tackle, or — for a stunned player —
    // a plain body block: the ball can never pass through a player, even
    // one who has just been dispossessed.
    const d = dist(p.x, p.y, ball.x, ball.y);
    const touch = PLAYER_RADIUS + BALL_RADIUS + 2;
    if (d < touch && d > 0) {
      const nx = (ball.x - p.x) / d;
      const ny = (ball.y - p.y) / d;
      if (p.stun > 0) {
        ball.x = p.x + nx * touch;
        ball.y = p.y + ny * touch;
        ball.vx *= 0.25;
        ball.vy *= 0.25;
        continue;
      }
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      const isPossessor = world.possessor === p;
      const looseBall = world.possessor === null && ballSpeed < 150;
      if ((isPossessor || looseBall) && ballSpeed < 300) {
        // Dribble: ball sticks just ahead of the possessor. Only the
        // possessor (or the first player to a loose, slow ball) sticks
        // it — a marking player chasing back cannot drag the ball into
        // their own goal by mere contact.
        if (world.possessor === null) world.possessor = p;
        ball.x = p.x + nx * touch;
        ball.y = p.y + ny * touch;
        ball.vx = p.vx * 0.9;
        ball.vy = p.vy * 0.9;
        world.lastTouch = p;
      } else {
        // Tackle / block: knock the ball loose away from the tackler and
        // stun the dispossessed carrier briefly so they cannot instantly
        // re-collect it and walk it in. A clearance that would fly into
        // the tackler's own goal is flipped upfield instead.
        const oldPossessor = world.possessor;
        world.possessor = null;
        let kx = nx * 260 + p.vx * 0.4;
        let ky = ny * 260 + p.vy * 0.4;
        const ownGoalX = TEAMS[p.team].goalX;
        const nearOwnGoal = Math.abs(ball.x - ownGoalX) < 220;
        const towardOwnGoal = Math.sign(kx) === Math.sign(ownGoalX - ball.x) && kx !== 0;
        if (nearOwnGoal && towardOwnGoal) {
          kx = -kx * 0.8;
          ky += (ball.y < COURT.y + COURT.h / 2 ? 1 : -1) * 120;
        }
        ball.x = p.x + nx * touch;
        ball.y = p.y + ny * touch;
        ball.vx = kx;
        ball.vy = ky;
        world.lastTouch = p;
        if (oldPossessor && oldPossessor !== p) {
          oldPossessor.stun = Math.max(oldPossessor.stun, 0.25);
        }
      }
    }
  }
  void dt;
}

function updateControlled(world, input, edges, dt) {
  const axis = input.axis();
  const aiming = { x: input.mouse.x, y: input.mouse.y };

  // Auto-switch control to the teammate nearest the ball when the home
  // team has it, or to the closest home outfielder when the ball is loose.
  const carrier = ballCarrier(world);
  if (carrier && carrier.team === 'home' && carrier !== world.controlled) {
    world.controlled = carrier;
  } else if (!carrier) {
    const mates = world.players.filter((q) => q.team === 'home' && q.role !== 'keeper');
    const closest = mates.reduce((a, b) =>
      dist(a.x, a.y, world.ball.x, world.ball.y) <= dist(b.x, b.y, world.ball.x, world.ball.y) ? a : b,
    );
    if (
      closest !== world.controlled &&
      dist(closest.x, closest.y, world.ball.x, world.ball.y) <
        dist(world.controlled.x, world.controlled.y, world.ball.x, world.ball.y) - 60
    ) {
      world.controlled = closest;
    }
  }

  const me = world.controlled;
  if (!me) return;
  if (me.stun > 0) {
    me.stun -= dt;
    me.vx = 0;
    me.vy = 0;
    return;
  }

  // Dash.
  if (me.dashCd > 0) me.dashCd -= dt;
  if (edges.dash && me.dashCd <= 0 && (axis.x !== 0 || axis.y !== 0)) {
    me.dash = PHYSICS.dashTime;
    me.dashCd = PHYSICS.dashCooldown;
  }
  let speed = PHYSICS.playerSpeed;
  if (me.dash > 0) {
    me.dash -= dt;
    speed = PHYSICS.dashSpeed;
  }
  me.vx = axis.x * speed;
  me.vy = axis.y * speed;

  // Charge a shot while holding the mouse; release (or Space) fires.
  const hasBall = ballCarrier(world) === me;
  if (input.mouse.down && hasBall) {
    world.charging = true;
    world.charge = Math.min(PHYSICS.shootChargeMax, world.charge + dt);
  } else if (world.charging && edges.released && hasBall) {
    fireShot(world, me, aiming);
  }
  if (edges.shoot && hasBall) {
    fireShot(world, me, aiming);
  }
  if (edges.pass && hasBall && me.kickCd <= 0) {
    const mate = nearestTeammate(world, me);
    if (mate) {
      const ang = Math.atan2(mate.y - me.y, mate.x - me.x);
      world.ball.vx = Math.cos(ang) * PHYSICS.passSpeed;
      world.ball.vy = Math.sin(ang) * PHYSICS.passSpeed;
      world.ball.x = me.x + Math.cos(ang) * (PLAYER_RADIUS + BALL_RADIUS + 2);
      world.ball.y = me.y + Math.sin(ang) * (PLAYER_RADIUS + BALL_RADIUS + 2);
      me.kickCd = 0.35;
      world.lastTouch = me;
      world.possessor = null;
    }
  }
  if (!hasBall) {
    world.charging = false;
    world.charge = 0;
  }
}

function fireShot(world, me, aiming) {
  const ball = world.ball;
  const ang = Math.atan2(aiming.y - me.y, aiming.x - me.x);
  const power =
    PHYSICS.shootSpeed + (world.charge / PHYSICS.shootChargeMax) * PHYSICS.shootSpeedBonus;
  ball.vx = Math.cos(ang) * power;
  ball.vy = Math.sin(ang) * power;
  ball.x = me.x + Math.cos(ang) * (PLAYER_RADIUS + BALL_RADIUS + 2);
  ball.y = me.y + Math.sin(ang) * (PLAYER_RADIUS + BALL_RADIUS + 2);
  me.kickCd = 0.45;
  world.lastTouch = me;
  world.possessor = null;
  world.charging = false;
  world.charge = 0;
}

export function updateWorld(world, input, dt) {
  const edges = input.consumeEdges();
  world.time += dt;

  if (edges.pause && (world.state === 'playing' || world.paused)) {
    world.paused = !world.paused;
  }
  if (world.paused) return;

  if (world.goalFlash > 0) world.goalFlash = Math.max(0, world.goalFlash - dt * 1.4);
  if (world.messageTime > 0) world.messageTime -= dt;

  if (world.state === 'title') {
    // Idle glow: ball rests at centre, players hold formation.
    if (edges.confirm) {
      world.state = 'playing';
      world.stateTime = 0;
      world.clock = MATCH_SECONDS;
    }
    return;
  }

  if (world.state === 'fulltime') {
    if (edges.confirm) {
      world.scoreHome = 0;
      world.scoreAway = 0;
      resetKickoff(world, null);
      world.state = 'playing';
      world.clock = MATCH_SECONDS;
    }
    return;
  }

  if (world.state === 'goal') {
    world.stateTime += dt;
    // Freeze the celebration, then kick off to the conceding team.
    if (world.stateTime >= GOAL_PAUSE_SECONDS) {
      const conceder = world.goalScorer === 'home' ? 'away' : 'home';
      resetKickoff(world, conceder);
      world.state = 'playing';
    }
    return;
  }

  // Playing.
  world.stateTime += dt;
  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    world.state = 'fulltime';
    world.stateTime = 0;
    world.message =
      world.scoreHome === world.scoreAway
        ? 'DRAW'
        : world.scoreHome > world.scoreAway
          ? 'NEON WINS!'
          : 'VOLT WINS!';
    world.messageTime = 999;
    return;
  }

  for (const p of world.players) {
    if (p.kickCd > 0) p.kickCd -= dt;
  }

  updateControlled(world, input, edges, dt);
  for (const p of world.players) {
    if (p === world.controlled) continue;
    updateAi(world, p, dt);
  }

  for (const p of world.players) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Keepers are clamped to their line inside updateKeeper; everyone else
    // stays inside the court here.
    clampToCourt(p, PLAYER_RADIUS + 2);
    p.vx = 0;
    p.vy = 0;
  }

  updateBall(world, dt);
  if (world.state === 'playing') collidePlayers(world, dt);
}
