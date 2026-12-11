import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  computeAssemblyMassProperties,
  computePartGeometryMetrics,
  createFlangeFrameFromSnap,
} from '../massProperties';
import type { CadPart, ProcessConfig, WorkpieceConfig } from '../../types/cad';

function makeBoxPart(
  name: string,
  lx: number,
  ly: number,
  lz: number,
  cx: number,
  cy: number,
  cz: number,
  materialId = 'al-6061',
  invertNormals = false
): CadPart {
  const geom = new THREE.BoxGeometry(lx, ly, lz);
  geom.translate(cx, cy, cz);
  const posAttr = geom.getAttribute('position');
  const idxAttr = geom.getIndex();
  const positions = new Float32Array(posAttr.array as ArrayLike<number>);
  let indices = idxAttr ? new Uint32Array(idxAttr.array as ArrayLike<number>) : undefined;

  if (invertNormals && indices) {
    for (let i = 0; i < indices.length; i += 3) {
      const tmp = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = tmp;
    }
  }

  geom.dispose();
  return {
    id: name,
    name,
    positions,
    indices,
    color: [0.5, 0.5, 0.5],
    materialId,
    included: true,
    triangleCount: indices ? indices.length / 3 : positions.length / 9,
  };
}

const BASE_PROCESS: ProcessConfig = {
  requiredReachMm: 1200,
  requiredRepeatabilityMm: 0.1,
  dresspackMassKg: 0,
  dresspackCogLzMm: 50,
  dynamicProfile: 'standard',
  safetyMarginPct: 0,
  application: 'any',
  environment: 'standard',
  collaborativeOnly: false,
  include4AxisPalletizers: false,
  selectedOems: [],
  fillFactor: 1.0,
  measuredMassOverrideKg: null,
};

const NO_WORKPIECE: WorkpieceConfig = {
  enabled: false,
  name: 'None',
  massKg: 0,
  shape: 'box',
  dimensionsMm: [100, 100, 100],
  offsetFromFlangeMm: [0, 0, 100],
  autoPlaceAtTip: true,
};

describe('Exact Tetrahedral Mass & Inertia Engine', () => {
  it('computes exact analytical volume, mass, CoM, and inertia for a 200mm aluminum cube', () => {
    const part = makeBoxPart('AlCube', 200, 200, 200, 0, 0, 100, 'al-6061');
    const flange = createFlangeFrameFromSnap(
      { min: [-100, -100, 0], max: [100, 100, 200], center: [0, 0, 100] },
      'mm',
      'neg-z'
    );

    const props = computeAssemblyMassProperties([part], 'mm', flange, NO_WORKPIECE, BASE_PROCESS);

    // Volume = 0.2^3 = 0.008 m^3 = 8000 cm^3; density Al 6061 = 2700 kg/m^3 -> mass = 21.6 kg
    expect(props.eoatVolumeCm3).toBeCloseTo(8000, 2);
    expect(props.eoatComputedMassKg).toBeCloseTo(21.6, 4);
    expect(props.cogLzMm).toBeCloseTo(100, 2);
    expect(props.cogLrMm).toBeCloseTo(0, 4);

    // About CoM: Ixx = Iyy = Izz = (1/6) * m * L^2 = (1/6) * 21.6 * 0.04 = 0.144 kg*m^2
    expect(props.totalInertiaCom.ixx).toBeCloseTo(0.144, 5);
    expect(props.totalInertiaCom.iyy).toBeCloseTo(0.144, 5);
    expect(props.totalInertiaCom.izz).toBeCloseTo(0.144, 5);

    // About J6 Flange (z=0, CoM at z=0.1m):
    // Ixx_flange = Ixx_com + m * 0.1^2 = 0.144 + 21.6 * 0.01 = 0.360 kg*m^2
    // Izz_flange = Izz_com = 0.144 kg*m^2
    expect(props.totalInertiaFlange.ixx).toBeCloseTo(0.36, 5);
    expect(props.totalInertiaFlange.iyy).toBeCloseTo(0.36, 5);
    expect(props.totalInertiaFlange.izz).toBeCloseTo(0.144, 5);
    expect(props.allPartsWatertight).toBe(true);
  });

  it('eliminates floating-point cancellation for automotive CAD coordinates far from origin', () => {
    // Part located at X=45,000 mm, Y=-12,000 mm, Z=8,500 mm (plant/vehicle coordinates)
    const part = makeBoxPart('FarBeam', 1000, 100, 100, 45000, -12000, 8550, 'steel-1018');
    const flange = createFlangeFrameFromSnap(
      {
        min: [44500, -12050, 8500],
        max: [45500, -11950, 8600],
        center: [45000, -12000, 8550],
      },
      'mm',
      'neg-z'
    );

    const props = computeAssemblyMassProperties([part], 'mm', flange, NO_WORKPIECE, BASE_PROCESS);

    // Volume = 1.0 * 0.1 * 0.1 = 0.01 m^3; Steel 1018 = 7870 kg/m^3 -> mass = 78.7 kg
    expect(props.eoatComputedMassKg).toBeCloseTo(78.7, 3);
    expect(props.cogLzMm).toBeCloseTo(50, 2);
    // Izz about CoM = (1/12) * 78.7 * (1.0^2 + 0.1^2) = 6.6239 kg*m^2
    expect(props.totalInertiaCom.izz).toBeCloseTo((78.7 * 1.01) / 12, 3);
  });

  it('handles inverted triangle winding normals cleanly with positive mass and inertia', () => {
    const normalCube = makeBoxPart('Normal', 100, 100, 100, 0, 0, 50, 'al-6061', false);
    const invertedCube = makeBoxPart('Inverted', 100, 100, 100, 0, 0, 50, 'al-6061', true);

    const g1 = computePartGeometryMetrics(normalCube, 'mm');
    const g2 = computePartGeometryMetrics(invertedCube, 'mm');

    expect(g2.volumeM3).toBeCloseTo(g1.volumeM3, 8);
    expect(g2.comCadM[2]).toBeCloseTo(g1.comCadM[2], 8);
    expect(g2.covAboutComM5.xx).toBeCloseTo(g1.covAboutComM5.xx, 10);
    expect(g2.isWatertight).toBe(true);
  });

  it('combines EOAT + Workpiece via Parallel Axis Theorem and supports measured mass override', () => {
    const part = makeBoxPart('Plate', 200, 200, 50, 0, 0, 25, 'al-6061');
    const flange = createFlangeFrameFromSnap(
      { min: [-100, -100, 0], max: [100, 100, 50], center: [0, 0, 25] },
      'mm',
      'neg-z'
    );
    const wp: WorkpieceConfig = {
      enabled: true,
      name: 'Block',
      massKg: 10,
      shape: 'point',
      dimensionsMm: [0, 0, 0],
      offsetFromFlangeMm: [0, 0, 225],
      autoPlaceAtTip: false,
    };

    const props = computeAssemblyMassProperties([part], 'mm', flange, wp, {
      ...BASE_PROCESS,
      measuredMassOverrideKg: 10, // Override EOAT mass to exactly 10 kg
    });

    // Equal 10 kg EOAT at z=25mm and 10 kg workpiece at z=225mm -> combined CoG at z=125mm
    expect(props.eoatEffectiveMassKg).toBeCloseTo(10, 4);
    expect(props.totalMassKg).toBeCloseTo(20, 4);
    expect(props.cogLzMm).toBeCloseTo(125, 2);
  });
});
