import React, { useCallback, useMemo, useState } from 'react';
import { CadViewport } from './components/CadViewport';
import { FlangeMaterialPanel } from './components/FlangeMaterialPanel';
import { Header } from './components/Header';
import { PhysicsAuditPanel } from './components/PhysicsAuditPanel';
import { ProcessConfigPanel } from './components/ProcessConfigPanel';
import { RobotCompareModal } from './components/RobotCompareModal';
import { RobotRecommendation } from './components/RobotRecommendation';
import { SAMPLE_EOATS } from './data/sampleEoats';
import { exportModelToStlBlob, loadCadFile } from './engine/cadLoader';
import {
  computeAssemblyMassProperties,
  createFlangeFrameFromSnap,
} from './engine/massProperties';
import { generateHtmlSizingReport, generateJsonReport } from './engine/reportExport';
import {
  computeOptimizationOpportunities,
  sizeRobotsForEoat,
  type OptimizationOpportunity,
} from './engine/robotSizer';
import type {
  CadUnit,
  FlangeFrame,
  FlangeSnapFace,
  LoadedCadModel,
  ProcessConfig,
  WorkpieceConfig,
} from './types/cad';

type LeftTab = 'tooling' | 'cell';

const DEFAULT_PROCESS: ProcessConfig = {
  requiredReachMm: 1500,
  requiredRepeatabilityMm: 0.1,
  dresspackMassKg: 1.5,
  dresspackCogLzMm: 55,
  dynamicProfile: 'standard',
  safetyMarginPct: 15,
  application: 'any',
  environment: 'standard',
  collaborativeOnly: false,
  include4AxisPalletizers: false,
  selectedOems: [],
  fillFactor: 1.0,
  measuredMassOverrideKg: null,
};

const DEFAULT_WORKPIECE: WorkpieceConfig = {
  enabled: true,
  name: 'Workpiece',
  massKg: 5,
  shape: 'box',
  dimensionsMm: [200, 150, 100],
  offsetFromFlangeMm: [0, 0, 250],
  autoPlaceAtTip: true,
};

