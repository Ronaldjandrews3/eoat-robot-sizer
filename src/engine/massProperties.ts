import { DEFAULT_MATERIAL_ID, MATERIAL_BY_ID } from '../data/materials';
import type {
  AssemblyMassProperties,
  CadPart,
  CadUnit,
  FlangeFrame,
  FlangeSnapFace,
  InertiaTensor,
  PartMassSummary,
  ProcessConfig,
  Vec3,
  WorkpieceConfig,
} from '../types/cad';

export const UNIT_TO_METERS: Record<CadUnit, number> = {
  mm: 0.001,
  cm: 0.01,
  in: 0.0254,
  m: 1.0,
};

export function zeroTensor(): InertiaTensor {
  return { ixx: 0, iyy: 0, izz: 0, ixy: 0, ixz: 0, iyz: 0 };
}

export function vecSub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function vecScale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function vecDot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vecCross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vecLen(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function vecNormalize(a: Vec3): Vec3 {
  const len = vecLen(a);
  if (len < 1e-12) return [0, 0, 1];
  return [a[0] / len, a[1] / len, a[2] / len];
}

/**
 * Rotate a symmetric 3x3 inertia tensor from CAD coordinates into Flange coordinates:
 * I_flange = R^T * I_cad * R, where columns of R are [xAxis, yAxis, zAxis].
 */
export function rotateInertiaToFlange(
  tensor: InertiaTensor,
  xAxis: Vec3,
  yAxis: Vec3,
  zAxis: Vec3
): InertiaTensor {
  const I = [
    [tensor.ixx, tensor.ixy, tensor.ixz],
    [tensor.ixy, tensor.iyy, tensor.iyz],
    [tensor.ixz, tensor.iyz, tensor.izz],
  ];
  const axes: [Vec3, Vec3, Vec3] = [xAxis, yAxis, zAxis];

  // (R^T * I * R)_{ab} = axes[a]^T * I * axes[b]
  const entry = (a: number, b: number): number => {
    const u = axes[a];
    const v = axes[b];
    let sum = 0;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        sum += u[i] * I[i][j] * v[j];
      }
    }
    return sum;
  };

  return {
    ixx: Math.max(0, entry(0, 0)),
    iyy: Math.max(0, entry(1, 1)),
    izz: Math.max(0, entry(2, 2)),
    ixy: entry(0, 1),
    ixz: entry(0, 2),
    iyz: entry(1, 2),
  };
}

/**
 * Parallel Axis Theorem (Steiner's Theorem):
 * Shifts an inertia tensor defined about CoM by offset vector d = (r_item - r_target).
 */
export function shiftInertiaTensor(
  tensorAboutCom: InertiaTensor,
  massKg: number,
  d: Vec3
): InertiaTensor {
  const [dx, dy, dz] = d;
  const dx2 = dx * dx;
  const dy2 = dy * dy;
  const dz2 = dz * dz;
  return {
    ixx: tensorAboutCom.ixx + massKg * (dy2 + dz2),
    iyy: tensorAboutCom.iyy + massKg * (dx2 + dz2),
    izz: tensorAboutCom.izz + massKg * (dx2 + dy2),
    ixy: tensorAboutCom.ixy - massKg * dx * dy,
    ixz: tensorAboutCom.ixz - massKg * dx * dz,
    iyz: tensorAboutCom.iyz - massKg * dy * dz,
  };
}

export function addTensors(a: InertiaTensor, b: InertiaTensor): InertiaTensor {
  return {
    ixx: a.ixx + b.ixx,
    iyy: a.iyy + b.iyy,
    izz: a.izz + b.izz,
    ixy: a.ixy + b.ixy,
    ixz: a.ixz + b.ixz,
    iyz: a.iyz + b.iyz,
  };
}

export function scaleTensor(t: InertiaTensor, s: number): InertiaTensor {
  return {
    ixx: t.ixx * s,
    iyy: t.iyy * s,
    izz: t.izz * s,
    ixy: t.ixy * s,
    ixz: t.ixz * s,
    iyz: t.iyz * s,
  };
}

/**
 * Computes sorted eigenvalues [I1 <= I2 <= I3] of a symmetric 3x3 inertia tensor
 * using cyclic Jacobi rotations (fast, exact to <1e-12 for 3x3).
 */
