import { ROBOT_CATALOG } from '../data/robots';
import type {
  AssemblyMassProperties,
  AxisUtilization,
  ConstraintAxisKey,
  DynamicProfile,
  ProcessConfig,
  RobotEvaluation,
  RobotOem,
  RobotSpec,
  SizingSummary,
} from '../types/cad';
import { shiftInertiaTensor } from './massProperties';

export const GRAVITY = 9.80665;

export const DYNAMIC_PROFILE_CONFIG: Record<
  DynamicProfile,
  { label: string; factor: number; description: string }
> = {
  gentle: {
    label: 'Gentle / Cobot',
    factor: 0.85,
    description: 'Reduced-speed collaborative or high-precision assembly (<50% accel).',
  },
  standard: {
    label: 'Standard Nominal',
    factor: 1.0,
    description: 'OEM datasheet nominal cycle speed & standard motion profile.',
  },
  'high-speed': {
    label: 'High-Speed Cycle',
    factor: 1.2,
    description: 'Aggressive continuous production pick-and-place / short-cycle tending.',
  },
  aggressive: {
    label: 'Max-G / Heavy Brake',
    factor: 1.45,
    description: 'Maximum acceleration, rapid wrist flips, or frequent E-stop braking.',
  },
};

const PRICE_TIER_WEIGHT: Record<RobotSpec['priceTier'], number> = {
  $: 1,
  $$: 2,
  $$$: 3,
  $$$$: 4,
  $$$$$: 5,
};

/**
 * Computes maximum static payload (kg) allowed by a robot at a given CoG (Lz, Lr in mm),
 * consistent with its rated payload and J5/J6 allowable wrist moments.
 */
export function computeAllowablePayloadAtCog(
  robot: RobotSpec,
  cogLzMm: number,
  cogLrMm: number
): number {
  const lzEffM = Math.max(Math.abs(cogLzMm + robot.d6OffsetMm), Math.abs(cogLzMm)) * 0.001;
  const lrM = Math.abs(cogLrMm) * 0.001;
  const leverJ5M = Math.hypot(lzEffM, lrM);

  let maxMass = robot.payloadKg;

  if (robot.axes === 6 && leverJ5M > 1e-4) {
    const mFromJ5 = robot.wristLimits.j5MomentNm / (GRAVITY * leverJ5M);
    maxMass = Math.min(maxMass, mFromJ5);
  }
  if (lrM > 1e-4) {
    const mFromJ6 = robot.wristLimits.j6MomentNm / (GRAVITY * lrM);
    maxMass = Math.min(maxMass, mFromJ6);
  }
  return Math.max(0, maxMass);
}

/**
 * Evaluates a single candidate robot against computed EOAT+Workpiece mass properties & process specs.
 */
