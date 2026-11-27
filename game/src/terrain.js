// Meridian Ridge Run — the valley. One file, one job: the height field and every
// static thing standing on it (ground, river, lake, trees, town, airfield).
import * as THREE from 'three';
import { COLORS, LAKE, RUNWAY, TOWN, VILLAGES, WATER_LEVEL, WORLD } from './config.js';
import { clamp, fbm2, lerp, mulberry32, valueNoise2 } from './random.js';

// The river winds from the north-west peaks, past the lake, out to the south.
export const RIVER_POINTS = [
  [-980, -1180], [-820, -980], [-700, -820], [-640, -640], [-520, -560],
  [-480, -520], [-380, -380], [-300, -180], [-260, 60], [-180, 300],
  [-60, 560], [80, 820], [220, 1060], [340, 1240],
];

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function distToPolyline(x, z, points) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz;
    let t = len2 === 0 ? 0 : ((x - ax) * dx + (z - az) * dz) / len2;
    t = clamp(t, 0, 1);
    const px = ax + dx * t, pz = az + dz * t;
    best = Math.min(best, Math.hypot(x - px, z - pz));
  }
  return best;
}

// The one height function: mesh, physics and screenshots all ask this.
export function makeHeightField(seed) {
  return function heightAt(x, z) {
    const d = Math.hypot(x, z);
    let h = 34 + fbm2(x * 0.0016 + 3.7, z * 0.0016 + 9.1, 4, seed) * 26;
    // Rim mountains rise toward the edges — except for a valley pass south of
    // the airfield, kept open so approaches to the strip fly over low ground.
    let rim = smoothstep(950, 1300, d);
    if (z > 550) {
      const corridor = (1 - smoothstep(140, 320, Math.abs(x))) * smoothstep(550, 800, z);
      rim *= 1 - corridor * 0.85;
    }
    h += rim * (150 + fbm2(x * 0.002 + 7, z * 0.002 + 2, 3, seed + 5) * 60);
    // The river carves a valley.
    const rd = distToPolyline(x, z, RIVER_POINTS);
    h -= 16 * (1 - smoothstep(0, 70, rd));
    // The lake is a flat bowl.
    const ld = Math.hypot(x - LAKE.x, z - LAKE.z);
    h = lerp(24, h, smoothstep(LAKE.r * 0.7, LAKE.r * 1.25, ld));
    // The airfield is graded flat.
    const fx = 1 - smoothstep(RUNWAY.width / 2 + 8, RUNWAY.width / 2 + 70, Math.abs(x - RUNWAY.x));
    const fz = 1 - smoothstep(RUNWAY.length / 2 + 8, RUNWAY.length / 2 + 70, Math.abs(z - RUNWAY.z));
    h = lerp(h, RUNWAY.elevation, fx * fz);
    return h;
  };
}


function groundColorAt(h, slope, seed) {
  const c = new THREE.Color();
  if (h < WATER_LEVEL + 1.5) c.setHex(COLORS.sand);
  else if (h > 165) c.setHex(COLORS.snow);
  else if (slope > 0.55) c.setHex(COLORS.rock);
  else if (h > 95) c.setHex(COLORS.grassDry);
  else c.setHex(COLORS.grass);
  const n = valueNoise2(h * 3.1, slope * 91, seed + 31) * 0.08;
  c.offsetHSL(0, 0, n);
  return c;
}

export function buildTerrain(scene, seed) {
  const heightAt = makeHeightField(seed);
  const group = new THREE.Group();
  group.name = 'terrain';

  // --- Ground ---
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, WORLD.segments, WORLD.segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const hx = heightAt(x + 4, z) - heightAt(x - 4, z);
    const hz = heightAt(x, z + 4) - heightAt(x, z - 4);
    const slope = Math.hypot(hx, hz) / 8;
    const c = groundColorAt(h, slope, seed);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  ground.name = 'ground';
  ground.receiveShadow = true;
  group.add(ground);

  // --- River ribbon + lake disc ---
  const waterMat = new THREE.MeshStandardMaterial({ color: COLORS.water, roughness: 0.15, metalness: 0.35, transparent: true, opacity: 0.92 });
  const ribbon = [];
  for (let i = 0; i < RIVER_POINTS.length; i++) {
    const [x, z] = RIVER_POINTS[i];
    const [nx, nz] = RIVER_POINTS[Math.min(i + 1, RIVER_POINTS.length - 1)];
    const [px, pz] = RIVER_POINTS[Math.max(i - 1, 0)];
    let dx = nx - px, dz = nz - pz;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const w = 22;
    ribbon.push(new THREE.Vector3(x - dz * w, WATER_LEVEL, z + dx * w));
    ribbon.push(new THREE.Vector3(x + dz * w, WATER_LEVEL, z - dx * w));
  }
  const rGeo = new THREE.BufferGeometry();
  const rPos = new Float32Array(ribbon.length * 3);
  ribbon.forEach((v, i) => { rPos[i * 3] = v.x; rPos[i * 3 + 1] = v.y; rPos[i * 3 + 2] = v.z; });
  rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  const rIdx = [];
  for (let i = 0; i < RIVER_POINTS.length - 1; i++) {
    const a = i * 2;
    rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  rGeo.setIndex(rIdx);
  rGeo.computeVertexNormals();
  const river = new THREE.Mesh(rGeo, waterMat);
  river.name = 'river';
  group.add(river);

  const lake = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r, 40), waterMat);
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(LAKE.x, WATER_LEVEL, LAKE.z);
  lake.name = 'lake';
  group.add(lake);

  buildTrees(group, heightAt, seed);
  buildTown(group, heightAt, seed);
  buildAirfield(group, heightAt, seed);

  scene.add(group);
  return { heightAt, group };
}

