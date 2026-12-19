import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Columns3,
  Shield,
  Sparkles,
  Wrench,
} from 'lucide-react';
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
  if (pct > 100.001) return '#ff261c';
  if (pct > 86) return '#ff6a1a';
  if (pct > 68) return '#ffd452';
  return '#36e636';
}

function fmtCompact(val: number, limit: number): string {
  if (limit >= 100) return `${Math.round(val)}/${Math.round(limit)}`;
  if (limit >= 10) return `${val.toFixed(1)}/${limit.toFixed(0)}`;
  return `${val.toFixed(2)}/${limit.toFixed(2)}`;
}

/**
 * 1997 DOOM Chunky Recessed LED Segment Bar
 */
const DoomAxisBar: React.FC<{
  shortLabel: string;
  check: AxisUtilization;
  isGoverning: boolean;
  segments?: number;
}> = ({ shortLabel, check, isGoverning, segments = 12 }) => {
  const activeCount = Math.max(
    check.utilizationPct > 0.5 ? 1 : 0,
    Math.min(segments, Math.round((check.utilizationPct / 100) * segments))
  );
  const color = utilHex(check.utilizationPct);

  return (
    <div className="py-1">
      <div className="mb-1 flex items-baseline justify-between gap-1 font-mono text-[11px]">
        <div className="flex items-center gap-1">
          <span className={isGoverning ? 'font-bold text-[#ffd452]' : 'text-[#c4beb1]'}>
            {shortLabel}
          </span>
          {isGoverning && (
            <span className="bg-[#b81e14] px-1 font-pixel text-[7px] uppercase text-[#fff3c4]">
              MAX
            </span>
          )}
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-[10px] text-[#8c887d]">
            {fmtCompact(check.factoredValue, check.limitValue)}
          </span>
          <span className="w-8 text-right font-bold doom-shadow" style={{ color }}>
            {check.utilizationPct.toFixed(0)}%
          </span>
        </div>
      </div>

      {/* Recessed physical LED block meter */}
      <div className="doom-inset flex gap-[2px] p-[2px]">
        {Array.from({ length: segments }).map((_, i) => {
          const lit = i < activeCount;
          return (
            <div
              key={i}
              className="h-[6px] flex-1"
              style={{
                backgroundColor: lit ? color : '#141714',
              }}
            />
          );
        })}
      </div>
    </div>
  );
};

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
    tab === 'oem'
      ? sizing.bestPerOem
      : tab === 'passing'
        ? sizing.passing
        : sizing.closestFailing;

  return (
    <div className="doom-steel-dark flex h-full flex-col">
      {activeEval ? (
        <div className="flex-1 divide-y-2 divide-[#141618] overflow-y-auto">
          {/* 1. Hero Exact Robot Match Plate */}
          <section className="p-3.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {isRecommended ? (
                  <span className="bg-[#112e11] px-2 py-0.5 font-pixel text-[8.5px] uppercase text-[#36e636] border border-[#2a802a]">
                    ★ EXACT MATCH
                  </span>
                ) : activeEval.passedAll ? (
                  <span className="bg-[#1c2938] px-2 py-0.5 font-pixel text-[8.5px] uppercase text-[#5ea3ff] border border-[#3a6ea5]">
                    PASSING UNIT
                  </span>
                ) : (
                  <span className="bg-[#3d0a08] px-2 py-0.5 font-pixel text-[8.5px] uppercase text-[#ff4233] border border-[#b81e14]">
                    ! OVERLOAD FAIL
                  </span>
                )}

                {activeEval.robot.collaborative && (
                  <span className="flex items-center gap-1 bg-[#25282c] px-1.5 py-0.5 font-pixel text-[8px] uppercase text-[#ffd452]">
                    <Shield className="h-2.5 w-2.5" /> COBOT
                  </span>
                )}
                {activeEval.robot.axes === 4 && (
                  <span className="bg-[#25282c] px-1.5 py-0.5 font-pixel text-[8px] uppercase text-[#d8d2c5]">
                    4-AXIS
                  </span>
                )}
              </div>

              {!isRecommended && sizing.recommended && (
                <button
                  type="button"
                  onClick={() => onSelectRobot(null)}
                  className="doom-btn flex items-center gap-1 px-2 py-0.5 font-pixel text-[8px] uppercase text-[#ffd452]"
                >
                  <ArrowLeft className="h-3 w-3" /> #1 FIT
                </button>
              )}
            </div>

            {/* Classic DOOM Big Red/Brass Unit Nameplate */}
            <div className="doom-inset flex items-center justify-between gap-2 px-3 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase text-[#9b968a]">
                  <span
                    className="h-2.5 w-2.5 shrink-0"
                    style={{ backgroundColor: OEM_COLORS[activeEval.robot.oem] }}
                  />
                  <span className="truncate">
                    {activeEval.robot.oem} // {activeEval.robot.series}
                  </span>
                </div>
                <h2 className="mt-1 font-pixel text-[20px] font-bold leading-tight doom-num-brass">
                  {activeEval.robot.model}
                </h2>
              </div>

              <div className="shrink-0 border-l-2 border-[#25282c] pl-3 text-right">
                <div className="font-pixel text-[7.5px] uppercase text-[#9b968a]">LOAD</div>
                <div
                  className={`font-pixel text-[22px] leading-none ${
                    !activeEval.passedAll || activeEval.maxUtilizationPct > 100.001
                      ? 'doom-num-red'
                      : activeEval.maxUtilizationPct >= 70
                        ? 'doom-num-brass'
                        : 'doom-num-nukage'
                  }`}
                >
                  {activeEval.maxUtilizationPct.toFixed(0)}%
                </div>
              </div>
            </div>

            {/* 4-Column Hardware Spec Bar */}
            <div className="doom-steel doom-bevel mt-2 grid grid-cols-4 divide-x-2 divide-[#16181a] py-1.5 text-center">
              <div>
                <div className="font-pixel text-[7px] uppercase text-[#b5afa2] doom-shadow">
                  PAYLOAD
                </div>
                <div className="mt-0.5 font-mono text-[13px] font-bold text-[#ffd452] doom-shadow">
                  {activeEval.robot.payloadKg} KG
                </div>
              </div>
              <div>
                <div className="font-pixel text-[7px] uppercase text-[#b5afa2] doom-shadow">
                  REACH
                </div>
                <div className="mt-0.5 font-mono text-[13px] font-bold text-[#ffd452] doom-shadow">
                  {activeEval.robot.reachMm}
                </div>
              </div>
              <div>
                <div className="font-pixel text-[7px] uppercase text-[#b5afa2] doom-shadow">
                  REPEAT
                </div>
                <div className="mt-0.5 font-mono text-[13px] font-bold text-[#36e636] doom-shadow">
                  ±{activeEval.robot.repeatabilityMm}
                </div>
              </div>
              <div>
                <div className="font-pixel text-[7px] uppercase text-[#b5afa2] doom-shadow">
                  ARMOR
                </div>
                <div className="mt-0.5 font-mono text-[13px] font-bold text-[#d8d2c5] doom-shadow">
                  {activeEval.robot.ipRating}
                </div>
              </div>
            </div>

            <OffsetStudyDialog
              robot={activeEval.robot}
              massProps={massProps}
              process={process}
              workpiece={workpiece}
            />

            {/* Wrist Inertia / Moment Warning Box */}
            {sizing.inertiaOrMomentTrap.triggered && isRecommended && (
              <div className="doom-inset mt-2 border-l-4 border-l-[#e8261a] bg-[#210b0a] px-2.5 py-2 font-mono text-[11px] leading-snug text-[#f2c8be]">
                <span className="font-pixel text-[8.5px] uppercase text-[#ff4233]">
                  ! INERTIA/MOMENT TRAP:{' '}
                </span>
                {sizing.inertiaOrMomentTrap.explanation}
              </div>
            )}

            {/* Actionable Downsize / Optimization Opportunity */}
            {isRecommended && opportunities.length > 0 && (
              <div className="mt-2 space-y-1.5">
                {opportunities.slice(0, 1).map((opp) => (
                  <div key={opp.id} className="doom-bevel bg-[#292316]">
                    <div className="doom-hazard h-1 w-full" />
                    <div className="flex items-start justify-between gap-2 p-2 font-mono text-[11px]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 font-pixel text-[8.5px] uppercase text-[#ffd452] doom-shadow">
                          <Sparkles className="h-3 w-3 shrink-0 text-[#ffd452]" />
                          <span>{opp.title}</span>
                        </div>
                        <p className="mt-0.5 leading-snug text-[#cfc5b0]">{opp.impactSummary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onApplyOpportunity(opp)}
                        className="doom-btn-brass shrink-0 px-2 py-1 font-pixel text-[8px] uppercase"
                      >
                        {opp.actionLabel}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeEval.nonMechanicalFailures.length > 0 && (
              <div className="doom-inset mt-2 border-[#e8261a] bg-[#260908] px-2.5 py-2 font-mono text-[11px] text-[#ff877d]">
                <div className="font-pixel text-[8.5px] uppercase text-[#ff4233]">
                  CONSTRAINT FAILURES:
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {activeEval.nonMechanicalFailures.map((f, idx) => (
                    <li key={idx}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* 2. 7-Axis Wrist LED Telemetry */}
          <section className="p-3.5">
            <div className="mb-1.5 flex items-baseline justify-between">
              <h3 className="font-pixel text-[9.5px] uppercase text-[#ffd452] doom-shadow">
                7-AXIS WRIST LIMITS
              </h3>
              <span className="font-mono text-[10.5px] text-[#36e636]">
                {activeEval.combinedFactor.toFixed(2)}X FACTOR
              </span>
            </div>

            <DoomAxisBar
              shortLabel="PAYLOAD MASS (KG)"
              check={activeEval.checks.payload}
              isGoverning={activeEval.governingAxis.key === 'payload'}
              segments={22}
            />

            <div className="mt-1.5 grid grid-cols-2 gap-x-3 border-t-2 border-[#141618] pt-1.5">
              <div>
                <div className="mb-0.5 font-pixel text-[7.5px] uppercase text-[#9b968a]">
                  MOMENTS (NM)
                </div>
                <DoomAxisBar
                  shortLabel="J4"
                  check={activeEval.checks.j4Moment}
                  isGoverning={activeEval.governingAxis.key === 'j4Moment'}
                  segments={10}
                />
                <DoomAxisBar
                  shortLabel="J5"
                  check={activeEval.checks.j5Moment}
                  isGoverning={activeEval.governingAxis.key === 'j5Moment'}
                  segments={10}
                />
                <DoomAxisBar
                  shortLabel="J6"
                  check={activeEval.checks.j6Moment}
                  isGoverning={activeEval.governingAxis.key === 'j6Moment'}
                  segments={10}
                />
              </div>

              <div className="border-l-2 border-[#141618] pl-3">
                <div className="mb-0.5 font-pixel text-[7.5px] uppercase text-[#9b968a]">
                  INERTIA (KG·M²)
                </div>
                <DoomAxisBar
                  shortLabel="J4"
                  check={activeEval.checks.j4Inertia}
                  isGoverning={activeEval.governingAxis.key === 'j4Inertia'}
                  segments={10}
                />
                <DoomAxisBar
                  shortLabel="J5"
                  check={activeEval.checks.j5Inertia}
                  isGoverning={activeEval.governingAxis.key === 'j5Inertia'}
                  segments={10}
                />
                <DoomAxisBar
                  shortLabel="J6"
                  check={activeEval.checks.j6Inertia}
                  isGoverning={activeEval.governingAxis.key === 'j6Inertia'}
                  segments={10}
                />
              </div>
            </div>

            <div className="doom-inset mt-2 flex items-start gap-2 px-2.5 py-1.5 font-mono text-[11px] leading-snug text-[#c4beb1]">
              <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#e6ad20]" />
              <span>{activeEval.flangeCompatibility.note}</span>
            </div>
          </section>

          {/* 3. 1997 Phobos Green-Phosphor CRT Load Envelope Scope */}
          <section className="p-3.5">
            <LoadEnvelopeChart evaluation={activeEval} props={massProps} />
          </section>

          {/* 4. Next Step-Up */}
          {sizing.stepUp && sizing.recommended && (
            <section className="p-3">
              <button
                type="button"
                onClick={() => onSelectRobot(sizing.stepUp!.robot.id)}
                className="doom-btn flex w-full items-center justify-between px-3 py-2 text-left"
              >
                <div>
                  <div className="font-pixel text-[7.5px] uppercase text-[#b5afa2]">
                    NEXT STEP-UP ARMOR CLASS
                  </div>
                  <div className="mt-0.5 font-mono text-[12px] font-bold text-[#ffd452]">
                    {sizing.stepUp.robot.oem} {sizing.stepUp.robot.model}{' '}
                    <span className="font-normal text-[#b5afa2]">
                      ({sizing.stepUp.robot.payloadKg}KG // {sizing.stepUp.robot.reachMm}MM)
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 font-pixel text-[11px] text-[#36e636]">
                  <span>{sizing.stepUp.maxUtilizationPct.toFixed(0)}%</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </div>
              </button>
            </section>
          )}

          {/* 5. Cross-OEM Catalog Matrix & Smaller Fails */}
          <section className="bg-[#181a1d]">
            <div className="doom-steel flex items-center justify-between border-b-2 border-[#101214] px-2.5 py-1.5">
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
                    onClick={() => setTab(t.id)}
                    className={`px-2 py-1 font-pixel text-[8px] uppercase ${
                      tab === t.id ? 'doom-btn-active' : 'doom-btn'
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
                  className="doom-btn-brass flex items-center gap-1 px-2 py-1 font-pixel text-[8px] uppercase"
                >
                  <Columns3 className="h-3 w-3" />
                  <span>VS</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-[#111315] p-1.5">
              {listForTab.length === 0 ? (
                <div className="px-4 py-5 text-center font-mono text-[11px] text-[#8c887d]">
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
                        selected ? 'doom-inset border-[#ffd452]' : 'doom-btn'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0"
                            style={{ backgroundColor: OEM_COLORS[ev.robot.oem] }}
                          />
                          <span className="truncate font-pixel text-[10px] uppercase text-[#f0ede6]">
                            {ev.robot.oem} {ev.robot.model}
                          </span>
                          {isBest && (
                            <span className="bg-[#b81e14] px-1 font-pixel text-[7.5px] text-[#fff3c4]">
                              #1
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10.5px] text-[#a6a095]">
                          <span>{ev.robot.payloadKg}KG</span>
                          <span>//</span>
                          <span>{ev.robot.reachMm}MM</span>
                          <span>//</span>
                          <span className={ev.passedMechanics ? 'text-[#36e636]' : 'text-[#ff4233]'}>
                            {ev.passedMechanics
                              ? ev.governingAxis.label.toUpperCase()
                              : `FAIL: ${ev.governingAxis.label.toUpperCase()}`}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <div
                          className="font-pixel text-[11px] doom-shadow"
                          style={{ color: utilHex(ev.maxUtilizationPct) }}
                        >
                          {ev.maxUtilizationPct.toFixed(0)}%
                        </div>
                        <div className="font-mono text-[9.5px] text-[#9b968a]">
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
          <AlertTriangle className="mb-3 h-8 w-8 text-[#e8261a]" />
          <h3 className="font-pixel text-xs uppercase doom-num-red">
            NO UNIT MATCHES CONSTRAINTS
          </h3>
          <p className="mt-2 max-w-xs font-mono text-xs text-[#b5afa2]">
            RELAX OEM, REACH, IP RATING, OR COBOT FILTERS — OR VERIFY CAD UNITS IN TOP BAR.
          </p>
        </div>
      )}
    </div>
  );
};