export function evaluateRobot(
  robot: RobotSpec,
  props: AssemblyMassProperties,
  process: ProcessConfig
): RobotEvaluation {
  const dynamicFactor = DYNAMIC_PROFILE_CONFIG[process.dynamicProfile].factor;
  const safetyMult = 1 + Math.max(0, process.safetyMarginPct) / 100;
  const combinedFactor = dynamicFactor * safetyMult;

  const M = props.totalMassKg;
  const lxM = props.totalComFlangeM[0];
  const lyM = props.totalComFlangeM[1];
  const lzM = props.totalComFlangeM[2];
  const lrM = Math.hypot(lxM, lyM);
  const d6M = robot.d6OffsetMm * 0.001;

  // Distance along tool axis from J5 wrist pivot (located at z = -d6 in flange frame)
  const lzFromJ5M = Math.max(Math.abs(lzM + d6M), Math.abs(lzM));
  const leverJ5M = Math.hypot(lzFromJ5M, lrM);

  // Shift combined inertia tensor from CoM to J5 wrist pivot (0, 0, -d6)
  // Vector from target J5 pivot to CoM: (lx, ly, lz + d6)
  const inertiaAtJ5 = shiftInertiaTensor(props.totalInertiaCom, M, [
    lxM,
    lyM,
    lzM + d6M,
  ]);

  // Worst-case J6 inertia (about tool Z axis through flange origin)
  const iJ6Static = props.totalInertiaFlange.izz;

  // Worst-case transverse inertia in XY plane about J5 pivot across ALL 360° J6 clocking angles
  const iAvg = 0.5 * (inertiaAtJ5.ixx + inertiaAtJ5.iyy);
  const iDiff = 0.5 * (inertiaAtJ5.ixx - inertiaAtJ5.iyy);
  const iTransMax = iAvg + Math.hypot(iDiff, inertiaAtJ5.ixy);

  // 4-axis palletizers hold the flange vertically (no J4/J5 wrist pitching to horizontal)
  const is4Axis = robot.axes === 4;

  const iJ5Static = is4Axis ? iTransMax * 0.25 : iTransMax;
  const iJ4Static = is4Axis ? iJ6Static : Math.max(iTransMax, iJ6Static);

  // Static worst-case wrist gravitational moments (Nm)
  const mJ6Static = M * GRAVITY * lrM;
  const mJ5Static = is4Axis ? M * GRAVITY * lrM : M * GRAVITY * leverJ5M;
  const mJ4Static = is4Axis ? M * GRAVITY * lrM : M * GRAVITY * leverJ5M;

  const allowablePayloadAtCogKg = computeAllowablePayloadAtCog(
    robot,
    props.cogLzMm,
    props.cogLrMm
  );

  const makeCheck = (
    key: ConstraintAxisKey,
    label: string,
    unit: string,
    staticValue: number,
    limitValue: number
  ): AxisUtilization => {
    const factoredValue = staticValue * combinedFactor;
    const staticUtilizationPct = limitValue > 0 ? (staticValue / limitValue) * 100 : 999;
    const utilizationPct = limitValue > 0 ? (factoredValue / limitValue) * 100 : 999;
    return {
      key,
      label,
      unit,
      staticValue,
      factoredValue,
      limitValue,
      utilizationPct,
      staticUtilizationPct,
      passed: utilizationPct <= 100.0001,
    };
  };

  const checks: Record<ConstraintAxisKey, AxisUtilization> = {
    payload: makeCheck('payload', 'Payload Mass', 'kg', M, robot.payloadKg),
    j4Moment: makeCheck(
      'j4Moment',
      'J4 Wrist Moment',
      'Nm',
      mJ4Static,
      robot.wristLimits.j4MomentNm
    ),
    j5Moment: makeCheck(
      'j5Moment',
      'J5 Wrist Moment',
      'Nm',
      mJ5Static,
      robot.wristLimits.j5MomentNm
    ),
    j6Moment: makeCheck(
      'j6Moment',
      'J6 Flange Moment',
      'Nm',
      mJ6Static,
      robot.wristLimits.j6MomentNm
    ),
    j4Inertia: makeCheck(
      'j4Inertia',
      'J4 Wrist Inertia',
      'kg·m²',
      iJ4Static,
      robot.wristLimits.j4InertiaKgM2
    ),
    j5Inertia: makeCheck(
      'j5Inertia',
      'J5 Wrist Inertia',
      'kg·m²',
      iJ5Static,
      robot.wristLimits.j5InertiaKgM2
    ),
    j6Inertia: makeCheck(
      'j6Inertia',
      'J6 Flange Inertia',
      'kg·m²',
      iJ6Static,
      robot.wristLimits.j6InertiaKgM2
    ),
    cogEnvelope: makeCheck(
      'cogEnvelope',
      'CoG Load Envelope',
      'kg',
      M,
      Math.max(0.01, allowablePayloadAtCogKg)
    ),
  };

  const primarySeven: AxisUtilization[] = [
    checks.payload,
    checks.j4Moment,
    checks.j5Moment,
    checks.j6Moment,
    checks.j4Inertia,
    checks.j5Inertia,
    checks.j6Inertia,
  ];

  let governingAxis = primarySeven[0];
  for (const c of primarySeven) {
    if (c.utilizationPct > governingAxis.utilizationPct) {
      governingAxis = c;
    }
  }

  const maxUtilizationPct = governingAxis.utilizationPct;
  const mechanicalFailures = primarySeven
    .filter((c) => !c.passed)
    .map(
      (c) =>
        `${c.label}: ${c.factoredValue.toFixed(2)} ${c.unit} > ${c.limitValue.toFixed(2)} ${c.unit} (${c.utilizationPct.toFixed(0)}%)`
    );

  const passedMechanics = mechanicalFailures.length === 0;

  // Non-mechanical process constraints
  const nonMechanicalFailures: string[] = [];
  if (process.selectedOems.length > 0 && !process.selectedOems.includes(robot.oem)) {
    nonMechanicalFailures.push(`OEM filtered out (${robot.oem})`);
  }
  if (robot.reachMm < process.requiredReachMm) {
    nonMechanicalFailures.push(
      `Reach ${robot.reachMm} mm < required ${process.requiredReachMm} mm`
    );
  }
  if (robot.repeatabilityMm > process.requiredRepeatabilityMm + 1e-6) {
    nonMechanicalFailures.push(
      `Repeatability ±${robot.repeatabilityMm} mm > required ±${process.requiredRepeatabilityMm} mm`
    );
  }
  if (process.collaborativeOnly && !robot.collaborative) {
    nonMechanicalFailures.push('Requires certified collaborative robot (ISO/TS 15066)');
  }
  if (process.environment === 'ip67' && robot.ipRating !== 'IP67') {
    nonMechanicalFailures.push(`IP rating ${robot.ipRating} < required IP67`);
  }
  if (process.environment === 'cleanroom' && !robot.cleanroomCapable) {
    nonMechanicalFailures.push('Not cleanroom-rated');
  }
  if (!process.include4AxisPalletizers && robot.axes === 4) {
    nonMechanicalFailures.push('4-axis palletizer excluded (6-axis articulated required)');
  }

  const passedConstraints = nonMechanicalFailures.length === 0;
  const passedAll = passedMechanics && passedConstraints;

  // ISO 9409-1 Flange fit check
  const estDia = props.estimatedMountDiaMm;
  let flangeCompatibility: RobotEvaluation['flangeCompatibility'];
  if (estDia <= 0) {
    flangeCompatibility = {
      status: 'direct',
      note: `Standard ${robot.isoFlange} (Ø${robot.flangeBoltCircleMm} mm PCD).`,
    };
  } else if (Math.abs(estDia - robot.flangeBoltCircleMm * 1.25) <= 35) {
    flangeCompatibility = {
      status: 'direct',
      note: `Direct bolt-on match to ${robot.isoFlange} (EOAT base ~Ø${estDia} mm).`,
    };
  } else if (estDia > robot.flangeBoltCircleMm * 1.9) {
    flangeCompatibility = {
      status: 'adapter-recommended',
      note: `EOAT mount base (~Ø${estDia} mm) exceeds ${robot.isoFlange} — use machined transition plate.`,
    };
  } else {
    flangeCompatibility = {
      status: 'adapter-recommended',
      note: `Match EOAT bolt pattern to ${robot.isoFlange} (Ø${robot.flangeBoltCircleMm} mm PCD) or add adapter plate.`,
    };
  }

  // Ranking score for passing robots: prefer the exact smallest capable robot class
  // (avoids recommending a 500 kg robot for a 15 kg gripper!)
  const appBonus =
    process.application !== 'any' && robot.applications.includes(process.application) ? -8 : 0;
  const cobotBonus =
    process.application === 'collaborative' && robot.collaborative ? -12 : 0;
  const oversizePenalty = robot.payloadKg * 0.45 + robot.robotMassKg * 0.015;
  const reachExcessPenalty = Math.max(0, robot.reachMm - process.requiredReachMm) * 0.008;
  // Slightly prefer robots operating in the sweet spot (45–88% governing utilization)
  const utilPenalty = Math.abs(Math.min(100, maxUtilizationPct) - 72) * 0.25;
  const tierPenalty = PRICE_TIER_WEIGHT[robot.priceTier] * 9;

  const sizingScore =
    oversizePenalty + reachExcessPenalty + utilPenalty + tierPenalty + appBonus + cobotBonus;

  let summaryReason: string;
  if (passedAll) {
    summaryReason = `Passes all 7 wrist & payload limits (${maxUtilizationPct.toFixed(0)}% max utilization, governed by ${governingAxis.label}).`;
  } else if (!passedMechanics) {
    summaryReason = `Fails ${governingAxis.label} at ${governingAxis.utilizationPct.toFixed(0)}% (${governingAxis.factoredValue.toFixed(2)} vs ${governingAxis.limitValue.toFixed(2)} ${governingAxis.unit}).`;
  } else {
    summaryReason = nonMechanicalFailures[0];
  }

  return {
    robot,
    passedAll,
    passedMechanics,
    passedConstraints,
    combinedFactor,
    checks,
    maxUtilizationPct,
    governingAxis,
    nonMechanicalFailures,
    mechanicalFailures,
    flangeCompatibility,
    sizingScore,
    summaryReason,
    allowablePayloadAtCogKg,
  };
}

