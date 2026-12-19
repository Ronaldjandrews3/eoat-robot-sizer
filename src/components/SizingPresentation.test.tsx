import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { SAMPLE_EOATS } from '../data/sampleEoats';
import { computeAssemblyMassProperties, createFlangeFrameFromSnap } from '../engine/massProperties';
import { generateHtmlSizingReport } from '../engine/reportExport';
import { sizeRobotsForEoat } from '../engine/robotSizer';
import type { LoadedCadModel, ProcessConfig } from '../types/cad';
import { ProcessConfigPanel } from './ProcessConfigPanel';

function fixture(model: LoadedCadModel) {
  const preset = model.samplePreset!;
  const process: ProcessConfig = {
    requiredReachMm: 1500,
    requiredRepeatabilityMm: 0.1,
    dresspackMassKg: 1.5,
    dresspackCogLzMm: 55,
    dynamicProfile: 'standard',
    safetyMarginPct: 15,
    application: 'any',
    environment: 'standard',
    collaborativeOnly: false,
    include4AxisPalletizers: false,
    selectedOems: [],
    fillFactor: 1,
    measuredMassOverrideKg: null,
    ...preset.process,
  };
  const unit = model.defaultUnit;
  const snap = preset.flangeSnap === 'custom' ? 'neg-z' : preset.flangeSnap;
  const flange = createFlangeFrameFromSnap(model.rawBounds, unit, snap);
  const workpiece = preset.workpiece;
  const massProps = computeAssemblyMassProperties(model.parts, unit, flange, workpiece, process);
  return { process, massProps, workpiece };
}

it.each(SAMPLE_EOATS)('shows the actual repeatability for $label', ({ build }) => {
  const props = fixture(build());
  const html = renderToStaticMarkup(
    <ProcessConfigPanel {...props} onUpdateProcess={() => {}} onUpdateWorkpiece={() => {}} />
  );
  const mm = props.process.requiredRepeatabilityMm;
  const selected = html.match(/<option [^>]*selected[^>]*>±[^<]+<\/option>/g);
  expect(selected).toHaveLength(1);
  expect(selected![0]).toContain(`value="${mm}"`);
  expect(selected![0]).toContain(`±${mm.toFixed(2)} mm`);
});

it('flags an inspected failing model in the printable report even when other robots pass', () => {
  const model = SAMPLE_EOATS.find((s) => s.id === 'sample-vacuum-palletizer')!.build();
  const { massProps, workpiece, process } = fixture(model);
  const sizing = sizeRobotsForEoat(massProps, process);
  const inspected = sizing.inertiaOrMomentTrap.massOnlyRobot!;
  expect(inspected.passedAll).toBe(false);
  expect(sizing.recommended?.passedAll).toBe(true);
  const html = generateHtmlSizingReport(
    model,
    model.defaultUnit,
    massProps,
    workpiece,
    process,
    sizing,
    inspected
  );
  expect(html).toContain('Selected model · Outside modeled limits or constraints');
  expect(html).toContain(inspected.robot.model);
});
