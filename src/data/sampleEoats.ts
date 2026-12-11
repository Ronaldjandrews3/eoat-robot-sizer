import * as THREE from 'three';
import { computeRawBounds } from '../engine/cadLoader';
import type { CadPart, LoadedCadModel } from '../types/cad';

interface PrimitivePartSpec {
  name: string;
  geometry: THREE.BufferGeometry;
  materialId: string;
  color: [number, number, number];
  position?: [number, number, number];
  rotation?: [number, number, number];
}

function buildPartFromGeometry(spec: PrimitivePartSpec, index: number): CadPart {
  const geom = spec.geometry.clone();
  const matrix = new THREE.Matrix4();
  const euler = new THREE.Euler(
    spec.rotation?.[0] ?? 0,
    spec.rotation?.[1] ?? 0,
    spec.rotation?.[2] ?? 0,
    'XYZ'
  );
  const pos = new THREE.Vector3(
    spec.position?.[0] ?? 0,
    spec.position?.[1] ?? 0,
    spec.position?.[2] ?? 0
  );
  matrix.compose(pos, new THREE.Quaternion().setFromEuler(euler), new THREE.Vector3(1, 1, 1));
  geom.applyMatrix4(matrix);
  geom.computeVertexNormals();

  const posAttr = geom.getAttribute('position');
  const normAttr = geom.getAttribute('normal');
  const idxAttr = geom.getIndex();

  const positions = new Float32Array(posAttr.array as ArrayLike<number>);
  const normals = normAttr ? new Float32Array(normAttr.array as ArrayLike<number>) : undefined;
  const indices = idxAttr ? new Uint32Array(idxAttr.array as ArrayLike<number>) : undefined;
  const triangleCount = indices ? indices.length / 3 : positions.length / 9;

  geom.dispose();
  spec.geometry.dispose();

  return {
    id: `sample-part-${index}`,
    name: spec.name,
    positions,
    indices,
    normals,
    color: spec.color,
    materialId: spec.materialId,
    included: true,
    triangleCount,
  };
}

/**
 * Helper to create a cylinder oriented along the Z axis (default Three.js cylinder is along Y).
 */
function zCylinder(rTop: number, rBot: number, height: number, segs = 28): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBot, height, segs);
  g.rotateX(Math.PI / 2);
  return g;
}

export interface SampleEoatDefinition {
  id: string;
  label: string;
  shortTag: string;
  tagline: string;
  build: () => LoadedCadModel;
}