export function computePrincipalInertias(t: InertiaTensor): Vec3 {
  const a = [
    [t.ixx, t.ixy, t.ixz],
    [t.ixy, t.iyy, t.iyz],
    [t.ixz, t.iyz, t.izz],
  ];

  for (let iter = 0; iter < 30; iter++) {
    let p = 0;
    let q = 1;
    let maxOff = Math.abs(a[0][1]);
    if (Math.abs(a[0][2]) > maxOff) {
      p = 0;
      q = 2;
      maxOff = Math.abs(a[0][2]);
    }
    if (Math.abs(a[1][2]) > maxOff) {
      p = 1;
      q = 2;
      maxOff = Math.abs(a[1][2]);
    }
    if (maxOff < 1e-14) break;

    const diff = a[q][q] - a[p][p];
    const phi = Math.abs(diff) < 1e-18 ? Math.PI / 4 : 0.5 * Math.atan2(2 * a[p][q], diff);
    const c = Math.cos(phi);
    const s = Math.sin(phi);

    const app = a[p][p];
    const aqq = a[q][q];
    const apq = a[p][q];

    a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
    a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
    a[p][q] = 0;
    a[q][p] = 0;

    for (let r = 0; r < 3; r++) {
      if (r !== p && r !== q) {
        const arp = a[r][p];
        const arq = a[r][q];
        a[r][p] = c * arp - s * arq;
        a[p][r] = a[r][p];
        a[r][q] = s * arp + c * arq;
        a[q][r] = a[r][q];
      }
    }
  }

  const vals = [Math.max(0, a[0][0]), Math.max(0, a[1][1]), Math.max(0, a[2][2])].sort(
    (x, y) => x - y
  );
  return [vals[0], vals[1], vals[2]];
}

