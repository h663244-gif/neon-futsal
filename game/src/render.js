// Neon Futsal renderer: everything is drawn on one canvas — glowing court,
// walls, goals, players, ball trail, scoreboard, clock, and screen overlays.
// The clock turns amber under ten seconds so the end of the match reads
// clearly in screenshots and in play.

import { VIEW_W, VIEW_H, COURT, TEAMS, COLORS, PLAYER_RADIUS, BALL_RADIUS, BALL_TRAIL_LENGTH, PHYSICS } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function drawCourt(ctx, world) {
  const { x, y, w, h, wall, goalWidth } = COURT;
  const cy = y + h / 2;

  // Backdrop glow.
  const bg = ctx.createRadialGradient(640, 360, 80, 640, 360, 720);
  bg.addColorStop(0, COLORS.bgGlow);
  bg.addColorStop(1, COLORS.bg);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Court floor.
  ctx.save();
  ctx.shadowColor = COLORS.courtGlow;
  ctx.shadowBlur = 26;
  ctx.fillStyle = COLORS.court;
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  // Subtle floor grid dots.
  ctx.fillStyle = 'rgba(90,120,255,0.20)';
  for (let gx = x + 48; gx < x + w; gx += 48) {
    for (let gy = y + 48; gy < y + h; gy += 48) {
      ctx.fillRect(gx - 1, gy - 1, 2, 2);
    }
  }

  // Faint centre watermark, painted under the markings.
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NEON FUTSAL', x + w / 2, cy + 130);
  ctx.restore();

  // Line markings.
  ctx.save();
  ctx.strokeStyle = COLORS.courtLine;
  ctx.lineWidth = 3;
  ctx.shadowColor = COLORS.courtGlow;
  ctx.shadowBlur = 12;
  ctx.strokeRect(x + wall, y + wall, w - wall * 2, h - wall * 2);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + wall);
  ctx.lineTo(x + w / 2, y + h - wall);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, cy, 74, 0, Math.PI * 2);
  ctx.stroke();
  // Penalty arcs.
  ctx.beginPath();
  ctx.arc(x + wall + 110, cy, 66, -Math.PI / 3, Math.PI / 3);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w - wall - 110, cy, 66, Math.PI - Math.PI / 3, Math.PI + Math.PI / 3);
  ctx.stroke();
  ctx.restore();

  // Goals: glowing mouths with net hatching.
  for (const key of ['home', 'away']) {
    const team = TEAMS[key];
    const gx = key === 'home' ? x - COURT.goalDepth : x + w;
    const top = cy - goalWidth / 2;
    ctx.save();
    ctx.shadowColor = team.glow;
    ctx.shadowBlur = 18;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(gx, top, COURT.goalDepth, goalWidth);
    ctx.strokeStyle = team.color;
    ctx.lineWidth = 4;
    ctx.strokeRect(gx, top, COURT.goalDepth, goalWidth);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let ny = top + 11; ny < top + goalWidth; ny += 11) {
      ctx.beginPath();
      ctx.moveTo(gx, ny);
      ctx.lineTo(gx + COURT.goalDepth, ny);
      ctx.stroke();
    }
  }

  // Walls: bright rails, broken at the goal mouths.
  const top = cy - goalWidth / 2;
  const bottom = cy + goalWidth / 2;
  ctx.save();
  ctx.shadowColor = COLORS.wall;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = COLORS.wall;
  ctx.lineWidth = wall;
  ctx.beginPath();
  ctx.moveTo(x, y + wall / 2);
  ctx.lineTo(x + w, y + wall / 2);
  ctx.moveTo(x, y + h - wall / 2);
  ctx.lineTo(x + w, y + h - wall / 2);
  ctx.moveTo(x + wall / 2, y);
  ctx.lineTo(x + wall / 2, top);
  ctx.moveTo(x + wall / 2, bottom);
  ctx.lineTo(x + wall / 2, y + h);
  ctx.moveTo(x + w - wall / 2, y);
  ctx.lineTo(x + w - wall / 2, top);
  ctx.moveTo(x + w - wall / 2, bottom);
  ctx.lineTo(x + w - wall / 2, y + h);
  ctx.stroke();
  ctx.restore();

  if (world.goalFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${(world.goalFlash * 0.22).toFixed(3)})`;
    ctx.fillRect(x, y, w, h);
  }
}

function drawPlayer(ctx, p, isControlled) {
  const team = TEAMS[p.team];
  ctx.save();
  // Glow disc.
  ctx.shadowColor = team.glow;
  ctx.shadowBlur = isControlled ? 26 : 16;
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Dark ring + number.
  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_RADIUS - 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 0.5);
  ctx.restore();

  // Keeper gloves: small bright cuffs.
  if (p.role === 'keeper') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(p.x - 11, p.y - 3, 5, 6);
    ctx.fillRect(p.x + 6, p.y - 3, 5, 6);
  }

  if (isControlled) {
    // Control ring + aim tick.
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawBall(ctx, ball) {
  // Motion trail, newest last so the head stays brightest.
  const trail = ball.trail.slice(-BALL_TRAIL_LENGTH);
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i];
    const frac = i / Math.max(1, trail.length);
    const a = frac * 0.35;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_RADIUS * (0.4 + 0.6 * frac), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#1b1b2e';
  ctx.beginPath();
  ctx.arc(ball.x - 2, ball.y - 2, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, world) {
  const cx = VIEW_W / 2;
  const bw = 430;
  const bh = 56;
  const bx = cx - bw / 2;
  const by = 16;

  ctx.save();
  ctx.fillStyle = 'rgba(4,6,20,0.78)';
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,140,255,0.5)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Team pills.
  for (const [key, dx] of [['home', -1], ['away', 1]]) {
    const team = TEAMS[key];
    const px = cx + dx * 138;
    ctx.fillStyle = team.color;
    roundRect(ctx, px - 52, by + 10, 104, 36, 18);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(team.name, px, by + 29);
  }
  // Score.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`${world.scoreHome}  :  ${world.scoreAway}`, cx, by + 26);
  // Clock under the board; amber under ten seconds.
  const lowTime = world.state === 'playing' && world.clock <= 10;
  ctx.fillStyle = lowTime ? '#ffd54a' : '#eaf2ff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  const label = world.state === 'fulltime' ? '0:00' : fmtClock(world.clock);
  ctx.fillText(`\u23F1 ${label}`, cx, by + bh + 20);
  ctx.restore();
}

function drawHints(ctx, world, input) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.hint;
  ctx.font = '15px system-ui, sans-serif';
  let hint = 'WASD / Arrows move  ·  Mouse aims  ·  Space / Click shoots (hold to charge)  ·  F pass  ·  Shift dash  ·  P pause';
  if (world.state === 'playing' && world.charging) {
    hint = 'CHARGING SHOT — release to fire!';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
  }
  ctx.fillText(hint, VIEW_W / 2, VIEW_H - 16);
  ctx.restore();

  // Charge bar above the controlled player.
  if (world.state === 'playing' && world.charging && world.controlled) {
    const p = world.controlled;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(p.x - 26, p.y - 30, 52, 7);
    ctx.fillStyle = '#ffd54a';
    ctx.fillRect(p.x - 26, p.y - 30, 52 * (world.charge / PHYSICS.shootChargeMax), 7);
    ctx.restore();
  }
  void input;
}

function drawOverlay(ctx, world) {
  if (world.state === 'title') {
    ctx.fillStyle = 'rgba(3,4,14,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ff2d95';
    ctx.shadowBlur = 34;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('NEON FUTSAL', VIEW_W / 2, 258);
    ctx.shadowColor = '#00e5ff';
    ctx.shadowBlur = 22;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = '#cfe9ff';
    ctx.fillText('4-A-SIDE  ·  WALLS LIVE  ·  90 SECONDS  ·  FIRST TO THE FINAL WHISTLE', VIEW_W / 2, 322);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO KICK OFF', VIEW_W / 2, 420);
    ctx.fillStyle = COLORS.hint;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('NEON (you) vs VOLT  —  move with WASD / arrows, aim with the mouse, Space or click to shoot', VIEW_W / 2, 462);
    ctx.restore();
    return;
  }

  if (world.state === 'goal') {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(world.message, VIEW_W / 2, 240);
    ctx.restore();
    return;
  }

  if (world.state === 'fulltime') {
    ctx.fillStyle = 'rgba(3,4,14,0.66)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#8f7bff';
    ctx.shadowBlur = 32;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillText('FULL TIME', VIEW_W / 2, 248);
    ctx.shadowBlur = 0;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(`NEON ${world.scoreHome} — ${world.scoreAway} VOLT`, VIEW_W / 2, 322);
    ctx.fillStyle = '#eaf2ff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(world.message, VIEW_W / 2, 372);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('▶  PLAY AGAIN  (Enter / Click)', VIEW_W / 2, 440);
    ctx.restore();
    return;
  }

  if (world.paused) {
    ctx.fillStyle = 'rgba(3,4,14,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.restore();
  }
}

export function render(ctx, world, input) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawCourt(ctx, world);

  // Aim line for the controlled player while playing.
  if (world.state === 'playing' && world.controlled && input) {
    const p = world.controlled;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(input.mouse.x, input.mouse.y);
    ctx.stroke();
    ctx.restore();
  }

  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, p === world.controlled);
  drawBall(ctx, world.ball);

  drawScoreboard(ctx, world);
  drawHints(ctx, world, input);
  drawOverlay(ctx, world);
}
