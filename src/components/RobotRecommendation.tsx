import React, { useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowUpRight, Columns3, Shield, Wrench } from 'lucide-react';
import { OEM_COLORS } from '../data/robots';
import type { OptimizationOpportunity } from '../engine/robotSizer';
import type {
  AssemblyMassProperties,
  AxisUtilization,
  ProcessConfig,
  RobotEvaluation,
  SizingSummary,
  WorkpieceConfig,
} from '../types/cad';
import { LoadEnvelopeChart } from './LoadEnvelopeChart';
import { OffsetStudyDialog } from './OffsetStudyDialog';

interface RobotRecommendationProps {
  sizing: SizingSummary;
  massProps: AssemblyMassProperties;
  workpiece: WorkpieceConfig;
  process: ProcessConfig;
  opportunities: OptimizationOpportunity[];
  inspectedRobotId: string | null;
  onSelectRobot: (robotId: string | null) => void;
  onApplyOpportunity: (opp: OptimizationOpportunity) => void;
  onOpenCompare: () => void;
}

type CompareTab = 'oem' | 'passing' | 'failing';

function utilHex(pct: number): string {
  if (pct > 100.001) return 'var(--color-fail)';
  if (pct > 86) return '#972b00';
  if (pct > 68) return 'var(--ra-rust)';
  return 'var(--color-ok)';
}

function fmtCompact(val: number, limit: number): string {
  if (limit >= 100) return `${Math.round(val)}/${Math.round(limit)}`;
  if (limit >= 10) return `${val.toFixed(1)}/${limit.toFixed(0)}`;
  return `${val.toFixed(2)}/${limit.toFixed(2)}`;
}

function AxisBar({
  shortLabel,
  check,
  isGoverning,
}: {
  shortLabel: string;
  check: AxisUtilization;
  isGoverning: boolean;
}) {
  const pct = check.utilizationPct;
  return (
    <div className="axis-reading">
      <div>
        <span className="axis-key">
          {shortLabel}
          {!check.passed && <strong className="text-fail"> !</strong>}
        </span>
        {isGoverning && <span className="sr-only">Governing limit</span>}
        <span>{fmtCompact(check.factoredValue, check.limitValue)}</span>
        <b style={{ color: utilHex(pct) }}>{pct.toFixed(1)}%</b>
      </div>
      <div className="meter">
        <div
          style={{
            width: Math.min(pct, 100) + '%',
            background: !check.passed
              ? 'var(--color-fail)'
              : isGoverning
                ? 'var(--ra-orange)'
                : 'var(--ra-ink)',
          }}
        />
      </div>
    </div>
  );
}

