import React, {useState} from 'react';
import {useApp} from '../../storage/settingsContext';
import {todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  RING_SIZE_TABLE,
  convertGemstoneWeight,
  convertRingSizeByCircumference,
  type GemstoneWeightUnit,
} from './batch20JewelleryEngines';

export function renderBatch20JewelleryPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b20-1989') return <GemstoneInventoryManager />;
  if (key === 'b20-1990') return <GemstoneCaratWeightTool />;
  if (key === 'b20-1991') return <GemstoneMeasurementRecordTool />;
  if (key === 'b20-1992') return <GemstoneValuationWorksheet />;
  if (key === 'b20-1993') return <Diamond4CRecordManager />;
  if (key === 'b20-1994') return <DesignMeasurementPlanner />;
  if (key === 'b20-1995') return <RingSizeConversionTool />;
  if (key === 'b20-1996') return <JewelleryOrderManager />;
  if (key === 'b20-1997') return <WorkshopJobCardGenerator />;
  if (key === 'b20-1998') return <JewelleryRepairRegister />;
  if (key === 'b20-1999') return <StockMetalMovementRegister />;
  if (key === 'b20-2000') return <JewelleryDashboard onOpenTool={onOpenTool} />;
  return null;
}

function GemstoneInventoryManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_jew_gemstones"
      title="Gemstone Inventory Manager"
      filenamePrefix="jewellery-gemstone-inventory"
      fields={[
        {key: 'gemId', label: 'Gemstone Parcel / ID', required: true, placeholder: 'GEM-EM-402'},
        {key: 'gemType', label: 'Species / Variety', required: true, placeholder: 'Natural Emerald'},
        {key: 'shape', label: 'Cut / Shape', required: true, placeholder: 'Emerald Cut Octagon'},
        {key: 'weightCt', label: 'Weight (ct)', type: 'number', required: true, defaultValue: 1.45},
        {key: 'dimensions', label: 'Dimensions (L×W×D mm)', placeholder: '7.8 × 5.9 × 3.8 mm'},
        {key: 'colourClarity', label: 'Colour & Clarity Note', placeholder: 'Vivid Green / Minor oiled inclusions'},
        {key: 'originDoc', label: 'Origin / Cert Doc Ref', placeholder: 'GRS-2025-8120 (Colombia)'},
        {key: 'status', label: 'Inventory Status', type: 'select', options: ['In Stock', 'Allocated to Order', 'Set in Finished Piece', 'On Memo', 'Sold']},
      ]}
      summaryMetrics={(items) => [
        {label: 'Parcels / Stones', value: items.length},
        {label: 'Total Carat Weight', value: `${items.reduce((s, i) => s + Number(i.weightCt || 0), 0).toFixed(2)} ct`},
      ]}
    />
  );
}

