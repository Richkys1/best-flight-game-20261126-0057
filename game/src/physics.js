// Meridian Ridge Run — the flight model. One file, one job: how the plane moves,
// stalls, lands and crashes. Arcade at heart, but throttle and turn discipline
// decide whether a sortie pays.
import * as THREE from 'three';
import { PLANE, RUNWAY, WATER_LEVEL } from './config.js';
import { clamp, wrapAngle } from './random.js';

export const GEAR_HEIGHT = 1.8; // wheels touch when the belly is this high

export function createFlightState() {
  return {
    pos: new THREE.Vector3(RUNWAY.x, RUNWAY.elevation + GEAR_HEIGHT, RUNWAY.z + RUNWAY.length / 2 - 30),
    heading: 0, pitch: 0, bank: 0,
    speed: 0, vspeed: 0,
    throttle: 0, flaps: false, gearDown: true, brakes: false,
    fuel: PLANE.fuelCapacity, damage: 0,
    rpm: 0, onGround: true, crashed: false, landed: false,
    touchdownVs: 0, touchdownOnRunway: false, airTime: 0, hidden: false,
    elapsed: 0,
  };
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) < RUNWAY.width / 2 + 2
    && Math.abs(z - RUNWAY.z) < RUNWAY.length / 2 + 2;
}

export function knots(ms) { return ms * 1.94384; }
export function feet(m) { return m * 3.28084; }

export function stepFlight(state, input, dt, env) {
  const { heightAt } = env;
  if (state.crashed) return;
  state.elapsed += dt;
  state.brakes = !!input.brakes;

  // --- Throttle and engine ---
  state.throttle = clamp(state.throttle + input.throttle * dt * 0.55, 0, 1);
  if (state.fuel <= 0) state.throttle = 0;
  state.rpm += ((state.throttle) - state.rpm) * Math.min(1, dt * 1.2);

  // --- Attitude: the stick sets a steady pitch — hold it and the nose stays,
  // let go and it eases back toward level. Bank eases back faster, so the
  // wings level themselves when your hands come off.
  const stall = state.speed < (state.flaps ? PLANE.stallSpeedFlaps : PLANE.stallSpeed);
  const authority = stall ? 0.35 : 1;
  state.pitch += input.pitch * PLANE.pitchRate * authority * dt;
  state.pitch = clamp(state.pitch, -0.5, 0.6);
  if (Math.abs(input.pitch) < 0.05) state.pitch *= Math.max(0, 1 - 0.25 * dt);
  state.bank += input.roll * PLANE.rollRate * authority * dt;
  state.bank = clamp(state.bank, -PLANE.maxBank, PLANE.maxBank);
  if (Math.abs(input.roll) < 0.05) state.bank *= Math.max(0, 1 - 0.9 * dt);

  // --- Speed: thrust against drag, pitch and configuration. At idle the plane
  // still glides at 26 m/s — it never just stops in the air — and a dive adds
  // speed while a climb costs it. On the ground, idle means rolling to a stop.
  let target;
  if (state.onGround) {
    target = state.throttle * PLANE.maxSpeed * 0.9;
  } else {
    target = 26 + state.throttle * (PLANE.maxSpeed - 26);
    target -= state.pitch * 42; // climbing bleeds speed, diving gains it
    if (state.flaps) target *= (1 - PLANE.flapDrag);
    if (state.gearDown) target *= (1 - PLANE.gearDrag);
  }
  const accel = state.onGround ? 0.55 : 0.5;
  state.speed += (target - state.speed) * Math.min(1, accel * dt);
  if (state.onGround && state.brakes) state.speed = Math.max(0, state.speed - 22 * dt);
  if (state.onGround) state.speed = Math.max(0, state.speed - 1.5 * dt * (1 - state.throttle));
  // Rough ground past the strip grabs the wheels and stops a runaway rollout.
  if (state.onGround && !onRunway(state.pos.x, state.pos.z)) {
    state.speed = Math.max(0, state.speed - 6 * dt);
  }

  // --- Vertical: lift from speed and pitch, sink when slow ---
  let climb = state.speed * Math.sin(state.pitch);
  if (stall && !state.onGround) {
    climb -= (PLANE.stallSpeed - state.speed) * 0.9 + 2.5; // mush down
    state.pitch -= 0.25 * dt; // nose drops in a stall
  }
  if (!state.onGround && state.throttle < 0.05) climb -= PLANE.sinkRate * 0.5;
  state.vspeed = state.onGround ? 0 : climb;

  // --- Turn: banked, coordinated; a touch of rudder helps ---
  const turnRate = (9.81 * Math.tan(state.bank)) / Math.max(state.speed, 15);
  state.heading = wrapAngle(state.heading + turnRate * dt + input.yaw * 0.22 * dt);

  // --- Move ---
  const fwd = new THREE.Vector3(
    -Math.sin(state.heading) * Math.cos(state.pitch),
    Math.sin(state.pitch),
    -Math.cos(state.heading) * Math.cos(state.pitch),
  );
  if (!state.onGround) {
    // Forward carries the climb; the extra term is the stall sink, which the
    // forward vector does not know about. Net vertical change is vspeed.
    state.pos.addScaledVector(fwd, state.speed * dt);
    state.pos.y += (state.vspeed - state.speed * Math.sin(state.pitch)) * dt;
    state.airTime += dt;
  } else {
    state.pos.addScaledVector(fwd, state.speed * dt);
    state.pos.y = heightAt(state.pos.x, state.pos.z) + GEAR_HEIGHT;
    if (heightAt(state.pos.x, state.pos.z) < WATER_LEVEL - 0.5) { // taxied into the lake
      state.crashed = true;
      state.damage = PLANE.maxDamage;
      return;
    }
  }

  // --- Fuel ---
  state.fuel = Math.max(0, state.fuel - PLANE.burnPerSecond * (0.25 + state.throttle * 0.75) * dt);

  // --- Ground and water contact ---
  const groundH = heightAt(state.pos.x, state.pos.z);
  const clearance = state.pos.y - groundH;
  if (!state.onGround) {
    if (clearance <= GEAR_HEIGHT) {
      const vs = state.vspeed;
      const overWater = groundH < WATER_LEVEL;
      const overStrip = onRunway(state.pos.x, state.pos.z);
      state.touchdownVs = vs;
      state.touchdownOnRunway = overStrip;
      if (overWater || vs < -PLANE.crashVs || state.speed > 55 && !overStrip && vs < -PLANE.hardLandingVs) {
        state.crashed = true;
        state.damage = PLANE.maxDamage;
        state.pos.y = groundH + 0.6;
        return;
      }
      if (vs < -PLANE.hardLandingVs) {
        state.damage = Math.min(PLANE.maxDamage, state.damage + (Math.abs(vs) - PLANE.hardLandingVs) * 22);
      }
      state.onGround = true;
      state.pitch = 0;
      state.bank *= 0.3;
      // Down on the strip counts as landed even when it was firm — the landing
      // bonus, not the landing itself, is what a hard touchdown costs.
      if (overStrip) state.landed = true;
      state.pos.y = groundH + GEAR_HEIGHT;
    }
  } else if (state.speed > PLANE.stallSpeed + 4 && state.pitch > 0.06 && state.throttle > 0.55) {
    state.onGround = false; // rotate and lift off
    state.landed = false;
  }

  if (state.damage >= PLANE.maxDamage) state.crashed = true;
  if (state.pos.y > 900) state.pos.y = 900; // service ceiling
}
