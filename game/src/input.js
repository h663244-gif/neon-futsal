// Keyboard + mouse input. Keys are tracked by code; the mouse position is
// kept in canvas coordinates (the canvas is fixed 1280x720 and letterboxed).
// Losing window focus clears held keys so a player never runs on alone.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    mouse: { x: 640, y: 360, down: false, clicked: false, released: false },
    shootPressed: false,
    passPressed: false,
    dashPressed: false,
    confirmPressed: false,
    pausePressed: false,
    anyKey: false,
  };

  const KEYMAP = {
    KeyW: 'up',
    ArrowUp: 'up',
    KeyS: 'down',
    ArrowDown: 'down',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
  };

  function onKeyDown(e) {
    input.anyKey = true;
    const dir = KEYMAP[e.code];
    if (dir) {
      keys.add(dir);
      e.preventDefault();
      return;
    }
    if (e.code === 'Space') {
      if (!e.repeat) input.shootPressed = true;
      e.preventDefault();
    } else if (e.code === 'KeyF' || e.code === 'KeyE') {
      if (!e.repeat) input.passPressed = true;
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!e.repeat) input.dashPressed = true;
    } else if (e.code === 'Enter') {
      if (!e.repeat) input.confirmPressed = true;
    } else if (e.code === 'KeyP') {
      if (!e.repeat) input.pausePressed = true;
    }
  }

  function onKeyUp(e) {
    const dir = KEYMAP[e.code];
    if (dir) keys.delete(dir);
  }

  function onBlur() {
    keys.clear();
    input.mouse.down = false;
  }

  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
  }

  function onMouseMove(e) {
    const p = toCanvas(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  }

  function onMouseDown(e) {
    const p = toCanvas(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    input.mouse.clicked = true;
    input.anyKey = true;
  }

  function onMouseUp(e) {
    const p = toCanvas(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = false;
    input.mouse.released = true;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  // Edge-triggered flags are consumed once per frame by the world update.
  input.consumeEdges = function consumeEdges() {
    const edges = {
      shoot: input.shootPressed,
      pass: input.passPressed,
      dash: input.dashPressed,
      confirm: input.confirmPressed || input.mouse.clicked,
      pause: input.pausePressed,
      released: input.mouse.released,
    };
    input.shootPressed = false;
    input.passPressed = false;
    input.dashPressed = false;
    input.confirmPressed = false;
    input.pausePressed = false;
    input.mouse.clicked = false;
    input.mouse.released = false;
    return edges;
  };

  input.axis = function axis() {
    let x = 0;
    let y = 0;
    if (keys.has('left')) x -= 1;
    if (keys.has('right')) x += 1;
    if (keys.has('up')) y -= 1;
    if (keys.has('down')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  };

  return input;
}