function GemstoneCaratWeightTool() {
  const [val, setVal] = useState('1.25');
  const [unit, setUnit] = useState<GemstoneWeightUnit>('ct');
  const res = convertGemstoneWeight(Number(val), unit);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
        <label>Original Gemstone Weight<input type="number" step="any" value={val} onChange={(e) => setVal(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label>Original Unit<select value={unit} onChange={(e) => setUnit(e.target.value as GemstoneWeightUnit)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="ct">Carats (ct)</option><option value="pt">Points (1 ct = 100 pts)</option><option value="mg">Milligrams (mg)</option><option value="g">Grams (g)</option><option value="gr_pearl">Pearl Grains (0.25 ct)</option><option value="momme">Momme (3.75 g)</option></select></label>
      </div>
      {res.valid ? (
        <div className="space-y-2">
          <div className="text-[11px] text-slate-500">Preserved Original: <strong>{res.originalSummary}</strong> · 1 ct = 0.2 g = 200 mg = 100 points</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Carats (ct)</div><div className="text-xl font-bold">{res.ct}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Points (pts)</div><div className="text-xl font-bold">{res.pt}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Milligrams (mg)</div><div className="text-xl font-bold">{res.mg}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Grams (g)</div><div className="text-xl font-bold">{res.g}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Pearl Grains</div><div className="text-xl font-bold">{res.grPearl}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Momme</div><div className="text-xl font-bold">{res.momme}</div></div>
          </div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function GemstoneMeasurementRecordTool() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_jew_gem_measures"
      title="Gemstone Measurement Record Tool"
      filenamePrefix="gemstone-measurements"
      fields={[
        {key: 'stoneRef', label: 'Stone / Parcel Ref', required: true, placeholder: 'SAP-OV-09'},
        {key: 'shape', label: 'Shape / Cut', type: 'select', options: ['Round Brilliant', 'Oval', 'Cushion', 'Emerald Cut', 'Princess', 'Pear', 'Marquise', 'Cabochon']},
        {key: 'length', label: 'Length', type: 'number', required: true, defaultValue: 8.12},
        {key: 'width', label: 'Width', type: 'number', required: true, defaultValue: 6.04},
        {key: 'depth', label: 'Depth', type: 'number', required: true, defaultValue: 3.92},
        {key: 'dimUnit', label: 'Dimension Unit', type: 'select', options: ['mm', 'cm', 'in']},
        {key: 'weight', label: 'Measured Weight', type: 'number', required: true, defaultValue: 1.54},
        {key: 'wtUnit', label: 'Weight Unit', type: 'select', options: ['ct', 'g', 'mg']},
      ]}
      extraBadges={(it) => {
        const l = Number(it.length || 0);
        const w = Number(it.width || 0);
        if (l <= 0 || w <= 0) return null;
        return <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">L/W {(l / w).toFixed(2)}</span>;
      }}
    />
  );
}

function GemstoneValuationWorksheet() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_jew_gem_vals"
      title="Gemstone Inventory Valuation Worksheet"
      filenamePrefix="gemstone-valuation-worksheet"
      notice="Maintains ONLY user-entered purchase costs & external appraisal values. NEVER invents or estimates gemstone market prices."
      noticeTone="amber"
      fields={[
        {key: 'stoneRef', label: 'Gemstone Ref', required: true, placeholder: 'GEM-EM-402'},
        {key: 'purchaseCost', label: 'Purchase Cost (User Entry)', type: 'number', required: true, defaultValue: 1400},
        {key: 'appraisedVal', label: 'User/Appraiser Valuation', type: 'number', required: true, defaultValue: 2250},
        {key: 'appraisalRef', label: 'Appraisal Document Ref', required: true, placeholder: 'APPR-2026-081'},
        {key: 'valuationDate', label: 'Valuation Date', type: 'date', required: true, defaultValue: todayYmd()},
      ]}
      summaryMetrics={(items) => [
        {label: 'Valued Stones', value: items.length},
        {label: 'Total Cost Basis', value: items.reduce((s, i) => s + Number(i.purchaseCost || 0), 0).toFixed(2)},
        {label: 'Recorded Appraisal Sum', value: items.reduce((s, i) => s + Number(i.appraisedVal || 0), 0).toFixed(2)},
      ]}
    />
  );
}

function Diamond4CRecordManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_jew_diamonds"
      title="Jewellery Diamond 4C Record Manager"
      filenamePrefix="diamond-4c-records"
      notice="Organises certified 4C records & report numbers supplied by grading labs (e.g., GIA / IGI / HRD). Does NOT independently grade diamonds."
      noticeTone="amber"
      fields={[
        {key: 'stockRef', label: 'Stock / Stone ID', required: true, placeholder: 'DIA-RD-072'},
        {key: 'carat', label: 'Carat (ct)', type: 'number', required: true, defaultValue: 1.02},
        {key: 'cut', label: 'Cut Grade', type: 'select', options: ['Excellent / Ideal', 'Very Good', 'Good', 'Fair', 'N/A (Fancy)']},
        {key: 'colour', label: 'Colour Grade', type: 'select', options: ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'Fancy']},
        {key: 'clarity', label: 'Clarity Grade', type: 'select', options: ['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'I1']},
        {key: 'certRef', label: 'Lab Report # & Source', required: true, placeholder: 'GIA 2489102914'},
      ]}
    />
  );
}

function DesignMeasurementPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_jew_design_dims"
      title="Jewellery Design Measurement Planner"
      filenamePrefix="jewellery-design-measurements"
      fields={[
        {key: 'designRef', label: 'Design / Order Ref', required: true, placeholder: 'DES-2026-44'},
        {key: 'category', label: 'Jewellery Category', type: 'select', options: ['Ring', 'Bracelet / Bangle', 'Necklace / Chain', 'Pendant', 'Earrings']},
        {key: 'primaryDim', label: 'Primary Size / Length', required: true, placeholder: 'Ring US 6.5 (53.1 mm) or Chain 45 cm'},
        {key: 'pendantDims', label: 'Head / Setting / Pendant (mm)', placeholder: '8.5 × 6.2 × 4.4 mm'},
        {key: 'shankGauge', label: 'Band Width / Thickness / Gauge', placeholder: '2.2 mm width × 1.6 mm comfort fit'},
      ]}
    />
  );
}

