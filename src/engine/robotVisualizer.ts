import * as THREE from 'three';
import type { RobotOem, RobotSpec } from '../types/cad';

export interface OemLivery {
  primary: number;
  secondary: number;
  accent: number;
  base: number;
  metalness: number;
  roughness: number;
}

export const OEM_LIVERIES: Record<RobotOem, OemLivery> = {
  FANUC: {
    primary: 0xf0b400, // Classic FANUC industrial yellow
    secondary: 0x22262c,
    accent: 0x181b20,
    base: 0x1c2026,
    metalness: 0.25,
    roughness: 0.36,
  },
  ABB: {
    primary: 0xe6e8ec, // ABB Graphite White
    secondary: 0x2a2f38,
    accent: 0xdc2626,
    base: 0x242830,
    metalness: 0.28,
    roughness: 0.32,
  },
  KUKA: {
    primary: 0xf26522, // KUKA signature orange
    secondary: 0x1e2228,
    accent: 0x14171c,
    base: 0x1b1f25,
    metalness: 0.24,
    roughness: 0.36,
  },
  Yaskawa: {
    primary: 0x0066b3, // Motoman Blue
    secondary: 0x1e2530,
    accent: 0xe5e7eb,
    base: 0x1b212a,
    metalness: 0.3,
    roughness: 0.34,
  },
  'Universal Robots': {
    primary: 0xd1d7e0, // Brushed anodized silver tubes
    secondary: 0x2b313a,
    accent: 0x2563eb, // UR signature blue end-caps
    base: 0x3b424d,
    metalness: 0.62,
    roughness: 0.26,
  },
  Kawasaki: {
    primary: 0xf1f3f6,
    secondary: 0x1d2128,
    accent: 0x059669,
    base: 0x1c2026,
    metalness: 0.25,
    roughness: 0.34,
  },
};

export interface ArticulatedRobotRig {
  root: THREE.Group;
  /** Group whose local origin is the J6 mounting flange face with +Z pointing outward into the EOAT */
  flangeMount: THREE.Group;
  reachSphere: THREE.Mesh;
  /** Approximate vertical height of J6 flange in default home pose (meters) */
  homeHeightM: number;
  /** Updates joint angles (radians) in real time at 60fps */
  setJointAngles: (j1: number, j2: number, j3: number, j4: number, j5: number, j6: number) => void;
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function makeMat(color: number, metalness: number, roughness: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    envMapIntensity: 0.95,
  });
}

/**
 * Builds a scale-accurate, articulated 3D model of the selected industrial robot or cobot
 * in Z-up CAD coordinates (factory floor at Z = 0), with `flangeMount` positioned at the
 * exact J6 ISO 9409-1 mounting interface (+Z outward into the EOAT).
 */
