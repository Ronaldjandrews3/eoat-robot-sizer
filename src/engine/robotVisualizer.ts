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
    primary: 0xf2b705,
    secondary: 0x1e2228,
    accent: 0x13161b,
    base: 0x191d23,
    metalness: 0.3,
    roughness: 0.34,
  },
  ABB: {
    primary: 0xdce0e6,
    secondary: 0x242932,
    accent: 0xe52521,
    base: 0x1e2229,
    metalness: 0.32,
    roughness: 0.3,
  },
  KUKA: {
    primary: 0xf45b18,
    secondary: 0x1a1e24,
    accent: 0x12151a,
    base: 0x181b21,
    metalness: 0.28,
    roughness: 0.34,
  },
  Yaskawa: {
    primary: 0x0a74cc,
    secondary: 0x1b212b,
    accent: 0xd8dee9,
    base: 0x171c24,
    metalness: 0.34,
    roughness: 0.32,
  },
  'Universal Robots': {
    primary: 0xc8d0dc,
    secondary: 0x242a33,
    accent: 0x2b7fff,
    base: 0x2f3642,
    metalness: 0.68,
    roughness: 0.24,
  },
  Kawasaki: {
    primary: 0xe2e6ec,
    secondary: 0x1a1e24,
    accent: 0x16a34a,
    base: 0x191c22,
    metalness: 0.3,
    roughness: 0.32,
  },
};

export interface ArticulatedRobotRig {
  root: THREE.Group;
  /** Group whose local origin is the J6 mounting flange face with +Z pointing outward into the EOAT */
  flangeMount: THREE.Group;
  reachSphere: THREE.Mesh;
  homeHeightM: number;
  setJointAngles: (
    j1: number,
    j2: number,
    j3: number,
    j4: number,
    j5: number,
    j6: number
  ) => void;
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function makeMat(
  color: number,
  metalness: number,
  roughness: number
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    envMapIntensity: 1.12,
  });
}

/**
 * Builds a clean, beveled tapered industrial arm casting along +Z (from 0 to length)
 * in the XZ plane, extruded symmetrically across Y.
 */
