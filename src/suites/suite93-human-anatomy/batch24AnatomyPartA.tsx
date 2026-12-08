import React, {useMemo, useState} from 'react';
import {Search} from 'lucide-react';
import {SuiteNotice} from '../../utils/batch16Shared';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  ANATOMY_STRUCTURES,
  BODY_SYSTEMS,
  JOINTS_LIST,
  MUSCLES_LIST,
  SKELETAL_BONES,
} from './batch24AnatomyData';
import {
  BrainLobesSvg,
  HeartChamberSvg,
  HumanBodyOutlineSvg,
  InteractiveSvgDiagram,
  PlanesAndDirectionsSvg,
  type DiagramPin,
} from './batch24AnatomyDiagrams';

const EDUCATIONAL_DISCLAIMER =
  'Educational anatomy & physiology reference only. Describes normal human anatomy and physiological mechanisms for learning — NOT intended for clinical diagnosis, treatment, or medical decision-making.';

const PART_A_KEYS = new Set([
  'b24-2351', 'b24-2352', 'b24-2353', 'b24-2354', 'b24-2355',
  'b24-2356', 'b24-2357', 'b24-2358', 'b24-2359', 'b24-2360',
  'b24-2361', 'b24-2362', 'b24-2363', 'b24-2364', 'b24-2365',
  'b24-2366', 'b24-2367', 'b24-2368', 'b24-2369', 'b24-2370',
  'b24-2371', 'b24-2372', 'b24-2373', 'b24-2374', 'b24-2375',
]);

const DIRECTION_TERMS = [
  {pair: 'Superior (Cranial) vs Inferior (Caudal)', meaning: 'Toward the head / upper end vs toward the feet / lower end. Example: The heart is superior to the diaphragm.'},
  {pair: 'Anterior (Ventral) vs Posterior (Dorsal)', meaning: 'Toward the front of the body vs toward the back. Example: The sternum is anterior to the heart.'},
  {pair: 'Medial vs Lateral', meaning: 'Closer to the midline vs farther from the midline. Example: The ulna is medial to the radius in anatomical position.'},
  {pair: 'Proximal vs Distal', meaning: 'Closer to a limb attachment point (trunk) vs farther away. Example: The humerus is proximal to the carpals.'},
  {pair: 'Superficial vs Deep', meaning: 'Closer to the body surface vs farther inside. Example: The epidermis is superficial to the dermis and ribs.'},
];

const CAVITIES_LIST = [
  {id: 'cav-cranial', division: 'Dorsal Cavity', name: 'Cranial Cavity', x: 130, y: 28, detail: 'Enclosed by cranial skull bones; houses the brain, meninges, and cerebrospinal fluid.'},
  {id: 'cav-vertebral', division: 'Dorsal Cavity', name: 'Vertebral (Spinal) Canal', x: 130, y: 82, detail: 'Formed by vertebral foramina (C1–L5/Sacrum); protects the spinal cord and spinal nerve roots.'},
  {id: 'cav-pleural', division: 'Ventral (Thoracic)', name: 'Pleural Cavities (L & R)', x: 112, y: 95, detail: 'Serous-lined spaces surrounding left and right lungs within the ribcage.'},
  {id: 'cav-mediastinum', division: 'Ventral (Thoracic)', name: 'Mediastinum & Pericardial Cavity', x: 130, y: 98, detail: 'Central thoracic compartment housing the heart (inside pericardium), trachea, oesophagus, and great vessels.'},
  {id: 'cav-abdominal', division: 'Ventral (Abdominopelvic)', name: 'Abdominal Cavity', x: 130, y: 136, detail: 'Inferior to thoracic diaphragm; houses stomach, liver, gallbladder, spleen, pancreas, kidneys (retroperitoneal), and intestines.'},
  {id: 'cav-pelvic', division: 'Ventral (Abdominopelvic)', name: 'Pelvic Cavity', x: 130, y: 162, detail: 'Bounded by pelvic girdle; contains urinary bladder, distal colon/rectum, and internal reproductive organs.'},
];