export function buildOrthonormalBasisFromZ(zAxisRaw: Vec3, rollDeg = 0): {
  xAxis: Vec3;
  yAxis: Vec3;
  zAxis: Vec3;
} {
  const zAxis = vecNormalize(zAxisRaw);
  // Pick a stable reference up/side vector not collinear with zAxis
  const ref: Vec3 = Math.abs(zAxis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let xAxis = vecNormalize(vecCross(ref, zAxis));
  let yAxis = vecNormalize(vecCross(zAxis, xAxis));

  if (Math.abs(rollDeg) > 1e-6) {
    const rad = (rollDeg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const rx = vecAdd(vecScale(xAxis, c), vecScale(yAxis, s));
    const ry = vecAdd(vecScale(xAxis, -s), vecScale(yAxis, c));
    xAxis = vecNormalize(rx);
    yAxis = vecNormalize(ry);
  }

  return { xAxis, yAxis, zAxis };
}

/**
 * Returns the effective flange origin & rotated axes after applying user offsetMm and rollDeg.
 */
export function resolveEffectiveFlange(frame: FlangeFrame): {
  originM: Vec3;
  xAxis: Vec3;
  yAxis: Vec3;
  zAxis: Vec3;
} {
  let { xAxis, yAxis, zAxis } = frame;
  zAxis = vecNormalize(zAxis);
  xAxis = vecNormalize(xAxis);
  yAxis = vecNormalize(vecCross(zAxis, xAxis));

  if (Math.abs(frame.rollDeg) > 1e-6) {
    const rad = (frame.rollDeg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const rx = vecAdd(vecScale(xAxis, c), vecScale(yAxis, s));
    const ry = vecAdd(vecScale(xAxis, -s), vecScale(yAxis, c));
    xAxis = vecNormalize(rx);
    yAxis = vecNormalize(ry);
  }

  const originM: Vec3 = [
    frame.originM[0] +
      (frame.offsetMm[0] * 0.001) * xAxis[0] +
      (frame.offsetMm[1] * 0.001) * yAxis[0] +
      (frame.offsetMm[2] * 0.001) * zAxis[0],
    frame.originM[1] +
      (frame.offsetMm[0] * 0.001) * xAxis[1] +
      (frame.offsetMm[1] * 0.001) * yAxis[1] +
      (frame.offsetMm[2] * 0.001) * zAxis[1],
    frame.originM[2] +
      (frame.offsetMm[0] * 0.001) * xAxis[2] +
      (frame.offsetMm[1] * 0.001) * yAxis[2] +
      (frame.offsetMm[2] * 0.001) * zAxis[2],
  ];

  return { originM, xAxis, yAxis, zAxis };
}

/**
 * Snaps the Robot J6 Flange to one of the 6 cardinal bounding-box faces of the CAD model.
 * Z-axis always points INWARD from the flange face into the EOAT (ISO 9409-1 Tool0 convention).
 */
export function createFlangeFrameFromSnap(
  rawBounds: { min: Vec3; max: Vec3; center: Vec3 },
  unit: CadUnit,
  snapFace: Exclude<FlangeSnapFace, 'custom'>
): FlangeFrame {
  const s = UNIT_TO_METERS[unit];
  const minM: Vec3 = [rawBounds.min[0] * s, rawBounds.min[1] * s, rawBounds.min[2] * s];
  const maxM: Vec3 = [rawBounds.max[0] * s, rawBounds.max[1] * s, rawBounds.max[2] * s];
  const ctrM: Vec3 = [rawBounds.center[0] * s, rawBounds.center[1] * s, rawBounds.center[2] * s];

  let originM: Vec3;
  let xAxis: Vec3;
  let yAxis: Vec3;
  let zAxis: Vec3;

  switch (snapFace) {
    case 'neg-z':
      originM = [ctrM[0], ctrM[1], minM[2]];
      xAxis = [1, 0, 0];
      yAxis = [0, 1, 0];
      zAxis = [0, 0, 1];
      break;
    case 'pos-z':
      originM = [ctrM[0], ctrM[1], maxM[2]];
      xAxis = [1, 0, 0];
      yAxis = [0, -1, 0];
      zAxis = [0, 0, -1];
      break;
    case 'neg-y':
      originM = [ctrM[0], minM[1], ctrM[2]];
      xAxis = [1, 0, 0];
      yAxis = [0, 0, -1];
      zAxis = [0, 1, 0];
      break;
    case 'pos-y':
      originM = [ctrM[0], maxM[1], ctrM[2]];
      xAxis = [1, 0, 0];
      yAxis = [0, 0, 1];
      zAxis = [0, -1, 0];
      break;
    case 'neg-x':
      originM = [minM[0], ctrM[1], ctrM[2]];
      xAxis = [0, 1, 0];
      yAxis = [0, 0, 1];
      zAxis = [1, 0, 0];
      break;
    case 'pos-x':
      originM = [maxM[0], ctrM[1], ctrM[2]];
      xAxis = [0, -1, 0];
      yAxis = [0, 0, 1];
      zAxis = [-1, 0, 0];
      break;
  }

  return {
    snapFace,
    originM,
    xAxis,
    yAxis,
    zAxis,
    offsetMm: [0, 0, 0],
    rollDeg: 0,
  };
}

/**
 * Creates a custom FlangeFrame from a raycast hit on a 3D CAD face.
 * Outward CAD face normal points toward the robot wrist, so tool +Z points opposite (-faceNormal).
 */
export function createFlangeFrameFromFaceHit(
  hitPointM: Vec3,
  outwardFaceNormalCad: Vec3
): FlangeFrame {
  const zAxis = vecNormalize([
    -outwardFaceNormalCad[0],
    -outwardFaceNormalCad[1],
    -outwardFaceNormalCad[2],
  ]);
  const basis = buildOrthonormalBasisFromZ(zAxis, 0);
  return {
    snapFace: 'custom',
    originM: hitPointM,
    xAxis: basis.xAxis,
    yAxis: basis.yAxis,
    zAxis: basis.zAxis,
    offsetMm: [0, 0, 0],
    rollDeg: 0,
  };
}

export function cadPointToFlange(
  pCadM: Vec3,
  flange: { originM: Vec3; xAxis: Vec3; yAxis: Vec3; zAxis: Vec3 }
): Vec3 {
  const rel = vecSub(pCadM, flange.originM);
  return [
    vecDot(rel, flange.xAxis),
    vecDot(rel, flange.yAxis),
    vecDot(rel, flange.zAxis),
  ];
}

export interface PartGeometricResult {
  volumeM3: number;
  surfaceAreaM2: number;
  comCadM: Vec3;
  /** Volume-weighted covariance matrix about comCadM (m^5); multiply by density to get mass-weighted covariance */
  covAboutComM5: {
    xx: number;
    yy: number;
    zz: number;
    xy: number;
    xz: number;
    yz: number;
  };
  isWatertight: boolean;
  usedShellFallback: boolean;
}

/**
 * Exact closed-form tetrahedral integration (Tonon 2004 / Mirtich 1996) with mean-vertex
 * shift to eliminate floating-point cancellation for CAD parts far from world origin.
 */
export function computePartGeometryMetrics(
  part: CadPart,
  unit: CadUnit
): PartGeometricResult {
  const scale = UNIT_TO_METERS[unit];
  const pos = part.positions;
  const idx = part.indices;
  const triCount = idx ? Math.floor(idx.length / 3) : Math.floor(pos.length / 9);

  if (triCount === 0) {
    return {
      volumeM3: 0,
      surfaceAreaM2: 0,
      comCadM: [0, 0, 0],
      covAboutComM5: { xx: 0, yy: 0, zz: 0, xy: 0, xz: 0, yz: 0 },
      isWatertight: false,
      usedShellFallback: false,
    };
  }

  // Compute reference origin (mean vertex in meters) for numerical stability
  const vertCount = Math.floor(pos.length / 3);
  let refX = 0;
  let refY = 0;
  let refZ = 0;
  for (let i = 0; i < vertCount; i++) {
    refX += pos[i * 3];
    refY += pos[i * 3 + 1];
    refZ += pos[i * 3 + 2];
  }
  refX = (refX / vertCount) * scale;
  refY = (refY / vertCount) * scale;
  refZ = (refZ / vertCount) * scale;

  let signedVol = 0;
  let cxSum = 0;
  let cySum = 0;
  let czSum = 0;
  let cxx = 0;
  let cyy = 0;
  let czz = 0;
  let cxy = 0;
  let cxz = 0;
  let cyz = 0;

  let surfaceArea = 0;
  let areaCx = 0;
  let areaCy = 0;
  let areaCz = 0;
  let areaCxx = 0;
  let areaCyy = 0;
  let areaCzz = 0;
  let areaCxy = 0;
  let areaCxz = 0;
  let areaCyz = 0;

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3] * 3 : t * 9;
    const i1 = idx ? idx[t * 3 + 1] * 3 : t * 9 + 3;
    const i2 = idx ? idx[t * 3 + 2] * 3 : t * 9 + 6;

    const ax = pos[i0] * scale - refX;
    const ay = pos[i0 + 1] * scale - refY;
    const az = pos[i0 + 2] * scale - refZ;

    const bx = pos[i1] * scale - refX;
    const by = pos[i1 + 1] * scale - refY;
    const bz = pos[i1 + 2] * scale - refZ;

    const cx = pos[i2] * scale - refX;
    const cy = pos[i2 + 1] * scale - refY;
    const cz = pos[i2 + 2] * scale - refZ;

    // Cross product b x c
    const bcx = by * cz - bz * cy;
    const bcy = bz * cx - bx * cz;
    const bcz = bx * cy - by * cx;

    const det = ax * bcx + ay * bcy + az * bcz;
    const v = det / 6.0;
    signedVol += v;

    // Centroid contribution (tet with origin has centroid (a+b+c)/4)
    cxSum += v * (ax + bx + cx) * 0.25;
    cySum += v * (ay + by + cy) * 0.25;
    czSum += v * (az + bz + cz) * 0.25;

    // Exact 2nd moment covariance over tetrahedron (0, a, b, c)
    const w = v / 20.0;
    cxx += w * (2 * (ax * ax + bx * bx + cx * cx) + 2 * (ax * bx + ax * cx + bx * cx));
    cyy += w * (2 * (ay * ay + by * by + cy * cy) + 2 * (ay * by + ay * cy + by * cy));
    czz += w * (2 * (az * az + bz * bz + cz * cz) + 2 * (az * bz + az * cz + bz * cz));
    cxy +=
      w *
      (2 * (ax * ay + bx * by + cx * cy) +
        ax * by +
        ay * bx +
        ax * cy +
        ay * cx +
        bx * cy +
        by * cx);
    cxz +=
      w *
      (2 * (ax * az + bx * bz + cx * cz) +
        ax * bz +
        az * bx +
        ax * cz +
        az * cx +
        bx * cz +
        bz * cx);
    cyz +=
      w *
      (2 * (ay * az + by * bz + cy * cz) +
        ay * bz +
        az * by +
        ay * cz +
        az * cy +
        by * cz +
        bz * cy);

    // Surface area & thin-shell metrics (for watertightness check & open-surface fallback)
    const e1x = bx - ax;
    const e1y = by - ay;
    const e1z = bz - az;
    const e2x = cx - ax;
    const e2y = cy - ay;
    const e2z = cz - az;
    const nX = e1y * e2z - e1z * e2y;
    const nY = e1z * e2x - e1x * e2z;
    const nZ = e1x * e2y - e1y * e2x;
    const area = 0.5 * Math.hypot(nX, nY, nZ);
    surfaceArea += area;

    const tx = (ax + bx + cx) / 3.0;
    const ty = (ay + by + cy) / 3.0;
    const tz = (az + bz + cz) / 3.0;
    areaCx += area * tx;
    areaCy += area * ty;
    areaCz += area * tz;
    areaCxx += area * tx * tx;
    areaCyy += area * ty * ty;
    areaCzz += area * tz * tz;
    areaCxy += area * tx * ty;
    areaCxz += area * tx * tz;
    areaCyz += area * ty * tz;
  }

  const absVol = Math.abs(signedVol);
  const sign = signedVol >= 0 ? 1 : -1;

  // Check if volume is physically plausible vs surface area (isoperimetric ratio check)
  // A closed sphere has V / A^(3/2) = 0.094; very thin plates can be ~0.0005.
  // Open zero-thickness sheets have near-zero signed volume relative to A^(3/2).
  const isWatertight = surfaceArea > 1e-12 && absVol > 1e-6 * Math.pow(surfaceArea, 1.5);

  if (isWatertight) {
    const localCx = (sign * cxSum) / absVol;
    const localCy = (sign * cySum) / absVol;
    const localCz = (sign * czSum) / absVol;

    // Parallel axis shift from ref origin to part's CoM
    const covAboutComM5 = {
      xx: Math.max(0, sign * cxx - absVol * localCx * localCx),
      yy: Math.max(0, sign * cyy - absVol * localCy * localCy),
      zz: Math.max(0, sign * czz - absVol * localCz * localCz),
      xy: sign * cxy - absVol * localCx * localCy,
      xz: sign * cxz - absVol * localCx * localCz,
      yz: sign * cyz - absVol * localCy * localCz,
    };

    return {
      volumeM3: absVol,
      surfaceAreaM2: surfaceArea,
      comCadM: [refX + localCx, refY + localCy, refZ + localCz],
      covAboutComM5,
      isWatertight: true,
      usedShellFallback: false,
    };
  }

  // Fallback for open/non-watertight CAD surfaces: approximate 3mm nominal wall shell
  const shellThicknessM = 0.003;
  const approxVol = surfaceArea * shellThicknessM;
  if (surfaceArea < 1e-12) {
    return {
      volumeM3: 0,
      surfaceAreaM2: 0,
      comCadM: [refX, refY, refZ],
      covAboutComM5: { xx: 0, yy: 0, zz: 0, xy: 0, xz: 0, yz: 0 },
      isWatertight: false,
      usedShellFallback: true,
    };
  }

  const localCx = areaCx / surfaceArea;
  const localCy = areaCy / surfaceArea;
  const localCz = areaCz / surfaceArea;

  return {
    volumeM3: approxVol,
    surfaceAreaM2: surfaceArea,
    comCadM: [refX + localCx, refY + localCy, refZ + localCz],
    covAboutComM5: {
      xx: Math.max(0, (areaCxx - surfaceArea * localCx * localCx) * shellThicknessM),
      yy: Math.max(0, (areaCyy - surfaceArea * localCy * localCy) * shellThicknessM),
      zz: Math.max(0, (areaCzz - surfaceArea * localCz * localCz) * shellThicknessM),
      xy: (areaCxy - surfaceArea * localCx * localCy) * shellThicknessM,
      xz: (areaCxz - surfaceArea * localCx * localCz) * shellThicknessM,
      yz: (areaCyz - surfaceArea * localCy * localCz) * shellThicknessM,
    },
    isWatertight: false,
    usedShellFallback: true,
  };
}

/**
 * Computes the inertia tensor of the workpiece about its own CoM in Flange axes.
 */
export function computeWorkpieceInertiaCom(wp: WorkpieceConfig): InertiaTensor {
  if (!wp.enabled || wp.massKg <= 0 || wp.shape === 'point') {
    return zeroTensor();
  }
  const m = wp.massKg;
  const lx = Math.max(0.001, wp.dimensionsMm[0] * 0.001);
  const ly = Math.max(0.001, wp.dimensionsMm[1] * 0.001);
  const lz = Math.max(0.001, wp.dimensionsMm[2] * 0.001);

  if (wp.shape === 'cylinder') {
    // Cylinder aligned with tool Z-axis: diameter = lx, height = lz
    const r = lx * 0.5;
    const iTrans = (m * (3 * r * r + lz * lz)) / 12;
    const iAxial = 0.5 * m * r * r;
    return { ixx: iTrans, iyy: iTrans, izz: iAxial, ixy: 0, ixz: 0, iyz: 0 };
  }

  // Solid rectangular prism
  return {
    ixx: (m * (ly * ly + lz * lz)) / 12,
    iyy: (m * (lx * lx + lz * lz)) / 12,
    izz: (m * (lx * lx + ly * ly)) / 12,
    ixy: 0,
    ixz: 0,
    iyz: 0,
  };
}

/**
 * Computes complete mass, CoG, bounding box, mounting plate diameter, and exact 3D inertia
 * tensors for the full EOAT CAD assembly + Workpiece + Dresspack in the Robot J6 Flange frame.
 */
export function computeAssemblyMassProperties(
  parts: CadPart[],
  unit: CadUnit,
  flangeFrame: FlangeFrame,
  workpiece: WorkpieceConfig,
  process: ProcessConfig
): AssemblyMassProperties {
  const flange = resolveEffectiveFlange(flangeFrame);
  const scale = UNIT_TO_METERS[unit];
  const fillFactor = Math.max(0.05, Math.min(1.0, process.fillFactor));

  // Track bounding box of included parts in Flange coordinates (meters)
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  // Estimate mounting plate radius near flange plane (z within -10mm..+35mm)
  let maxMountRadiusM = 0;

  interface PartContribution {
    massKg: number;
    comFlangeM: Vec3;
    inertiaComFlange: InertiaTensor;
  }

  const contributions: PartContribution[] = [];
  const partSummaries: PartMassSummary[] = [];

  let eoatVolumeM3 = 0;
  let eoatComputedMassKg = 0;
  let allPartsWatertight = true;
  let anyShellFallback = false;

  for (const part of parts) {
    const geom = computePartGeometryMetrics(part, unit);
    const mat = MATERIAL_BY_ID[part.materialId] ?? MATERIAL_BY_ID[DEFAULT_MATERIAL_ID];
    const effectiveDensity = mat.densityKgM3 * fillFactor;
    const partMassKg = part.included ? geom.volumeM3 * effectiveDensity : 0;
    const comFlangeM = cadPointToFlange(geom.comCadM, flange);

    partSummaries.push({
      partId: part.id,
      name: part.name,
      included: part.included,
      materialId: part.materialId,
      volumeCm3: geom.volumeM3 * 1e6,
      surfaceAreaCm2: geom.surfaceAreaM2 * 1e4,
      massKg: partMassKg,
      comCadM: geom.comCadM,
      comFlangeM,
      isWatertight: geom.isWatertight,
      usedShellFallback: geom.usedShellFallback,
    });

    if (!part.included) continue;

    if (!geom.isWatertight) allPartsWatertight = false;
    if (geom.usedShellFallback) anyShellFallback = true;

    // Convert covariance (m^5) to inertia tensor in CAD frame (kg·m²)
    const sxx = geom.covAboutComM5.xx * effectiveDensity;
    const syy = geom.covAboutComM5.yy * effectiveDensity;
    const szz = geom.covAboutComM5.zz * effectiveDensity;
    const sxy = geom.covAboutComM5.xy * effectiveDensity;
    const sxz = geom.covAboutComM5.xz * effectiveDensity;
    const syz = geom.covAboutComM5.yz * effectiveDensity;

    const inertiaComCad: InertiaTensor = {
      ixx: syy + szz,
      iyy: sxx + szz,
      izz: sxx + syy,
      ixy: -sxy,
      ixz: -sxz,
      iyz: -syz,
    };

    const inertiaComFlange = rotateInertiaToFlange(
      inertiaComCad,
      flange.xAxis,
      flange.yAxis,
      flange.zAxis
    );

    eoatVolumeM3 += geom.volumeM3;
    eoatComputedMassKg += partMassKg;
    contributions.push({ massKg: partMassKg, comFlangeM, inertiaComFlange });

    // Update bounding box in flange frame
    const pos = part.positions;
    const vertCount = Math.floor(pos.length / 3);
    for (let i = 0; i < vertCount; i++) {
      const pCadM: Vec3 = [pos[i * 3] * scale, pos[i * 3 + 1] * scale, pos[i * 3 + 2] * scale];
      const pf = cadPointToFlange(pCadM, flange);
      if (pf[0] < minX) minX = pf[0];
      if (pf[1] < minY) minY = pf[1];
      if (pf[2] < minZ) minZ = pf[2];
      if (pf[0] > maxX) maxX = pf[0];
      if (pf[1] > maxY) maxY = pf[1];
      if (pf[2] > maxZ) maxZ = pf[2];

      if (pf[2] >= -0.004 && pf[2] <= 0.014) {
        const r = Math.hypot(pf[0], pf[1]);
        if (r > maxMountRadiusM && r < 0.35) {
          maxMountRadiusM = r;
        }
      }
    }
  }

  if (!Number.isFinite(minX)) {
    minX = minY = minZ = 0;
    maxX = maxY = maxZ = 0;
  }

  // Combine EOAT CAD parts about EOAT CoM
  let eoatComFlangeM: Vec3 = [0, 0, 0];
  if (eoatComputedMassKg > 1e-9) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const c of contributions) {
      sx += c.massKg * c.comFlangeM[0];
      sy += c.massKg * c.comFlangeM[1];
      sz += c.massKg * c.comFlangeM[2];
    }
    eoatComFlangeM = [
      sx / eoatComputedMassKg,
      sy / eoatComputedMassKg,
      sz / eoatComputedMassKg,
    ];
  }

  let eoatInertiaComFlange = zeroTensor();
  for (const c of contributions) {
    const d = vecSub(c.comFlangeM, eoatComFlangeM);
    eoatInertiaComFlange = addTensors(
      eoatInertiaComFlange,
      shiftInertiaTensor(c.inertiaComFlange, c.massKg, d)
    );
  }

  // Optional measured mass override (scales EOAT mass & inertia proportionally, keeps exact geometry CoG)
  const hasOverride =
    process.measuredMassOverrideKg !== null &&
    Number.isFinite(process.measuredMassOverrideKg) &&
    process.measuredMassOverrideKg > 0;

  const massScaleRatio =
    hasOverride && eoatComputedMassKg > 1e-9
      ? process.measuredMassOverrideKg! / eoatComputedMassKg
      : 1.0;

  const eoatEffectiveMassKg = hasOverride
    ? process.measuredMassOverrideKg!
    : eoatComputedMassKg;

  const scaledEoatInertiaCom = scaleTensor(eoatInertiaComFlange, massScaleRatio);

  // Resolve Workpiece position in flange frame
  const flangeBoundsMm = {
    min: [minX * 1000, minY * 1000, minZ * 1000] as Vec3,
    max: [maxX * 1000, maxY * 1000, maxZ * 1000] as Vec3,
    size: [(maxX - minX) * 1000, (maxY - minY) * 1000, (maxZ - minZ) * 1000] as Vec3,
  };

  return combinePayload({
    eoatVolumeCm3: eoatVolumeM3 * 1e6,
    eoatComputedMassKg,
    eoatEffectiveMassKg,
    eoatComFlangeM,
    eoatInertiaComFlange: scaledEoatInertiaCom,
    massScaleRatio,
    flangeBoundsMm,
    estimatedMountDiaMm: Math.round(maxMountRadiusM * 2000),
    allPartsWatertight,
    anyShellFallback,
    partSummaries,
  }, workpiece, process);
}

