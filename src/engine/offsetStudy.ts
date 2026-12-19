import type {
  AssemblyMassProperties,
  ProcessConfig,
  RobotSpec,
  Vec3,
  WorkpieceConfig,
} from '../types/cad';
import { combinePayload } from './massProperties';
import { evaluateRobot } from './robotSizer';

export const STEP_MM = 5;
export const RANGE_MM = 1000;
export type StudyAxis = 0 | 1 | 2;

/** Shift only the workpiece CoM, keeping the same robot, tool and process for the entire sweep. */
export function studyOffsets(
  robot: RobotSpec,
  baseline: AssemblyMassProperties,
  workpiece: WorkpieceConfig,
  process: ProcessConfig,
  axis: StudyAxis
) {
  if (!workpiece.enabled || !(workpiece.massKg > 0)) return null;

  const samples = Array.from({ length: (2 * RANGE_MM) / STEP_MM + 1 }, (_, index) => {
    const shiftMm = index * STEP_MM - RANGE_MM;
    const offsetFromFlangeMm: Vec3 = [...baseline.resolvedWorkpieceComMm];
    offsetFromFlangeMm[axis] += shiftMm;
    const props = combinePayload(
      baseline,
      { ...workpiece, autoPlaceAtTip: false, offsetFromFlangeMm },
      process
    );
    return {
      shiftMm,
      workpieceMm: offsetFromFlangeMm[axis],
      cogMm: props.cogFlangeMm[axis],
      evaluation: evaluateRobot(robot, props, process),
    };
  });

  const center = RANGE_MM / STEP_MM;
  const origin = samples[center];
  // Search in both directions. Off-center baselines can improve in one direction.
  // In a tie, prefer the positive shift for a repeatable walkthrough.
  for (let i = 1; i <= center; i++) {
    for (const sample of [samples[center + i], samples[center - i]]) {
      if (sample.evaluation.passedMechanics !== origin.evaluation.passedMechanics) {
        return { samples, origin, nearestChange: sample };
      }
    }
  }
  return { samples, origin, nearestChange: null };
}

export type OffsetStudy = NonNullable<ReturnType<typeof studyOffsets>>;
