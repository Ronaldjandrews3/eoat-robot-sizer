import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Crosshair,
  RotateCcw,
} from 'lucide-react';
import { MATERIAL_BY_ID, MATERIALS } from '../data/materials';
import type {
  AssemblyMassProperties,
  CadPart,
  FlangeFrame,
  FlangeSnapFace,
  ProcessConfig,
} from '../types/cad';

interface FlangeMaterialPanelProps {
  parts: CadPart[];
  flangeFrame: FlangeFrame;
  process: ProcessConfig;
  massProps: AssemblyMassProperties;
  pickFaceMode: boolean;
  highlightedPartId: string | null;
  onHoverPart: (partId: string | null) => void;
  onSnapFlange: (face: Exclude<FlangeSnapFace, 'custom'>) => void;
  onTogglePickFace: (enabled: boolean) => void;
  onUpdateFlangeOffset: (axis: 0 | 1 | 2, valueMm: number) => void;
  onUpdateFlangeRoll: (rollDeg: number) => void;
  onResetFlangeFine: () => void;
  onApplyMaterialAll: (materialId: string) => void;
  onChangePartMaterial: (partId: string, materialId: string) => void;
  onTogglePartIncluded: (partId: string) => void;
  onUpdateProcess: (patch: Partial<ProcessConfig>) => void;
}

const SNAP_FACES: Array<{ id: Exclude<FlangeSnapFace, 'custom'>; label: string }> = [
  { id: 'neg-z', label: '−Z Bot' },
  { id: 'pos-z', label: '+Z Top' },
  { id: 'neg-y', label: '−Y Back' },
  { id: 'pos-y', label: '+Y Frnt' },
  { id: 'neg-x', label: '−X Left' },
  { id: 'pos-x', label: '+X Rgt' },
];

