// Meridian Ridge Run — keyboard and mouse. One file, one job: turn raw browser
// events into the stick, throttle and buttons the flight model reads.
export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  let lookDX = 0, lookDY = 0, wheel = 0;
  let dragging = false;

  const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

  function onKeyDown(e) {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (!down.has(e.code)) pressed.add(e.code);
    down.add(e.code);
  }
  function onKeyUp(e) { down.delete(e.code); }
  function onBlur() { down.clear(); dragging = false; }

  function onMouseDown(e) {
    if (e.button === 0) dragging = true;
  }
  function onMouseUp() { dragging = false; }
  function onMouseMove(e) {
    if (!dragging) return;
    lookDX += e.movementX || 0;
    lookDY += e.movementY || 0;
  }
  function onWheel(e) {
    e.preventDefault();
    wheel += e.deltaY;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  function axis() {
    const pitch = (down.has('ArrowUp') ? 1 : 0) - (down.has('ArrowDown') ? 1 : 0);
    const roll = (down.has('ArrowRight') || down.has('KeyD') ? 1 : 0)
      - (down.has('ArrowLeft') || down.has('KeyA') ? 1 : 0);
    const yaw = (down.has('KeyE') ? 1 : 0) - (down.has('KeyQ') ? 1 : 0);
    const throttle = (down.has('KeyW') ? 1 : 0) - (down.has('KeyS') ? 1 : 0);
    return { pitch, roll, yaw, throttle };
  }

  return {
    isDown(code) { return down.has(code); },
    wasPressed(code) { return pressed.has(code); },
    axis,
    get brakes() { return down.has('KeyB'); },
    consumeLook() { const r = { dx: lookDX, dy: lookDY }; lookDX = 0; lookDY = 0; return r; },
    consumeWheel() { const w = wheel; wheel = 0; return w; },
    endFrame() { pressed.clear(); },
  };
}
