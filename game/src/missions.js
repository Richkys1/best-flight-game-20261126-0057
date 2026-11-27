// Meridian Ridge Run — sorties. One file, one job: the mission state machine,
// the rings, the drop zones, the falling crates, and the score.
import * as THREE from 'three';
import { PLANE, RING_RADIUS, SCORE } from './config.js';
import { clamp } from './random.js';

const RING_GEO = new THREE.TorusGeometry(RING_RADIUS, 1.1, 10, 28);

function ringMaterial(color, intensity) {
  return new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: intensity, roughness: 0.4, metalness: 0.1,
  });
}

export class MissionRunner {
  constructor(scene, heightAt) {
    this.scene = scene;
    this.heightAt = heightAt;
    this.ringsGroup = new THREE.Group();
    this.ringsGroup.name = 'mission-rings';
    this.zonesGroup = new THREE.Group();
    this.zonesGroup.name = 'drop-zones';
    this.cratesGroup = new THREE.Group();
    this.cratesGroup.name = 'crates';
    scene.add(this.ringsGroup, this.zonesGroup, this.cratesGroup);
    this.events = [];
    this.reset();
  }

  reset() {
    this.def = null;
    this.ringMeshes = [];
    this.zoneMeshes = [];
    this.crates = [];
    this.ringsHit = 0;
    this.dropsDone = 0;
    this.cratesLeft = 0;
    this.score = 0;
    this.tookOff = false;
    this.complete = false;
    this.failed = false;
    this.time = 0;
    this.landingBonus = 0;
    this.ringsGroup.clear();
    this.zonesGroup.clear();
    this.cratesGroup.clear();
    this.events.length = 0;
  }

