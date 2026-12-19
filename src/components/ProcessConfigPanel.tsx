import React from 'react';
import { ALL_OEMS, OEM_COLORS } from '../data/robots';
import { DYNAMIC_PROFILE_CONFIG } from '../engine/robotSizer';
import type {
  ApplicationType,
  AssemblyMassProperties,
  DynamicProfile,
  EnvironmentRequirement,
  ProcessConfig,
  RobotOem,
  WorkpieceConfig,
  WorkpieceShape,
} from '../types/cad';

interface ProcessConfigPanelProps {
  workpiece: WorkpieceConfig;
  process: ProcessConfig;
  massProps: AssemblyMassProperties;
  onUpdateWorkpiece: (patch: Partial<WorkpieceConfig>) => void;
  onUpdateProcess: (patch: Partial<ProcessConfig>) => void;
}

const APPLICATIONS: Array<{ id: ApplicationType; label: string }> = [
  { id: 'any', label: 'ANY APPLICATION' },
  { id: 'pick-place', label: 'PICK & PLACE / HANDLING' },
  { id: 'machine-tending', label: 'CNC MACHINE TENDING' },
  { id: 'palletizing', label: 'PALLETIZING / CASE PACK' },
  { id: 'welding', label: 'BIW SPOT / ARC WELDING' },
  { id: 'assembly', label: 'PRECISION ASSEMBLY' },
  { id: 'dispensing', label: 'DISPENSING / SEALING' },
  { id: 'collaborative', label: 'COLLABORATIVE (HRC)' },
];

