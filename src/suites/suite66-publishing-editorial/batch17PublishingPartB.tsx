import React, {useMemo, useState} from 'react';
import {Download, Newspaper, Plus, Trash2, Upload} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbGetAll} from '../../storage/db';
import {escHtml, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {calcAuthorRoyalty, calcPrintRunScenario, parseContentCsvMetrics, type ContentMetricRow} from './batch17PublishingEngines';

const CopyrightNoticeTool: React.FC = () => {
  const {showToast} = useApp();
  const [owner, setOwner] = useState('Aurora Press Ltd.');
  const [year, setYear] = useState('2026');
  const [pubTitle, setPubTitle] = useState('Quarterly Design Review');
  const [templateType, setTemplateType] = useState<'all-rights' | 'cc-by' | 'editorial'>('all-rights');
  const noticeText =
    templateType === 'all-rights'
      ? `© ${year} ${owner}. All rights reserved. No part of "${pubTitle}" may be reproduced or transmitted without written permission from the publisher.`
      : templateType === 'cc-by'
        ? `© ${year} ${owner}. "${pubTitle}" is licensed under Creative Commons Attribution 4.0 International (CC BY 4.0).`
        : `© ${year} ${owner}. "${pubTitle}". Editorial views expressed are those of individual contributors.`;
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Generates standard copyright notice text templates — does NOT register works with any statutory copyright office or provide legal counsel." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Rights Holder</span><input value={owner} onChange={(e) => setOwner(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Year(s)</span><input value={year} onChange={(e) => setYear(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Publication Title</span><input value={pubTitle} onChange={(e) => setPubTitle(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Notice Style</span><select value={templateType} onChange={(e) => setTemplateType(e.target.value as typeof templateType)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="all-rights">All Rights Reserved</option><option value="cc-by">CC BY 4.0 Open</option><option value="editorial">Editorial Masthead</option></select></label>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-serif text-sm flex justify-between items-center gap-3">
        <span>{noticeText}</span>
        <button type="button" onClick={() => { void navigator.clipboard?.writeText(noticeText); showToast('Copyright notice copied.', 'success'); }} className="h-8 px-3 rounded bg-blue-600 text-white font-sans text-xs font-semibold shrink-0">Copy</button>
      </div>
    </div>
  );
};