/**
 * Runs the full robot selection engine across the entire OEM catalog and returns the exact
 * recommended robot, next step-up, best per OEM, closest failing models, and inertia-trap diagnosis.
 */
export function sizeRobotsForEoat(
  props: AssemblyMassProperties,
  process: ProcessConfig,
  catalog: RobotSpec[] = ROBOT_CATALOG
): SizingSummary {
  const allEvaluations = catalog.map((robot) => evaluateRobot(robot, props, process));

  const passing = allEvaluations
    .filter((ev) => ev.passedAll)
    .sort((a, b) => a.sizingScore - b.sizingScore);

  const recommended = passing[0] ?? null;

  // Pick a meaningful step-up robot with higher capacity/headroom than recommended
  const stepUp =
    passing.find(
      (ev) =>
        recommended !== null &&
        ev.robot.id !== recommended.robot.id &&
        ev.maxUtilizationPct < recommended.maxUtilizationPct - 6 &&
        ev.robot.payloadKg >= recommended.robot.payloadKg
    ) ??
    passing[1] ??
    null;

  // Best passing model for each OEM
  const seenOems = new Set<RobotOem>();
  const bestPerOem: RobotEvaluation[] = [];
  for (const ev of passing) {
    if (!seenOems.has(ev.robot.oem)) {
      seenOems.add(ev.robot.oem);
      bestPerOem.push(ev);
    }
  }

  // Closest failing robots that passed process constraints (reach/OEM/IP) but failed mechanics
  // This shows engineers WHY the next-size-down robot cannot be used!
  const closestFailing = allEvaluations
    .filter((ev) => !ev.passedMechanics && ev.passedConstraints)
    .sort((a, b) => a.maxUtilizationPct - b.maxUtilizationPct)
    .slice(0, 6);

  // Detect the classic "Inertia / Wrist Moment Trap":
  // Would a much smaller robot pass payload mass alone + process constraints?
  const massOnlyCandidates = allEvaluations
    .filter((ev) => ev.checks.payload.passed && ev.passedConstraints)
    .sort((a, b) => a.robot.payloadKg - b.robot.payloadKg || a.sizingScore - b.sizingScore);

  const massOnlyRobot = massOnlyCandidates[0] ?? null;

  let inertiaOrMomentTrap: SizingSummary['inertiaOrMomentTrap'] = {
    triggered: false,
    massOnlyRobot: null,
    explanation: '',
  };

  if (
    recommended &&
    massOnlyRobot &&
    !massOnlyRobot.passedMechanics &&
    recommended.robot.payloadKg > massOnlyRobot.robot.payloadKg * 1.15
  ) {
    const failAxis = massOnlyRobot.governingAxis;
    inertiaOrMomentTrap = {
      triggered: true,
      massOnlyRobot,
      explanation: `Payload mass alone (${props.totalMassKg.toFixed(1)} kg) would fit a ${massOnlyRobot.robot.payloadKg} kg class robot like the ${massOnlyRobot.robot.oem} ${massOnlyRobot.robot.model}, but it fails ${failAxis.label} at ${failAxis.utilizationPct.toFixed(0)}% (${failAxis.factoredValue.toFixed(2)} vs ${failAxis.limitValue.toFixed(2)} ${failAxis.unit}). You must step up to the ${recommended.robot.payloadKg} kg class (${recommended.robot.oem} ${recommended.robot.model}).`,
    };
  }

  return {
    recommended,
    stepUp,
    bestPerOem,
    passing,
    closestFailing,
    allEvaluations,
    inertiaOrMomentTrap,
  };
}

