import React, {useEffect, useMemo, useState} from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import {buildCsv, createSharedReminderB14, escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {calcReagentDilution, calcReagentMassPrep, type VolUnit} from './batch20LimsEngines';

const LIMS_NOTICE =
  'Laboratory administrative & analytical preparation aid ONLY — does NOT replace certified LIMS, diagnostic medical devices, calibrated instruments, or regulated professional laboratory judgement.';

export function renderBatch20LimsPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b20-1901') return <SampleAccessionManager />;
  if (key === 'b20-1902') return <SampleBarcodeGenerator />;
  if (key === 'b20-1903') return <SampleTrackingWorkspace />;
  if (key === 'b20-1904') return <TestRequestManager />;
  if (key === 'b20-1905') return <TestCatalogueManager />;
  if (key === 'b20-1906') return <TestAssignmentPlanner />;
  if (key === 'b20-1907') return <SpecimenPreparationRegister />;
  if (key === 'b20-1908') return <ReagentPreparationCalculator />;
  if (key === 'b20-1909') return <ReagentInventoryManager />;
  if (key === 'b20-1910') return <ChemicalSafetyRegister />;
  if (key === 'b20-1911') return <InstrumentUsageLog />;
  if (key === 'b20-1912') return <InstrumentCalibrationPlanner />;
  if (key === 'b20-1913') return <QualityControlSampleRegister />;
  return null;
}

