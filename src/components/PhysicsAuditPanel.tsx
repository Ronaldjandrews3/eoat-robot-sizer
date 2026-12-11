import React from 'react';
import { CheckCircle2, Info, X } from 'lucide-react';
import type {
  AssemblyMassProperties,
  InertiaTensor,
  ProcessConfig,
  RobotEvaluation,
  WorkpieceConfig,
} from '../types/cad';

interface PhysicsAuditPanelProps {
  open: boolean;
  massProps: AssemblyMassProperties;
  workpiece: WorkpieceConfig;
  process: ProcessConfig;
  activeEval: RobotEvaluation | null;
  onClose: () => void;
}

const TensorMatrix: React.FC<{
  title: string;
  subtitle: string;
  tensor: InertiaTensor;
}> = ({ title, subtitle, tensor }) => {
  const fmt = (n: number) => (Math.abs(n) < 1e-6 ? '0.0000' : n.toFixed(4));
  const rows = [
    ['X', tensor.ixx, tensor.ixy, tensor.ixz],
    ['Y', tensor.ixy, tensor.iyy, tensor.iyz],
    ['Z', tensor.ixz, tensor.iyz, tensor.izz],
  ] as const;

  return (
    <div className="rounded-lg border border-[#e5e7eb] bg-white p-4">
      <h4 className="text-[12px] font-semibold text-[#111315]">{title}</h4>
      <p className="mt-0.5 text-[11px] text-[#6b7280]">{subtitle}</p>
      <table className="mt-3 w-full font-mono text-[11.5px]">
        <thead>
          <tr className="border-b border-[#eceef2] text-[#9ca3af]">
            <th className="py-1.5 text-left font-normal">kg·m²</th>
            <th className="py-1.5 text-right font-normal">X</th>
            <th className="py-1.5 text-right font-normal">Y</th>
            <th className="py-1.5 text-right font-normal">Z</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f3f4f6]">
          {rows.map(([axis, a, b, c], rIdx) => (
            <tr key={axis}>
              <td className="py-2 font-semibold text-[#6b7280]">{axis}</td>
              {[a, b, c].map((val, cIdx) => (
                <td
                  key={cIdx}
                  className={`py-2 text-right ${
                    rIdx === cIdx ? 'font-semibold text-[#111315]' : 'text-[#6b7280]'
                  }`}
                >
                  {fmt(val)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const PhysicsAuditPanel: React.FC<PhysicsAuditPanelProps> = ({
  open,
  massProps,
  workpiece,
  process,
  activeEval,
  onClose,
}) => {
  if (!open) return null;

  const wpMass = workpiece.enabled ? workpiece.massKg : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111315]/40 p-4 backdrop-blur-[2px]">
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#e5e7eb] bg-[#f8f9fb] shadow-[0_24px_64px_rgba(17,19,21,0.22)]"
        role="dialog"
        aria-modal="true"
        aria-label="Exact Inertia Tensor and Physics Audit"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e5e7eb] bg-white px-5 py-3.5">
          <div>
            <h3 className="font-display text-[15px] font-semibold text-[#111315]">
              Exact Mass, Inertia Tensor &amp; Wrist Kinematics Audit
            </h3>
            <p className="text-[11.5px] text-[#6b7280]">
              Closed-form Tonon tetrahedral polyhedral integration &amp; Steiner parallel-axis shift
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#6b7280] transition hover:bg-[#f3f4f6] hover:text-[#111315]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto p-5">
          {/* 4 KPI Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[#e5e7eb] bg-white p-3">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                EOAT Mass
              </div>
              <div className="mt-1 font-mono text-[15px] font-semibold text-[#111315]">
                {massProps.eoatEffectiveMassKg.toFixed(2)} kg
              </div>
              <div className="font-mono text-[10px] text-[#9ca3af]">
                {massProps.eoatVolumeCm3.toFixed(0)} cm³
              </div>
            </div>
            <div className="rounded-lg border border-[#e5e7eb] bg-white p-3">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                Part + Dress
              </div>
              <div className="mt-1 font-mono text-[15px] font-semibold text-[#111315]">
                {(wpMass + process.dresspackMassKg).toFixed(2)} kg
              </div>
              <div className="font-mono text-[10px] text-[#9ca3af]">
                {wpMass.toFixed(1)} + {process.dresspackMassKg.toFixed(1)} kg
              </div>
            </div>
            <div className="rounded-lg border border-[#e5e7eb] bg-white p-3">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                Flange CoG (X,Y,Z)
              </div>
              <div className="mt-1 font-mono text-[12px] font-semibold text-[#111315]">
                ({massProps.cogFlangeMm.map((v) => v.toFixed(0)).join(', ')}) mm
              </div>
              <div className="font-mono text-[10px] text-[#9ca3af]">
                L<sub>r</sub> = {massProps.cogLrMm.toFixed(1)} mm
              </div>
            </div>
            <div className="rounded-lg border border-[#e5e7eb] bg-white p-3">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#6b7280]">
                Principal I₁ / I₂ / I₃
              </div>
              <div className="mt-1 font-mono text-[12px] font-semibold text-[#111315]">
                {massProps.principalInertias.map((v) => v.toFixed(2)).join(' / ')}
              </div>
              <div className="font-mono text-[10px] text-[#9ca3af]">kg·m² about CoM</div>
            </div>
          </div>

          {/* 3x3 Tensors */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <TensorMatrix
              title="Inertia Tensor About Combined CoM"
              subtitle="EOAT CAD solids + workpiece + dresspack in Flange axes"
              tensor={massProps.totalInertiaCom}
            />
            <TensorMatrix
              title="Inertia Tensor About J6 Flange (Tool0)"
              subtitle="Steiner parallel-axis shift to (0, 0, 0) mounting plane"
              tensor={massProps.totalInertiaFlange}
            />
          </div>

          {/* Active Robot Wrist Pivot Math */}
          {activeEval && (
            <div className="rounded-lg border border-[#e5e7eb] bg-white p-4">
              <div className="text-[12px] font-semibold text-[#111315]">
                J5 Wrist Pivot Transfer — {activeEval.robot.oem} {activeEval.robot.model}
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-md bg-[#f8f9fb] p-3 font-mono text-[11.5px]">
                  <div className="text-[10px] text-[#6b7280]">
                    Lever Arm from J5 Pivot (d₆ = {activeEval.robot.d6OffsetMm} mm)
                  </div>
                  <div className="mt-1 text-[#111315]">
                    L<sub>J5</sub> = √(({massProps.cogLzMm.toFixed(1)} +{' '}
                    {activeEval.robot.d6OffsetMm})² + {massProps.cogLrMm.toFixed(1)}²) ={' '}
                    <strong className="text-[#ea580c]">
                      {Math.hypot(
                        Math.max(
                          Math.abs(massProps.cogLzMm + activeEval.robot.d6OffsetMm),
                          Math.abs(massProps.cogLzMm)
                        ),
                        massProps.cogLrMm
                      ).toFixed(1)}{' '}
                      mm
                    </strong>
                  </div>
                </div>
                <div className="rounded-md bg-[#f8f9fb] p-3 font-mono text-[11.5px]">
                  <div className="text-[10px] text-[#6b7280]">
                    Worst-Case 360° J6 Clocking Eigenvalue @ J5
                  </div>
                  <div className="mt-1 text-[#111315]">
                    I<sub>J5,max</sub> ={' '}
                    <strong className="text-[#111315]">
                      {activeEval.checks.j5Inertia.staticValue.toFixed(3)} kg·m²
                    </strong>{' '}
                    <span className="text-[#6b7280]">
                      (factored {activeEval.checks.j5Inertia.factoredValue.toFixed(3)})
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Methodology footer */}
          <div className="flex items-start gap-2.5 rounded-lg border border-[#e5e7eb] bg-white p-3.5 text-[11.5px] leading-relaxed text-[#4b5563]">
            {massProps.allPartsWatertight ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#d97706]" />
            )}
            <p>
              All triangle meshes are mean-vertex shifted prior to signed tetrahedral volume and
              covariance integration, eliminating floating-point cancellation for CAD assemblies
              authored in distant plant/vehicle coordinate systems. Always confirm final high-duty
              cycle kinematics inside OEM tools (FANUC Payload Checker, ABB RobotLoad, KUKA.Load,
              MotoSim).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