export const RobotRecommendation: React.FC<RobotRecommendationProps> = ({
  sizing,
  massProps,
  workpiece,
  process,
  opportunities,
  inspectedRobotId,
  onSelectRobot,
  onApplyOpportunity,
  onOpenCompare,
}) => {
  const [tab, setTab] = useState<CompareTab>('oem');

  const activeEval: RobotEvaluation | null =
    (inspectedRobotId
      ? sizing.allEvaluations.find((e) => e.robot.id === inspectedRobotId)
      : null) ??
    sizing.recommended ??
    sizing.closestFailing[0] ??
    null;

  const isRecommended =
    activeEval !== null &&
    sizing.recommended !== null &&
    activeEval.robot.id === sizing.recommended.robot.id;

  const listForTab: RobotEvaluation[] =
    tab === 'oem' ? sizing.bestPerOem : tab === 'passing' ? sizing.passing : sizing.closestFailing;

  return (
    <div className="results-body">
      {activeEval ? (
        <div className="divide-y divide-line">
          {/* Active candidate */}
          <section className="p-3.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {isRecommended ? (
                  <span className="bg-good px-2 py-0.5 label text-[11px] uppercase text-ok border border-line">
                    Top candidate
                  </span>
                ) : activeEval.passedAll ? (
                  <span className="bg-wash px-2 py-0.5 label text-[11px] uppercase text-rust border border-line">
                    Passes filters
                  </span>
                ) : (
                  <span className="bg-alert px-2 py-0.5 label text-rust border border-line">
                    Outside limits
                  </span>
                )}

                {activeEval.robot.collaborative && (
                  <span className="flex items-center gap-1 bg-wash px-1.5 py-0.5 label text-[11px] uppercase text-ink">
                    <Shield className="h-2.5 w-2.5" /> COBOT
                  </span>
                )}
                {activeEval.robot.axes === 4 && (
                  <span className="bg-wash px-1.5 py-0.5 label text-[11px] uppercase text-ink">
                    4-AXIS
                  </span>
                )}
              </div>

              {!isRecommended && sizing.recommended && (
                <button
                  type="button"
                  onClick={() => onSelectRobot(null)}
                  className="btn flex items-center gap-1 px-2 py-0.5 label text-[11px] uppercase text-ink"
                >
                  <ArrowLeft className="h-3 w-3" /> #1 FIT
                </button>
              )}
            </div>

            {/* Model and maximum load */}
            <div className="model-nameplate">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-mono text-xs uppercase text-muted">
                  <span
                    className="h-2.5 w-2.5 shrink-0"
                    style={{ backgroundColor: OEM_COLORS[activeEval.robot.oem] }}
                  />
                  <span className="truncate">
                    {activeEval.robot.oem} · {activeEval.robot.series}
                  </span>
                </div>
                <h2 className="mt-1 text-[clamp(20px,2vw,30px)] font-bold leading-tight tracking-[-0.055em]">
                  {activeEval.robot.model}
                </h2>
              </div>

              <div className="shrink-0 border-l border-line pl-3 text-right">
                <div className="label text-[11px] uppercase text-muted">Peak load</div>
                <div
                  className={`text-[24px] font-bold tracking-tight leading-none ${
                    !activeEval.passedAll || activeEval.maxUtilizationPct > 100.001
                      ? 'text-fail'
                      : activeEval.maxUtilizationPct >= 70
                        ? 'text-ink'
                        : 'text-ok'
                  }`}
                >
                  {activeEval.maxUtilizationPct.toFixed(1)}%
                </div>
              </div>
            </div>

            {/* 4-Column Hardware Spec Bar */}
            <div className="model-specs">
              <div>
                <div className="font-mono text-xs uppercase text-muted">PAYLOAD</div>
                <div className="mt-0.5 font-mono text-[13px] font-bold text-ink">
                  {activeEval.robot.payloadKg} KG
                </div>
              </div>
              <div>
                <div className="font-mono text-xs uppercase text-muted">Reach mm</div>
                <div className="mt-0.5 font-mono text-[13px] font-bold text-ink">
                  {activeEval.robot.reachMm}
                </div>
              </div>
              <div>
                <div className="font-mono text-xs uppercase text-muted">Repeat mm</div>
                <div className="mt-0.5 font-mono text-[13px] font-bold text-ink">
                  ±{activeEval.robot.repeatabilityMm}
                </div>
              </div>
              <div>
                <div className="font-mono text-xs uppercase text-muted">Protection</div>
                <div className="mt-0.5 font-mono text-[13px] font-bold text-ink">
                  {activeEval.robot.ipRating}
                </div>
              </div>
            </div>

            <p className="text-xs leading-snug text-muted">
              Preliminary sizing. Verify loads and motion with the manufacturer.
            </p>

            <OffsetStudyDialog
              robot={activeEval.robot}
              massProps={massProps}
              process={process}
              workpiece={workpiece}
            />

            {/* Wrist Inertia / Moment Warning Box */}
            {sizing.inertiaOrMomentTrap.triggered && isRecommended && (
              <div className="limit-note">
                <span className="label text-rust">Why the smaller robot fails </span>
                {sizing.inertiaOrMomentTrap.explanation}
              </div>
            )}

            {/* Actionable Downsize / Optimization Opportunity */}
            {isRecommended && opportunities.length > 0 && (
              <div className="mt-2 space-y-1.5">
                {opportunities.slice(0, 1).map((opp) => (
                  <div key={opp.id} className="alternative">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-ink">
                          <span>{opp.title}</span>
                        </div>
                        <p className="mt-0.5 leading-snug text-ink">{opp.impactSummary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onApplyOpportunity(opp)}
                        className="btn shrink-0 px-2 py-1 text-xs font-bold"
                      >
                        {opp.actionLabel}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeEval.nonMechanicalFailures.length > 0 && (
              <div className="field mt-2 border-orange bg-alert px-2.5 py-2 font-mono text-xs text-fail">
                <div className="label text-rust">CONSTRAINT FAILURES:</div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {activeEval.nonMechanicalFailures.map((f, idx) => (
                    <li key={idx}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Factored loads */}
          <section className="p-3.5">
            <div className="mb-1.5 flex items-baseline justify-between">
              <h3 className="section-title">Wrist limits</h3>
              <span className="font-mono text-xs text-muted">
                {activeEval.combinedFactor.toFixed(2)}X FACTOR
              </span>
            </div>

            <AxisBar
              shortLabel="Payload (kg)"
              check={activeEval.checks.payload}
              isGoverning={activeEval.governingAxis.key === 'payload'}
            />

            <div className="mt-1.5 grid grid-cols-2 gap-x-3 border-t border-line pt-1.5">
              <div>
                <div className="mb-0.5 label text-[11px] uppercase text-muted">Moments (N·m)</div>
                <AxisBar
                  shortLabel="J4"
                  check={activeEval.checks.j4Moment}
                  isGoverning={activeEval.governingAxis.key === 'j4Moment'}
                />
                <AxisBar
                  shortLabel="J5"
                  check={activeEval.checks.j5Moment}
                  isGoverning={activeEval.governingAxis.key === 'j5Moment'}
                />
                <AxisBar
                  shortLabel="J6"
                  check={activeEval.checks.j6Moment}
                  isGoverning={activeEval.governingAxis.key === 'j6Moment'}
                />
              </div>

              <div className="border-l border-line pl-3">
                <div className="mb-0.5 label text-[11px] uppercase text-muted">Inertia (kg·m²)</div>
                <AxisBar
                  shortLabel="J4"
                  check={activeEval.checks.j4Inertia}
                  isGoverning={activeEval.governingAxis.key === 'j4Inertia'}
                />
                <AxisBar
                  shortLabel="J5"
                  check={activeEval.checks.j5Inertia}
                  isGoverning={activeEval.governingAxis.key === 'j5Inertia'}
                />
                <AxisBar
                  shortLabel="J6"
                  check={activeEval.checks.j6Inertia}
                  isGoverning={activeEval.governingAxis.key === 'j6Inertia'}
                />
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2 text-xs leading-normal text-muted">
              <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rust" />
              <span>{activeEval.flangeCompatibility.note}</span>
            </div>
          </section>

          {/* Load envelope */}
          <section className="p-3.5">
            <LoadEnvelopeChart evaluation={activeEval} props={massProps} />
          </section>

          {/* 4. Next Step-Up */}
          {sizing.stepUp && sizing.recommended && (
            <section className="p-3">
              <button
                type="button"
                onClick={() => onSelectRobot(sizing.stepUp!.robot.id)}
                className="btn flex w-full items-center justify-between px-3 py-2 text-left"
              >
                <div>
                  <div className="label text-[11px] uppercase text-muted">Next larger model</div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-ink">
                    {sizing.stepUp.robot.oem} {sizing.stepUp.robot.model}{' '}
                    <span className="font-normal text-muted">
                      ({sizing.stepUp.robot.payloadKg}KG · {sizing.stepUp.robot.reachMm}MM)
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 label text-xs text-ok">
                  <span>{sizing.stepUp.maxUtilizationPct.toFixed(0)}%</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </div>
              </button>
            </section>
          )}

          {/* 5. Cross-OEM Catalog Matrix & Smaller Fails */}
          <section className="bg-wash">
            <div className="flex flex-wrap gap-y-1 items-center justify-between border-b border-line px-2.5 py-1.5">
              <div className="flex gap-1">
                {(
                  [
                    { id: 'oem', label: `OEM (${sizing.bestPerOem.length})` },
                    { id: 'passing', label: `PASS (${sizing.passing.length})` },
                    { id: 'failing', label: `FAILS` },
                  ] as Array<{ id: CompareTab; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={`px-2 py-1 label text-[11px] uppercase ${
                      tab === t.id ? 'selected' : 'btn'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {sizing.bestPerOem.length >= 2 && (
                <button
                  type="button"
                  onClick={onOpenCompare}
                  aria-label="Compare robots"
                  className="action flex items-center gap-1 px-2 py-1 label text-[11px] uppercase"
                >
                  <Columns3 className="h-3 w-3" />
                  <span>Compare</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-line p-1.5">
              {listForTab.length === 0 ? (
                <div className="px-4 py-5 text-center font-mono text-xs text-muted">
                  {tab === 'failing'
                    ? 'ALL FILTERED ROBOTS PASS MECHANICAL LIMITS.'
                    : 'NO PASSING ROBOTS FOR CURRENT FILTERS.'}
                </div>
              ) : (
                listForTab.map((ev) => {
                  const selected = activeEval.robot.id === ev.robot.id;
                  const isBest = sizing.recommended?.robot.id === ev.robot.id;
                  return (
                    <button
                      key={ev.robot.id}
                      type="button"
                      onClick={() => onSelectRobot(ev.robot.id)}
                      className={`mb-1 flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left ${
                        selected ? 'field border-orange' : 'btn'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0"
                            style={{ backgroundColor: OEM_COLORS[ev.robot.oem] }}
                          />
                          <span className="truncate label text-xs uppercase text-ink">
                            {ev.robot.oem} {ev.robot.model}
                          </span>
                          {isBest && (
                            <span className="bg-ink px-1 label text-[11px] text-paper">#1</span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-xs text-muted">
                          <span>{ev.robot.payloadKg}KG</span>
                          <span>·</span>
                          <span>{ev.robot.reachMm}MM</span>
                          <span>·</span>
                          <span className={ev.passedMechanics ? 'text-ok' : 'text-fail'}>
                            {ev.passedMechanics
                              ? ev.governingAxis.label.toUpperCase()
                              : `FAIL: ${ev.governingAxis.label.toUpperCase()}`}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <div
                          className="label text-xs"
                          style={{ color: utilHex(ev.maxUtilizationPct) }}
                        >
                          {ev.maxUtilizationPct.toFixed(0)}%
                        </div>
                        <div className="font-mono text-[11px] text-muted">
                          {ev.robot.isoFlange.replace('ISO 9409-1-', 'ISO ')}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <AlertTriangle className="mb-3 h-8 w-8 text-fail" />
          <h3 className="section-title">No matching robot</h3>
          <p className="mt-2 max-w-xs font-mono text-xs text-muted">
            Check your model units, reach, IP rating and manufacturer filters.
          </p>
        </div>
      )}
    </div>
  );
};
