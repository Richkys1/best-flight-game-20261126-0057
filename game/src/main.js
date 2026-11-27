// Meridian Ridge Run — the game itself. One file, one job: boot everything,
// run the loop, and move between menu, briefing, flight, crash and debrief.
import * as THREE from 'three';
import { MISSIONS, RUNWAY, WORLD } from './config.js';
import { buildTerrain } from './terrain.js';
import { buildAircraft, updateAircraft } from './aircraft.js';
import { createFlightState, stepFlight } from './physics.js';
import { createSky } from './weather.js';
import { createHUD } from './instruments.js';
import { MissionRunner } from './missions.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createChaseCamera } from './camera.js';
import { readShotQuery } from './shots.js';

const sceneCanvas = document.getElementById('scene');
const hudCanvas = document.getElementById('hud');
const menuEl = document.getElementById('menu');
const menuCard = document.getElementById('menuCard');
const statusEl = document.getElementById('status');

const renderer = new THREE.WebGLRenderer({ canvas: sceneCanvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b5d9);
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 6000);

const terrain = buildTerrain(scene, WORLD.seed);
const sky = createSky(scene);
const aircraft = buildAircraft();
scene.add(aircraft.group);
let plane = createFlightState();
const missions = new MissionRunner(scene, terrain.heightAt);
const hud = createHUD(hudCanvas);
const input = createInput(sceneCanvas);
const audio = createAudio();
const chase = createChaseCamera(camera);

let phase = 'menu'; // menu | briefing | flying | paused | crashed | complete
let missionIndex = 0;
let clock = 0;
let frozen = false;
let completedSorties = new Set(JSON.parse(localStorage.getItem('mrr-done') || '[]'));
let campaignScore = 0;
let bestCampaign = Number(localStorage.getItem('mrr-best') || 0);
const messages = [];
let completeShown = false;

function pushMessage(text) {
  messages.push({ text, t: clock });
  if (messages.length > 5) messages.shift();
  statusEl.textContent = text;
}

function showMenu(html) {
  menuCard.innerHTML = html;
  menuEl.hidden = false;
}
function hideMenu() { menuEl.hidden = true; }

function controlsLine() {
  return '<p class="keys">W/S throttle &nbsp;·&nbsp; Arrow keys fly &nbsp;·&nbsp; Q/E rudder &nbsp;·&nbsp; F flaps &nbsp;·&nbsp; G gear &nbsp;·&nbsp; B brakes &nbsp;·&nbsp; Space drop a crate &nbsp;·&nbsp; C camera &nbsp;·&nbsp; P pause &nbsp;·&nbsp; M sound</p>';
}

function showTitle() {
  phase = 'menu';
  const done = [...completedSorties].map((i) => MISSIONS[i].name).join(', ') || 'none yet';
  showMenu(`
    <h1>MERIDIAN RIDGE RUN</h1>
    <h2>A bush-plane courier game</h2>
    <p>You fly the Kestrel-4, a little prop plane running the mail over Meridian Vale — a river valley with a lake, a town and three mountain villages, ringed by high peaks.</p>
    <p>Three sorties: thread the dawn rings, drop crates on the villages, and land the night mail with the runway lights on. Mind the fuel, mind the stall, and grease the landing.</p>
    ${controlsLine()}
    ${MISSIONS.map((m, i) => `<button data-sortie="${i}" style="display:block;width:100%;margin-top:8px;text-align:left">Fly — ${m.name}${completedSorties.has(i) ? ' ✓' : ''}</button>`).join('')}
    <p class="fine">Best campaign score: ${bestCampaign} · Sorties flown home: ${done}</p>
  `);
  menuCard.querySelectorAll('[data-sortie]').forEach((b) => {
    b.addEventListener('click', () => { audio.ensure(); audio.click(); startSortie(Number(b.dataset.sortie)); });
  });
}

function startSortie(index) {
  missionIndex = index;
  const def = MISSIONS[index];
  plane = createFlightState();
  missions.startMission(def);
  sky.setTimeOfDay(def.timeOfDay);
  chase.setMode('chase');
  completeShown = false;
  campaignScore = 0;
  phase = 'briefing';
  showMenu(`
    <h1>${def.name}</h1>
    <h2>Meridian Field · ${def.timeOfDay}</h2>
    <p>${def.briefing}</p>
    ${controlsLine()}
    <button id="takeoffBtn">Take off</button>
    <button id="backBtn" style="background:#2a3a55;color:#dfe9f5;margin-left:8px">Back</button>
    <p class="fine">Par time ${Math.floor(def.parSeconds / 60)}:${String(def.parSeconds % 60).padStart(2, '0')} · Fuel ${plane.fuel} L · Full throttle, gentle pull at 55 kt and she flies herself off the strip.</p>
  `);
  document.getElementById('takeoffBtn').addEventListener('click', () => { audio.ensure(); audio.click(); beginFlight(); });
  document.getElementById('backBtn').addEventListener('click', () => { audio.click(); showTitle(); });
}