function createVacuumPalletizerModel(): LoadedCadModel {
  const specs: PrimitivePartSpec[] = [
    // ISO-125 Aluminum Robot Mounting Flange Plate (z: 0..16mm)
    {
      name: 'ISO125_Adapter_Flange_Al6061',
      geometry: zCylinder(85, 85, 16, 32),
      materialId: 'al-6061',
      color: [0.54, 0.62, 0.72],
      position: [0, 0, 8],
    },
    // Center gusset riser block (z: 16..70mm)
    {
      name: 'Center_Manifold_Riser_Al6061',
      geometry: new THREE.BoxGeometry(150, 120, 54),
      materialId: 'al-6061',
      color: [0.68, 0.74, 0.82],
      position: [0, 0, 43],
    },
    // Vacuum generator / Venturi manifold assembly mounted on side
    {
      name: 'SMC_Vacuum_Venturi_Manifold',
      geometry: new THREE.BoxGeometry(140, 82, 58),
      materialId: 'pneumatic-assy',
      color: [0.22, 0.5, 0.85],
      position: [0, 98, 45],
    },
    // Primary longitudinal 50x50 extruded Aluminum main spine (1720 mm wide!)
    {
      name: 'Main_Spine_Beam_50x50_Extrusion',
      geometry: new THREE.BoxGeometry(1720, 50, 50),
      materialId: 'al-extrusion',
      color: [0.78, 0.82, 0.88],
      position: [0, 0, 95],
    },
    // 4 transverse 40x40 crossbars (780 mm span)
    ...[-760, -255, 255, 760].map(
      (xPos, i): PrimitivePartSpec => ({
        name: `Crossbar_Beam_${i + 1}_AlExtrusion`,
        geometry: new THREE.BoxGeometry(40, 780, 40),
        materialId: 'al-extrusion',
        color: [0.74, 0.79, 0.86],
        position: [xPos, 0, 140],
      })
    ),
    // Outer protective guard rails (wide perimeter adds realistic J6 rotational inertia)
    {
      name: 'Perimeter_Guard_Rail_Front_AlExtrusion',
      geometry: new THREE.BoxGeometry(1720, 18, 26),
      materialId: 'al-extrusion',
      color: [0.92, 0.62, 0.14],
      position: [0, 385, 140],
    },
    {
      name: 'Perimeter_Guard_Rail_Rear_AlExtrusion',
      geometry: new THREE.BoxGeometry(1720, 18, 26),
      materialId: 'al-extrusion',
      color: [0.92, 0.62, 0.14],
      position: [0, -385, 140],
    },
  ];

  // 8 spring-loaded stainless plungers + NBR bellows suction cups
  const cupXs = [-760, -255, 255, 760];
  const cupYs = [-345, 345];
  let cupNum = 1;
  for (const cx of cupXs) {
    for (const cy of cupYs) {
      specs.push({
        name: `Spring_Plunger_Stem_${cupNum}_SS304`,
        geometry: zCylinder(11, 11, 68, 16),
        materialId: 'ss-304',
        color: [0.6, 0.66, 0.72],
        position: [cx, cy, 194],
      });
      specs.push({
        name: `Bellows_Vacuum_Cup_${cupNum}_NBR`,
        geometry: zCylinder(44, 24, 38, 20),
        materialId: 'elastomer',
        color: [0.1, 0.56, 0.84],
        position: [cx, cy, 247],
      });
      cupNum++;
    }
  }

  const parts = specs.map((s, i) => buildPartFromGeometry(s, i));
  const rawBounds = computeRawBounds(parts);
  return {
    id: 'sample-vacuum-palletizer',
    fileName: 'DualZone_Vacuum_Palletizer_EOAT.step',
    format: 'sample',
    defaultUnit: 'mm',
    unitConfidence: 'exact',
    parts,
    totalTriangles: parts.reduce((acc, p) => acc + p.triangleCount, 0),
    rawBounds,
    samplePreset: {
      description:
        'Wide 1.72 m dual-zone vacuum case/panel gripper — classic J6 rotational inertia trap where ~48 kg total mass fits a 60–70 kg robot, yet wide rotational inertia forces an 80–88 kg heavy-wrist arm.',
      flangeSnap: 'neg-z',
      workpiece: {
        enabled: true,
        name: '2x Wide Corrugated Master Cases',
        massKg: 22,
        shape: 'box',
        dimensionsMm: [1680, 760, 240],
        offsetFromFlangeMm: [0, 0, 386],
        autoPlaceAtTip: true,
      },
      process: {
        requiredReachMm: 2000,
        requiredRepeatabilityMm: 0.2,
        dresspackMassKg: 2.0,
        dresspackCogLzMm: 55,
        dynamicProfile: 'standard',
        safetyMarginPct: 15,
        application: 'palletizing',
        environment: 'standard',
        collaborativeOnly: false,
      },
    },
  };
}