const CROSS_SECTIONS = {
  brain: {
    title: 'Brain Coronal Schematic Cross-Section',
    pins: [
      {id: 'cs-cortex', label: 'Cerebral Grey Matter Cortex', x: 130, y: 55, detail: 'Outer folded cortical ribbon of neuronal cell bodies (gyri and sulci) mediating higher processing.'},
      {id: 'cs-wm', label: 'Subcortical White Matter', x: 96, y: 95, detail: 'Myelinated axon tracts (including corpus callosum) interconnecting cortical regions.'},
      {id: 'cs-ventricles', label: 'Lateral Ventricles (CSF)', x: 130, y: 110, detail: 'Paired fluid-filled cavities containing choroid plexus that produces cerebrospinal fluid.'},
      {id: 'cs-thalamus', label: 'Thalamus & Basal Nuclei', x: 158, y: 122, detail: 'Deep grey-matter relay hubs routing sensory signals and modulating voluntary motor initiation.'},
    ],
  },
  thorax: {
    title: 'Thorax Transverse Cross-Section (T5–T6 Level)',
    pins: [
      {id: 'tx-sternum', label: 'Anterior Sternum', x: 130, y: 52, detail: 'Anterior midline bone anchoring costal cartilages.'},
      {id: 'tx-heart', label: 'Heart & Pericardium', x: 138, y: 96, detail: 'Anterior-left mediastinal position behind the sternum.'},
      {id: 'tx-lungs', label: 'Right & Left Lungs', x: 74, y: 112, detail: 'Paired pleural spaces occupying lateral hemithoraces.'},
      {id: 'tx-aorta', label: 'Descending Thoracic Aorta & Vertebra', x: 130, y: 164, detail: 'Posterior mediastinal aorta descending just anterior to thoracic vertebral body.'},
    ],
  },
  abdomen: {
    title: 'Abdomen Transverse Schematic (L1 Level)',
    pins: [
      {id: 'ab-liver', label: 'Liver (Right Anterior)', x: 82, y: 88, detail: 'Occupies right subphrenic and epigastric space.'},
      {id: 'ab-stomach', label: 'Stomach (Left Anterior)', x: 158, y: 88, detail: 'Sits leftward in upper quadrant adjacent to spleen.'},
      {id: 'ab-pancreas', label: 'Retroperitoneal Pancreas', x: 130, y: 118, detail: 'Crosses midline posterior to lesser peritoneal sac.'},
      {id: 'ab-kidneys', label: 'Right & Left Kidneys', x: 168, y: 154, detail: 'Paired retroperitoneal organs flanking lumbar spine.'},
    ],
  },
};

const MOVEMENT_ACTIONS = [
  {movement: 'Elbow Flexion (lifting forearm)', plane: 'Sagittal', joint: 'Humeroulnar (Hinge)', agonist: 'Biceps Brachii & Brachialis', antagonist: 'Triceps Brachii', synergist: 'Brachioradialis'},
  {movement: 'Elbow Extension (straightening arm)', plane: 'Sagittal', joint: 'Humeroulnar (Hinge)', agonist: 'Triceps Brachii', antagonist: 'Biceps Brachii', synergist: 'Anconeus'},
  {movement: 'Shoulder Abduction (raising arm laterally)', plane: 'Coronal (Frontal)', joint: 'Glenohumeral (Ball & Socket)', agonist: 'Deltoid (middle fibres) & Supraspinatus', antagonist: 'Latissimus Dorsi & Pectoralis Major', synergist: 'Serratus Anterior & Trapezius (scapular rotation)'},
  {movement: 'Knee Extension (kicking / standing)', plane: 'Sagittal', joint: 'Tibiofemoral (Modified Hinge)', agonist: 'Quadriceps Femoris', antagonist: 'Hamstrings Group', synergist: 'Tensor Fasciae Latae'},
  {movement: 'Knee Flexion (bending knee)', plane: 'Sagittal', joint: 'Tibiofemoral (Modified Hinge)', agonist: 'Hamstrings Group', antagonist: 'Quadriceps Femoris', synergist: 'Gastrocnemius & Sartorius'},
  {movement: 'Ankle Plantarflexion (tiptoe raise)', plane: 'Sagittal', joint: 'Talocrural (Hinge)', agonist: 'Gastrocnemius & Soleus', antagonist: 'Tibialis Anterior', synergist: 'Fibularis Longus & Tibialis Posterior'},
  {movement: 'Ankle Dorsiflexion (lifting toes)', plane: 'Sagittal', joint: 'Talocrural (Hinge)', agonist: 'Tibialis Anterior', antagonist: 'Gastrocnemius & Soleus', synergist: 'Extensor Digitorum Longus'},
];

