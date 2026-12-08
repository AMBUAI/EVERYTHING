import React, {useMemo, useState} from 'react';
import {Download} from 'lucide-react';
import {SuiteNotice} from '../../utils/batch16Shared';
import {buildCsv, todayYmd} from '../../utils/batch14Shared';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {useApp} from '../../storage/settingsContext';
import {
  AMMUNITION_MUSEUM_COLLECTIONS,
  AMMO_EVOLUTION,
  CALIBRE_NAMING_GUIDE,
  FIREARM_CLASSES,
  FIREARM_GLOSSARY,
  HISTORICAL_FIREARMS,
  MILITARY_TECH_MILESTONES,
  SAFE_STORAGE_PRINCIPLES,
  ACCIDENT_PREVENTION_RULES,
  SHOTGUN_GAUGE_CHART,
  type HistoricalFirearmEntry,
  type MilitaryTechMilestone,
} from './batch25ArmsData';
import {CartridgeAnatomyDiagramSvg, WeaponEvolutionTimelineSvg} from './batch25ArmsDiagrams';

const FirearmsExplorerPanel: React.FC<{
  title: string;
  subtitle: string;
  fixedCategory?: HistoricalFirearmEntry['category'];
  defaultEraFilter?: string;
}> = ({title, subtitle, fixedCategory, defaultEraFilter = 'All'}) => {
  const {showToast} = useApp();
  const [search, setSearch] = useState('');
  const [eraFilter, setEraFilter] = useState(defaultEraFilter);
  const [selectedId, setSelectedId] = useState<string>('');

  const baseItems = useMemo(() => {
    if (fixedCategory === 'Pistol') {
      return HISTORICAL_FIREARMS.filter((f) => f.category === 'Pistol' || f.name.includes('Wheel-Lock'));
    }
    if (fixedCategory) return HISTORICAL_FIREARMS.filter((f) => f.category === fixedCategory);
    return HISTORICAL_FIREARMS;
  }, [fixedCategory]);

  const eras = useMemo(() => ['All', ...Array.from(new Set(baseItems.map((i) => i.era)))], [baseItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseItems
      .filter((item) => {
        if (eraFilter !== 'All' && item.era !== eraFilter) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.origin.toLowerCase().includes(q) ||
          item.ignitionSystem.toLowerCase().includes(q) ||
          item.historicalContext.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.yearIntroduced - b.yearIntroduced);
  }, [baseItems, eraFilter, search]);

  const active = filtered.find((f) => f.id === selectedId) || filtered[0] || null;

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <SuiteNotice
        tone="blue"
        text="Strictly educational & museum-archival reference. Covers historical classification, ignition eras, and provenance—no construction, modification, or operational guidance."
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
            <p className="text-slate-500 dark:text-slate-400">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              downloadText(
                buildCsv(
                  ['Name', 'Year', 'Origin', 'Category', 'Ignition', 'Source'],
                  filtered.map((f) => [f.name, f.yearIntroduced, f.origin, f.category, f.ignitionSystem, f.sourceCitation])
                ),
                `historical-firearms-${todayYmd()}.csv`,
                'text/csv;charset=utf-8'
              );
              showToast('Archival table exported to CSV.', 'success');
            }}
            className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by model, origin, or ignition..."
            className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <select
            value={eraFilter}
            onChange={(e) => setEraFilter(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {eras.map((er) => (
              <option key={er} value={er}>
                {er}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
            {filtered.map((item) => {
              const isSelected = active?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="font-semibold text-slate-900 dark:text-white">{item.name}</div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                    c. {item.yearIntroduced} · {item.origin} · {item.ignitionSystem}
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 && <div className="text-slate-500 py-4">No historical entries match the current filter.</div>}
          </div>

          <div className="lg:col-span-7">
            {active ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-4 space-y-3">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wide text-blue-600 dark:text-blue-400">
                    {active.era} · c. {active.yearIntroduced}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{active.name}</h3>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Origin: {active.origin} · Classification: {active.museumClassification}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Ignition / Lock Family</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">{active.ignitionSystem}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Museum Category</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">{active.category}</div>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">Historical Context</div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{active.historicalContext}</p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">Archival & Museum Note</div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{active.museumNote}</p>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                  Source attribution: {active.sourceCitation}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

const ClassificationGuidePanel: React.FC<{group: 'Firearm' | 'Ammunition'; title: string}> = ({group, title}) => {
  const rows = FIREARM_CLASSES.filter((c) => c.group === group);
  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <SuiteNotice
        tone="blue"
        text="Academic museum & statutory classification reference only. Describes high-level historical categories and defining visual/archival traits."
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {rows.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5 bg-slate-50/50 dark:bg-slate-950/50">
              <div className="font-bold text-sm text-slate-900 dark:text-white">{r.category}</div>
              <div className="text-[11px] text-slate-500">Origin: {r.historicalOrigin}</div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{r.distinguishingTraits}</p>
              <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-800">
                Museum examples: {r.archivalExamples}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const TerminologyDictionaryPanel: React.FC<{
  title: string;
  domainFilter?: 'Firearm History' | 'Ammunition Science' | 'Military History' | 'All';
}> = ({title, domainFilter = 'All'}) => {
  const [search, setSearch] = useState('');
  const [domain, setDomain] = useState<string>(domainFilter);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FIREARM_GLOSSARY.filter((g) => {
      if (domain !== 'All' && g.domain !== domain) return false;
      if (!q) return true;
      return g.term.toLowerCase().includes(q) || g.definition.toLowerCase().includes(q);
    });
  }, [domain, search]);

  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter terms..."
            className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <select
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="All">All Domains</option>
            <option value="Firearm History">Firearm History</option>
            <option value="Ammunition Science">Ammunition Science</option>
            <option value="Military History">Military History</option>
          </select>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.map((item) => (
            <div key={item.term} className="py-3 space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-bold text-sm text-slate-900 dark:text-white">{item.term}</span>
                <span className="text-[11px] text-slate-500 font-mono">
                  {item.domain} · {item.eraNote}
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{item.definition}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const CartridgeAnatomyTool: React.FC = () => {
  const [selectedPart, setSelectedPart] = useState('rim');
  const explanations: Record<string, {title: string; body: string}> = {
    rim: {
      title: 'Headstamp & Base / Rim Geometry',
      body: 'In museum archival practice, the flat base carries stamped year, arsenal, and nominal calibre designations used by historians to date historic cartridges.',
    },
    primer: {
      title: 'Primer Concept (Historical Ignition Evolution)',
      body: 'In 19th-century metallic cartridges, Alexander Forsyth’s percussion discovery evolved into integral rimfire rims and centrally seated centre-fire pockets. No chemical compositions or loading procedures are presented here.',
    },
    case: {
      title: 'Outer Case / Hull',
      body: 'Historically progressed from wrapped paper tubes to spun copper (1850s) and drawn brass (1860s onward) to keep contents dry during storage.',
    },
    propellant: {
      title: 'Internal Chamber (Historical Context Only)',
      body: 'Housed loose black powder in pre-1886 paper/metallic designs before transitioning to nitrocellulose smokeless formats around 1886 (Poudre B). No chemical recipes or measurements are included.',
    },
    projectile: {
      title: 'Projectile / Bullet Profile',
      body: 'Shifted chronologically from cast round lead balls (smoothbores) to conical expanding Minié profiles (1849) and spitzer shapes in the early 1900s.',
    },
  };
  const info = explanations[selectedPart] || explanations.rim;

  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <SuiteNotice
        tone="amber"
        text="Educational Museum Terminology Only: This diagram illustrates high-level external terms. It deliberately omits dimensions, load tables, propellant chemistry, assembly, or reloading data."
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Cartridge Anatomy Reference (Educational Diagram)</h2>
        <p className="text-slate-500">Click any labelled element in the diagram or buttons below to read its museum terminology note.</p>
        <CartridgeAnatomyDiagramSvg selectedPart={selectedPart} onSelectPart={setSelectedPart} />
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(explanations).map(([k, v]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSelectedPart(k)}
              className={`h-8 px-3 rounded-lg border text-[11px] font-medium ${
                selectedPart === k
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {v.title.split(' (')[0]}
            </button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1">
          <div className="font-bold text-sm text-slate-900 dark:text-white">{info.title}</div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{info.body}</p>
        </div>
      </div>
    </div>
  );
};

const MilitaryTechDomainPanel: React.FC<{
  title: string;
  domain?: MilitaryTechMilestone['domain'];
}> = ({title, domain}) => {
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined);
  const items = useMemo(
    () =>
      MILITARY_TECH_MILESTONES.filter((m) => !domain || m.domain === domain).sort((a, b) => a.year - b.year),
    [domain]
  );
  const highlighted = items.find((i) => i.year === selectedYear);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
          <p className="text-slate-500">Click any milestone on the chronology line or inspect curated archival entries below.</p>
        </div>
        <WeaponEvolutionTimelineSvg
          items={items.map((i) => ({year: i.year, label: i.title}))}
          activeYear={selectedYear}
          onSelectYear={setSelectedYear}
        />
        {highlighted && (
          <div className="rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 p-3">
            <div className="font-bold text-slate-900 dark:text-white">
              {highlighted.year} — {highlighted.title}
            </div>
            <p className="text-slate-600 dark:text-slate-300 mt-1">{highlighted.historicalSignificance}</p>
          </div>
        )}
        <div className="space-y-2.5">
          {items.map((m) => (
            <div key={m.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/40 dark:bg-slate-950/40 space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-bold text-sm text-slate-900 dark:text-white">{m.title}</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-500">
                  {m.year} · {m.domain} · {m.countryOrRegion}
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{m.historicalSignificance}</p>
              <div className="text-[11px] text-slate-500">Museum citation: {m.source}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export function renderBatch25ArmsPartA({tool}: ToolComponentProps): React.ReactNode | null {
  switch (tool.componentKey) {
    case 'b25-2401':
      return (
        <FirearmsExplorerPanel
          title="Firearms History Explorer"
          subtitle="Chronological interactive museum explorer from 14th-century handgonnes to 20th-century service arms."
        />
      );
    case 'b25-2402':
      return (
        <FirearmsExplorerPanel
          title="Historical Firearm Catalogue"
          subtitle="Filter, search, and export museum-documented historical firearms records."
        />
      );
    case 'b25-2403':
      return <ClassificationGuidePanel group="Firearm" title="Firearm Classification Guide (Archival & Taxonomic)" />;
    case 'b25-2404':
      return (
        <FirearmsExplorerPanel
          title="Pistol History Explorer"
          subtitle="Evolution from 16th-century wheel-lock pistols to early self-loading museum designs."
          fixedCategory="Pistol"
        />
      );
    case 'b25-2405':
      return (
        <FirearmsExplorerPanel
          title="Rifle History Explorer"
          subtitle="Development of rifled long arms from Baker flintlocks through lever and bolt-action milestones."
          fixedCategory="Rifle"
        />
      );
    case 'b25-2406':
      return (
        <FirearmsExplorerPanel
          title="Shotgun History Explorer"
          subtitle="Smoothbore sporting history from Victorian boxlocks to early repeating smoothbore mechanisms."
          fixedCategory="Shotgun"
        />
      );
    case 'b25-2407':
      return (
        <FirearmsExplorerPanel
          title="Revolver History Explorer"
          subtitle="Transition from 1836 percussion cap revolvers to late-19th-century metallic cartridge cylinders."
          fixedCategory="Percussion & Revolver"
        />
      );
    case 'b25-2408': {
      const sorted = [...HISTORICAL_FIREARMS].sort((a, b) => a.yearIntroduced - b.yearIntroduced);
      return (
        <div className="max-w-5xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Military Firearms Timeline (1326–1936)</h2>
            <WeaponEvolutionTimelineSvg items={sorted.map((s) => ({year: s.yearIntroduced, label: s.name}))} />
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {sorted.map((s) => (
                <div key={s.id} className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                  <div>
                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400 mr-2">c. {s.yearIntroduced}</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{s.name}</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {s.origin} · {s.ignitionSystem}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }
    case 'b25-2409':
      return (
        <FirearmsExplorerPanel
          title="Famous Historical Firearms Reference"
          subtitle="Notable museum specimens including Brown Bess, Charleville 1777, Dreyse Needle Gun, SMLE, and M1 Garand."
          fixedCategory="Military Service Arm"
        />
      );
    case 'b25-2410':
      return <TerminologyDictionaryPanel title="Firearm Terminology Dictionary (Historical & Museum Terms)" domainFilter="Firearm History" />;
    case 'b25-2411':
    case 'b25-2420':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <SuiteNotice
            tone="blue"
            text="Covers historical patent milestones and museum preservation eras only. Omits chemical recipes, manufacturing, and loading figures."
          />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {tool.componentKey === 'b25-2420' ? 'Ammunition History Timeline' : 'Ammunition History Explorer'}
            </h2>
            <div className="space-y-2.5">
              {AMMO_EVOLUTION.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{a.eraName}</span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {a.period} · {a.origin}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{a.archivalDescription}</p>
                  <div className="text-[11px] text-slate-500">Museum significance: {a.museumSignificance}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2412':
      return <ClassificationGuidePanel group="Ammunition" title="Ammunition Classification Guide (Rimfire, Centre-Fire & Shotshell History)" />;
    case 'b25-2413':
      return <CartridgeAnatomyTool />;
    case 'b25-2414':
      return <TerminologyDictionaryPanel title="Cartridge Terminology Dictionary" domainFilter="Ammunition Science" />;
    case 'b25-2415':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <SuiteNotice
            tone="blue"
            text="Explains historical imperial vs metric calibre naming conventions for museum & cataloguing literacy. No ballistic or load tables are provided."
          />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Calibre Terminology Reference</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-3">Designation</th>
                    <th className="py-2 pr-3">Naming Convention</th>
                    <th className="py-2 pr-3">Origin Year</th>
                    <th className="py-2">Explanation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {CALIBRE_NAMING_GUIDE.map((c) => (
                    <tr key={c.designation}>
                      <td className="py-2 pr-3 font-mono font-semibold text-slate-900 dark:text-white">{c.designation}</td>
                      <td className="py-2 pr-3 text-slate-500">{c.convention}</td>
                      <td className="py-2 pr-3 font-mono tabular-nums">{c.originYear}</td>
                      <td className="py-2 text-slate-600 dark:text-slate-300">{c.namingExplanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    case 'b25-2416':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Shotgun Gauge Reference (Historical 1-lb Lead Sphere Rule)</h2>
            <p className="text-slate-600 dark:text-slate-300">
              Traditional shotgun gauge denotes how many equal spheres of pure lead weighing one avoirdupois pound (453.59 g) fit the smoothbore barrel diameter—meaning smaller numbers represent wider bores.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-3">Gauge</th>
                    <th className="py-2 pr-3">Historical Weight Basis</th>
                    <th className="py-2 pr-3">Nominal Bore</th>
                    <th className="py-2">Museum Context</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {SHOTGUN_GAUGE_CHART.map((g) => (
                    <tr key={g.gauge}>
                      <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">{g.gauge}</td>
                      <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{g.historicalBasis}</td>
                      <td className="py-2 pr-3 font-mono tabular-nums text-blue-600 dark:text-blue-400">{g.nominalBoreMm}</td>
                      <td className="py-2 text-slate-500">{g.historicalContext}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    case 'b25-2417':
    case 'b25-2418':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {tool.componentKey === 'b25-2417' ? 'Historical Ammunition Catalogue' : 'Ammunition Museum Explorer'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {AMMUNITION_MUSEUM_COLLECTIONS.map((col) => (
                <div key={col.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white">{col.archive}</div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {col.location} · {col.period}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{col.notes}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2419':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <SuiteNotice
            tone="amber"
            text="Educational awareness summary only. Does not replace certified safety courses, statutory licensing training, or emergency services guidance."
          />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Ammunition Safety & Deterioration Education</h2>
            <div className="space-y-2.5">
              {[...SAFE_STORAGE_PRINCIPLES, ...ACCIDENT_PREVENTION_RULES].map((s) => (
                <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {s.topic} — {s.title}
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{s.principle}</p>
                  <p className="text-[11px] text-slate-500">{s.guidanceNote} (Source: {s.sourceAttribution})</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2421':
      return <MilitaryTechDomainPanel title="Military Weapons History Explorer (General Historical Survey)" />;
    case 'b25-2422':
      return <MilitaryTechDomainPanel title="Artillery History Explorer" domain="Artillery" />;
    case 'b25-2423':
      return (
        <FirearmsExplorerPanel
          title="Military Small Arms Museum"
          subtitle="Service rifles, flintlocks, and pistols preserved across international national war museums."
          fixedCategory="Military Service Arm"
        />
      );
    case 'b25-2424':
      return <MilitaryTechDomainPanel title="Armoured Vehicle History" domain="Armoured Vehicles" />;
    case 'b25-2425':
      return <MilitaryTechDomainPanel title="Military Aircraft History" domain="Military Aircraft" />;
    case 'b25-2426':
      return <MilitaryTechDomainPanel title="Naval Technology History" domain="Naval Technology" />;
    case 'b25-2427':
      return <MilitaryTechDomainPanel title="Military Communications History" domain="Military Communications" />;
    case 'b25-2428':
      return <MilitaryTechDomainPanel title="Military Uniform History" domain="Military Uniforms" />;
    case 'b25-2429':
      return <MilitaryTechDomainPanel title="Military Equipment Catalogue (Compasses, Optics & Field Dressings)" domain="Field Equipment" />;
    case 'b25-2430':
      return <MilitaryTechDomainPanel title="Military Technology Timeline (1765–1940+)" />;
    default:
      return null;
  }
}