function beginFlight() {
  phase = 'flying';
  hideMenu();
  pushMessage(`${MISSIONS[missionIndex].name} — throttle up and fly.`);
}

function showCrash() {
  phase = 'crashed';
  const ms = missions.getState();
  audio.crash();
  showMenu(`
    <h1>The Kestrel is down</h1>
    <h2>${plane.fuel <= 0 ? 'Out of fuel' : plane.damage >= 100 ? 'Airframe lost' : 'Down in the valley'}</h2>
    <p>You scored ${ms.score} on this sortie. The valley keeps the plane — the pilot walks home and the Kestrel-4 gets rebuilt.</p>
    <button id="retryBtn">Fly it again</button>
    <button id="menuBtn" style="background:#2a3a55;color:#dfe9f5;margin-left:8px">Menu</button>
  `);
  document.getElementById('retryBtn').addEventListener('click', () => { audio.click(); startSortie(missionIndex); });
  document.getElementById('menuBtn').addEventListener('click', () => { audio.click(); showTitle(); });
}

function showDebrief() {
  phase = 'complete';
  const ms = missions.getState();
  campaignScore += ms.score;
  completedSorties.add(missionIndex);
  localStorage.setItem('mrr-done', JSON.stringify([...completedSorties]));
  const last = missionIndex === MISSIONS.length - 1;
  if (last) {
    bestCampaign = Math.max(bestCampaign, campaignScore);
    localStorage.setItem('mrr-best', String(bestCampaign));
  }
  audio.fanfare();
  showMenu(`
    <h1>Sortie complete</h1>
    <h2>${MISSIONS[missionIndex].name}</h2>
    <p>Score <b>${ms.score}</b> — rings and drops, a landing worth ${ms.complete ? 'its weight' : '—'}, time and fuel bonuses included. Campaign total so far: <b>${campaignScore}</b>${last ? ` · best ${bestCampaign}` : ''}.</p>
    ${last
      ? '<p>The mail is through, the villages are fed and the Kestrel is home. That is the whole campaign — thank you for flying Meridian Vale.</p><button id="againBtn">Fly the campaign again</button>'
      : '<button id="nextBtn">Next sortie</button>'}
    <button id="menuBtn2" style="background:#2a3a55;color:#dfe9f5;margin-left:8px">Menu</button>
  `);
  const next = document.getElementById('nextBtn');
  if (next) next.addEventListener('click', () => { audio.click(); startSortie(missionIndex + 1); });
  const again = document.getElementById('againBtn');
  if (again) again.addEventListener('click', () => { audio.click(); completedSorties = new Set(); localStorage.setItem('mrr-done', '[]'); startSortie(0); });
  document.getElementById('menuBtn2').addEventListener('click', () => { audio.click(); showTitle(); });
}

// --- Keys that act once per press ---
function handlePressedKeys() {
  if (input.wasPressed('KeyM')) { audio.setMuted(!audio.muted); pushMessage(audio.muted ? 'Sound off.' : 'Sound on.'); }
  if (phase !== 'flying') return;
  if (input.wasPressed('KeyF')) {
    plane.flaps = !plane.flaps;
    pushMessage(plane.flaps ? 'Flaps down — slower stall, more drag.' : 'Flaps up.');
    audio.click();
  }
  if (input.wasPressed('KeyG')) {
    plane.gearDown = !plane.gearDown;
    pushMessage(plane.gearDown ? 'Gear down.' : 'Gear up.');
    audio.click();
  }
  if (input.wasPressed('KeyC')) {
    const mode = chase.cycleMode();
    pushMessage(`Camera: ${mode}.`);
  }
  if (input.wasPressed('KeyP')) {
    phase = 'paused';
    showMenu(`<h1>Paused</h1><p>Score ${missions.getState().score} · ${MISSIONS[missionIndex].name}</p><button id="resumeBtn">Keep flying</button>`);
    document.getElementById('resumeBtn').addEventListener('click', () => { audio.click(); phase = 'flying'; hideMenu(); });
  }
  if (input.wasPressed('Space')) {
    if (missions.dropCrate(plane)) { pushMessage('Crate away — watch it fall.'); audio.thud(); }
    else if (missions.getState().cratesLeft <= 0) pushMessage('No crates left on this sortie.');
    else pushMessage('Drop only while flying.');
  }
  if (input.wasPressed('KeyR')) startSortie(missionIndex);
}

