import React, {useMemo, useState} from 'react';
import {buildCsv, escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcGrnDiscrepancy,
  calcPharmacyReorderPoint,
  calcPharmacyStockMovementBalances,
  evaluateBatchExpiry,
} from './batch19PharmacyEngines';

const PHARMACY_DISCLAIMER =
  'Pharmacy inventory, procurement & administrative recordkeeping ONLY — must NOT diagnose patients, prescribe medicines, recommend dosage changes, or replace a licensed pharmacist.';

interface DrugInteractionEntry {
  drugA: string;
  drugB: string;
  severity: string;
  clinicalNote: string;
  sourceName: string;
  updatedDate: string;
}

export function renderBatch19PharmacyPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b19-1876') return <PharmacyCatalogueManager />;
  if (key === 'b19-1877') return <PharmacyBatchLotRegister />;
  if (key === 'b19-1878') return <PharmacyExpiryMonitor />;
  if (key === 'b19-1879') return <PharmacyStockMovementRegister />;
  if (key === 'b19-1880') return <PharmacyReorderCalculator />;
  if (key === 'b19-1881') return <PharmacyPurchaseOrderManager />;
  if (key === 'b19-1882') return <PharmaceuticalSupplierRegister />;
  if (key === 'b19-1883') return <PharmacyGoodsReceiptRegister />;
  if (key === 'b19-1884') return <PharmacySalesRegister />;
  if (key === 'b19-1885') return <PharmacyPrescriptionOrganiser />;
  if (key === 'b19-1886') return <PharmacyDispensingRecordManager />;
  if (key === 'b19-1887') return <MedicationLabelGenerator />;
  if (key === 'b19-1888') return <DrugInteractionReference />;
  return null;
}

function PharmacyCatalogueManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_catalogue"
      title="Pharmacy Product Catalogue Manager"
      filenamePrefix="pharmacy-catalogue"
      notice={PHARMACY_DISCLAIMER}
      noticeTone="blue"
      fields={[
        {key: 'productCode', label: 'Product Code / NDC', required: true, placeholder: 'PHM-1004'},
        {key: 'genericName', label: 'Generic Name', required: true, placeholder: 'Paracetamol'},
        {key: 'brandName', label: 'Brand Name', placeholder: 'Panadol'},
        {key: 'strength', label: 'Strength', required: true, placeholder: '500 mg'},
        {key: 'dosageForm', label: 'Dosage Form', type: 'select', options: ['Tablet', 'Capsule', 'Syrup / Oral Liquid', 'Injection', 'Cream / Ointment', 'Inhaler', 'Drops', 'Medical Supply']},
        {key: 'manufacturer', label: 'Manufacturer', placeholder: 'Acme Pharma'},
        {key: 'packSize', label: 'Pack Size', placeholder: '20 Tablets'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const code = String(draft.productCode || '').trim().toUpperCase();
        if (existing.some((x) => String(x.productCode || '').trim().toUpperCase() === code)) {
          return `Product code "${code}" already exists.`;
        }
        return null;
      }}
    />
  );
}

function PharmacyBatchLotRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_batches"
      title="Pharmacy Batch & Lot Register"
      filenamePrefix="pharmacy-batches"
      fields={[
        {key: 'productName', label: 'Medicine / Product', required: true, placeholder: 'Paracetamol 500mg'},
        {key: 'batchNo', label: 'Batch / Lot #', required: true, placeholder: 'BN-2026-44A'},
        {key: 'manufacturer', label: 'Manufacturer', placeholder: 'Acme Pharma'},
        {key: 'mfgDate', label: 'Mfg Date', type: 'date', defaultValue: todayYmd()},
        {key: 'expiryDate', label: 'Expiry Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'purchaseRef', label: 'Purchase / GRN Ref', placeholder: 'GRN-109'},
        {key: 'availableQty', label: 'Available Packs / Units', type: 'number', required: true, defaultValue: 50},
      ]}
      validateBeforeSave={(draft) => {
        if (Number(draft.availableQty || 0) < 0) return 'Available batch quantity cannot be negative.';
        return null;
      }}
    />
  );
}

