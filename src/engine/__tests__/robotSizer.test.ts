import { describe, expect, it } from 'vitest';
import { SAMPLE_EOATS } from '../../data/sampleEoats';
import { computeAssemblyMassProperties, createFlangeFrameFromSnap } from '../massProperties';
import { sizeRobotsForEoat } from '../robotSizer';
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
    // Wide 1.18m palletizer has high J6/J5 inertia; verify it recommends a larger robot than mass alone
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