function onFlatGround(heightAt, x, z, minH, maxH) {
  const h = heightAt(x, z);
  if (h < minH || h > maxH) return false;
  const slope = Math.abs(heightAt(x + 3, z) - heightAt(x - 3, z)) + Math.abs(heightAt(x, z + 3) - heightAt(x, z - 3));
  return slope < 2.2;
}

function buildTrees(group, heightAt, seed) {
  const rng = mulberry32(seed + 77);
  const spots = [];
  let guard = 0;
  while (spots.length < 650 && guard++ < 20000) {
    const x = (rng() * 2 - 1) * (WORLD.half - 60);
    const z = (rng() * 2 - 1) * (WORLD.half - 60);
    if (Math.abs(x - RUNWAY.x) < 90 && Math.abs(z - RUNWAY.z) < RUNWAY.length / 2 + 90) continue;
    if (Math.hypot(x - TOWN.x, z - TOWN.z) < 130) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 25) continue;
    if (distToPolyline(x, z, RIVER_POINTS) < 34) continue;
    const h = heightAt(x, z);
    if (h < WATER_LEVEL + 2 || h > 150) continue;
    if (!onFlatGround(heightAt, x, z, WATER_LEVEL + 2, 150)) continue;
    spots.push({ x, z, h, s: 0.7 + rng() * 0.9, r: rng() * Math.PI * 2 });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 6, 5);
  const trunkMat = new THREE.MeshStandardMaterial({ color: COLORS.pineTrunk, roughness: 1 });
  const pineGeo = new THREE.ConeGeometry(4.2, 16, 7);
  const pineMat = new THREE.MeshStandardMaterial({ color: COLORS.pine, roughness: 0.95 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
  const pines = new THREE.InstancedMesh(pineGeo, pineMat, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  spots.forEach((t, i) => {
    q.setFromAxisAngle(up, t.r);
    s.set(t.s, t.s, t.s);
    p.set(t.x, t.h + 3 * t.s, t.z);
    m.compose(p, q, s); trunks.setMatrixAt(i, m);
    p.set(t.x, t.h + (6 + 8) * t.s, t.z);
    m.compose(p, q, s); pines.setMatrixAt(i, m);
  });
  trunks.name = 'tree-trunks'; pines.name = 'tree-tops';
  trunks.castShadow = true; pines.castShadow = true;
  group.add(trunks, pines);
}

function buildTown(group, heightAt, seed) {
  const rng = mulberry32(seed + 123);
  const town = new THREE.Group();
  town.name = 'kestrel-town';
  const wallMat = new THREE.MeshStandardMaterial({ color: COLORS.wall, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: COLORS.roof, roughness: 0.85 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb84d, emissiveIntensity: 0.7 });
  for (let i = 0; i < 42; i++) {
    const gx = (i % 7) - 3, gz = Math.floor(i / 7) - 2;
    const x = TOWN.x + gx * 26 + (rng() - 0.5) * 12;
    const z = TOWN.z + gz * 26 + (rng() - 0.5) * 12;
    const w = 8 + rng() * 6, d = 7 + rng() * 5, hgt = 5 + rng() * 4;
    const y = heightAt(x, z);
    const house = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), wallMat);
    walls.position.y = hgt / 2; walls.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) * 0.72, 3.5 + rng() * 2, 4), roofMat);
    roof.position.y = hgt + 1.8; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
    house.add(walls, roof);
    if (rng() < 0.6) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), winMat);
      win.position.set(0, hgt * 0.55, d / 2 + 0.05);
      house.add(win);
    }
    house.position.set(x, y, z);
    house.rotation.y = rng() * Math.PI;
    town.add(house);
  }
  // Church with a tower, the town's landmark.
  const church = new THREE.Group();
  const nave = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 20), wallMat);
  nave.position.y = 4; nave.castShadow = true;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(5, 18, 5), wallMat);
  tower.position.set(0, 9, 11); tower.castShadow = true;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.8, 8, 4), roofMat);
  spire.position.set(0, 22, 11); spire.rotation.y = Math.PI / 4;
  church.add(nave, tower, spire);
  const cy = heightAt(TOWN.x, TOWN.z - 40);
  church.position.set(TOWN.x, cy, TOWN.z - 40);
  town.add(church);

  // The three mountain villages: a handful of houses each, so the drop zones
  // read as places, not empty fields.
  for (const v of VILLAGES) {
    for (let i = 0; i < 9; i++) {
      const x = v.x + (rng() - 0.5) * 70;
      const z = v.z + (rng() - 0.5) * 70;
      const w = 6 + rng() * 4, d = 6 + rng() * 4, hgt = 4 + rng() * 3;
      const y = heightAt(x, z);
      const house = new THREE.Group();
      const walls = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), wallMat);
      walls.position.y = hgt / 2; walls.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) * 0.72, 3 + rng() * 1.5, 4), roofMat);
      roof.position.y = hgt + 1.5; roof.rotation.y = Math.PI / 4;
      house.add(walls, roof);
      house.position.set(x, y, z);
      house.rotation.y = rng() * Math.PI;
      town.add(house);
    }
  }
  group.add(town);
}

function runwayTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3f46'; g.fillRect(0, 0, 128, 1024);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 300; i++) g.fillRect(Math.random() * 128, Math.random() * 1024, 2, 2);
  g.fillStyle = '#f2f2e8';
  for (let y = 60; y < 1024; y += 80) g.fillRect(62, y, 4, 40); // centreline
  for (const y of [20, 1004]) { // thresholds
    for (let x = 14; x < 118; x += 14) g.fillRect(x, y, 8, 22);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function buildAirfield(group, heightAt, seed) {
  const field = new THREE.Group();
  field.name = 'meridian-field';
  const y = RUNWAY.elevation;
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.width, RUNWAY.length),
    new THREE.MeshStandardMaterial({ map: runwayTexture(), roughness: 0.9 }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(RUNWAY.x, y + 0.15, RUNWAY.z);
  strip.receiveShadow = true;
  field.add(strip);

  // Edge lights and PAPI, lit for the night sortie.
  const lightGeo = new THREE.SphereGeometry(0.5, 8, 6);
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffdf80, emissiveIntensity: 2.2 });
  for (const side of [-1, 1]) {
    for (let z = RUNWAY.z - RUNWAY.length / 2 + 10; z <= RUNWAY.z + RUNWAY.length / 2 - 10; z += 40) {
      const lamp = new THREE.Mesh(lightGeo, edgeMat);
      lamp.position.set(RUNWAY.x + side * (RUNWAY.width / 2 + 2), y + 0.6, z);
      field.add(lamp);
    }
  }
  const papiMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff4040, emissiveIntensity: 2.5 });
  for (let i = 0; i < 4; i++) {
    const papi = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 1.2), papiMat);
    papi.position.set(RUNWAY.x - 18 + i * 3.2, y + 0.5, RUNWAY.z + RUNWAY.length / 2 - 60);
    field.add(papi);
  }

  // Windsock that leans with the valley breeze.
  const sock = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 12, 6), new THREE.MeshStandardMaterial({ color: 0xd8d8d8 }));
  pole.position.y = 6;
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(1.6, 6, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xe07840, side: THREE.DoubleSide }),
  );
  cone.rotation.z = Math.PI / 2 - 0.35;
  cone.position.set(2.6, 11.4, 0);
  sock.add(pole, cone);
  sock.position.set(RUNWAY.x + 24, y, RUNWAY.z + 120);
  field.add(sock);

  // Two hangars and a fuel drum by the apron, set back mid-field so they never
  // block the view down the strip from the threshold.
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0x8a97a5, roughness: 0.7, metalness: 0.3 });
  for (const dx of [-40, 40]) {
    const hangar = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(22, 8, 18), hangarMat);
    box.position.y = 4; box.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(23, 1.2, 19), hangarMat);
    roof.position.y = 8.6;
    const door = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 0.4), new THREE.MeshStandardMaterial({ color: 0x4a5560, roughness: 0.6, metalness: 0.4 }));
    door.position.set(0, 3.4, -9.1);
    hangar.add(box, roof, door);
    hangar.position.set(RUNWAY.x + dx, y, RUNWAY.z + 30);
    field.add(hangar);
  }
  group.add(field);
}
