import React, {useMemo, useState} from 'react';
import {SUITES} from '../registry/suites';
import {ALL_TOOLS, getImplementationSummary} from '../registry/toolsRegistry';
import {AvailabilityLabel} from '../components/ui/AvailabilityLabel';

interface TrackerViewProps {
  onOpenTool: (toolId: string) => void;
}

export const TrackerView: React.FC<TrackerViewProps> = ({onOpenTool}) => {
  const [suiteFilter, setSuiteFilter] = useState('all');
  const [search, setSearch] = useState('');
  const summary = useMemo(() => getImplementationSummary(), []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_TOOLS.filter((t) => {
      if (suiteFilter.startsWith('batch-')) {
        if (t.batchId !== suiteFilter) return false;
      } else if (suiteFilter !== 'all' && t.suiteId !== suiteFilter) {
        return false;
      }
      if (q && !t.name.toLowerCase().includes(q) && !t.id.toLowerCase().includes(q) && !(t.batchNumber || '').includes(q)) return false;
      return true;
    }).sort((a, b) => {
      if (suiteFilter.startsWith('batch-')) {
        return Number(a.batchNumber || 9999) - Number(b.batchNumber || 9999);
      }
      return 0;
    });
  }, [suiteFilter, search]);

  const metrics = [
    {label: 'Total Registered Tool Suites/Modules', value: summary.total},
    {label: 'Implemented Tools', value: summary.implemented},
    {label: 'Verified & Tested', value: summary.tested},
    {label: 'In Progress', value: summary.inProgress},
    {label: 'Online-Dependent', value: summary.onlineDependent},
    {label: 'Device-Dependent / Android', value: summary.deviceDependent},
    {label: 'Deferred', value: summary.deferred},
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Implementation Tracker
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Central audit registry of all {SUITES.length} suites, availability classifications, dependencies, and verification status.
        </p>
      </div>

      {/* Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"
          >
            <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white font-mono">
              {m.value}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {m.label}
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter tracker by Batch #, tool ID, or name..."
          className="flex-1 h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
        />
        <select
          value={suiteFilter}
          onChange={(e) => setSuiteFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100"
        >
          <option value="all">All {SUITES.length} Suites</option>
          <option value="batch-01">Batch 01 (Tools 001–100)</option>
          <option value="batch-02">Batch 02 (Tools 101–200)</option>
          <option value="batch-03">Batch 03 (Tools 201–300)</option>
          <option value="batch-04">Batch 04 (Tools 301–400)</option>
          <option value="batch-05">Batch 05 (Tools 401–500)</option>
          <option value="batch-06">Batch 06 (Tools 501–600)</option>
          <option value="batch-07">Batch 07 (Tools 601–700)</option>
          <option value="batch-08">Batch 08 (Tools 701–800)</option>
          <option value="batch-09">Batch 09 (Tools 801–900)</option>
          <option value="batch-10">Batch 10 (Tools 901–1000)</option>
          <option value="batch-11">Batch 11 (Tools 1001–1100)</option>
          <option value="batch-12">Batch 12 (Tools 1101–1200)</option>
          <option value="batch-13">Batch 13 (Tools 1201–1300)</option>
          <option value="batch-14">Batch 14 (Tools 1301–1400)</option>
          <option value="batch-15">Batch 15 (Tools 1401–1500)</option>
          <option value="batch-16">Batch 16 (Tools 1501–1600)</option>
          <option value="batch-17">Batch 17 (Tools 1601–1700)</option>
          <option value="batch-18">Batch 18 (Tools 1701–1800)</option>
          <option value="batch-19">Batch 19 (Tools 1801–1900)</option>
          <option value="batch-20">Batch 20 (Tools 1901–2000)</option>
          <option value="batch-21">Batch 21 (Tools 2001–2100)</option>
          <option value="batch-22">Batch 22 (Tools 2101–2200)</option>
          <option value="batch-23">Batch 23 (Tools 2201–2300)</option>
          <option value="batch-24">Batch 24 (Tools 2301–2400)</option>
          <option value="batch-25">Batch 25 (Tools 2401–2500)</option>
          <option value="batch-26">Batch 26 (Tools 2501–2550)</option>
          <option value="batch-27">Batch 27 (Tool 2551 — LEGENDS)</option>
          {SUITES.map((s) => (
            <option key={s.id} value={s.id}>
              {String(s.number).padStart(2, '0')}. {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4 font-semibold">Tool ID</th>
              <th className="py-3 px-4 font-semibold">Tool Name</th>
              <th className="py-3 px-4 font-semibold">Suite</th>
              <th className="py-3 px-4 font-semibold">Availability</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((t) => (
              <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-2.5 px-4 font-mono text-xs text-slate-500">
                  {t.batchNumber ? `#${t.batchNumber} · ` : ''}{t.id}
                </td>
                <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">{t.name}</td>
                <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400">{t.category}</td>
                <td className="py-2.5 px-4">
                  <AvailabilityLabel availability={t.availability} />
                </td>
                <td className="py-2.5 px-4 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {t.status}
                </td>
                <td className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => onOpenTool(t.id)}
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    Open Tool
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
