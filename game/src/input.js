// Keyboard and mouse input. Held keys feed the flight model each frame;
// discrete presses are queued as named actions for the state machine.

export function createInput(canvas) {
  const held = new Set();
  const actions = [];
  const mouse = { down: false, startX: 0, startY: 0, dx: 0, dy: 0 };

  const KEY_ACTIONS = {
    Digit1: 'sortie1', Digit2: 'sortie2', Digit3: 'sortie3',
    KeyP: 'pause', KeyR: 'restart', KeyM: 'mute',
    Space: 'drop', Enter: 'confirm', Escape: 'pause',
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat && KEY_ACTIONS[e.code]) actions.push(KEY_ACTIONS[e.code]);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (e) => {
    mouse.down = true;
    mouse.startX = e.clientX;
    mouse.startY = e.clientY;
    mouse.dx = 0;
    mouse.dy = 0;
    actions.push('gesture');
  });
  window.addEventListener('pointermove', (e) => {
    if (!mouse.down) return;
    mouse.dx = e.clientX - mouse.startX;
    mouse.dy = e.clientY - mouse.startY;
  });
  window.addEventListener('pointerup', () => { mouse.down = false; mouse.dx = 0; mouse.dy = 0; });

  const any = (...codes) => codes.some((c) => held.has(c));
  const clamp = (v) => Math.max(-1, Math.min(1, v));

  return {
    // Continuous flight ask for this frame: pitch, roll, throttleDelta.
    flightAsk() {
      let pitch = 0;
      let roll = 0;
      if (any('ArrowUp', 'KeyW')) pitch += 1;    // nose up
      if (any('ArrowDown', 'KeyS')) pitch -= 1;  // nose down
      if (any('ArrowLeft', 'KeyA')) roll -= 1;
      if (any('ArrowRight', 'KeyD')) roll += 1;
      if (mouse.down) {
        roll += clamp(mouse.dx / 130);
        pitch += clamp(-mouse.dy / 130);
      }
      let throttleDelta = 0;
      if (any('ShiftLeft', 'ShiftRight')) throttleDelta += 1;
      if (any('ControlLeft', 'ControlRight')) throttleDelta -= 1;
      return { pitch: clamp(pitch), roll: clamp(roll), throttleDelta };
    },
    // Drain queued one-shot actions (sortie select, pause, drop, ...).
    takeActions() {
      const out = actions.slice();
      actions.length = 0;
      return out;
    },
  };
}