  startMission(def) {
    this.reset();
    this.def = def;
    const pts = def.rings;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const mat = ringMaterial(0xffb347, i === 0 ? 2.2 : 0.7);
      const mesh = new THREE.Mesh(RING_GEO, mat);
      mesh.position.set(p.x, p.y, p.z);
      const next = pts[Math.min(i + 1, pts.length - 1)];
      mesh.lookAt(new THREE.Vector3(next.x, next.y, next.z));
      mesh.userData.index = i;
      mesh.userData.passed = false;
      this.ringsGroup.add(mesh);
      this.ringMeshes.push(mesh);
    }
    for (const v of def.drops) {
      const y = this.heightAt(v.x, v.z);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(22, 1.4, 8, 32),
        ringMaterial(0x7dd8ff, 1.6),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(v.x, y + 1.2, v.z);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(3, 3, 90, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x7dd8ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
      );
      beam.position.set(v.x, y + 45, v.z);
      const marker = new THREE.Mesh(
        new THREE.ConeGeometry(4, 9, 4),
        ringMaterial(0x7dd8ff, 1.8),
      );
      marker.rotation.x = Math.PI;
      marker.position.set(v.x, y + 95, v.z);
      const zone = new THREE.Group();
      zone.add(ring, beam, marker);
      zone.userData = { ...v, done: false, y };
      this.zonesGroup.add(zone);
      this.zoneMeshes.push(zone);
    }
    this.cratesLeft = def.drops.length;
    this.events.push({ type: 'message', text: `${def.name} — fly the mission, then bring her home.` });
  }

  objectives() {
    if (!this.def) return [];
    const out = [];
    out.push({ text: 'Take off from Meridian Field', done: this.tookOff });
    if (this.def.rings.length) {
      out.push({ text: `Fly through the rings (${this.ringsHit}/${this.def.rings.length})`, done: this.ringsHit >= this.def.rings.length });
    }
    if (this.def.drops.length) {
      out.push({ text: `Drop a crate on each village (${this.dropsDone}/${this.def.drops.length})`, done: this.dropsDone >= this.def.drops.length });
    }
    out.push({ text: 'Land back on the strip', done: this.complete });
    return out;
  }

  allObjectivesDone() {
    if (!this.def) return false;
    return this.ringsHit >= this.def.rings.length && this.dropsDone >= this.def.drops.length;
  }

  dropCrate(plane) {
    if (!this.def || this.cratesLeft <= 0 || plane.onGround || plane.crashed) return false;
    this.cratesLeft--;
    const crate = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 2.2, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xb98a4e, roughness: 0.9 }),
    );
    box.castShadow = true;
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.8, side: THREE.DoubleSide }),
    );
    canopy.position.y = 4.2;
    canopy.visible = false;
    crate.add(box, canopy);
    crate.position.copy(plane.pos);
    // The crate keeps the plane's forward momentum; the chute drags it back.
    const fwdX = -Math.sin(plane.heading), fwdZ = -Math.cos(plane.heading);
    crate.userData = {
      vy: plane.vspeed, vx: fwdX * plane.speed, vz: fwdZ * plane.speed,
      chute: false, age: 0, scored: false,
    };
    this.cratesGroup.add(crate);
    this.crates.push(crate);
    this.events.push({ type: 'drop' });
    return true;
  }

  update(dt, plane, time) {
    if (!this.def || this.complete || this.failed) return;
    this.time += dt;
    if (plane.crashed) {
      this.failed = true;
      this.events.push({ type: 'message', text: 'The Kestrel is down. The sortie is over — press R to fly again.' });
      return;
    }
    if (!this.tookOff && !plane.onGround && plane.airTime > 0.5) {
      this.tookOff = true;
      this.events.push({ type: 'message', text: 'Airborne — fly the mission, then bring her home.' });
    }

    // Rings: only the next one counts.
    const next = this.ringMeshes[this.ringsHit];
    if (next) {
      const d = plane.pos.distanceTo(next.position);
      next.material.emissiveIntensity = 1.8 + Math.sin(time * 4) * 0.8;
      if (d < RING_RADIUS * 0.95) {
        next.userData.passed = true;
        next.material = ringMaterial(0x54e07a, 1.6);
        this.ringsHit++;
        this.score += SCORE.ring;
        this.events.push({ type: 'ring', n: this.ringsHit, total: this.def.rings.length, score: this.score });
      }
    }

    // Crates fall, chutes open, landings score.
    for (const crate of this.crates) {
      const u = crate.userData;
      if (u.scored) continue;
      u.age += dt;
      if (u.age > 0.7 && !u.chute) {
        u.chute = true;
        crate.children[1].visible = true;
      }
      u.vy = u.chute ? Math.max(u.vy - 4 * dt, -7) : Math.max(u.vy - 22 * dt, -55);
      crate.position.y += u.vy * dt;
      // Forward drift, bled off by drag — hard after the chute opens.
      const drag = u.chute ? 1.2 : 0.15;
      u.vx *= Math.max(0, 1 - drag * dt);
      u.vz *= Math.max(0, 1 - drag * dt);
      crate.position.x += u.vx * dt;
      crate.position.z += u.vz * dt;
      crate.rotation.y += dt * 0.6;
      const groundY = this.heightAt(crate.position.x, crate.position.z);
      if (crate.position.y <= groundY + 1.2) {
        crate.position.y = groundY + 1.2;
        u.scored = true;
        let best = null, bestD = Infinity;
        for (const zone of this.zoneMeshes) {
          if (zone.userData.done) continue;
          const dd = Math.hypot(crate.position.x - zone.userData.x, crate.position.z - zone.userData.z);
          if (dd < bestD) { bestD = dd; best = zone; }
        }
        if (best && bestD < 45) {
          best.userData.done = true;
          this.dropsDone++;
          const bullseye = bestD < 18;
          this.score += bullseye ? SCORE.dropBullseye : SCORE.dropNear;
          best.children[0].material = ringMaterial(0x54e07a, 1.6);
          this.events.push({ type: 'drop-scored', bullseye, d: Math.round(bestD), score: this.score });
        } else {
          this.events.push({ type: 'drop-missed' });
        }
      }
    }

    // Landing completes the sortie when the work is done.
    if (plane.landed && plane.onGround && plane.speed < 4) {
      if (this.allObjectivesDone()) {
        this.complete = true;
        const vs = Math.abs(plane.touchdownVs);
        this.landingBonus = vs < 2 ? SCORE.landingSoft : vs < PLANE.hardLandingVs ? SCORE.landingOk : 0;
        const timeBonus = Math.max(0, Math.round((this.def.parSeconds - this.time) * SCORE.timeBonusPerSecond));
        const fuelBonus = Math.round(plane.fuel * SCORE.fuelBonusPerLitre);
        this.score += this.landingBonus + timeBonus + fuelBonus;
        this.events.push({
          type: 'complete', score: this.score,
          landingBonus: this.landingBonus, timeBonus, fuelBonus,
          vs: plane.touchdownVs.toFixed(1),
        });
      } else if (!this._warnedEarly) {
        this._warnedEarly = true;
        this.events.push({ type: 'message', text: 'Down safe — but the job is not finished. Take off and complete the objectives.' });
      }
    }
    if (plane.landed) this._warnedEarly = this._warnedEarly || false;
  }

  drainEvents() {
    const out = this.events.splice(0, this.events.length);
    return out;
  }

  getState() {
    return {
      name: this.def ? this.def.name : '',
      objectives: this.objectives(),
      score: this.score,
      ringsHit: this.ringsHit,
      ringsTotal: this.def ? this.def.rings.length : 0,
      dropsDone: this.dropsDone,
      dropsTotal: this.def ? this.def.drops.length : 0,
      cratesLeft: this.cratesLeft,
      time: this.time,
      complete: this.complete,
      failed: this.failed,
    };
  }
}
