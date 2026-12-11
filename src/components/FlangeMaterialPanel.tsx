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
  { id: 'neg-z', label: '-Z BOT' },
  { id: 'pos-z', label: '+Z TOP' },
  { id: 'neg-y', label: '-Y BACK' },
  { id: 'pos-y', label: '+Y FRNT' },
  { id: 'neg-x', label: '-X LEFT' },
  { id: 'pos-x', label: '+X RGT' },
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
    <div className="divide-y-2 divide-[#141618]">
      {/* Section 1: J6 Mounting Flange Interface */}
      <section className="p-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-pixel text-[9.5px] uppercase text-[#ffd452] doom-shadow">
            J6 FLANGE MOUNT
          </h3>
          {flangeFrame.snapFace === 'custom' && (
            <span className="font-pixel text-[8px] uppercase text-[#ff4233]">CUSTOM</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onTogglePickFace(!pickFaceMode)}
          className={`mb-2 flex w-full items-center justify-center gap-1.5 py-1.5 font-pixel text-[9.5px] uppercase ${
            pickFaceMode ? 'doom-btn-blood' : 'doom-btn-brass'
          }`}
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>{pickFaceMode ? 'CLICK FACE IN 3D…' : 'PICK MOUNT FACE IN 3D'}</span>
        </button>

        <div className="grid grid-cols-3 gap-1">
          {SNAP_FACES.map((f) => {
            const active = flangeFrame.snapFace === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSnapFlange(f.id)}
                className={`px-1.5 py-1.5 font-pixel text-[8.5px] uppercase ${
                  active ? 'doom-btn-active' : 'doom-btn'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setFineOpen((v) => !v)}
          className="mt-2.5 flex w-full items-center justify-between font-mono text-[11px] uppercase text-[#b5afa2] hover:text-[#ffd452]"
        >
          <span className="flex items-center gap-1">
            {fineOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            FINE OFFSET &amp; J6 ROLL
          </span>
          {hasFineAdjust && (
            <span className="font-pixel text-[8px] text-[#ff4233]">MOD</span>
          )}
        </button>

        {fineOpen && (
          <div className="mt-2 space-y-2">
            <div className="grid grid-cols-4 gap-1">
              {(['X', 'Y', 'Z'] as const).map((axisLabel, idx) => (
                <label key={axisLabel} className="block">
                  <span className="font-mono text-[9.5px] text-[#9b968a]">{axisLabel} MM</span>
                  <input
                    type="number"
                    step={5}
                    value={flangeFrame.offsetMm[idx]}
                    onChange={(e) =>
                      onUpdateFlangeOffset(idx as 0 | 1 | 2, Number(e.target.value) || 0)
                    }
                    className="doom-inset mt-0.5 w-full px-1.5 py-1 font-mono text-[11.5px] text-[#36e636] focus:outline-none"
                  />
                </label>
              ))}
              <label className="block">
                <span className="font-mono text-[9.5px] text-[#9b968a]">ROLL°</span>
                <input
                  type="number"
                  step={15}
                  value={flangeFrame.rollDeg}
                  onChange={(e) => onUpdateFlangeRoll(Number(e.target.value) || 0)}
                  className="doom-inset mt-0.5 w-full px-1.5 py-1 font-mono text-[11.5px] text-[#36e636] focus:outline-none"
                />
              </label>
            </div>
            {hasFineAdjust && (
              <button
                type="button"
                onClick={onResetFlangeFine}
                className="doom-btn flex items-center gap-1 px-2 py-0.5 font-pixel text-[8px] uppercase"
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
          <h3 className="font-pixel text-[9.5px] uppercase text-[#ffd452] doom-shadow">
            MASS CALIBRATION
          </h3>
          <span className="font-pixel text-[11px] doom-num-red">
            {massProps.eoatEffectiveMassKg.toFixed(2)} KG
          </span>
        </div>

        <label className="block">
          <span className="font-mono text-[10.5px] uppercase text-[#b5afa2]">
            BULK MATERIAL OVERRIDE
          </span>
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                onApplyMaterialAll(e.target.value);
                e.target.value = '';
              }
            }}
            className="doom-select doom-inset mt-1 w-full px-2 py-1.5 font-mono text-[11.5px] text-[#ffd452] focus:outline-none"
          >
            <option value="" disabled className="bg-[#141618] text-[#9b968a]">
              SET ALL {parts.length} CAD BODIES…
            </option>
            {MATERIALS.map((m) => (
              <option key={m.id} value={m.id} className="bg-[#141618] text-[#e6e4de]">
                {m.shortName} ({(m.densityKgM3 / 1000).toFixed(2)} g/cm³)
              </option>
            ))}
          </select>
        </label>

        <div>
          <div className="flex items-center justify-between font-mono text-[11px] uppercase">
            <span className="text-[#b5afa2]">SOLID / INFILL</span>
            <span className="font-bold text-[#36e636]">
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
            <span className="font-mono text-[10.5px] uppercase text-[#b5afa2]">
              WEIGHED MASS OVERRIDE (KG)
            </span>
            {process.measuredMassOverrideKg !== null && (
              <button
                type="button"
                onClick={() => onUpdateProcess({ measuredMassOverrideKg: null })}
                className="font-pixel text-[8px] uppercase text-[#ff4233] hover:underline"
              >
                CLEAR
              </button>
            )}
          </div>
          <input
            type="number"
            min={0}
            step={0.5}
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
            className="doom-inset mt-1 w-full px-2 py-1.5 font-mono text-[12px] text-[#36e636] placeholder:text-[#3d573d] focus:outline-none"
          />
          {process.measuredMassOverrideKg !== null && (
            <p className="mt-1 font-mono text-[10px] text-[#ffd452]">
              INERTIA SCALED ×{massProps.massScaleRatio.toFixed(2)}
            </p>
          )}
        </div>

        {massProps.anyShellFallback && (
          <div className="doom-inset flex items-start gap-2 border-[#e6ad20] bg-[#241b06] p-2 font-mono text-[11px] text-[#ffd452]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ffd452]" />
            <span>OPEN SURFACE MESH (3MM SHELL EST). ENTER WEIGHED MASS ABOVE.</span>
          </div>
        )}
      </section>

      {/* Section 3: CAD Assembly Bodies / BOM */}
      <section className="p-3">
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="font-pixel text-[9.5px] uppercase text-[#ffd452] doom-shadow">
            CAD BODIES ({parts.length})
          </h3>
          <span className="font-mono text-[10.5px] text-[#36e636]">
            {massProps.eoatVolumeCm3.toFixed(0)} CM³
          </span>
        </div>

        <div className="doom-inset divide-y divide-[#1a1f1a] p-1">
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
                  isHighlighted ? 'bg-[#3d110e]' : ''
                } ${part.included ? '' : 'opacity-35'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={part.included}
                      onChange={() => onTogglePartIncluded(part.id)}
                      className="doom-check shrink-0"
                    />
                    <span
                      className="truncate font-mono text-[11.5px] text-[#d8d2c5]"
                      title={part.name}
                    >
                      {part.name}
                    </span>
                  </label>
                  <span className="shrink-0 font-mono text-[11.5px] font-bold text-[#ffd452]">
                    {summary ? `${summary.massKg.toFixed(2)}kg` : '—'}
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between gap-1.5 pl-6">
                  <select
                    value={part.materialId}
                    onChange={(e) => onChangePartMaterial(part.id, e.target.value)}
                    title={mat?.name}
                    className="doom-select w-full cursor-pointer truncate border border-[#2a2f2a] bg-[#101410] px-1.5 py-0.5 font-mono text-[10.5px] text-[#36e636] focus:border-[#ffd452] focus:outline-none"
                  >
                    {MATERIALS.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[#141618] text-[#d8d2c5]">
                        {m.shortName} ({(m.densityKgM3 / 1000).toFixed(2)})
                      </option>
                    ))}
                  </select>
                  {summary && !summary.isWatertight && (
                    <span className="shrink-0 bg-[#9c6f11] px-1 py-0.5 font-pixel text-[7px] text-[#fff6d6]">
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