export interface OptimizationOpportunity {
  id: string;
  title: string;
  actionLabel: string;
  impactSummary: string;
  targetRobot: RobotEvaluation;
  massSavedKg: number;
  inertiaSavedPct: number;
  kind: 'cfrp-swap' | 'allow-4axis' | 'trim-safety';
}

/**
 * Computes actionable, physics-backed optimization recommendations (e.g., swapping
 * aluminum/steel beams to carbon fiber or enabling 4-axis palletizers) that actually
 * unlock a smaller / lower-cost robot class!
 */
export function computeOptimizationOpportunities(
  parts: import('../types/cad').CadPart[],
  unit: import('../types/cad').CadUnit,
  flangeFrame: import('../types/cad').FlangeFrame,
  workpiece: import('../types/cad').WorkpieceConfig,
  process: ProcessConfig,
  currentProps: AssemblyMassProperties,
  currentSizing: SizingSummary,
  computePropsFn: typeof import('./massProperties').computeAssemblyMassProperties
): OptimizationOpportunity[] {
  const opportunities: OptimizationOpportunity[] = [];
  const currentRec = currentSizing.recommended;
  if (!currentRec) return opportunities;

  // Opportunity 1: Swap heavy metal beams/extrusions/plates to Carbon Fiber (CFRP)
  const metalIds = new Set(['steel-1018', 'ss-304', 'al-6061', 'al-7075', 'al-extrusion']);
  const hasSwappable = parts.some(
    (p) =>
      p.included &&
      metalIds.has(p.materialId) &&
      !/flange|iso|bolt|pin|jaw/i.test(p.name)
  );

  if (hasSwappable && process.measuredMassOverrideKg === null) {
    const cfrpParts = parts.map((p) =>
      p.included &&
      metalIds.has(p.materialId) &&
      !/flange|iso|bolt|pin|jaw/i.test(p.name)
        ? { ...p, materialId: 'cfrp' }
        : p
    );
    const cfrpProps = computePropsFn(cfrpParts, unit, flangeFrame, workpiece, process);
    const cfrpSizing = sizeRobotsForEoat(cfrpProps, process);
    const massSaved = currentProps.totalMassKg - cfrpProps.totalMassKg;
    const j6Before = Math.max(1e-6, currentProps.totalInertiaFlange.izz);
    const inertiaSavedPct = ((j6Before - cfrpProps.totalInertiaFlange.izz) / j6Before) * 100;

    if (
      cfrpSizing.recommended &&
      cfrpSizing.recommended.robot.payloadKg < currentRec.robot.payloadKg &&
      massSaved > 0.5
    ) {
      opportunities.push({
        id: 'opt-cfrp',
        title: `Downsize to ${cfrpSizing.recommended.robot.oem} ${cfrpSizing.recommended.robot.model}`,
        actionLabel: 'Apply CFRP Frame',
        impactSummary: `Swapping structural frame bodies to Carbon Fiber (CFRP) cuts ${massSaved.toFixed(1)} kg & ${Math.max(0, inertiaSavedPct).toFixed(0)}% J6 inertia — dropping from ${currentRec.robot.payloadKg} kg to ${cfrpSizing.recommended.robot.payloadKg} kg class.`,
        targetRobot: cfrpSizing.recommended,
        massSavedKg: massSaved,
        inertiaSavedPct: Math.max(0, inertiaSavedPct),
        kind: 'cfrp-swap',
      });
    }
  }

  // Opportunity 2: If application is palletizing and 4-axis palletizers are disabled
  if (
    !process.include4AxisPalletizers &&
    (process.application === 'palletizing' || currentRec.robot.payloadKg >= 80)
  ) {
    const palSizing = sizeRobotsForEoat(currentProps, {
      ...process,
      include4AxisPalletizers: true,
    });
    const best4Axis = palSizing.passing.find((e) => e.robot.axes === 4);
    if (best4Axis && best4Axis.maxUtilizationPct < currentRec.maxUtilizationPct - 10) {
      opportunities.push({
        id: 'opt-4axis',
        title: `Consider 4-Axis Palletizer (${best4Axis.robot.oem} ${best4Axis.robot.model})`,
        actionLabel: 'Enable 4-Axis',
        impactSummary: `Dedicated 4-axis palletizer keeps the EOAT vertical, slashing wrist bending moments (${best4Axis.maxUtilizationPct.toFixed(0)}% peak load, ${best4Axis.robot.reachMm} mm reach) with up to 2,000 cycles/hr.`,
        targetRobot: best4Axis,
        massSavedKg: 0,
        inertiaSavedPct: 0,
        kind: 'allow-4axis',
      });
    }
  }

  return opportunities;
}

