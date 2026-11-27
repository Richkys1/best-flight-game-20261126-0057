// Meridian Ridge Run — the chase camera. One file, one job: where the eye sits,
// how it follows the plane, and the look-around the mouse gives you.
import * as THREE from 'three';
import { clamp } from './random.js';

const MODES = {
  chase: { dist: 17, height: 4.5, fov: 62 },
  close: { dist: 11, height: 2.8, fov: 66 },
  nose: { dist: -7, height: 1.2, fov: 70 },
};

export function createChaseCamera(camera) {
  let mode = 'chase';
  let dist = MODES.chase.dist;
  let orbitYaw = 0, orbitPitch = 0;
  const smoothed = new THREE.Vector3(0, 60, 900);
  const lookAt = new THREE.Vector3();
  let first = true;

  function setMode(name) {
    if (MODES[name]) {
      mode = name;
      dist = MODES[name].dist;
      orbitYaw = 0; orbitPitch = 0;
    }
  }
  function cycleMode() {
    const names = Object.keys(MODES);
    setMode(names[(names.indexOf(mode) + 1) % names.length]);
    return mode;
  }

  function update(dt, state, input, time) {
    const m = MODES[mode];
    const look = input.consumeLook();
    orbitYaw = clamp(orbitYaw - look.dx * 0.0035, -1.2, 1.2);
    orbitPitch = clamp(orbitPitch + look.dy * 0.0025, -0.45, 0.5);
    orbitYaw *= Math.max(0, 1 - dt * 1.5);
    orbitPitch *= Math.max(0, 1 - dt * 1.5);
    const wheel = input.consumeWheel();
    if (mode !== 'nose') dist = clamp(dist + wheel * 0.01, 10, 28);

    const fwd = new THREE.Vector3(-Math.sin(state.heading), 0, -Math.cos(state.heading));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x).negate();
    const up = new THREE.Vector3(0, 1, 0);
    const desired = new THREE.Vector3().copy(state.pos);
    if (mode === 'nose') {
      desired.addScaledVector(fwd, 7).addScaledVector(up, 1.1);
    } else {
      desired.addScaledVector(fwd, -dist).addScaledVector(up, m.height);
      desired.addScaledVector(right, Math.sin(orbitYaw) * dist * 0.4);
      desired.y += orbitPitch * 8;
    }
    // Stay above the terrain.
    const groundY = 40;
    desired.y = Math.max(desired.y, groundY);
    if (first) { smoothed.copy(desired); first = false; }
    const k = 1 - Math.exp(-dt * 5);
    smoothed.lerp(desired, k);

    camera.position.copy(smoothed);
    lookAt.copy(state.pos).addScaledVector(fwd, 22).addScaledVector(up, 1);
    if (mode === 'nose') lookAt.copy(state.pos).addScaledVector(fwd, 120);
    camera.lookAt(lookAt);

    const speedFov = clamp(state.speed * 0.16, 0, 14);
    const targetFov = m.fov + speedFov;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
      camera.updateProjectionMatrix();
    }
    // A whisper of shake at full chat or in a stall.
    const shake = state.speed > 70 ? 0.05 : 0;
    if (shake > 0) {
      camera.position.x += (Math.sin(time * 47) * shake);
      camera.position.y += (Math.cos(time * 39) * shake * 0.6);
    }
  }

  return { update, setMode, cycleMode, get mode() { return mode; } };
}
