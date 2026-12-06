import React, {useState} from 'react';
import {todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcDarcyPressureDrop,
  calcDrillingFluidVolume,
  calcPetroleumStorageLoss,
  calcPipelineInternalVolume,
  convertMudDensity,
} from './batch20OilGasEngines';

export function renderBatch20OilGasPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b20-1939') return <PipelinePressureDropTool />;
  if (key === 'b20-1940') return <PipelineVolumeTool />;
  if (key === 'b20-1941') return <PipelineRouteRegister />;
  if (key === 'b20-1942') return <PipelineInspectionRegister />;
  if (key === 'b20-1943') return <OilGasMaintenancePlanner />;
  if (key === 'b20-1944') return <DrillingDailyReportBuilder />;
  if (key === 'b20-1945') return <DrillingFluidVolumeTool />;
  if (key === 'b20-1946') return <DrillingMudDensityTool />;
  if (key === 'b20-1947') return <PetroleumStorageLossTool />;
  if (key === 'b20-1948') return <PetroleumDeliveryRegister />;
  if (key === 'b20-1949') return <ProductionCostAnalyser />;
  if (key === 'b20-1950') return <OilGasDashboard onOpenTool={onOpenTool} />;
  return null;
}

function PipelinePressureDropTool() {
  const [lenM, setLenM] = useState('1500');
  const [diaMm, setDiaMm] = useState('200');
  const [flowM3H, setFlowM3H] = useState('120');
  const [density, setDensity] = useState('840');
  const [fFactor, setFFactor] = useState('0.021');

  const res = calcDarcyPressureDrop({
    lengthM: Number(lenM),
    diameterMm: Number(diaMm),
    flowRateM3PerHour: Number(flowM3H),
    densityKgM3: Number(density),
    frictionFactor: Number(fFactor),
  });

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Model: Darcy–Weisbach ΔP = f·(L/D)·(ρv²/2) for steady horizontal single-phase incompressible flow. Preliminary sizing estimate ONLY — NOT certified hydraulic or surge design software."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label>Pipe Length (m)<input type="number" step="any" value={lenM} onChange={(e) => setLenM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Internal Dia (mm)<input type="number" step="any" value={diaMm} onChange={(e) => setDiaMm(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Flow Rate (m³/h)<input type="number" step="any" value={flowM3H} onChange={(e) => setFlowM3H(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Density (kg/m³)<input type="number" step="any" value={density} onChange={(e) => setDensity(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Darcy Friction f<input type="number" step="0.001" value={fFactor} onChange={(e) => setFFactor(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Mean Velocity</div><div className="text-xl font-bold">{res.velocityMs} m/s</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>ΔP (kPa)</div><div className="text-xl font-bold">{res.deltaPKpa} kPa</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>ΔP (bar)</div><div className="text-xl font-bold">{res.deltaPBar} bar</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>ΔP (psi)</div><div className="text-xl font-bold">{res.deltaPPsi} psi</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function PipelineVolumeTool() {
  const [len, setLen] = useState('5');
  const [lenUnit, setLenUnit] = useState<'km' | 'm' | 'mi'>('km');
  const [idVal, setIdVal] = useState('12');
  const [idUnit, setIdUnit] = useState<'in' | 'mm'>('in');

  const lenM = lenUnit === 'km' ? Number(len) * 1000 : lenUnit === 'mi' ? Number(len) * 1609.344 : Number(len);
  const idMm = idUnit === 'in' ? Number(idVal) * 25.4 : Number(idVal);
  const res = calcPipelineInternalVolume(lenM, idMm);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Pipe Length<input type="number" step="any" value={len} onChange={(e) => setLen(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Length Unit<select value={lenUnit} onChange={(e) => setLenUnit(e.target.value as 'km' | 'm' | 'mi')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="km">Kilometres</option><option value="m">Metres</option><option value="mi">Miles</option></select></label>
        <label>Internal Diameter<input type="number" step="any" value={idVal} onChange={(e) => setIdVal(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Diameter Unit<select value={idUnit} onChange={(e) => setIdUnit(e.target.value as 'in' | 'mm')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="in">Inches (in)</option><option value="mm">Millimetres (mm)</option></select></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Line Fill (bbl)</div><div className="text-xl font-bold">{res.volumeBbl} bbl</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Line Fill (m³)</div><div className="text-xl font-bold">{res.volumeM3} m³</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Line Fill (L)</div><div className="text-xl font-bold">{res.volumeLitres} L</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function PipelineRouteRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_og_pipelines"
      title="Pipeline Route Length Register"
      filenamePrefix="og-pipeline-routes"
      fields={[
        {key: 'segmentId', label: 'Segment ID', required: true, placeholder: 'PL-GATHER-03'},
        {key: 'startNode', label: 'Start Point', required: true, placeholder: 'Manifold M1'},
        {key: 'endNode', label: 'End Point', required: true, placeholder: 'Central Battery Tank Farm'},
        {key: 'lengthKm', label: 'Length (km)', type: 'number', required: true, defaultValue: 12.4},
        {key: 'materialSpec', label: 'Pipe Grade / Dia', placeholder: 'API 5L X52 · 10"'},
        {key: 'inspectionRef', label: 'Last ILI / Survey Ref', placeholder: 'ILI-2026-02'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Route Segments', value: items.length},
        {label: 'Total Network (km)', value: items.reduce((s, i) => s + Number(i.lengthKm || 0), 0).toFixed(2)},
      ]}
    />
  );
}

function PipelineInspectionRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_og_pipe_inspections"
      title="Pipeline Inspection Register"
      filenamePrefix="og-pipeline-inspections"
      fields={[
        {key: 'inspectionDate', label: 'Inspection Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'segmentId', label: 'Pipeline Segment', required: true, placeholder: 'PL-GATHER-03'},
        {key: 'inspectionRef', label: 'Inspection Report Ref', required: true, placeholder: 'INSP-UT-2026-19'},
        {key: 'findings', label: 'Findings & Corrosion Note', required: true, placeholder: 'Minor external coating blister at KP 4.2'},
        {key: 'defectSeverity', label: 'Defect Classification', type: 'select', options: ['No Defect / Clean', 'Minor — Monitor', 'Moderate — Scheduled Repair', 'Critical — Immediate Isolation']},
        {key: 'followUp', label: 'Follow-Up Action', placeholder: 'Re-coat & UT thickness check by Nov'},
      ]}
    />
  );
}

function OilGasMaintenancePlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_og_maintenance"
      title="Oil & Gas Equipment Maintenance Planner"
      filenamePrefix="og-equipment-maintenance"
      fields={[
        {key: 'assetId', label: 'Asset / Equipment ID', required: true, placeholder: 'COMP-GT-02'},
        {key: 'intervalHours', label: 'Service Interval (hrs)', type: 'number', defaultValue: 2000},
        {key: 'lastServiceDate', label: 'Last Service Date', type: 'date', defaultValue: todayYmd()},
        {key: 'downtimeHrs', label: 'Recorded Downtime (hrs)', type: 'number', defaultValue: 4.5},
        {key: 'outstandingWork', label: 'Outstanding Work / Spares', placeholder: 'Replace lube oil filters & seal kit'},
        {key: 'status', label: 'Status', type: 'select', options: ['Up to Date', 'Due Soon', 'Overdue', 'In Maintenance']},
      ]}
    />
  );
}

function DrillingDailyReportBuilder() {
  const {showToast} = useApp();
  const [wellId, setWellId] = useState('WELL-NB-014');
  const [reportDate, setReportDate] = useState(todayYmd());
  const [hours, setHours] = useState('24.0');
  const [depthM, setDepthM] = useState('2840');
  const [bhaRef, setBhaRef] = useState('Rig R-42 / 8.5" PDC BHA #4');
  const [opsSummary, setOpsSummary] = useState('00:00–14:00 Drill 8.5" hole from 2,710m to 2,840m MD.\n14:00–18:00 Circulate bottoms up & survey.\n18:00–24:00 POOH to casing shoe for bit inspection.');

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `DAILY DRILLING OPERATION REPORT — ${wellId}`,
      `Date: ${reportDate} | Operating Hours: ${hours} | Current Depth: ${depthM} m MD`,
      [
        {heading: 'Equipment & BHA Reference', lines: [bhaRef]},
        {heading: 'Chronological Operations & Notes', lines: opsSummary.split('\n')},
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `ddr-${wellId}-${reportDate}.pdf`);
    showToast('Daily drilling report PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Well ID<input value={wellId} onChange={(e) => setWellId(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Report Date<input type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Operating Hrs<input type="number" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Depth (m MD)<input type="number" value={depthM} onChange={(e) => setDepthM(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <label className="block">Rig / BHA / Equipment Ref<input value={bhaRef} onChange={(e) => setBhaRef(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="block">Activity Log & Operational Notes<textarea rows={4} value={opsSummary} onChange={(e) => setOpsSummary(e.target.value)} className="mt-1 w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <div className="flex gap-2">
          <button type="button" onClick={() => downloadBlob(buildHtmlDocumentBlob(`DDR ${wellId}`, `<h2>DDR: ${wellId} (${reportDate})</h2><p>${bhaRef} | ${hours}h | ${depthM}m</p><pre>${opsSummary}</pre>`), `ddr-${wellId}.html`)} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export HTML</button>
          <button type="button" onClick={exportPdf} className="px-3 py-2 rounded bg-blue-600 text-white font-semibold">Export DDR PDF</button>
        </div>
      </div>
    </div>
  );
}

function DrillingFluidVolumeTool() {
  const [holeIn, setHoleIn] = useState('8.5');
  const [lenFt, setLenFt] = useState('3500');
  const [pipeOd, setPipeOd] = useState('5.0');
  const [washout, setWashout] = useState('10');

  const res = calcDrillingFluidVolume({
    holeDiameterIn: Number(holeIn),
    sectionLengthFt: Number(lenFt),
    pipeOdIn: Number(pipeOd),
    washoutPercent: Number(washout),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Hole Diameter (in)<input type="number" step="0.1" value={holeIn} onChange={(e) => setHoleIn(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Section Length (ft)<input type="number" step="10" value={lenFt} onChange={(e) => setLenFt(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Drillpipe OD (in)<input type="number" step="0.1" value={pipeOd} onChange={(e) => setPipeOd(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Assumed Washout (%)<input type="number" value={washout} onChange={(e) => setWashout(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Open Hole Capacity</div><div className="text-xl font-bold">{res.openHoleBbl} bbl</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Annular Volume</div><div className="text-xl font-bold">{res.annulusBbl} bbl</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Annular (m³)</div><div className="text-xl font-bold">{res.annulusM3} m³</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function DrillingMudDensityTool() {
  const [val, setVal] = useState('10.5');
  const [unit, setUnit] = useState<'ppg' | 'lb/ft3' | 'SG' | 'kg/m3'>('ppg');
  const res = convertMudDensity(Number(val), unit);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
        <label>Original Mud Weight<input type="number" step="any" value={val} onChange={(e) => setVal(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label>Unit<select value={unit} onChange={(e) => setUnit(e.target.value as 'ppg' | 'lb/ft3' | 'SG' | 'kg/m3')} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="ppg">ppg (lb/US gal)</option><option value="lb/ft3">lb/ft³ (pcf)</option><option value="SG">Specific Gravity (SG)</option><option value="kg/m3">kg/m³</option></select></label>
      </div>
      {res && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>ppg</div><div className="text-lg font-bold">{res.ppg}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>lb/ft³</div><div className="text-lg font-bold">{res.lbFt3}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>SG</div><div className="text-lg font-bold">{res.sg}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>kg/m³</div><div className="text-lg font-bold">{res.kgM3}</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Gradient (psi/ft)</div><div className="text-lg font-bold">{res.gradientPsiPerFt}</div></div>
        </div>
      )}
    </div>
  );
}

function PetroleumStorageLossTool() {
  const [open, setOpen] = useState('12000');
  const [rcpt, setRcpt] = useState('4500');
  const [xfer, setXfer] = useState('6200');
  const [closeMeas, setCloseMeas] = useState('10265');

  const res = calcPetroleumStorageLoss(Number(open), Number(rcpt), Number(xfer), Number(closeMeas));

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Computes pure volumetric stock reconciliation variance (Book Closing − Physical Measured). Does NOT assume evaporation, meter drift, thermal contraction, or theft as a loss cause."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Opening Stock<input type="number" step="any" value={open} onChange={(e) => setOpen(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Receipts (+)<input type="number" step="any" value={rcpt} onChange={(e) => setRcpt(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Transfers / Issues (−)<input type="number" step="any" value={xfer} onChange={(e) => setXfer(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Measured Closing Stock<input type="number" step="any" value={closeMeas} onChange={(e) => setCloseMeas(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Expected Book Stock</div><div className="text-xl font-bold">{res.bookClosing}</div></div>
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3"><div>Recorded Variance (+ = Loss)</div><div className="text-xl font-bold">{res.difference}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Variance % of Supply</div><div className="text-xl font-bold">{res.differencePct}%</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function PetroleumDeliveryRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_og_deliveries"
      title="Petroleum Product Delivery Register"
      filenamePrefix="og-product-deliveries"
      fields={[
        {key: 'deliveryDate', label: 'Delivery Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'vehicleRef', label: 'Tanker / Barge Ref', required: true, placeholder: 'TRK-882 / MV-Harbour'},
        {key: 'supplier', label: 'Supplier', required: true, placeholder: 'Refinery Dispatch Co'},
        {key: 'product', label: 'Product Grade', required: true, placeholder: 'ULSD Diesel'},
        {key: 'quantityLitres', label: 'Quantity (L)', type: 'number', required: true, defaultValue: 32000},
        {key: 'destTank', label: 'Destination Tank', required: true, placeholder: 'TK-104'},
        {key: 'receiptRef', label: 'BOL / Receipt Ref', required: true, placeholder: 'BOL-2026-4410'},
      ]}
    />
  );
}

function ProductionCostAnalyser() {
  const [opex, setOpex] = useState('145000');
  const [workover, setWorkover] = useState('22000');
  const [transport, setTransport] = useState('18500');
  const [oilBbl, setOilBbl] = useState('8200');
  const [gasMcf, setGasMcf] = useState('12000');

  const totalCost = Math.max(0, Number(opex || 0)) + Math.max(0, Number(workover || 0)) + Math.max(0, Number(transport || 0));
  // Standard energy equivalent 1 boe = 6 Mcf gas
  const boe = Math.max(0, Number(oilBbl || 0)) + Math.max(0, Number(gasMcf || 0)) / 6;
  const costPerBoe = boe > 0 ? totalCost / boe : 0;
  const costPerBblOilOnly = Number(oilBbl) > 0 ? totalCost / Number(oilBbl) : 0;

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label>Field Lifting OPEX<input type="number" value={opex} onChange={(e) => setOpex(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Well Workover Cost<input type="number" value={workover} onChange={(e) => setWorkover(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Gathering / Transport<input type="number" value={transport} onChange={(e) => setTransport(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Oil Produced (bbl)<input type="number" value={oilBbl} onChange={(e) => setOilBbl(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Gas Produced (Mcf)<input type="number" value={gasMcf} onChange={(e) => setGasMcf(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Total Period OPEX</div><div className="text-xl font-bold">{totalCost.toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Total Output (BOE, 6:1)</div><div className="text-xl font-bold">{boe.toFixed(1)}</div></div>
        <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Cost / BOE</div><div className="text-xl font-bold">{costPerBoe.toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Cost / bbl (Oil only)</div><div className="text-xl font-bold">{costPerBblOilOnly.toFixed(2)}</div></div>
      </div>
    </div>
  );
}

const OG_SHORTCUTS = [
  {id: 'b20-1926-oil-and-gas-well-register', label: '1926 Well Register'},
  {id: 'b20-1927-well-production-data-register', label: '1927 Production Log'},
  {id: 'b20-1928-oil-production-rate-calculator', label: '1928 Oil Prod Rate'},
  {id: 'b20-1929-gas-production-rate-calculator', label: '1929 Gas Prod Rate'},
  {id: 'b20-1930-water-cut-calculator', label: '1930 Water Cut'},
  {id: 'b20-1931-gas-oil-ratio-calculator', label: '1931 Gas-Oil Ratio'},
  {id: 'b20-1932-oil-tank-capacity-calculator', label: '1932 Tank Capacity'},
  {id: 'b20-1933-petroleum-tank-inventory-register', label: '1933 Tank Inventory'},
  {id: 'b20-1934-oil-tank-volume-conversion-calculator', label: '1934 Tank Volumes'},
  {id: 'b20-1935-petroleum-density-and-specific-gravity-calculator', label: '1935 Density & SG'},
  {id: 'b20-1936-api-gravity-calculator', label: '1936 API Gravity'},
  {id: 'b20-1937-petroleum-viscosity-unit-converter', label: '1937 Viscosity Units'},
  {id: 'b20-1938-pipeline-flow-rate-calculator', label: '1938 Pipe Flow Rate'},
  {id: 'b20-1939-pipeline-pressure-drop-estimator', label: '1939 Pressure Drop'},
  {id: 'b20-1940-pipeline-volume-and-capacity-calculator', label: '1940 Line Fill Vol'},
  {id: 'b20-1941-pipeline-route-length-register', label: '1941 Pipe Routes'},
  {id: 'b20-1942-pipeline-inspection-register', label: '1942 Pipe Inspections'},
  {id: 'b20-1943-oil-and-gas-equipment-maintenance-planner', label: '1943 Equipment Maint'},
  {id: 'b20-1944-drilling-operation-daily-report-builder', label: '1944 Daily Drill Rpt'},
  {id: 'b20-1945-drilling-fluid-volume-calculator', label: '1945 Mud Volume'},
  {id: 'b20-1946-drilling-mud-density-converter', label: '1946 Mud Density'},
  {id: 'b20-1947-petroleum-storage-loss-calculator', label: '1947 Storage Loss'},
  {id: 'b20-1948-petroleum-product-delivery-register', label: '1948 Deliveries'},
  {id: 'b20-1949-oil-and-gas-production-cost-analyser', label: '1949 Lifting Costs'},
];

function OilGasDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: wells} = useLocalKindStore<{id: string; kind: string}>('business', 'b20_og_wells');
  const {items: tanks} = useLocalKindStore<{id: string; kind: string; currentBbl: number}>('business', 'b20_og_tanks');
  const {items: pipes} = useLocalKindStore<{id: string; kind: string; lengthKm: number}>('business', 'b20_og_pipelines');
  const {items: deliveries} = useLocalKindStore<{id: string; kind: string}>('business', 'b20_og_deliveries');

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Registered Wells</div><div className="text-2xl font-bold">{wells.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Tank Stock (bbl)</div><div className="text-2xl font-bold">{tanks.reduce((s, t) => s + Number(t.currentBbl || 0), 0).toFixed(0)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Pipeline Network</div><div className="text-2xl font-bold">{pipes.reduce((s, p) => s + Number(p.lengthKm || 0), 0).toFixed(1)} km</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Logged Deliveries</div><div className="text-2xl font-bold">{deliveries.length}</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold text-sm">Suite 77 Oil & Gas Modules (1926–1949)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {OG_SHORTCUTS.map((s) => (
            <button key={s.id} type="button" onClick={() => onOpenTool?.(s.id)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left font-medium hover:border-blue-500">
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
