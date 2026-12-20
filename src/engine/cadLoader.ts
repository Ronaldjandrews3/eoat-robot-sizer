import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { DEFAULT_MATERIAL_ID } from '../data/materials';
import { assertCadFileSize, assertGltfIsSelfContained, blockExternalUrl } from './fileSafety';
import type { CadFormat, CadPart, CadUnit, LoadedCadModel, Vec3 } from '../types/cad';

interface OcctMesh {
  name?: string;
  color?: [number, number, number];
  attributes: {
    position: { array: number[] };
    normal?: { array: number[] };
  };
  index?: { array: number[] };
}

interface OcctResult {
  success: boolean;
  meshes: OcctMesh[];
}

let workerInstance: Worker | null = null;
let workerReqId = 0;

function getOcctWorker(): Worker {
  if (!workerInstance) {
    workerInstance = new Worker('/occt/cad-worker.js');
  }
  return workerInstance;
}

function parseWithOcctWorker(
  format: 'step' | 'iges' | 'brep',
  buffer: ArrayBuffer
): Promise<OcctResult> {
  return new Promise((resolve, reject) => {
    const worker = getOcctWorker();
    const id = ++workerReqId;

    const handleMessage = (ev: MessageEvent) => {
      if (ev.data?.id !== id) return;
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      if (ev.data.ok) {
        resolve(ev.data.result as OcctResult);
      } else {
        reject(new Error(ev.data.error || 'Failed to parse CAD file with OpenCASCADE.'));
      }
    };

    const handleError = (err: ErrorEvent) => {
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      reject(new Error(err.message || 'CAD parser worker error.'));
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);

    // Clone buffer so transferring does not detach caller's copy if reused
    const copy = buffer.slice(0);
    worker.postMessage(
      {
        id,
        format,
        buffer: copy,
        params: {
          linearUnit: 'millimeter',
          linearDeflectionType: 'bounding_box_ratio',
          linearDeflection: 0.004,
          angularDeflection: 0.35,
        },
      },
      [copy]
    );
  });
}

/**
 * Heuristically suggests an engineering material ID from CAD part names (STEP/OBJ/GLB assemblies).
 */
export function guessMaterialFromPartName(name: string): string {
  const n = name.toLowerCase();
  if (/carbon|cfrp|cf_tube|cf-/.test(n)) return 'cfrp';
  if (/extrus|8020|80-20|bosch|profile|rail|t-slot/.test(n)) return 'al-extrusion';
  if (/stainless|304|316|ss_|ino[xs]/.test(n)) return 'ss-304';
  if (/tool.?steel|d2|h13|jaw.?insert|pin/.test(n)) return 'tool-steel';
  if (/steel|weld|flange|iso|adapter|clamp|bolt|screw|fastener|c-frame/.test(n)) return 'steel-1018';
  if (/titanium|ti-6|ti64/.test(n)) return 'titanium';
  if (/brass|copper|cu_|electrode|shunt|fitting/.test(n)) return 'brass';
  if (/cup|suction|vacuum.?pad|bellow|rubber|nbr|silicone|elastomer/.test(n)) return 'elastomer';
  if (/delrin|acetal|pom|pad|wear/.test(n)) return 'delrin';
  if (/pa12-cf|onyx|cf.?nylon/.test(n)) return 'nylon-pa12-cf';
  if (/nylon|pa12|3d.?print|sls|mjf|pla|petg|abs/.test(n)) return 'nylon-pa12';
  if (/smc|festo|schunk|pneumat|cylinder|actuator|valve|manifold|gripper/.test(n)) {
    return 'pneumatic-assy';
  }
  if (/7075/.test(n)) return 'al-7075';
  return DEFAULT_MATERIAL_ID;
}

export function computeRawBounds(parts: CadPart[]): LoadedCadModel['rawBounds'] {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const part of parts) {
    const pos = part.positions;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i];
      const y = pos[i + 1];
      const z = pos[i + 2];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }
  }

  if (!Number.isFinite(minX)) {
    return {
      min: [0, 0, 0],
      max: [0, 0, 0],
      size: [0, 0, 0],
      center: [0, 0, 0],
    };
  }

  const min: Vec3 = [minX, minY, minZ];
  const max: Vec3 = [maxX, maxY, maxZ];
  const size: Vec3 = [maxX - minX, maxY - minY, maxZ - minZ];
  const center: Vec3 = [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5];
  return { min, max, size, center };
}