function createCncDualChuckModel(): LoadedCadModel {
  const specs: PrimitivePartSpec[] = [
    // ISO-63 Mounting Flange Plate
    {
      name: 'ISO63_Flange_Plate_Al6061',
      geometry: zCylinder(58, 58, 18, 28),
      materialId: 'al-6061',
      color: [0.64, 0.72, 0.8],
      position: [0, 0, 9],
    },
    // Machined Y-block dual-gripper base manifold
    {
      name: 'Dual_Gripper_Y_Manifold_Al7075',
      geometry: new THREE.BoxGeometry(210, 105, 58),
      materialId: 'al-7075',
      color: [0.72, 0.78, 0.85],
      position: [0, 0, 47],
    },
    // Side pneumatic valve block
    {
      name: 'Festo_Air_Valve_Block',
      geometry: new THREE.BoxGeometry(85, 42, 46),
      materialId: 'pneumatic-assy',
      color: [0.18, 0.48, 0.84],
      position: [0, 73, 45],
    },
    // Gripper A (Raw part chuck) - angled -22° around Y
    {
      name: 'Schunk_3Jaw_Chuck_Raw_Pneumatic',
      geometry: zCylinder(54, 54, 72, 24),
      materialId: 'pneumatic-assy',
      color: [0.28, 0.52, 0.78],
      position: [-84, 0, 114],
      rotation: [0, -0.35, 0],
    },
    // Gripper B (Finished part chuck) - angled +22° around Y
    {
      name: 'Schunk_3Jaw_Chuck_Finished_Pneumatic',
      geometry: zCylinder(54, 54, 72, 24),
      materialId: 'pneumatic-assy',
      color: [0.22, 0.62, 0.56],
      position: [84, 0, 114],
      rotation: [0, 0.35, 0],
    },
  ];

  // Add 3 hardened tool-steel fingers to each chuck
  const chucks: Array<{ label: string; cx: number; rotY: number }> = [
    { label: 'Raw', cx: -102, rotY: -0.35 },
    { label: 'Finished', cx: 102, rotY: 0.35 },
  ];

  for (const ch of chucks) {
    for (let f = 0; f < 3; f++) {
      const ang = (f * 2 * Math.PI) / 3;
      const rx = Math.cos(ang) * 34;
      const ry = Math.sin(ang) * 34;
      specs.push({
        name: `Hardened_Jaw_${ch.label}_${f + 1}_ToolSteel`,
        geometry: new THREE.BoxGeometry(16, 18, 68),
        materialId: 'tool-steel',
        color: [0.36, 0.41, 0.49],
        position: [ch.cx + rx * Math.cos(ch.rotY), ry, 174 + rx * Math.sin(ch.rotY)],
        rotation: [0, ch.rotY, 0],
      });
    }
  }

  const parts = specs.map((s, i) => buildPartFromGeometry(s, i));
  const rawBounds = computeRawBounds(parts);
  return {
    id: 'sample-cnc-dual-chuck',
    fileName: 'CNC_Dual_3Jaw_Tending_EOAT.step',
    format: 'sample',
    defaultUnit: 'mm',
    unitConfidence: 'exact',
    parts,
    totalTriangles: parts.reduce((acc, p) => acc + p.triangleCount, 0),
    rawBounds,
    samplePreset: {
      description:
        'Compact 2-chuck CNC lathe/mill machine tending gripper (raw + finished billet swap) with hardened tool-steel fingers and IP67 washdown requirement.',
      flangeSnap: 'neg-z',
      workpiece: {
        enabled: true,
        name: 'Steel Drive Shaft Billet (x2 held during swap)',
        massKg: 9.5,
        shape: 'cylinder',
        dimensionsMm: [95, 95, 160],
        offsetFromFlangeMm: [0, 0, 290],
        autoPlaceAtTip: true,
      },
      process: {
        requiredReachMm: 1650,
        requiredRepeatabilityMm: 0.04,
        dresspackMassKg: 1.4,
        dresspackCogLzMm: 45,
        dynamicProfile: 'standard',
        safetyMarginPct: 15,
        application: 'machine-tending',
        environment: 'ip67',
        collaborativeOnly: false,
      },
    },
  };
}

