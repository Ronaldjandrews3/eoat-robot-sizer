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
  { id: 'any', label: 'Any Application' },
  { id: 'pick-place', label: 'Pick & Place / Handling' },
  { id: 'machine-tending', label: 'CNC Machine Tending' },
  { id: 'palletizing', label: 'Palletizing / Case Packing' },
  { id: 'welding', label: 'BIW Spot / Arc Welding' },
  { id: 'assembly', label: 'Precision Assembly' },
  { id: 'dispensing', label: 'Dispensing / Sealing' },
  { id: 'collaborative', label: 'Collaborative (HRC)' },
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
    <div className="divide-y divide-[#eceef2]">
      {/* Section 1: Carried Workpiece */}
      <section className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
            Carried Workpiece
          </h3>
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#374151]">
            <input
              type="checkbox"
              checked={workpiece.enabled}
              onChange={(e) => onUpdateWorkpiece({ enabled: e.target.checked })}
              className="h-3.5 w-3.5 accent-[#111315]"
            />
            <span>Active</span>
          </label>
        </div>

        <div className={workpiece.enabled ? 'space-y-2.5' : 'pointer-events-none space-y-2.5 opacity-40'}>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[10.5px] font-medium text-[#4b5563]">Part Mass (kg)</span>
              <input
                type="number"
                min={0}
                step={0.5}
                value={workpiece.massKg}
                onChange={(e) =>
                  onUpdateWorkpiece({ massKg: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-0.5 w-full rounded-md border border-[#d8dce3] bg-white px-2.5 py-1.5 font-mono text-[12px] text-[#111315] focus:border-[#111315] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-[10.5px] font-medium text-[#4b5563]">Inertia Shape</span>
              <select
                value={workpiece.shape}
                onChange={(e) =>
                  onUpdateWorkpiece({ shape: e.target.value as WorkpieceShape })
                }
                className="mt-0.5 w-full rounded-md border border-[#d8dce3] bg-white px-2 py-1.5 text-[12px] text-[#111315] focus:border-[#111315] focus:outline-none"
              >
                <option value="box">Box / Case</option>
                <option value="cylinder">Cylinder / Shaft</option>
                <option value="point">Point Mass</option>
              </select>
            </label>
          </div>

          {workpiece.shape !== 'point' && (
            <div className="grid grid-cols-3 gap-1.5">
              {[
                workpiece.shape === 'cylinder' ? 'Dia Ø' : 'Len X',
                workpiece.shape === 'cylinder' ? 'W' : 'Wid Y',
                'Hgt Z',
              ].map((lbl, idx) => (
                <label key={lbl} className="block">
                  <span className="text-[10px] text-[#6b7280]">{lbl} (mm)</span>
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
                    className="mt-0.5 w-full rounded-md border border-[#d8dce3] bg-white px-2 py-1 font-mono text-[11px] text-[#111315] disabled:bg-[#f3f4f6] disabled:text-[#9ca3af] focus:border-[#111315] focus:outline-none"
                  />
                </label>
              ))}
            </div>
          )}

          <label className="flex cursor-pointer items-center justify-between rounded-md border border-[#eceef2] bg-[#fafbfc] px-2.5 py-1.5 text-[11px] text-[#374151]">
            <span>Auto-snap at EOAT distal tip</span>
            <input
              type="checkbox"
              checked={workpiece.autoPlaceAtTip}
              onChange={(e) =>
                onUpdateWorkpiece({
                  autoPlaceAtTip: e.target.checked,
                  offsetFromFlangeMm: [...massProps.resolvedWorkpieceComMm],
                })
              }
              className="h-3.5 w-3.5 accent-[#111315]"
            />
          </label>

          {!workpiece.autoPlaceAtTip && (
            <div className="grid grid-cols-3 gap-1.5">
              {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                <label key={axis} className="block">
                  <span className="text-[10px] text-[#6b7280]">Grasp {axis} mm</span>
                  <input
                    type="number"
                    step={10}
                    value={Math.round(workpiece.offsetFromFlangeMm[idx])}
                    onChange={(e) => {
                      const next: [number, number, number] = [...workpiece.offsetFromFlangeMm];
                      next[idx] = Number(e.target.value) || 0;
                      onUpdateWorkpiece({ offsetFromFlangeMm: next });
                    }}
                    className="mt-0.5 w-full rounded-md border border-[#d8dce3] bg-white px-2 py-1 font-mono text-[11px] text-[#111315] focus:border-[#111315] focus:outline-none"
                  />
                </label>
              ))}
            </div>
          )}

          {/* Dresspack / Air Hose Allowance */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="block">
              <span className="text-[10px] text-[#6b7280]">Dresspack (kg)</span>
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
                className="mt-0.5 w-full rounded-md border border-[#d8dce3] bg-white px-2 py-1 font-mono text-[11px] text-[#111315] focus:border-[#111315] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[10px] text-[#6b7280]">Dress Lz (mm)</span>
              <input
                type="number"
                step={10}
                value={process.dresspackCogLzMm}
                onChange={(e) =>
                  onUpdateProcess({ dresspackCogLzMm: Number(e.target.value) || 0 })
                }
                className="mt-0.5 w-full rounded-md border border-[#d8dce3] bg-white px-2 py-1 font-mono text-[11px] text-[#111315] focus:border-[#111315] focus:outline-none"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Section 2: Reach, Dynamics & Safety */}
      <section className="space-y-3 p-4">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
          Reach &amp; Motion Dynamics
        </h3>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[10.5px] font-medium text-[#4b5563]">Min Reach (mm)</span>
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
              className="mt-0.5 w-full rounded-md border border-[#d8dce3] bg-white px-2.5 py-1.5 font-mono text-[12px] text-[#111315] focus:border-[#111315] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-[10.5px] font-medium text-[#4b5563]">Repeatability</span>
            <select
              value={process.requiredRepeatabilityMm}
              onChange={(e) =>
                onUpdateProcess({ requiredRepeatabilityMm: Number(e.target.value) })
              }
              className="mt-0.5 w-full rounded-md border border-[#d8dce3] bg-white px-2 py-1.5 font-mono text-[11.5px] text-[#111315] focus:border-[#111315] focus:outline-none"
            >
              <option value={0.02}>±0.02 mm</option>
              <option value={0.04}>±0.04 mm</option>
              <option value={0.06}>±0.06 mm</option>
              <option value={0.1}>±0.10 mm</option>
              <option value={0.25}>±0.25 mm</option>
            </select>
          </label>
        </div>

        <div>
          <span className="text-[10.5px] font-medium text-[#4b5563]">Acceleration Duty</span>
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            {(Object.keys(DYNAMIC_PROFILE_CONFIG) as DynamicProfile[]).map((key) => {
              const cfg = DYNAMIC_PROFILE_CONFIG[key];
              const active = process.dynamicProfile === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onUpdateProcess({ dynamicProfile: key })}
                  title={cfg.description}
                  className={`rounded-md border px-2 py-1.5 text-left transition ${
                    active
                      ? 'border-[#111315] bg-[#111315] text-white'
                      : 'border-[#e5e7eb] bg-[#f9fafb] text-[#374151] hover:border-[#cbd5e1]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-medium">
                    <span className="truncate">{cfg.label.split(' ')[0]}</span>
                    <span className="font-mono text-[10px] opacity-80">
                      {cfg.factor.toFixed(2)}×
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[#4b5563]">Safety Headroom</span>
            <span className="font-mono font-semibold text-[#111315]">
              +{process.safetyMarginPct}%
            </span>
          </div>
          <input
            type="range"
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
      <section className="space-y-3 p-4">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
          Cell Constraints &amp; OEMs
        </h3>

        <label className="block">
          <span className="text-[10.5px] font-medium text-[#4b5563]">Application</span>
          <select
            value={process.application}
            onChange={(e) =>
              onUpdateProcess({ application: e.target.value as ApplicationType })
            }
            className="mt-0.5 w-full rounded-md border border-[#d8dce3] bg-white px-2.5 py-1.5 text-[12px] text-[#111315] focus:border-[#111315] focus:outline-none"
          >
            {APPLICATIONS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-[10.5px] font-medium text-[#4b5563]">Environment / IP</span>
          <select
            value={process.environment}
            onChange={(e) =>
              onUpdateProcess({
                environment: e.target.value as EnvironmentRequirement,
              })
            }
            className="mt-0.5 w-full rounded-md border border-[#d8dce3] bg-white px-2.5 py-1.5 text-[12px] text-[#111315] focus:border-[#111315] focus:outline-none"
          >
            <option value="standard">Standard Factory (IP54+)</option>
            <option value="ip67">Washdown / Coolant (IP67)</option>
            <option value="cleanroom">Cleanroom Rated</option>
          </select>
        </label>

        <div className="space-y-1.5 pt-0.5">
          <label className="flex cursor-pointer items-center gap-2 text-[11.5px] text-[#374151]">
            <input
              type="checkbox"
              checked={process.collaborativeOnly}
              onChange={(e) => onUpdateProcess({ collaborativeOnly: e.target.checked })}
              className="h-3.5 w-3.5 accent-[#111315]"
            />
            <span>Certified collaborative (ISO/TS 15066) only</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-[11.5px] text-[#374151]">
            <input
              type="checkbox"
              checked={process.include4AxisPalletizers}
              onChange={(e) =>
                onUpdateProcess({ include4AxisPalletizers: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-[#111315]"
            />
            <span>Include 4-axis vertical palletizers</span>
          </label>
        </div>

        {/* OEM Filter Pills */}
        <div className="pt-1">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10.5px] font-medium text-[#4b5563]">Preferred OEMs</span>
            {process.selectedOems.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateProcess({ selectedOems: [] })}
                className="text-[10.5px] font-medium text-[#ea580c] hover:underline"
              >
                Reset
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALL_OEMS.map((oem) => {
              const explicit = process.selectedOems.includes(oem);
              const active = process.selectedOems.length === 0 || explicit;
              return (
                <button
                  key={oem}
                  type="button"
                  onClick={() => toggleOem(oem)}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    explicit
                      ? 'border-[#111315] bg-[#111315] text-white'
                      : active
                        ? 'border-[#e5e7eb] bg-white text-[#374151] hover:border-[#cbd5e1]'
                        : 'border-[#eceef2] bg-[#f9fafb] text-[#9ca3af] hover:text-[#4b5563]'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: OEM_COLORS[oem] }}
                  />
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
