import React, {useMemo, useState} from 'react';
import {Copy, Plus, Radio, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {buildCsv, createSharedReminderB14, daysBetweenYmd, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {
  COUNTRY_DIAL_RULES,
  calcInternationalCallCost,
  calcTelecomDataPlan,
  compareMobileDataPackages,
  countSmsSegments,
  normalizePhoneNumber,
  renderSmsTemplate,
  type CallingRateEntry,
  type MobilePackageInput,
} from './batch16TelecomEngines';

const DEFAULT_RATES: CallingRateEntry[] = [
  {id: 'r-us', country: 'United States / Canada', operatorPlan: 'Standard IDD', ratePerMinute: 0.08, connectionFee: 0.05, billingIncrementSec: 60, currency: 'USD', rateUpdatedDate: '2026-01-15'},
  {id: 'r-gb', country: 'United Kingdom', operatorPlan: 'Standard IDD', ratePerMinute: 0.12, connectionFee: 0.05, billingIncrementSec: 60, currency: 'USD', rateUpdatedDate: '2026-01-15'},
  {id: 'r-in', country: 'India', operatorPlan: 'Asia Pack', ratePerMinute: 0.04, connectionFee: 0.00, billingIncrementSec: 60, currency: 'USD', rateUpdatedDate: '2026-01-15'},
  {id: 'r-au', country: 'Australia', operatorPlan: 'Standard IDD', ratePerMinute: 0.14, connectionFee: 0.05, billingIncrementSec: 30, currency: 'USD', rateUpdatedDate: '2026-01-15'},
  {id: 'r-jp', country: 'Japan', operatorPlan: 'Standard IDD', ratePerMinute: 0.18, connectionFee: 0.05, billingIncrementSec: 60, currency: 'USD', rateUpdatedDate: '2026-01-15'},
];

const PhoneNormaliserTool: React.FC = () => {
  const {showToast} = useApp();
  const [raw, setRaw] = useState('+44 (0) 20 7946 0921');
  const [iso2, setIso2] = useState('GB');
  const [batchRaw, setBatchRaw] = useState('');
  const res = useMemo(() => normalizePhoneNumber(raw, iso2), [raw, iso2]);
  const batchLines = useMemo(
    () =>
      batchRaw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 100)
        .map((line) => ({input: line, ...normalizePhoneNumber(line, iso2)})),
    [batchRaw, iso2]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        tone="blue"
        text="Format normalisation only: transforms numbers to E.164, RFC 3966, international, and national formats offline. Does NOT verify active carrier registration or HLR status."
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="sm:col-span-2 block space-y-1">
          <span className="font-medium text-slate-600 dark:text-slate-400">Raw Phone Number</span>
          <input value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="block space-y-1">
          <span className="font-medium text-slate-600 dark:text-slate-400">Default Country (if no +prefix)</span>
          <select value={iso2} onChange={(e) => setIso2(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {COUNTRY_DIAL_RULES.map((c) => (
              <option key={c.iso2} value={c.iso2}>{c.name} (+{c.dialCode})</option>
            ))}
          </select>
        </label>
      </div>

      {!res.ok ? (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-700 dark:text-rose-300">{res.error}</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            ['E.164', res.e164],
            ['RFC 3966 URI', res.rfc3966],
            ['International Display', res.internationalFormatted],
            ['National Display', res.nationalFormatted],
          ].map(([label, val]) => (
            <div key={label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
              <div className="text-[11px] text-slate-500">{label}</div>
              <div className="font-mono font-semibold text-sm flex items-center justify-between gap-2">
                <span className="truncate">{val}</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(val);
                    showToast(`Copied ${label}.`, 'success');
                  }}
                  className="text-blue-600 hover:underline shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {res.ok && (
        <div className={`text-xs font-medium ${res.plausibleLength ? 'text-emerald-600' : 'text-amber-600'}`}>
          Detected Region: {res.countryName} · {res.lengthNote}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold">Batch Normaliser (one number per line)</span>
          {batchLines.length > 0 && (
            <button
              type="button"
              onClick={() => downloadText(buildCsv(['Input', 'Country', 'E.164', 'RFC3966', 'Plausible'], batchLines.map((b) => [b.input, b.countryIso2, b.e164, b.rfc3966, b.plausibleLength])), 'normalised-phones.csv', 'text/csv')}
              className="text-blue-600 hover:underline font-medium"
            >
              Export CSV
            </button>
          )}
        </div>
        <textarea rows={3} value={batchRaw} onChange={(e) => setBatchRaw(e.target.value)} placeholder={'07911 123456\n+1 (415) 555-0199\n+91-9876543210'} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {batchLines.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-1.5 pr-3">Input</th><th className="py-1.5 pr-3">E.164</th><th className="py-1.5 pr-3">National</th><th className="py-1.5">Check</th></tr></thead>
              <tbody>
                {batchLines.map((b, i) => (
                  <tr key={i} className="border-b border-slate-100 dark:border-slate-800/60 font-mono">
                    <td className="py-1.5 pr-3">{b.input}</td>
                    <td className="py-1.5 pr-3">{b.ok ? b.e164 : b.error}</td>
                    <td className="py-1.5 pr-3">{b.nationalFormatted}</td>
                    <td className="py-1.5 font-sans">{b.ok ? (b.plausibleLength ? 'OK' : 'Check length') : 'Invalid'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

const CallingCostTool: React.FC = () => {
  const {items: customRates, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; country: string; operatorPlan: string; ratePerMinute: number; connectionFee: number; billingIncrementSec: 1 | 30 | 60; currency: string; rateUpdatedDate: string}>('finance', 'b16_tel_rate');
  const rates = customRates.length ? customRates : DEFAULT_RATES;
  const [selectedId, setSelectedId] = useState(rates[0].id);
  const chosen = rates.find((r) => r.id === selectedId) || rates[0];
  const [mins, setMins] = useState(8);
  const [secs, setSecs] = useState(25);
  const [overrideRate, setOverrideRate] = useState<string>('');
  const [newCountry, setNewCountry] = useState('');
  const [newRate, setNewRate] = useState(0.15);

  const effRate = overrideRate !== '' ? Number(overrideRate) : chosen.ratePerMinute;
  const calc = useMemo(
    () => calcInternationalCallCost({durationMinutes: mins, durationSeconds: secs, ratePerMinute: effRate, connectionFee: chosen.connectionFee, billingIncrementSec: chosen.billingIncrementSec}),
    [mins, secs, effRate, chosen]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={`Indicative local rate table (Last table metadata update: ${chosen.rateUpdatedDate}). Operator tariffs change frequently — verify or save your carrier's exact rate below.`} />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <label className="sm:col-span-2 block space-y-1">
          <span className="font-medium text-slate-500">Destination & Plan</span>
          <select value={chosen.id} onChange={(e) => setSelectedId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {rates.map((r) => (
              <option key={r.id} value={r.id}>{r.country} — {r.operatorPlan} ({r.currency} {r.ratePerMinute}/min)</option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="font-medium text-slate-500">Minutes</span>
          <input type="number" min={0} value={mins} onChange={(e) => setMins(Number(e.target.value))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="block space-y-1">
          <span className="font-medium text-slate-500">Seconds</span>
          <input type="number" min={0} max={59} value={secs} onChange={(e) => setSecs(Number(e.target.value))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="block space-y-1">
          <span className="font-medium text-slate-500">Custom Rate/min Override</span>
          <input type="number" step="0.001" placeholder={String(chosen.ratePerMinute)} value={overrideRate} onChange={(e) => setOverrideRate(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>

      {calc.ok ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{calc.rawSeconds}s → {calc.billedSeconds}s</div><div className="text-slate-500">Increment ({chosen.billingIncrementSec}s)</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{chosen.currency} {calc.usageCost.toFixed(2)}</div><div className="text-slate-500">Usage Cost</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{chosen.currency} {chosen.connectionFee.toFixed(2)}</div><div className="text-slate-500">Connection Fee</div></div>
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold font-mono text-blue-700 dark:text-blue-300">{chosen.currency} {calc.totalCost.toFixed(2)}</div><div className="text-blue-700/80 dark:text-blue-300/80">Estimated Total</div></div>
        </div>
      ) : (
        <div className="text-rose-600">{calc.error}</div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold">Save Custom Carrier Rate Entry</div>
        <div className="flex flex-wrap gap-2">
          <input value={newCountry} onChange={(e) => setNewCountry(e.target.value)} placeholder="Country & Plan" className="flex-1 min-w-[160px] h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" step="0.01" value={newRate} onChange={(e) => setNewRate(Number(e.target.value))} className="w-24 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button
            type="button"
            onClick={() => {
              if (!newCountry.trim()) return;
              void saveItem({country: newCountry.trim(), operatorPlan: 'User Custom', ratePerMinute: newRate, connectionFee: 0, billingIncrementSec: 60, currency: 'USD', rateUpdatedDate: todayYmd()});
              setNewCountry('');
            }}
            className="h-8 px-3 rounded bg-blue-600 text-white font-semibold"
          >
            Add Rate
          </button>
          {customRates.map((cr) => (
            <button key={cr.id} type="button" onClick={() => void removeItem(cr.id)} className="h-8 px-2.5 rounded border border-rose-300 text-rose-600">
              Delete {cr.country}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

const SmsCounterTool: React.FC = () => {
  const [text, setText] = useState('Hi Alex, your order #4829 arrives today at 14:30. Reply STOP to opt out.');
  const info = useMemo(() => countSmsSegments(text), [text]);
  return (
    <div className="space-y-4 text-xs">
      <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type SMS text here to inspect GSM-7 vs UCS-2 segments..." className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm" />
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{info.encoding}</div><div className="text-slate-500">Detected Encoding</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{info.segments}</div><div className="text-slate-500">SMS Segments</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{info.unitCount}</div><div className="text-slate-500">{info.encoding === 'GSM-7' ? 'Septets (ext=2)' : 'UTF-16 Units'}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{info.perSegmentLimit}</div><div className="text-slate-500">Limit / Segment</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{info.remainingInCurrentSegment}</div><div className="text-slate-500">Remaining Units</div></div>
      </div>
      {info.nonGsmChars.length > 0 && (
        <SuiteNotice text={`UCS-2 triggered by non-GSM-7 characters: ${info.nonGsmChars.map((c) => `"${c}"`).join(', ')}. Removing or replacing these restores 160/153 GSM-7 limits.`} />
      )}
      {info.extendedGsmChars.length > 0 && (
        <SuiteNotice tone="blue" text={`GSM-7 extended characters used (${info.extendedGsmChars.join(' ')}) — each consumes 2 septets because of the escape byte.`} />
      )}
    </div>
  );
};

const SmsTemplateManagerTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; name: string; category: string; body: string}>('notes', 'b16_tel_sms_tpl');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Appointment');
  const [body, setBody] = useState('Hello {recipient}, your appointment is scheduled for {date}. Ref: {ref}');
  const [vars, setVars] = useState<Record<string, string>>({recipient: 'Jordan', date: todayYmd(), ref: 'REF-104'});
  const rendered = useMemo(() => renderSmsTemplate(body, vars), [body, vars]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Template Name (e.g. Delivery Alert)" className="sm:col-span-2 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {rendered.placeholders.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {rendered.placeholders.map((p) => (
              <label key={p} className="block space-y-1">
                <span className="text-[11px] text-slate-500">Variable {'{' + p + '}'}</span>
                <input value={vars[p] ?? ''} onChange={(e) => setVars({...vars, [p]: e.target.value})} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
            ))}
          </div>
        )}
        <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3 border border-slate-200 dark:border-slate-800 space-y-1">
          <div className="font-semibold">Live Preview ({rendered.smsCount.encoding} · {rendered.smsCount.segments} segment(s) · {rendered.smsCount.unitCount} units)</div>
          <div className="font-mono">{rendered.rendered}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (!name.trim()) { showToast('Template name required.', 'error'); return; }
              void saveItem({name: name.trim(), category, body});
              setName('');
              showToast('Template saved.', 'success');
            }}
            className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Save Template
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(rendered.rendered);
              showToast('Rendered SMS copied.', 'success');
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700"
          >
            Copy Rendered Message
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold">Saved Templates ({items.length})</div>
        {items.map((t) => (
          <div key={t.id} className="flex items-start justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <div>
              <div className="font-semibold">{t.name} <span className="text-slate-400">({t.category})</span></div>
              <div className="text-slate-500 font-mono">{t.body}</div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button type="button" onClick={() => setBody(t.body)} className="text-blue-600 hover:underline">Load</button>
              <button type="button" onClick={() => void removeItem(t.id)} className="text-rose-600 hover:underline">Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const DataPlannerTool: React.FC = () => {
  const [hdMins, setHdMins] = useState(45);
  const [sdMins, setSdMins] = useState(30);
  const [browseMins, setBrowseMins] = useState(90);
  const [videoCallMins, setVideoCallMins] = useState(25);
  const [extraGb, setExtraGb] = useState(5);
  const [capGb, setCapGb] = useState(60);

  const res = useMemo(
    () =>
      calcTelecomDataPlan({
        monthlyCapGb: capGb,
        extraDownloadsGbPerMonth: extraGb,
        activities: [
          {label: 'HD Video Streaming (~2,500 MB/h)', minutesPerDay: hdMins, mbPerHour: 2500},
          {label: 'SD / Audio Streaming (~700 MB/h)', minutesPerDay: sdMins, mbPerHour: 700},
          {label: 'Social & Web Browsing (~180 MB/h)', minutesPerDay: browseMins, mbPerHour: 180},
          {label: 'Video Calls (~1,100 MB/h)', minutesPerDay: videoCallMins, mbPerHour: 1100},
        ],
      }),
    [hdMins, sdMins, browseMins, videoCallMins, extraGb, capGb]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        {[
          ['HD Video (min/day)', hdMins, setHdMins],
          ['SD/Music (min/day)', sdMins, setSdMins],
          ['Web/Social (min/day)', browseMins, setBrowseMins],
          ['Video Calls (min/day)', videoCallMins, setVideoCallMins],
          ['Extra Downloads (GB/mo)', extraGb, setExtraGb],
          ['Monthly Plan Cap (GB)', capGb, setCapGb],
        ].map(([label, val, setter]) => (
          <label key={String(label)} className="block space-y-1">
            <span className="text-slate-500">{String(label)}</span>
            <input type="number" min={0} value={Number(val)} onChange={(e) => (setter as React.Dispatch<React.SetStateAction<number>>)(Number(e.target.value))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        ))}
      </div>
      {res.ok && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.dailyMb} MB</div><div className="text-slate-500">Avg Daily Usage</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.monthlyGb} GB</div><div className="text-slate-500">Projected 30-Day</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className={`text-lg font-bold font-mono ${res.overCap ? 'text-rose-600' : 'text-emerald-600'}`}>{res.remainingGb} GB</div><div className="text-slate-500">{res.overCap ? 'Over Cap' : 'Headroom'}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{res.utilisationPct}%</div><div className="text-slate-500">Cap Utilisation</div></div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <MiniBarSvgChart data={res.breakdown.map((b) => ({label: b.label.split(' (')[0], value: b.monthlyGb}))} unit="GB" />
          </div>
        </>
      )}
    </div>
  );
};

const PackageComparatorTool: React.FC = () => {
  const [packages, setPackages] = useState<MobilePackageInput[]>([
    {id: 'p1', operator: 'Carrier A', planName: 'Monthly 28d 42GB', price: 12, dataGb: 42, validityDays: 28, callsIncluded: 'Unlimited'},
    {id: 'p2', operator: 'Carrier B', planName: 'Quarterly 84d 168GB', price: 32, dataGb: 168, validityDays: 84, callsIncluded: 'Unlimited'},
    {id: 'p3', operator: 'Carrier C', planName: 'Booster 30d 30GB', price: 10, dataGb: 30, validityDays: 30, callsIncluded: '1000 min'},
  ]);
  const [op, setOp] = useState('');
  const [name, setName] = useState('');
  const [price, setPrice] = useState(15);
  const [gb, setGb] = useState(50);
  const [days, setDays] = useState(30);
  const compared = useMemo(() => compareMobileDataPackages(packages), [packages]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Calculates cost/GB and 30-day normalised equivalent from user-entered mobile offers only — does not scrape live operator tariff pages." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-end">
        <label className="space-y-1"><span className="text-slate-500">Operator</span><input value={op} onChange={(e) => setOp(e.target.value)} placeholder="Carrier" className="block w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Plan</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Plan name" className="block w-36 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Price</span><input type="number" step="0.01" value={price} onChange={(e) => setPrice(Number(e.target.value))} className="block w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Data (GB)</span><input type="number" step="0.1" value={gb} onChange={(e) => setGb(Number(e.target.value))} className="block w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Validity (days)</span><input type="number" value={days} onChange={(e) => setDays(Number(e.target.value))} className="block w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <button
          type="button"
          onClick={() => {
            if (!name.trim() || gb <= 0 || days <= 0) return;
            setPackages([...packages, {id: makeB14Id('pkg'), operator: op || 'Carrier', planName: name, price, dataGb: gb, validityDays: days}]);
            setName('');
          }}
          className="h-8 px-3 rounded bg-blue-600 text-white font-semibold"
        >
          <Plus className="w-3.5 h-3.5 inline" /> Add Plan
        </button>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-2 pr-3">Operator / Plan</th><th className="py-2 pr-3">Price</th><th className="py-2 pr-3">Data</th><th className="py-2 pr-3">Cost / GB</th><th className="py-2 pr-3">30d Eqv Cost</th><th className="py-2 pr-3">GB / Day</th><th className="py-2" /></tr></thead>
          <tbody>
            {compared.map((p, idx) => (
              <tr key={p.id} className="border-b border-slate-100 dark:border-slate-800">
                <td className="py-2 pr-3 font-medium">{p.operator} — {p.planName} {idx === 0 && <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded bg-emerald-100 text-emerald-700">Best / GB</span>}</td>
                <td className="py-2 pr-3 font-mono">{p.price}</td>
                <td className="py-2 pr-3 font-mono">{p.dataGb} GB / {p.validityDays}d</td>
                <td className="py-2 pr-3 font-mono font-bold">{p.costPerGb.toFixed(2)}</td>
                <td className="py-2 pr-3 font-mono">{p.costPer30Days.toFixed(2)}</td>
                <td className="py-2 pr-3 font-mono">{p.gbPerDay}</td>
                <td className="py-2 text-right"><button type="button" onClick={() => setPackages(packages.filter((x) => x.id !== p.id))} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const SignalObservationTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; recordedAt: string; location: string; operator: string; netType: string; rssiDbm: number; bars: number; notes: string}>('environment', 'b16_tel_signal');
  const [loc, setLoc] = useState('Home Office Desk');
  const [op, setOp] = useState('Primary SIM');
  const [netType, setNetType] = useState('5G NSA');
  const [dbm, setDbm] = useState(-89);
  const [bars, setBars] = useState(3);
  const [notes, setNotes] = useState('');

  const netApi = typeof navigator !== 'undefined' ? (navigator as unknown as {connection?: {effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean}}).connection : undefined;

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Web browsers do not grant raw cellular RSRP/RSSI tower hardware telemetry. Log manual signal observations here; read-only Network Information hints appear below only if exposed by your browser." />
      {netApi && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-wrap gap-4 font-mono">
          <span>Browser hint: effectiveType={netApi.effectiveType || 'n/a'}</span>
          <span>downlink≈{netApi.downlink ?? 'n/a'} Mbps</span>
          <span>rtt≈{netApi.rtt ?? 'n/a'} ms</span>
        </div>
      )}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <input value={loc} onChange={(e) => setLoc(e.target.value)} placeholder="Location" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input value={op} onChange={(e) => setOp(e.target.value)} placeholder="Operator" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <select value={netType} onChange={(e) => setNetType(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          {['5G SA', '5G NSA', '4G LTE', '3G UMTS', 'Wi-Fi Calling', 'No Service'].map((o) => <option key={o}>{o}</option>)}
        </select>
        <input type="number" min={-140} max={-30} value={dbm} onChange={(e) => setDbm(Number(e.target.value))} placeholder="dBm (-140..-30)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <input type="number" min={0} max={5} value={bars} onChange={(e) => setBars(Number(e.target.value))} placeholder="Bars (0-5)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observation notes" className="col-span-2 sm:col-span-4 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button
          type="button"
          onClick={() => {
            if (!Number.isFinite(dbm) || dbm > -20 || dbm < -150) { showToast('Signal dBm typically falls between -140 and -30.', 'error'); return; }
            void saveItem({recordedAt: new Date().toISOString().slice(0, 16).replace('T', ' '), location: loc, operator: op, netType, rssiDbm: dbm, bars, notes});
            setNotes('');
            showToast('Signal reading logged.', 'success');
          }}
          className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-1"
        >
          <Radio className="w-3.5 h-3.5" /> Log Reading
        </button>
      </div>
      {items.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="font-semibold">Recent Signal Levels (Bars 0–5 / Quality)</div>
          <MiniBarSvgChart data={items.slice(0, 10).map((it) => ({label: `${it.location} (${it.rssiDbm} dBm)`, value: it.bars}))} unit="bars" />
          <div className="space-y-1">
            {items.map((it) => (
              <div key={it.id} className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800">
                <span>{it.recordedAt} · <strong>{it.location}</strong> · {it.operator} · {it.netType} · <span className="font-mono">{it.rssiDbm} dBm ({it.bars}/5)</span></span>
                <button type="button" onClick={() => void removeItem(it.id)} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export function renderBatch16TelecomPartA(props: ToolComponentProps): React.ReactElement | null {
  const {showToast} = useApp();
  const k = props.tool.componentKey;
  if (!['b16-1501', 'b16-1502', 'b16-1503', 'b16-1504', 'b16-1505', 'b16-1506', 'b16-1507', 'b16-1508', 'b16-1509', 'b16-1510', 'b16-1511'].includes(k)) return null;

  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b16-1501' && <PhoneNormaliserTool />}
      {k === 'b16-1502' && <CallingCostTool />}
      {k === 'b16-1503' && <SmsCounterTool />}
      {k === 'b16-1504' && <SmsTemplateManagerTool />}
      {k === 'b16-1505' && <DataPlannerTool />}
      {k === 'b16-1506' && <PackageComparatorTool />}
      {k === 'b16-1507' && (
        <GenericCrudRegister
          store="finance"
          kind="b16_tel_recharge"
          title="Data Recharge & Expiry Tracker"
          filenamePrefix="data-recharges"
          notice="Track prepaid/postpaid pack allowances, validity expiry dates, and manually logged data consumed. Does not connect to carrier portals."
          fields={[
            {key: 'operator', label: 'Operator / SIM', required: true},
            {key: 'planName', label: 'Pack Name', required: true},
            {key: 'amountPaid', label: 'Amount Paid', type: 'number', defaultValue: 0},
            {key: 'allowanceGb', label: 'Data Allowance (GB)', type: 'number', required: true, defaultValue: 28},
            {key: 'usedGb', label: 'Manual Used (GB)', type: 'number', defaultValue: 0},
            {key: 'startDate', label: 'Recharge Date', type: 'date', defaultValue: todayYmd()},
            {key: 'expiryDate', label: 'Expiry Date', type: 'date', required: true, defaultValue: todayYmd()},
          ]}
          extraBadges={(it) => {
            const left = daysBetweenYmd(todayYmd(), String(it.expiryDate || todayYmd()));
            const remGb = Math.max(0, Number(it.allowanceGb || 0) - Number(it.usedGb || 0)).toFixed(1);
            return (
              <button
                type="button"
                onClick={() => {
                  void createSharedReminderB14({title: `Recharge Expiry: ${it.planName}`, description: `${it.operator} (${remGb} GB left)`, date: String(it.expiryDate)});
                  showToast('Shared expiry reminder created.', 'success');
                }}
                className={`px-2 py-0.5 rounded font-mono ${left <= 3 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}
              >
                {left}d · {remGb} GB (+Rem)
              </button>
            );
          }}
        />
      )}
      {k === 'b16-1508' && (
        <GenericCrudRegister
          store="contacts"
          kind="b16_tel_sim"
          title="SIM Card Register"
          filenamePrefix="sim-register"
          notice="Privacy Policy: NEVER enter SIM PINs, PUK codes, or security passwords here. Only store masked last-4 digits, carrier name, and assigned device."
          validateBeforeSave={(draft) => {
            const notes = String(draft.notes || '').toLowerCase();
            if (/\bpuk\b|\bpin\b\s*[:=]\s*\d{4}/i.test(notes)) return 'Do not store SIM PINs or PUK codes inside SIM Register notes.';
            return null;
          }}
          fields={[
            {key: 'nickname', label: 'SIM Nickname', required: true, placeholder: 'Work Primary'},
            {key: 'operator', label: 'Operator', required: true},
            {key: 'device', label: 'Assigned Device', required: true},
            {key: 'last4Number', label: 'Phone / ICCID Last 4', maskDisplay: true, placeholder: '0491'},
            {key: 'simType', label: 'Type', type: 'select', options: ['eSIM', 'Physical Nano-SIM', 'Data-Only SIM']},
            {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Standby', 'Suspended', 'Deactivated']},
            {key: 'notes', label: 'Notes (no PIN/PUK)', type: 'textarea', hideInTable: true},
          ]}
        />
      )}
      {k === 'b16-1509' && (
        <GenericCrudRegister
          store="business"
          kind="b16_tel_complaint"
          title="Telecom Service Complaint Register"
          filenamePrefix="telecom-complaints"
          fields={[
            {key: 'ticketRef', label: 'Operator Ticket Ref', required: true},
            {key: 'operator', label: 'Operator', required: true},
            {key: 'submittedDate', label: 'Submitted Date', type: 'date', defaultValue: todayYmd()},
            {key: 'issueCategory', label: 'Issue', type: 'select', options: ['Network Dropouts', 'Billing Dispute', 'Roaming', 'Broadband Speed', 'Porting / MNP', 'Other']},
            {key: 'status', label: 'Status', type: 'select', options: ['Open', 'Escalated', 'Awaiting Operator', 'Resolved', 'Closed']},
            {key: 'followUpAction', label: 'Follow-up Action', type: 'textarea', hideInTable: true},
          ]}
        />
      )}
      {k === 'b16-1510' && (
        <GenericCrudRegister
          store="environment"
          kind="b16_tel_outage"
          title="Telecom Outage Log"
          filenamePrefix="telecom-outages"
          fields={[
            {key: 'serviceName', label: 'Service / Carrier', required: true},
            {key: 'startIso', label: 'Outage Start (YYYY-MM-DD HH:MM)', required: true, placeholder: '2026-12-04 09:15'},
            {key: 'endIso', label: 'Outage End (or Ongoing)', placeholder: '2026-12-04 11:45'},
            {key: 'scope', label: 'Impact Scope', type: 'select', options: ['Total Outage', 'Voice Only', 'Mobile Data', 'Fixed Broadband', 'SMS Delays']},
            {key: 'notes', label: 'Cause / Notes', type: 'textarea', hideInTable: true},
          ]}
          extraBadges={(it) => {
            const s = Date.parse(String(it.startIso || '').replace(' ', 'T'));
            const e = Date.parse(String(it.endIso || '').replace(' ', 'T'));
            if (Number.isFinite(s) && Number.isFinite(e) && e >= s) {
              const mins = Math.round((e - s) / 60000);
              return <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-mono">{Math.floor(mins / 60)}h {mins % 60}m</span>;
            }
            return <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600">Ongoing / Unparsed</span>;
          }}
        />
      )}
      {k === 'b16-1511' && <SignalObservationTool />}
    </ToolShell>
  );
}