function createCobotGripperModel(): LoadedCadModel {
  const specs: PrimitivePartSpec[] = [
    // ISO-50 Cobot flange spacer
    {
      name: 'ISO50_Cobot_Flange_Al6061',
      geometry: zCylinder(36, 36, 14, 28),
      materialId: 'al-6061',
      color: [0.7, 0.76, 0.84],
      position: [0, 0, 7],
    },
    // Electric servo parallel gripper body
    {
      name: 'Electric_2F_Actuator_Housing',
      geometry: new THREE.BoxGeometry(92, 54, 62),
      materialId: 'pneumatic-assy',
      color: [0.22, 0.56, 0.86],
      position: [0, 0, 45],
    },
    // Linear rail base
    {
      name: 'Linear_Jaw_Slide_SS304',
      geometry: new THREE.BoxGeometry(108, 22, 16),
      materialId: 'ss-304',
      color: [0.58, 0.64, 0.72],
      position: [0, 0, 84],
    },
    // 3D-printed PA12-CF left & right fingers
    {
      name: 'Finger_Left_PA12CF_3DPrint',
      geometry: new THREE.BoxGeometry(16, 26, 82),
      materialId: 'nylon-pa12-cf',
      color: [0.25, 0.28, 0.34],
      position: [-38, 0, 133],
    },
    {
      name: 'Finger_Right_PA12CF_3DPrint',
      geometry: new THREE.BoxGeometry(16, 26, 82),
      materialId: 'nylon-pa12-cf',
      color: [0.25, 0.28, 0.34],
      position: [38, 0, 133],
    },
    // Soft Delrin contact pads
    {
      name: 'Grip_Pad_Left_Delrin',
      geometry: new THREE.BoxGeometry(7, 26, 36),
      materialId: 'delrin',
      color: [0.92, 0.94, 0.96],
      position: [-27, 0, 154],
    },
    {
      name: 'Grip_Pad_Right_Delrin',
      geometry: new THREE.BoxGeometry(7, 26, 36),
      materialId: 'delrin',
      color: [0.92, 0.94, 0.96],
      position: [27, 0, 154],
    },
  ];

  const parts = specs.map((s, i) => buildPartFromGeometry(s, i));
  const rawBounds = computeRawBounds(parts);
  return {
    id: 'sample-cobot-2f',
    fileName: 'Cobot_Electric_2F_Gripper.step',
    format: 'sample',
    defaultUnit: 'mm',
    unitConfidence: 'exact',
    parts,
    totalTriangles: parts.reduce((acc, p) => acc + p.triangleCount, 0),
    rawBounds,
    samplePreset: {
      description:
        'Lightweight ISO-50 collaborative electric parallel gripper with PA12-CF printed fingers & Delrin pads for benchtop assembly and kitting.',
      flangeSnap: 'neg-z',
      workpiece: {
        enabled: true,
        name: 'Machined Sensor Module',
        massKg: 1.4,
        shape: 'box',
        dimensionsMm: [65, 55, 48],
        offsetFromFlangeMm: [0, 0, 198],
        autoPlaceAtTip: true,
      },
      process: {
        requiredReachMm: 800,
        requiredRepeatabilityMm: 0.05,
        dresspackMassKg: 0.3,
        dresspackCogLzMm: 30,
        dynamicProfile: 'gentle',
        safetyMarginPct: 15,
        application: 'collaborative',
        environment: 'standard',
        collaborativeOnly: true,
      },
    },
  };
}

