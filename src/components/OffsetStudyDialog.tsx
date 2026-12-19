import { useMemo, useRef, useState } from 'react';
import { ChartSpline, X } from 'lucide-react';
import {
  RANGE_MM,
  STEP_MM,
  studyOffsets,
  type OffsetStudy,
  type StudyAxis,
} from '../engine/offsetStudy';
import type { AssemblyMassProperties, ProcessConfig, RobotSpec, WorkpieceConfig } from '../types/cad';

interface StudyProps {
  robot: RobotSpec;
  massProps: AssemblyMassProperties;
  workpiece: WorkpieceConfig;
  process: ProcessConfig;
}

const axes = ['X', 'Y', 'Z'] as const;
const signed = (n: number) => (n > 0 ? '+' + n : String(n));
function percent(value: number) {
  // Keep loads just beyond the limit distinguishable from exactly 100%.
  if (value > 100.0001 && value < 100.05) return '>100%';
  return value.toFixed(1) + '%';
}

function SweepChart({ study, index }: { study: OffsetStudy; index: number }) {
  const { samples, origin } = study;
  const traces = useMemo(
    () =>
      samples.map(({ evaluation: { checks: c } }) => ({
        moment: Math.max(
          c.j4Moment.utilizationPct,
          c.j5Moment.utilizationPct,
          c.j6Moment.utilizationPct
        ),
        inertia: Math.max(
          c.j4Inertia.utilizationPct,
          c.j5Inertia.utilizationPct,
          c.j6Inertia.utilizationPct
        ),
      })),
    [samples]
  );

  const payload = origin.evaluation.checks.payload.utilizationPct;
  const top = Math.ceil(Math.max(120, ...samples.map((s) => s.evaluation.maxUtilizationPct)) / 25) * 25;
  const x = (i: number) => 50 + (i / (samples.length - 1)) * 360;
  const y = (pct: number) => 179 - (160 * pct) / top;
  const lines = [
    { key: 'moment', label: 'Peak moment', color: '#75dbff' },
    { key: 'inertia', label: 'Peak inertia', color: '#ffd452' },
  ] as const;
  const cursor = x(index);
  return (
    <div className="doom-inset p-2">
      <div className="flex flex-wrap justify-center gap-x-4 text-xs">
        {lines.map((line) => (
          <span key={line.key} style={{ color: line.color }}>
            {line.label}
          </span>
        ))}
        <span className="text-[#aff39d]">Payload</span>
      </div>
      <svg
        viewBox="0 0 436 212"
        className="w-full"
        role="img"
        aria-label="Peak wrist moment, peak inertia and payload as percentages of their limits against workpiece shift in millimeters. See the comparison table for exact readings."
      >
        <rect x="50" y="19" width="360" height={y(100) - 19} fill="#351513" />
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line
              x1={50 + i * 90}
              x2={50 + i * 90}
              y1="19"
              y2="179"
              stroke={i === 2 ? '#989e9e' : '#454948'}
            />
            <text x={50 + i * 90} y="198" textAnchor="middle" fill="#cecfc6" fontSize="14">
              {signed(((i - 2) * RANGE_MM) / 2)}
            </text>
          </g>
        ))}
        {(top > 1000 ? [100, top] : [0, 100, top]).map((tick) => (
          <g key={tick} fill={tick === 100 ? '#ff9887' : '#cecfc6'}>
            <line
              x1="50"
              x2="410"
              y1={y(tick)}
              y2={y(tick)}
              stroke={tick === 100 ? '#ff877d' : '#626861'}
            />
            <text x="45" y={y(tick) + 4} textAnchor="end" fontSize="14">
              {tick > 9999 ? (tick / 1000).toFixed(0) + 'k' : tick}%
            </text>
          </g>
        ))}
        <path d={`M50 ${y(payload)} h360`} stroke="#aff39d" strokeDasharray="5 3" strokeWidth="2" />
        <line x1={cursor} x2={cursor} y1="19" y2="179" stroke="#fff" strokeDasharray="3 3" />
        {lines.map(({ key, color }) => (
          <g key={key}>
            <polyline
              points={traces.map((t, i) => `${x(i).toFixed(1)},${y(t[key]).toFixed(2)}`).join(' ')}
              fill="none"
              stroke={color}
              strokeWidth="2.4"
            />
            <circle cx={cursor} cy={y(traces[index][key])} r="4.5" fill={color} stroke="#090b0a" />
          </g>
        ))}
      </svg>
    </div>
  );
}