const BodyAndConceptsPartA: React.FC<ToolComponentProps> = ({tool}) => {
  const k = tool.componentKey;
  const [view, setView] = useState<'anterior' | 'posterior'>('anterior');
  const [query, setQuery] = useState('');
  const [systemFilter, setSystemFilter] = useState('All');
  const [csType, setCsType] = useState<keyof typeof CROSS_SECTIONS>('brain');
  const [cmpLeft, setCmpLeft] = useState(ANATOMY_STRUCTURES[1].id);
  const [cmpRight, setCmpRight] = useState(ANATOMY_STRUCTURES[2].id);

  // Label practice state (#2358)
  const practiceTargets = useMemo(
    () => [
      {id: 'st-brain', label: 'Brain (Encephalon)', x: 130, y: 28, detail: 'Cranial cavity control centre.'},
      {id: 'st-thyroid', label: 'Thyroid Gland', x: 130, y: 58, detail: 'Anterior neck endocrine gland.'},
      {id: 'st-heart', label: 'Heart', x: 135, y: 92, detail: 'Middle mediastinum 4-chamber pump.'},
      {id: 'st-lungs', label: 'Right Lung', x: 112, y: 88, detail: 'Paired respiratory organ inside pleura.'},
      {id: 'st-liver', label: 'Liver', x: 112, y: 128, detail: 'Right upper quadrant metabolic & bile organ.'},
      {id: 'st-stomach', label: 'Stomach', x: 146, y: 130, detail: 'Left upper quadrant muscular J-organ.'},
      {id: 'st-small-intestine', label: 'Small Intestine', x: 130, y: 156, detail: 'Central nutrient absorption coils.'},
    ],
    []
  );
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [practiceScore, setPracticeScore] = useState({correct: 0, attempts: 0});
  const [practiceFeedback, setPracticeFeedback] = useState('');

  const bodyPins: DiagramPin[] = useMemo(() => {
    if (k === 'b24-2355') {
      return [
        {id: 'reg-cranial', label: 'Cranial / Cephalic', x: 130, y: 24, detail: 'Head & skull region housing brain and primary special senses.'},
        {id: 'reg-cervical', label: 'Cervical (Neck)', x: 130, y: 56, detail: 'Links head to thorax; contains C1–C7, larynx, trachea, thyroid, carotid vessels.'},
        {id: 'reg-thoracic', label: 'Thoracic (Chest)', x: 130, y: 92, detail: 'Ribcage region housing heart, lungs, oesophagus, and thymus.'},
        {id: 'reg-abdominal', label: 'Abdominal', x: 130, y: 132, detail: 'Between diaphragm and pelvic brim; houses GI viscera, liver, spleen, kidneys.'},
        {id: 'reg-pelvic', label: 'Pelvic', x: 130, y: 162, detail: 'Lower trunk bounded by pelvic bones; contains bladder and reproductive viscera.'},
        {id: 'reg-upper', label: 'Upper Limb (Brachial/Antebrachial)', x: 75, y: 112, detail: 'Shoulder, arm (humerus), forearm (radius/ulna), wrist, and hand.'},
        {id: 'reg-lower', label: 'Lower Limb (Femoral/Crural)', x: 103, y: 222, detail: 'Thigh (femur), knee (patella), leg (tibia/fibula), ankle, and foot.'},
      ];
    }
    if (k === 'b24-2356') {
      return CAVITIES_LIST.map((c) => ({id: c.id, label: c.name, x: c.x, y: c.y, detail: `${c.division}: ${c.detail}`}));
    }
    if (k === 'b24-2354') {
      return [
        {id: 'dir-sup', label: 'Superior (Cranial)', x: 130, y: 28, detail: 'Above / toward the head.'},
        {id: 'dir-med', label: 'Medial (Midline)', x: 130, y: 96, detail: 'Toward anatomical midline.'},
        {id: 'dir-lat', label: 'Lateral', x: 166, y: 96, detail: 'Away from midline.'},
        {id: 'dir-prox', label: 'Proximal (Limb)', x: 88, y: 78, detail: 'Closer to trunk attachment.'},
        {id: 'dir-dist', label: 'Distal (Limb)', x: 61, y: 168, detail: 'Farther from trunk attachment.'},
        {id: 'dir-inf', label: 'Inferior (Caudal)', x: 100, y: 292, detail: 'Below / toward the feet.'},
      ];
    }
    return ANATOMY_STRUCTURES.filter((s) => (view === 'anterior' ? s.svgPin?.view !== 'posterior' : s.svgPin?.view === 'posterior')).map((s) => ({
      id: s.id,
      label: s.name,
      x: s.svgPin ? s.svgPin.x + 30 : 130,
      y: s.svgPin ? s.svgPin.y + 8 : 100,
      detail: `${s.system} (${s.latinName}) — ${s.normalFunction}`,
      group: s.system,
    }));
  }, [k, view]);

  const [selectedPin, setSelectedPin] = useState<DiagramPin>(() => bodyPins[0]);

  const filteredStructures = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ANATOMY_STRUCTURES.filter((s) => {
      if (systemFilter !== 'All' && !s.system.toLowerCase().includes(systemFilter.toLowerCase())) return false;
      if (!q) return true;
      return `${s.name} ${s.latinName} ${s.system} ${s.region} ${s.normalFunction} ${s.structureSummary}`.toLowerCase().includes(q);
    });
  }, [query, systemFilter]);

  if (k === 'b24-2352') {
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {BODY_SYSTEMS.map((sys) => (
            <article key={sys.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">{sys.name}</h3>
                <span className="text-[11px] italic text-slate-500 dark:text-slate-400">{sys.latinNote}</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{sys.primaryFunction}</p>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold">Key Organs:</span> {sys.keyOrgans.join(' · ')}
              </div>
              <div className="text-xs text-blue-700 dark:text-blue-300 pt-1 border-t border-slate-100 dark:border-slate-800">
                <span className="font-semibold">Homeostasis Role:</span> {sys.homeostasisRole}
              </div>
            </article>
          ))}
        </div>
      </div>
    );
  }

  if (k === 'b24-2358') {
    const target = practiceTargets[practiceIdx];
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Interactive Pin Practice</h2>
            <p className="text-sm text-slate-700 dark:text-slate-200">
              Tap the pin on the anatomical diagram corresponding to: <strong className="text-blue-600 dark:text-blue-400">{target.label}</strong>
            </p>
            <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
              Score: {practiceScore.correct} / {practiceScore.attempts} correct
            </div>
            {practiceFeedback && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-800 dark:text-slate-200">
                {practiceFeedback}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setPracticeIdx((i) => (i + 1) % practiceTargets.length);
                setPracticeFeedback('');
              }}
              className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
            >
              Next Target Landmark
            </button>
          </div>
          <InteractiveSvgDiagram
            title="Click the matching anatomical pin (labels hidden during drill)"
            pins={practiceTargets.map((p) => ({...p, label: ''}))}
            selectedId=""
            onSelectPin={(pin) => {
              const ok = pin.id === target.id;
              setPracticeScore((s) => ({correct: s.correct + (ok ? 1 : 0), attempts: s.attempts + 1}));
              const chosen = practiceTargets.find((t) => t.id === pin.id);
              setPracticeFeedback(
                ok
                  ? `Correct! You selected ${target.label}. (${target.detail})`
                  : `Selected "${chosen?.label || pin.id}" instead of "${target.label}". Try again or advance.`
              );
            }}
          >
            {() => <HumanBodyOutlineSvg view="anterior" />}
          </InteractiveSvgDiagram>
        </div>
      </div>
    );
  }

  if (k === 'b24-2359') {
    const cs = CROSS_SECTIONS[csType];
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="flex flex-wrap gap-2">
          {(Object.keys(CROSS_SECTIONS) as Array<keyof typeof CROSS_SECTIONS>).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setCsType(id);
                setSelectedPin(CROSS_SECTIONS[id].pins[0]);
              }}
              className={`h-9 px-4 rounded-lg text-xs font-medium capitalize border ${
                csType === id
                  ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
              }`}
            >
              {id} Section
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <InteractiveSvgDiagram
            title={cs.title}
            viewBox="0 0 260 220"
            pins={cs.pins}
            selectedId={selectedPin.id}
            onSelectPin={setSelectedPin}
          >
            {() => (
              <g>
                <ellipse cx={130} cy={110} rx={96} ry={78} fill="#f1f5f9" stroke="#334155" strokeWidth={2} />
                <ellipse cx={130} cy={110} rx={72} ry={54} fill="rgba(148,163,184,0.16)" stroke="#64748b" strokeDasharray="4 2" />
              </g>
            )}
          </InteractiveSvgDiagram>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{selectedPin.label}</h3>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{selectedPin.detail}</p>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
              {cs.pins.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPin(p)}
                  className="block w-full text-left text-xs px-2.5 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (k === 'b24-2360') {
    const left = ANATOMY_STRUCTURES.find((s) => s.id === cmpLeft) || ANATOMY_STRUCTURES[0];
    const right = ANATOMY_STRUCTURES.find((s) => s.id === cmpRight) || ANATOMY_STRUCTURES[1];
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select value={cmpLeft} onChange={(e) => setCmpLeft(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
            {ANATOMY_STRUCTURES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={cmpRight} onChange={(e) => setCmpRight(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
            {ANATOMY_STRUCTURES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[left, right].map((st) => (
            <div key={st.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{st.name}</h3>
              <p className="text-slate-500 italic">{st.latinName} · {st.system}</p>
              <p><strong className="text-slate-800 dark:text-slate-200">Region:</strong> {st.region}</p>
              <p><strong className="text-slate-800 dark:text-slate-200">Location:</strong> {st.location}</p>
              <p><strong className="text-slate-800 dark:text-slate-200">Structure:</strong> {st.structureSummary}</p>
              <p><strong className="text-slate-800 dark:text-slate-200">Normal Function:</strong> {st.normalFunction}</p>
              <p><strong className="text-slate-800 dark:text-slate-200">Vascular / Nerve Supply:</strong> {st.supplyOrInnervation}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setView('anterior')}
              className={`h-9 px-3 rounded-lg text-xs font-medium border ${view === 'anterior' ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900' : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'}`}
            >
              Anterior View
            </button>
            <button
              type="button"
              onClick={() => setView('posterior')}
              className={`h-9 px-3 rounded-lg text-xs font-medium border ${view === 'posterior' ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900' : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'}`}
            >
              Posterior View
            </button>
          </div>
          <InteractiveSvgDiagram
            title={tool.name}
            pins={bodyPins}
            selectedId={selectedPin?.id || ''}
            onSelectPin={setSelectedPin}
          >
            {() => (
              <>
                <HumanBodyOutlineSvg view={view} />
                {k === 'b24-2354' && <PlanesAndDirectionsSvg />}
              </>
            )}
          </InteractiveSvgDiagram>
        </div>

        <div className="space-y-3">
          {selectedPin && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">Selected Landmark</div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{selectedPin.label}</h3>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{selectedPin.detail}</p>
            </div>
          )}

          {k === 'b24-2354' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Directional Terminology Pairs</h3>
              {DIRECTION_TERMS.map((d) => (
                <div key={d.pair} className="text-xs border-t border-slate-100 dark:border-slate-800 pt-2">
                  <div className="font-semibold text-slate-900 dark:text-white">{d.pair}</div>
                  <div className="text-slate-600 dark:text-slate-300">{d.meaning}</div>
                </div>
              ))}
            </div>
          )}

          {(k === 'b24-2351' || k === 'b24-2353' || k === 'b24-2357') && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search anatomical terms, organs, or Latin names..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
                <select
                  value={systemFilter}
                  onChange={(e) => setSystemFilter(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="All">All Systems</option>
                  {BODY_SYSTEMS.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                </select>
              </div>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {filteredStructures.map((st) => (
                  <div key={st.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1 text-xs">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{st.name}</span>
                      <span className="italic text-slate-500">{st.latinName}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">{st.system} · {st.region}</div>
                    <p className="text-slate-700 dark:text-slate-300">{st.normalFunction}</p>
                    <p className="text-[11px] text-slate-500">Supply: {st.supplyOrInnervation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const SkeletalAndMuscularPartA: React.FC<ToolComponentProps> = ({tool}) => {
  const k = tool.componentKey;
  const [division, setDivision] = useState<'All' | 'Axial' | 'Appendicular'>('All');
  const [search, setSearch] = useState('');
  const [selectedJointClass, setSelectedJointClass] = useState<'All' | 'Fibrous' | 'Cartilaginous' | 'Synovial'>('All');
  const [selectedMovement, setSelectedMovement] = useState(MOVEMENT_ACTIONS[0].movement);

  const skeletonPins: DiagramPin[] = useMemo(() => {
    if (k === 'b24-2363') {
      return [
        {id: 'sk-frontal', label: 'Frontal Bone', x: 130, y: 20, detail: 'Anterior forehead bone & orbital roof.'},
        {id: 'sk-parietal', label: 'Parietal Bone', x: 146, y: 24, detail: 'Forms superior & lateral roof of neurocranium.'},
        {id: 'sk-zygomatic', label: 'Zygomatic & Maxilla', x: 142, y: 34, detail: 'Cheek prominence and upper jaw housing maxillary teeth.'},
        {id: 'sk-mandible', label: 'Mandible', x: 130, y: 46, detail: 'Articulates at TMJ; only movable bone of the skull.'},
      ];
    }
    if (k === 'b24-2364') {
      return [
        {id: 'sp-cervical', label: 'Cervical (C1–C7)', x: 130, y: 58, detail: '7 neck vertebrae (Atlas C1, Axis C2 enable head nod/rotation); lordotic curve.'},
        {id: 'sp-thoracic', label: 'Thoracic (T1–T12)', x: 130, y: 98, detail: '12 rib-bearing vertebrae; kyphotic curve.'},
        {id: 'sp-lumbar', label: 'Lumbar (L1–L5)', x: 130, y: 138, detail: '5 massive weight-bearing lower back vertebrae; lordotic curve.'},
        {id: 'sp-sacrum', label: 'Sacrum & Coccyx', x: 130, y: 165, detail: '5 fused sacral + 3–5 coccygeal vertebrae articulating at SI joints.'},
      ];
    }
    if (k === 'b24-2366') {
      return [
        {id: 'm-deltoid', label: 'Deltoid', x: 90, y: 72, detail: 'Shoulder abduction, flexion, and extension.'},
        {id: 'm-pec', label: 'Pectoralis Major', x: 118, y: 86, detail: 'Adducts and medially rotates humerus.'},
        {id: 'm-biceps', label: 'Biceps Brachii', x: 78, y: 102, detail: 'Elbow flexion and forearm supination.'},
        {id: 'm-abs', label: 'Rectus Abdominis', x: 130, y: 128, detail: 'Flexes lumbar trunk and stabilises pelvis.'},
        {id: 'm-quads', label: 'Quadriceps Femoris', x: 110, y: 205, detail: 'Primary knee extensor (4 heads).'},
        {id: 'm-gastroc', label: 'Gastrocnemius / Tibialis', x: 104, y: 258, detail: 'Ankle plantarflexion (posterior) and dorsiflexion (anterior).'},
      ];
    }
    return [
      {id: 'sk-skull', label: 'Cranium & Mandible', x: 130, y: 26, detail: 'Axial skeleton: 22 skull bones.'},
      {id: 'sk-clav', label: 'Clavicle & Sternum', x: 112, y: 68, detail: 'Pectoral girdle strut & anterior ribcage shield.'},
      {id: 'sk-hum', label: 'Humerus', x: 78, y: 102, detail: 'Appendicular upper arm long bone.'},
      {id: 'sk-pelvis', label: 'Pelvic Girdle', x: 130, y: 162, detail: 'Coxal bones transferring axial load to lower limbs.'},
      {id: 'sk-femur', label: 'Femur & Patella', x: 106, y: 208, detail: 'Longest long bone & knee sesamoid cap.'},
      {id: 'sk-tibia', label: 'Tibia & Fibula', x: 104, y: 262, detail: 'Lower leg weight-bearing & ankle mortise bones.'},
    ];
  }, [k]);

  const [selectedPin, setSelectedPin] = useState<DiagramPin>(() => skeletonPins[0]);

  const filteredBones = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SKELETAL_BONES.filter((b) => {
      if (division !== 'All' && b.division !== division) return false;
      if (!q) return true;
      return `${b.name} ${b.region} ${b.shapeType} ${b.function}`.toLowerCase().includes(q);
    });
  }, [division, search]);

  const filteredMuscles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MUSCLES_LIST.filter(
      (m) => !q || `${m.name} ${m.region} ${m.primaryAction} ${m.innervation}`.toLowerCase().includes(q)
    );
  }, [search]);

  if (k === 'b24-2365') {
    const filteredJoints = JOINTS_LIST.filter(
      (j) => selectedJointClass === 'All' || j.structuralClass === selectedJointClass
    );
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="flex flex-wrap gap-2">
          {(['All', 'Fibrous', 'Cartilaginous', 'Synovial'] as const).map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => setSelectedJointClass(cls)}
              className={`h-9 px-3.5 rounded-lg text-xs font-medium border ${
                selectedJointClass === cls
                  ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
              }`}
            >
              {cls}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredJoints.map((j) => (
            <article key={j.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5 text-xs">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{j.name}</h3>
              <div className="text-slate-500">{j.structuralClass} · {j.subtype} · {j.mobility}</div>
              <p><strong className="text-slate-800 dark:text-slate-200">Examples:</strong> {j.examples.join(', ')}</p>
              <p><strong className="text-slate-800 dark:text-slate-200">Allowed Motion:</strong> {j.allowedMovements.join(' · ')}</p>
            </article>
          ))}
        </div>
      </div>
    );
  }

  if (k === 'b24-2368' || k === 'b24-2369' || k === 'b24-2370') {
    const activeMove = MOVEMENT_ACTIONS.find((m) => m.movement === selectedMovement) || MOVEMENT_ACTIONS[0];
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        {k === 'b24-2368' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Tendons (Muscle to Bone)</h3>
              <p>Dense regular connective tissue composed of parallel Type I collagen bundles transmitting active contractile tension to bone.</p>
              <p><strong>Examples:</strong> Calcaneal (Achilles) tendon, Patellar tendon, Biceps tendon, Rotator cuff tendons.</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Ligaments (Bone to Bone)</h3>
              <p>Dense regular fibrous bands stabilising joints, guiding normal arthrokinematic motion, and limiting excessive translation.</p>
              <p><strong>Examples:</strong> Anterior & Posterior Cruciate Ligaments (ACL/PCL), Medial/Lateral Collateral Ligaments (MCL/LCL).</p>
            </div>
          </div>
        )}
        {k === 'b24-2369' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Skeletal Muscle Structural Hierarchy</h3>
            <svg viewBox="0 0 600 130" className="w-full h-auto" role="img" aria-label="Skeletal muscle structural hierarchy">
              {['1. Whole Muscle (Epimysium)', '2. Fascicle (Perimysium)', '3. Muscle Fibre / Cell', '4. Myofibril', '5. Sarcomere (Actin/Myosin)'].map((lbl, idx) => (
                <g key={lbl}>
                  <rect x={10 + idx * 118} y={32} width={108} height={58} rx={8} fill="#f1f5f9" stroke="#0284c7" strokeWidth={1.5} />
                  <text x={64 + idx * 118} y={64} textAnchor="middle" fontSize={8.5} fontWeight={600} fill="#0f172a">{lbl}</text>
                </g>
              ))}
            </svg>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              During sliding-filament contraction, myosin heads bind actin thin filaments using ATP hydrolysis, pulling Z-discs closer together while A-band length stays constant.
            </p>
          </div>
        )}
        {k === 'b24-2370' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <label className="block text-xs space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Select Joint Movement</span>
              <select
                value={selectedMovement}
                onChange={(e) => setSelectedMovement(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {MOVEMENT_ACTIONS.map((m) => <option key={m.movement} value={m.movement}>{m.movement}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3"><strong>Joint & Plane:</strong> {activeMove.joint} · {activeMove.plane}</div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3"><strong>Agonist (Prime Mover):</strong> {activeMove.agonist}</div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3"><strong>Antagonist (Opposing):</strong> {activeMove.antagonist}</div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3"><strong>Synergist / Stabiliser:</strong> {activeMove.synergist}</div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <InteractiveSvgDiagram title={tool.name} pins={skeletonPins} selectedId={selectedPin?.id || ''} onSelectPin={setSelectedPin}>
          {() => <HumanBodyOutlineSvg view="anterior" />}
        </InteractiveSvgDiagram>
        <div className="space-y-3">
          {selectedPin && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1 text-xs">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{selectedPin.label}</h3>
              <p className="text-slate-700 dark:text-slate-300">{selectedPin.detail}</p>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={k === 'b24-2366' || k === 'b24-2367' ? 'Search muscles, actions, nerves...' : 'Search bones, shape, region...'}
                className="flex-1 min-w-[160px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              {(k === 'b24-2361' || k === 'b24-2362') && (
                <select value={division} onChange={(e) => setDivision(e.target.value as typeof division)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs">
                  <option value="All">All Divisions (206)</option>
                  <option value="Axial">Axial (80)</option>
                  <option value="Appendicular">Appendicular (126)</option>
                </select>
              )}
            </div>

            {k === 'b24-2366' || k === 'b24-2367' ? (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {filteredMuscles.map((m) => (
                  <div key={m.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-white">{m.name} · {m.region}</div>
                    <div><strong>Origin:</strong> {m.origin}</div>
                    <div><strong>Insertion:</strong> {m.insertion}</div>
                    <div><strong>Action:</strong> {m.primaryAction}</div>
                    <div className="text-slate-500">Nerve: {m.innervation} · Antagonist: {m.antagonist}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {filteredBones.map((b) => (
                  <div key={b.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                    <div className="flex justify-between font-semibold text-slate-900 dark:text-white">
                      <span>{b.name}</span>
                      <span className="font-mono tabular-nums text-slate-500">Count: {b.countInBody}</span>
                    </div>
                    <div className="text-slate-500">{b.division} · {b.region} · {b.shapeType}</div>
                    <p>{b.function}</p>
                    <p className="text-[11px] text-slate-500">Articulations: {b.articulations}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const OrgansPartA: React.FC<ToolComponentProps> = ({tool}) => {
  const k = tool.componentKey;
  const pins: DiagramPin[] = useMemo(() => {
    if (k === 'b24-2371') {
      return [
        {id: 'br-frontal', label: 'Frontal Lobe', x: 78, y: 88, detail: 'Executive planning, voluntary motor cortex (precentral gyrus), and expressive speech (Broca area).'},
        {id: 'br-parietal', label: 'Parietal Lobe', x: 152, y: 74, detail: 'Primary somatosensory cortex (postcentral gyrus) & spatial orientation.'},
        {id: 'br-occipital', label: 'Occipital Lobe', x: 196, y: 122, detail: 'Primary visual processing cortex.'},
        {id: 'br-temporal', label: 'Temporal Lobe', x: 126, y: 148, detail: 'Auditory cortex, Wernicke language comprehension, and hippocampal memory.'},
        {id: 'br-cerebellum', label: 'Cerebellum', x: 174, y: 192, detail: 'Motor coordination, fine timing, posture, and equilibrium.'},
        {id: 'br-stem', label: 'Brainstem (Midbrain/Pons/Medulla)', x: 138, y: 215, detail: 'Autonomic vital centres (breathing, heart rate, blood pressure) and cranial nerve nuclei.'},
      ];
    }
    if (k === 'b24-2373') {
      return [
        {id: 'ht-ra', label: 'Right Atrium', x: 76, y: 102, detail: 'Receives deoxygenated systemic venous blood via SVC, IVC, and coronary sinus.'},
        {id: 'ht-rv', label: 'Right Ventricle', x: 76, y: 194, detail: 'Pumps deoxygenated blood through pulmonary valve into pulmonary trunk.'},
        {id: 'ht-la', label: 'Left Atrium', x: 176, y: 102, detail: 'Receives oxygenated pulmonary venous blood from 4 pulmonary veins.'},
        {id: 'ht-lv', label: 'Left Ventricle', x: 176, y: 194, detail: 'Thick-walled chamber pumping oxygenated blood across aortic valve into systemic aorta.'},
      ];
    }
    if (k === 'b24-2375') {
      return [
        {id: 'rp-nasal', label: 'Nasal Cavity & Pharynx', x: 130, y: 32, detail: 'Warms, humidifies, and filters inspired air.'},
        {id: 'rp-trachea', label: 'Larynx & Trachea', x: 130, y: 60, detail: 'C-shaped hyaline cartilage rings maintain open airway.'},
        {id: 'rp-bronchi', label: 'Primary Bronchi & Alveoli', x: 108, y: 92, detail: 'Conducting bronchi branch into alveolar sacs for O2/CO2 diffusion.'},
        {id: 'rp-diaph', label: 'Diaphragm', x: 130, y: 120, detail: 'Primary dome-shaped muscle driving negative-pressure ventilation.'},
      ];
    }
    return [
      {id: 'cv-arteries', label: 'Arteries & Arterioles', x: 112, y: 92, detail: 'High-pressure elastic & muscular vessels conducting blood away from heart; arterioles govern peripheral resistance.'},
      {id: 'cv-caps', label: 'Capillary Beds', x: 72, y: 125, detail: 'Single-endothelial-cell microvessels mediating O2, CO2, nutrient, and fluid exchange.'},
      {id: 'cv-veins', label: 'Veins & Venules', x: 148, y: 135, detail: 'Low-pressure capacitance vessels with one-way venous valves returning blood to right atrium.'},
    ];
  }, [k]);

  const [selectedPin, setSelectedPin] = useState<DiagramPin>(() => pins[0]);

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <InteractiveSvgDiagram
          title={tool.name}
          viewBox={k === 'b24-2371' || k === 'b24-2373' ? '0 0 260 270' : '0 0 260 320'}
          pins={pins}
          selectedId={selectedPin?.id || ''}
          onSelectPin={setSelectedPin}
        >
          {() => (
            <>
              {k === 'b24-2371' && <BrainLobesSvg />}
              {k === 'b24-2373' && <HeartChamberSvg />}
              {(k === 'b24-2372' || k === 'b24-2374' || k === 'b24-2375') && <HumanBodyOutlineSvg view="anterior" />}
            </>
          )}
        </InteractiveSvgDiagram>

        <div className="space-y-3">
          {selectedPin && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">Selected Anatomical Structure</div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{selectedPin.label}</h3>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{selectedPin.detail}</p>
            </div>
          )}

          {k === 'b24-2372' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Nervous System Divisions</h3>
              <p><strong>Central Nervous System (CNS):</strong> Brain & Spinal Cord (integration & command).</p>
              <p><strong>Peripheral Nervous System (PNS):</strong> 12 Cranial + 31 Spinal nerve pairs divided into Somatic (voluntary skeletal muscle) and Autonomic (Sympathetic fight/flight vs Parasympathetic rest/digest).</p>
              <p><strong>Neuron Components:</strong> Dendrites (receptive input) -&gt; Soma (cell body) -&gt; Axon Hillock -&gt; Myelinated Axon (Schwann/oligodendrocyte saltatory conduction) -&gt; Axon Terminals.</p>
            </div>
          )}

          {k === 'b24-2374' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Dual Circulatory Circuits</h3>
              <p><strong>Pulmonary Circuit:</strong> Right Ventricle -&gt; Pulmonary Trunk/Arteries -&gt; Pulmonary Capillaries (CO2 unloaded, O2 loaded) -&gt; Pulmonary Veins -&gt; Left Atrium.</p>
              <p><strong>Systemic Circuit:</strong> Left Ventricle -&gt; Aorta -&gt; Systemic Arteries -&gt; Organ Capillary Beds -&gt; SVC / IVC -&gt; Right Atrium.</p>
            </div>
          )}

          {k === 'b24-2375' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Conducting vs Respiratory Zones</h3>
              <p><strong>Conducting Zone:</strong> Nose, pharynx, larynx, trachea, bronchi, terminal bronchioles (filters, warms, humidifies; zero gas exchange).</p>
              <p><strong>Respiratory Zone:</strong> Respiratory bronchioles, alveolar ducts, alveoli (~70 m^2 surface area; passive partial-pressure O2/CO2 diffusion).</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export function renderBatch24AnatomyPartA(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!PART_A_KEYS.has(k)) return null;
  if (Number(k.replace('b24-', '')) <= 2360) return <BodyAndConceptsPartA {...props} />;
  if (Number(k.replace('b24-', '')) <= 2370) return <SkeletalAndMuscularPartA {...props} />;
  return <OrgansPartA {...props} />;
}
