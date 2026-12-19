import { MATERIAL_BY_ID } from '../data/materials';
import type {
  AssemblyMassProperties,
  CadUnit,
  LoadedCadModel,
  ProcessConfig,
  RobotEvaluation,
  SizingSummary,
  WorkpieceConfig,
} from '../types/cad';
import { DYNAMIC_PROFILE_CONFIG } from './robotSizer';

function esc(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateJsonReport(
  model: LoadedCadModel,
  unit: CadUnit,
  props: AssemblyMassProperties,
  workpiece: WorkpieceConfig,
  process: ProcessConfig,
  sizing: SizingSummary
): string {
  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      tool: 'EOAT-to-Robot Sizer',
      cadModel: {
        fileName: model.fileName,
        format: model.format,
        unit,
        totalTriangles: model.totalTriangles,
        partsCount: model.parts.length,
        allPartsWatertight: props.allPartsWatertight,
      },
      massProperties: {
        eoatVolumeCm3: Number(props.eoatVolumeCm3.toFixed(2)),
        eoatComputedMassKg: Number(props.eoatComputedMassKg.toFixed(3)),
        eoatEffectiveMassKg: Number(props.eoatEffectiveMassKg.toFixed(3)),
        workpieceMassKg: workpiece.enabled ? workpiece.massKg : 0,
        dresspackMassKg: process.dresspackMassKg,
        totalMassKg: Number(props.totalMassKg.toFixed(3)),
        cogFlangeMm: props.cogFlangeMm.map((v) => Number(v.toFixed(1))),
        cogLzMm: Number(props.cogLzMm.toFixed(1)),
        cogLrMm: Number(props.cogLrMm.toFixed(1)),
        totalInertiaComKgM2: props.totalInertiaCom,
        totalInertiaFlangeKgM2: props.totalInertiaFlange,
        principalInertiasKgM2: props.principalInertias,
      },
      processConstraints: process,
      recommendation: sizing.recommended
        ? {
            oem: sizing.recommended.robot.oem,
            model: sizing.recommended.robot.model,
            payloadKg: sizing.recommended.robot.payloadKg,
            reachMm: sizing.recommended.robot.reachMm,
            isoFlange: sizing.recommended.robot.isoFlange,
            maxUtilizationPct: Number(sizing.recommended.maxUtilizationPct.toFixed(1)),
            governingAxis: sizing.recommended.governingAxis.label,
            checks: sizing.recommended.checks,
          }
        : null,
      inertiaOrMomentTrap: sizing.inertiaOrMomentTrap.triggered
        ? sizing.inertiaOrMomentTrap.explanation
        : null,
      bestPerOem: sizing.bestPerOem.map((ev) => ({
        oem: ev.robot.oem,
        model: ev.robot.model,
        payloadKg: ev.robot.payloadKg,
        reachMm: ev.robot.reachMm,
        maxUtilizationPct: Number(ev.maxUtilizationPct.toFixed(1)),
        governingAxis: ev.governingAxis.label,
      })),
    },
    null,
    2
  );
}