// Mesh integration is independent of part placement. A load study can reuse this
// subset for every sample, even when the CAD assembly has millions of triangles.
type ToolProperties = Pick<AssemblyMassProperties,
  | 'eoatVolumeCm3' | 'eoatComputedMassKg' | 'eoatEffectiveMassKg'
  | 'eoatComFlangeM' | 'eoatInertiaComFlange' | 'massScaleRatio'
  | 'flangeBoundsMm' | 'estimatedMountDiaMm' | 'allPartsWatertight'
  | 'anyShellFallback' | 'partSummaries'
>;

export function combinePayload(
  tool: ToolProperties,
  workpiece: WorkpieceConfig,
  process: Pick<ProcessConfig, 'dresspackMassKg' | 'dresspackCogLzMm'>
): AssemblyMassProperties {
  const { flangeBoundsMm, eoatEffectiveMassKg, eoatComFlangeM } = tool;
  const resolvedWorkpieceComMm: Vec3 = workpiece.autoPlaceAtTip
    ? [
        (flangeBoundsMm.min[0] + flangeBoundsMm.max[0]) * 0.5,
        (flangeBoundsMm.min[1] + flangeBoundsMm.max[1]) * 0.5,
        flangeBoundsMm.max[2] + (workpiece.shape === 'point' ? 0 : workpiece.dimensionsMm[2] * 0.5),
      ]
    : [...workpiece.offsetFromFlangeMm];

  // Combine EOAT + Workpiece + Dresspack
  const items: Array<{ mass: number; com: Vec3; inertiaCom: InertiaTensor }> = [];
  if (eoatEffectiveMassKg > 0) {
    items.push({
      mass: eoatEffectiveMassKg,
      com: eoatComFlangeM,
      inertiaCom: tool.eoatInertiaComFlange,
    });
  }
  if (workpiece.enabled && workpiece.massKg > 0) {
    items.push({
      mass: workpiece.massKg,
      com: [
        resolvedWorkpieceComMm[0] * 0.001,
        resolvedWorkpieceComMm[1] * 0.001,
        resolvedWorkpieceComMm[2] * 0.001,
      ],
      inertiaCom: computeWorkpieceInertiaCom(workpiece),
    });
  }
  if (process.dresspackMassKg > 0) {
    // Model dresspack/manifold as compact cylinder (r=55mm, h=80mm) centered near flange
    const dm = process.dresspackMassKg;
    const r = 0.055;
    const h = 0.08;
    const dressInertia: InertiaTensor = {
      ixx: (dm * (3 * r * r + h * h)) / 12,
      iyy: (dm * (3 * r * r + h * h)) / 12,
      izz: 0.5 * dm * r * r,
      ixy: 0,
      ixz: 0,
      iyz: 0,
    };
    items.push({
      mass: dm,
      com: [0, 0, process.dresspackCogLzMm * 0.001],
      inertiaCom: dressInertia,
    });
  }

  let totalMassKg = 0;
  let tx = 0;
  let ty = 0;
  let tz = 0;
  for (const item of items) {
    totalMassKg += item.mass;
    tx += item.mass * item.com[0];
    ty += item.mass * item.com[1];
    tz += item.mass * item.com[2];
  }

  const totalComFlangeM: Vec3 =
    totalMassKg > 1e-9 ? [tx / totalMassKg, ty / totalMassKg, tz / totalMassKg] : [0, 0, 0];

  let totalInertiaCom = zeroTensor();
  for (const item of items) {
    const d = vecSub(item.com, totalComFlangeM);
    totalInertiaCom = addTensors(
      totalInertiaCom,
      shiftInertiaTensor(item.inertiaCom, item.mass, d)
    );
  }

  // Shift from combined CoM to J6 Flange origin (0,0,0)
  const totalInertiaFlange = shiftInertiaTensor(
    totalInertiaCom,
    totalMassKg,
    totalComFlangeM
  );

  const principalInertias = computePrincipalInertias(totalInertiaCom);
  const cogFlangeMm: Vec3 = [
    totalComFlangeM[0] * 1000,
    totalComFlangeM[1] * 1000,
    totalComFlangeM[2] * 1000,
  ];
  const cogLzMm = cogFlangeMm[2];
  const cogLrMm = Math.hypot(cogFlangeMm[0], cogFlangeMm[1]);

  return {
    ...tool,
    totalMassKg,
    totalComFlangeM,
    cogLzMm,
    cogLrMm,
    cogFlangeMm,
    totalInertiaCom,
    totalInertiaFlange,
    principalInertias,
    resolvedWorkpieceComMm,
  };
}
