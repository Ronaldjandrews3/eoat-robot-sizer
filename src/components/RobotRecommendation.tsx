import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Check,
  Columns3,
  Shield,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { OEM_COLORS } from '../data/robots';
import type { OptimizationOpportunity } from '../engine/robotSizer';
import type {
  AssemblyMassProperties,
  AxisUtilization,
  RobotEvaluation,
  SizingSummary,
} from '../types/cad';
import { LoadEnvelopeChart } from './LoadEnvelopeChart';

interface RobotRecommendationProps {
  sizing: SizingSummary;
  massProps: AssemblyMassProperties;
  opportunities: OptimizationOpportunity[];
  inspectedRobotId: string | null;
  onSelectRobot: (robotId: string | null) => void;
  onApplyOpportunity: (opp: OptimizationOpportunity) => void;
  onOpenCompare: () => void;
}

type CompareTab = 'oem' | 'passing' | 'failing';

function utilBarColor(pct: number): string {
  if (pct > 100.001) return 'bg-[#dc2626]';
  if (pct > 86) return 'bg-[#ea580c]';
  if (pct > 68) return 'bg-[#d97706]';
  return 'bg-[#059669]';
}

function utilTextColor(pct: number): string {
  if (pct > 100.001) return 'text-[#dc2626]';
  if (pct > 86) return 'text-[#c2410c]';
  if (pct > 68) return 'text-[#b45309]';
  return 'text-[#047857]';
}