/**
 * Infers likely CAD unit for unitless formats (STL/OBJ/GLB) based on EOAT max dimension.
 */
export function inferCadUnitFromSize(size: Vec3): CadUnit {
  const maxDim = Math.max(size[0], size[1], size[2]);
  if (maxDim <= 0) return 'mm';
  if (maxDim < 3.5) return 'm';
  if (maxDim < 55) return 'in';
  return 'mm';
}

function extractThreeMeshParts(root: THREE.Object3D, fallbackName: string): CadPart[] {
  const parts: CadPart[] = [];
  root.updateMatrixWorld(true);

  let idx = 0;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const geom = obj.geometry.clone();
    geom.applyMatrix4(obj.matrixWorld);

    const posAttr = geom.getAttribute('position');
    if (!posAttr || posAttr.count < 3) {
      geom.dispose();
      return;
    }

    const positions = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
      positions[i * 3] = posAttr.getX(i);
      positions[i * 3 + 1] = posAttr.getY(i);
      positions[i * 3 + 2] = posAttr.getZ(i);
    }

    const indexAttr = geom.getIndex();
    let indices: Uint32Array | undefined;
    if (indexAttr) {
      indices = new Uint32Array(indexAttr.count);
      for (let i = 0; i < indexAttr.count; i++) {
        indices[i] = indexAttr.getX(i);
      }
    }

    if (!geom.getAttribute('normal')) {
      geom.computeVertexNormals();
    }
    const normAttr = geom.getAttribute('normal');
    let normals: Float32Array | undefined;
    if (normAttr) {
      normals = new Float32Array(normAttr.count * 3);
      for (let i = 0; i < normAttr.count; i++) {
        normals[i * 3] = normAttr.getX(i);
        normals[i * 3 + 1] = normAttr.getY(i);
        normals[i * 3 + 2] = normAttr.getZ(i);
      }
    }

    // Extract color if present on standard material
    let color: [number, number, number] = [0.64, 0.72, 0.82];
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (mat && 'color' in mat && mat.color instanceof THREE.Color) {
      color = [mat.color.r, mat.color.g, mat.color.b];
    }

    const partName = obj.name?.trim() || `${fallbackName}_Body_${idx + 1}`;
    const triangleCount = indices
      ? Math.floor(indices.length / 3)
      : Math.floor(positions.length / 9);

    parts.push({
      id: `part-${idx++}`,
      name: partName,
      positions,
      indices,
      normals,
      color,
      materialId: guessMaterialFromPartName(partName),
      included: true,
      triangleCount,
    });

    geom.dispose();
  });

  return parts;
}

export function detectCadFormat(fileName: string): CadFormat | null {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'step':
    case 'stp':
      return 'step';
    case 'iges':
    case 'igs':
      return 'iges';
    case 'brep':
    case 'brp':
      return 'brep';
    case 'stl':
      return 'stl';
    case 'obj':
      return 'obj';
    case '3mf':
      return '3mf';
    case 'gltf':
      return 'gltf';
    case 'glb':
      return 'glb';
    default:
      return null;
  }
}

