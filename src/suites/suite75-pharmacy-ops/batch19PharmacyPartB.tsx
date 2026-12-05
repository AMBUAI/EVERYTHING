import React, {useState} from 'react';
import {buildCsv, createSharedReminderB14, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {useApp} from '../../storage/settingsContext';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcPharmacyMarginProfit,
  evaluateColdChainExcursion,
  reconcileControlledStock,
} from './batch19PharmacyEngines';

export function renderBatch19PharmacyPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b19-1889') return <GenericBrandReference />;
  if (key === 'b19-1890') return <MedicinePriceManager />;
  if (key === 'b19-1891') return <PharmacyMarginProfitTool />;
  if (key === 'b19-1892') return <ControlledStockRegister />;
  if (key === 'b19-1893') return <ColdChainTemperatureLog />;
  if (key === 'b19-1894') return <StorageInspectionLog />;
  if (key === 'b19-1895') return <ProductRecallManager />;
  if (key === 'b19-1896') return <ReturnedDamagedGoodsRegister />;
  if (key === 'b19-1897') return <PharmacyCustomerRegister />;
  if (key === 'b19-1898') return <RefillReminderRegister />;
  if (key === 'b19-1899') return <PharmacyAuditComplianceRegister />;
  if (key === 'b19-1900') return <PharmacyOperationsDashboard onOpenTool={onOpenTool} />;
  return null;
}

function GenericBrandReference() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_generic_brand"
      title="Pharmacy Generic & Brand Name Reference"
      filenamePrefix="generic-brand-reference"
      notice="Manages strictly verified formulary/catalogue generic-to-brand mappings with mandatory source attribution & date. Does NOT judge therapeutic bioequivalence."
      fields={[
        {key: 'genericName', label: 'Generic Substance', required: true, placeholder: 'Atorvastatin'},
        {key: 'brandName', label: 'Registered Brand Name', required: true, placeholder: 'Lipitor'},
        {key: 'strengthForm', label: 'Strength & Form', placeholder: '20 mg Tablet'},
        {key: 'sourceName', label: 'Formulary Source', required: true, placeholder: 'Approved National Formulary / Manufacturer'},
        {key: 'verifiedDate', label: 'Source Date', type: 'date', required: true, defaultValue: todayYmd()},
      ]}
    />
  );
}

function MedicinePriceManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_pricing"
      title="Pharmacy Medicine Price Manager"
      filenamePrefix="pharmacy-pricing"
      fields={[
        {key: 'productCode', label: 'Product Code / Medicine', required: true, placeholder: 'PHM-1004 Paracetamol'},
        {key: 'supplierName', label: 'Supplier', placeholder: 'MedSource Wholesale'},
        {key: 'purchaseRate', label: 'Purchase Cost Rate', type: 'number', required: true, defaultValue: 2.1},
        {key: 'mrpPrice', label: 'MRP / Retail Selling Price', type: 'number', required: true, defaultValue: 3.95},
        {key: 'effectiveDate', label: 'Effective Date', type: 'date', defaultValue: todayYmd()},
        {key: 'changeNote', label: 'Price History / Revision Note', placeholder: 'Q4 supplier tariff update'},
      ]}
    />
  );
}

