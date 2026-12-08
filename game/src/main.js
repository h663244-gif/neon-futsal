// Neon Futsal boot: canvas setup, fixed-timestep loop, and screenshot mode.
// With ?shot=start|play|action|end the game renders one frozen, seeded
// frame and stops, so a headless capture is byte-stable. Otherwise it runs
// the live match. Frozen frames re-render once web fonts settle so the
// captured text never depends on font-load timing.

import { VIEW_W, VIEW_H } from './config.js';
import { createWorld, updateWorld } from './world.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const input = createInput(canvas);

if (shotName) {
  // Frozen staged frame: no loop, no time advance.
  const world = stageShot(shotName, seed);
  render(ctx, world, input);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => render(ctx, world, input));
  }
} else {
  const world = createWorld(seed);
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 120;

  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;
    acc += dt;
    while (acc >= STEP) {
      updateWorld(world, input, STEP);
      acc -= STEP;
    }
    render(ctx, world, input);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
