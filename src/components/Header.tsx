import { RaMark } from './RaMark';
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
    <header
      className="masthead"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setExportOpen(false);
          setSamplesOpen(false);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setExportOpen(false);
          setSamplesOpen(false);
        }
      }}
    >
      <div className="product">
        <RaMark />
        <h1>
          EOAT Robot Sizer<span>.</span>
        </h1>
      </div>
      <div className="project-files">
        <div className="relative min-w-0">
          <button
            type="button"
            onClick={() => {
              setSamplesOpen((v) => !v);
              setExportOpen(false);
            }}
            className="btn file-trigger"
            aria-expanded={samplesOpen}
            title="Choose an assembly or download STL"
          >
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-rust" />
            <span className="truncate font-mono text-xs text-ink">{model.fileName}</span>
            <span className="shrink-0 bg-wash px-1.5 py-0.5 label text-[11px] uppercase text-ink">
              {model.format === 'sample' ? 'Sample' : model.format}
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-rust" />
          </button>

          {samplesOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setSamplesOpen(false)} />
              <div className="popover assembly-options">
                <div className="bg-orange h-1.5 w-full" />
                <div className="flex items-center justify-between border-b border-line bg-wash px-3 py-1.5">
                  <span className="label text-xs uppercase text-ink">Sample assemblies</span>
                  <span className="font-mono text-xs text-ink">{SAMPLE_EOATS.length} files</span>
                </div>
                <div className="divide-y divide-line p-1.5">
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
                          active ? 'field text-ink' : 'hover:bg-wash text-ink'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="label text-xs uppercase">{s.label}</span>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 font-mono text-[11px] uppercase ${
                              active ? 'bg-ink text-paper' : 'bg-wash text-rust'
                            }`}
                          >
                            {s.shortTag}
                          </span>
                        </div>
                        <span className="mt-0.5 font-mono text-xs text-muted">{s.tagline}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="border-t border-line bg-wash p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onDownloadSampleStl();
                      setSamplesOpen(false);
                    }}
                    className="btn flex w-full items-center justify-center gap-2 px-2.5 py-1.5 label text-[11px] uppercase text-ink"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download current assembly (.stl)</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <span className="model-stats">
          {model.parts.length} bodies · {model.totalTriangles.toLocaleString()} triangles
        </span>
      </div>

      <div className="file-actions">
        <div
          className="units"
          role="group"
          aria-label="Model units"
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
              aria-pressed={unit === u}
              onClick={() => onUnitChange(u)}
              className={`px-2 py-0.5 font-mono text-xs ${unit === u ? 'selected' : 'btn'}`}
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
            className="btn report-trigger"
            aria-expanded={exportOpen}
            aria-label="Export"
          >
            <Download className="h-3.5 w-3.5 text-rust" />
            <span>Export</span>
          </button>

          {exportOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setExportOpen(false)} />
              <div className="report-options popover right-0 w-64 p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onExportHtmlReport();
                    setExportOpen(false);
                  }}
                  className="btn mb-1 flex w-full items-center gap-2.5 px-2.5 py-2 text-left"
                >
                  <FileText className="h-4 w-4 shrink-0 text-rust" />
                  <div>
                    <div className="label text-[11px] uppercase text-ink">Sizing report (HTML)</div>
                    <div className="font-mono text-xs text-muted">Print or save as PDF</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onExportJsonReport();
                    setExportOpen(false);
                  }}
                  className="btn flex w-full items-center gap-2.5 px-2.5 py-2 text-left"
                >
                  <FileCode2 className="h-4 w-4 shrink-0 text-ink" />
                  <div>
                    <div className="label text-[11px] uppercase text-ink">Raw data (JSON)</div>
                    <div className="font-mono text-xs text-muted">3×3 inertia &amp; OEM matrix</div>
                  </div>
                </button>
              </div>
            </>
          )}
        </div>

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
          className="primary load-trigger disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>{isLoading ? 'Loading…' : 'Load CAD'}</span>
        </button>
      </div>
    </header>
  );
};