function createBiwSpotClampModel(): LoadedCadModel {
  const specs: PrimitivePartSpec[] = [
    // Heavy ISO-160 steel weldment flange
    {
      name: 'ISO160_Heavy_Steel_Flange',
      geometry: zCylinder(108, 108, 22, 32),
      materialId: 'steel-1018',
      color: [0.4, 0.46, 0.54],
      position: [0, 0, 11],
    },
    // Main heavy aluminum/steel spine weldment (asymmetric offset!)
    {
      name: 'BIW_Main_Structural_Backbone_Al6061',
      geometry: new THREE.BoxGeometry(760, 110, 95),
      materialId: 'al-6061',
      color: [0.52, 0.58, 0.66],
      position: [75, 0, 69.5],
    },
    // Weld transformer / power distribution block (offset in +X and +Y)
    {
      name: 'MFDC_Weld_Transformer_BrassCu',
      geometry: new THREE.BoxGeometry(175, 145, 135),
      materialId: 'brass',
      color: [0.85, 0.56, 0.16],
      position: [120, 95, 165],
    },
    // C-frame arms extending along +Z (machined Al 7075 + steel wear caps)
    {
      name: 'C_Frame_Left_Arm_Al7075',
      geometry: new THREE.BoxGeometry(95, 80, 290),
      materialId: 'al-7075',
      color: [0.58, 0.64, 0.72],
      position: [-260, 0, 260],
    },
    {
      name: 'C_Frame_Right_Arm_Al7075',
      geometry: new THREE.BoxGeometry(95, 80, 290),
      materialId: 'al-7075',
      color: [0.58, 0.64, 0.72],
      position: [395, 0, 260],
    },
    // Dual pneumatic BIW toggle power clamps (Tunkers/Destaco style)
    {
      name: 'Destaco_PowerClamp_Left',
      geometry: new THREE.BoxGeometry(88, 98, 132),
      materialId: 'pneumatic-assy',
      color: [0.86, 0.28, 0.24],
      position: [-260, -68, 375],
    },
    {
      name: 'Destaco_PowerClamp_Right',
      geometry: new THREE.BoxGeometry(88, 98, 132),
      materialId: 'pneumatic-assy',
      color: [0.86, 0.28, 0.24],
      position: [395, -68, 375],
    },
    // Copper weld electrode tip & datum pins
    {
      name: 'Copper_Electrode_Shank_Brass',
      geometry: zCylinder(26, 18, 115, 20),
      materialId: 'brass',
      color: [0.9, 0.6, 0.2],
      position: [120, -75, 325],
    },
  ];

  const parts = specs.map((s, i) => buildPartFromGeometry(s, i));
  const rawBounds = computeRawBounds(parts);
  return {
    id: 'sample-biw-clamp',
    fileName: 'Automotive_BIW_MultiClamp_EOAT.step',
    format: 'sample',
    defaultUnit: 'mm',
    unitConfidence: 'exact',
    parts,
    totalTriangles: parts.reduce((acc, p) => acc + p.triangleCount, 0),
    rawBounds,
    samplePreset: {
      description:
        'Heavy asymmetric steel Body-in-White (BIW) handling & clamping fixture with MFDC transformer and Destaco clamps — requires 200–270 kg class automotive robot.',
      flangeSnap: 'neg-z',
      workpiece: {
        enabled: true,
        name: 'Stamped Steel Door Inner Panel',
        massKg: 26,
        shape: 'box',
        dimensionsMm: [920, 580, 95],
        offsetFromFlangeMm: [70, -40, 540],
        autoPlaceAtTip: true,
      },
      process: {
        requiredReachMm: 2500,
        requiredRepeatabilityMm: 0.08,
        dresspackMassKg: 6.5,
        dresspackCogLzMm: 95,
        dynamicProfile: 'standard',
        safetyMarginPct: 15,
        application: 'welding',
        environment: 'ip67',
        collaborativeOnly: false,
      },
    },
  };
}

