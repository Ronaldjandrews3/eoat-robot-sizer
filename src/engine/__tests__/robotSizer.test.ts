import { describe, expect, it } from 'vitest';
import { SAMPLE_EOATS } from '../../data/sampleEoats';
import { computeAssemblyMassProperties, createFlangeFrameFromSnap } from '../massProperties';
import { evaluateRobot, sizeRobotsForEoat } from '../robotSizer';
import { studyOffsets, STEP_MM, RANGE_MM } from '../offsetStudy';
import type { ProcessConfig } from '../../types/cad';

function defaultProcess(overrides: Partial<ProcessConfig> = {}): ProcessConfig {
  return {
    requiredReachMm: 1200,
    requiredRepeatabilityMm: 0.1,
    dresspackMassKg: 0,
    dresspackCogLzMm: 50,
    dynamicProfile: 'standard',
    safetyMarginPct: 15,
    application: 'any',
    environment: 'standard',
    collaborativeOnly: false,
    include4AxisPalletizers: false,
    selectedOems: [],
    fillFactor: 1.0,
    measuredMassOverrideKg: null,
    ...overrides,
  };
}

describe('Robot Sizing Engine', () => {
  it('catches the Inertia Trap on the wide Dual-Zone Vacuum Palletizer EOAT', () => {
    const sample = SAMPLE_EOATS.find((s) => s.id === 'sample-vacuum-palletizer')!.build();
    const preset = sample.samplePreset!;
    const flange = createFlangeFrameFromSnap(sample.rawBounds, sample.defaultUnit, 'neg-z');
    const process = defaultProcess(preset.process);
    const props = computeAssemblyMassProperties(
      sample.parts,
      sample.defaultUnit,
      flange,
      preset.workpiece,
      process
    );

    const summary = sizeRobotsForEoat(props, process);
    expect(summary.recommended).not.toBeNull();
    // Wide 1.72 m palletizer has high J6/J5 inertia; verify it recommends a larger robot than mass alone
    expect(summary.inertiaOrMomentTrap.triggered).toBe(true);
    expect(summary.recommended!.robot.payloadKg).toBeGreaterThan(props.totalMassKg * 1.4);
    expect(summary.recommended!.passedAll).toBe(true);
  });

  it('catches the Axial J5 Wrist Moment Trap on the Deep-Bin Extended Wand EOAT', () => {
    const sample = SAMPLE_EOATS.find((s) => s.id === 'sample-bin-picker')!.build();
    const preset = sample.samplePreset!;
    const flange = createFlangeFrameFromSnap(sample.rawBounds, sample.defaultUnit, 'neg-z');
    const process = defaultProcess(preset.process);
    const props = computeAssemblyMassProperties(
      sample.parts,
      sample.defaultUnit,
      flange,
      preset.workpiece,
      process
    );

    const summary = sizeRobotsForEoat(props, process);
    expect(summary.recommended).not.toBeNull();
    expect(summary.recommended!.passedAll).toBe(true);
    // Light payload (~8 kg) at ~600 mm axial CoG forces a much larger robot due to J5 moment
    expect(props.totalMassKg).toBeLessThan(15);
    expect(summary.recommended!.robot.payloadKg).toBeGreaterThanOrEqual(25);
    expect(summary.inertiaOrMomentTrap.triggered).toBe(true);
  });

  it('recommends a certified collaborative robot for the Cobot 2-Finger Electric Gripper', () => {
    const sample = SAMPLE_EOATS.find((s) => s.id === 'sample-cobot-2f')!.build();
    const preset = sample.samplePreset!;
    const flange = createFlangeFrameFromSnap(sample.rawBounds, sample.defaultUnit, 'neg-z');
    const process = defaultProcess(preset.process);
    const props = computeAssemblyMassProperties(
      sample.parts,
      sample.defaultUnit,
      flange,
      preset.workpiece,
      process
    );

    const summary = sizeRobotsForEoat(props, process);
    expect(summary.recommended).not.toBeNull();
    expect(summary.recommended!.robot.collaborative).toBe(true);
    expect(summary.recommended!.robot.payloadKg).toBeLessThanOrEqual(12.5);
  });

  it('honors OEM, IP67, and Reach constraints strictly', () => {
    const sample = SAMPLE_EOATS.find((s) => s.id === 'sample-cnc-dual-chuck')!.build();
    const preset = sample.samplePreset!;
    const flange = createFlangeFrameFromSnap(sample.rawBounds, sample.defaultUnit, 'neg-z');
    const process = defaultProcess({
      ...preset.process,
      selectedOems: ['FANUC'],
      environment: 'ip67',
      requiredReachMm: 1800,
    });
    const props = computeAssemblyMassProperties(
      sample.parts,
      sample.defaultUnit,
      flange,
      preset.workpiece,
      process
    );

    const summary = sizeRobotsForEoat(props, process);
    expect(summary.recommended).not.toBeNull();
    expect(summary.recommended!.robot.oem).toBe('FANUC');
    expect(summary.recommended!.robot.ipRating).toBe('IP67');
    expect(summary.recommended!.robot.reachMm).toBeGreaterThanOrEqual(1800);
    expect(summary.passing.every((e) => e.robot.oem === 'FANUC')).toBe(true);
  });
});

