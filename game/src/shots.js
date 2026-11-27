// Meridian Ridge Run — screenshot scenes. One file, one job: the four frozen
// moments the dossier's cover sheet is built from, each set up from a ?shot=
// query so the same URL renders the same picture twice.
import * as THREE from 'three';
import { MISSIONS, RING_COURSE, RUNWAY, VILLAGES } from './config.js';

function headingTo(from, to) {
  const dx = to.x - from.x, dz = to.z - from.z;
  return Math.atan2(-dx, -dz);
}

export const SHOTS = {
  start: {
    mission: 0,
    banner: 'SORTIE 1 — DAWN RING RUN',
    setup(plane, missions) {
      plane.pos.set(RUNWAY.x, RUNWAY.elevation + 1.8, RUNWAY.z + RUNWAY.length / 2 - 30);
      plane.heading = 0;
      plane.pitch = 0;
      plane.bank = 0;
      plane.speed = 0;
      plane.throttle = 0.75;
      plane.rpm = 0.75;
      plane.onGround = true;
      plane.fuel = 118;
    },
  },
  play: {
    mission: 0,
    banner: 'THREADING THE RIVER RINGS',
    setup(plane, missions) {
      const ring = RING_COURSE[1];
      const prev = RING_COURSE[0];
      plane.pos.set(prev.x - 60, ring.y + 8, prev.z + 130);
      plane.heading = headingTo(plane.pos, ring);
      plane.pitch = 0.03;
      plane.bank = 0.32;
      plane.speed = 56;
      plane.throttle = 0.7;
      plane.rpm = 0.7;
      plane.onGround = false;
      plane.fuel = 96;
      missions.ringsHit = 1;
      if (missions.ringMeshes[0]) {
        missions.ringMeshes[0].material.emissive.setHex(0x54e07a);
        missions.ringMeshes[0].material.emissiveIntensity = 1.6;
      }
    },
  },
  drop: {
    mission: 1,
    banner: 'SUPPLY DROP — PINE HOLLOW',
    setup(plane, missions) {
      const v = VILLAGES[0];
      plane.pos.set(v.x + 60, 175, v.z + 220);
      plane.heading = headingTo(plane.pos, v);
      plane.pitch = -0.02;
      plane.bank = -0.1;
      plane.speed = 46;
      plane.throttle = 0.55;
      plane.rpm = 0.55;
      plane.onGround = false;
      plane.fuel = 74;
      plane.flaps = true;
      missions.dropCrate(plane);
      const crate = missions.crates[missions.crates.length - 1];
      if (crate) {
        // Stage the crate just ahead and below the nose, chute open, so the
        // drop reads in frame with the village and its ring beyond.
        const fwd = new THREE.Vector3(-Math.sin(plane.heading), 0, -Math.cos(plane.heading));
        crate.position.copy(plane.pos).addScaledVector(fwd, 42);
        crate.position.y = plane.pos.y - 26;
        crate.userData.chute = true;
        crate.userData.vy = -7;
        crate.children[1].visible = true;
      }
    },
  },
  end: {
    mission: 2,
    banner: 'NIGHT MAIL — FINAL APPROACH',
    setup(plane, missions) {
      // Short final, 110 m south of the threshold: the strip, its edge lights
      // and the PAPI fill the view ahead instead of hiding behind the ridge.
      plane.pos.set(4, 78, RUNWAY.z + RUNWAY.length / 2 + 110);
      plane.heading = 0;
      plane.pitch = -0.06;
      plane.bank = 0.02;
      plane.speed = 42;
      plane.throttle = 0.35;
      plane.rpm = 0.35;
      plane.onGround = false;
      plane.fuel = 31;
      plane.flaps = true;
      plane.gearDown = true;
      missions.ringsHit = 4;
      missions.ringMeshes.forEach((m) => {
        m.material.emissive.setHex(0x54e07a);
        m.material.emissiveIntensity = 1.6;
      });
    },
  },
};

// Read ?shot=start&seed=1 (or play/drop/end). Returns the shot or null.
export function readShotQuery() {
  const q = new URLSearchParams(window.location.search);
  const name = q.get('shot');
  if (!name || !SHOTS[name]) return null;
  return { name, ...SHOTS[name] };
}

// Read ?shot=start&seed=1 (or play/drop/end). Returns the shot or null.