function RingSizeConversionTool() {
  const [circ, setCirc] = useState('54.4');
  const res = convertRingSizeByCircumference(Number(circ));

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Reference standard: ISO 8653 inner circumference (mm) & inner diameter (D = C / π), mapped to standard US/Canada, UK/Australia, EU (ISO), and Japan/China charts." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-end">
        <label className="flex-1 min-w-48">Inner Circumference (mm)<input type="number" step="0.1" value={circ} onChange={(e) => setCirc(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="flex-1 min-w-48">Quick Pick US Size<select onChange={(e) => setCirc(e.target.value)} value={RING_SIZE_TABLE.find((r) => String(r.circumferenceMm) === circ)?.circumferenceMm || ''} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">Choose standard US...</option>{RING_SIZE_TABLE.map((r) => <option key={r.us} value={r.circumferenceMm}>US {r.us} ({r.circumferenceMm} mm)</option>)}</select></label>
      </div>
      {res.valid && res.nearest ? (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Inner Dia (mm)</div><div className="text-xl font-bold">{res.diameterMm} mm</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>US / Canada</div><div className="text-xl font-bold">{res.nearest.us}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>UK / Australia</div><div className="text-xl font-bold">{res.nearest.uk}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>EU (ISO 8653)</div><div className="text-xl font-bold">{res.nearest.euIso}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>JP / CN</div><div className="text-xl font-bold">{res.nearest.jpCn}</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function JewelleryOrderManager() {
  return (
    <B15PrivacyPinGate configKey="b20_jew_orders_pin" label="Customer Bespoke Orders" notice="Protect customer bespoke jewellery orders, contact details & pricing with an optional local PIN.">
      <GenericCrudRegister
        store="business"
        kind="b20_jew_orders"
        title="Jewellery Order & Customisation Manager"
        filenamePrefix="jewellery-orders"
        fields={[
          {key: 'orderNo', label: 'Order #', required: true, placeholder: 'ORD-JW-2026-18'},
          {key: 'customerRef', label: 'Customer Name / Ref', required: true, placeholder: 'N. Kapoor'},
          {key: 'designSpec', label: 'Design & Engraving Spec', required: true, placeholder: '18K Rose Gold oval halo ring, size UK M½'},
          {key: 'gemSpec', label: 'Gemstone Spec', placeholder: '1.1ct Peach Sapphire + 0.24ct pavé'},
          {key: 'agreedPrice', label: 'Agreed Price', type: 'number', required: true, defaultValue: 2600},
          {key: 'deliveryDate', label: 'Target Delivery', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'status', label: 'Order Status', type: 'select', options: ['CAD / Design Approval', 'Casting & Benchwork', 'Stone Setting', 'Polishing & QC', 'Ready for Collection', 'Delivered']},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function WorkshopJobCardGenerator() {
  const {showToast} = useApp();
  const [jobNo, setJobNo] = useState('JOB-2026-411');
  const [prodRef, setProdRef] = useState('JW-RG-104 (18K Rose Gold Halo Ring)');
  const [craftsperson, setCraftsperson] = useState('A. Benitez (Master Setter)');
  const [materials, setMaterials] = useState('6.8 g 18K Rose Gold casting grain; 1× 1.10 ct Oval Sapphire; 16× 1.2 mm F/VS Melee Diamonds');
  const [instructions, setInstructions] = useState('1. Check porosity on gallery seat.\n2. Micro-pavé set 16 halo diamonds under microscope.\n3. Pre-polish before rhodium masking.\n4. Ultrasonic clean & weigh finished piece.');

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `WORKSHOP JOB CARD — ${jobNo}`,
      `Product: ${prodRef} | Assigned Craftsperson: ${craftsperson}`,
      [
        {heading: 'Allocated Metal & Stones', lines: [materials]},
        {heading: 'Bench Instructions & Completion Stages', lines: instructions.split('\n')},
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `job-card-${jobNo}.pdf`);
    showToast('Workshop job card PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Job Card #<input value={jobNo} onChange={(e) => setJobNo(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Product / Order Ref<input value={prodRef} onChange={(e) => setProdRef(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Assigned Craftsperson<input value={craftsperson} onChange={(e) => setCraftsperson(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <label className="block">Material & Stone Requirements<input value={materials} onChange={(e) => setMaterials(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="block">Production Instructions & Stages<textarea rows={4} value={instructions} onChange={(e) => setInstructions(e.target.value)} className="mt-1 w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <div className="flex gap-2">
          <button type="button" onClick={() => downloadBlob(buildHtmlDocumentBlob(`Job Card ${jobNo}`, `<h2>Workshop Job Card: ${jobNo}</h2><p><strong>Product:</strong> ${prodRef}<br/><strong>Craftsperson:</strong> ${craftsperson}</p><p><strong>Materials:</strong> ${materials}</p><pre>${instructions}</pre>`), `job-card-${jobNo}.html`)} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export HTML</button>
          <button type="button" onClick={exportPdf} className="px-3 py-2 rounded bg-blue-600 text-white font-semibold">Export Job Card PDF</button>
        </div>
      </div>
    </div>
  );
}

function JewelleryRepairRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_jew_repairs"
      title="Jewellery Repair & Service Register"
      filenamePrefix="jewellery-repairs"
      fields={[
        {key: 'ticketNo', label: 'Repair Ticket #', required: true, placeholder: 'REP-2026-091'},
        {key: 'customerRef', label: 'Customer Ref', required: true, placeholder: 'C. Mendoza'},
        {key: 'itemCondition', label: 'Intake Condition Note', required: true, placeholder: '14K YG band; 1 worn claw on centre stone'},
        {key: 'repairDesc', label: 'Repair Work Description', required: true, placeholder: 'Re-tip 4 claws, resize US 6→7, polish & rhodium'},
        {key: 'estCharge', label: 'Estimated Charge', type: 'number', defaultValue: 135},
        {key: 'status', label: 'Status', type: 'select', options: ['Checked In', 'Quoted / Approved', 'In Workshop', 'Completed — Ready', 'Collected']},
      ]}
    />
  );
}

function StockMetalMovementRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_jew_movements"
      title="Jewellery Stock & Precious Metal Movement Register"
      filenamePrefix="jewellery-metal-movements"
      fields={[
        {key: 'moveDate', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'metalOrSku', label: 'Metal / Item Ref', required: true, placeholder: '24K Fine Gold Grain / SKU'},
        {key: 'moveType', label: 'Movement Type', type: 'select', options: ['Purchase (+)', 'Production Consumption (−)', 'Finished Goods Receipt (+)', 'Customer Return (+)', 'Scrap Recovery (+)', 'Stock Adjustment (+/−)']},
        {key: 'gramsSigned', label: 'Quantity (+In / −Out grams)', type: 'number', required: true, defaultValue: 50},
        {key: 'refDoc', label: 'Job / Invoice Ref', placeholder: 'BULLION-INV-442'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Movements Logged', value: items.length},
        {label: 'Net Gram Balance', value: `${items.reduce((s, i) => s + Number(i.gramsSigned || 0), 0).toFixed(2)} g`},
      ]}
    />
  );
}

const JEW_SHORTCUTS = [
  {id: 'b20-1976-jewellery-product-catalogue-manager', label: '1976 Product Catalogue'},
  {id: 'b20-1977-precious-metal-weight-converter', label: '1977 Metal Weights'},
  {id: 'b20-1978-gold-purity-and-karat-converter', label: '1978 Karat & Purity'},
  {id: 'b20-1979-gold-alloy-mixing-calculator', label: '1979 Gold Alloy Mix'},
  {id: 'b20-1980-gold-price-per-gram-calculator', label: '1980 Gold Price/g'},
  {id: 'b20-1981-precious-metal-value-estimator', label: '1981 Metal Value Est'},
  {id: 'b20-1982-jewellery-making-cost-calculator', label: '1982 Making Cost'},
  {id: 'b20-1983-jewellery-wastage-calculator', label: '1983 Wastage Calc'},
  {id: 'b20-1984-jewellery-labour-charge-calculator', label: '1984 Labour Charge'},
  {id: 'b20-1985-jewellery-making-profit-and-margin-calculator', label: '1985 Profit & Margin'},
  {id: 'b20-1986-silver-purity-and-value-calculator', label: '1986 Silver Purity'},
  {id: 'b20-1987-platinum-weight-and-value-calculator', label: '1987 Platinum Value'},
  {id: 'b20-1988-jewellery-hallmark-record-manager', label: '1988 Hallmarks'},
  {id: 'b20-1989-gemstone-inventory-manager', label: '1989 Gemstone Inv'},
  {id: 'b20-1990-gemstone-carat-and-weight-converter', label: '1990 Carat Weights'},
  {id: 'b20-1991-gemstone-measurement-record-tool', label: '1991 Gem Dimensions'},
  {id: 'b20-1992-gemstone-inventory-valuation-worksheet', label: '1992 Gem Valuation'},
  {id: 'b20-1993-jewellery-diamond-4c-record-manager', label: '1993 Diamond 4C'},
  {id: 'b20-1994-jewellery-design-measurement-planner', label: '1994 Design Sizes'},
  {id: 'b20-1995-ring-size-conversion-tool', label: '1995 Ring Sizes'},
  {id: 'b20-1996-jewellery-order-and-customisation-manager', label: '1996 Custom Orders'},
  {id: 'b20-1997-jewellery-workshop-job-card-generator', label: '1997 Workshop Jobs'},
  {id: 'b20-1998-jewellery-repair-and-service-register', label: '1998 Repairs Log'},
  {id: 'b20-1999-jewellery-stock-and-precious-metal-movement-register', label: '1999 Metal Movements'},
];

function JewelleryDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: catalogue} = useLocalKindStore<{id: string; kind: string}>('business', 'b20_jew_catalogue');
  const {items: gems} = useLocalKindStore<{id: string; kind: string; weightCt: number}>('business', 'b20_jew_gemstones');
  const {items: orders} = useLocalKindStore<{id: string; kind: string}>('business', 'b20_jew_orders');
  const {items: moves} = useLocalKindStore<{id: string; kind: string; gramsSigned: number}>('business', 'b20_jew_movements');

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Catalogue SKUs</div><div className="text-2xl font-bold">{catalogue.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Gemstone Stock</div><div className="text-2xl font-bold">{gems.reduce((s, g) => s + Number(g.weightCt || 0), 0).toFixed(2)} ct</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Custom Orders</div><div className="text-2xl font-bold">{orders.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Net Metal Ledger</div><div className="text-2xl font-bold">{moves.reduce((s, m) => s + Number(m.gramsSigned || 0), 0).toFixed(2)} g</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold text-sm">Suite 79 Jewellery & Precious Metals Modules (1976–1999)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {JEW_SHORTCUTS.map((s) => (
            <button key={s.id} type="button" onClick={() => onOpenTool?.(s.id)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left font-medium hover:border-blue-500">
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