describe('Workpiece offset study', () => {
  const sample = SAMPLE_EOATS.find(s => s.id === 'sample-vacuum-palletizer')!.build();
  const { workpiece, process: defaults } = sample.samplePreset!;
  const frame = createFlangeFrameFromSnap(sample.rawBounds, sample.defaultUnit, 'neg-z');
  const process = defaultProcess(defaults);
  const baseline = computeAssemblyMassProperties(sample.parts, sample.defaultUnit, frame, workpiece, process);
  const robot = sizeRobotsForEoat(baseline, process).recommended!.robot;

  it('preserves the current robot, load and auto-placement while finding the nearest sampled overload', () => {
    const study = studyOffsets(robot, baseline, workpiece, process, 0)!;
    expect(study.samples).toHaveLength(2 * RANGE_MM / STEP_MM + 1);
    expect(study.origin.evaluation).toEqual(evaluateRobot(robot, baseline, process));
    expect(study.samples.every(s => s.evaluation.robot === robot)).toBe(true);
    expect(study.samples.every(s => s.evaluation.checks.payload.staticValue === baseline.totalMassKg)).toBe(true);
    const overload = study.nearestChange!;
    expect(overload.shiftMm).toBe(780);
    expect(overload.evaluation.governingAxis.key).toBe('j6Inertia');
    expect(overload.evaluation.passedMechanics).toBe(false);
    expect(study.samples.filter(s => Math.abs(s.shiftMm) < 780).every(s => s.evaluation.passedMechanics)).toBe(true);
    expect(overload.cogMm - study.origin.cogMm).toBeCloseTo(780 * workpiece.massKg / baseline.totalMassKg, 8);
    expect(baseline.resolvedWorkpieceComMm[0]).toBeCloseTo(0);
    expect(workpiece.autoPlaceAtTip).toBe(true);
  });

  it('matches the parallel-axis increment on X and leaves J6 inertia constant on Z', () => {
    const xStudy = studyOffsets(robot, baseline, workpiece, process, 0)!;
    const zStudy = studyOffsets(robot, baseline, workpiece, process, 2)!;
    const baseIzz = baseline.totalInertiaFlange.izz;
    const shiftM = RANGE_MM * 0.001;
    expect(xStudy.samples.at(-1)!.evaluation.checks.j6Inertia.staticValue)
      .toBeCloseTo(baseIzz + workpiece.massKg * shiftM ** 2, 8);
    expect(zStudy.samples.at(-1)!.evaluation.checks.j6Inertia.staticValue).toBeCloseTo(baseIzz, 8);
    expect(zStudy.nearestChange?.shiftMm).toBe(595);
    expect(zStudy.nearestChange?.evaluation.governingAxis.key).toBe('j4Inertia');
  });

  it('uses a negative shift to recover from an off-center baseline without dropping process constraints', () => {
    const settings = { ...process, measuredMassOverrideKg: 24, requiredReachMm: 9999 };
    const part = { ...workpiece, autoPlaceAtTip: false, offsetFromFlangeMm: [0, 950, 380] as [number, number, number] };
    const props = computeAssemblyMassProperties(sample.parts, sample.defaultUnit, frame, part, settings);
    const study = studyOffsets(robot, props, part, settings, 1)!;
    const recovered = study.nearestChange!;
    expect(study.origin.evaluation.passedMechanics).toBe(false);
    expect(recovered.shiftMm).toBeLessThan(0);
    expect(recovered.evaluation.passedMechanics).toBe(true);
    expect(recovered.evaluation.passedAll).toBe(false);
    const recalculated = computeAssemblyMassProperties(sample.parts, sample.defaultUnit, frame, {
      ...part, offsetFromFlangeMm: [0, 950 + recovered.shiftMm, 380],
    }, settings);
    expect(recovered.evaluation).toEqual(evaluateRobot(robot, recalculated, settings));
    expect(part.offsetFromFlangeMm).toEqual([0, 950, 380]);
  });

  it('does not invent a transition when the payload is over the limit across the sweep', () => {
    const study = studyOffsets({ ...robot, payloadKg: 1 }, baseline, workpiece, process, 0)!;
    expect(study.nearestChange).toBeNull();
    expect(study.samples.every(s => !s.evaluation.passedMechanics)).toBe(true);
  });

  it('requires a workpiece with mass', () => {
    expect(studyOffsets(robot, baseline, { ...workpiece, enabled: false }, process, 0)).toBeNull();
    expect(studyOffsets(robot, baseline, { ...workpiece, massKg: 0 }, process, 0)).toBeNull();
  });
});