function makeTaperedArmGeometry(
  length: number,
  rBottom: number,
  rTop: number,
  thickness: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-rBottom, 0);
  shape.lineTo(rBottom, 0);
  shape.lineTo(rTop, length);
  shape.lineTo(-rTop, length);
  shape.closePath();

  const bevel = Math.min(thickness * 0.14, rTop * 0.18, 0.014);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, thickness - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  // ExtrudeGeometry extrudes in XY along +Z. Map shape-X -> world-X, shape-Y -> world-Z, extrude-Z -> world-Y!
  geom.translate(0, 0, -(thickness - bevel * 2) * 0.5);
  geom.rotateX(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a scale-accurate, mechanically joined, articulated 3D model of the selected
 * industrial robot or cobot in Z-up coordinates (factory floor Z = 0), with `flangeMount`
 * positioned at the exact J6 ISO 9409-1 mounting interface (+Z outward into the EOAT).
 */
export function buildArticulatedRobotRig(robot: RobotSpec): ArticulatedRobotRig {
  const livery = OEM_LIVERIES[robot.oem];
  const isCobot = robot.collaborative;

  const primaryColor =
    isCobot && (robot.oem === 'FANUC' || robot.oem === 'ABB')
      ? 0xe2e6ec
      : livery.primary;

  const primaryMat = makeMat(primaryColor, livery.metalness, livery.roughness);
  const darkMat = makeMat(livery.secondary, 0.5, 0.38);
  const accentMat = makeMat(livery.accent, 0.35, 0.32);
  const baseMat = makeMat(livery.base, 0.52, 0.42);
  const chromeMat = makeMat(0xcbd5e1, 0.88, 0.2);

  const reachM = robot.reachMm * 0.001;
  const d6M = Math.max(0.06, robot.d6OffsetMm * 0.001);
  const flangeR = Math.max(0.032, robot.flangeBoltCircleMm * 0.0005 * 1.25);

  const scaleFactor = Math.max(0.45, Math.min(2.35, Math.pow(robot.payloadKg / 50, 0.24)));
  const baseR = Math.max(0.085, Math.min(0.46, (isCobot ? 0.092 : 0.205) * scaleFactor));
  const baseH = Math.max(0.14, reachM * (isCobot ? 0.14 : 0.19));
  const l2 = reachM * 0.43;
  const l3 = reachM * 0.39;
  const armR = Math.max(0.03, baseR * (isCobot ? 0.43 : 0.36));

  const root = new THREE.Group();
  root.name = `Robot_${robot.oem}_${robot.model}`;

  // 0. Heavy Cast Base Pedestal on Z = 0 + Floor Safety Ring
  const baseGroup = new THREE.Group();
  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR * 1.3, baseR * 1.38, baseH * 0.14, 32).rotateX(
      Math.PI / 2
    ),
    baseMat
  );
  basePlate.position.z = baseH * 0.07;
  baseGroup.add(basePlate);

  // Subtle industrial hazard base ring painted on the floor around mounting pedestal
  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(baseR * 1.48, baseR * 1.56, 48),
    new THREE.MeshBasicMaterial({
      color: 0xf0a818,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    })
  );
  floorRing.position.z = 0.003;
  baseGroup.add(floorRing);

  // 8 machined anchor bolts
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.055, baseR * 0.055, baseH * 0.18, 6).rotateX(
        Math.PI / 2
      ),
      chromeMat
    );
    bolt.position.set(Math.cos(a) * baseR * 1.18, Math.sin(a) * baseR * 1.18, baseH * 0.1);
    baseGroup.add(bolt);
  }

  const basePedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR * 0.88, baseR * 1.06, baseH * 0.64, 32).rotateX(
      Math.PI / 2
    ),
    baseMat
  );
  basePedestal.position.z = baseH * 0.44;
  baseGroup.add(basePedestal);

  // Machined slewing ring seam between fixed base and J1 turret
  const slewRing = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR * 0.91, baseR * 0.91, baseH * 0.06, 32).rotateX(
      Math.PI / 2
    ),
    chromeMat
  );
  slewRing.position.z = baseH * 0.76;
  baseGroup.add(slewRing);
  root.add(baseGroup);

  // 1. J1 Rotating Waist Turret
  const j1Pivot = new THREE.Group();
  j1Pivot.position.set(0, 0, baseH * 0.78);
  root.add(j1Pivot);

  const turretH = baseH * 0.48;
  const turret = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR * 0.84, baseR * 0.89, turretH, 32).rotateX(Math.PI / 2),
    primaryMat
  );
  turret.position.z = turretH * 0.5;
  j1Pivot.add(turret);

  const j2Z = turretH * (isCobot ? 1.1 : 1.32);
  const j2ForwardOffset = isCobot ? 0 : baseR * 0.36;

  if (!isCobot) {
    // Sculpted twin shoulder clevis cheeks cradling the J2 drum cleanly
    const cheekSpacing = armR * 1.25;
    const cheekGeom = makeTaperedArmGeometry(j2Z - turretH * 0.4, baseR * 0.72, armR * 1.48, armR * 0.55);
    const leftCheek = new THREE.Mesh(cheekGeom, primaryMat);
    leftCheek.position.set(j2ForwardOffset * 0.45, cheekSpacing, turretH * 0.45);
    const rightCheek = new THREE.Mesh(cheekGeom, primaryMat);
    rightCheek.position.set(j2ForwardOffset * 0.45, -cheekSpacing, turretH * 0.45);
    j1Pivot.add(leftCheek, rightCheek);

    // Rear J1/J2 counterweight drum & servo housing
    const counterWeight = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.44, baseR * 0.44, baseR * 1.4, 24),
      darkMat
    );
    counterWeight.position.set(-baseR * 0.58, 0, turretH * 0.85);
    j1Pivot.add(counterWeight);

    // OEM collar stripe
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.9, baseR * 0.9, turretH * 0.12, 32).rotateX(
        Math.PI / 2
      ),
      accentMat
    );
    stripe.position.z = turretH * 0.14;
    j1Pivot.add(stripe);
  }

  // 2. J2 Shoulder Pitch Pivot
  const j2Pivot = new THREE.Group();
  j2Pivot.position.set(j2ForwardOffset, 0, j2Z);
  j1Pivot.add(j2Pivot);

  const j2Drum = new THREE.Mesh(
    new THREE.CylinderGeometry(armR * 1.52, armR * 1.52, armR * 3.15, 28),
    isCobot ? darkMat : primaryMat
  );
  j2Pivot.add(j2Drum);

  const j2CapL = new THREE.Mesh(
    new THREE.CylinderGeometry(armR * 1.22, armR * 1.22, armR * 0.26, 24),
    accentMat
  );
  j2CapL.position.y = armR * 1.62;
  const j2CapR = j2CapL.clone();
  j2CapR.position.y = -armR * 1.62;
  j2Pivot.add(j2CapL, j2CapR);

  // Upper Arm Link (J2 -> J3)
  if (isCobot) {
    const tube2 = new THREE.Mesh(
      new THREE.CylinderGeometry(armR * 0.88, armR * 0.94, l2, 24).rotateX(Math.PI / 2),
      primaryMat
    );
    tube2.position.set(0, armR * 1.15, l2 * 0.5);
    j2Pivot.add(tube2);
  } else {
    // Tapered beveled cast upper arm seamlessly connecting J2 drum to J3 drum
    const armGeom = makeTaperedArmGeometry(l2, armR * 1.38, armR * 1.05, armR * 1.75);
    const armMesh = new THREE.Mesh(armGeom, primaryMat);
    j2Pivot.add(armMesh);

    // Side structural dark dresspack conduit along back edge
    const conduit = new THREE.Mesh(
      new THREE.CylinderGeometry(armR * 0.3, armR * 0.3, l2 * 0.82, 16).rotateX(Math.PI / 2),
      darkMat
    );
    conduit.position.set(-armR * 1.12, armR * 0.45, l2 * 0.48);
    j2Pivot.add(conduit);

    // Hydraulic / spring gravity balancer cylinder on side of Link 2
    const balancer = new THREE.Mesh(
      new THREE.CylinderGeometry(armR * 0.42, armR * 0.42, l2 * 0.44, 18).rotateX(Math.PI / 2),
      darkMat
    );
    balancer.position.set(-armR * 0.82, -armR * 1.18, l2 * 0.24);
    j2Pivot.add(balancer);
  }

  // 3. J3 Elbow Pitch Pivot
  const j3Pivot = new THREE.Group();
  j3Pivot.position.set(0, isCobot ? armR * 1.15 : 0, l2);
  j2Pivot.add(j3Pivot);

  const j3Drum = new THREE.Mesh(
    new THREE.CylinderGeometry(armR * 1.28, armR * 1.28, armR * 2.55, 28),
    isCobot ? darkMat : primaryMat
  );
  j3Pivot.add(j3Drum);

  const j3CapL = new THREE.Mesh(
    new THREE.CylinderGeometry(armR * 0.98, armR * 0.98, armR * 0.24, 24),
    accentMat
  );
  j3CapL.position.y = armR * 1.32;
  const j3CapR = j3CapL.clone();
  j3CapR.position.y = -armR * 1.32;
  j3Pivot.add(j3CapL, j3CapR);

  if (!isCobot) {
    // Sleek rear J4/J5/J6 servo motor housing pack behind J3 elbow
    const motorHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(armR * 0.86, armR * 0.96, armR * 2.6, 20).rotateZ(Math.PI / 2),
      darkMat
    );
    motorHousing.position.set(-armR * 1.25, 0, armR * 0.24);
    j3Pivot.add(motorHousing);
  }

  // 4. J4 Forearm Roll Pivot (along +X from J3 -> J5)
  const j4Pivot = new THREE.Group();
  j4Pivot.position.set(0, isCobot ? -armR * 0.95 : 0, isCobot ? 0 : armR * 0.24);
  j3Pivot.add(j4Pivot);

  const forearmR1 = armR * (isCobot ? 0.76 : 0.92);
  const forearmR2 = armR * (isCobot ? 0.7 : 0.62);
  const forearm = new THREE.Mesh(
    new THREE.CylinderGeometry(forearmR2, forearmR1, l3, 28).rotateZ(-Math.PI / 2),
    primaryMat
  );
  forearm.position.set(l3 * 0.5, 0, 0);
  j4Pivot.add(forearm);

  // Machined J4 rotation collar ring
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(forearmR1 * 0.97, forearmR1 * 0.97, l3 * 0.08, 28).rotateZ(
      -Math.PI / 2
    ),
    darkMat
  );
  collar.position.set(l3 * 0.3, 0, 0);
  j4Pivot.add(collar);

  // Twin wrist fork ears at tip of forearm leading cleanly into J5 drum
  const wristR = Math.max(flangeR * 0.88, forearmR2 * 1.04);
  if (!isCobot) {
    const forkEarGeom = new THREE.BoxGeometry(wristR * 1.9, wristR * 0.36, wristR * 1.3);
    const earL = new THREE.Mesh(forkEarGeom, darkMat);
    earL.position.set(l3 - wristR * 0.45, wristR * 0.92, 0);
    const earR = new THREE.Mesh(forkEarGeom, darkMat);
    earR.position.set(l3 - wristR * 0.45, -wristR * 0.92, 0);
    j4Pivot.add(earL, earR);
  }

  // 5. J5 Wrist Pitch Pivot
  const j5Pivot = new THREE.Group();
  j5Pivot.position.set(l3, 0, 0);
  j4Pivot.add(j5Pivot);

  const j5Drum = new THREE.Mesh(
    new THREE.CylinderGeometry(wristR, wristR, wristR * 1.72, 28),
    darkMat
  );
  j5Pivot.add(j5Drum);

  const j5CapL = new THREE.Mesh(
    new THREE.CylinderGeometry(wristR * 0.72, wristR * 0.72, wristR * 0.22, 20),
    accentMat
  );
  j5CapL.position.y = wristR * 0.92;
  const j5CapR = j5CapL.clone();
  j5CapR.position.y = -wristR * 0.92;
  j5Pivot.add(j5CapL, j5CapR);

  // 6. J6 Mounting Flange Interface at exact d6 offset along +X -> local +Z outward
  const j6Pivot = new THREE.Group();
  j6Pivot.position.set(d6M, 0, 0);
  j6Pivot.rotation.set(0, Math.PI / 2, 0);
  j5Pivot.add(j6Pivot);

  const quillLen = Math.max(0.02, d6M - 0.016);
  const quill = new THREE.Mesh(
    new THREE.CylinderGeometry(flangeR * 0.82, wristR * 0.8, quillLen, 28).rotateX(
      Math.PI / 2
    ),
    darkMat
  );
  quill.position.z = -d6M * 0.5;
  j6Pivot.add(quill);

  // Precision machined ISO 9409-1 Steel Flange Plate
  const flangeH = 0.016;
  const flangePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(flangeR, flangeR, flangeH, 32).rotateX(Math.PI / 2),
    chromeMat
  );
  flangePlate.position.z = -flangeH * 0.5;
  j6Pivot.add(flangePlate);

  const flangeMount = new THREE.Group();
  j6Pivot.add(flangeMount);

  // Reach Envelope Dome
  const reachSphere = new THREE.Mesh(
    new THREE.SphereGeometry(reachM, 36, 24),
    new THREE.MeshBasicMaterial({
      color: 0xff4518,
      transparent: true,
      opacity: 0.08,
      wireframe: true,
      depthWrite: false,
    })
  );
  reachSphere.name = 'ReachEnvelopeSphere';
  reachSphere.position.set(j2ForwardOffset, 0, baseH * 0.78 + j2Z);
  reachSphere.visible = false;
  root.add(reachSphere);

  enableShadows(root);
  reachSphere.castShadow = false;
  reachSphere.receiveShadow = false;
  floorRing.castShadow = false;
  floorRing.receiveShadow = false;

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

  setJointAngles(0, 0.22, -0.2, 0, Math.PI / 2 - 0.02, Math.PI / 2);

  return {
    root,
    flangeMount,
    reachSphere,
    homeHeightM: baseH + l2 * 0.9,
    setJointAngles,
  };
}