export const FlangeMaterialPanel: React.FC<FlangeMaterialPanelProps> = ({
  parts,
  flangeFrame,
  process,
  massProps,
  pickFaceMode,
  highlightedPartId,
  onHoverPart,
  onSnapFlange,
  onTogglePickFace,
  onUpdateFlangeOffset,
  onUpdateFlangeRoll,
  onResetFlangeFine,
  onApplyMaterialAll,
  onChangePartMaterial,
  onTogglePartIncluded,
  onUpdateProcess,
}) => {
  const [fineOpen, setFineOpen] = useState(false);
  const partSummaryMap = new Map(massProps.partSummaries.map((s) => [s.partId, s]));
  const hasFineAdjust =
    flangeFrame.offsetMm.some((v) => v !== 0) || flangeFrame.rollDeg !== 0;

  return (
    <div className="divide-y divide-[#eceef2]">
      {/* Section 1: J6 Mounting Flange Interface */}
      <section className="p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
            J6 Mounting Flange
          </h3>
          {flangeFrame.snapFace === 'custom' && (
            <span className="font-mono text-[10px] font-medium text-[#ea580c]">
              Custom Face
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onTogglePickFace(!pickFaceMode)}
          className={`mb-2.5 flex w-full items-center justify-center gap-1.5 rounded-md border py-1.5 text-[12px] font-medium transition ${
            pickFaceMode
              ? 'border-[#ea580c] bg-[#ea580c] text-white'
              : 'border-[#d8dce3] bg-white text-[#111315] hover:border-[#111315]'
          }`}
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>{pickFaceMode ? 'Click CAD Face in Viewport…' : 'Pick Mounting Face in 3D'}</span>
        </button>

        <div className="grid grid-cols-3 gap-1">
          {SNAP_FACES.map((f) => {
            const active = flangeFrame.snapFace === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSnapFlange(f.id)}
                className={`rounded-md border px-2 py-1.5 font-mono text-[11px] transition ${
                  active
                    ? 'border-[#111315] bg-[#111315] font-medium text-white'
                    : 'border-[#e5e7eb] bg-[#f9fafb] text-[#4b5563] hover:border-[#cbd5e1] hover:text-[#111315]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Collapsible Fine Offset & J6 Clocking */}
        <button
          type="button"
          onClick={() => setFineOpen((v) => !v)}
          className="mt-2.5 flex w-full items-center justify-between text-[11px] font-medium text-[#6b7280] hover:text-[#111315]"
        >
          <span className="flex items-center gap-1">
            {fineOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Fine Offset &amp; J6 Roll
          </span>
          {hasFineAdjust && (
            <span className="font-mono text-[10px] text-[#ea580c]">Modified</span>
          )}
        </button>

        {fineOpen && (
          <div className="mt-2 space-y-2">
            <div className="grid grid-cols-4 gap-1.5">
              {(['X', 'Y', 'Z'] as const).map((axisLabel, idx) => (
                <label key={axisLabel} className="block">
                  <span className="text-[10px] text-[#6b7280]">{axisLabel} mm</span>
                  <input
                    type="number"
                    step={5}
                    value={flangeFrame.offsetMm[idx]}
                    onChange={(e) =>
                      onUpdateFlangeOffset(idx as 0 | 1 | 2, Number(e.target.value) || 0)
                    }
                    className="mt-0.5 w-full rounded border border-[#d8dce3] bg-white px-1.5 py-1 font-mono text-[11px] text-[#111315] focus:border-[#111315] focus:outline-none"
                  />
                </label>
              ))}
              <label className="block">
                <span className="text-[10px] text-[#6b7280]">Roll °</span>
                <input
                  type="number"
                  step={15}
                  value={flangeFrame.rollDeg}
                  onChange={(e) => onUpdateFlangeRoll(Number(e.target.value) || 0)}
                  className="mt-0.5 w-full rounded border border-[#d8dce3] bg-white px-1.5 py-1 font-mono text-[11px] text-[#111315] focus:border-[#111315] focus:outline-none"
                />
              </label>
            </div>
            {hasFineAdjust && (
              <button
                type="button"
                onClick={onResetFlangeFine}
                className="flex items-center gap-1 text-[11px] text-[#6b7280] hover:text-[#111315]"
              >
                <RotateCcw className="h-3 w-3" /> Reset offsets
              </button>
            )}
          </div>
        )}
      </section>

      {/* Section 2: Density & Mass Calibration */}
      <section className="space-y-3 p-4">
        <div className="flex items-baseline justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
            EOAT Mass Calibration
          </h3>
          <span className="font-mono text-[12px] font-semibold text-[#111315]">
            {massProps.eoatEffectiveMassKg.toFixed(2)} kg
          </span>
        </div>

        <label className="block">
          <span className="text-[11px] font-medium text-[#4b5563]">
            Bulk Material Override
          </span>
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                onApplyMaterialAll(e.target.value);
                e.target.value = '';
              }
            }}
            className="mt-1 w-full rounded-md border border-[#d8dce3] bg-white px-2.5 py-1.5 text-[12px] text-[#111315] focus:border-[#111315] focus:outline-none"
          >
            <option value="" disabled>
              Apply to all {parts.length} CAD bodies…
            </option>
            {MATERIALS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.shortName} — {(m.densityKgM3 / 1000).toFixed(2)} g/cm³
              </option>
            ))}
          </select>
        </label>

        <div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[#4b5563]">Solid / Infill Factor</span>
            <span className="font-mono text-[#111315]">
              {Math.round(process.fillFactor * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.2}
            max={1}
            step={0.05}
            value={process.fillFactor}
            onChange={(e) => onUpdateProcess({ fillFactor: Number(e.target.value) })}
            className="mt-1.5 w-full"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#4b5563]">
              Measured Mass Override (kg)
            </span>
            {process.measuredMassOverrideKg !== null && (
              <button
                type="button"
                onClick={() => onUpdateProcess({ measuredMassOverrideKg: null })}
                className="text-[10.5px] font-medium text-[#ea580c] hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <input
            type="number"
            min={0}
            step={0.5}
            placeholder={`Auto: ${massProps.eoatComputedMassKg.toFixed(2)} kg`}
            value={process.measuredMassOverrideKg ?? ''}
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (!raw) {
                onUpdateProcess({ measuredMassOverrideKg: null });
              } else {
                const num = Number(raw);
                onUpdateProcess({
                  measuredMassOverrideKg: Number.isFinite(num) && num > 0 ? num : null,
                });
              }
            }}
            className="mt-1 w-full rounded-md border border-[#d8dce3] bg-white px-2.5 py-1.5 font-mono text-[12px] text-[#111315] placeholder:text-[#9ca3af] focus:border-[#111315] focus:outline-none"
          />
          {process.measuredMassOverrideKg !== null && (
            <p className="mt-1 text-[10.5px] text-[#6b7280]">
              Inertia scaled ×{massProps.massScaleRatio.toFixed(2)} using CAD geometry CoG.
            </p>
          )}
        </div>

        {massProps.anyShellFallback && (
          <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50/70 p-2 text-[11px] text-amber-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>
              Open surface mesh detected (3 mm shell estimate). Enter weighed mass above for
              exact sizing.
            </span>
          </div>
        )}
      </section>

      {/* Section 3: CAD Assembly Bodies / BOM */}
      <section className="p-4">
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280]">
            Assembly Bodies ({parts.length})
          </h3>
          <span className="font-mono text-[10.5px] text-[#9ca3af]">
            {massProps.eoatVolumeCm3.toFixed(0)} cm³
          </span>
        </div>

        <div className="divide-y divide-[#f1f3f5] border-t border-[#f1f3f5]">
          {parts.map((part) => {
            const summary = partSummaryMap.get(part.id);
            const mat = MATERIAL_BY_ID[part.materialId];
            const isHighlighted = highlightedPartId === part.id;
            return (
              <div
                key={part.id}
                onMouseEnter={() => onHoverPart(part.id)}
                onMouseLeave={() => onHoverPart(null)}
                className={`-mx-2 rounded-md px-2 py-2 transition ${
                  isHighlighted ? 'bg-[#fff7ed]' : ''
                } ${part.included ? '' : 'opacity-40'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={part.included}
                      onChange={() => onTogglePartIncluded(part.id)}
                      className="h-3.5 w-3.5 shrink-0 rounded accent-[#111315]"
                    />
                    <span
                      className="truncate font-mono text-[11px] font-medium text-[#111315]"
                      title={part.name}
                    >
                      {part.name}
                    </span>
                  </label>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-[#111315]">
                    {summary ? `${summary.massKg.toFixed(2)} kg` : '—'}
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between gap-2 pl-5.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full border border-black/10"
                      style={{ backgroundColor: mat?.colorHex ?? '#94a3b8' }}
                    />
                    <select
                      value={part.materialId}
                      onChange={(e) => onChangePartMaterial(part.id, e.target.value)}
                      title={mat?.name}
                      className="w-full cursor-pointer truncate rounded border border-transparent bg-transparent py-0.5 pr-1 text-[11px] text-[#6b7280] transition hover:border-[#e5e7eb] hover:bg-[#f9fafb] hover:text-[#111315] focus:border-[#111315] focus:bg-white focus:text-[#111315] focus:outline-none"
                    >
                      {MATERIALS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.shortName} ({(m.densityKgM3 / 1000).toFixed(2)} g/cm³)
                        </option>
                      ))}
                    </select>
                  </div>
                  {summary && !summary.isWatertight && (
                    <span className="shrink-0 rounded bg-amber-100 px-1 py-0.5 font-mono text-[9px] font-medium text-amber-800">
                      SHELL
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