function createLongReachBinPickerModel(): LoadedCadModel {
  const specs: PrimitivePartSpec[] = [
    // ISO-63 Aluminum Flange
    {
      name: 'ISO63_Mount_Flange_Al6061',
      geometry: zCylinder(50, 50, 18, 28),
      materialId: 'al-6061',
      color: [0.68, 0.74, 0.82],
      position: [0, 0, 9],
    },
    // Flange collar clamp
    {
      name: 'Tube_Collar_Clamp_Al7075',
      geometry: zCylinder(36, 36, 48, 24),
      materialId: 'al-7075',
      color: [0.56, 0.64, 0.74],
      position: [0, 0, 42],
    },
    // Long 620 mm extension wand (Aluminum 6061 boom for deep bin access)
    {
      name: 'Deep_Bin_Extension_Boom_CFRP',
      geometry: zCylinder(24, 24, 620, 24),
      materialId: 'cfrp',
      color: [0.24, 0.29, 0.36],
      position: [0, 0, 376],
    },
    // Distal wrist bracket at z=686..726mm
    {
      name: 'Distal_Tool_Head_Al6061',
      geometry: new THREE.BoxGeometry(76, 62, 42),
      materialId: 'al-6061',
      color: [0.74, 0.8, 0.88],
      position: [0, 0, 707],
    },
    // Compact parallel pneumatic gripper at distal tip
    {
      name: 'Tip_Pneumatic_Gripper_SMC',
      geometry: new THREE.BoxGeometry(84, 48, 56),
      materialId: 'pneumatic-assy',
      color: [0.22, 0.56, 0.88],
      position: [0, 0, 756],
    },
    // Hardened fingers
    {
      name: 'Bin_Finger_Left_SS304',
      geometry: new THREE.BoxGeometry(14, 22, 65),
      materialId: 'ss-304',
      color: [0.62, 0.68, 0.74],
      position: [-28, 0, 816],
    },
    {
      name: 'Bin_Finger_Right_SS304',
      geometry: new THREE.BoxGeometry(14, 22, 65),
      materialId: 'ss-304',
      color: [0.62, 0.68, 0.74],
      position: [28, 0, 816],
    },
  ];

  const parts = specs.map((s, i) => buildPartFromGeometry(s, i));
  const rawBounds = computeRawBounds(parts);
  return {
    id: 'sample-bin-picker',
    fileName: 'DeepBin_Extended_Wand_EOAT.step',
    format: 'sample',
    defaultUnit: 'mm',
    unitConfidence: 'exact',
    parts,
    totalTriangles: parts.reduce((acc, p) => acc + p.triangleCount, 0),
    rawBounds,
    samplePreset: {
      description:
        '850 mm deep-bin picking extension wand — demonstrates the Axial Moment (J5) Trap where a light ~7.5 kg total payload still overloads 10–12 kg robot wrists due to long CoG lever arm.',
      flangeSnap: 'neg-z',
      workpiece: {
        enabled: true,
        name: 'Cast Iron Gear Housing',
        massKg: 4.5,
        shape: 'cylinder',
        dimensionsMm: [110, 110, 85],
        offsetFromFlangeMm: [0, 0, 890],
        autoPlaceAtTip: true,
      },
      process: {
        requiredReachMm: 1400,
        requiredRepeatabilityMm: 0.05,
        dresspackMassKg: 0.6,
        dresspackCogLzMm: 220,
        dynamicProfile: 'high-speed',
        safetyMarginPct: 15,
        application: 'pick-place',
        environment: 'standard',
        collaborativeOnly: false,
      },
    },
  };
}

export const SAMPLE_EOATS: SampleEoatDefinition[] = [
  {
    id: 'sample-vacuum-palletizer',
    label: 'Dual-Zone Vacuum Palletizer (1.18 m)',
    shortTag: 'Inertia Trap',
    tagline: 'Wide extrusion frame + 8 cups → J5/J6 inertia forces 120–165 kg robot',
    build: createVacuumPalletizerModel,
  },
  {
    id: 'sample-cnc-dual-chuck',
    label: 'CNC Dual-Chuck Tending Gripper',
    shortTag: '25–35 kg Class',
    tagline: 'Dual 3-jaw pneumatic chucks + IP67 coolant washdown',
    build: createCncDualChuckModel,
  },
  {
    id: 'sample-cobot-2f',
    label: 'Cobot 2-Finger Electric Gripper',
    shortTag: 'Cobot / 5–10 kg',
    tagline: 'Compact ISO-50 collaborative gripper with PA12-CF fingers',
    build: createCobotGripperModel,
  },
  {
    id: 'sample-biw-clamp',
    label: 'Automotive BIW Multi-Clamp Gun',
    shortTag: '200+ kg Heavy',
    tagline: 'Asymmetric steel weldment + transformer + Destaco clamps',
    build: createBiwSpotClampModel,
  },
  {
    id: 'sample-bin-picker',
    label: 'Deep-Bin Extended Wand Gripper',
    shortTag: 'J5 Moment Trap',
    tagline: '850 mm long carbon boom → high axial J5 lever arm moment',
    build: createLongReachBinPickerModel,
  },
];
