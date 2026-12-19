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
    <div className="field p-3.5 min-w-0 overflow-x-auto">
      <h4 className="section-title">{title}</h4>
      <p className="mt-0.5 font-mono text-xs text-muted">{subtitle}</p>
      <table className="mt-2.5 w-full font-mono text-xs">
        <thead>
          <tr className="border-b border-line text-ok">
            <th className="py-1 text-left">KG·M²</th>
            <th className="py-1 text-right">X</th>
            <th className="py-1 text-right">Y</th>
            <th className="py-1 text-right">Z</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(([axis, a, b, c], rIdx) => (
            <tr key={axis}>
              <td className="py-1.5 font-bold text-ink">{axis}</td>
              {[a, b, c].map((val, cIdx) => (
                <td
                  key={cIdx}
                  className={`py-1.5 text-right ${
                    rIdx === cIdx ? 'font-bold text-ok' : 'text-muted'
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
    <dialog
      ref={(element) => {
        if (element && !element.open) element.showModal();
      }}
      onCancel={onClose}
      className="bg-paper panel fixed inset-0 m-auto flex max-h-[92dvh] w-[94vw] backdrop:bg-black/60 max-w-3xl flex-col overflow-hidden shadow-xl"
      aria-label="Exact Inertia Tensor and Physics Audit"
    >
      <div className="bg-orange h-1 shrink-0 w-full" />
      <div className="flex items-center justify-between border-b border-line bg-wash px-4 py-3">
        <div>
          <h3 className="section-title">Inertia tensor &amp; kinematics</h3>
          <p className="font-mono text-xs text-muted">
            Tonon tetrahedral solver · Steiner parallel-axis shift
          </p>
        </div>
        <button type="button" onClick={onClose} className="btn p-1.5" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3.5 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="field p-2.5">
            <div className="label text-[11px] uppercase text-muted">EOAT MASS</div>
            <div className="mt-1 label text-[14px] text-ink">
              {massProps.eoatEffectiveMassKg.toFixed(2)} KG
            </div>
            <div className="font-mono text-xs text-muted">
              {massProps.eoatVolumeCm3.toFixed(0)} CM³
            </div>
          </div>
          <div className="field p-2.5">
            <div className="label text-[11px] uppercase text-muted">PART+DRESS</div>
            <div className="mt-1 label text-[14px] text-ok">
              {(wpMass + process.dresspackMassKg).toFixed(2)} KG
            </div>
            <div className="font-mono text-xs text-muted">
              {wpMass.toFixed(1)} + {process.dresspackMassKg.toFixed(1)} KG
            </div>
          </div>
          <div className="field p-2.5">
            <div className="label text-[11px] uppercase text-muted">COG (X,Y,Z)</div>
            <div className="mt-1 font-mono text-xs font-bold text-ink">
              ({massProps.cogFlangeMm.map((v) => v.toFixed(0)).join(', ')}) MM
            </div>
            <div className="font-mono text-xs text-muted">
              LR = {massProps.cogLrMm.toFixed(1)} MM
            </div>
          </div>
          <div className="field p-2.5">
            <div className="label text-[11px] uppercase text-muted">PRINCIPAL I</div>
            <div className="mt-1 font-mono text-xs font-bold text-ink">
              {massProps.principalInertias.map((v) => v.toFixed(2)).join('/')}
            </div>
            <div className="font-mono text-xs text-muted">KG·M² @ COM</div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <TensorMatrix
            title="INERTIA ABOUT COMBINED COM"
            subtitle="EOAT CAD SOLIDS + WORKPIECE + DRESSPACK"
            tensor={massProps.totalInertiaCom}
          />
          <TensorMatrix
            title="INERTIA ABOUT J6 FLANGE (TOOL0)"
            subtitle="STEINER SHIFT TO (0,0,0) MOUNTING FACE"
            tensor={massProps.totalInertiaFlange}
          />
        </div>

        {activeEval && (
          <div className="field p-3.5 min-w-0 overflow-x-auto">
            <div className="label text-[11px] uppercase text-ink">
              J5 WRIST PIVOT TRANSFER — {activeEval.robot.oem} {activeEval.robot.model}
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="border border-line bg-wash p-2.5 font-mono text-xs">
                <div className="text-[11px] text-muted">
                  LEVER ARM FROM J5 PIVOT (D6 = {activeEval.robot.d6OffsetMm} MM)
                </div>
                <div className="mt-1 text-ink">
                  L_J5 = √(({massProps.cogLzMm.toFixed(1)} + {activeEval.robot.d6OffsetMm})² +{' '}
                  {massProps.cogLrMm.toFixed(1)}²) ={' '}
                  <strong className="text-ink">
                    {Math.hypot(
                      Math.max(
                        Math.abs(massProps.cogLzMm + activeEval.robot.d6OffsetMm),
                        Math.abs(massProps.cogLzMm)
                      ),
                      massProps.cogLrMm
                    ).toFixed(1)}{' '}
                    MM
                  </strong>
                </div>
              </div>
              <div className="border border-line bg-wash p-2.5 font-mono text-xs">
                <div className="text-[11px] text-muted">
                  WORST-CASE 360° J6 CLOCKING EIGENVALUE @ J5
                </div>
                <div className="mt-1 text-ink">
                  I_J5,MAX ={' '}
                  <strong className="text-ok">
                    {activeEval.checks.j5Inertia.staticValue.toFixed(3)} KG·M²
                  </strong>{' '}
                  (FACTORED {activeEval.checks.j5Inertia.factoredValue.toFixed(3)})
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="field flex items-start gap-2.5 p-3 font-mono text-xs leading-relaxed text-muted">
          {massProps.allPartsWatertight ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
          )}
          <p>
            The solver centers each mesh before integration to reduce floating-point errors in plant
            coordinates. Confirm final motion and loads in the manufacturer’s software.
          </p>
        </div>
      </div>
    </dialog>
  );
};