function buildInitialState() {
  const initialModel = SAMPLE_EOATS[0].build();
  const preset = initialModel.samplePreset;
  const unit = initialModel.defaultUnit;
  const snap = preset?.flangeSnap && preset.flangeSnap !== 'custom' ? preset.flangeSnap : 'neg-z';
  const flangeFrame = createFlangeFrameFromSnap(initialModel.rawBounds, unit, snap);
  const workpiece: WorkpieceConfig = preset?.workpiece
    ? { ...preset.workpiece }
    : { ...DEFAULT_WORKPIECE };
  const process: ProcessConfig = {
    ...DEFAULT_PROCESS,
    ...(preset?.process ?? {}),
  };
  return { initialModel, unit, flangeFrame, workpiece, process };
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const App: React.FC = () => {
  const initial = useMemo(() => buildInitialState(), []);

  const [model, setModel] = useState<LoadedCadModel>(initial.initialModel);
  const [unit, setUnit] = useState<CadUnit>(initial.unit);
  const [flangeFrame, setFlangeFrame] = useState<FlangeFrame>(initial.flangeFrame);
  const [workpiece, setWorkpiece] = useState<WorkpieceConfig>(initial.workpiece);
  const [process, setProcess] = useState<ProcessConfig>(initial.process);
  const [leftTab, setLeftTab] = useState<LeftTab>('tooling');
  const [pickFaceMode, setPickFaceMode] = useState(false);
  const [physicsModalOpen, setPhysicsModalOpen] = useState(false);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [highlightedPartId, setHighlightedPartId] = useState<string | null>(null);
  const [inspectedRobotId, setInspectedRobotId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const massProps = useMemo(
    () =>
      computeAssemblyMassProperties(model.parts, unit, flangeFrame, workpiece, process),
    [model.parts, unit, flangeFrame, workpiece, process]
  );

  const sizing = useMemo(
    () => sizeRobotsForEoat(massProps, process),
    [massProps, process]
  );

  const opportunities = useMemo(
    () =>
      computeOptimizationOpportunities(
        model.parts,
        unit,
        flangeFrame,
        workpiece,
        process,
        massProps,
        sizing,
        computeAssemblyMassProperties
      ),
    [model.parts, unit, flangeFrame, workpiece, process, massProps, sizing]
  );

  const activeEval = useMemo(() => {
    if (inspectedRobotId) {
      const found = sizing.allEvaluations.find((e) => e.robot.id === inspectedRobotId);
      if (found) return found;
    }
    return sizing.recommended ?? sizing.closestFailing[0] ?? null;
  }, [inspectedRobotId, sizing]);

  const handleUnitChange = useCallback(
    (nextUnit: CadUnit) => {
      setUnit(nextUnit);
      setFlangeFrame((prev) => {
        const snap = prev.snapFace === 'custom' ? 'neg-z' : prev.snapFace;
        return createFlangeFrameFromSnap(model.rawBounds, nextUnit, snap);
      });
    },
    [model.rawBounds]
  );

  const handleLoadFile = useCallback(async (file: File) => {
    setIsLoading(true);
    setErrorMessage(null);
    setPickFaceMode(false);
    setHighlightedPartId(null);
    try {
      const loaded = await loadCadFile(file);
      setModel(loaded);
      setUnit(loaded.defaultUnit);
      setFlangeFrame(
        createFlangeFrameFromSnap(loaded.rawBounds, loaded.defaultUnit, 'neg-z')
      );
      setProcess((prev) => ({
        ...prev,
        measuredMassOverrideKg: null,
        fillFactor: 1.0,
      }));
      setWorkpiece((prev) => ({ ...prev, autoPlaceAtTip: true }));
      setInspectedRobotId(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not load CAD file.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleSelectSample = useCallback((sampleId: string) => {
    const def = SAMPLE_EOATS.find((s) => s.id === sampleId);
    if (!def) return;
    setErrorMessage(null);
    setPickFaceMode(false);
    setHighlightedPartId(null);
    const built = def.build();
    const preset = built.samplePreset;
    const snap = preset?.flangeSnap && preset.flangeSnap !== 'custom' ? preset.flangeSnap : 'neg-z';
    setModel(built);
    setUnit(built.defaultUnit);
    setFlangeFrame(createFlangeFrameFromSnap(built.rawBounds, built.defaultUnit, snap));
    if (preset?.workpiece) {
      setWorkpiece({ ...preset.workpiece });
    }
    setProcess((prev) => ({
      ...DEFAULT_PROCESS,
      selectedOems: prev.selectedOems,
      ...(preset?.process ?? {}),
    }));
    setInspectedRobotId(null);
  }, []);

  const handleApplyOpportunity = useCallback((opp: OptimizationOpportunity) => {
    if (opp.kind === 'cfrp-swap') {
      const metalIds = new Set(['steel-1018', 'ss-304', 'al-6061', 'al-7075', 'al-extrusion']);
      setModel((prev) => ({
        ...prev,
        parts: prev.parts.map((p) =>
          p.included &&
          metalIds.has(p.materialId) &&
          !/flange|iso|bolt|pin|jaw/i.test(p.name)
            ? { ...p, materialId: 'cfrp', color: [0.22, 0.25, 0.3] }
            : p
        ),
      }));
      setInspectedRobotId(null);
    } else if (opp.kind === 'allow-4axis') {
      setProcess((prev) => ({ ...prev, include4AxisPalletizers: true }));
      setInspectedRobotId(opp.targetRobot.robot.id);
    }
  }, []);

  const handleSnapFlange = useCallback(
    (face: Exclude<FlangeSnapFace, 'custom'>) => {
      setPickFaceMode(false);
      setFlangeFrame(createFlangeFrameFromSnap(model.rawBounds, unit, face));
    },
    [model.rawBounds, unit]
  );

  const handleUpdateFlangeOffset = useCallback((axis: 0 | 1 | 2, valueMm: number) => {
    setFlangeFrame((prev) => {
      const next: [number, number, number] = [...prev.offsetMm];
      next[axis] = valueMm;
      return { ...prev, offsetMm: next };
    });
  }, []);

  const handleUpdateFlangeRoll = useCallback((rollDeg: number) => {
    setFlangeFrame((prev) => ({ ...prev, rollDeg }));
  }, []);

  const handleResetFlangeFine = useCallback(() => {
    setFlangeFrame((prev) => ({ ...prev, offsetMm: [0, 0, 0], rollDeg: 0 }));
  }, []);

  const handleApplyMaterialAll = useCallback((materialId: string) => {
    setModel((prev) => ({
      ...prev,
      parts: prev.parts.map((p) => ({ ...p, materialId })),
    }));
  }, []);

  const handleChangePartMaterial = useCallback((partId: string, materialId: string) => {
    setModel((prev) => ({
      ...prev,
      parts: prev.parts.map((p) => (p.id === partId ? { ...p, materialId } : p)),
    }));
  }, []);

  const handleTogglePartIncluded = useCallback((partId: string) => {
    setModel((prev) => ({
      ...prev,
      parts: prev.parts.map((p) => (p.id === partId ? { ...p, included: !p.included } : p)),
    }));
  }, []);

  const handleUpdateWorkpiece = useCallback((patch: Partial<WorkpieceConfig>) => {
    setWorkpiece((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateProcess = useCallback((patch: Partial<ProcessConfig>) => {
    setProcess((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleExportHtmlReport = useCallback(() => {
    const html = generateHtmlSizingReport(
      model,
      unit,
      massProps,
      workpiece,
      process,
      sizing,
      activeEval
    );
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const safeName = model.fileName.replace(/\.[^.]+$/, '');
    downloadBlob(blob, `${safeName}_robot_sizing_report.html`);
  }, [model, unit, massProps, workpiece, process, sizing, activeEval]);

  const handleExportJsonReport = useCallback(() => {
    const json = generateJsonReport(model, unit, massProps, workpiece, process, sizing);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const safeName = model.fileName.replace(/\.[^.]+$/, '');
    downloadBlob(blob, `${safeName}_robot_sizing_spec.json`);
  }, [model, unit, massProps, workpiece, process, sizing]);

  const handleDownloadSampleStl = useCallback(() => {
    const blob = exportModelToStlBlob(model);
    const safeName = model.fileName.replace(/\.[^.]+$/, '');
    downloadBlob(blob, `${safeName}.stl`);
  }, [model]);

  return (
    <div className="flex min-h-screen flex-col bg-[#f7f8fa] text-[#111315] lg:h-screen lg:overflow-hidden">
      <Header
        model={model}
        unit={unit}
        isLoading={isLoading}
        onUnitChange={handleUnitChange}
        onFileSelected={handleLoadFile}
        onSelectSample={handleSelectSample}
        onExportHtmlReport={handleExportHtmlReport}
        onExportJsonReport={handleExportJsonReport}
        onDownloadSampleStl={handleDownloadSampleStl}
      />

      {/* Full-Bleed 3-Pane Architectural CAD Workbench */}
      <main className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
        {/* Left Inspector Rail */}
        <aside className="order-2 flex w-full shrink-0 flex-col border-t border-[#e5e7eb] bg-white lg:order-1 lg:w-[290px] lg:border-r lg:border-t-0 xl:w-[312px]">
          <div className="flex shrink-0 border-b border-[#e5e7eb] px-4">
            {(
              [
                { id: 'tooling', label: 'Tooling & CAD' },
                { id: 'cell', label: 'Payload & Cell' },
              ] as const
            ).map((t) => {
              const active = leftTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLeftTab(t.id)}
                  className={`relative mr-5 py-3 text-[12px] font-semibold transition ${
                    active ? 'text-[#111315]' : 'text-[#6b7280] hover:text-[#111315]'
                  }`}
                >
                  {t.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#111315]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto">
            {leftTab === 'tooling' ? (
              <FlangeMaterialPanel
                parts={model.parts}
                flangeFrame={flangeFrame}
                process={process}
                massProps={massProps}
                pickFaceMode={pickFaceMode}
                highlightedPartId={highlightedPartId}
                onHoverPart={setHighlightedPartId}
                onSnapFlange={handleSnapFlange}
                onTogglePickFace={setPickFaceMode}
                onUpdateFlangeOffset={handleUpdateFlangeOffset}
                onUpdateFlangeRoll={handleUpdateFlangeRoll}
                onResetFlangeFine={handleResetFlangeFine}
                onApplyMaterialAll={handleApplyMaterialAll}
                onChangePartMaterial={handleChangePartMaterial}
                onTogglePartIncluded={handleTogglePartIncluded}
                onUpdateProcess={handleUpdateProcess}
              />
            ) : (
              <ProcessConfigPanel
                workpiece={workpiece}
                process={process}
                massProps={massProps}
                onUpdateWorkpiece={handleUpdateWorkpiece}
                onUpdateProcess={handleUpdateProcess}
              />
            )}
          </div>
        </aside>

        {/* Center Expansive 3D Robot Cell & CAD Studio Canvas */}
        <section className="order-1 flex min-w-0 flex-1 flex-col lg:order-2">
          <CadViewport
            model={model}
            unit={unit}
            flangeFrame={flangeFrame}
            workpiece={workpiece}
            massProps={massProps}
            activeRobot={activeEval?.robot ?? null}
            highlightedPartId={highlightedPartId}
            pickFaceMode={pickFaceMode}
            isLoading={isLoading}
            errorMessage={errorMessage}
            onTogglePickFace={setPickFaceMode}
            onPickFlangeFrame={(frame) => setFlangeFrame(frame)}
            onHoverPart={setHighlightedPartId}
            onDropFile={handleLoadFile}
            onOpenPhysicsAudit={() => setPhysicsModalOpen(true)}
          />
        </section>

        {/* Right Exact Robot Verdict & Sizing Panel */}
        <aside className="order-3 w-full shrink-0 border-t border-[#e5e7eb] bg-white lg:w-[376px] lg:border-l lg:border-t-0 xl:w-[416px]">
          <RobotRecommendation
            sizing={sizing}
            massProps={massProps}
            opportunities={opportunities}
            inspectedRobotId={inspectedRobotId}
            onSelectRobot={setInspectedRobotId}
            onApplyOpportunity={handleApplyOpportunity}
            onOpenCompare={() => setCompareModalOpen(true)}
          />
        </aside>
      </main>

      {/* On-Demand 3x3 Inertia Tensor & Kinematics Audit Sheet */}
      <PhysicsAuditPanel
        open={physicsModalOpen}
        massProps={massProps}
        workpiece={workpiece}
        process={process}
        activeEval={activeEval}
        onClose={() => setPhysicsModalOpen(false)}
      />

      {/* Side-by-Side Cross-OEM Robot Comparison Matrix */}
      <RobotCompareModal
        open={compareModalOpen}
        candidates={sizing.bestPerOem}
        recommendedId={sizing.recommended?.robot.id ?? null}
        onSelectRobot={(id) => setInspectedRobotId(id)}
        onClose={() => setCompareModalOpen(false)}
      />
    </div>
  );
};

export default App;