export const ProcessConfigPanel: React.FC<ProcessConfigPanelProps> = ({
  workpiece,
  process,
  massProps,
  onUpdateWorkpiece,
  onUpdateProcess,
}) => {
  const toggleOem = (oem: RobotOem) => {
    const current = process.selectedOems;
    if (current.includes(oem)) {
      onUpdateProcess({ selectedOems: current.filter((o) => o !== oem) });
    } else {
      onUpdateProcess({ selectedOems: [...current, oem] });
    }
  };

  return (
    <div className="divide-y divide-line">
      {/* Section 1: Carried Workpiece */}
      <section className="space-y-2.5 p-3">
        <div className="flex items-center justify-between">
          <h3 className="section-title">Carried workpiece</h3>
          <label className="flex cursor-pointer items-center gap-1.5 font-mono text-xs uppercase text-ink">
            <input
              type="checkbox"
              checked={workpiece.enabled}
              onChange={(e) => onUpdateWorkpiece({ enabled: e.target.checked })}
              className="toggle"
            />
            <span>ACTIVE</span>
          </label>
        </div>

        <div
          className={
            workpiece.enabled ? 'space-y-2.5' : 'pointer-events-none space-y-2.5 opacity-35'
          }
        >
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="font-mono text-xs uppercase text-muted">MASS (KG)</span>
              <input
                type="number"
                min={0}
                step={0.5}
                value={workpiece.massKg}
                onChange={(e) =>
                  onUpdateWorkpiece({ massKg: Math.max(0, Number(e.target.value) || 0) })
                }
                className="field mt-0.5 w-full px-2 py-1.5 font-mono text-[12.5px] font-bold text-ink"
              />
            </label>

            <label className="block">
              <span className="font-mono text-xs uppercase text-muted">SHAPE</span>
              <select
                value={workpiece.shape}
                onChange={(e) => onUpdateWorkpiece({ shape: e.target.value as WorkpieceShape })}
                className="control field mt-0.5 w-full px-2 py-1.5 font-mono text-xs text-ink"
              >
                <option value="box" className="bg-white">
                  BOX / CASE
                </option>
                <option value="cylinder" className="bg-white">
                  CYLINDER
                </option>
                <option value="point" className="bg-white">
                  POINT MASS
                </option>
              </select>
            </label>
          </div>

          {workpiece.shape !== 'point' && (
            <div className="grid grid-cols-3 gap-1.5">
              {[
                workpiece.shape === 'cylinder' ? 'DIA Ø' : 'LEN X',
                workpiece.shape === 'cylinder' ? 'W' : 'WID Y',
                'HGT Z',
              ].map((lbl, idx) => (
                <label key={lbl} className="block">
                  <span className="font-mono text-[11px] text-muted">{lbl} MM</span>
                  <input
                    type="number"
                    min={1}
                    step={10}
                    disabled={workpiece.shape === 'cylinder' && idx === 1}
                    value={workpiece.dimensionsMm[idx]}
                    onChange={(e) => {
                      const v = Math.max(1, Number(e.target.value) || 1);
                      const next: [number, number, number] = [...workpiece.dimensionsMm];
                      next[idx] = v;
                      if (workpiece.shape === 'cylinder' && idx === 0) next[1] = v;
                      onUpdateWorkpiece({ dimensionsMm: next });
                    }}
                    className="field mt-0.5 w-full px-1.5 py-1 font-mono text-xs text-ink disabled:opacity-35"
                  />
                </label>
              ))}
            </div>
          )}

          <label className="field flex cursor-pointer items-center justify-between px-2.5 py-1.5 font-mono text-xs uppercase text-ink">
            <span>AUTO-SNAP AT EOAT TIP</span>
            <input
              type="checkbox"
              checked={workpiece.autoPlaceAtTip}
              onChange={(e) =>
                onUpdateWorkpiece({
                  autoPlaceAtTip: e.target.checked,
                  offsetFromFlangeMm: [...massProps.resolvedWorkpieceComMm],
                })
              }
              className="toggle"
            />
          </label>

          {!workpiece.autoPlaceAtTip && (
            <div className="grid grid-cols-3 gap-1.5">
              {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                <label key={axis} className="block">
                  <span className="font-mono text-[11px] text-muted">GRASP {axis}</span>
                  <input
                    type="number"
                    step={10}
                    value={Math.round(workpiece.offsetFromFlangeMm[idx])}
                    onChange={(e) => {
                      const next: [number, number, number] = [...workpiece.offsetFromFlangeMm];
                      next[idx] = Number(e.target.value) || 0;
                      onUpdateWorkpiece({ offsetFromFlangeMm: next });
                    }}
                    className="field mt-0.5 w-full px-1.5 py-1 font-mono text-xs text-ink"
                  />
                </label>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <label className="block">
              <span className="font-mono text-[11px] uppercase text-muted">DRESSPACK (KG)</span>
              <input
                type="number"
                min={0}
                step={0.2}
                value={process.dresspackMassKg}
                onChange={(e) =>
                  onUpdateProcess({
                    dresspackMassKg: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="field mt-0.5 w-full px-2 py-1 font-mono text-xs text-ink"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[11px] uppercase text-muted">DRESS LZ (MM)</span>
              <input
                type="number"
                step={10}
                value={process.dresspackCogLzMm}
                onChange={(e) => onUpdateProcess({ dresspackCogLzMm: Number(e.target.value) || 0 })}
                className="field mt-0.5 w-full px-2 py-1 font-mono text-xs text-ink"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Section 2: Reach, Dynamics & Safety */}
      <section className="space-y-2.5 p-3">
        <h3 className="section-title">Reach &amp; motion</h3>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="font-mono text-xs uppercase text-muted">MIN REACH (MM)</span>
            <input
              type="number"
              min={300}
              max={4600}
              step={50}
              value={process.requiredReachMm}
              onChange={(e) =>
                onUpdateProcess({
                  requiredReachMm: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="field mt-0.5 w-full px-2 py-1.5 font-mono text-xs text-ink"
            />
          </label>

          <label className="block">
            <span className="font-mono text-xs uppercase text-muted">REPEATABILITY</span>
            <select
              value={process.requiredRepeatabilityMm}
              onChange={(e) => onUpdateProcess({ requiredRepeatabilityMm: Number(e.target.value) })}
              className="control field mt-0.5 w-full px-2 py-1.5 font-mono text-xs text-ink"
            >
              {/* Include every built-in preset so the displayed value matches the calculation. */}
              {[0.02, 0.04, 0.05, 0.06, 0.08, 0.1, 0.2, 0.25].map((mm) => (
                <option key={mm} value={mm}>
                  ±{mm.toFixed(2)} mm
                </option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <span className="font-mono text-xs uppercase text-muted">Acceleration profile</span>
          <div className="mt-1 grid grid-cols-2 gap-1">
            {(Object.keys(DYNAMIC_PROFILE_CONFIG) as DynamicProfile[]).map((key) => {
              const cfg = DYNAMIC_PROFILE_CONFIG[key];
              const active = process.dynamicProfile === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateProcess({ dynamicProfile: key })}
                  title={cfg.description}
                  className={`flex items-center justify-between px-2 py-1.5 label text-[11px] uppercase ${
                    active ? 'primary' : 'btn'
                  }`}
                >
                  <span className="truncate">{cfg.label.split(' ')[0]}</span>
                  <span className="font-mono text-xs">{cfg.factor.toFixed(2)}X</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between font-mono text-xs uppercase">
            <span className="text-muted">SAFETY MARGIN</span>
            <span className="font-bold text-ink">+{process.safetyMarginPct}%</span>
          </div>
          <input
            type="range"
            aria-label="Safety margin"
            min={0}
            max={40}
            step={5}
            value={process.safetyMarginPct}
            onChange={(e) => onUpdateProcess({ safetyMarginPct: Number(e.target.value) })}
            className="mt-1.5 w-full"
          />
        </div>
      </section>

      {/* Section 3: Environment, Cobot & OEM Filters */}
      <section className="space-y-2.5 p-3">
        <h3 className="section-title">Cell filters &amp; OEMs</h3>

        <label className="block">
          <span className="font-mono text-xs uppercase text-muted">Application</span>
          <select
            value={process.application}
            onChange={(e) => onUpdateProcess({ application: e.target.value as ApplicationType })}
            className="control field mt-0.5 w-full px-2 py-1.5 font-mono text-xs text-ink"
          >
            {APPLICATIONS.map((a) => (
              <option key={a.id} value={a.id} className="bg-white">
                {a.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="font-mono text-xs uppercase text-muted">ENVIRONMENT / IP</span>
          <select
            value={process.environment}
            onChange={(e) =>
              onUpdateProcess({
                environment: e.target.value as EnvironmentRequirement,
              })
            }
            className="control field mt-0.5 w-full px-2 py-1.5 font-mono text-xs text-ink"
          >
            <option value="standard" className="bg-white">
              STANDARD (IP54+)
            </option>
            <option value="ip67" className="bg-white">
              WASHDOWN / FOUNDRY (IP67)
            </option>
            <option value="cleanroom" className="bg-white">
              CLEANROOM RATED
            </option>
          </select>
        </label>

        <div className="space-y-2 pt-0.5">
          <label className="flex cursor-pointer items-center gap-2 font-mono text-xs uppercase text-ink">
            <input
              type="checkbox"
              checked={process.collaborativeOnly}
              onChange={(e) => onUpdateProcess({ collaborativeOnly: e.target.checked })}
              className="toggle"
            />
            <span>Collaborative models only</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2 font-mono text-xs uppercase text-ink">
            <input
              type="checkbox"
              checked={process.include4AxisPalletizers}
              onChange={(e) => onUpdateProcess({ include4AxisPalletizers: e.target.checked })}
              className="toggle"
            />
            <span>ALLOW 4-AXIS PALLETIZERS</span>
          </label>
        </div>

        <div className="pt-1">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-xs uppercase text-muted">OEM FILTER</span>
            {process.selectedOems.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateProcess({ selectedOems: [] })}
                className="label text-[11px] uppercase text-rust hover:underline"
              >
                ALL
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {ALL_OEMS.map((oem) => {
              const explicit = process.selectedOems.includes(oem);
              const active = process.selectedOems.length === 0 || explicit;
              return (
                <button
                  key={oem}
                  type="button"
                  aria-pressed={explicit}
                  onClick={() => toggleOem(oem)}
                  className={`flex items-center gap-1.5 px-2 py-1 label text-[11px] uppercase ${
                    explicit ? 'primary' : active ? 'btn' : 'field text-muted'
                  }`}
                >
                  <span className="h-2 w-2" style={{ backgroundColor: OEM_COLORS[oem] }} />
                  <span>{oem === 'Universal Robots' ? 'UR' : oem}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
