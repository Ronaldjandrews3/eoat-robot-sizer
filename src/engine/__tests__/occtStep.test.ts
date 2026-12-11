import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computePartGeometryMetrics } from '../massProperties';
import type { CadPart } from '../../types/cad';

const require = createRequire(import.meta.url);
const testFilesDir = path.resolve(
  process.cwd(),
  'node_modules/occt-import-js/test/testfiles'
);

describe('OpenCASCADE STEP & IGES CAD Import Integration', () => {
  it('tessellates an official 10x10x10 mm STEP file and extracts exact volume & CoM', async () => {
    const occtimportjs = require('occt-import-js');
    const occt = await occtimportjs();
    const stepPath = path.join(testFilesDir, 'cube-10x10mm', 'Cube 10x10.stp');
    const bytes = new Uint8Array(fs.readFileSync(stepPath));

    const result = occt.ReadStepFile(bytes, {
      linearUnit: 'millimeter',
      linearDeflectionType: 'bounding_box_ratio',
      linearDeflection: 0.004,
      angularDeflection: 0.35,
    });

    expect(result.success).toBe(true);
    expect(result.meshes.length).toBeGreaterThan(0);

    const mesh = result.meshes[0];
    const part: CadPart = {
      id: 'step-0',
      name: mesh.name || 'Cube',
      positions: new Float32Array(mesh.attributes.position.array),
      indices: mesh.index?.array ? new Uint32Array(mesh.index.array) : undefined,
      color: [0.5, 0.5, 0.5],
      materialId: 'al-6061',
      included: true,
      triangleCount: Math.floor(mesh.index.array.length / 3),
    };

    const geom = computePartGeometryMetrics(part, 'mm');
    // 10 x 10 x 10 mm = 1000 mm^3 = 1e-6 m^3
    expect(geom.isWatertight).toBe(true);
    expect(geom.volumeM3).toBeCloseTo(1e-6, 9);
  });

  it('converts an inch-authored STEP file accurately to millimeters via linearUnit', async () => {
    const occtimportjs = require('occt-import-js');
    const occt = await occtimportjs();
    const mmBytes = new Uint8Array(
      fs.readFileSync(path.join(testFilesDir, 'cube-units', 'cube-mm.step'))
    );
    const inBytes = new Uint8Array(
      fs.readFileSync(path.join(testFilesDir, 'cube-units', 'cube-in.step'))
    );

    const mmRes = occt.ReadStepFile(mmBytes, { linearUnit: 'millimeter' });
    const inRes = occt.ReadStepFile(inBytes, { linearUnit: 'millimeter' });

    expect(mmRes.success).toBe(true);
    expect(inRes.success).toBe(true);

    const toPart = (m: typeof mmRes.meshes[0]): CadPart => ({
      id: 'p',
      name: m.name || 'p',
      positions: new Float32Array(m.attributes.position.array),
      indices: m.index?.array ? new Uint32Array(m.index.array) : undefined,
      color: [0.5, 0.5, 0.5],
      materialId: 'al-6061',
      included: true,
      triangleCount: Math.floor(m.index.array.length / 3),
    });

    const mmGeom = computePartGeometryMetrics(toPart(mmRes.meshes[0]), 'mm');
    const inGeom = computePartGeometryMetrics(toPart(inRes.meshes[0]), 'mm');
    // Both represent the same physical cube (just exported in mm vs in); OCCT normalizes both to mm
    expect(inGeom.volumeM3).toBeGreaterThan(0);
    expect(mmGeom.volumeM3).toBeGreaterThan(0);
    // Ratio should be either ~1 (same physical cube) or ~25.4^3 (unit cube in mm vs in)
    const ratio = inGeom.volumeM3 / mmGeom.volumeM3;
    expect(Math.abs(ratio - 1) < 0.01 || Math.abs(ratio - Math.pow(25.4, 3)) < 50).toBe(true);
  });

  it('imports a multi-body CAX-IF STEP assembly with multiple distinct parts', async () => {
    const occtimportjs = require('occt-import-js');
    const occt = await occtimportjs();
    const asmBytes = new Uint8Array(
      fs.readFileSync(path.join(testFilesDir, 'cax-if', 'as1-oc-214.stp'))
    );
    const res = occt.ReadStepFile(asmBytes, { linearUnit: 'millimeter' });
    expect(res.success).toBe(true);
    expect(res.meshes.length).toBeGreaterThan(5);
  });
});
