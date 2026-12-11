import React, { useRef, useState } from 'react';
import { ChevronDown, Download, FileCode2, FileText, FolderOpen, Upload } from 'lucide-react';
import { SAMPLE_EOATS } from '../data/sampleEoats';
import type { CadUnit, LoadedCadModel } from '../types/cad';

interface HeaderProps {
  model: LoadedCadModel;
  unit: CadUnit;
  isLoading: boolean;
  onUnitChange: (unit: CadUnit) => void;
  onFileSelected: (file: File) => void;
  onSelectSample: (sampleId: string) => void;
  onExportHtmlReport: () => void;
  onExportJsonReport: () => void;
  onDownloadSampleStl: () => void;
}

const UNITS: CadUnit[] = ['mm', 'cm', 'in', 'm'];

export const Header: React.FC<HeaderProps> = ({
  model,
  unit,
  isLoading,
  onUnitChange,
  onFileSelected,
  onSelectSample,
  onExportHtmlReport,
  onExportJsonReport,
  onDownloadSampleStl,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
      e.target.value = '';
    }
  };

  return (
    <header className="doom-steel doom-bevel z-30 flex h-13 shrink-0 items-center justify-between gap-3 px-3">
      {/* Left: Classic 1997 DOOM / UAC Stencil Plate + File Switcher */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex items-center gap-2.5">
          {/* Pixel-art UAC / ISO Flange Emblem */}
          <div className="doom-inset flex h-8 w-8 shrink-0 items-center justify-center p-1">
            <svg width="22" height="22" viewBox="0 0 16 16" shapeRendering="crispEdges">
              <rect x="4" y="1" width="8" height="14" fill="#4f545c" />
              <rect x="1" y="4" width="14" height="8" fill="#4f545c" />
              <rect x="2" y="2" width="12" height="12" fill="#2c2f33" />
              <rect x="6" y="6" width="4" height="4" fill="#e8261a" />
              <rect x="7" y="7" width="2" height="2" fill="#ffd452" />
              <rect x="7" y="2" width="2" height="2" fill="#e6ad20" />
              <rect x="7" y="12" width="2" height="2" fill="#e6ad20" />
              <rect x="2" y="7" width="2" height="2" fill="#8f96a3" />
              <rect x="12" y="7" width="2" height="2" fill="#8f96a3" />
            </svg>
          </div>
          <div className="leading-none">
            <div className="font-pixel text-[14px] font-bold tracking-tight doom-num-red">
              EOAT<span className="text-[#e6ad20]">:</span>DOOM
            </div>
            <div className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#9b968a] doom-shadow">
              UAC PHOBOS ROBOT SIZER v1.97
            </div>
          </div>
        </div>

        {/* Heavy vertical steel seam */}
        <div className="h-7 w-[2px] border-l border-[#101214] border-r border-[#5c6168]" />

        {/* Active CAD File Selector */}
        <div className="relative min-w-0">
          <button
            type="button"
            onClick={() => {
              setSamplesOpen((v) => !v);
              setExportOpen(false);
            }}
            className="doom-inset flex max-w-[250px] items-center gap-2 px-2.5 py-1.5 text-left transition hover:border-[#e6ad20] sm:max-w-[360px]"
            title="Switch built-in EOAT CAD assemblies or export test .STL"
          >
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#e6ad20]" />
            <span className="truncate font-mono text-[12px] text-[#36e636]">
              {model.fileName}
            </span>
            <span className="shrink-0 bg-[#2b2e32] px-1.5 py-0.5 font-pixel text-[8px] uppercase text-[#ffd452]">
              {model.format === 'sample' ? 'WAD' : model.format}
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#e6ad20]" />
          </button>

          {samplesOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setSamplesOpen(false)} />
              <div className="doom-steel doom-bevel absolute left-0 z-50 mt-1 w-[380px] shadow-[6px_6px_0_rgba(0,0,0,0.85)]">
                <div className="doom-hazard h-1.5 w-full" />
                <div className="flex items-center justify-between border-b-2 border-[#121315] bg-[#1b1d20] px-3 py-1.5">
                  <span className="font-pixel text-[10px] uppercase text-[#ffd452] doom-shadow">
                    SELECT EOAT CAD PRESET
                  </span>
                  <span className="font-mono text-[10px] text-[#36e636]">[5 FILES]</span>
                </div>
                <div className="divide-y divide-[#181a1c] p-1.5">
                  {SAMPLE_EOATS.map((s) => {
                    const active = model.id === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          onSelectSample(s.id);
                          setSamplesOpen(false);
                        }}
                        className={`flex w-full flex-col px-2.5 py-2 text-left ${
                          active
                            ? 'doom-inset text-[#ffd452]'
                            : 'hover:bg-[#3a3e44] text-[#d8d2c5]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-pixel text-[10px] uppercase doom-shadow">
                            {s.label}
                          </span>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 font-mono text-[9.5px] uppercase ${
                              active
                                ? 'bg-[#b81e14] text-[#fff3c4]'
                                : 'bg-[#17191b] text-[#e6ad20]'
                            }`}
                          >
                            {s.shortTag}
                          </span>
                        </div>
                        <span className="mt-0.5 font-mono text-[11px] text-[#9b968a]">
                          {s.tagline}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="border-t-2 border-[#121315] bg-[#1a1c1f] p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onDownloadSampleStl();
                      setSamplesOpen(false);
                    }}
                    className="doom-btn flex w-full items-center justify-center gap-2 px-2.5 py-1.5 font-pixel text-[9.5px] uppercase text-[#36e636]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>EXPORT ACTIVE EOAT AS .STL</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <span className="hidden font-mono text-[11px] uppercase text-[#9b968a] doom-shadow xl:inline">
          {model.parts.length} BODIES // {model.totalTriangles.toLocaleString()} POLYS
        </span>
      </div>

      {/* Right: Chunky Unit Switches + Export + BIG RED LOAD CAD */}
      <div className="flex items-center gap-2">
        <div
          className="hidden items-center gap-[2px] bg-[#141517] p-[2px] doom-inset md:flex"
          title={
            model.unitConfidence === 'exact'
              ? 'Units read from CAD specification'
              : 'Unitless mesh format — verify CAD export units'
          }
        >
          {UNITS.map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => onUnitChange(u)}
              className={`px-2 py-0.5 font-pixel text-[9px] uppercase ${
                unit === u ? 'doom-btn-active' : 'doom-btn'
              }`}
            >
              {u}
            </button>
          ))}
        </div>

        {/* Export Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setExportOpen((v) => !v);
              setSamplesOpen(false);
            }}
            className="doom-btn flex items-center gap-1.5 px-2.5 py-1.5 font-pixel text-[9.5px] uppercase"
          >
            <Download className="h-3.5 w-3.5 text-[#e6ad20]" />
            <span className="hidden sm:inline">DUMP LOG</span>
          </button>

          {exportOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setExportOpen(false)} />
              <div className="doom-steel doom-bevel absolute right-0 z-50 mt-1 w-64 p-1.5 shadow-[6px_6px_0_rgba(0,0,0,0.85)]">
                <button
                  type="button"
                  onClick={() => {
                    onExportHtmlReport();
                    setExportOpen(false);
                  }}
                  className="doom-btn mb-1 flex w-full items-center gap-2.5 px-2.5 py-2 text-left"
                >
                  <FileText className="h-4 w-4 shrink-0 text-[#e8261a]" />
                  <div>
                    <div className="font-pixel text-[9.5px] uppercase text-[#ffd452]">
                      SPEC REPORT (HTML/PDF)
                    </div>
                    <div className="font-mono text-[10.5px] text-[#9b968a]">
                      Printable 7-axis check sheet
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onExportJsonReport();
                    setExportOpen(false);
                  }}
                  className="doom-btn flex w-full items-center gap-2.5 px-2.5 py-2 text-left"
                >
                  <FileCode2 className="h-4 w-4 shrink-0 text-[#36e636]" />
                  <div>
                    <div className="font-pixel text-[9.5px] uppercase text-[#36e636]">
                      RAW DATA (JSON)
                    </div>
                    <div className="font-mono text-[10.5px] text-[#9b968a]">
                      3×3 inertia &amp; OEM matrix
                    </div>
                  </div>
                </button>
              </div>
            </>
          )}
        </div>

        {/* BIG RED LOAD CAD TRIGGER */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".step,.stp,.iges,.igs,.brep,.brp,.stl,.obj,.3mf,.glb,.gltf"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={isLoading}
          onClick={() => fileInputRef.current?.click()}
          className="doom-btn-blood flex items-center gap-1.5 px-3 py-1.5 font-pixel text-[10px] uppercase disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>{isLoading ? 'LOADING…' : 'LOAD CAD'}</span>
        </button>
      </div>
    </header>
  );
};
