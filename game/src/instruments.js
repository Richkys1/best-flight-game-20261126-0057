// Meridian Ridge Run — the instruments. One file, one job: the lit 2D HUD
// (attitude, tapes, compass, fuel, minimap, messages) drawn over the 3D view.
import { LAKE, PLANE, RING_COURSE, RUNWAY, TOWN, VILLAGES, WORLD } from './config.js';
import { clamp, radToDeg } from './random.js';
import { feet, knots } from './physics.js';

const AMBER = '#ffc46e';
const CYAN = '#9fe8ff';
const PANEL = 'rgba(8, 16, 30, 0.72)';
const PANEL_EDGE = 'rgba(255, 196, 110, 0.45)';

export function createHUD(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1280, H = 720, dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  function panel(x, y, w, h, r = 8) {
    ctx.fillStyle = PANEL;
    ctx.strokeStyle = PANEL_EDGE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();
  }
  function text(s, x, y, font, color, align = 'left') {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  }
  function mono(px, weight = 600) { return `${weight} ${px}px ui-monospace, Menlo, Consolas, monospace`; }
  function sans(px, weight = 600) { return `${weight} ${px}px system-ui, sans-serif`; }

  function drawAttitude(cx, cy, r, plane) {
    panel(cx - r - 14, cy - r - 14, (r + 14) * 2, (r + 14) * 2, 12);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-plane.bank);
    const pitchPx = clamp(plane.pitch, -0.6, 0.6) * r * 1.6;
    ctx.translate(0, pitchPx);
    ctx.fillStyle = '#2a5a8a';
    ctx.fillRect(-r * 2, -r * 2, r * 4, r * 2);
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(-r * 2, 0, r * 4, r * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r * 2, 0); ctx.lineTo(r * 2, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (const deg of [-30, -20, -10, 10, 20, 30]) {
      const y = -deg * (Math.PI / 180) * r * 1.6;
      const w = deg % 20 === 0 ? 34 : 20;
      ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.restore();
    // Fixed aircraft symbol.
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 8, cy); ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 26, cy);
    ctx.moveTo(cx, cy - 4); ctx.lineTo(cx, cy + 6);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    text('ATT', cx, cy + r + 24, sans(10), '#8fa8c4', 'center');
  }

  function drawTape(x, y, w, h, value, step, unit, format, color) {
    panel(x, y, w, h, 8);
    const cy = y + h / 2;
    const pxPerUnit = h / (step * 8);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const top = value + step * 4, bottom = value - step * 4;
    for (let v = Math.floor(bottom / step) * step; v <= top; v += step) {
      const vy = cy - (v - value) * pxPerUnit;
      const major = v % (step * 5) === 0;
      ctx.strokeStyle = major ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(x + w - 12, vy); ctx.lineTo(x + w - 2, vy); ctx.stroke();
      if (major) text(String(Math.round(v)), x + w - 16, vy, mono(11), '#dfe9f5', 'right');
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(255, 196, 110, 0.9)';
    ctx.beginPath();
    ctx.moveTo(x + w - 2, cy - 7); ctx.lineTo(x + w - 2, cy + 7); ctx.lineTo(x + w - 12, cy); ctx.closePath();
    ctx.fill();
    panel(x - 4, cy - 16, w + 8, 32, 6);
    text(format(value), x + w / 2, cy, mono(15), color, 'center');
    text(unit, x + w / 2, y + h + 12, sans(10), '#8fa8c4', 'center');
  }

  function drawCompass(cx, y, w, plane) {
    panel(cx - w / 2, y, w, 44, 8);
    const hdg = ((radToDeg(plane.heading) % 360) + 360) % 360;
    const pxPerDeg = w / 120;
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - w / 2, y, w, 44); ctx.clip();
    for (let d = Math.floor((hdg - 60) / 15) * 15; d <= hdg + 60; d += 15) {
      const dd = ((d % 360) + 360) % 360;
      let off = d - hdg;
      if (off > 180) off -= 360;
      if (off < -180) off += 360;
      const x = cx + off * pxPerDeg;
      const major = dd % 45 === 0;
      ctx.strokeStyle = major ? '#fff' : 'rgba(255,255,255,0.4)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x, y + (major ? 22 : 16)); ctx.stroke();
      const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[dd];
      if (label) text(label, x, y + 33, mono(12), major ? AMBER : '#cfe3f5', 'center');
    }
    ctx.restore();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(cx - 6, y + 2); ctx.lineTo(cx + 6, y + 2); ctx.lineTo(cx, y + 10); ctx.closePath();
    ctx.fill();
    text(`${String(Math.round(hdg)).padStart(3, '0')}°`, cx, y + 56, mono(13), CYAN, 'center');
  }

  function drawBars(x, y, plane) {
    const w = 190;
    panel(x, y, w, 96, 10);
    const row = (label, frac, color, yy) => {
      text(label, x + 12, yy, sans(11), '#cfe3f5');
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 64, yy - 6, w - 76, 12);
      ctx.fillStyle = color;
      ctx.fillRect(x + 64, yy - 6, (w - 76) * clamp(frac, 0, 1), 12);
    };
    row('THR', plane.throttle, AMBER, y + 20);
    row('FUEL', plane.fuel / PLANE.fuelCapacity, plane.fuel < 20 ? '#ff5a4d' : '#7dd87a', y + 44);
    row('HULL', 1 - plane.damage / PLANE.maxDamage, plane.damage > 60 ? '#ff5a4d' : '#7dd87a', y + 68);
    text(`${plane.flaps ? 'FLAPS' : 'CLEAN'} · ${plane.gearDown ? 'GEAR DOWN' : 'GEAR UP'}`, x + 12, y + 88, mono(10), '#8fa8c4');
  }

  function drawMinimap(x, y, size, plane, mission) {
    panel(x, y, size, size, 10);
    const s = size / (WORLD.size + 160);
    const px = (wx) => x + size / 2 + wx * s;
    const py = (wz) => y + size / 2 + wz * s;
    ctx.strokeStyle = 'rgba(126, 180, 220, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px(-980), py(-1180));
    for (const [rx, rz] of [[-820, -980], [-700, -820], [-640, -640], [-520, -560], [-480, -520], [-380, -380], [-300, -180], [-260, 60], [-180, 300], [-60, 560], [80, 820], [220, 1060], [340, 1240]]) ctx.lineTo(px(rx), py(rz));
    ctx.stroke();
    ctx.fillStyle = 'rgba(126, 180, 220, 0.7)';
    ctx.beginPath(); ctx.arc(px(LAKE.x), py(LAKE.z), Math.max(3, LAKE.r * s), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2f2e8';
    ctx.fillRect(px(RUNWAY.x) - 2, py(RUNWAY.z - RUNWAY.length / 2), 4, RUNWAY.length * s);
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(px(TOWN.x), py(TOWN.z), 3, 0, Math.PI * 2); ctx.fill();
    for (const v of VILLAGES) {
      ctx.fillStyle = CYAN;
      ctx.beginPath(); ctx.arc(px(v.x), py(v.z), 3, 0, Math.PI * 2); ctx.fill();
    }
    for (const r of RING_COURSE) {
      ctx.strokeStyle = 'rgba(255, 179, 71, 0.8)';
      ctx.beginPath(); ctx.arc(px(r.x), py(r.z), 3.5, 0, Math.PI * 2); ctx.stroke();
    }
    // The plane, clamped inside the panel.
    ctx.save();
    ctx.translate(
      Math.min(Math.max(px(plane.pos.x), x + 8), x + size - 8),
      Math.min(Math.max(py(plane.pos.z), y + 8), y + size - 8),
    );
    ctx.rotate(Math.PI - plane.heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6); ctx.closePath();
    ctx.fill();
    ctx.restore();
    text('N', x + size / 2, y - 8, mono(11), '#8fa8c4', 'center');
  }

  function draw(plane, mission, messages, opts = {}) {
    ctx.clearRect(0, 0, W, H);
    const hdg = plane.heading;
    void hdg;
    // Mission panel, top left.
    panel(16, 16, 300, 118, 10);
    text(mission.name || 'Meridian Ridge Run', 28, 34, sans(13), AMBER);
    let oy = 56;
    for (const o of mission.objectives) {
      text(`${o.done ? '✓' : '○'} ${o.text}`, 28, oy, sans(12), o.done ? '#7dd87a' : '#e8eef5');
      oy += 18;
    }
    text(`SCORE ${mission.score}   TIME ${Math.floor(mission.time / 60)}:${String(Math.floor(mission.time % 60)).padStart(2, '0')}`, 28, 122, mono(12), CYAN);

    // Compass, top centre.
    drawCompass(W / 2, 16, 430, plane);

    // Messages, under the compass. Long ones wrap inside the panel.
    const wrap = (s, max) => {
      const words = s.split(' ');
      const lines = [''];
      for (const w of words) {
        if ((lines[lines.length - 1] + ' ' + w).trim().length > max) lines.push(w);
        else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + w).trim();
      }
      return lines;
    };
    let my = 92;
    for (const m of messages.slice(-3)) {
      const age = opts.time - m.t;
      const alpha = clamp(1.4 - age / 5, 0, 1);
      if (alpha <= 0) continue;
      const lines = wrap(m.text, 62);
      const ph = 12 + lines.length * 18;
      ctx.globalAlpha = alpha;
      panel(W / 2 - 260, my, 520, ph, 8);
      lines.forEach((ln, i) => text(ln, W / 2, my + 12 + i * 18 + 9, sans(13), '#f3ead8', 'center'));
      ctx.globalAlpha = 1;
      my += ph + 6;
    }

    // Tapes.
    drawTape(16, 150, 92, 260, knots(plane.speed), 10, 'KT', (v) => String(Math.round(v)), CYAN);
    drawTape(W - 108, 150, 92, 260, feet(plane.pos.y), 100, 'FT', (v) => String(Math.round(v)), CYAN);
    // VSI under the altimeter.
    panel(W - 108, 424, 92, 52, 8);
    text('VSI', W - 62, 438, sans(10), '#8fa8c4', 'center');
    const vs = plane.vspeed * 196.85;
    text(`${vs >= 0 ? '+' : ''}${Math.round(vs)}`, W - 62, 458, mono(13), Math.abs(vs) > 800 ? '#ff5a4d' : '#dfe9f5', 'center');

    // Attitude + bars, bottom left.
    drawAttitude(120, H - 110, 62, plane);
    drawBars(210, H - 158, plane);

    // Minimap, bottom right.
    drawMinimap(W - 216, H - 216, 200, plane, mission);

    // Warnings, centre.
    const warns = [];
    const stallSpeed = plane.flaps ? PLANE.stallSpeedFlaps : PLANE.stallSpeed;
    if (!plane.onGround && plane.speed < stallSpeed) warns.push('STALL');
    if (plane.fuel < 20 && plane.fuel > 0) warns.push('LOW FUEL');
    if (plane.fuel <= 0) warns.push('FUEL EMPTY — GLIDING');
    if (plane.damage > 60) warns.push('HULL DAMAGE');
    if (warns.length) {
      const blink = Math.floor(opts.time * 2.4) % 2 === 0;
      if (blink) text(warns.join('  ·  '), W / 2, H * 0.32, mono(22), '#ff5a4d', 'center');
    }
    // Camera + sound chips, bottom centre.
    text(`CAM ${opts.camera || 'chase'} · ${opts.muted ? 'MUTED' : 'SOUND ON'} · P pause · R restart`, W / 2, H - 14, sans(11), 'rgba(207,227,245,0.75)', 'center');
  }

  return { draw, resize };
}