function PharmacyMarginProfitTool() {
  const [purchaseCost, setPurchaseCost] = useState('4.20');
  const [sellingPrice, setSellingPrice] = useState('7.50');
  const [discountPercent, setDiscountPercent] = useState('5');
  const [overheadPerUnit, setOverheadPerUnit] = useState('0.45');
  const [unitsSold, setUnitsSold] = useState('120');

  const res = calcPharmacyMarginProfit({
    purchaseCost: Number(purchaseCost || 0),
    sellingPrice: Number(sellingPrice || 0),
    discountPercent: Number(discountPercent || 0),
    overheadPerUnit: Number(overheadPerUnit || 0),
    unitsSold: Number(unitsSold || 0),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label>Purchase Cost<input type="number" step="0.01" value={purchaseCost} onChange={(e) => setPurchaseCost(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>MRP / List Price<input type="number" step="0.01" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Discount %<input type="number" step="0.5" value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Overhead / Unit<input type="number" step="0.05" value={overheadPerUnit} onChange={(e) => setOverheadPerUnit(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Units Sold<input type="number" value={unitsSold} onChange={(e) => setUnitsSold(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Net Unit Selling</div><div className="text-xl font-bold">{res.netUnitSellingPrice.toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Unit Profit</div><div className="text-xl font-bold">{res.unitProfit.toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Margin % / Markup %</div><div className="text-xl font-bold">{res.grossMarginPercent.toFixed(1)}% / {res.markupPercent.toFixed(1)}%</div></div>
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3"><div className="text-emerald-700 dark:text-emerald-300">Total Profit</div><div className="text-xl font-bold">{res.totalProfit.toFixed(2)}</div></div>
      </div>
    </div>
  );
}

function ControlledStockRegister() {
  const [opening, setOpening] = useState('40');
  const [received, setReceived] = useState('20');
  const [dispensed, setDispensed] = useState('14');
  const [destroyed, setDestroyed] = useState('0');
  const [physical, setPhysical] = useState('46');

  const rec = reconcileControlledStock({
    openingBalance: Number(opening || 0),
    receivedQty: Number(received || 0),
    dispensedQty: Number(dispensed || 0),
    damagedOrDestroyedQty: Number(destroyed || 0),
    physicalCountQty: Number(physical || 0),
  });

  return (
    <B15PrivacyPinGate
      configKey="b19_pharm_controlled_pin"
      label="Pharmacy Controlled Stock Register"
      notice="Protected locally with privacy PIN for restricted controlled-stock reconciliation."
    >
      <div className="space-y-4">
        <SuiteNotice
          text="CONTROLLED STOCK NOTICE: Administrative balance reconciliation aid ONLY — does NOT establish statutory legal compliance with national Controlled Drugs registers without jurisdiction rules and authorised countersignatures."
          tone="amber"
        />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
          <label>Opening<input type="number" value={opening} onChange={(e) => setOpening(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Received (+)<input type="number" value={received} onChange={(e) => setReceived(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Dispensed (-)<input type="number" value={dispensed} onChange={(e) => setDispensed(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Wasted (-)<input type="number" value={destroyed} onChange={(e) => setDestroyed(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Physical Count<input type="number" value={physical} onChange={(e) => setPhysical(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className={`rounded p-2 flex flex-col justify-center font-mono ${rec.reconciled ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200' : 'bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200'}`}>
            <span>Exp: {rec.expectedClosingBalance}</span>
            <strong>{rec.reconciled ? 'Reconciled' : `Var: ${rec.discrepancy}`}</strong>
          </div>
        </div>
        <GenericCrudRegister
          store="business"
          kind="b19_pharm_controlled"
          title="Controlled Drug Register Entries"
          filenamePrefix="controlled-stock-register"
          fields={[
            {key: 'entryDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
            {key: 'scheduleClass', label: 'Schedule Class', required: true, placeholder: 'Schedule II'},
            {key: 'medicineName', label: 'Medicine & Strength', required: true, placeholder: 'Morphine Sulfate 10mg'},
            {key: 'txRef', label: 'Invoice / Rx Ref', required: true, placeholder: 'CD-RX-204'},
            {key: 'qtyChange', label: 'Signed Qty (+/-)', type: 'number', required: true, defaultValue: -10},
            {key: 'authorisedStaff', label: 'Authorised Staff Ref', required: true, placeholder: 'RPh L. Park'},
          ]}
        />
      </div>
    </B15PrivacyPinGate>
  );
}

function ColdChainTemperatureLog() {
  const [minC, setMinC] = useState(2);
  const [maxC, setMaxC] = useState(8);

  return (
    <div className="space-y-4">
      <SuiteNotice
        text="Manual temperature logbook ONLY — no automated hardware sensor telemetry or push alarming. Excursions outside your configured °C thresholds are highlighted automatically."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center text-xs">
        <label className="font-semibold">Min Allowed °C: <input type="number" step="0.5" value={minC} onChange={(e) => setMinC(Number(e.target.value || 2))} className="ml-1 w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="font-semibold">Max Allowed °C: <input type="number" step="0.5" value={maxC} onChange={(e) => setMaxC(Number(e.target.value || 8))} className="ml-1 w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <GenericCrudRegister
        store="business"
        kind="b19_pharm_cold_chain"
        title="Pharmacy Cold Chain Temperature Log"
        filenamePrefix="cold-chain-temp-log"
        fields={[
          {key: 'unitRef', label: 'Fridge / Storage Unit', required: true, placeholder: 'Fridge A (Vaccines)'},
          {key: 'logDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'logTime', label: 'Time', type: 'time', defaultValue: '08:30'},
          {key: 'tempC', label: 'Recorded Temp (°C)', type: 'number', required: true, defaultValue: 4.5},
          {key: 'recordedBy', label: 'Staff Member', required: true, placeholder: 'Tech M. Silva'},
          {key: 'correctiveNote', label: 'Excursion / Action Note', placeholder: 'Door seal checked; stabilised'},
        ]}
        extraBadges={(it) => {
          const status = evaluateColdChainExcursion(Number(it.tempC || 0), minC, maxC);
          return (
            <span className={`px-2 py-0.5 rounded font-bold ${status === 'In Range' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
              {status}
            </span>
          );
        }}
      />
    </div>
  );
}

function StorageInspectionLog() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_storage_insp"
      title="Pharmacy Storage Condition Inspection Log"
      filenamePrefix="storage-inspections"
      fields={[
        {key: 'zoneName', label: 'Storage Zone / Area', required: true, placeholder: 'Dispensary Room Main'},
        {key: 'inspDate', label: 'Inspection Date', type: 'date', defaultValue: todayYmd()},
        {key: 'ambientTempC', label: 'Ambient Temp (°C)', type: 'number', defaultValue: 21.5},
        {key: 'humidityPct', label: 'Relative Humidity (%)', type: 'number', defaultValue: 48},
        {key: 'cleanliness', label: 'Cleanliness / Pest Control', type: 'select', options: ['Pass', 'Minor Cleaning Required', 'Failed — Action Needed']},
        {key: 'correctiveAction', label: 'Corrective Action & Follow-Up', placeholder: 'Dehumidifier filter cleaned'},
      ]}
    />
  );
}

function ProductRecallManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_recalls"
      title="Pharmacy Product Recall Manager"
      filenamePrefix="pharmacy-recalls"
      fields={[
        {key: 'recallRef', label: 'Recall Notice #', required: true, placeholder: 'RCL-2026-09'},
        {key: 'productName', label: 'Affected Medicine / Product', required: true, placeholder: 'Valsartan 80mg'},
        {key: 'batchNo', label: 'Affected Batch #', required: true, placeholder: 'BN-9921B'},
        {key: 'noticeDate', label: 'Notification Date', type: 'date', defaultValue: todayYmd()},
        {key: 'quarantinedQty', label: 'Quarantined Packs', type: 'number', required: true, defaultValue: 18},
        {key: 'resolutionStatus', label: 'Resolution Status', type: 'select', options: ['Stock Quarantined', 'Returned to Wholesaler', 'Destroyed / Witnessed', 'Closed']},
      ]}
    />
  );
}

function ReturnedDamagedGoodsRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_damaged"
      title="Pharmacy Returned & Damaged Goods Register"
      filenamePrefix="pharmacy-returned-damaged"
      fields={[
        {key: 'refCode', label: 'Quarantine / Disposal #', required: true, placeholder: 'DMG-2026-014'},
        {key: 'productName', label: 'Product Name', required: true, placeholder: 'Cough Syrup 100ml'},
        {key: 'batchNo', label: 'Batch #', required: true, placeholder: 'BN-772A'},
        {key: 'qty', label: 'Quantity', type: 'number', required: true, defaultValue: 3},
        {key: 'reason', label: 'Reason', type: 'select', options: ['Broken in Storage', 'Expired Stock', 'Customer Return (Quarantine)', 'Supplier Defect', 'Recall']},
        {key: 'disposition', label: 'Final Disposition', type: 'select', options: ['Held in Quarantine', 'Pharmaceutical Waste Bin', 'Returned to Supplier']},
      ]}
    />
  );
}

function PharmacyCustomerRegister() {
  return (
    <B15PrivacyPinGate
      configKey="b19_pharm_customer_pin"
      label="Pharmacy Customer Account Register"
      notice="Protected locally with privacy PIN to guard customer identifiers."
    >
      <GenericCrudRegister
        store="business"
        kind="b19_pharm_customers"
        title="Pharmacy Customer Account Register"
        filenamePrefix="pharmacy-customers"
        fields={[
          {key: 'customerRef', label: 'Customer Ref ID', required: true, placeholder: 'PT-4091'},
          {key: 'accountAlias', label: 'Customer Name / Alias', required: true, placeholder: 'R. Alvarez'},
          {key: 'phoneMasked', label: 'Masked Phone / Contact', placeholder: '***-***-4812', maskDisplay: true},
          {key: 'accountBalance', label: 'Account Balance Note', type: 'number', defaultValue: 0},
          {key: 'txSummary', label: 'Recent Permitted Transaction Ref', placeholder: 'RXS-2026-501'},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function RefillReminderRegister() {
  const {showToast} = useApp();
  const [remTitle, setRemTitle] = useState('Administrative Refill Reminder — RX-2026-881');
  const [remDate, setRemDate] = useState(todayYmd());

  return (
    <div className="space-y-4">
      <SuiteNotice
        text="Administrative reminder tracking ONLY — records patient-requested or prescriber-authorised refill dates. Does NOT recommend refills or clinical therapy changes."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center text-xs">
        <input value={remTitle} onChange={(e) => setRemTitle(e.target.value)} className="flex-1 min-w-48 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input type="date" value={remDate} onChange={(e) => setRemDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button type="button" onClick={async () => { await createSharedReminderB14({title: remTitle, description: 'Pharmacy Admin Refill Reminder', date: remDate}); showToast('Refill reminder synced to Reminder Center.', 'success'); }} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">
          Add to Reminder Center
        </button>
      </div>
      <GenericCrudRegister
        store="business"
        kind="b19_pharm_refills"
        title="Pharmacy Prescription Refill Reminder Register"
        filenamePrefix="pharmacy-refill-reminders"
        fields={[
          {key: 'rxRef', label: 'Rx Ref', required: true, placeholder: 'RX-2026-881'},
          {key: 'patientRef', label: 'Anonymised Patient Ref', required: true, placeholder: 'PT-4091', maskDisplay: true},
          {key: 'refillDate', label: 'Logged Refill Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'status', label: 'Follow-Up Status', type: 'select', options: ['Scheduled', 'Reminder Sent', 'Collected', 'Paused / Cancelled']},
        ]}
      />
    </div>
  );
}

function PharmacyAuditComplianceRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_pharm_audit_docs"
      title="Pharmacy Audit & Compliance Document Register"
      filenamePrefix="pharmacy-audit-documents"
      notice="Document register alone does NOT establish statutory or regulatory compliance; verify inspections directly with your licensing authority."
      fields={[
        {key: 'docRef', label: 'Document Ref #', required: true, placeholder: 'LIC-PHM-2026'},
        {key: 'docType', label: 'Category', type: 'select', options: ['Pharmacy Premises Licence', 'Superintendent Registration', 'Supplier GDP Certificate', 'Cold Chain Calibration Record', 'Staff Training Log', 'Inspector Report']},
        {key: 'expiryDate', label: 'Renewal / Expiry Date', type: 'date', defaultValue: todayYmd()},
        {key: 'owner', label: 'Custodian / Owner', required: true, placeholder: 'RPh L. Park'},
        {key: 'auditStatus', label: 'Verification Status', type: 'select', options: ['Current / On File', 'Renewal Due Soon', 'Expired — Action Required']},
      ]}
    />
  );
}

const PHARMACY_SHORTCUTS = [
  {id: 'b19-1876-pharmacy-product-catalogue-manager', label: '1876 Product Catalogue'},
  {id: 'b19-1877-pharmacy-batch-and-lot-register', label: '1877 Batches & Lots'},
  {id: 'b19-1878-pharmacy-expiry-monitoring-manager', label: '1878 Expiry Monitor'},
  {id: 'b19-1879-pharmacy-stock-movement-register', label: '1879 Stock Movements'},
  {id: 'b19-1880-pharmacy-reorder-level-calculator', label: '1880 Reorder Level'},
  {id: 'b19-1881-pharmacy-purchase-order-manager', label: '1881 Purchase Orders'},
  {id: 'b19-1882-pharmaceutical-supplier-register', label: '1882 Suppliers'},
  {id: 'b19-1883-pharmacy-goods-receipt-register', label: '1883 Goods Receipt'},
  {id: 'b19-1884-pharmacy-sales-register', label: '1884 Sales Register'},
  {id: 'b19-1885-pharmacy-prescription-record-organiser', label: '1885 Rx Organiser'},
  {id: 'b19-1886-pharmacy-dispensing-record-manager', label: '1886 Dispensing Log'},
  {id: 'b19-1887-pharmacy-medication-label-generator', label: '1887 Med Labels'},
  {id: 'b19-1888-pharmacy-drug-interaction-reference-workspace', label: '1888 Interactions'},
  {id: 'b19-1889-pharmacy-generic-and-brand-name-reference', label: '1889 Generic/Brand'},
  {id: 'b19-1890-pharmacy-medicine-price-manager', label: '1890 Pricing'},
  {id: 'b19-1891-pharmacy-margin-and-profit-calculator', label: '1891 Margin & Profit'},
  {id: 'b19-1892-pharmacy-controlled-stock-register', label: '1892 Controlled Stock'},
  {id: 'b19-1893-pharmacy-cold-chain-temperature-log', label: '1893 Cold Chain Temp'},
  {id: 'b19-1894-pharmacy-storage-condition-inspection-log', label: '1894 Storage Audit'},
  {id: 'b19-1895-pharmacy-product-recall-manager', label: '1895 Product Recalls'},
  {id: 'b19-1896-pharmacy-returned-and-damaged-goods-register', label: '1896 Damaged Goods'},
  {id: 'b19-1897-pharmacy-customer-account-register', label: '1897 Customers'},
  {id: 'b19-1898-pharmacy-prescription-refill-reminder-register', label: '1898 Refill Reminders'},
  {id: 'b19-1899-pharmacy-audit-and-compliance-document-register', label: '1899 Audit Docs'},
];

function PharmacyOperationsDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: catalogue} = useLocalKindStore<{id: string; kind: string}>('business', 'b19_pharm_catalogue');
  const {items: batches} = useLocalKindStore<{id: string; kind: string; expiryDate: string}>('business', 'b19_pharm_batches');
  const {items: recalls} = useLocalKindStore<{id: string; kind: string; resolutionStatus: string}>('business', 'b19_pharm_recalls');
  const {items: temps} = useLocalKindStore<{id: string; kind: string; tempC: number}>('business', 'b19_pharm_cold_chain');

  const today = todayYmd();
  const soonOrExpired = batches.filter((b) => String(b.expiryDate || today) <= today).length;
  const excursions = temps.filter((t) => evaluateColdChainExcursion(Number(t.tempC || 5), 2, 8) !== 'In Range').length;

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Pharmacy inventory & administrative recordkeeping ONLY — not for clinical diagnosis or prescribing." tone="amber" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Catalogue Products</div><div className="text-2xl font-bold font-mono">{catalogue.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Batches / Expired Today</div><div className="text-2xl font-bold font-mono">{batches.length} / {soonOrExpired}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Cold Chain Excursions (2–8°C)</div><div className="text-2xl font-bold font-mono">{excursions}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Active Recalls</div><div className="text-2xl font-bold font-mono">{recalls.filter((r) => r.resolutionStatus !== 'Closed').length}</div></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold text-sm">Suite 75 Quick-Launch Tools (1876–1899)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {PHARMACY_SHORTCUTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onOpenTool?.(s.id)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left font-medium hover:border-blue-500 transition-colors"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
