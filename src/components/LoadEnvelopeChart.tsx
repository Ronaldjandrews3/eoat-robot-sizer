import React from 'react';
import { computeAllowablePayloadAtCog } from '../engine/robotSizer';
import type { AssemblyMassProperties, RobotEvaluation } from '../types/cad';

interface LoadEnvelopeChartProps {
  evaluation: RobotEvaluation;
  props: AssemblyMassProperties;
}

export const LoadEnvelopeChart: React.FC<LoadEnvelopeChartProps> = ({
  evaluation,
  props,
}) => {
  const { robot, combinedFactor } = evaluation;
  const width = 420;
  const height = 166;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const actualLz = Math.max(0, Math.abs(props.cogLzMm));
  const actualLr = Math.max(0, props.cogLrMm);
  const staticMass = props.totalMassKg;
  const factoredMass = staticMass * combinedFactor;

  const maxLz = Math.max(
    400,
    Math.ceil((Math.max(robot.nominalCogLzMm * 2.4, actualLz * 1.25) + 50) / 100) * 100
  );
  const maxMass = Math.max(robot.payloadKg * 1.16, factoredMass * 1.15, 10);

  const xScale = (lz: number) => padL + (Math.min(lz, maxLz) / maxLz) * plotW;
  const yScale = (m: number) => padT + plotH - (Math.min(m, maxMass) / maxMass) * plotH;

  const samples = 48;
  const centeredPts: string[] = [];
  const actualLrPts: string[] = [];
  const areaPts: string[] = [`${xScale(0).toFixed(1)},${yScale(0).toFixed(1)}`];

  for (let i = 0; i <= samples; i++) {
    const lz = (i / samples) * maxLz;
    const m0 = computeAllowablePayloadAtCog(robot, lz, 0);
    const mLr = computeAllowablePayloadAtCog(robot, lz, actualLr);
    centeredPts.push(`${xScale(lz).toFixed(1)},${yScale(m0).toFixed(1)}`);
    const pt = `${xScale(lz).toFixed(1)},${yScale(mLr).toFixed(1)}`;
    actualLrPts.push(pt);
    areaPts.push(pt);
  }
  areaPts.push(`${xScale(maxLz).toFixed(1)},${yScale(0).toFixed(1)}`);

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * maxLz));
  const yTicks = [0, 0.33, 0.66, 1].map((f) => f * maxMass);

  const staticX = xScale(actualLz);
  const staticY = yScale(staticMass);
  const factoredY = yScale(factoredMass);
  const passesCog = evaluation.checks.cogEnvelope.passed && evaluation.checks.payload.passed;

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <div>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#374151]">
            Load Envelope Curve
          </h4>
          <p className="font-mono text-[10px] text-[#6b7280]">
            L<sub>r</sub> = {actualLr.toFixed(0)} mm · d₆ = {robot.d6OffsetMm} mm
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10px] text-[#6b7280]">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-[#2563eb]" /> Static
          </span>
          <span className="flex items-center gap-1">
            <span
              className={`inline-block h-2 w-2 rotate-45 ${
                passesCog ? 'bg-[#ea580c]' : 'bg-[#dc2626]'
              }`}
            />
            {combinedFactor.toFixed(2)}×
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label="Robot Payload vs CoG Load Envelope Curve"
      >
        <defs>
          <linearGradient id="tufteSafeGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal hairlines */}
        {yTicks.map((val, idx) => {
          const y = yScale(val);
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#eceef2"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-[#6b7280] font-mono text-[9px]"
              >
                {val >= 100 ? Math.round(val) : val.toFixed(val < 10 ? 1 : 0)}
              </text>
            </g>
          );
        })}

        {/* Vertical ticks */}
        {xTicks.map((val, idx) => {
          const x = xScale(val);
          return (
            <g key={idx}>
              <line
                x1={x}
                y1={padT + plotH}
                x2={x}
                y2={padT + plotH + 4}
                stroke="#d1d5db"
                strokeWidth="1"
              />
              <text
                x={x}
                y={padT + plotH + 14}
                textAnchor="middle"
                className="fill-[#6b7280] font-mono text-[9px]"
              >
                {val}
              </text>
            </g>
          );
        })}

        {/* Clean axis spines */}
        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#d1d5db" strokeWidth="1" />
        <line
          x1={padL}
          y1={padT + plotH}
          x2={width - padR}
          y2={padT + plotH}
          stroke="#d1d5db"
          strokeWidth="1"
        />

        <text
          x={padL + plotW / 2}
          y={height - 3}
          textAnchor="middle"
          className="fill-[#6b7280] text-[9px] font-medium"
        >
          Axial CoG Offset Lz (mm)
        </text>
        <text
          x={11}
          y={padT + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 11 ${padT + plotH / 2})`}
          className="fill-[#6b7280] text-[9px] font-medium"
        >
          Mass (kg)
        </text>

        {/* Safe operating zone fill */}
        <polygon points={areaPts.join(' ')} fill="url(#tufteSafeGrad)" />

        {/* Centered (Lr=0) reference */}
        {actualLr > 5 && (
          <polyline
            points={centeredPts.join(' ')}
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
        )}

        {/* Active curve */}
        <polyline
          points={actualLrPts.join(' ')}
          fill="none"
          stroke="#059669"
          strokeWidth="1.8"
        />

        {/* Rated payload label */}
        <text
          x={width - padR}
          y={yScale(robot.payloadKg) - 4}
          textAnchor="end"
          className="fill-[#047857] font-mono text-[9px] font-medium"
        >
          Max {robot.payloadKg} kg
        </text>

        {/* Drop-line & static->factored connector */}
        <line
          x1={staticX}
          y1={padT + plotH}
          x2={staticX}
          y2={Math.min(staticY, factoredY)}
          stroke="#ea580c"
          strokeOpacity="0.3"
          strokeDasharray="2 2"
        />
        <line
          x1={staticX}
          y1={staticY}
          x2={staticX}
          y2={factoredY}
          stroke={passesCog ? '#ea580c' : '#dc2626'}
          strokeWidth="1.8"
        />

        {/* Static point */}
        <circle
          cx={staticX}
          cy={staticY}
          r="3.4"
          fill="#2563eb"
          stroke="#ffffff"
          strokeWidth="1.2"
        />

        {/* Factored design point */}
        <polygon
          points={`${staticX},${factoredY - 4.8} ${staticX + 4.8},${factoredY} ${staticX},${factoredY + 4.8} ${staticX - 4.8},${factoredY}`}
          fill={passesCog ? '#ea580c' : '#dc2626'}
          stroke="#ffffff"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
};