export function generateHtmlSizingReport(
  model: LoadedCadModel,
  unit: CadUnit,
  props: AssemblyMassProperties,
  workpiece: WorkpieceConfig,
  process: ProcessConfig,
  sizing: SizingSummary,
  activeEval: RobotEvaluation | null
): string {
  const chosen = activeEval ?? sizing.recommended;
  const dateStr = new Date().toLocaleString();
  const profileMeta = DYNAMIC_PROFILE_CONFIG[process.dynamicProfile];

  const checksHtml = chosen
    ? Object.values(chosen.checks)
        .filter((c) => c.key !== 'cogEnvelope')
        .map(
          (c) => `
          <tr>
            <td>${esc(c.label)}</td>
            <td class="num">${c.staticValue.toFixed(2)} ${esc(c.unit)}</td>
            <td class="num">${c.factoredValue.toFixed(2)} ${esc(c.unit)}</td>
            <td class="num">${c.limitValue.toFixed(2)} ${esc(c.unit)}</td>
            <td class="num"><strong>${c.utilizationPct.toFixed(1)}%</strong></td>
            <td class="${c.passed ? 'pass' : 'fail'}">${c.passed ? 'PASS' : 'FAIL'}</td>
          </tr>`
        )
        .join('')
    : '';

  const oemRows = sizing.bestPerOem
    .map(
      (ev) => `
      <tr>
        <td><strong>${esc(ev.robot.oem)} ${esc(ev.robot.model)}</strong></td>
        <td class="num">${ev.robot.payloadKg} kg</td>
        <td class="num">${ev.robot.reachMm} mm</td>
        <td class="num">±${ev.robot.repeatabilityMm} mm</td>
        <td>${esc(ev.robot.isoFlange)}</td>
        <td class="num">${ev.maxUtilizationPct.toFixed(1)}%</td>
        <td>${esc(ev.governingAxis.label)}</td>
      </tr>`
    )
    .join('');

  const bomRows = props.partSummaries
    .map((p) => {
      const mat = MATERIAL_BY_ID[p.materialId];
      return `
      <tr>
        <td>${esc(p.name)}</td>
        <td>${esc(mat?.shortName ?? p.materialId)}</td>
        <td class="num">${p.volumeCm3.toFixed(1)} cm³</td>
        <td class="num">${p.massKg.toFixed(2)} kg</td>
        <td>${p.included ? 'Included' : 'Excluded'}</td>
      </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>EOAT Robot Sizing Report — ${esc(model.fileName)}</title>
<style>
  body { font-family: Arial, sans-serif; background: #f7f6f0; color: #191a18; margin: 0 auto; max-width: 960px; padding: 3vw; line-height: 1.45; }
  h1 { margin: 0 0 4px; font-size: 30px; letter-spacing: -.04em; }
  h2 { margin: 24px 0 8px; font-size: 18px; letter-spacing: -.03em; color: #191a18; border-bottom: 2px solid #c6c7be; padding-bottom: 4px; }
  .meta { color: #535650; font-size: 12px; margin-bottom: 18px; }
  .hero { background: #202220; color: #f7f6f0; padding: 18px 20px; border-radius: 8px; margin-bottom: 18px; }
  .hero .model { font-size: 24px; font-weight: 700; color: #ff864f; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 12px 0; }
  .kpi { border: 1px solid #c6c7be; border-radius: 6px; padding: 10px 12px; }
  .kpi .lbl { font-size: 11px; color: #535650; text-transform: uppercase; }
  .kpi .val { font-size: 16px; font-weight: 700; font-family: ui-monospace, monospace; margin-top: 2px; }
  .trap { background: #fff0df; border-left: 4px solid #ff571d; padding: 10px 14px; font-size: 13px; margin: 12px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 8px; }
  th, td { border-bottom: 1px solid #c6c7be; padding: 6px 8px; text-align: left; }
  th { background: #f7f6f0; font-weight: 600; color: #191a18; }
  .num { font-family: ui-monospace, monospace; text-align: right; }
  .pass { color: #196447; font-weight: 700; }
  .fail { color: #ab271b; font-weight: 700; }
  h2 { break-after: avoid; }
  tr, .hero, .grid { break-inside: avoid; }
  @media screen and (max-width: 760px) {
    table { display: block; overflow-x: auto; }
    .grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .kpi, .meta { overflow-wrap: anywhere; }
  }
  @media print {
    body { padding: 0; background: white; }
    .hero { padding: 12px; border: 1px solid #191a18; }
    .hero, .hero * { color: #191a18 !important; background: white; }
    .grid { grid-template-columns: repeat(4,minmax(0,1fr)); }
    .kpi .val { font-size: 13px; }
    td, th { overflow-wrap: anywhere; }
    table { table-layout: fixed; font-size: 10px; }
  }
</style>
</head>
<body>
  <h1>EOAT Robot Sizer<span style="color:#ff571d">.</span></h1>
  <p style="font-size:13px">Preliminary sizing report. Verify loads and motion with the robot manufacturer.</p>
  <div class="meta">CAD File: <strong>${esc(model.fileName)}</strong> (${esc(model.format.toUpperCase())}, Units: ${esc(unit)}) • Generated ${esc(dateStr)}</div>

  ${
    chosen
      ? `<div class="hero">
          <div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#d1d5ce;">Selected model · ${chosen.passedAll ? 'Within modeled limits' : 'Outside modeled limits or constraints'}</div>
          <div class="model">${esc(chosen.robot.oem)} ${esc(chosen.robot.model)}</div>
          <div style="font-size:13px;color:#c6c7be;margin-top:4px;">
            Payload: ${chosen.robot.payloadKg} kg • Reach: ${chosen.robot.reachMm} mm • Repeatability: ±${chosen.robot.repeatabilityMm} mm • Flange: ${esc(chosen.robot.isoFlange)} • ${esc(chosen.robot.ipRating)}
          </div>
          <div style="font-size:12.5px;color:#f7f6f0;margin-top:6px;">
            Governing Limit: <strong>${esc(chosen.governingAxis.label)} (${chosen.maxUtilizationPct.toFixed(1)}% utilized)</strong> • Factor: ${chosen.combinedFactor.toFixed(2)}× (${esc(profileMeta.label)} + ${process.safetyMarginPct}% margin)
          </div>
        </div>`
      : `<div class="trap"><strong>No single catalog robot passed all current filters/loads.</strong></div>`
  }

  ${
    sizing.inertiaOrMomentTrap.triggered
      ? `<div class="trap"><strong>Wrist Inertia / Moment Diagnostic:</strong> ${esc(sizing.inertiaOrMomentTrap.explanation)}</div>`
      : ''
  }

  <h2>1. Combined Payload, CoG & Inertia Summary (Robot J6 Flange Frame)</h2>
  <div class="grid">
    <div class="kpi"><div class="lbl">Total Payload</div><div class="val">${props.totalMassKg.toFixed(2)} kg</div></div>
    <div class="kpi"><div class="lbl">EOAT / Part / Dress</div><div class="val">${props.eoatEffectiveMassKg.toFixed(1)} / ${(workpiece.enabled ? workpiece.massKg : 0).toFixed(1)} / ${process.dresspackMassKg.toFixed(1)} kg</div></div>
    <div class="kpi"><div class="lbl">Axial CoG (Lz)</div><div class="val">${props.cogLzMm.toFixed(1)} mm</div></div>
    <div class="kpi"><div class="lbl">Radial CoG (Lr)</div><div class="val">${props.cogLrMm.toFixed(1)} mm</div></div>
    <div class="kpi"><div class="lbl">Flange Ixx</div><div class="val">${props.totalInertiaFlange.ixx.toFixed(3)} kg·m²</div></div>
    <div class="kpi"><div class="lbl">Flange Iyy</div><div class="val">${props.totalInertiaFlange.iyy.toFixed(3)} kg·m²</div></div>
    <div class="kpi"><div class="lbl">Flange Izz (J6)</div><div class="val">${props.totalInertiaFlange.izz.toFixed(3)} kg·m²</div></div>
    <div class="kpi"><div class="lbl">EOAT Envelope</div><div class="val">${props.flangeBoundsMm.size.map((v) => Math.round(v)).join('×')} mm</div></div>
  </div>

  ${
    chosen
      ? `<h2>2. Payload and wrist checks — ${esc(chosen.robot.oem)} ${esc(chosen.robot.model)}</h2>
        <table>
          <thead><tr><th>Check Axis</th><th class="num">Static</th><th class="num">Factored (${chosen.combinedFactor.toFixed(2)}×)</th><th class="num">Datasheet Limit</th><th class="num">Utilization</th><th>Status</th></tr></thead>
          <tbody>${checksHtml}</tbody>
        </table>
        <p style="font-size:12px;color:#535650;margin-top:6px;">Flange Interface: ${esc(chosen.flangeCompatibility.note)}</p>`
      : ''
  }

  <h2>3. Best Passing Equivalent per Robot OEM</h2>
  <table>
    <thead><tr><th>Robot Model</th><th class="num">Payload</th><th class="num">Reach</th><th class="num">Repeatability</th><th>ISO Flange</th><th class="num">Max Util.</th><th>Governing Axis</th></tr></thead>
    <tbody>${oemRows || '<tr><td colspan="7">No passing robots</td></tr>'}</tbody>
  </table>

  <h2>4. EOAT CAD Assembly Mass Breakdown (BOM)</h2>
  <table>
    <thead><tr><th>CAD Body / Part</th><th>Material</th><th class="num">Volume</th><th class="num">Mass</th><th>Status</th></tr></thead>
    <tbody>${bomRows}</tbody>
  </table>
</body>
</html>`;
}