export async function loadCadFile(file: File): Promise<LoadedCadModel> {
  const format = detectCadFormat(file.name);
  if (!format) {
    throw new Error(
      `Unsupported CAD format "${file.name}". Supported formats: .STEP, .STP, .IGES, .IGS, .BREP, .STL, .OBJ, .3MF, .GLB, .GLTF.`
    );
  }

  const baseName = file.name.replace(/\.[^.]+$/, '');
  assertCadFileSize(file.size, file.name);
  const buffer = await file.arrayBuffer();
  let parts: CadPart[] = [];
  let defaultUnit: CadUnit = 'mm';
  let unitConfidence: 'exact' | 'inferred' = 'inferred';

  if (format === 'step' || format === 'iges' || format === 'brep') {
    const occtResult = await parseWithOcctWorker(format, buffer);
    parts = occtResult.meshes
      .map((mesh, idx): CadPart | null => {
        const posArr = mesh.attributes?.position?.array;
        if (!posArr || posArr.length < 9) return null;
        const positions = new Float32Array(posArr);
        const indices = mesh.index?.array ? new Uint32Array(mesh.index.array) : undefined;
        const normals = mesh.attributes?.normal?.array
          ? new Float32Array(mesh.attributes.normal.array)
          : undefined;
        const color: [number, number, number] = mesh.color
          ? [mesh.color[0], mesh.color[1], mesh.color[2]]
          : [0.62, 0.72, 0.82];
        const partName = mesh.name?.trim() || `${baseName}_Solid_${idx + 1}`;
        const triangleCount = indices
          ? Math.floor(indices.length / 3)
          : Math.floor(positions.length / 9);
        return {
          id: `occt-${idx}`,
          name: partName,
          positions,
          indices,
          normals,
          color,
          materialId: guessMaterialFromPartName(partName),
          included: true,
          triangleCount,
        };
      })
      .filter((p): p is CadPart => p !== null);

    // OCCT converts STEP/IGES files to exact millimeters via linearUnit: 'millimeter'
    defaultUnit = 'mm';
    unitConfidence = format === 'brep' ? 'inferred' : 'exact';
  } else if (format === 'stl') {
    const loader = new STLLoader();
    const geom = loader.parse(buffer);
    if (!geom.getAttribute('normal')) {
      geom.computeVertexNormals();
    }
    const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
    mesh.name = baseName;
    parts = extractThreeMeshParts(mesh, baseName);
    geom.dispose();
  } else if (format === 'obj') {
    const text = new TextDecoder().decode(buffer);
    const loader = new OBJLoader();
    const group = loader.parse(text);
    parts = extractThreeMeshParts(group, baseName);
  } else if (format === '3mf') {
    const loader = new ThreeMFLoader();
    const group = loader.parse(buffer);
    parts = extractThreeMeshParts(group, baseName);
    defaultUnit = 'mm';
    unitConfidence = 'exact';
  } else if (format === 'glb' || format === 'gltf') {
    assertGltfIsSelfContained(buffer, format);
    const manager = new THREE.LoadingManager();
    manager.setURLModifier(blockExternalUrl);
    const loader = new GLTFLoader(manager);
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(
        buffer,
        '',
        (res) => resolve(res),
        (err) => reject(err instanceof Error ? err : new Error('Failed to parse GLTF/GLB.'))
      );
    });
    parts = extractThreeMeshParts(gltf.scene, baseName);
    // glTF specification defines meters, though CAD exports sometimes ignore it
    defaultUnit = 'm';
    unitConfidence = 'inferred';
  }

  if (parts.length === 0) {
    throw new Error('No valid 3D mesh geometry was found in this CAD file.');
  }

  const rawBounds = computeRawBounds(parts);
  if (unitConfidence === 'inferred') {
    defaultUnit = inferCadUnitFromSize(rawBounds.size);
  }

  const totalTriangles = parts.reduce((sum, p) => sum + p.triangleCount, 0);

  return {
    id: `cad-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fileName: file.name,
    format,
    defaultUnit,
    unitConfidence,
    parts,
    totalTriangles,
    rawBounds,
  };
}

/**
 * Exports any loaded model (or built-in sample EOAT) as a genuine binary STL Blob in mm,
 * so engineers can download and test re-importing or inspect it in external CAD tools.
 */
export function exportModelToStlBlob(model: LoadedCadModel): Blob {
  const group = new THREE.Group();
  for (const part of model.parts) {
    if (!part.included) continue;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
    if (part.indices) {
      geom.setIndex(new THREE.BufferAttribute(part.indices, 1));
    }
    geom.computeVertexNormals();
    group.add(new THREE.Mesh(geom));
  }
  const exporter = new STLExporter();
  const binary = exporter.parse(group, { binary: true }) as DataView;
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.geometry.dispose();
  });
  const bytes = new Uint8Array(binary.buffer, binary.byteOffset, binary.byteLength);
  return new Blob([bytes.slice()], { type: 'model/stl' });
}