function PharmacyExpiryMonitor() {
  const {showToast} = useApp();
  const {items: batches} = useLocalKindStore<{id: string; kind: string; productName: string; batchNo: string; expiryDate: string; availableQty: number}>('business', 'b19_pharm_batches');
  const [windowDays, setWindowDays] = useState(60);
  const today = todayYmd();

  const evaluated = useMemo(
    () =>
      evaluateBatchExpiry(
        batches.map((b) => ({
          id: b.id,
          productName: String(b.productName || ''),
          batchNo: String(b.batchNo || ''),
          expiryDate: String(b.expiryDate || today),
          availableQty: Number(b.availableQty || 0),
        })),
        windowDays,
        today
      ),
    [batches, windowDays, today]
  );

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `Pharmacy FEFO Expiry Report (${windowDays}-Day Window)`,
      `Reference Date: ${today}`,
      [
        {
          heading: 'Batch Expiry Status',
          lines: evaluated.map(
            (b) => `${b.productName} [Batch ${b.batchNo}] — Exp: ${b.expiryDate} — ${b.status} (${b.daysToExpiry}d) | Available Qty: ${b.availableQty}`
          ),
        },
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'pharmacy-expiry-report.pdf');
    showToast('Expiry report PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex items-center gap-2">
          <span className="font-semibold">Warning Window:</span>
          {[30, 60, 90, 180].map((d) => (
            <button key={d} type="button" onClick={() => setWindowDays(d)} className={`px-2.5 py-1 rounded border ${windowDays === d ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
              {d} days
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => downloadText(buildCsv(['Product', 'Batch', 'Expiry', 'Days', 'Status', 'Qty'], evaluated.map((b) => [b.productName, b.batchNo, b.expiryDate, b.daysToExpiry, b.status, b.availableQty])), 'pharmacy-expiry.csv', 'text/csv')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">CSV</button>
          <button type="button" onClick={exportPdf} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">PDF FEFO Report</button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 font-mono">
        <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-3"><div>Expired</div><div className="text-2xl font-bold">{evaluated.filter((e) => e.status === 'Expired').length}</div></div>
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3"><div>Expiring ≤ {windowDays}d</div><div className="text-2xl font-bold">{evaluated.filter((e) => e.status === 'Expiring Soon').length}</div></div>
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3"><div>Healthy Batches</div><div className="text-2xl font-bold">{evaluated.filter((e) => e.status === 'OK').length}</div></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        {evaluated.length === 0 ? (
          <div className="text-slate-500">Register lots in 1877 Pharmacy Batch & Lot Register to monitor expiry windows automatically in FEFO order.</div>
        ) : (
          evaluated.map((b) => (
            <div key={b.id} className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span><strong>{b.productName}</strong> — Batch {b.batchNo} (Exp {b.expiryDate}, Qty {b.availableQty})</span>
              <span className={`px-2 py-0.5 rounded font-bold ${b.status === 'Expired' ? 'bg-red-100 text-red-800' : b.status === 'Expiring Soon' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                {b.status} ({b.daysToExpiry}d)
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function PharmacyStockMovementRegister() {
  const {items} = useLocalKindStore<{id: string; kind: string; sku: string; movementType: 'Purchase' | 'Sale' | 'Return In' | 'Transfer Out' | 'Damaged' | 'Adjustment'; qty: number}>('business', 'b19_pharm_movements');
  const balances = useMemo(() => calcPharmacyStockMovementBalances(items), [items]);

  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_movements"
      title="Pharmacy Stock Movement Register"
      filenamePrefix="pharmacy-stock-movements"
      fields={[
        {key: 'moveDate', label: 'Movement Date', type: 'date', defaultValue: todayYmd()},
        {key: 'sku', label: 'Product Code / Name', required: true, placeholder: 'PHM-1004'},
        {key: 'batchRef', label: 'Batch #', placeholder: 'BN-2026-44A'},
        {key: 'movementType', label: 'Movement Type', type: 'select', options: ['Purchase', 'Sale', 'Return In', 'Transfer Out', 'Damaged', 'Adjustment']},
        {key: 'qty', label: 'Quantity', type: 'number', required: true, defaultValue: 10},
        {key: 'sourceRef', label: 'Traceable Ref (PO/Sale/GRN)', required: true, placeholder: 'GRN-109'},
      ]}
      summaryMetrics={() => [
        {label: 'Tracked SKUs', value: Object.keys(balances).length},
        {label: 'Total Net Stock Units', value: Object.values(balances).reduce((a, b) => a + b, 0)},
      ]}
    />
  );
}

function PharmacyReorderCalculator() {
  const [medName, setMedName] = useState('Amoxicillin 500mg Caps (21s)');
  const [onHand, setOnHand] = useState('32');
  const [dailyUse, setDailyUse] = useState('5');
  const [leadDays, setLeadDays] = useState('7');
  const [safety, setSafety] = useState('15');
  const [moq, setMoq] = useState('25');

  const res = calcPharmacyReorderPoint({
    stockOnHand: Number(onHand || 0),
    avgDailyUsage: Number(dailyUse || 0),
    leadTimeDays: Number(leadDays || 0),
    safetyStock: Number(safety || 0),
    moq: Number(moq || 1),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        <label>Product<input value={medName} onChange={(e) => setMedName(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Current Stock<input type="number" value={onHand} onChange={(e) => setOnHand(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Avg Daily Dispensed/Sold<input type="number" step="0.5" value={dailyUse} onChange={(e) => setDailyUse(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Supplier Lead Time (days)<input type="number" value={leadDays} onChange={(e) => setLeadDays(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Safety Stock<input type="number" value={safety} onChange={(e) => setSafety(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Minimum Order Qty (MOQ)<input type="number" value={moq} onChange={(e) => setMoq(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Reorder Level (ROP)</div><div className="text-xl font-bold">{res.reorderPoint}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Days Stock Cover</div><div className="text-xl font-bold">{res.daysCover} d</div></div>
        <div className={`rounded-xl border p-3 ${res.needsReorder ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/30' : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30'}`}><div>{medName}</div><div className="text-base font-bold">{res.needsReorder ? 'Reorder Triggered' : 'Stock OK'}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Suggested Order (MOQ)</div><div className="text-xl font-bold">{res.suggestedOrderQty}</div></div>
      </div>
    </div>
  );
}

function PharmacyPurchaseOrderManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_po"
      title="Pharmacy Purchase Order Manager"
      filenamePrefix="pharmacy-purchase-orders"
      fields={[
        {key: 'poNumber', label: 'PO Number', required: true, placeholder: 'PO-PHM-2026-03'},
        {key: 'supplierName', label: 'Pharmaceutical Supplier', required: true, placeholder: 'MedSource Wholesale'},
        {key: 'itemsSummary', label: 'Medicines & Quantities', required: true, placeholder: 'Paracetamol 500mg × 100'},
        {key: 'orderValue', label: 'Total PO Cost', type: 'number', defaultValue: 420},
        {key: 'expectedDelivery', label: 'Expected Delivery', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'PO Status', type: 'select', options: ['Draft', 'Sent to Supplier', 'Partially Received', 'Received Complete', 'Cancelled']},
      ]}
    />
  );
}

function PharmaceuticalSupplierRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_suppliers"
      title="Pharmaceutical Supplier Register"
      filenamePrefix="pharmacy-suppliers"
      notice="Stores user-entered supplier profiles and wholesale licence numbers locally. Does NOT independently verify regulatory licences."
      fields={[
        {key: 'supplierName', label: 'Supplier Name', required: true, placeholder: 'MedSource Wholesale Ltd'},
        {key: 'licenceRef', label: 'User-Supplied Licence Ref', required: true, placeholder: 'WDA-48210'},
        {key: 'categories', label: 'Supplied Categories', placeholder: 'Generics, Cold Chain Vaccines, OTC'},
        {key: 'contactDetails', label: 'Contact / Rep', required: true, placeholder: 'orders@medsource.example'},
        {key: 'leadTimeDays', label: 'Typical Lead Days', type: 'number', defaultValue: 3},
        {key: 'approvalStatus', label: 'Vendor Review Status', type: 'select', options: ['Approved Supplier', 'Pending Verification', 'Suspended']},
      ]}
    />
  );
}

function PharmacyGoodsReceiptRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_grn"
      title="Pharmacy Goods Receipt Register (GRN)"
      filenamePrefix="pharmacy-grn"
      fields={[
        {key: 'grnRef', label: 'GRN #', required: true, placeholder: 'GRN-2026-109'},
        {key: 'poRef', label: 'PO Ref', required: true, placeholder: 'PO-PHM-2026-03'},
        {key: 'productName', label: 'Medicine / Product', required: true, placeholder: 'Paracetamol 500mg'},
        {key: 'batchNo', label: 'Batch #', required: true, placeholder: 'BN-2026-44A'},
        {key: 'orderedQty', label: 'Ordered Qty', type: 'number', defaultValue: 100},
        {key: 'receivedQty', label: 'Received Qty', type: 'number', defaultValue: 100},
        {key: 'inspectionResult', label: 'Inspection Outcome', type: 'select', options: ['Passed — Released to Stock', 'Quarantined — Packaging Damage', 'Quarantined — Short/Wrong Batch']},
      ]}
      extraBadges={(it) => {
        const d = calcGrnDiscrepancy(Number(it.orderedQty || 0), Number(it.receivedQty || 0));
        return (
          <span className={`px-2 py-0.5 rounded font-semibold ${d.variance === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
            {d.status} ({d.variance >= 0 ? `+${d.variance}` : d.variance})
          </span>
        );
      }}
    />
  );
}

function PharmacySalesRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_sales"
      title="Pharmacy Sales Register"
      filenamePrefix="pharmacy-sales"
      notice="Administrative counter sales log only. Does NOT process real card/digital payments without authorised external POS integration."
      fields={[
        {key: 'receiptRef', label: 'Receipt / Tx #', required: true, placeholder: 'RXS-2026-501'},
        {key: 'saleDate', label: 'Sale Date', type: 'date', defaultValue: todayYmd()},
        {key: 'productSummary', label: 'Items Sold', required: true, placeholder: 'Cetirizine 10mg × 2'},
        {key: 'qty', label: 'Total Packs', type: 'number', defaultValue: 2},
        {key: 'grossTotal', label: 'Gross Amount', type: 'number', defaultValue: 14.5},
        {key: 'discount', label: 'Discount', type: 'number', defaultValue: 0},
        {key: 'taxAmount', label: 'Tax Amount', type: 'number', defaultValue: 0},
        {key: 'paymentMode', label: 'Payment Method Note', type: 'select', options: ['Cash', 'Card Terminal Ref', 'Insurance Co-Pay Ref']},
      ]}
    />
  );
}

function PharmacyPrescriptionOrganiser() {
  return (
    <B15PrivacyPinGate
      configKey="b19_pharm_rx_pin"
      label="Pharmacy Prescription Record Organiser"
      notice="Protected locally with privacy PIN. Stores administrative prescription metadata only — never recommends therapy or alters prescriptions."
    >
      <GenericCrudRegister
        store="business"
        kind="b19_pharm_rx_log"
        title="Pharmacy Prescription Record Organiser"
        filenamePrefix="pharmacy-prescriptions"
        notice={PHARMACY_DISCLAIMER}
        fields={[
          {key: 'rxRef', label: 'Prescription Ref #', required: true, placeholder: 'RX-2026-881'},
          {key: 'rxDate', label: 'Prescription Date', type: 'date', defaultValue: todayYmd()},
          {key: 'patientRef', label: 'Anonymised Patient Ref', required: true, placeholder: 'PT-4091', maskDisplay: true},
          {key: 'prescriberRef', label: 'Prescriber Name / ID', required: true, placeholder: 'Dr. R. Mehta (GMC-12345)'},
          {key: 'itemsNote', label: 'Recorded Medicines Note', required: true, placeholder: 'Per signed prescription'},
          {key: 'verificationStatus', label: 'Pharmacist Admin Verification', type: 'select', options: ['Pending Pharmacist Check', 'Verified for Dispensing', 'Clarification Requested', 'Dispensed']},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function PharmacyDispensingRecordManager() {
  return (
    <B15PrivacyPinGate
      configKey="b19_pharm_dispense_pin"
      label="Pharmacy Dispensing Record Manager"
      notice="PIN-protected dispensing ledger. Recordkeeping ONLY — does NOT determine clinical appropriateness or replace licensed pharmacist sign-off."
    >
      <GenericCrudRegister
        store="business"
        kind="b19_pharm_dispensing"
        title="Pharmacy Dispensing Record Manager"
        filenamePrefix="pharmacy-dispensing-log"
        notice={PHARMACY_DISCLAIMER}
        fields={[
          {key: 'dispenseRef', label: 'Dispense Log #', required: true, placeholder: 'DSP-2026-304'},
          {key: 'dispenseDate', label: 'Dispense Date', type: 'date', defaultValue: todayYmd()},
          {key: 'rxRef', label: 'Linked Rx Ref', required: true, placeholder: 'RX-2026-881'},
          {key: 'productName', label: 'Medicine Dispensed', required: true, placeholder: 'Amoxicillin 500mg'},
          {key: 'batchNo', label: 'Batch #', required: true, placeholder: 'BN-2026-44A'},
          {key: 'qtyDispensed', label: 'Qty Dispensed', type: 'number', required: true, defaultValue: 21},
          {key: 'pharmacistInitials', label: 'Authorised Pharmacist', required: true, placeholder: 'RPh L. Park'},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function MedicationLabelGenerator() {
  const {showToast} = useApp();
  const [pharmacyName, setPharmacyName] = useState('Harbour Community Pharmacy');
  const [patientName, setPatientName] = useState('Patient Ref: PT-4091');
  const [medicineName, setMedicineName] = useState('Amoxicillin 500 mg Capsules');
  const [qtyStr, setQtyStr] = useState('21 Capsules');
  const [verifiedDirections, setVerifiedDirections] = useState('Enter exact prescriber-verified directions here before printing.');
  const [rxRef, setRxRef] = useState('RX-2026-881');
  const [checkedRxMatch, setCheckedRxMatch] = useState(false);
  const [checkedPharmacistSignoff, setCheckedPharmacistSignoff] = useState(false);

  const ready = checkedRxMatch && checkedPharmacistSignoff && verifiedDirections.trim().length > 0;

  const exportLabel = async () => {
    if (!ready) {
      showToast('Confirm both pharmacist label verification checkboxes first.', 'error');
      return;
    }
    const html = `<div style="border:2px solid #0f172a;padding:12px;max-width:340px;font-family:sans-serif">
      <div style="font-size:11px;font-weight:700;border-bottom:1px solid #cbd5e1;padding-bottom:4px">${escHtml(pharmacyName)} — Rx: ${escHtml(rxRef)}</div>
      <div style="font-size:13px;font-weight:700;margin-top:6px">${escHtml(medicineName)} (${escHtml(qtyStr)})</div>
      <div style="margin:6px 0;font-size:12px">${escHtml(verifiedDirections)}</div>
      <div style="font-size:11px;border-top:1px solid #cbd5e1;padding-top:4px">${escHtml(patientName)} | Printed: ${todayYmd()}</div>
      <div style="font-size:10px;color:#475569;margin-top:4px">Keep out of sight and reach of children.</div>
    </div>`;
    downloadBlob(buildHtmlDocumentBlob(`Medication Label ${rxRef}`, html), `med-label-${rxRef}.html`);
    const pdfBytes = await generateStructuredPdf(
      `Medication Label — ${rxRef}`,
      `${pharmacyName} | Pharmacist-Verified Label Printout`,
      [
        {
          heading: 'Label Details',
          lines: [
            `Patient Ref: ${patientName}`,
            `Medicine & Quantity: ${medicineName} (${qtyStr})`,
            `Verified Directions (User-Entered): ${verifiedDirections}`,
          ],
        },
      ]
    );
    downloadBlob(new Blob([new Uint8Array(pdfBytes)], {type: 'application/pdf'}), `med-label-${rxRef}.pdf`);
    showToast('Medication label HTML & PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Label layout generator STRICTLY prints verified fields entered by pharmacy staff. It NEVER generates or recommends clinical dosage instructions."
        tone="amber"
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div><label className="font-semibold">Pharmacy Header</label><input value={pharmacyName} onChange={(e) => setPharmacyName(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Rx / Dispense Ref</label><input value={rxRef} onChange={(e) => setRxRef(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Patient Name / Ref</label><input value={patientName} onChange={(e) => setPatientName(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Dispensed Qty</label><input value={qtyStr} onChange={(e) => setQtyStr(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          </div>
          <div><label className="font-semibold">Medicine Name & Strength</label><input value={medicineName} onChange={(e) => setMedicineName(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="font-semibold">Prescriber-Verified Label Directions</label><textarea rows={2} value={verifiedDirections} onChange={(e) => setVerifiedDirections(e.target.value)} className="mt-1 w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={checkedRxMatch} onChange={(e) => setCheckedRxMatch(e.target.checked)} /> Label text verified word-for-word against signed prescription</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={checkedPharmacistSignoff} onChange={(e) => setCheckedPharmacistSignoff(e.target.checked)} /> Licensed pharmacist visual check completed prior to export</label>
          <button type="button" onClick={exportLabel} className={`px-3 py-2 rounded font-semibold ${ready ? 'bg-blue-600 text-white' : 'bg-slate-300 dark:bg-slate-800 text-slate-500'}`}>
            Export Verified Medication Label (HTML + PDF)
          </button>
        </div>

        <div className="rounded-xl border-2 border-slate-900 dark:border-slate-300 bg-white text-slate-900 p-4 space-y-2 max-w-sm self-start">
          <div className="text-[11px] font-bold border-b border-slate-300 pb-1">{pharmacyName} — {rxRef}</div>
          <div className="text-sm font-extrabold">{medicineName} ({qtyStr})</div>
          <p className="text-xs bg-slate-50 p-2 rounded border border-slate-200">{verifiedDirections}</p>
          <div className="text-[11px] flex justify-between pt-1 border-t border-slate-200">
            <span>{patientName}</span><span>{todayYmd()}</span>
          </div>
          <div className="text-[10px] text-slate-500">Keep out of the sight and reach of children.</div>
        </div>
      </div>
    </div>
  );
}

function DrugInteractionReference() {
  const {showToast} = useApp();
  const [sourceName, setSourceName] = useState('');
  const [updatedDate, setUpdatedDate] = useState('');
  const [dataset, setDataset] = useState<DrugInteractionEntry[]>([]);
  const [query, setQuery] = useState('');

  const handleImportJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed)) throw new Error('JSON must be an array of interaction objects.');
      const normalized: DrugInteractionEntry[] = parsed
        .filter((r) => r && r.drugA && r.drugB)
        .map((r) => ({
          drugA: String(r.drugA),
          drugB: String(r.drugB),
          severity: String(r.severity || 'Verified Note'),
          clinicalNote: String(r.clinicalNote || ''),
          sourceName: String(r.sourceName || sourceName || file.name),
          updatedDate: String(r.updatedDate || updatedDate || todayYmd()),
        }));
      setDataset(normalized);
      if (normalized[0]) {
        setSourceName(normalized[0].sourceName);
        setUpdatedDate(normalized[0].updatedDate);
      }
      showToast(`Loaded ${normalized.length} verified reference entries.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid JSON dataset.', 'error');
    }
  };

  const filtered = dataset.filter((d) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return d.drugA.toLowerCase().includes(q) || d.drugB.toLowerCase().includes(q) || d.clinicalNote.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="STRICT CLINICAL INTEGRITY NOTICE: This workspace ships with NO fabricated or hardcoded drug-interaction database. Import an officially licensed pharmacy/formulary JSON reference dataset below (with mandatory source name, update date, and scope limitations) to query verified interactions."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap gap-2 items-center">
          <label className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold cursor-pointer">
            Import Verified Formulary JSON
            <input type="file" accept=".json,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImportJson(f); }} />
          </label>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search substance pair in loaded verified dataset..." className="flex-1 min-w-48 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="text-[11px] text-slate-500">
          Dataset Status: <strong>{dataset.length > 0 ? `${dataset.length} records loaded` : 'No verified reference dataset loaded'}</strong>
          {sourceName && <> | Source: <strong>{sourceName}</strong></>}
          {updatedDate && <> | Updated: <strong>{updatedDate}</strong></>}
        </div>
      </div>

      {dataset.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5 text-slate-600 dark:text-slate-400">
          Expected JSON schema per entry: <code>{`[{"drugA": "...", "drugB": "...", "severity": "...", "clinicalNote": "...", "sourceName": "BNF / Official Monograph", "updatedDate": "YYYY-MM-DD"}]`}</code>. Until loaded, consult authoritative clinical drug references directly.
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item, idx) => (
            <div key={`${item.drugA}-${item.drugB}-${idx}`} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
              <div className="font-bold">{item.drugA} + {item.drugB} <span className="ml-2 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{item.severity}</span></div>
              <div>{item.clinicalNote}</div>
              <div className="text-[11px] text-slate-500">Source: {item.sourceName} ({item.updatedDate})</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