function handleMissionEvents() {
  for (const e of missions.drainEvents()) {
    if (e.type === 'message') pushMessage(e.text);
    else if (e.type === 'ring') { pushMessage(`Ring ${e.n} of ${e.total} — 250 points.`); audio.chime(); }
    else if (e.type === 'drop') pushMessage('Crate away.');
    else if (e.type === 'drop-scored') { pushMessage(e.bullseye ? `Bullseye — ${e.d} m from the mark, 400 points.` : `Crate down ${e.d} m off — 200 points.`); audio.chime(); }
    else if (e.type === 'drop-missed') pushMessage('Crate missed the zone — no points.');
    else if (e.type === 'complete') {
      pushMessage(`Sortie complete — ${e.score} points. Landing ${e.vs} m/s.`);
      if (!completeShown) { completeShown = true; showDebrief(); }
    }
  }
}

// --- The loop ---
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  clock += dt;

  if (phase === 'flying' && !frozen) {
    handlePressedKeys();
    const ax = input.axis();
    stepFlight(plane, { pitch: ax.pitch, roll: ax.roll, yaw: ax.yaw, throttle: ax.throttle, brakes: input.brakes }, dt, terrain);
    missions.update(dt, plane, clock);
    handleMissionEvents();
    audio.setFlight(plane.rpm, Math.min(plane.speed / 82, 1), plane.onGround);
    if (plane.crashed && phase === 'flying') showCrash();
    if (plane.landed && plane.onGround && plane.speed < 1 && missions.allObjectivesDone() && !completeShown) {
      // The mission runner fires the complete event; this is the backstop.
    }
  } else if (phase === 'menu' || phase === 'briefing') {
    handlePressedKeys();
    if (input.wasPressed('Enter') && phase === 'menu') {
      const btn = menuCard.querySelector('[data-sortie="0"]');
      if (btn) btn.click();
    }
  } else if (phase === 'paused' || phase === 'crashed' || phase === 'complete') {
    handlePressedKeys();
    if (input.wasPressed('KeyP') && phase === 'paused') { phase = 'flying'; hideMenu(); }
    if (input.wasPressed('KeyR') && (phase === 'crashed' || phase === 'complete')) startSortie(missionIndex);
  }

  // Sun shadows follow the plane so they stay crisp wherever it flies.
  const sunDir = new THREE.Vector3().copy(sky.sun.position).normalize();
  sky.sun.position.copy(plane.pos).addScaledVector(sunDir, 500);
  sky.sun.target.position.copy(plane.pos);
  sky.sun.target.updateMatrixWorld();
  sky.update(dt, clock);

  if (phase === 'menu' || phase === 'briefing') {
    // Slow orbit around the parked Kestrel behind the title card.
    const t = clock * 0.12;
    camera.position.set(
      plane.pos.x + Math.sin(t) * 26,
      plane.pos.y + 9,
      plane.pos.z + Math.cos(t) * 26,
    );
    camera.lookAt(plane.pos.x, plane.pos.y + 1, plane.pos.z);
    if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  } else {
    chase.update(dt, plane, input, clock);
  }
  updateAircraft(aircraft, plane, phase === 'flying' ? input.axis() : { pitch: 0, roll: 0, yaw: 0 }, dt, clock);

  renderer.render(scene, camera);
  if (phase === 'flying' || phase === 'paused' || phase === 'crashed' || phase === 'complete') {
    hud.draw(plane, missions.getState(), messages, { time: clock, camera: chase.mode, muted: audio.muted });
  }
  input.endFrame();
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  hud.resize();
});

// --- Deterministic screenshot mode: ?shot=start|play|drop|end&seed=1 ---
const shot = readShotQuery();
if (shot) {
  document.title = `Meridian Ridge Run — ${shot.name}`;
  const def = MISSIONS[shot.mission];
  missions.startMission(def);
  sky.setTimeOfDay(def.timeOfDay);
  shot.setup(plane, missions);
  phase = 'flying';
  frozen = true;
  hideMenu();
  pushMessage(shot.banner);
  // A few warm frames so shaders compile, then the shot is ready.
  requestAnimationFrame(() => requestAnimationFrame(() => { window.__shotReady = true; }));
} else {
  showTitle();
}
requestAnimationFrame(frame);

