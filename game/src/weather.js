// Meridian Ridge Run — sky and light. One file, one job: the sun, the fog, the
// clouds and the four times of day the sorties fly in.
import * as THREE from 'three';
import { mulberry32 } from './random.js';

export const TIMES_OF_DAY = {
  dawn: {
    sky: 0xf2b98a, fog: 0xe8b98e, fogNear: 500, fogFar: 2600,
    sunColor: 0xffb36b, sunIntensity: 2.2, sunPos: [900, 260, -700],
    hemiSky: 0xcfd8e8, hemiGround: 0x5d6b52, hemiIntensity: 0.7,
    cloud: 0xf6d9c0, ambient: 0.35,
  },
  day: {
    sky: 0x87b5d9, fog: 0xa8c8de, fogNear: 700, fogFar: 3200,
    sunColor: 0xfff2d0, sunIntensity: 2.8, sunPos: [600, 900, 300],
    hemiSky: 0xbfd9ee, hemiGround: 0x6d7a58, hemiIntensity: 0.9,
    cloud: 0xffffff, ambient: 0.5,
  },
  dusk: {
    sky: 0x5a5a8e, fog: 0x6a5a7e, fogNear: 450, fogFar: 2200,
    sunColor: 0xff7a4d, sunIntensity: 1.6, sunPos: [-800, 180, 600],
    hemiSky: 0x8a7aa8, hemiGround: 0x4a4438, hemiIntensity: 0.55,
    cloud: 0xd9a8b8, ambient: 0.28,
  },
  night: {
    sky: 0x0b1026, fog: 0x11182e, fogNear: 350, fogFar: 1800,
    sunColor: 0x9ab4ff, sunIntensity: 0.5, sunPos: [-400, 500, -600],
    hemiSky: 0x2a3454, hemiGround: 0x1a2018, hemiIntensity: 0.35,
    cloud: 0x4a5470, ambient: 0.16,
  },
};

function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const blob = (x, y, r) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  blob(70, 80, 55); blob(120, 60, 65); blob(180, 82, 55); blob(150, 95, 50);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function createSky(scene) {
  const sun = new THREE.DirectionalLight(0xfff2d0, 2.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -160; sun.shadow.camera.right = 160;
  sun.shadow.camera.top = 160; sun.shadow.camera.bottom = -160;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 3000;
  sun.shadow.bias = -0.0006;
  const hemi = new THREE.HemisphereLight(0xbfd9ee, 0x6d7a58, 0.9);
  const amb = new THREE.AmbientLight(0xffffff, 0.4);
  scene.add(sun, hemi, amb);

  const tex = cloudTexture();
  const clouds = new THREE.Group();
  clouds.name = 'clouds';
  const rng = mulberry32(4242);
  const sprites = [];
  for (let i = 0; i < 26; i++) {
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.55 + rng() * 0.3, depthWrite: false });
    const s = new THREE.Sprite(mat);
    const sc = 180 + rng() * 220;
    s.scale.set(sc, sc * 0.45, 1);
    s.position.set((rng() * 2 - 1) * 1300, 260 + rng() * 160, (rng() * 2 - 1) * 1300);
    s.userData.drift = 2 + rng() * 3;
    clouds.add(s);
    sprites.push(s);
  }
  scene.add(clouds);

  let current = 'day';
  function setTimeOfDay(name) {
    const t = TIMES_OF_DAY[name] || TIMES_OF_DAY.day;
    current = name;
    scene.background = new THREE.Color(t.sky);
    scene.fog = new THREE.Fog(t.fog, t.fogNear, t.fogFar);
    sun.color.setHex(t.sunColor);
    sun.intensity = t.sunIntensity;
    sun.position.set(t.sunPos[0], t.sunPos[1], t.sunPos[2]);
    hemi.color.setHex(t.hemiSky);
    hemi.groundColor.setHex(t.hemiGround);
    hemi.intensity = t.hemiIntensity;
    amb.intensity = t.ambient;
    for (const s of sprites) s.material.color.setHex(t.cloud);
  }

  function update(dt, time) {
    for (const s of sprites) {
      s.position.x += s.userData.drift * dt;
      if (s.position.x > 1400) s.position.x = -1400;
    }
    // The sun tracks the plane loosely so shadows stay useful.
    sun.target.position.set(0, 0, 0);
    sun.target.updateMatrixWorld();
    void time;
  }

  setTimeOfDay('day');
  return { setTimeOfDay, update, sun, hemi, get current() { return current; } };
}
