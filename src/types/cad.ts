export type CadUnit = 'mm' | 'cm' | 'in' | 'm';

export type CadFormat = 'step' | 'iges' | 'brep' | 'stl' | 'obj' | '3mf' | 'gltf' | 'glb' | 'sample';

export type Vec3 = [number, number, number];

/** Symmetric 3x3 inertia tensor in kg·m² */
export interface InertiaTensor {
  ixx: number;
  iyy: number;
  izz: number;
  ixy: number;
  ixz: number;
  iyz: number;
}

export interface MaterialSpec {
  id: string;
  name: string;
  shortName: string;
  densityKgM3: number;
  category: 'metal' | 'composite' | 'polymer' | 'assembly';
  colorHex: string;
  notes: string;
}

export interface CadPart {
  id: string;
  name: string;
  /** Interleaved vertex coordinates in raw CAD file units */
  positions: Float32Array;
  /** Optional triangle indices; if omitted, positions are non-indexed triples */
  indices?: Uint32Array;
  /** Optional vertex normals */
  normals?: Float32Array;
  /** RGB color [0..1] from CAD file or sample generator */
  color: [number, number, number];
  /** Assigned engineering material ID */
  materialId: string;
  /** Whether part is included in mass/inertia calculation */
  included: boolean;
  triangleCount: number;
}

export interface LoadedCadModel {
  id: string;
  fileName: string;
  format: CadFormat;
  defaultUnit: CadUnit;
  unitConfidence: 'exact' | 'inferred';
  parts: CadPart[];
  totalTriangles: number;
  /** Raw bounding box in file units */
  rawBounds: {
    min: Vec3;
    max: Vec3;
    size: Vec3;
    center: Vec3;
  };
  /** Optional suggested process defaults for built-in samples */
  samplePreset?: {
    description: string;
    flangeSnap: FlangeSnapFace;
    workpiece: WorkpieceConfig;
    process: Partial<ProcessConfig>;
  };
}

export type FlangeSnapFace =
  | 'neg-z'
  | 'pos-z'
  | 'neg-y'
  | 'pos-y'
  | 'neg-x'
  | 'pos-x'
  | 'custom';

/**
 * Defines the Robot J6 mounting flange frame (Tool0) relative to the CAD model.
 * Origin is in meters in CAD coordinates; zAxis points OUTWARD from J6 flange into the EOAT.
 */
export interface FlangeFrame {
  snapFace: FlangeSnapFace;
  /** Origin in meters in raw CAD coordinates */
  originM: Vec3;
  /** Right-handed orthonormal basis columns (x, y, z) in CAD coords; z = tool axis */
  xAxis: Vec3;
  yAxis: Vec3;
  zAxis: Vec3;
  /** Fine user adjustments in mm applied along flange X/Y/Z */
  offsetMm: Vec3;
  /** Fine rotation around flange Z (J6 clocking) in degrees */
  rollDeg: number;
}

export type WorkpieceShape = 'box' | 'cylinder' | 'point';

export interface WorkpieceConfig {
  enabled: boolean;
  name: string;
  massKg: number;
  shape: WorkpieceShape;
  /** Dimensions in mm: [lengthX, widthY, heightZ] (for cylinder: X=diameter, Z=height) */
  dimensionsMm: Vec3;
  /** Center of workpiece relative to J6 flange in mm (flange frame) */
  offsetFromFlangeMm: Vec3;
  /** Auto-position workpiece at distal +Z tip of EOAT */
  autoPlaceAtTip: boolean;
}

export type DynamicProfile = 'gentle' | 'standard' | 'high-speed' | 'aggressive';

export type ApplicationType =
  | 'any'
  | 'pick-place'
  | 'machine-tending'
  | 'palletizing'
  | 'welding'
  | 'assembly'
  | 'dispensing'
  | 'collaborative';

export type EnvironmentRequirement = 'standard' | 'ip67' | 'cleanroom';

export type RobotOem =
  | 'FANUC'
  | 'ABB'
  | 'KUKA'
  | 'Yaskawa'
  | 'Universal Robots'
  | 'Kawasaki';

export interface ProcessConfig {
  requiredReachMm: number;
  requiredRepeatabilityMm: number;
  dresspackMassKg: number;
  dresspackCogLzMm: number;
  dynamicProfile: DynamicProfile;
  safetyMarginPct: number;
  application: ApplicationType;
  environment: EnvironmentRequirement;
  collaborativeOnly: boolean;
  include4AxisPalletizers: boolean;
  selectedOems: RobotOem[];
  /** Global CAD shell/infill factor (0.1 to 1.0) for hollow extrusions/3D prints */
  fillFactor: number;
  /** Optional measured/known EOAT mass override in kg (scales inertia proportionally) */
  measuredMassOverrideKg: number | null;
}

export interface PartMassSummary {
  partId: string;
  name: string;
  included: boolean;
  materialId: string;
  volumeCm3: number;
  surfaceAreaCm2: number;
  massKg: number;
  comCadM: Vec3;
  comFlangeM: Vec3;
  isWatertight: boolean;
  usedShellFallback: boolean;
}