const NewsletterBuilderTool: React.FC = () => {
  const [issueTitle, setIssueTitle] = useState('Weekly Engineering Digest #48');
  const [blocks, setBlocks] = useState([
    {id: 'b1', heading: 'Editor Note', body: 'Welcome to this week’s curated engineering insights and benchmarks.'},
    {id: 'b2', heading: 'Feature Story: Local-First Storage', body: 'How IndexedDB patterns keep complex web suites fast and offline-capable.'},
  ]);
  const [h, setH] = useState('');
  const [b, setB] = useState('');
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Local issue composition & HTML/PDF export workspace only — does NOT dispatch bulk emails automatically." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
        <input value={issueTitle} onChange={(e) => setIssueTitle(e.target.value)} placeholder="Newsletter Issue Subject" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={h} onChange={(e) => setH(e.target.value)} placeholder="Section Heading" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={b} onChange={(e) => setB(e.target.value)} placeholder="Paragraph Content" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { if (!h.trim()) return; setBlocks([...blocks, {id: makeB14Id('nl'), heading: h, body: b}]); setH(''); setB(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"><Plus className="w-3.5 h-3.5 inline" /> Add Section</button>
          <button type="button" onClick={() => {
            const html = buildHtmlDocumentBlob(issueTitle, `<h1>${escHtml(issueTitle)}</h1>${blocks.map((x) => `<h2>${escHtml(x.heading)}</h2><p>${escHtml(x.body)}</p>`).join('')}`);
            downloadBlob(html, 'newsletter-issue.html');
          }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700"><Download className="w-3.5 h-3.5 inline mr-1" /> Export HTML</button>
          <button type="button" onClick={async () => {
            const pdf = await generateStructuredPdf(issueTitle, `Compiled ${todayYmd()}`, blocks.map((x) => ({heading: x.heading, lines: [x.body]})));
            downloadBlob(new Blob([pdf as BlobPart], {type: 'application/pdf'}), 'newsletter-issue.pdf');
          }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export PDF</button>
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-bold text-base">{issueTitle}</div>
        {blocks.map((blk) => (
          <div key={blk.id} className="border-t border-slate-100 dark:border-slate-800 pt-2 flex justify-between gap-2">
            <div><div className="font-semibold">{blk.heading}</div><div className="text-slate-600 dark:text-slate-300">{blk.body}</div></div>
            <button type="button" onClick={() => setBlocks(blocks.filter((x) => x.id !== blk.id))} className="text-rose-600 shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>
    </div>
  );
};

const AnalyticsImporterAndCompareTool: React.FC<{mode: 'import' | 'compare'}> = ({mode}) => {
  const {showToast} = useApp();
  const {items, saveItem} = useLocalKindStore<ContentMetricRow & {id: string; kind: string}>('notes', 'b17_pub_perf');
  const [csvRaw, setCsvRaw] = useState('Title,Period,Views,Clicks,Conversions\nLocal-First Guide,Nov-2026,4200,310,44\nLocal-First Guide,Oct-2026,3150,210,29\n2027 Trends Brief,Nov-2026,5800,490,62');
  const [errors, setErrors] = useState<string[]>([]);

  const handleParseAndImport = async () => {
    const parsed = parseContentCsvMetrics(csvRaw, {titleCol: 0, periodCol: 1, viewsCol: 2, clicksCol: 3, conversionsCol: 4});
    setErrors(parsed.errors);
    for (const r of parsed.rows) {
      await saveItem(r);
    }
    showToast(`Imported ${parsed.rows.length} rows (${parsed.duplicateCount} duplicate(s) skipped).`, 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Strict CSV analytics importer & comparison view — computes metrics strictly from uploaded or user-entered CSV figures without fabricating reach numbers." />
      {mode === 'import' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <label className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Load CSV File
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setCsvRaw(await f.text());
              }} />
            </label>
            <button type="button" onClick={() => void handleParseAndImport()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Validate & Save Rows</button>
          </div>
          <textarea rows={5} value={csvRaw} onChange={(e) => setCsvRaw(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          {errors.length > 0 && <div className="text-rose-600">{errors.join(' | ')}</div>}
        </div>
      ) : null}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-semibold">Imported Performance Rows ({items.length})</div>
        {items.length > 0 && <MiniBarSvgChart data={items.slice(0, 10).map((r) => ({label: `${r.title} (${r.period})`, value: r.views}))} unit="views" />}
      </div>
    </div>
  );
};

const RoyaltyAndPrintTools: React.FC<{mode: 'royalty' | 'cost' | 'printrun'}> = ({mode}) => {
  const [units, setUnits] = useState(2400);
  const [price, setPrice] = useState(22);
  const [model, setModel] = useState<'fixed' | 'flat-pct' | 'tiered-pct'>('tiered-pct');
  const [advance, setAdvance] = useState(1500);
  const roy = useMemo(() => calcAuthorRoyalty({unitsSold: units, basisPricePerUnit: price, model, fixedPerUnit: 2.5, flatPct: 12, tiers: [{upToUnits: 1000, ratePct: 10}, {upToUnits: null, ratePct: 15}], advancePaid: advance}), [units, price, model, advance]);

  const [demand, setDemand] = useState(1200);
  const [resPct, setResPct] = useState(10);
  const [promo, setPromo] = useState(50);
  const [fixedCost, setFixedCost] = useState(1400);
  const [unitCost, setUnitCost] = useState(4.25);
  const pr = useMemo(() => calcPrintRunScenario({forecastDemandCopies: demand, reservePct: resPct, promoAndReviewCopies: promo, fixedPrepressCost: fixedCost, unitPrintCost: unitCost}), [demand, resPct, promo, fixedCost, unitCost]);

  return (
    <div className="space-y-4 text-xs">
      {mode === 'royalty' ? (
        <>
          <SuiteNotice text="Illustrative royalty calculation worksheet only — not a financial payout or tax withholding system." />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="space-y-1"><span className="text-slate-500">Units Sold</span><input type="number" value={units} onChange={(e) => setUnits(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Net / List Price</span><input type="number" step="0.01" value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Royalty Model</span><select value={model} onChange={(e) => setModel(e.target.value as typeof model)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="tiered-pct">Tiered (10% ≤1k, 15% &gt;1k)</option><option value="flat-pct">Flat 12%</option><option value="fixed">Fixed $2.50 / unit</option></select></label>
            <label className="space-y-1"><span className="text-slate-500">Advance Recoupment</span><input type="number" value={advance} onChange={(e) => setAdvance(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-2 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{roy.grossRoyalty.toFixed(2)}</div><div className="font-sans text-slate-500">Gross Royalty Earned</div></div>
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{roy.netPayableAfterAdvance.toFixed(2)}</div><div className="font-sans text-slate-600">Net After Advance</div></div>
          </div>
        </>
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
            <label className="space-y-1"><span className="text-slate-500">Demand Copies</span><input type="number" value={demand} onChange={(e) => setDemand(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Reserve Buffer (%)</span><input type="number" value={resPct} onChange={(e) => setResPct(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Promo / Review Copies</span><input type="number" value={promo} onChange={(e) => setPromo(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Fixed Prepress / Setup</span><input type="number" value={fixedCost} onChange={(e) => setFixedCost(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-slate-500">Variable Cost / Copy</span><input type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{pr.recommendedPrintRun} copies</div><div className="font-sans text-slate-500">Recommended Run</div></div>
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{pr.totalProductionCost.toFixed(2)}</div><div className="font-sans text-slate-600">Total Production Budget</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{pr.costPerCopy.toFixed(2)} / copy</div><div className="font-sans text-slate-500">Blended Unit Cost</div></div>
          </div>
        </>
      )}
    </div>
  );
};

const PublishingDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [counts, setCounts] = useState({calendar: 0, issues: 0, manuscripts: 0, contributors: 0, distributions: 0});
  React.useEffect(() => {
    Promise.all([dbGetAll('notes'), dbGetAll('contacts')]).then(([n, c]) => {
      const k = (arr: Array<{kind?: string}>, kind: string) => arr.filter((x) => x.kind === kind).length;
      setCounts({calendar: k(n, 'b17_pub_calendar'), issues: k(n, 'b17_pub_issue'), manuscripts: k(n, 'b17_pub_manuscript'), contributors: k(c, 'b17_pub_contributor'), distributions: k(n, 'b17_pub_print_dist')});
    });
  }, []);
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {Object.entries(counts).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold font-mono">{v}</div><div className="capitalize text-slate-500">{k}</div></div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {[
          ['b17-1651-editorial-calendar-manager', 'Editorial Calendar'],
          ['b17-1658-editorial-revision-comparison', 'Revision Comparison'],
          ['b17-1661-publication-page-allocation-planner', 'Page Allocation'],
          ['b17-1666-newsletter-issue-builder', 'Newsletter Builder'],
          ['b17-1671-author-royalty-worksheet', 'Author Royalties'],
        ].map(([id, label]) => (
          <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center gap-1.5"><Newspaper className="w-3.5 h-3.5 text-blue-600" /> {label}</button>
        ))}
      </div>
    </div>
  );
};

export function renderBatch17PublishingPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!['b17-1664', 'b17-1665', 'b17-1666', 'b17-1667', 'b17-1668', 'b17-1669', 'b17-1670', 'b17-1671', 'b17-1672', 'b17-1673', 'b17-1674', 'b17-1675'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b17-1664' && <CopyrightNoticeTool />}
      {k === 'b17-1665' && (
        <GenericCrudRegister store="notes" kind="b17_pub_nl_campaign" title="Newsletter Campaign Planner" filenamePrefix="newsletter-campaigns" notice="Campaign planning register ONLY — does NOT send emails externally without your own email service provider." fields={[
          {key: 'campaignName', label: 'Campaign / Series', required: true},
          {key: 'sendDate', label: 'Planned Send Date', type: 'date', defaultValue: todayYmd()},
          {key: 'audienceSegment', label: 'Audience Segment', required: true},
          {key: 'subjectLine', label: 'Draft Subject Line', required: true},
          {key: 'status', label: 'Status', type: 'select', options: ['Planned', 'Drafting', 'Ready to Export', 'Archived']},
        ]} />
      )}
      {k === 'b17-1666' && <NewsletterBuilderTool />}
      {k === 'b17-1667' && (
        <GenericCrudRegister store="notes" kind="b17_pub_dist" title="Content Distribution Register" filenamePrefix="content-distribution" fields={[
          {key: 'contentTitle', label: 'Article / Issue Title', required: true},
          {key: 'channel', label: 'Distribution Channel', type: 'select', options: ['Website', 'Print', 'Email Newsletter', 'Social Media', 'Partner Syndication']},
          {key: 'publishedDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'verification', label: 'Confirmation', type: 'select', options: ['Manual Log Only', 'Verified Live Link']},
        ]} />
      )}
      {k === 'b17-1668' && <AnalyticsImporterAndCompareTool mode="import" />}
      {k === 'b17-1669' && <AnalyticsImporterAndCompareTool mode="compare" />}
      {k === 'b17-1670' && (
        <B15PrivacyPinGate configKey="pin_b17_pub_contrib" label="Editorial Contributor Register" notice="Freelancer rates and contact details protected locally by optional PIN.">
          <GenericCrudRegister store="contacts" kind="b17_pub_contributor" title="Editorial Contributor Register" filenamePrefix="editorial-contributors" fields={[
            {key: 'fullName', label: 'Contributor Name', required: true},
            {key: 'role', label: 'Specialty', type: 'select', options: ['Writer', 'Copyeditor', 'Illustrator', 'Photographer', 'Fact-Checker']},
            {key: 'email', label: 'Email'},
            {key: 'rateNote', label: 'Standard Rate / Terms'},
            {key: 'status', label: 'Availability', type: 'select', options: ['Active', 'On Assignment', 'Inactive']},
          ]} />
        </B15PrivacyPinGate>
      )}
      {k === 'b17-1671' && <RoyaltyAndPrintTools mode="royalty" />}
      {k === 'b17-1672' && <RoyaltyAndPrintTools mode="cost" />}
      {k === 'b17-1673' && <RoyaltyAndPrintTools mode="printrun" />}
      {k === 'b17-1674' && (
        <GenericCrudRegister store="notes" kind="b17_pub_print_dist" title="Publication Distribution Register" filenamePrefix="publication-distribution" fields={[
          {key: 'issueRef', label: 'Issue / Title', required: true},
          {key: 'outletName', label: 'Bookstore / Outlet / Hub', required: true},
          {key: 'dispatchedCopies', label: 'Dispatched Copies', type: 'number', required: true, defaultValue: 100},
          {key: 'returnedCopies', label: 'Returned Copies', type: 'number', defaultValue: 0},
          {key: 'dispatchDate', label: 'Dispatch Date', type: 'date', defaultValue: todayYmd()},
        ]} extraBadges={(it) => {
          const net = Math.max(0, Number(it.dispatchedCopies || 0) - Number(it.returnedCopies || 0));
          return <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-mono">{net} net distributed</span>;
        }} />
      )}
      {k === 'b17-1675' && <PublishingDashboardTool onOpenTool={props.onOpenTool} />}
    </ToolShell>
  );
}