function SampleAccessionManager() {
  return (
    <B15PrivacyPinGate
      configKey="b20_lims_accession_pin"
      label="Laboratory Sample Accession Manager"
      notice="Protected locally with an optional privacy PIN for specimen and source confidentiality."
    >
      <GenericCrudRegister
        store="business"
        kind="b20_lab_accession"
        title="Laboratory Sample Accession Manager"
        filenamePrefix="lab-accessions"
        notice={LIMS_NOTICE}
        noticeTone="blue"
        fields={[
          {key: 'accessionNo', label: 'Accession Number', required: true, placeholder: 'ACC-2026-0041'},
          {key: 'sampleType', label: 'Sample Type / Matrix', type: 'select', options: ['Whole Blood / Serum', 'Urine / Swab', 'Water / Effluent', 'Soil / Sediment', 'Food / Feed', 'Chemical / Raw Material', 'Other Specimen']},
          {key: 'sourceRef', label: 'Source / Submitter Ref', required: true, placeholder: 'Ward B / Site S-04', maskDisplay: true},
          {key: 'collectionDate', label: 'Collection Date', type: 'date', defaultValue: todayYmd()},
          {key: 'receiptDate', label: 'Receipt Date', type: 'date', defaultValue: todayYmd()},
          {key: 'requestedTests', label: 'Requested Tests', required: true, placeholder: 'pH, Conductivity, Total Solids'},
          {key: 'status', label: 'Accession Status', type: 'select', options: ['Received', 'In Preparation', 'In Testing', 'QC Hold', 'Reported', 'Archived / Disposed']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const acc = String(draft.accessionNo || '').trim().toUpperCase();
          if (existing.some((x) => String(x.accessionNo || '').trim().toUpperCase() === acc)) {
            return `Accession number "${acc}" already exists.`;
          }
          if (String(draft.receiptDate || '') < String(draft.collectionDate || '')) {
            return 'Receipt date cannot be earlier than collection date.';
          }
          return null;
        }}
        summaryMetrics={(items) => [
          {label: 'Total Accessions', value: items.length},
          {label: 'Active In Lab', value: items.filter((i) => !['Reported', 'Archived / Disposed'].includes(String(i.status))).length},
          {label: 'Reported', value: items.filter((i) => i.status === 'Reported').length},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function SampleBarcodeGenerator() {
  const {showToast} = useApp();
  const [accessionNo, setAccessionNo] = useState('ACC-2026-0041');
  const [sampleRef, setSampleRef] = useState('Water Effluent — Intake A');
  const [collectionDate, setCollectionDate] = useState(todayYmd());
  const [widthMm, setWidthMm] = useState(50);
  const [heightMm, setHeightMm] = useState(25);
  const [barcodeSvg, setBarcodeSvg] = useState('');
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    const val = accessionNo.trim() || 'ACC-SAMPLE';
    QRCode.toDataURL(`${val} | ${sampleRef} | ${collectionDate}`, {margin: 1, width: 120})
      .then((url) => setQrUrl(url))
      .catch(() => setQrUrl(''));
    try {
      if (typeof document !== 'undefined') {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        JsBarcode(svg, val, {format: 'CODE128', displayValue: true, height: 40, margin: 2});
        setBarcodeSvg(svg.outerHTML);
      }
    } catch {
      setBarcodeSvg('');
    }
  }, [accessionNo, sampleRef, collectionDate]);

  const exportHtml = () => {
    const html = `<div style="width:${widthMm}mm;min-height:${heightMm}mm;border:1.5px solid #0f172a;padding:6px;font-family:sans-serif;display:flex;flex-direction:column;justify-content:space-between">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">
        <div style="font-size:10px;line-height:1.25">
          <div style="font-weight:800;font-size:12px">${escHtml(accessionNo)}</div>
          <div>${escHtml(sampleRef)}</div>
          <div>Date: ${escHtml(collectionDate)}</div>
        </div>
        ${qrUrl ? `<img src="${qrUrl}" width="44" height="44" alt="QR"/>` : ''}
      </div>
      <div style="text-align:center;margin-top:4px">${barcodeSvg}</div>
    </div>`;
    downloadBlob(buildHtmlDocumentBlob(`Specimen Label ${accessionNo}`, html), `specimen-label-${accessionNo}.html`);
    showToast('Specimen label HTML exported.', 'success');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `SPECIMEN BARCODE LABEL — ${accessionNo}`,
      `Label Dimensions: ${widthMm} × ${heightMm} mm`,
      [
        {
          heading: 'Sample Identification',
          lines: [
            `Accession Number (Code128 / QR): ${accessionNo}`,
            `Sample Reference: ${sampleRef}`,
            `Collection Date: ${collectionDate}`,
          ],
        },
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `specimen-label-${accessionNo}.pdf`);
    showToast('Specimen label PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Generates Code128 and QR specimen labels locally for thermal/sheet printing. Verify barcode scan readability after printing." tone="blue" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <label className="block font-semibold">Accession Number<input value={accessionNo} onChange={(e) => setAccessionNo(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="block font-semibold">Sample Reference / Matrix<input value={sampleRef} onChange={(e) => setSampleRef(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="grid grid-cols-3 gap-2">
            <label className="font-semibold">Date<input type="date" value={collectionDate} onChange={(e) => setCollectionDate(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label className="font-semibold">Width (mm)<input type="number" min={25} max={120} value={widthMm} onChange={(e) => setWidthMm(Number(e.target.value || 50))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label className="font-semibold">Height (mm)<input type="number" min={15} max={80} value={heightMm} onChange={(e) => setHeightMm(Number(e.target.value || 25))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="button" onClick={exportHtml} className="px-3 py-2 rounded bg-blue-600 text-white font-semibold">Export Printable HTML ({widthMm}×{heightMm}mm)</button>
            <button type="button" onClick={exportPdf} className="px-3 py-2 rounded bg-slate-800 text-white font-semibold">Export PDF</button>
          </div>
        </div>
        <div className="rounded-xl border-2 border-slate-900 dark:border-slate-300 bg-white text-slate-900 p-4 space-y-2 max-w-md">
          <div className="flex justify-between items-start gap-2">
            <div>
              <div className="text-sm font-extrabold font-mono">{accessionNo}</div>
              <div className="text-xs font-medium">{sampleRef}</div>
              <div className="text-[11px] text-slate-600">{collectionDate} · {widthMm}×{heightMm} mm</div>
            </div>
            {qrUrl && <img src={qrUrl} alt="Specimen QR" className="w-16 h-16 border border-slate-200" />}
          </div>
          {barcodeSvg && <img alt="Code128 Barcode" className="w-full max-h-16 object-contain" src={`data:image/svg+xml;utf8,${encodeURIComponent(barcodeSvg)}`} />}
        </div>
      </div>
    </div>
  );
}

function SampleTrackingWorkspace() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_custody"
      title="Laboratory Sample Tracking Workspace"
      filenamePrefix="lab-sample-tracking"
      notice="Tracks custody handoffs from Collection through Disposal with responsible-person timestamps."
      noticeTone="blue"
      fields={[
        {key: 'accessionNo', label: 'Accession #', required: true, placeholder: 'ACC-2026-0041'},
        {key: 'stage', label: 'Lifecycle Stage', type: 'select', options: ['Collection', 'Reception', 'Preparation', 'Testing', 'Storage', 'Disposal']},
        {key: 'eventDate', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'eventTime', label: 'Time', type: 'time', required: true, defaultValue: '09:30'},
        {key: 'responsiblePerson', label: 'Responsible Person', required: true, placeholder: 'Tech A. Patel'},
        {key: 'locationNote', label: 'Bench / Rack / Location', placeholder: 'Reception Bay 2'},
      ]}
    />
  );
}

function TestRequestManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_requests"
      title="Laboratory Test Request Manager"
      filenamePrefix="lab-test-requests"
      fields={[
        {key: 'requestId', label: 'Request #', required: true, placeholder: 'TR-2026-209'},
        {key: 'accessionNo', label: 'Sample Accession #', required: true, placeholder: 'ACC-2026-0041'},
        {key: 'requestedProcedures', label: 'Requested Procedures', required: true, placeholder: 'EPA-150.1 pH, Gravimetric TSS'},
        {key: 'priority', label: 'Priority', type: 'select', options: ['STAT / Urgent', 'High', 'Routine']},
        {key: 'department', label: 'Requesting Department', placeholder: 'Environmental Ops'},
        {key: 'status', label: 'Processing Status', type: 'select', options: ['Queued', 'Assigned', 'In Progress', 'Completed', 'Cancelled']},
      ]}
    />
  );
}

function TestCatalogueManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_catalogue"
      title="Laboratory Test Catalogue Manager"
      filenamePrefix="lab-test-catalogue"
      fields={[
        {key: 'testCode', label: 'Test Code', required: true, placeholder: 'CHEM-PH-01'},
        {key: 'testName', label: 'Procedure / Test Name', required: true, placeholder: 'Potentiometric pH Measurement'},
        {key: 'sampleReq', label: 'Sample Requirements', required: true, placeholder: '50 mL HDPE bottle, 4°C'},
        {key: 'unit', label: 'Reporting Unit', placeholder: 'pH units'},
        {key: 'refInfo', label: 'Reference / Method Basis', placeholder: 'ISO 10523:2008'},
        {key: 'version', label: 'SOP Version', defaultValue: 'v2.1'},
      ]}
    />
  );
}

function TestAssignmentPlanner() {
  const {items} = useLocalKindStore<{id: string; kind: string; operator: string; status: string}>('business', 'b20_lab_assignments');
  const active = items.filter((i) => i.status !== 'Completed');
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_assignments"
      title="Laboratory Test Assignment Planner"
      filenamePrefix="lab-assignments"
      fields={[
        {key: 'requestId', label: 'Test Request #', required: true, placeholder: 'TR-2026-209'},
        {key: 'instrument', label: 'Instrument / Workstation', required: true, placeholder: 'Bench Metrohm pH-02'},
        {key: 'operator', label: 'Authorised Personnel', required: true, placeholder: 'Analyst K. Gomez'},
        {key: 'scheduledDate', label: 'Scheduled Date', type: 'date', defaultValue: todayYmd()},
        {key: 'workloadUnits', label: 'Est. Effort (hrs)', type: 'number', defaultValue: 1.5},
        {key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Running', 'Completed', 'Reassigned']},
      ]}
      summaryMetrics={() => [
        {label: 'Total Assignments', value: items.length},
        {label: 'Open Workload Items', value: active.length},
      ]}
    />
  );
}

function SpecimenPreparationRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_prep"
      title="Laboratory Specimen Preparation Register"
      filenamePrefix="lab-specimen-prep"
      fields={[
        {key: 'accessionNo', label: 'Sample Accession #', required: true, placeholder: 'ACC-2026-0041'},
        {key: 'prepMethod', label: 'Preparation Procedure', required: true, placeholder: '0.45 µm Vacuum Filtration'},
        {key: 'reagentsUsed', label: 'Reagents & Lots', placeholder: 'HNO3 TraceMetal Lot #TM-88'},
        {key: 'equipmentRef', label: 'Equipment Ref', placeholder: 'Centrifuge C-04 / Balance B-01'},
        {key: 'prepDate', label: 'Prep Date', type: 'date', defaultValue: todayYmd()},
        {key: 'qtyVolume', label: 'Final Volume / Weight', required: true, placeholder: '25 mL'},
        {key: 'preparedBy', label: 'Prepared By', required: true, placeholder: 'A. Patel'},
      ]}
    />
  );
}