export interface AssemblyMassProperties {
  /** EOAT CAD-only properties (after fill factor / mass override) */
  eoatVolumeCm3: number;
  eoatComputedMassKg: number;
  eoatEffectiveMassKg: number;
  eoatComFlangeM: Vec3;
  eoatInertiaComFlange: InertiaTensor;
  /** Scale factor applied if measuredMassOverrideKg is set */
  massScaleRatio: number;
  /** Combined payload (EOAT + Workpiece + Dresspack) */
  totalMassKg: number;
  totalComFlangeM: Vec3;
  /** Axial CoG offset Lz along J6 axis (mm) */
  cogLzMm: number;
  /** Radial CoG eccentricity Lr = sqrt(Lx² + Ly²) (mm) */
  cogLrMm: number;
  /** Full 3D CoG in flange frame (mm) */
  cogFlangeMm: Vec3;
  /** Combined inertia about Combined CoM in flange axes (kg·m²) */
  totalInertiaCom: InertiaTensor;
  /** Combined inertia about J6 flange origin (kg·m²) */
  totalInertiaFlange: InertiaTensor;
  /** Principal moments of inertia about combined CoM (kg·m²) */
  principalInertias: Vec3;
  /** EOAT bounding box in flange frame (mm) */
  flangeBoundsMm: {
    min: Vec3;
    max: Vec3;
    size: Vec3;
  };
  /** Estimated mounting plate diameter near flange face (mm) */
  estimatedMountDiaMm: number;
  /** Watertight diagnostics */
  allPartsWatertight: boolean;
  anyShellFallback: boolean;
  partSummaries: PartMassSummary[];
  /** Workpiece center in flange coords (mm) after auto-tip resolution */
  resolvedWorkpieceComMm: Vec3;
}

export interface RobotWristLimits {
  j4MomentNm: number;
  j5MomentNm: number;
  j6MomentNm: number;
  j4InertiaKgM2: number;
  j5InertiaKgM2: number;
  j6InertiaKgM2: number;
}

export interface RobotSpec {
  id: string;
  oem: RobotOem;
  model: string;
  series: string;
  axes: 4 | 6;
  collaborative: boolean;
  payloadKg: number;
  reachMm: number;
  repeatabilityMm: number;
  /** Distance from J5 wrist bend axis to J6 mounting flange face (mm) */
  d6OffsetMm: number;
  /** Nominal rated CoG offset at maximum payload (mm) */
  nominalCogLzMm: number;
  nominalCogLrMm: number;
  wristLimits: RobotWristLimits;
  isoFlange: string;
  flangeBoltCircleMm: number;
  ipRating: 'IP54' | 'IP65' | 'IP67';
  cleanroomCapable: boolean;
  robotMassKg: number;
  applications: ApplicationType[];
  priceTier: '$' | '$$' | '$$$' | '$$$$' | '$$$$$';
  notes: string;
}

export type ConstraintAxisKey =
  | 'payload'
  | 'j4Moment'
  | 'j5Moment'
  | 'j6Moment'
  | 'j4Inertia'
  | 'j5Inertia'
  | 'j6Inertia'
  | 'cogEnvelope';

export interface AxisUtilization {
  key: ConstraintAxisKey;
  label: string;
  unit: string;
  staticValue: number;
  factoredValue: number;
  limitValue: number;
  /** Factored utilization percentage (e.g. 74.2 means 74.2% of limit) */
  utilizationPct: number;
  /** Raw static utilization percentage */
  staticUtilizationPct: number;
  passed: boolean;
}

export interface RobotEvaluation {
  robot: RobotSpec;
  passedAll: boolean;
  passedMechanics: boolean;
  passedConstraints: boolean;
  /** Dynamic duty * safety multiplier used */
  combinedFactor: number;
  checks: Record<ConstraintAxisKey, AxisUtilization>;
  /** Highest mechanical utilization % across payload/moments/inertias */
  maxUtilizationPct: number;
  /** The mechanical axis with highest utilization */
  governingAxis: AxisUtilization;
  /** Non-mechanical constraint failures (reach, repeatability, IP, cobot, OEM) */
  nonMechanicalFailures: string[];
  /** Mechanical axis failures */
  mechanicalFailures: string[];
  /** Flange adapter note */
  flangeCompatibility: {
    status: 'direct' | 'adapter-recommended' | 'oversized-tool';
    note: string;
  };
  /** Cost/size efficiency score for ranking passing robots (lower = tighter exact fit) */
  sizingScore: number;
  /** Human-readable explanation of why this robot fits or fails */
  summaryReason: string;
  /** Effective allowable payload at current CoG (kg) */
  allowablePayloadAtCogKg: number;
}

export interface SizingSummary {
  recommended: RobotEvaluation | null;
  stepUp: RobotEvaluation | null;
  bestPerOem: RobotEvaluation[];
  passing: RobotEvaluation[];
  closestFailing: RobotEvaluation[];
  allEvaluations: RobotEvaluation[];
  /** Whether inertia or wrist moment forced a larger robot than mass alone */
  inertiaOrMomentTrap: {
    triggered: boolean;
    massOnlyRobot: RobotEvaluation | null;
    explanation: string;
  };
}
