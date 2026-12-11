import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileCode2,
  FileText,
  FolderOpen,
  Upload,
} from 'lucide-react';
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
    <header className="z-30 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#e5e7eb] bg-white px-4">
      {/* Left: Architectural Logo + Active Document Switcher */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex items-center gap-2">
          {/* Custom minimal ISO-9409-1 6-bolt flange geometric logo mark */}
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            className="shrink-0"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9.5" stroke="#111315" strokeWidth="1.6" />
            <circle cx="12" cy="12" r="3.2" fill="#ea580c" />
            <circle cx="12" cy="5.5" r="1.15" fill="#111315" />
            <circle cx="17.6" cy="8.75" r="1.15" fill="#111315" />
            <circle cx="17.6" cy="15.25" r="1.15" fill="#111315" />
            <circle cx="12" cy="18.5" r="1.15" fill="#111315" />
            <circle cx="6.4" cy="15.25" r="1.15" fill="#111315" />
            <circle cx="6.4" cy="8.75" r="1.15" fill="#111315" />
          </svg>
          <span className="font-display text-[14px] font-bold tracking-tight text-[#111315]">
            EOAT<span className="text-[#ea580c]">.</span>SIZER
          </span>
        </div>

        <div className="h-4 w-px bg-[#e5e7eb]" />

        {/* Active CAD File + Built-in Assembly Picker */}
        <div className="relative min-w-0">
          <button
            type="button"
            onClick={() => {
              setSamplesOpen((v) => !v);
              setExportOpen(false);
            }}
            className="flex max-w-[260px] items-center gap-2 rounded-md px-2 py-1 text-left transition hover:bg-[#f3f4f6] sm:max-w-[340px]"
            title="Switch sample EOAT assembly or export .STL"
          >
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
            <span className="truncate font-mono text-[12px] font-medium text-[#111315]">
              {model.fileName}
            </span>
            <span className="shrink-0 rounded bg-[#f3f4f6] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-[#4b5563]">
              {model.format === 'sample' ? 'SAMPLE' : model.format}
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#9ca3af]" />
          </button>

          {samplesOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setSamplesOpen(false)} />
              <div className="absolute left-0 z-50 mt-1.5 w-[350px] overflow-hidden rounded-lg border border-[#e5e7eb] bg-white shadow-[0_12px_36px_rgba(17,19,21,0.12)]">
                <div className="border-b border-[#f1f3f5] px-3 py-2 text-[10px] font-semibold uppercase tracking-widest text-[#6b7280]">
                  Reference EOAT Assemblies
                </div>
                <div className="p-1">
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
                        className={`flex w-full flex-col rounded-md px-2.5 py-2 text-left transition ${
                          active ? 'bg-[#f4f5f7]' : 'hover:bg-[#f9fafb]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-semibold text-[#111315]">
                            {s.label}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                              active
                                ? 'bg-[#111315] text-white'
                                : 'bg-[#f3f4f6] text-[#4b5563]'
                            }`}
                          >
                            {s.shortTag}
                          </span>
                        </div>
                        <span className="mt-0.5 text-[11px] text-[#6b7280]">{s.tagline}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="border-t border-[#f1f3f5] bg-[#fafafa] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      onDownloadSampleStl();
                      setSamplesOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[11.5px] font-medium text-[#374151] transition hover:bg-[#eff1f4]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#6b7280]" />
                    <span>Export active assembly as .STL test file</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <span className="hidden font-mono text-[11px] text-[#9ca3af] xl:inline">
          {model.parts.length} {model.parts.length === 1 ? 'body' : 'bodies'} ·{' '}
          {model.totalTriangles.toLocaleString()} tris
        </span>
      </div>

      {/* Right: Unit Segmented Control + Load CAD + Export */}
      <div className="flex items-center gap-2">
        {/* CAD Units segmented pill */}
        <div
          className="hidden items-center rounded-md border border-[#e5e7eb] bg-[#f7f8fa] p-0.5 md:flex"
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
              className={`rounded px-2 py-0.5 font-mono text-[11px] transition ${
                unit === u
                  ? 'bg-white font-semibold text-[#111315] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'text-[#6b7280] hover:text-[#111315]'
              }`}
            >
              {u}
            </button>
          ))}
        </div>

        {/* Export Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setExportOpen((v) => !v);
              setSamplesOpen(false);
            }}
            className="flex items-center gap-1.5 rounded-md border border-[#e5e7eb] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#374151] transition hover:border-[#d1d5db] hover:bg-[#f9fafb]"
          >
            <Download className="h-3.5 w-3.5 text-[#6b7280]" />
            <span className="hidden sm:inline">Export</span>
          </button>

          {exportOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setExportOpen(false)} />
              <div className="absolute right-0 z-50 mt-1.5 w-60 overflow-hidden rounded-lg border border-[#e5e7eb] bg-white p-1 shadow-[0_12px_36px_rgba(17,19,21,0.12)]">
                <button
                  type="button"
                  onClick={() => {
                    onExportHtmlReport();
                    setExportOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-[#f3f4f6]"
                >
                  <FileText className="h-4 w-4 text-[#ea580c]" />
                  <div>
                    <div className="text-[12px] font-medium text-[#111315]">
                      Engineering Sizing Report
                    </div>
                    <div className="text-[10.5px] text-[#6b7280]">
                      Printable HTML/PDF spec sheet
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onExportJsonReport();
                    setExportOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-[#f3f4f6]"
                >
                  <FileCode2 className="h-4 w-4 text-[#4b5563]" />
                  <div>
                    <div className="text-[12px] font-medium text-[#111315]">
                      Structured JSON Spec
                    </div>
                    <div className="text-[10.5px] text-[#6b7280]">
                      Inertia tensor &amp; OEM scores
                    </div>
                  </div>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Upload CAD Primary Action */}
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
          className="flex items-center gap-1.5 rounded-md bg-[#111315] px-3 py-1.5 text-[12px] font-medium text-white transition hover:bg-[#262a30] disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>{isLoading ? 'Importing…' : 'Load CAD'}</span>
        </button>
      </div>
    </header>
  );
};