function StudyBody({ robot, massProps, workpiece, process }: StudyProps) {
  const [axis, setAxis] = useState<StudyAxis>(0);
  const [shift, setShift] = useState(0);
  const study = useMemo(
    () => studyOffsets(robot, massProps, workpiece, process, axis),
    [robot, massProps, workpiece, process, axis]
  );
  if (!study) return null;

  const { origin, nearestChange } = study;
  const index = (shift + RANGE_MM) / STEP_MM;
  const sample = study.samples[index];
  const { governingAxis, passedMechanics, checks, combinedFactor, nonMechanicalFailures } =
    sample.evaluation;
  const mechanicalChecks = Object.values(checks).filter((check) => check.key !== 'cogEnvelope');
  const staticOverload =
    combinedFactor < 1 && mechanicalChecks.some((c) => c.staticUtilizationPct > 100);
  return (
    <div className="space-y-4 p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-bold text-white">
            {robot.oem} {robot.model}
          </p>
          <p className="text-[#c5c6bf]">
            {massProps.totalMassKg.toFixed(2)} kg total · {workpiece.massKg} kg part ·{' '}
            {Number(combinedFactor.toFixed(4))}×
          </p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Flange axis">
          {axes.map((name, i) => (
            <button
              key={name}
              type="button"
              aria-pressed={axis === i}
              onClick={() => setAxis(i as StudyAxis)}
              className={`w-12 py-2 font-bold ${axis === i ? 'doom-btn-active' : 'doom-btn'}`}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-[1.25fr_1fr]">
        <section className="min-w-0">
          <SweepChart study={study} index={index} />
          <label className="mt-3 flex items-center justify-between" htmlFor="study-shift">
            Workpiece shift along {axes[axis]}
            <span className="font-bold text-[#ffd452]" aria-hidden="true">
              {signed(shift)} mm
            </span>
          </label>
          <input
            id="study-shift"
            type="range"
            min={-RANGE_MM}
            max={RANGE_MM}
            step={STEP_MM}
            value={shift}
            aria-valuetext={signed(shift) + ' mm'}
            onChange={(event) => setShift(Number(event.target.value))}
            className="my-4 w-full cursor-pointer focus-visible:outline-2! focus-visible:outline-offset-4 focus-visible:outline-[#ffd452]"
          />
          <div className="flex flex-wrap items-center gap-2 max-sm:text-xs">
            <button className="doom-btn px-3 py-2" type="button" onClick={() => setShift(0)}>
              Baseline
            </button>
            {nearestChange ? (
              <button
                type="button"
                className="doom-btn-brass px-3 py-2"
                onClick={() => setShift(nearestChange.shiftMm)}
              >
                {nearestChange.evaluation.passedMechanics
                  ? 'Nearest factored pass'
                  : 'Nearest overload'}{' '}
                · {signed(nearestChange.shiftMm)} mm
              </button>
            ) : (
              <span className="text-xs">No change in mechanical status.</span>
            )}
          </div>
        </section>

        <section className="min-w-0">
          <div className="doom-inset px-3 py-2" role="status">
            <div
              className="font-bold uppercase"
              style={{ color: passedMechanics && !staticOverload ? '#aff39d' : '#ff9887' }}
            >
              {passedMechanics ? 'Within factored limits' : 'Mechanical overload'}
            </div>
            {staticOverload && (
              <p className="text-[#ff9887]">
                Static load exceeds a catalog limit before the profile factor.
              </p>
            )}
            <p className="mt-1 text-white">
              {governingAxis.label} · {percent(governingAxis.utilizationPct)}
            </p>
            <p className="text-[#c5c6bf]">
              {governingAxis.factoredValue.toFixed(3)} / {governingAxis.limitValue} {governingAxis.unit}
            </p>
          </div>
          <table className="mt-2 w-full text-right text-xs sm:text-sm">
            <caption className="sr-only">Factored utilization by mechanical check</caption>
            <thead className="text-[#bcbdb8]">
              <tr>
                <th scope="col" className="text-left">
                  Check
                </th>
                <th scope="col">Base</th>
                <th scope="col">Shifted</th>
              </tr>
            </thead>
            <tbody>
              {mechanicalChecks.map((check) => (
                <tr
                  key={check.key}
                  className={check.key === governingAxis.key ? 'bg-[#493c1c] text-[#ffd452]' : ''}
                >
                  <th scope="row" className="py-0.5 text-left font-normal">
                    {check.label.replace(/ (Wrist|Flange)/, '')}
                  </th>
                  {[origin.evaluation.checks[check.key], check].map((c, i) => (
                    <td key={i} className={c.passed ? '' : 'font-bold text-[#ff9887]'}>
                      {!c.passed && '! '}
                      {percent(c.utilizationPct)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t border-[#555a5b]">
                <th scope="row" className="pt-2 text-left font-normal">
                  Part {axes[axis]} (mm)
                </th>
                <td className="pt-2">{origin.workpieceMm.toFixed(1)}</td>
                <td className="pt-2">{sample.workpieceMm.toFixed(1)}</td>
              </tr>
              <tr>
                <th scope="row" className="text-left font-normal">
                  Total CoG {axes[axis]} (mm)
                </th>
                <td>{origin.cogMm.toFixed(1)}</td>
                <td>{sample.cogMm.toFixed(1)}</td>
              </tr>
            </tbody>
          </table>
          {nonMechanicalFailures.length > 0 && (
            <p className="mt-2 text-[#ff9887]">{nonMechanicalFailures.join(' · ')}</p>
          )}
        </section>
      </div>
      <p className="border-t border-[#555a5b] pt-3 text-xs leading-relaxed text-[#c5c6bf]">
        The chart samples the workpiece center every {STEP_MM} mm. The highlighted row sets the peak
        load. An exclamation mark flags an exceeded limit. Your design stays unchanged. Verify grip,
        clearance, paths and manufacturer load data separately.
      </p>
    </div>
  );
}

export function OffsetStudyDialog(props: StudyProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  if (!props.workpiece.enabled || !(props.workpiece.massKg > 0)) {
    return (
      <p className="mt-2 text-xs">
        For a wrist-load study, enable a workpiece with positive mass in Part / Cell.
      </p>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className="doom-btn mt-2 flex w-full items-center justify-center gap-2 py-2 text-sm"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <ChartSpline size={16} className="text-[#ffd452]" /> Study workpiece offset
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="study-heading"
        onClose={() => setOpen(false)}
        className="doom-bevel doom-steel-dark fixed inset-0 m-auto max-h-[94dvh] w-[min(94vw,880px)] max-w-none overflow-y-auto font-mono text-sm text-[#e2ddd3] shadow-2xl backdrop:bg-black/75"
      >
        <div className="doom-steel sticky top-0 flex items-center justify-between gap-2 border-b-2 border-black px-3 py-2">
          <h3 id="study-heading" className="font-pixel text-xs uppercase text-[#ffd452]">
            Wrist load vs. workpiece offset
          </h3>
          <button
            type="button"
            aria-label="Close offset study"
            className="doom-btn p-2"
            onClick={() => dialog.current?.close()}
          >
            <X size={16} />
          </button>
        </div>
        {open && <StudyBody {...props} />}
      </dialog>
    </>
  );
}