function ReagentPreparationCalculator() {
  const [mode, setMode] = useState<'solid' | 'dilution'>('solid');
  const [targetConc, setTargetConc] = useState('100');
  const [targetUnit, setTargetUnit] = useState<'M' | 'mM' | 'uM'>('mM');
  const [stockConc, setStockConc] = useState('1');
  const [stockUnit, setStockUnit] = useState<'M' | 'mM' | 'uM'>('M');
  const [finalVol, setFinalVol] = useState('250');
  const [volUnit, setVolUnit] = useState<VolUnit>('mL');
  const [mw, setMw] = useState('58.44');

  const solidRes = useMemo(
    () =>
      calcReagentMassPrep({
        targetConc: Number(targetConc || 0),
        targetConcUnit: targetUnit,
        finalVolume: Number(finalVol || 0),
        volumeUnit: volUnit,
        molecularWeightGPerMol: Number(mw || 0),
      }),
    [targetConc, targetUnit, finalVol, volUnit, mw]
  );

  const dilRes = useMemo(
    () =>
      calcReagentDilution({
        stockConc: Number(stockConc || 0),
        stockUnit,
        targetConc: Number(targetConc || 0),
        targetUnit,
        finalVolume: Number(finalVol || 0),
        volumeUnit: volUnit,
      }),
    [stockConc, stockUnit, targetConc, targetUnit, finalVol, volUnit]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Displays formula assumptions and exact decimal arithmetic. Verify all chemical compatibility and personal protective controls per official SDS before mixing." tone="amber" />
      <div className="flex gap-2">
        <button type="button" onClick={() => setMode('solid')} className={`px-3 py-1.5 rounded-lg font-semibold ${mode === 'solid' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>From Solid (MW)</button>
        <button type="button" onClick={() => setMode('dilution')} className={`px-3 py-1.5 rounded-lg font-semibold ${mode === 'dilution' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>From Stock Solution (C₁V₁=C₂V₂)</button>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Target Conc<input type="number" step="any" value={targetConc} onChange={(e) => setTargetConc(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Target Unit<select value={targetUnit} onChange={(e) => setTargetUnit(e.target.value as 'M' | 'mM' | 'uM')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="M">M</option><option value="mM">mM</option><option value="uM">µM</option></select></label>
        <label>Final Volume<input type="number" step="any" value={finalVol} onChange={(e) => setFinalVol(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Volume Unit<select value={volUnit} onChange={(e) => setVolUnit(e.target.value as VolUnit)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="L">L</option><option value="mL">mL</option><option value="uL">µL</option></select></label>
        {mode === 'solid' ? (
          <label className="sm:col-span-2">Molecular Weight (g/mol)<input type="number" step="any" value={mw} onChange={(e) => setMw(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        ) : (
          <>
            <label>Stock Conc<input type="number" step="any" value={stockConc} onChange={(e) => setStockConc(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Stock Unit<select value={stockUnit} onChange={(e) => setStockUnit(e.target.value as 'M' | 'mM' | 'uM')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="M">M</option><option value="mM">mM</option><option value="uM">µM</option></select></label>
          </>
        )}
      </div>

      {mode === 'solid' ? (
        solidRes.valid ? (
          <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4 space-y-1">
            <div className="text-lg font-bold font-mono">Weigh {solidRes.massGrams} g ({solidRes.massMilligrams} mg) · {solidRes.moles} mol</div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">Formula: {solidRes.formulaSummary} · Assumption: 100% anhydrous assay purity; make up to mark in calibrated volumetric flask.</div>
          </div>
        ) : (
          <div className="text-rose-600 font-semibold">{solidRes.error}</div>
        )
      ) : dilRes.valid ? (
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4 space-y-1">
          <div className="text-lg font-bold font-mono">Add {dilRes.stockVolume} {dilRes.volumeUnit} Stock + {dilRes.diluentVolume} {dilRes.volumeUnit} Diluent (DF = {dilRes.dilutionFactor}×)</div>
          <div className="text-[11px] text-slate-600 dark:text-slate-300">Formula: {dilRes.formulaSummary} · Assumption: ideal additive volumes.</div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{dilRes.error}</div>
      )}
    </div>
  );
}

function ReagentInventoryManager() {
  const today = todayYmd();
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_reagents"
      title="Laboratory Reagent Inventory Manager"
      filenamePrefix="lab-reagent-inventory"
      fields={[
        {key: 'reagentName', label: 'Reagent Name', required: true, placeholder: 'Sodium Chloride (ACS Grade)'},
        {key: 'manufacturer', label: 'Manufacturer', placeholder: 'Merck / Sigma'},
        {key: 'lotNumber', label: 'Lot / Batch #', required: true, placeholder: 'LOT-99412A'},
        {key: 'quantity', label: 'Qty & Unit', required: true, placeholder: '500 g'},
        {key: 'storageCond', label: 'Storage Condition', type: 'select', options: ['Ambient 15–25°C', 'Refrigerated 2–8°C', 'Freezer -20°C', 'Flammable Cabinet', 'Acid Cabinet']},
        {key: 'receiptDate', label: 'Receipt Date', type: 'date', defaultValue: today},
        {key: 'expiryDate', label: 'Expiry Date', type: 'date', required: true, defaultValue: today},
      ]}
      extraBadges={(it) => {
        const exp = String(it.expiryDate || '');
        if (!exp) return null;
        return exp < today ? (
          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">Expired</span>
        ) : (
          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">Valid</span>
        );
      }}
    />
  );
}

function ChemicalSafetyRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_safety"
      title="Laboratory Chemical Safety Reference Register"
      filenamePrefix="lab-chemical-safety"
      notice="Organises ONLY user-supplied safety data sheet (SDS) information and hazard classifications. NEVER generates or invents unverified hazard ratings."
      noticeTone="amber"
      fields={[
        {key: 'chemicalName', label: 'Chemical Name / CAS', required: true, placeholder: 'Hydrochloric Acid (CAS 7647-01-0)'},
        {key: 'sdsRef', label: 'Official SDS Reference # & Date', required: true, placeholder: 'SDS-HCL-2025-Rev4'},
        {key: 'hazardClass', label: 'User-Verified Hazard Class', required: true, placeholder: 'Corrosive / Eye Damage Cat 1 (per SDS Sec 2)'},
        {key: 'storageNotes', label: 'Storage & Incompatibility Notes', required: true, placeholder: 'Acid cabinet; segregate from bases & cyanides'},
        {key: 'ppeNote', label: 'Required PPE (from SDS)', placeholder: 'Fume hood, nitrile gloves, splash goggles'},
      ]}
    />
  );
}

function InstrumentUsageLog() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_inst_usage"
      title="Laboratory Instrument Usage Log"
      filenamePrefix="lab-instrument-usage"
      fields={[
        {key: 'instrumentId', label: 'Instrument ID', required: true, placeholder: 'HPLC-02'},
        {key: 'operator', label: 'Operator', required: true, placeholder: 'K. Gomez'},
        {key: 'startDt', label: 'Start Date & Time', required: true, placeholder: `${todayYmd()} 08:30`},
        {key: 'endDt', label: 'End Date & Time', required: true, placeholder: `${todayYmd()} 12:15`},
        {key: 'sampleRefs', label: 'Sample Accessions', placeholder: 'ACC-0041..0045'},
        {key: 'condition', label: 'Equipment Condition', type: 'select', options: ['Normal / Operational', 'Baseline Drift Noted', 'Maintenance Required', 'Out of Service']},
        {key: 'notes', label: 'Operating Notes', type: 'textarea', hideInTable: true},
      ]}
    />
  );
}

function InstrumentCalibrationPlanner() {
  const {showToast} = useApp();
  const [remTitle, setRemTitle] = useState('Calibration Due — Analytical Balance BAL-01');
  const [remDate, setRemDate] = useState(todayYmd());

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center text-xs">
        <input value={remTitle} onChange={(e) => setRemTitle(e.target.value)} className="flex-1 min-w-48 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input type="date" value={remDate} onChange={(e) => setRemDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button
          type="button"
          onClick={async () => {
            await createSharedReminderB14({title: remTitle, description: 'Laboratory Instrument Calibration Reminder', date: remDate});
            showToast('Calibration reminder added to Shared Reminder Center.', 'success');
          }}
          className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold"
        >
          Sync Due Reminder
        </button>
      </div>
      <GenericCrudRegister
        store="business"
        kind="b20_lab_calibration"
        title="Laboratory Instrument Calibration Planner"
        filenamePrefix="lab-calibration-schedule"
        notice="Planning & record tracker ONLY — scheduling a calibration or reminder here does NOT constitute physical or accredited instrument calibration."
        fields={[
          {key: 'instrumentId', label: 'Instrument ID', required: true, placeholder: 'BAL-01'},
          {key: 'calibrationDate', label: 'Last Calibration', type: 'date', defaultValue: todayYmd()},
          {key: 'dueDate', label: 'Next Due Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'certRef', label: 'Calibration Cert Ref', required: true, placeholder: 'CAL-ISO17025-8821'},
          {key: 'result', label: 'Verification Result', type: 'select', options: ['Pass Within Tolerance', 'Adjusted & Passed', 'Out of Tolerance — Quarantined']},
          {key: 'followUp', label: 'Follow-Up Action', placeholder: 'Verify 100g E2 weight weekly'},
        ]}
      />
    </div>
  );
}

function QualityControlSampleRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_qc_samples"
      title="Laboratory Quality Control Sample Register"
      filenamePrefix="lab-qc-samples"
      fields={[
        {key: 'controlId', label: 'QC Control ID', required: true, placeholder: 'QC-GLU-L2'},
        {key: 'controlType', label: 'Control Type', type: 'select', options: ['Blank', 'Low Level CRM', 'Mid Level CRM', 'High Level CRM', 'Duplicate Check']},
        {key: 'batchLot', label: 'Control Batch / Lot', required: true, placeholder: 'QC-8820'},
        {key: 'measuredVal', label: 'Measured Result', type: 'number', required: true, defaultValue: 100.4},
        {key: 'minAccept', label: 'Lower Limit (≥)', type: 'number', required: true, defaultValue: 95},
        {key: 'maxAccept', label: 'Upper Limit (≤)', type: 'number', required: true, defaultValue: 105},
        {key: 'reviewStatus', label: 'Review Status', type: 'select', options: ['Accepted', 'Pending Review', 'Rejected / Rerun']},
      ]}
      extraBadges={(it) => {
        const v = Number(it.measuredVal || 0);
        const lo = Number(it.minAccept || 0);
        const hi = Number(it.maxAccept || 0);
        const ok = v >= lo && v <= hi;
        return (
          <span className={`px-2 py-0.5 rounded font-bold ${ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
            {ok ? 'In Spec' : 'Out of Spec'}
          </span>
        );
      }}
      validateBeforeSave={(draft) => {
        if (Number(draft.minAccept || 0) >= Number(draft.maxAccept || 0)) {
          return 'Lower Limit must be strictly less than Upper Limit.';
        }
        return null;
      }}
    />
  );
}
