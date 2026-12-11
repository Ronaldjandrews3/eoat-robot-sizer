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
    <div className="doom-inset p-3.5">
      <h4 className="font-pixel text-[10px] uppercase text-[#ffd452]">{title}</h4>
      <p className="mt-0.5 font-mono text-[10.5px] text-[#8c887d]">{subtitle}</p>
      <table className="mt-2.5 w-full font-mono text-[12px]">
        <thead>
          <tr className="border-b border-[#253625] text-[#2ebd2e]">
            <th className="py-1 text-left">KG·M²</th>
            <th className="py-1 text-right">X</th>
            <th className="py-1 text-right">Y</th>
            <th className="py-1 text-right">Z</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#162116]">
          {rows.map(([axis, a, b, c], rIdx) => (
            <tr key={axis}>
              <td className="py-1.5 font-bold text-[#ffd452]">{axis}</td>
              {[a, b, c].map((val, cIdx) => (
                <td
                  key={cIdx}
                  className={`py-1.5 text-right ${
                    rIdx === cIdx ? 'font-bold text-[#36e636]' : 'text-[#8c9e8c]'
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
      <div
        className="doom-steel doom-bevel flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden shadow-[8px_8px_0_rgba(0,0,0,0.9)]"
        role="dialog"
        aria-modal="true"
        aria-label="Exact Inertia Tensor and Physics Audit"
      >
        <div className="doom-hazard h-1.5 w-full" />
        <div className="flex items-center justify-between border-b-2 border-[#121315] bg-[#1b1d20] px-4 py-3">
          <div>
            <h3 className="font-pixel text-[12px] uppercase doom-num-brass">
              3X3 INERTIA TENSOR &amp; KINEMATICS AUDIT
            </h3>
            <p className="font-mono text-[10.5px] text-[#36e636]">
              TONON TETRAHEDRAL SOLVER // STEINER PARALLEL-AXIS SHIFT
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="doom-btn-blood p-1.5"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="doom-inset p-2.5">
              <div className="font-pixel text-[7.5px] uppercase text-[#9b968a]">EOAT MASS</div>
              <div className="mt-1 font-pixel text-[14px] doom-num-red">
                {massProps.eoatEffectiveMassKg.toFixed(2)} KG
              </div>
              <div className="font-mono text-[10px] text-[#36e636]">
                {massProps.eoatVolumeCm3.toFixed(0)} CM³
              </div>
            </div>
            <div className="doom-inset p-2.5">
              <div className="font-pixel text-[7.5px] uppercase text-[#9b968a]">PART+DRESS</div>
              <div className="mt-1 font-pixel text-[14px] doom-num-nukage">
                {(wpMass + process.dresspackMassKg).toFixed(2)} KG
              </div>
              <div className="font-mono text-[10px] text-[#9b968a]">
                {wpMass.toFixed(1)} + {process.dresspackMassKg.toFixed(1)} KG
              </div>
            </div>
            <div className="doom-inset p-2.5">
              <div className="font-pixel text-[7.5px] uppercase text-[#9b968a]">COG (X,Y,Z)</div>
              <div className="mt-1 font-mono text-[12px] font-bold text-[#ffd452]">
                ({massProps.cogFlangeMm.map((v) => v.toFixed(0)).join(', ')}) MM
              </div>
              <div className="font-mono text-[10px] text-[#9b968a]">
                LR = {massProps.cogLrMm.toFixed(1)} MM
              </div>
            </div>
            <div className="doom-inset p-2.5">
              <div className="font-pixel text-[7.5px] uppercase text-[#9b968a]">PRINCIPAL I</div>
              <div className="mt-1 font-mono text-[12px] font-bold text-[#ff4233]">
                {massProps.principalInertias.map((v) => v.toFixed(2)).join('/')}
              </div>
              <div className="font-mono text-[10px] text-[#9b968a]">KG·M² @ COM</div>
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
            <div className="doom-inset p-3.5">
              <div className="font-pixel text-[9.5px] uppercase text-[#ffd452]">
                J5 WRIST PIVOT TRANSFER — {activeEval.robot.oem} {activeEval.robot.model}
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="border border-[#252a25] bg-[#0e120e] p-2.5 font-mono text-[11px]">
                  <div className="text-[9.5px] text-[#8c9e8c]">
                    LEVER ARM FROM J5 PIVOT (D6 = {activeEval.robot.d6OffsetMm} MM)
                  </div>
                  <div className="mt-1 text-[#d8d2c5]">
                    L_J5 = √(({massProps.cogLzMm.toFixed(1)} + {activeEval.robot.d6OffsetMm})² +{' '}
                    {massProps.cogLrMm.toFixed(1)}²) ={' '}
                    <strong className="text-[#ff4233]">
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
                <div className="border border-[#252a25] bg-[#0e120e] p-2.5 font-mono text-[11px]">
                  <div className="text-[9.5px] text-[#8c9e8c]">
                    WORST-CASE 360° J6 CLOCKING EIGENVALUE @ J5
                  </div>
                  <div className="mt-1 text-[#d8d2c5]">
                    I_J5,MAX ={' '}
                    <strong className="text-[#36e636]">
                      {activeEval.checks.j5Inertia.staticValue.toFixed(3)} KG·M²
                    </strong>{' '}
                    (FACTORED {activeEval.checks.j5Inertia.factoredValue.toFixed(3)})
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="doom-inset flex items-start gap-2.5 p-3 font-mono text-[11px] leading-relaxed text-[#a6a095]">
            {massProps.allPartsWatertight ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#36e636]" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#ffd452]" />
            )}
            <p>
              ALL TRIANGLE MESHES ARE MEAN-VERTEX SHIFTED PRIOR TO SIGNED TETRAHEDRAL INTEGRATION
              TO PREVENT FLOATING-POINT CANCELLATION IN VEHICLE/PLANT COORDINATES. CONFIRM FINAL
              DUTY KINEMATICS IN OEM SOFTWARE (FANUC PAYLOAD CHECKER, ABB ROBOTLOAD, KUKA.LOAD).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
