// Meridian Ridge Run — the Kestrel-4. One file, one job: the plane itself, built
// from primitives, and the way it moves (prop, surfaces, lights, gear).
import * as THREE from 'three';
import { COLORS } from './config.js';

export function buildAircraft() {
  const group = new THREE.Group();
  group.name = 'kestrel-4';
  group.rotation.order = 'YXZ';

  const skin = new THREE.MeshStandardMaterial({ color: COLORS.fuselage, roughness: 0.45, metalness: 0.25 });
  const accent = new THREE.MeshStandardMaterial({ color: COLORS.accent, roughness: 0.5, metalness: 0.2 });
  const stripe = new THREE.MeshStandardMaterial({ color: COLORS.stripe, roughness: 0.5, metalness: 0.2 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1c2f45, roughness: 0.1, metalness: 0.6, emissive: 0x2a4a66, emissiveIntensity: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.8 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 1 });

  // Fuselage: nose at -Z, tail at +Z.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 6.4, 12), skin);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.set(0, 0, 0.4);
  fuselage.castShadow = true;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), skin);
  nose.scale.set(1, 1, 1.4);
  nose.position.set(0, 0, -2.9);
  nose.castShadow = true;
  const tailCone = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.12, 2.6, 10), skin);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.set(0, 0.25, 4.6);
  tailCone.castShadow = true;
  // Cabin with lit windows.
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 2.4), glass);
  cabin.position.set(0, 0.55, -0.9);
  cabin.castShadow = true;
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.18, 2.5), skin);
  cabinRoof.position.set(0, 1.05, -0.9);
  // Orange cheatline along the fuselage.
  const cheat = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.22, 5.6), stripe);
  cheat.position.set(0, -0.05, 0.2);
  group.add(fuselage, nose, tailCone, cabin, cabinRoof, cheat);

  // Main wing (high wing, slight dihedral) with ailerons.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(11, 0.22, 2.1), skin);
  wing.position.set(0, 1.05, -0.6);
  wing.castShadow = true;
  const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 2.1), stripe);
  wingTipL.position.set(-5.5, 1.05, -0.6);
  const wingTipR = wingTipL.clone();
  wingTipR.position.x = 5.5;
  const aileronL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.7), accent);
  aileronL.position.set(-3.6, 1.0, 0.2);
  const aileronR = aileronL.clone();
  aileronR.position.x = 3.6;
  // Tail: horizontal stabiliser + fin.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 1.2), skin);
  stab.position.set(0, 0.45, 5.2);
  stab.castShadow = true;
  const elevator = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 0.5), accent);
  elevator.position.set(0, 0.45, 5.9);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.6, 1.5), accent);
  fin.position.set(0, 1.1, 5.3);
  fin.castShadow = true;
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, 0.6), stripe);
  rudder.position.set(0, 1.05, 6.1);
  group.add(wing, wingTipL, wingTipR, aileronL, aileronR, stab, elevator, fin, rudder);

  // Propeller: hub, two blades, and a blur disc that fades in with rpm.
  const prop = new THREE.Group();
  prop.position.set(0, 0, -3.75);
  const hub = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 10), dark);
  hub.rotation.x = -Math.PI / 2;
  const bladeGeo = new THREE.BoxGeometry(0.28, 3.4, 0.08);
  const blade1 = new THREE.Mesh(bladeGeo, dark);
  const blade2 = blade1.clone();
  blade2.rotation.z = Math.PI / 2;
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 24),
    new THREE.MeshBasicMaterial({ color: 0x9aa4ae, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
  );
  prop.add(hub, blade1, blade2, disc);
  group.add(prop);

  // Fixed gear: two mains and a tail wheel.
  const gear = new THREE.Group();
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.3, 6), dark);
    leg.position.set(side * 0.9, -1.15, -0.9);
    leg.rotation.z = side * 0.25;
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), tire);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.05, -1.75, -0.9);
    wheel.castShadow = true;
    gear.add(leg, wheel);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 10), tire);
  tailWheel.rotation.z = Math.PI / 2;
  tailWheel.position.set(0, -1.15, 4.9);
  gear.add(tailWheel);
  group.add(gear);

  // Navigation lights: red port, green starboard, white tail, red beacon.
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff2222, emissiveIntensity: 3 }));
  navL.position.set(-5.6, 1.05, -0.6);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshStandardMaterial({ color: 0x22ff66, emissive: 0x22ff66, emissiveIntensity: 3 }));
  navR.position.set(5.6, 1.05, -0.6);
  const tailLight = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.5 }));
  tailLight.position.set(0, 0.3, 6.0);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff3020, emissiveIntensity: 3 }));
  beacon.position.set(0, 1.25, -0.9);
  group.add(navL, navR, tailLight, beacon);

  // Landing light under the left wing, aimed forward-down.
  const landingLight = new THREE.SpotLight(0xfff2c8, 0, 260, 0.45, 0.5, 1.2);
  landingLight.position.set(-2.4, 0.9, -1.2);
  const landingTarget = new THREE.Object3D();
  landingTarget.position.set(-2.4, -30, -90);
  group.add(landingLight, landingTarget);
  landingLight.target = landingTarget;

  return {
    group, prop, disc, aileronL, aileronR, elevator, rudder, beacon,
    landingLight, gear, propAngle: 0,
  };
}

// Animate the plane to match the flight state: attitude, prop, surfaces, beacon.
export function updateAircraft(ac, state, input, dt, time) {
  const g = ac.group;
  g.position.copy(state.pos);
  g.rotation.y = state.heading;
  g.rotation.x = state.pitch;
  g.rotation.z = state.bank;
  const rpm = state.rpm;
  ac.propAngle += dt * (4 + rpm * 55);
  ac.prop.rotation.z = ac.propAngle;
  ac.disc.material.opacity = rpm > 0.25 ? Math.min(0.28, (rpm - 0.25) * 0.5) : 0;
  const rollIn = input ? input.roll : 0;
  const pitchIn = input ? input.pitch : 0;
  const yawIn = input ? input.yaw : 0;
  ac.aileronL.rotation.x = -rollIn * 0.35;
  ac.aileronR.rotation.x = rollIn * 0.35;
  ac.elevator.rotation.x = -pitchIn * 0.3;
  ac.rudder.rotation.y = -yawIn * 0.35;
  const blink = (time % 1.4) < 0.12;
  ac.beacon.material.emissiveIntensity = blink ? 4 : 0.4;
  ac.landingLight.intensity = state.gearDown && state.pos.y < 260 ? 900 : 0;
  g.visible = !state.hidden;
}
