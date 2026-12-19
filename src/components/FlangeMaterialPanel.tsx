import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Crosshair, RotateCcw } from 'lucide-react';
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
  { id: 'neg-z', label: '−Z Bottom' },
  { id: 'pos-z', label: '+Z Top' },
  { id: 'neg-y', label: '−Y Back' },
  { id: 'pos-y', label: '+Y Front' },
  { id: 'neg-x', label: '−X Left' },
  { id: 'pos-x', label: '+X Right' },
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
  const hasFineAdjust = flangeFrame.offsetMm.some((v) => v !== 0) || flangeFrame.rollDeg !== 0;

  return (
    <div className="divide-y divide-line">
      {/* Section 1: J6 Mounting Flange Interface */}
      <section className="p-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="section-title">J6 flange mount</h3>
          {flangeFrame.snapFace === 'custom' && (
            <span className="label text-[11px] uppercase text-rust">CUSTOM</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            if (!pickFaceMode)
              document.getElementById('stage')?.scrollIntoView({ block: 'nearest' });
            onTogglePickFace(!pickFaceMode);
          }}
          className={`mb-2 flex w-full items-center justify-center gap-1.5 py-1.5 label text-[11px] uppercase ${
            pickFaceMode ? 'primary' : 'action'
          }`}
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>{pickFaceMode ? 'CLICK FACE IN 3D…' : 'Pick mount face in 3D'}</span>
        </button>

        <div className="grid grid-cols-3 gap-1">
          {SNAP_FACES.map((f) => {
            const active = flangeFrame.snapFace === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSnapFlange(f.id)}
                className={`px-1.5 py-1.5 label text-[11px] uppercase ${
                  active ? 'selected' : 'btn'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-expanded={fineOpen}
          onClick={() => setFineOpen((v) => !v)}
          className="mt-2.5 flex w-full items-center justify-between font-mono text-xs uppercase text-muted hover:text-ink"
        >
          <span className="flex items-center gap-1">
            {fineOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            FINE OFFSET &amp; J6 ROLL
          </span>
          {hasFineAdjust && <span className="label text-[11px] text-rust">MOD</span>}
        </button>

        {fineOpen && (
          <div className="mt-2 space-y-2">
            <div className="grid grid-cols-4 gap-1">
              {(['X', 'Y', 'Z'] as const).map((axisLabel, idx) => (
                <label key={axisLabel} className="block">
                  <span className="font-mono text-[11px] text-muted">{axisLabel} MM</span>
                  <input
                    type="number"
                    step={5}
                    value={flangeFrame.offsetMm[idx]}
                    onChange={(e) =>
                      onUpdateFlangeOffset(idx as 0 | 1 | 2, Number(e.target.value) || 0)
                    }
                    className="field mt-0.5 w-full px-1.5 py-1 font-mono text-xs text-ink"
                  />
                </label>
              ))}
              <label className="block">
                <span className="font-mono text-[11px] text-muted">ROLL°</span>
                <input
                  type="number"
                  step={15}
                  value={flangeFrame.rollDeg}
                  onChange={(e) => onUpdateFlangeRoll(Number(e.target.value) || 0)}
                  className="field mt-0.5 w-full px-1.5 py-1 font-mono text-xs text-ink"
                />
              </label>
            </div>
            {hasFineAdjust && (
              <button
                type="button"
                onClick={onResetFlangeFine}
                className="btn flex items-center gap-1 px-2 py-0.5 label text-[11px] uppercase"
              >
                <RotateCcw className="h-3 w-3" /> RESET
              </button>
            )}
          </div>
        )}
      </section>

      {/* Section 2: Density & Mass Calibration */}
      <section className="space-y-2.5 p-3">
        <div className="flex items-baseline justify-between">
          <h3 className="section-title">Mass calibration</h3>
          <span className="label text-xs text-rust">
            {massProps.eoatEffectiveMassKg.toFixed(2)} KG
          </span>
        </div>

        <label className="block">
          <span className="font-mono text-xs uppercase text-muted">Bulk material override</span>
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                onApplyMaterialAll(e.target.value);
                e.target.value = '';
              }
            }}
            className="control field mt-1 w-full px-2 py-1.5 font-mono text-xs text-ink"
          >
            <option value="" disabled className="bg-white text-muted">
              SET ALL {parts.length} CAD BODIES…
            </option>
            {MATERIALS.map((m) => (
              <option key={m.id} value={m.id} className="bg-white text-ink">
                {m.shortName} ({(m.densityKgM3 / 1000).toFixed(2)} g/cm³)
              </option>
            ))}
          </select>
        </label>

        <div>
          <div className="flex items-center justify-between font-mono text-xs uppercase">
            <span className="text-muted">SOLID / INFILL</span>
            <span className="font-bold text-ink">{Math.round(process.fillFactor * 100)}%</span>
          </div>
          <input
            type="range"
            aria-label="Solid fill factor"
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
            <span className="font-mono text-xs uppercase text-muted">
              WEIGHED MASS OVERRIDE (KG)
            </span>
            {process.measuredMassOverrideKg !== null && (
              <button
                type="button"
                onClick={() => onUpdateProcess({ measuredMassOverrideKg: null })}
                className="label text-[11px] uppercase text-rust hover:underline"
              >
                CLEAR
              </button>
            )}
          </div>
          <input
            type="number"
            min={0}
            step={0.5}
            aria-label="Weighed mass override in kilograms"
            placeholder={`AUTO: ${massProps.eoatComputedMassKg.toFixed(2)} KG`}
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
            className="field mt-1 w-full px-2 py-1.5 font-mono text-xs text-ink placeholder:text-muted"
          />
          {process.measuredMassOverrideKg !== null && (
            <p className="mt-1 font-mono text-xs text-ink">
              INERTIA SCALED ×{massProps.massScaleRatio.toFixed(2)}
            </p>
          )}
        </div>

        {massProps.anyShellFallback && (
          <div className="field flex items-start gap-2 border-orange bg-tint p-2 font-mono text-xs text-ink">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" />
            <span>
              Open surface mesh. The estimate assumes a 3 mm shell. Enter the weighed mass above.
            </span>
          </div>
        )}
      </section>

      {/* Section 3: CAD Assembly Bodies / BOM */}
      <section className="p-3">
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="section-title">CAD bodies ({parts.length})</h3>
          <span className="font-mono text-xs text-ink">
            {massProps.eoatVolumeCm3.toFixed(0)} CM³
          </span>
        </div>

        <div className="field divide-y divide-line p-1">
          {parts.map((part) => {
            const summary = partSummaryMap.get(part.id);
            const mat = MATERIAL_BY_ID[part.materialId];
            const isHighlighted = highlightedPartId === part.id;
            return (
              <div
                key={part.id}
                onMouseEnter={() => onHoverPart(part.id)}
                onMouseLeave={() => onHoverPart(null)}
                className={`px-1.5 py-1.5 ${
                  isHighlighted ? 'bg-tint' : ''
                } ${part.included ? '' : 'opacity-35'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={part.included}
                      onChange={() => onTogglePartIncluded(part.id)}
                      className="toggle shrink-0"
                    />
                    <span className="truncate font-mono text-xs text-ink" title={part.name}>
                      {part.name}
                    </span>
                  </label>
                  <span className="shrink-0 font-mono text-xs font-bold text-ink">
                    {summary ? `${summary.massKg.toFixed(2)}kg` : '—'}
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between gap-1.5 pl-6">
                  <select
                    value={part.materialId}
                    onChange={(e) => onChangePartMaterial(part.id, e.target.value)}
                    title={mat?.name}
                    aria-label={`Material for ${part.name}`}
                    className="control w-full cursor-pointer truncate border border-line bg-white px-1.5 py-0.5 font-mono text-xs text-ink focus:border-orange"
                  >
                    {MATERIALS.map((m) => (
                      <option key={m.id} value={m.id} className="bg-white text-ink">
                        {m.shortName} ({(m.densityKgM3 / 1000).toFixed(2)})
                      </option>
                    ))}
                  </select>
                  {summary && !summary.isWatertight && (
                    <span className="shrink-0 bg-rust px-1 py-0.5 label text-[11px] text-paper">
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
