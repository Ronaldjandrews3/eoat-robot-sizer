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
      label: 'IP / CLEANROOM',
      render: (ev) => `${ev.robot.ipRating}${ev.robot.cleanroomCapable ? ' · CLEAN' : ''}`,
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
    <dialog
      ref={(element) => {
        if (element && !element.open) element.showModal();
      }}
      onCancel={onClose}
      className="bg-paper panel fixed inset-0 m-auto flex max-h-[92dvh] w-[94vw] backdrop:bg-black/60 max-w-4xl flex-col overflow-hidden shadow-xl"
      aria-label="Cross-OEM Robot Comparison"
    >
      <div className="bg-orange h-1 shrink-0 w-full" />
      <div className="flex items-center justify-between border-b border-line bg-wash px-4 py-3">
        <div>
          <h3 className="section-title">Compare robots</h3>
          <p className="font-mono text-xs text-muted">Passing candidates for this assembly</p>
        </div>
        <button type="button" aria-label="Close comparison" onClick={onClose} className="btn p-1.5">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="overflow-auto p-3">
        {list.length === 0 ? (
          <div className="field p-8 text-center font-mono text-xs text-muted">
            NO PASSING UNITS AVAILABLE TO COMPARE.
          </div>
        ) : (
          <table className="comparison field w-full min-w-max border-collapse text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-line bg-wash">
                <th className="w-44 px-3 py-2.5 label text-[11px] uppercase text-ink">METRIC</th>
                {list.map((ev) => {
                  const isBest = ev.robot.id === recommendedId;
                  return (
                    <th key={ev.robot.id} className="border-l border-line px-3 py-2.5 align-top">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs uppercase text-muted">
                          <span
                            className="h-2.5 w-2.5"
                            style={{ backgroundColor: OEM_COLORS[ev.robot.oem] }}
                          />
                          <span>{ev.robot.oem}</span>
                        </div>
                        {isBest && (
                          <span className="bg-ink px-1.5 py-0.5 label text-[11px] text-paper">
                            #1
                          </span>
                        )}
                      </div>
                      <div className="mt-1 label text-xs uppercase text-ink">{ev.robot.model}</div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectRobot(ev.robot.id);
                          onClose();
                        }}
                        className="btn mt-2 inline-flex items-center gap-1 px-2 py-0.5 label text-[11px] uppercase text-ok"
                      >
                        <Check className="h-3 w-3" /> View in 3D
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => {
                const bestId = row.highlightBest ? row.highlightBest(list) : null;
                return (
                  <tr key={row.label} className="hover:bg-wash">
                    <td className="px-3 py-2 text-xs font-bold text-muted">{row.label}</td>
                    {list.map((ev) => {
                      const isHighlighted = bestId === ev.robot.id;
                      return (
                        <td
                          key={ev.robot.id}
                          className={`border-l border-line px-3 py-2 ${
                            isHighlighted ? 'bg-good font-bold text-ok' : 'text-ink'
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
    </dialog>
  );
};
