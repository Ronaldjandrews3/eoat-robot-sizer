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
  const height = 154;
  const padL = 40;
  const padR = 14;
  const padT = 16;
  const padB = 26;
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
  const maxMass = Math.max(robot.payloadKg * 1.18, factoredMass * 1.15, 10);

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
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <div>
          <h4 className="font-pixel text-[9.5px] uppercase text-[#ffd452] doom-shadow">
            CRT LOAD ENVELOPE
          </h4>
          <p className="font-mono text-[10px] text-[#9b968a]">
            LR={actualLr.toFixed(0)}MM // D6={robot.d6OffsetMm}MM
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-[10px] text-[#c4beb1]">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 bg-[#36e636]" /> STAT
          </span>
          <span className="flex items-center gap-1">
            <span
              className={`inline-block h-2 w-2 ${
                passesCog ? 'bg-[#ffd452]' : 'bg-[#ff261c]'
              }`}
            />
            {combinedFactor.toFixed(2)}X
          </span>
        </div>
      </div>

      {/* 1997 Recessed Phobos Green-Phosphor CRT Monitor */}
      <div className="doom-inset crt-scanlines relative overflow-hidden bg-[#060d06] p-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label="Robot Payload vs CoG Load Envelope Curve"
        >
          <defs>
            <linearGradient id="doomNukageGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#33e633" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#146614" stopOpacity="0.04" />
            </linearGradient>
          </defs>

          {/* CRT Phosphor Grid */}
          {yTicks.map((val, idx) => {
            const y = yScale(val);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#133313"
                  strokeWidth="1"
                />
                <text
                  x={padL - 5}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-[#2ebd2e] font-mono text-[9px]"
                >
                  {val >= 100 ? Math.round(val) : val.toFixed(val < 10 ? 1 : 0)}
                </text>
              </g>
            );
          })}

          {xTicks.map((val, idx) => {
            const x = xScale(val);
            return (
              <g key={idx}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke="#0e260e"
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={padT + plotH + 12}
                  textAnchor="middle"
                  className="fill-[#2ebd2e] font-mono text-[9px]"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Hard axes */}
          <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#288028" strokeWidth="1.5" />
          <line
            x1={padL}
            y1={padT + plotH}
            x2={width - padR}
            y2={padT + plotH}
            stroke="#288028"
            strokeWidth="1.5"
          />

          <text
            x={padL + plotW / 2}
            y={height - 2}
            textAnchor="middle"
            className="fill-[#36e636] font-mono text-[9px]"
          >
            AXIAL COG OFFSET LZ (MM)
          </text>
          <text
            x={10}
            y={padT + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 10 ${padT + plotH / 2})`}
            className="fill-[#36e636] font-mono text-[9px]"
          >
            KG
          </text>

          {/* Safe zone nukage green fill */}
          <polygon points={areaPts.join(' ')} fill="url(#doomNukageGrad)" />

          {actualLr > 5 && (
            <polyline
              points={centeredPts.join(' ')}
              fill="none"
              stroke="#1f5e1f"
              strokeWidth="1.2"
              strokeDasharray="4 3"
            />
          )}

          {/* Phosphor Safe Envelope Trace */}
          <polyline
            points={actualLrPts.join(' ')}
            fill="none"
            stroke="#36e636"
            strokeWidth="2.2"
          />

          <text
            x={width - padR - 2}
            y={yScale(robot.payloadKg) - 4}
            textAnchor="end"
            className="fill-[#36e636] font-mono text-[9px] font-bold"
          >
            LIMIT {robot.payloadKg} KG
          </text>

          {/* Crosshair Drop-line */}
          <line
            x1={staticX}
            y1={padT + plotH}
            x2={staticX}
            y2={Math.min(staticY, factoredY)}
            stroke="#e8261a"
            strokeOpacity="0.6"
            strokeDasharray="2 2"
          />
          <line
            x1={staticX}
            y1={staticY}
            x2={staticX}
            y2={factoredY}
            stroke={passesCog ? '#ffd452' : '#ff261c'}
            strokeWidth="2.2"
          />

          {/* Static square blip */}
          <rect
            x={staticX - 3}
            y={staticY - 3}
            width="6"
            height="6"
            fill="#36e636"
            stroke="#060d06"
            strokeWidth="1"
          />

          {/* Factored target blip */}
          <rect
            x={staticX - 4}
            y={factoredY - 4}
            width="8"
            height="8"
            fill={passesCog ? '#ffd452' : '#ff261c'}
            stroke="#060d06"
            strokeWidth="1.2"
          />
        </svg>
      </div>
    </div>
  );
};