export function buildArticulatedRobotRig(robot: RobotSpec): ArticulatedRobotRig {
  const livery = OEM_LIVERIES[robot.oem];
  const isCobot = robot.collaborative;

  // Override FANUC CRX / ABB GoFa cobot liveries to sleek industrial white
  const primaryColor =
    isCobot && (robot.oem === 'FANUC' || robot.oem === 'ABB')
      ? 0xf3f4f6
      : livery.primary;

  const primaryMat = makeMat(primaryColor, livery.metalness, livery.roughness);
  const darkMat = makeMat(livery.secondary, 0.45, 0.42);
  const accentMat = makeMat(livery.accent, 0.3, 0.35);
  const baseMat = makeMat(livery.base, 0.45, 0.46);
  const chromeMat = makeMat(0xcbd5e1, 0.85, 0.22);

  // Real physical proportions scaled from datasheet reach & payload class
  const reachM = robot.reachMm * 0.001;
  const d6M = Math.max(0.06, robot.d6OffsetMm * 0.001);
  const flangeR = Math.max(0.032, (robot.flangeBoltCircleMm * 0.0005) * 1.25);

  // Scale link thickness smoothly from payload mass (3 kg cobot -> 1700 kg titan)
  const scaleFactor = Math.max(0.45, Math.min(2.4, Math.pow(robot.payloadKg / 50, 0.24)));
  const baseR = Math.max(0.085, Math.min(0.48, (isCobot ? 0.095 : 0.21) * scaleFactor));
  const baseH = Math.max(0.14, reachM * (isCobot ? 0.14 : 0.19));
  const l2 = reachM * 0.44; // Upper arm (J2 -> J3)
  const l3 = reachM * 0.39; // Forearm (J3 -> J5 wrist center)
  const armR = Math.max(0.032, baseR * (isCobot ? 0.44 : 0.36));

  const root = new THREE.Group();
  root.name = `Robot_${robot.oem}_${robot.model}`;

  // 0. Base floor pedestal (fixed on Z=0)
  const baseGroup = new THREE.Group();
  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR * 1.28, baseR * 1.36, baseH * 0.16, 32).rotateX(Math.PI / 2),
    baseMat
  );
  basePlate.position.z = baseH * 0.08;
  baseGroup.add(basePlate);

  // 8 anchor bolts around base ring
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.055, baseR * 0.055, baseH * 0.2, 10).rotateX(
        Math.PI / 2
      ),
      chromeMat
    );
    bolt.position.set(Math.cos(a) * baseR * 1.16, Math.sin(a) * baseR * 1.16, baseH * 0.11);
    baseGroup.add(bolt);
  }

  const basePedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR * 0.92, baseR * 1.05, baseH * 0.62, 32).rotateX(Math.PI / 2),
    baseMat
  );
  basePedestal.position.z = baseH * 0.45;
  baseGroup.add(basePedestal);
  root.add(baseGroup);

  // 1. J1 Rotating Waist Turret (rotates around Z)
  const j1Pivot = new THREE.Group();
  j1Pivot.position.set(0, 0, baseH * 0.76);
  root.add(j1Pivot);

  const turretH = baseH * 0.52;
  const turret = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR * 0.84, baseR * 0.92, turretH, 28).rotateX(Math.PI / 2),
    primaryMat
  );
  turret.position.z = turretH * 0.5;
  j1Pivot.add(turret);

  if (!isCobot) {
    // Industrial cast shoulder yoke & rear counterweight drum
    const yoke = new THREE.Mesh(
      new THREE.BoxGeometry(baseR * 1.55, baseR * 1.25, turretH * 1.15),
      primaryMat
    );
    yoke.position.set(baseR * 0.12, 0, turretH * 0.95);
    j1Pivot.add(yoke);

    const counterWeight = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.48, baseR * 0.48, baseR * 1.32, 20),
      darkMat
    );
    counterWeight.position.set(-baseR * 0.58, 0, turretH * 0.85);
    j1Pivot.add(counterWeight);

    // OEM accent stripe on waist
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.935, baseR * 0.935, turretH * 0.14, 28).rotateX(
        Math.PI / 2
      ),
      accentMat
    );
    stripe.position.z = turretH * 0.12;
    j1Pivot.add(stripe);
  }

  // 2. J2 Shoulder Pitch Pivot (rotates around Y; +angle pitches forward toward +X)
  const j2Pivot = new THREE.Group();
  const j2ForwardOffset = isCobot ? 0 : baseR * 0.42;
  j2Pivot.position.set(j2ForwardOffset, 0, turretH * (isCobot ? 1.1 : 1.32));
  j1Pivot.add(j2Pivot);

  // J2 Joint Housing Drum (aligned along Y)
  const j2Drum = new THREE.Mesh(
    new THREE.CylinderGeometry(armR * 1.55, armR * 1.55, armR * 3.1, 24),
    isCobot ? darkMat : primaryMat
  );
  j2Pivot.add(j2Drum);

  const j2CapLeft = new THREE.Mesh(
    new THREE.CylinderGeometry(armR * 1.3, armR * 1.3, armR * 0.28, 24),
    accentMat
  );
  j2CapLeft.position.y = armR * 1.6;
  const j2CapRight = j2CapLeft.clone();
  j2CapRight.position.y = -armR * 1.6;
  j2Pivot.add(j2CapLeft, j2CapRight);

  // Upper arm link extending along +Z from J2 to J3
  if (isCobot) {
    const tube2 = new THREE.Mesh(
      new THREE.CylinderGeometry(armR * 0.92, armR * 0.98, l2, 24).rotateX(Math.PI / 2),
      primaryMat
    );
    tube2.position.set(0, armR * 1.1, l2 * 0.5);
    j2Pivot.add(tube2);
  } else {
    // Tapered sculptural industrial casting for Link 2
    const beam2 = new THREE.Mesh(
      new THREE.BoxGeometry(armR * 2.15, armR * 1.65, l2 * 0.96),
      primaryMat
    );
    beam2.position.set(0, 0, l2 * 0.5);
    j2Pivot.add(beam2);

    // Side structural dark dresspack conduit along upper arm
    const conduit = new THREE.Mesh(
      new THREE.CylinderGeometry(armR * 0.34, armR * 0.34, l2 * 0.85, 14).rotateX(Math.PI / 2),
      darkMat
    );
    conduit.position.set(-armR * 1.15, armR * 0.45, l2 * 0.48);
    j2Pivot.add(conduit);
  }

  // 3. J3 Elbow Pitch Pivot (at top of Link 2; rotates around Y)
  const j3Pivot = new THREE.Group();
  j3Pivot.position.set(0, isCobot ? armR * 1.1 : 0, l2);
  j2Pivot.add(j3Pivot);

  const j3Drum = new THREE.Mesh(
    new THREE.CylinderGeometry(armR * 1.32, armR * 1.32, armR * 2.65, 24),
    isCobot ? darkMat : primaryMat
  );
  j3Pivot.add(j3Drum);

  const j3Cap = new THREE.Mesh(
    new THREE.CylinderGeometry(armR * 1.05, armR * 1.05, armR * 0.25, 24),
    accentMat
  );
  j3Cap.position.y = armR * 1.38;
  j3Pivot.add(j3Cap);

  if (!isCobot) {
    // Rear elbow servo pack
    const rearPack = new THREE.Mesh(
      new THREE.BoxGeometry(armR * 2.4, armR * 1.55, armR * 1.95),
      darkMat
    );
    rearPack.position.set(-armR * 1.45, 0, armR * 0.35);
    j3Pivot.add(rearPack);
  }

  // 4. J4 Forearm Roll Pivot (extends along +X from J3 toward J5 wrist center!)
  const j4Pivot = new THREE.Group();
  j4Pivot.position.set(0, isCobot ? -armR * 0.95 : 0, isCobot ? 0 : armR * 0.42);
  j3Pivot.add(j4Pivot);

  const forearmR1 = armR * (isCobot ? 0.78 : 0.88);
  const forearmR2 = armR * (isCobot ? 0.72 : 0.62);
  const forearm = new THREE.Mesh(
    new THREE.CylinderGeometry(forearmR2, forearmR1, l3, 24).rotateZ(-Math.PI / 2),
    primaryMat
  );
  forearm.position.set(l3 * 0.5, 0, 0);
  j4Pivot.add(forearm);

  // Dresspack collar ring mid-forearm
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(forearmR1 * 0.98, forearmR1 * 0.98, l3 * 0.08, 24).rotateZ(
      -Math.PI / 2
    ),
    darkMat
  );
  collar.position.set(l3 * 0.32, 0, 0);
  j4Pivot.add(collar);

  // 5. J5 Wrist Pitch Pivot (at end of forearm, distance l3 along +X; rotates around Y)
  const j5Pivot = new THREE.Group();
  j5Pivot.position.set(l3, 0, 0);
  j4Pivot.add(j5Pivot);

  const wristR = Math.max(flangeR * 0.92, forearmR2 * 1.05);
  const j5Drum = new THREE.Mesh(
    new THREE.CylinderGeometry(wristR, wristR, wristR * 2.1, 24),
    darkMat
  );
  j5Pivot.add(j5Drum);

  const j5CapL = new THREE.Mesh(
    new THREE.CylinderGeometry(wristR * 0.76, wristR * 0.76, wristR * 0.22, 20),
    accentMat
  );
  j5CapL.position.y = wristR * 1.08;
  const j5CapR = j5CapL.clone();
  j5CapR.position.y = -wristR * 1.08;
  j5Pivot.add(j5CapL, j5CapR);

  // Wrist neck from J5 pivot along +X to J6 mounting flange at distance d6M
  // Rotate neck so local flangeMount has +Z pointing OUTWARD along the wrist axis!
  const j6Pivot = new THREE.Group();
  j6Pivot.position.set(d6M, 0, 0);
  // Align local +Z of flangeMount with forearm +X (rotate +90° around Y)
  j6Pivot.rotation.set(0, Math.PI / 2, 0);
  j5Pivot.add(j6Pivot);

  // Wrist output quill between J5 (local z = -d6M) and J6 flange face (local z = 0)
  const quillLen = Math.max(0.02, d6M - 0.015);
  const quill = new THREE.Mesh(
    new THREE.CylinderGeometry(flangeR * 0.78, wristR * 0.84, quillLen, 24).rotateX(Math.PI / 2),
    darkMat
  );
  quill.position.z = -d6M * 0.5;
  j6Pivot.add(quill);

  // Precision machined steel ISO 9409-1 J6 Mounting Flange Plate (z: -16mm to 0)
  const flangeH = 0.016;
  const flangePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(flangeR, flangeR, flangeH, 32).rotateX(Math.PI / 2),
    chromeMat
  );
  flangePlate.position.z = -flangeH * 0.5;
  j6Pivot.add(flangePlate);

  // Rotating J6 flange anchor where the user's EOAT CAD assembly mounts flush at z = 0!
  const flangeMount = new THREE.Group();
  j6Pivot.add(flangeMount);

  // Subtle translucent Reach Envelope Dome centered on J2 shoulder
  const reachSphere = new THREE.Mesh(
    new THREE.SphereGeometry(reachM, 36, 24),
    new THREE.MeshBasicMaterial({
      color: 0x2563eb,
      transparent: true,
      opacity: 0.045,
      wireframe: true,
      depthWrite: false,
    })
  );
  reachSphere.name = 'ReachEnvelopeSphere';
  reachSphere.position.set(j2ForwardOffset, 0, baseH * 0.76 + turretH * 1.2);
  reachSphere.visible = false;
  root.add(reachSphere);

  enableShadows(root);
  reachSphere.castShadow = false;
  reachSphere.receiveShadow = false;

  const setJointAngles = (
    j1: number,
    j2: number,
    j3: number,
    j4: number,
    j5: number,
    j6: number
  ) => {
    j1Pivot.rotation.z = j1;
    j2Pivot.rotation.y = j2;
    j3Pivot.rotation.y = j3;
    j4Pivot.rotation.x = j4;
    j5Pivot.rotation.y = j5;
    flangeMount.rotation.z = j6;
  };

  // Classic catalog industrial presentation pose: forward shoulder reach, level forearm, J5 vertical down, J6 clocked 90° for arm clearance
  setJointAngles(0, 0.22, -0.2, 0, Math.PI / 2 - 0.02, Math.PI / 2);

  return {
    root,
    flangeMount,
    reachSphere,
    homeHeightM: baseH + l2 * 0.9,
    setJointAngles,
  };
}
