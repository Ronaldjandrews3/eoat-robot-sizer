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
      label: 'Peak Axis Load',
      render: (ev) => `${ev.maxUtilizationPct.toFixed(0)}% (${ev.governingAxis.label})`,
      highlightBest: (evs) =>
        evs.reduce((best, c) => (c.maxUtilizationPct < best.maxUtilizationPct ? c : best)).robot.id,
    },
    {
      label: 'Rated Payload',
      render: (ev) => `${ev.robot.payloadKg} kg`,
    },
    {
      label: 'Max Reach',
      render: (ev) => `${ev.robot.reachMm} mm`,
      highlightBest: (evs) =>
        evs.reduce((best, c) => (c.robot.reachMm > best.robot.reachMm ? c : best)).robot.id,
    },
    {
      label: 'Repeatability',
      render: (ev) => `±${ev.robot.repeatabilityMm} mm`,
      highlightBest: (evs) =>
        evs.reduce((best, c) => (c.robot.repeatabilityMm < best.robot.repeatabilityMm ? c : best))
          .robot.id,
    },
    {
      label: 'J5 Wrist Moment Util.',
      render: (ev) =>
        `${ev.checks.j5Moment.utilizationPct.toFixed(0)}% (${ev.checks.j5Moment.limitValue} Nm max)`,
    },
    {
      label: 'J5 Wrist Inertia Util.',
      render: (ev) =>
        `${ev.checks.j5Inertia.utilizationPct.toFixed(0)}% (${ev.checks.j5Inertia.limitValue} kg·m² max)`,
    },
    {
      label: 'J6 Flange Inertia Util.',
      render: (ev) =>
        `${ev.checks.j6Inertia.utilizationPct.toFixed(0)}% (${ev.checks.j6Inertia.limitValue} kg·m² max)`,
    },
    {
      label: 'Wrist Offset (d₆)',
      render: (ev) => `${ev.robot.d6OffsetMm} mm`,
    },
    {
      label: 'ISO 9409-1 Flange',
      render: (ev) => ev.robot.isoFlange.replace('ISO 9409-1-', 'ISO '),
    },
    {
      label: 'Ingress / Cleanroom',
      render: (ev) =>
        `${ev.robot.ipRating}${ev.robot.cleanroomCapable ? ' · Cleanroom' : ''}`,
    },
    {
      label: 'Robot Base Mass',
      render: (ev) => `${ev.robot.robotMassKg} kg`,
      highlightBest: (evs) =>
        evs.reduce((best, c) => (c.robot.robotMassKg < best.robot.robotMassKg ? c : best)).robot.id,
    },
    {
      label: 'Est. Budget Tier',
      render: (ev) => ev.robot.priceTier,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111315]/45 p-4 backdrop-blur-[2px]">
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-[0_24px_64px_rgba(17,19,21,0.22)]"
        role="dialog"
        aria-modal="true"
        aria-label="Cross-OEM Robot Comparison"
      >
        <div className="flex items-center justify-between border-b border-[#e5e7eb] px-5 py-3.5">
          <div>
            <h3 className="font-display text-[15px] font-semibold text-[#111315]">
              Cross-OEM Side-by-Side Comparison
            </h3>
            <p className="text-[11.5px] text-[#6b7280]">
              Top passing equivalents across manufacturers evaluated on your exact EOAT CAD
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#6b7280] transition hover:bg-[#f3f4f6] hover:text-[#111315]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-auto">
          {list.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6b7280]">
              No passing robots available to compare.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b border-[#e5e7eb] bg-[#fafbfc]">
                  <th className="w-44 px-4 py-3 text-[10.5px] font-semibold uppercase tracking-wider text-[#6b7280]">
                    Specification
                  </th>
                  {list.map((ev) => {
                    const isBest = ev.robot.id === recommendedId;
                    return (
                      <th key={ev.robot.id} className="border-l border-[#eceef2] px-4 py-3 align-top">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6b7280]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: OEM_COLORS[ev.robot.oem] }}
                            />
                            <span>{ev.robot.oem}</span>
                          </div>
                          {isBest && (
                            <span className="rounded bg-[#111315] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-white">
                              #1 Fit
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-display text-[14px] font-bold text-[#111315]">
                          {ev.robot.model}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectRobot(ev.robot.id);
                            onClose();
                          }}
                          className="mt-2 inline-flex items-center gap-1 rounded border border-[#d8dce3] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#111315] transition hover:border-[#111315]"
                        >
                          <Check className="h-3 w-3" /> Mount in 3D
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f3f5]">
                {rows.map((row) => {
                  const bestId = row.highlightBest ? row.highlightBest(list) : null;
                  return (
                    <tr key={row.label} className="hover:bg-[#fafbfc]">
                      <td className="px-4 py-2.5 text-[11.5px] font-medium text-[#4b5563]">
                        {row.label}
                      </td>
                      {list.map((ev) => {
                        const isHighlighted = bestId === ev.robot.id;
                        return (
                          <td
                            key={ev.robot.id}
                            className={`border-l border-[#f1f3f5] px-4 py-2.5 font-mono text-[11.5px] ${
                              isHighlighted
                                ? 'bg-[#f0fdf4]/70 font-semibold text-[#047857]'
                                : 'text-[#111315]'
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
