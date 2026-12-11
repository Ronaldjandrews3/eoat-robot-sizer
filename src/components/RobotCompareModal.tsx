import React from 'react';
import { Check, X } from 'lucide-react';
import { OEM_COLORS } from '../data/robots';
import type { RobotEvaluation } from '../types/cad';

interface RobotCompareModalProps {
  open: boolean;
  candidates: RobotEvaluation[];
  recommendedId: string | null;
  onSelectRobot: (robotId: string) => void;
  onClose: () => void;
}

export const RobotCompareModal: React.FC<RobotCompareModalProps> = ({
  open,
  candidates,
  recommendedId,
  onSelectRobot,
  onClose,
}) => {
  if (!open) return null;

  const list = candidates.slice(0, 4);

  const rows: Array<{
    label: string;
    render: (ev: RobotEvaluation) => string;
    highlightBest?: (evs: RobotEvaluation[]) => string | null;
  }> = [
    {
      label: 'PEAK AXIS LOAD',
      render: (ev) => `${ev.maxUtilizationPct.toFixed(0)}% (${ev.governingAxis.label})`,
      highlightBest: (evs) =>
        evs.reduce((best, c) => (c.maxUtilizationPct < best.maxUtilizationPct ? c : best)).robot.id,
    },
    { label: 'RATED PAYLOAD', render: (ev) => `${ev.robot.payloadKg} KG` },
    {
      label: 'MAX REACH',
      render: (ev) => `${ev.robot.reachMm} MM`,
      highlightBest: (evs) =>
        evs.reduce((best, c) => (c.robot.reachMm > best.robot.reachMm ? c : best)).robot.id,
    },
    {
      label: 'REPEATABILITY',
      render: (ev) => `±${ev.robot.repeatabilityMm} MM`,
      highlightBest: (evs) =>
        evs.reduce((best, c) => (c.robot.repeatabilityMm < best.robot.repeatabilityMm ? c : best))
          .robot.id,
    },
    {
      label: 'J5 WRIST MOMENT',
      render: (ev) =>
        `${ev.checks.j5Moment.utilizationPct.toFixed(0)}% (${ev.checks.j5Moment.limitValue} NM)`,
    },
    {
      label: 'J5 WRIST INERTIA',
      render: (ev) =>
        `${ev.checks.j5Inertia.utilizationPct.toFixed(0)}% (${ev.checks.j5Inertia.limitValue} KG·M²)`,
    },
    {
      label: 'J6 FLANGE INERTIA',
      render: (ev) =>
        `${ev.checks.j6Inertia.utilizationPct.toFixed(0)}% (${ev.checks.j6Inertia.limitValue} KG·M²)`,
    },
    { label: 'WRIST OFFSET D6', render: (ev) => `${ev.robot.d6OffsetMm} MM` },
    {
      label: 'ISO 9409-1 FLANGE',
      render: (ev) => ev.robot.isoFlange.replace('ISO 9409-1-', 'ISO '),
    },
    {
      label: 'ARMOR / CLEANROOM',
      render: (ev) =>
        `${ev.robot.ipRating}${ev.robot.cleanroomCapable ? ' · CLEAN' : ''}`,
    },
    {
      label: 'ROBOT MASS',
      render: (ev) => `${ev.robot.robotMassKg} KG`,
      highlightBest: (evs) =>
        evs.reduce((best, c) => (c.robot.robotMassKg < best.robot.robotMassKg ? c : best)).robot.id,
    },
    { label: 'BUDGET TIER', render: (ev) => ev.robot.priceTier },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
      <div
        className="doom-steel doom-bevel flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden shadow-[8px_8px_0_rgba(0,0,0,0.9)]"
        role="dialog"
        aria-modal="true"
        aria-label="Cross-OEM Robot Comparison"
      >
        <div className="doom-hazard h-1.5 w-full" />
        <div className="flex items-center justify-between border-b-2 border-[#121315] bg-[#1b1d20] px-4 py-3">
          <div>
            <h3 className="font-pixel text-[12px] uppercase doom-num-brass">
              CROSS-OEM DEATHMATCH COMPARISON
            </h3>
            <p className="font-mono text-[10.5px] text-[#36e636]">
              TOP PASSING EQUIVALENTS EVALUATED ON ACTIVE EOAT CAD
            </p>
          </div>
          <button type="button" onClick={onClose} className="doom-btn-blood p-1.5">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-auto p-3">
          {list.length === 0 ? (
            <div className="doom-inset p-8 text-center font-mono text-xs text-[#8c887d]">
              NO PASSING UNITS AVAILABLE TO COMPARE.
            </div>
          ) : (
            <table className="doom-inset w-full border-collapse text-left font-mono text-[12px]">
              <thead>
                <tr className="border-b-2 border-[#2a2e33] bg-[#15171a]">
                  <th className="w-44 px-3 py-2.5 font-pixel text-[8.5px] uppercase text-[#ffd452]">
                    METRIC
                  </th>
                  {list.map((ev) => {
                    const isBest = ev.robot.id === recommendedId;
                    return (
                      <th
                        key={ev.robot.id}
                        className="border-l-2 border-[#23262b] px-3 py-2.5 align-top"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[10.5px] uppercase text-[#9b968a]">
                            <span
                              className="h-2.5 w-2.5"
                              style={{ backgroundColor: OEM_COLORS[ev.robot.oem] }}
                            />
                            <span>{ev.robot.oem}</span>
                          </div>
                          {isBest && (
                            <span className="bg-[#b81e14] px-1.5 py-0.5 font-pixel text-[7.5px] text-[#fff3c4]">
                              #1
                            </span>
                          )}
                        </div>
                        <div className="mt-1 font-pixel text-[12px] uppercase doom-num-brass">
                          {ev.robot.model}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectRobot(ev.robot.id);
                            onClose();
                          }}
                          className="doom-btn mt-2 inline-flex items-center gap-1 px-2 py-0.5 font-pixel text-[8px] uppercase text-[#36e636]"
                        >
                          <Check className="h-3 w-3" /> MOUNT 3D
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a1f1a]">
                {rows.map((row) => {
                  const bestId = row.highlightBest ? row.highlightBest(list) : null;
                  return (
                    <tr key={row.label} className="hover:bg-[#131813]">
                      <td className="px-3 py-2 text-[11px] font-bold text-[#a6a095]">
                        {row.label}
                      </td>
                      {list.map((ev) => {
                        const isHighlighted = bestId === ev.robot.id;
                        return (
                          <td
                            key={ev.robot.id}
                            className={`border-l-2 border-[#1a1f1a] px-3 py-2 ${
                              isHighlighted
                                ? 'bg-[#102910] font-bold text-[#36e636]'
                                : 'text-[#d8d2c5]'
                            }`}
                          >
                            {row.render(ev)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