const CompactAxisRow: React.FC<{
  shortLabel: string;
  check: AxisUtilization;
  isGoverning: boolean;
}> = ({ shortLabel, check, isGoverning }) => {
  const widthPct = Math.min(100, Math.max(2, check.utilizationPct));
  const decimals = check.limitValue < 10 ? 2 : 1;

  return (
    <div className="py-1">
      <div className="mb-1 flex items-baseline justify-between gap-1 text-[11px]">
        <div className="flex items-center gap-1">
          <span className={isGoverning ? 'font-semibold text-[#111315]' : 'text-[#4b5563]'}>
            {shortLabel}
          </span>
          {isGoverning && (
            <span className="h-1.5 w-1.5 rounded-full bg-[#ea580c]" title="Governing Limit" />
          )}
        </div>
        <div className="flex items-baseline gap-1.5 font-mono">
          <span className="text-[10px] text-[#9ca3af]">
            {check.factoredValue.toFixed(decimals)}/{check.limitValue.toFixed(decimals)}
          </span>
          <span className={`w-8 text-right font-semibold ${utilTextColor(check.utilizationPct)}`}>
            {check.utilizationPct.toFixed(0)}%
          </span>
        </div>
      </div>
      <div className="h-[3px] w-full overflow-hidden rounded-full bg-[#eceef2]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${utilBarColor(
            check.utilizationPct
          )}`}
          style={{ width: `${widthPct}%` }}
        />
      </div>
    </div>
  );
};

export const RobotRecommendation: React.FC<RobotRecommendationProps> = ({
  sizing,
  massProps,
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
    tab === 'oem'
      ? sizing.bestPerOem
      : tab === 'passing'
        ? sizing.passing
        : sizing.closestFailing;

  return (
    <div className="flex h-full flex-col bg-white">
      {activeEval ? (
        <div className="flex-1 divide-y divide-[#eceef2] overflow-y-auto">
          {/* 1. Hero Exact Robot Verdict */}
          <section className="px-5 py-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isRecommended ? (
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#047857]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" />
                    Exact Recommended Robot
                  </span>
                ) : activeEval.passedAll ? (
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#2563eb]">
                    <Check className="h-3 w-3" />
                    Passing Candidate
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#dc2626]">
                    <X className="h-3 w-3" />
                    Undersized / Fails Check
                  </span>
                )}

                {activeEval.robot.collaborative && (
                  <span className="inline-flex items-center gap-1 rounded bg-[#eff6ff] px-1.5 py-0.5 text-[9.5px] font-medium text-[#1d4ed8]">
                    <Shield className="h-2.5 w-2.5" /> Cobot
                  </span>
                )}
                {activeEval.robot.axes === 4 && (
                  <span className="rounded bg-[#f3f4f6] px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[#374151]">
                    4-Axis
                  </span>
                )}
              </div>

              {!isRecommended && sizing.recommended && (
                <button
                  type="button"
                  onClick={() => onSelectRobot(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#ea580c] hover:underline"
                >
                  <ArrowLeft className="h-3 w-3" /> #1 Match
                </button>
              )}
            </div>

            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6b7280]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: OEM_COLORS[activeEval.robot.oem] }}
                  />
                  <span>
                    {activeEval.robot.oem} · {activeEval.robot.series}
                  </span>
                </div>
                <h2 className="mt-0.5 font-display text-[24px] font-bold leading-tight tracking-tight text-[#111315]">
                  {activeEval.robot.model}
                </h2>
              </div>

              <div className="shrink-0 text-right">
                <div className="text-[9.5px] font-medium uppercase tracking-wider text-[#9ca3af]">
                  Peak Load
                </div>
                <div
                  className={`font-mono text-[22px] font-bold leading-none ${utilTextColor(
                    activeEval.maxUtilizationPct
                  )}`}
                >
                  {activeEval.maxUtilizationPct.toFixed(0)}%
                </div>
              </div>
            </div>

            {/* 4-Column Specification Strip */}
            <div className="mt-3 grid grid-cols-4 border-y border-[#eceef2] py-2">
              <div>
                <div className="text-[9px] font-medium uppercase tracking-wider text-[#9ca3af]">
                  Payload
                </div>
                <div className="mt-0.5 font-mono text-[12.5px] font-semibold text-[#111315]">
                  {activeEval.robot.payloadKg} kg
                </div>
              </div>
              <div className="border-l border-[#eceef2] pl-3">
                <div className="text-[9px] font-medium uppercase tracking-wider text-[#9ca3af]">
                  Reach
                </div>
                <div className="mt-0.5 font-mono text-[12.5px] font-semibold text-[#111315]">
                  {activeEval.robot.reachMm} mm
                </div>
              </div>
              <div className="border-l border-[#eceef2] pl-3">
                <div className="text-[9px] font-medium uppercase tracking-wider text-[#9ca3af]">
                  Repeat.
                </div>
                <div className="mt-0.5 font-mono text-[12.5px] font-semibold text-[#111315]">
                  ±{activeEval.robot.repeatabilityMm}
                </div>
              </div>
              <div className="border-l border-[#eceef2] pl-3">
                <div className="text-[9px] font-medium uppercase tracking-wider text-[#9ca3af]">
                  Ingress
                </div>
                <div className="mt-0.5 font-mono text-[12.5px] font-semibold text-[#111315]">
                  {activeEval.robot.ipRating}
                </div>
              </div>
            </div>

            {/* Inertia / Moment Sizing Catch */}
            {sizing.inertiaOrMomentTrap.triggered && isRecommended && (
              <div className="mt-3 border-l-2 border-[#ea580c] bg-[#fff7ed]/75 py-1.5 pl-3 pr-2.5 text-[11px] leading-relaxed text-[#7c2d12]">
                <span className="font-semibold text-[#9a3412]">Wrist Inertia / Moment Catch: </span>
                {sizing.inertiaOrMomentTrap.explanation}
              </div>
            )}

            {/* Actionable Physics-Backed Downsize / Optimization Opportunities */}
            {isRecommended && opportunities.length > 0 && (
              <div className="mt-2.5 space-y-1.5">
                {opportunities.slice(0, 1).map((opp) => (
                  <div
                    key={opp.id}
                    className="flex items-start justify-between gap-2.5 rounded-md border border-[#e5e7eb] bg-[#f8fafc] px-2.5 py-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-semibold text-[#111315]">
                        <Sparkles className="h-3 w-3 shrink-0 text-[#ea580c]" />
                        <span>{opp.title}</span>
                      </div>
                      <p className="mt-0.5 leading-snug text-[#4b5563]">{opp.impactSummary}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplyOpportunity(opp)}
                      className="shrink-0 rounded bg-[#111315] px-2 py-1 text-[10.5px] font-semibold text-white transition hover:bg-[#ea580c]"
                    >
                      {opp.actionLabel}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {activeEval.nonMechanicalFailures.length > 0 && (
              <div className="mt-3 border-l-2 border-[#dc2626] bg-[#fef2f2] py-1.5 pl-3 pr-2.5 text-[11px] text-[#991b1b]">
                <div className="font-semibold">Process Filter Mismatch</div>
                <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
                  {activeEval.nonMechanicalFailures.map((f, idx) => (
                    <li key={idx}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* 2. Compact 7-Axis Mechanical Check (Payload full-width + Moments vs Inertias 2-col!) */}
          <section className="px-5 py-3.5">
            <div className="mb-1.5 flex items-baseline justify-between">
              <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-[#374151]">
                7-Axis Mechanical Check
              </h3>
              <span className="font-mono text-[10px] text-[#6b7280]">
                {activeEval.combinedFactor.toFixed(2)}× · Gov: {activeEval.governingAxis.label}
              </span>
            </div>

            {/* Full-width Payload Bar */}
            <CompactAxisRow
              shortLabel="Payload Mass (kg)"
              check={activeEval.checks.payload}
              isGoverning={activeEval.governingAxis.key === 'payload'}
            />

            {/* Side-by-side Wrist Moments (Nm) vs Wrist Inertias (kg·m²) */}
            <div className="mt-1.5 grid grid-cols-2 gap-x-4 border-t border-[#f1f3f5] pt-1.5">
              <div>
                <div className="mb-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                  Moments (Nm)
                </div>
                <CompactAxisRow
                  shortLabel="J4"
                  check={activeEval.checks.j4Moment}
                  isGoverning={activeEval.governingAxis.key === 'j4Moment'}
                />
                <CompactAxisRow
                  shortLabel="J5"
                  check={activeEval.checks.j5Moment}
                  isGoverning={activeEval.governingAxis.key === 'j5Moment'}
                />
                <CompactAxisRow
                  shortLabel="J6"
                  check={activeEval.checks.j6Moment}
                  isGoverning={activeEval.governingAxis.key === 'j6Moment'}
                />
              </div>

              <div className="border-l border-[#f1f3f5] pl-3.5">
                <div className="mb-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                  Inertias (kg·m²)
                </div>
                <CompactAxisRow
                  shortLabel="J4"
                  check={activeEval.checks.j4Inertia}
                  isGoverning={activeEval.governingAxis.key === 'j4Inertia'}
                />
                <CompactAxisRow
                  shortLabel="J5"
                  check={activeEval.checks.j5Inertia}
                  isGoverning={activeEval.governingAxis.key === 'j5Inertia'}
                />
                <CompactAxisRow
                  shortLabel="J6"
                  check={activeEval.checks.j6Inertia}
                  isGoverning={activeEval.governingAxis.key === 'j6Inertia'}
                />
              </div>
            </div>

            <div className="mt-2.5 flex items-center gap-2 rounded bg-[#f8f9fb] px-2.5 py-1.5 text-[10.5px] text-[#4b5563]">
              <Wrench className="h-3 w-3 shrink-0 text-[#6b7280]" />
              <span className="truncate" title={activeEval.flangeCompatibility.note}>
                {activeEval.flangeCompatibility.note}
              </span>
            </div>
          </section>

          {/* 3. Interactive Payload vs CoG Load Envelope Curve */}
          <section className="px-5 py-3.5">
            <LoadEnvelopeChart evaluation={activeEval} props={massProps} />
          </section>

          {/* 4. Next Step-Up Option */}
          {sizing.stepUp && sizing.recommended && (
            <section className="px-5 py-2.5">
              <button
                type="button"
                onClick={() => onSelectRobot(sizing.stepUp!.robot.id)}
                className="group flex w-full items-center justify-between text-left"
              >
                <div>
                  <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#9ca3af]">
                    Next Step-Up (Extra Headroom)
                  </div>
                  <div className="mt-0.5 text-[12px] font-semibold text-[#111315] group-hover:text-[#ea580c]">
                    {sizing.stepUp.robot.oem} {sizing.stepUp.robot.model}{' '}
                    <span className="font-mono text-[10.5px] font-normal text-[#6b7280]">
                      ({sizing.stepUp.robot.payloadKg} kg · {sizing.stepUp.robot.reachMm} mm)
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 font-mono text-[12px] font-semibold text-[#047857]">
                  <span>{sizing.stepUp.maxUtilizationPct.toFixed(0)}%</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#9ca3af] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#ea580c]" />
                </div>
              </button>
            </section>
          )}

          {/* 5. Cross-OEM Equivalents & Why Smaller Fails */}
          <section className="bg-[#fafbfc]">
            <div className="flex items-center justify-between border-b border-[#eceef2] bg-white px-4">
              <div className="flex">
                {(
                  [
                    { id: 'oem', label: `Best / OEM (${sizing.bestPerOem.length})` },
                    { id: 'passing', label: `Passing (${sizing.passing.length})` },
                    { id: 'failing', label: `Why Smaller Fails` },
                  ] as Array<{ id: CompareTab; label: string }>
                ).map((t) => {
                  const active = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id)}
                      className={`relative mr-3.5 py-2.5 text-[11px] font-semibold transition ${
                        active ? 'text-[#111315]' : 'text-[#6b7280] hover:text-[#111315]'
                      }`}
                    >
                      {t.label}
                      {active && (
                        <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#111315]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {sizing.bestPerOem.length >= 2 && (
                <button
                  type="button"
                  onClick={onOpenCompare}
                  className="flex items-center gap-1 rounded border border-[#e5e7eb] px-2 py-0.5 text-[10.5px] font-medium text-[#374151] transition hover:border-[#111315] hover:text-[#111315]"
                  title="Side-by-side OEM specification matrix"
                >
                  <Columns3 className="h-3 w-3" />
                  <span>Compare</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-[#eceef2]">
              {listForTab.length === 0 ? (
                <div className="px-5 py-5 text-center text-[11.5px] text-[#6b7280]">
                  {tab === 'failing'
                    ? 'Every robot meeting your cell filters passes mechanical limits.'
                    : 'No passing robots for current constraints.'}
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
                      className={`flex w-full items-center justify-between gap-3 px-5 py-2 text-left transition ${
                        selected ? 'bg-[#f1f3f6]' : 'bg-white hover:bg-[#f8f9fb]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: OEM_COLORS[ev.robot.oem] }}
                          />
                          <span className="truncate text-[12px] font-semibold text-[#111315]">
                            {ev.robot.oem} {ev.robot.model}
                          </span>
                          {isBest && (
                            <span className="rounded bg-[#111315] px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase text-white">
                              #1
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-[#6b7280]">
                          <span className="font-mono">{ev.robot.payloadKg} kg</span>
                          <span>·</span>
                          <span className="font-mono">{ev.robot.reachMm} mm</span>
                          <span>·</span>
                          <span className={ev.passedMechanics ? '' : 'font-medium text-[#dc2626]'}>
                            {ev.passedMechanics
                              ? ev.governingAxis.label
                              : `Fails ${ev.governingAxis.label}`}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <div
                          className={`font-mono text-[12px] font-bold ${utilTextColor(
                            ev.maxUtilizationPct
                          )}`}
                        >
                          {ev.maxUtilizationPct.toFixed(0)}%
                        </div>
                        <div className="font-mono text-[9px] text-[#9ca3af]">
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
          <AlertTriangle className="mb-3 h-7 w-7 text-[#dc2626]" />
          <h3 className="font-display text-sm font-bold text-[#111315]">
            No Catalog Robot Matches Current Filters
          </h3>
          <p className="mt-1 max-w-xs text-xs text-[#6b7280]">
            Relax OEM, reach, IP rating, or collaborative filters—or verify CAD units in the
            header.
          </p>
        </div>
      )}
    </div>
  );
};
