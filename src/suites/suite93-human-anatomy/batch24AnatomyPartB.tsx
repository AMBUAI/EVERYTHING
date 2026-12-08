import React, {useEffect, useMemo, useState} from 'react';
import {Download, Plus, Shuffle, Trash2} from 'lucide-react';
import {ALL_TOOLS} from '../../registry/toolsRegistry';
import {useApp} from '../../storage/settingsContext';
import {todayYmd} from '../../utils/batch14Shared';
import {SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  ANATOMY_QUESTION_BANK,
  ANATOMY_STRUCTURES,
  BODY_SYSTEMS,
  HORMONES_LIST,
} from './batch24AnatomyData';
import {
  Anatomy3DCanvasViewer,
  BreathingSimulatorSvg,
  HeartChamberSvg,
  HumanBodyOutlineSvg,
  InteractiveSvgDiagram,
  ReflexArcSvg,
  type DiagramPin,
} from './batch24AnatomyDiagrams';

const EDUCATIONAL_DISCLAIMER =
  'Educational anatomy & physiology reference only. Describes normal human anatomy and physiological mechanisms for study purposes — NOT intended for clinical diagnosis, treatment, or medical decision-making.';

const PART_B_KEYS = new Set([
  'b24-2376', 'b24-2377', 'b24-2378', 'b24-2379', 'b24-2380',
  'b24-2381', 'b24-2382', 'b24-2383', 'b24-2384', 'b24-2385',
  'b24-2386', 'b24-2387', 'b24-2388', 'b24-2389', 'b24-2390',
  'b24-2391', 'b24-2392', 'b24-2393', 'b24-2394', 'b24-2395',
  'b24-2396', 'b24-2397', 'b24-2398', 'b24-2399', 'b24-2400',
]);

interface FlashcardProgressRecord {
  id: string;
  kind: 'anat_flashcard_state';
  cardId: string;
  status: 'known' | 'review';
  updatedAt: string;
}

interface QuizScoreRecord {
  id: string;
  kind: 'anat_quiz_score';
  mode: 'quiz' | 'exam';
  system: string;
  score: number;
  total: number;
  date: string;
}

interface RevisionNoteRecord {
  id: string;
  kind: 'anat_revision_note';
  title: string;
  system: string;
  content: string;
  updatedAt: string;
}

function cryptoShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  const rand = new Uint32Array(copy.length);
  crypto.getRandomValues(rand);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = rand[i] % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

const SensoryAndSystemExplorersPartB: React.FC<ToolComponentProps> = ({tool}) => {
  const k = tool.componentKey;

  const pins: DiagramPin[] = useMemo(() => {
    if (k === 'b24-2382') {
      return [
        {id: 'sk-epidermis', label: 'Epidermis (Stratified Squamous)', x: 130, y: 52, detail: 'Avascular outer layer with stratum basale melanocytes and keratinised stratum corneum barrier.'},
        {id: 'sk-dermis', label: 'Dermis (Collagen/Elastin)', x: 130, y: 112, detail: 'Vascular connective layer housing hair follicles, sebaceous glands, sweat glands, and tactile corpuscles.'},
        {id: 'sk-hypo', label: 'Hypodermis (Subcutaneous Adipose)', x: 130, y: 174, detail: 'Insulation, shock absorption, and energy storage anchoring skin to fascia.'},
      ];
    }
    if (k === 'b24-2383') {
      return [
        {id: 'ey-cornea', label: 'Cornea & Anterior Chamber', x: 56, y: 110, detail: 'Transparent refractive dome (~2/3 of eye optical focusing power) backed by aqueous humour.'},
        {id: 'ey-iris', label: 'Iris & Pupil', x: 84, y: 88, detail: 'Smooth-muscle diaphragm regulating light aperture (pupil diameter).'},
        {id: 'ey-lens', label: 'Crystalline Lens', x: 106, y: 110, detail: 'Adjustable biconvex protein lens altered by ciliary muscle for near/far accommodation.'},
        {id: 'ey-retina', label: 'Retina & Fovea Centralis', x: 196, y: 110, detail: 'Photoreceptor sheet (rods for dim vision, cones concentrated at fovea for high-acuity colour).'},
        {id: 'ey-optic', label: 'Optic Nerve (CN II)', x: 226, y: 126, detail: 'Exits at optic disc carrying retinal ganglion axons to lateral geniculate nucleus.'},
      ];
    }
    if (k === 'b24-2384') {
      return [
        {id: 'ea-pinna', label: 'External Pinna & Acoustic Meatus', x: 46, y: 108, detail: 'Elastic cartilage funnel directing sound waves toward tympanic membrane.'},
        {id: 'ea-tymp', label: 'Tympanic Membrane (Eardrum)', x: 96, y: 110, detail: 'Vibrates in proportion to sound pressure waves.'},
        {id: 'ea-ossicles', label: 'Ossicles (Malleus, Incus, Stapes)', x: 132, y: 98, detail: 'Three tiny middle-ear bones amplifying vibration onto the oval window.'},
        {id: 'ea-cochlea', label: 'Cochlea & Vestibular Semicircular Canals', x: 188, y: 110, detail: 'Cochlea transduces frequency via hair cells (CN VIII); semicircular canals sense angular acceleration.'},
      ];
    }
    if (k === 'b24-2386') {
      return [
        {id: 'ce-membrane', label: 'Plasma Membrane (Phospholipid Bilayer)', x: 130, y: 36, detail: 'Selective barrier with transmembrane channels, pumps, and receptors.'},
        {id: 'ce-nucleus', label: 'Nucleus & Nucleolus', x: 130, y: 110, detail: 'Double-membraned genome archive coordinating transcription and ribosome assembly.'},
        {id: 'ce-mito', label: 'Mitochondria', x: 78, y: 134, detail: 'Site of citric acid cycle and oxidative phosphorylation generating ATP.'},
        {id: 'ce-er', label: 'Rough & Smooth Endoplasmic Reticulum', x: 176, y: 94, detail: 'Ribosome-studded Rough ER folds secretory proteins; Smooth ER handles lipid synthesis & Ca2+ storage.'},
        {id: 'ce-golgi', label: 'Golgi Apparatus & Lysosomes', x: 164, y: 154, detail: 'Modifies, sorts, and packages vesicles; lysosomes digest macromolecules.'},
      ];
    }
    return [
      {id: 'vis-digest', label: 'Alimentary Tract / Liver / Pancreas', x: 120, y: 128, detail: 'Digests nutrients mechanically & enzymatically; liver produces bile and processes portal venous blood.'},
      {id: 'vis-renal', label: 'Kidneys, Ureters & Bladder', x: 130, y: 158, detail: 'Filters ~180 L/day filtrate via ~2 million nephrons, preserving fluid and acid-base balance.'},
      {id: 'vis-lymph', label: 'Lymphatic Vessels, Spleen & Thymus', x: 146, y: 102, detail: 'Recovers interstitial fluid and supports T-cell maturation (thymus) & antigen surveillance.'},
    ];
  }, [k]);

  const [selectedPin, setSelectedPin] = useState<DiagramPin>(() => pins[0]);

  if (k === 'b24-2381') {
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Female Reproductive System (Educational Overview)</h3>
            <p><strong>Primary Gonads:</strong> Paired ovaries producing oocytes and secreting oestrogen and progesterone under FSH/LH regulation.</p>
            <p><strong>Conducting & Gestational Structures:</strong> Uterine (Fallopian) tubes with fimbriae transport oocytes to the muscular uterus (perimetrium, myometrium, cyclic endometrium) and cervix/vagina.</p>
          </article>
          <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Male Reproductive System (Educational Overview)</h3>
            <p><strong>Primary Gonads:</strong> Paired testes containing seminiferous tubules (spermatogenesis) and Leydig interstitial cells (testosterone synthesis).</p>
            <p><strong>Ducts & Accessory Glands:</strong> Epididymis (maturation), vas deferens, seminal vesicles, prostate gland, and bulbourethral glands contribute nutrient-rich alkaline seminal fluid.</p>
          </article>
        </div>
      </div>
    );
  }

  if (k === 'b24-2385') {
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Human Blood Composition (Normal Centifuged Fractions)</h2>
          <div className="h-9 rounded-lg overflow-hidden flex border border-slate-300 dark:border-slate-700 text-xs font-semibold">
            <div style={{width: '55%'}} className="bg-amber-200 text-amber-950 flex items-center justify-center">Plasma (~55%)</div>
            <div style={{width: '1%'}} className="bg-slate-200 text-slate-900" title="Buffy Coat (~1% WBCs & Platelets)" />
            <div style={{width: '44%'}} className="bg-rose-600 text-white flex items-center justify-center">Erythrocytes / Haematocrit (~44%)</div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
              <strong>Plasma (~55%)</strong>
              <p>~91.5% water, ~7% plasma proteins (albumin, globulins, fibrinogen), and ~1.5% electrolytes, nutrients, gases, and hormones.</p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
              <strong>Erythrocytes (Red Blood Cells)</strong>
              <p>Biconcave anucleate discs packed with haemoglobin (~280M molecules/cell) transporting O2 and assisting CO2 buffering.</p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
              <strong>Leukocytes (White Blood Cells, &lt;1% Buffy Coat)</strong>
              <p>Neutrophils, lymphocytes (B/T/NK), monocytes, eosinophils, and basophils executing innate & adaptive immunity.</p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
              <strong>Thrombocytes (Platelets)</strong>
              <p>Megakaryocyte cytoplasmic fragments initiating primary haemostatic platelet plug formation.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (k === 'b24-2387') {
    const tissues = [
      {name: 'Epithelial Tissue', subtypes: 'Simple squamous/cuboidal/columnar, Stratified squamous, Pseudostratified ciliated', role: 'Covers surfaces, lines hollow cavities, forms glands, mediates selective absorption, secretion, and protection.'},
      {name: 'Connective Tissue', subtypes: 'Loose areolar, Adipose, Dense regular/irregular, Cartilage (hyaline/elastic/fibro), Bone, Blood', role: 'Binds, supports, insulates, stores energy, and transports fluids via extracellular matrix (ECM).'},
      {name: 'Muscle Tissue', subtypes: 'Skeletal (striated voluntary), Cardiac (striated involuntary + intercalated discs), Smooth (non-striated involuntary)', role: 'Excitability and contractility generating movement, cardiac pumping, and visceral peristalsis.'},
      {name: 'Nervous Tissue', subtypes: 'Neurons (excitable electrical signalling) & Neuroglia (astrocytes, oligodendrocytes, Schwann, microglia)', role: 'Detects stimuli, integrates sensory information, and propagates action potentials.'},
    ];
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tissues.map((t) => (
            <div key={t.name} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t.name}</h3>
              <p><strong>Major Subtypes:</strong> {t.subtypes}</p>
              <p><strong>Primary Functions:</strong> {t.role}</p>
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
        <InteractiveSvgDiagram
          title={tool.name}
          viewBox={k === 'b24-2382' || k === 'b24-2383' || k === 'b24-2384' || k === 'b24-2386' ? '0 0 260 220' : '0 0 260 320'}
          pins={pins}
          selectedId={selectedPin?.id || ''}
          onSelectPin={setSelectedPin}
        >
          {() => (
            <>
              {k === 'b24-2382' && (
                <g>
                  <rect x={20} y={30} width={220} height={38} fill="#fde68a" stroke="#b45309" />
                  <rect x={20} y={68} width={220} height={82} fill="#fecdd3" stroke="#be123c" />
                  <rect x={20} y={150} width={220} height={50} fill="#fef08a" stroke="#ca8a04" />
                </g>
              )}
              {k === 'b24-2383' && (
                <g>
                  <circle cx={140} cy={110} r={76} fill="#f8fafc" stroke="#334155" strokeWidth={3} />
                  <path d="M64 110 A38 48 0 0 1 82 70" fill="none" stroke="#0284c7" strokeWidth={4} />
                  <ellipse cx={106} cy={110} rx={10} ry={28} fill="#bae6fd" stroke="#0369a1" />
                  <path d="M210 96 L248 118 L248 134 L210 124" fill="#fde047" stroke="#ca8a04" />
                </g>
              )}
              {k === 'b24-2384' && (
                <g>
                  <rect x={44} y={96} width={56} height={26} rx={8} fill="#fde68a" stroke="#b45309" />
                  <ellipse cx={100} cy={109} rx={4} ry={18} fill="#94a3b8" />
                  <path d="M104 109 L126 96 L146 106 L162 106" fill="none" stroke="#475569" strokeWidth={4} />
                  <circle cx={190} cy={110} r={28} fill="none" stroke="#0284c7" strokeWidth={5} />
                </g>
              )}
              {k === 'b24-2386' && (
                <g>
                  <ellipse cx={130} cy={110} rx={96} ry={78} fill="#f1f5f9" stroke="#0284c7" strokeWidth={3} />
                  <circle cx={130} cy={110} r={28} fill="rgba(99,102,241,0.22)" stroke="#4f46e5" strokeWidth={2} />
                  <ellipse cx={78} cy={134} rx={16} ry={9} fill="rgba(249,115,22,0.3)" stroke="#ea580c" />
                </g>
              )}
              {(k === 'b24-2376' || k === 'b24-2377' || k === 'b24-2378' || k === 'b24-2379' || k === 'b24-2380') && (
                <HumanBodyOutlineSvg view="anterior" />
              )}
            </>
          )}
        </InteractiveSvgDiagram>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {selectedPin && (
            <>
              <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">Selected Landmark</div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{selectedPin.label}</h3>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{selectedPin.detail}</p>
            </>
          )}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
            {k === 'b24-2377' && (
              <p><strong>Biliary & Pancreatic Convergence:</strong> Bile formed by hepatocytes drains via left/right hepatic ducts -&gt; common hepatic duct (+ cystic duct from gallbladder) -&gt; common bile duct, joining main pancreatic duct at hepatopancreatic ampulla of Vater into duodenum.</p>
            )}
            {k === 'b24-2378' && (
              <p><strong>Nephron Segment Order:</strong> Glomerular filtration -&gt; Proximal Convoluted Tubule (~65% reabsorption) -&gt; Loop of Henle (countercurrent multiplier) -&gt; Distal Convoluted Tubule -&gt; Collecting Duct (ADH fine water control).</p>
            )}
            {k === 'b24-2379' && (
              <p><strong>Major Glands:</strong> Hypothalamus, Pituitary (Anterior/Posterior), Thyroid, 4 Parathyroids, Adrenal Cortex/Medulla, Pancreatic Islets, Pineal, and Gonads.</p>
            )}
            {k === 'b24-2380' && (
              <p><strong>Lymphatic Drainage:</strong> Right lymphatic duct drains right upper quadrant of body; Thoracic duct drains remaining ~75% into left subclavian/jugular venous junction.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const InteractiveSimulatorsAndReferencePartB: React.FC<ToolComponentProps> = ({tool}) => {
  const k = tool.componentKey;
  const [digestStep, setDigestStep] = useState(0);
  const [breathPhase, setBreathPhase] = useState<'inhale' | 'exhale'>('inhale');
  const [circStep, setCircStep] = useState(0);
  const [reflexNode, setReflexNode] = useState(0);
  const [hormoneQuery, setHormoneQuery] = useState('');
  const [sysA, setSysA] = useState(BODY_SYSTEMS[5].id);
  const [sysB, setSysB] = useState(BODY_SYSTEMS[7].id);
  const [physModule, setPhysModule] = useState<'action-potential' | 'cardiac-cycle' | 'gas-exchange' | 'renal-gfr' | 'acid-base'>('action-potential');

  const DIGEST_STEPS = [
    {stage: '1. Ingestion & Mastication (Oral Cavity)', detail: 'Mechanical chewing breaks food into smaller surface areas while salivary amylase initiates starch hydrolysis.'},
    {stage: '2. Swallowing & Oesophageal Peristalsis', detail: 'Voluntary tongue propulsion triggers coordinated smooth-muscle peristalsis carrying the bolus through lower oesophageal sphincter.'},
    {stage: '3. Gastric Churning & Acid-Pepsin Digestion', detail: 'Gastric HCl (pH ~1.5–2) denatures proteins and activates pepsinogen -> pepsin; chyme exits via pyloric sphincter.'},
    {stage: '4. Duodenal Enzymatic Breakdown & Bile Emulsification', detail: 'Pancreatic bicarbonate neutralises chyme; bile salts emulsify fats; amylase, trypsin, chymotrypsin, and lipase complete luminal digestion.'},
    {stage: '5. Jejunum/Ileum Absorption (Villi & Microvilli)', detail: 'Monosaccharides and amino acids enter portal capillaries; long-chain fatty acids enter lacteal lymphatics.'},
    {stage: '6. Colonic Water Recovery & Elimination', detail: 'Colon absorbs remaining water/electrolytes, hosts commensal vitamin-synthesising flora, and compacts residue.'},
  ];

  const CIRC_STEPS = [
    {step: 0, title: '1. Systemic Venous Return -> Right Atrium', detail: 'Deoxygenated blood enters Right Atrium via Superior & Inferior Vena Cavae and Coronary Sinus.'},
    {step: 1, title: '2. Tricuspid Valve -> Right Ventricle', detail: 'Blood passes tricuspid valve into Right Ventricle, then ejects past pulmonary valve into pulmonary arteries.'},
    {step: 2, title: '3. Alveolar Capillary Gas Exchange (Lungs)', detail: 'CO2 diffuses into alveoli for exhalation while O2 binds haemoglobin in pulmonary capillaries.'},
    {step: 3, title: '4. Pulmonary Veins -> Left Atrium', detail: 'Four pulmonary veins deliver freshly oxygenated blood into the Left Atrium.'},
    {step: 4, title: '5. Mitral Valve -> Left Ventricle -> Systemic Aorta', detail: 'Thick-walled Left Ventricle contracts (~120 mmHg systolic) pushing oxygenated blood through aortic valve to body organs.'},
  ];

  const filteredHormones = useMemo(() => {
    const q = hormoneQuery.trim().toLowerCase();
    return HORMONES_LIST.filter((h) => !q || `${h.name} ${h.gland} ${h.normalPhysiologicalRole} ${h.targetTissues}`.toLowerCase().includes(q));
  }, [hormoneQuery]);

  if (k === 'b24-2388') {
    const active = DIGEST_STEPS[digestStep];
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {DIGEST_STEPS.map((s, idx) => (
              <button
                key={s.stage}
                type="button"
                onClick={() => setDigestStep(idx)}
                className={`h-9 px-3 rounded-lg text-xs font-medium border ${
                  digestStep === idx
                    ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900'
                    : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                }`}
              >
                Step {idx + 1}
              </button>
            ))}
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{active.stage}</h3>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">{active.detail}</p>
          </div>
        </div>
      </div>
    );
  }

  if (k === 'b24-2389') {
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBreathPhase('inhale')}
              className={`h-10 px-4 rounded-lg text-xs font-medium border ${breathPhase === 'inhale' ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900' : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700'}`}
            >
              Simulate Inhalation (Inspiration)
            </button>
            <button
              type="button"
              onClick={() => setBreathPhase('exhale')}
              className={`h-10 px-4 rounded-lg text-xs font-medium border ${breathPhase === 'exhale' ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900' : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700'}`}
            >
              Simulate Exhalation (Expiration)
            </button>
          </div>
          <BreathingSimulatorSvg phase={breathPhase} />
        </div>
      </div>
    );
  }

  if (k === 'b24-2390') {
    const active = CIRC_STEPS[circStep];
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
            <svg viewBox="0 0 260 270" className="w-full max-w-sm mx-auto h-auto" role="img" aria-label="Cardiac blood circulation diagram">
              <HeartChamberSvg activeStep={circStep} />
            </svg>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{active.title}</h3>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">{active.detail}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              {CIRC_STEPS.map((c) => (
                <button
                  key={c.step}
                  type="button"
                  onClick={() => setCircStep(c.step)}
                  className={`h-9 px-3 rounded-lg text-xs font-medium border ${circStep === c.step ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900' : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700'}`}
                >
                  Phase {c.step + 1}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (k === 'b24-2391') {
    const REFLEX_DESC = [
      '1. Sensory Receptor detects stretch, heat, or touch stimulus and depolarises.',
      '2. Sensory (Afferent) Neuron propagates action potentials toward spinal cord dorsal horn.',
      '3. Integration Centre (Spinal Interneuron) processes input directly without waiting for brain relay.',
      '4. Motor (Efferent) Neuron exits ventral horn toward target peripheral effector.',
      '5. Effector Skeletal Muscle contracts rapidly (e.g., patellar tendon stretch reflex).',
    ];
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <ReflexArcSvg activeNode={reflexNode} />
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3, 4].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setReflexNode(idx)}
                className={`h-9 px-3 rounded-lg text-xs font-medium border ${reflexNode === idx ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900' : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700'}`}
              >
                Node {idx + 1}
              </button>
            ))}
          </div>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">{REFLEX_DESC[reflexNode]}</p>
        </div>
      </div>
    );
  }

  if (k === 'b24-2392') {
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <input
          type="search"
          value={hormoneQuery}
          onChange={(e) => setHormoneQuery(e.target.value)}
          placeholder="Search hormones by name, endocrine gland, or target tissue..."
          className="w-full h-10 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredHormones.map((h) => (
            <article key={h.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5 text-xs">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{h.name}</h3>
              <div className="text-slate-500">{h.gland} · {h.chemicalClass}</div>
              <p><strong>Targets:</strong> {h.targetTissues}</p>
              <p><strong>Normal Role:</strong> {h.normalPhysiologicalRole}</p>
              <p className="text-slate-500"><strong>Regulation:</strong> {h.regulationMechanism}</p>
            </article>
          ))}
        </div>
      </div>
    );
  }

  if (k === 'b24-2393') {
    const a = BODY_SYSTEMS.find((s) => s.id === sysA) || BODY_SYSTEMS[0];
    const b = BODY_SYSTEMS.find((s) => s.id === sysB) || BODY_SYSTEMS[1];
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select value={sysA} onChange={(e) => setSysA(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
            {BODY_SYSTEMS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={sysB} onChange={(e) => setSysB(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
            {BODY_SYSTEMS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[a, b].map((sys) => (
            <div key={sys.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{sys.name}</h3>
              <p><strong>Major Organs:</strong> {sys.keyOrgans.join(' · ')}</p>
              <p><strong>Primary Function:</strong> {sys.primaryFunction}</p>
              <p><strong>Homeostasis Contribution:</strong> {sys.homeostasisRole}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // #2398 3D Viewer & #2399 Physiology Explorer
  if (k === 'b24-2398') {
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <Anatomy3DCanvasViewer />
        </div>
      </div>
    );
  }

  const PHYS_DETAILS: Record<typeof physModule, {title: string; points: string[]}> = {
    'action-potential': {
      title: 'Neuronal Action Potential Phases (Resting -70 mV)',
      points: [
        '1. Resting Membrane Potential (-70 mV): Maintained by Na+/K+ ATPase (3 Na+ out, 2 K+ in) and K+ leak channels.',
        '2. Threshold (-55 mV) & Depolarisation (+30 mV): Voltage-gated Na+ channels rapidly open, driving Na+ influx.',
        '3. Repolarisation: Voltage-gated Na+ channels inactivate while voltage-gated K+ channels open, driving K+ efflux.',
        '4. Hyperpolarisation (Undershoot) & Refractory Period: Guarantees unidirectional propagation along the axon.',
      ],
    },
    'cardiac-cycle': {
      title: 'Normal Cardiac Cycle Phases (~0.8 s at 75 bpm)',
      points: [
        '1. Ventricular Filling: AV valves (tricuspid/mitral) open; passive filling + final ~20% atrial kick.',
        '2. Isovolumetric Contraction: Ventricular pressure exceeds atrial pressure closing AV valves (S1 "lub").',
        '3. Ventricular Ejection: Pressure opens semilunar valves, ejecting stroke volume (~70 mL).',
        '4. Isovolumetric Relaxation: Semilunar valves snap shut (S2 "dub") before AV valves reopen.',
      ],
    },
    'gas-exchange': {
      title: 'Alveolar-Capillary Gas Exchange Partial Pressures',
      points: [
        'Alveolar pO2 (~104 mmHg) vs deoxygenated mixed venous blood (~40 mmHg) creates a 64 mmHg gradient driving O2 into plasma/haemoglobin.',
        'Venous pCO2 (~45 mmHg) vs alveolar air (~40 mmHg) suffices because CO2 solubility is ~20x higher than O2.',
        'Bohr Effect: Higher tissue temperature, pCO2, or H+ shifts haemoglobin-O2 curve right, unloading more O2 to metabolically active tissue.',
      ],
    },
    'renal-gfr': {
      title: 'Renal Glomerular Filtration (Starling Forces)',
      points: [
        'Typical adult GFR ~125 mL/min (~180 L/day filtered, >99% reabsorbed along nephron tubules).',
        'Net Filtration Pressure = Glomerular hydrostatic (~55 mmHg) minus capsular hydrostatic (~15 mmHg) and plasma oncotic (~30 mmHg) = ~10 mmHg.',
        'Myogenic & tubuloglomerular feedback keep GFR relatively steady across mean arterial pressures of ~80–160 mmHg.',
      ],
    },
    'acid-base': {
      title: 'Bicarbonate Acid-Base Buffering (Normal Arterial pH 7.35–7.45)',
      points: [
        'CO2 + H2O <-> H2CO3 <-> H+ + HCO3- (catalysed rapidly inside RBCs by carbonic anhydrase).',
        'Lungs adjust volatile acid (CO2) within minutes via respiratory rate/depth.',
        'Kidneys regulate fixed acid & regenerate HCO3- over hours to days.',
      ],
    },
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
      <div className="flex flex-wrap gap-2">
        {(Object.keys(PHYS_DETAILS) as Array<keyof typeof PHYS_DETAILS>).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setPhysModule(id)}
            className={`h-9 px-3 rounded-lg text-xs font-medium border capitalize ${
              physModule === id
                ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900'
                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
            }`}
          >
            {id.replace('-', ' ')}
          </button>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">{PHYS_DETAILS[physModule].title}</h3>
        <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
          {PHYS_DETAILS[physModule].points.map((pt) => <li key={pt}>{pt}</li>)}
        </ul>
      </div>
    </div>
  );
};

const StudyAndDashboardPartB: React.FC<ToolComponentProps> = ({tool, onOpenTool}) => {
  const k = tool.componentKey;
  const {showToast} = useApp();

  const {items: fcStates, saveItem: saveFc} = useLocalKindStore<FlashcardProgressRecord>('toolState', 'anat_flashcard_state');
  const {items: quizScores, saveItem: saveScore} = useLocalKindStore<QuizScoreRecord>('toolState', 'anat_quiz_score');
  const {items: revNotes, saveItem: saveNote, removeItem: removeNote} = useLocalKindStore<RevisionNoteRecord>('toolState', 'anat_revision_note');

  // Flashcards state (#2394)
  const [fcDeckOrder, setFcDeckOrder] = useState<string[]>(() => ANATOMY_STRUCTURES.map((s) => s.id));
  const [fcIndex, setFcIndex] = useState(0);
  const [fcFlipped, setFcFlipped] = useState(false);

  // Quiz & Exam state (#2395, #2396)
  const [quizSystem, setQuizSystem] = useState('All');
  const [quizDifficulty, setQuizDifficulty] = useState<'All' | 'Foundation' | 'Intermediate' | 'Advanced'>('All');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [examSecondsLeft, setExamSecondsLeft] = useState(300);
  const [examRunning, setExamRunning] = useState(false);

  useEffect(() => {
    if (k !== 'b24-2396' || !examRunning) return;
    const id = setInterval(() => {
      setExamSecondsLeft((s) => {
        if (s <= 1) {
          setExamRunning(false);
          setQuizSubmitted(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [k, examRunning]);

  // Revision Notes state (#2397)
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSystem, setNoteSystem] = useState(BODY_SYSTEMS[0].name);
  const [noteContent, setNoteContent] = useState('');
  const [noteSearch, setNoteSearch] = useState('');

  const filteredQuestions = useMemo(() => {
    return ANATOMY_QUESTION_BANK.filter((q) => {
      if (quizSystem !== 'All' && q.system !== quizSystem) return false;
      if (quizDifficulty !== 'All' && q.difficulty !== quizDifficulty) return false;
      return true;
    });
  }, [quizSystem, quizDifficulty]);

  const currentFc = ANATOMY_STRUCTURES.find((s) => s.id === fcDeckOrder[fcIndex]) || ANATOMY_STRUCTURES[0];
  const currentFcStatus = fcStates.find((f) => f.cardId === currentFc.id)?.status;

  if (k === 'b24-2394') {
    const knownCount = fcStates.filter((f) => f.status === 'known').length;
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
            Card {fcIndex + 1} / {fcDeckOrder.length} · Known: {knownCount}
          </span>
          <button
            type="button"
            onClick={() => {
              setFcDeckOrder((d) => cryptoShuffle(d));
              setFcIndex(0);
              setFcFlipped(false);
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5"
          >
            <Shuffle className="w-3.5 h-3.5" aria-hidden="true" /> Shuffle Deck
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFcFlipped((v) => !v)}
          className="w-full min-h-[220px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-left flex flex-col justify-between hover:border-blue-400 transition-colors"
        >
          <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
            {fcFlipped ? 'Answer & Physiology' : 'Anatomical Prompt (Click or Tap to Flip)'}
          </div>
          {!fcFlipped ? (
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">{currentFc.name}</h3>
              <p className="text-xs text-slate-500 italic">{currentFc.latinName} · {currentFc.system}</p>
            </div>
          ) : (
            <div className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <p><strong>Location:</strong> {currentFc.location}</p>
              <p><strong>Structure:</strong> {currentFc.structureSummary}</p>
              <p><strong>Function:</strong> {currentFc.normalFunction}</p>
              <p className="text-xs text-slate-500">Supply: {currentFc.supplyOrInnervation}</p>
            </div>
          )}
          <div className="text-[11px] text-slate-400">
            Status: {currentFcStatus ? currentFcStatus.toUpperCase() : 'NEW'}
          </div>
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                await saveFc({id: `fc-${currentFc.id}`, cardId: currentFc.id, status: 'known', updatedAt: todayYmd()});
                showToast(`Marked "${currentFc.name}" as Known.`);
                setFcIndex((i) => (i + 1) % fcDeckOrder.length);
                setFcFlipped(false);
              }}
              className="h-9 px-4 rounded-lg bg-emerald-600 text-white text-xs font-medium"
            >
              Mark Known
            </button>
            <button
              type="button"
              onClick={async () => {
                await saveFc({id: `fc-${currentFc.id}`, cardId: currentFc.id, status: 'review', updatedAt: todayYmd()});
                showToast(`Flagged "${currentFc.name}" for Review.`);
                setFcIndex((i) => (i + 1) % fcDeckOrder.length);
                setFcFlipped(false);
              }}
              className="h-9 px-4 rounded-lg border border-amber-500 text-amber-700 dark:text-amber-300 text-xs font-medium"
            >
              Needs Review
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setFcIndex((i) => (i - 1 + fcDeckOrder.length) % fcDeckOrder.length);
                setFcFlipped(false);
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => {
                setFcIndex((i) => (i + 1) % fcDeckOrder.length);
                setFcFlipped(false);
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (k === 'b24-2395' || k === 'b24-2396') {
    const isExam = k === 'b24-2396';
    const scoreCount = filteredQuestions.reduce(
      (acc, q) => acc + (quizAnswers[q.id] === q.correctIndex ? 1 : 0),
      0
    );

    const submitTest = async () => {
      setQuizSubmitted(true);
      setExamRunning(false);
      await saveScore({
        mode: isExam ? 'exam' : 'quiz',
        system: quizSystem,
        score: scoreCount,
        total: filteredQuestions.length,
        date: todayYmd(),
      });
      showToast(`Saved ${isExam ? 'exam' : 'quiz'} attempt (${scoreCount}/${filteredQuestions.length}).`);
    };

    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <select
              value={quizSystem}
              onChange={(e) => {
                setQuizSystem(e.target.value);
                setQuizSubmitted(false);
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="All">All Body Systems</option>
              {Array.from(new Set(ANATOMY_QUESTION_BANK.map((q) => q.system))).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              value={quizDifficulty}
              onChange={(e) => {
                setQuizDifficulty(e.target.value as typeof quizDifficulty);
                setQuizSubmitted(false);
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            >
              <option value="All">All Difficulties</option>
              <option value="Foundation">Foundation</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
          {isExam && (
            <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
              <span>
                Timer: {Math.floor(examSecondsLeft / 60)}:{String(examSecondsLeft % 60).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => {
                  setExamSecondsLeft(300);
                  setQuizAnswers({});
                  setQuizSubmitted(false);
                  setExamRunning(true);
                }}
                className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs"
              >
                {examRunning ? 'Restart Timed Exam' : 'Start 5-Min Exam'}
              </button>
            </div>
          )}
        </div>

        <div className="space-y-3">
          {filteredQuestions.map((q, idx) => (
            <div key={q.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
              <div className="text-[11px] text-slate-500">
                Question {idx + 1} · {q.system} · {q.difficulty}
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">{q.prompt}</p>
              <div className="space-y-1.5">
                {q.options.map((opt, optIdx) => {
                  const chosen = quizAnswers[q.id] === optIdx;
                  const isRight = q.correctIndex === optIdx;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => !quizSubmitted && setQuizAnswers((prev) => ({...prev, [q.id]: optIdx}))}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                        quizSubmitted
                          ? isRight
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                            : chosen
                              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
                              : 'border-slate-200 dark:border-slate-800'
                          : chosen
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 font-medium'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {quizSubmitted && (
                <p className="text-xs text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <strong>Rationale:</strong> {q.explanation}
                </p>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {!quizSubmitted ? (
            <button
              type="button"
              onClick={() => void submitTest()}
              className="h-10 px-5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium"
            >
              Submit & Grade ({Object.keys(quizAnswers).length}/{filteredQuestions.length} answered)
            </button>
          ) : (
            <div className="text-sm font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
              Final Score: {scoreCount} / {filteredQuestions.length} ({Math.round((scoreCount / Math.max(1, filteredQuestions.length)) * 100)}%)
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setQuizAnswers({});
              setQuizSubmitted(false);
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
          >
            Reset Attempt
          </button>
        </div>
      </div>
    );
  }

  if (k === 'b24-2397') {
    const visibleNotes = revNotes.filter(
      (n) => !noteSearch.trim() || `${n.title} ${n.system} ${n.content}`.toLowerCase().includes(noteSearch.trim().toLowerCase())
    );
    const handleAddNote = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!noteTitle.trim() || !noteContent.trim()) return;
      await saveNote({title: noteTitle.trim(), system: noteSystem, content: noteContent.trim(), updatedAt: todayYmd()});
      setNoteTitle('');
      setNoteContent('');
      showToast('Saved anatomy revision note locally.');
    };
    const exportNotesPdf = async () => {
      const blob = await generateStructuredPdf(
        'Human Anatomy & Physiology Revision Notes',
        `${visibleNotes.length} notes · ${todayYmd()}`,
        visibleNotes.map((n) => ({heading: `${n.title} (${n.system})`, lines: [n.content, `Updated: ${n.updatedAt}`]})),
        EDUCATIONAL_DISCLAIMER
      );
      downloadBlob(new Blob([blob as BlobPart], {type: 'application/pdf'}), `anatomy-revision-notes-${todayYmd()}.pdf`);
    };

    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
        <form onSubmit={handleAddNote} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Note title (e.g., Brachial Plexus Roots)..."
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <select
              value={noteSystem}
              onChange={(e) => setNoteSystem(e.target.value)}
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {BODY_SYSTEMS.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
          </div>
          <textarea
            rows={3}
            required
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            placeholder="Write study summary, mnemonics, or exam checkpoints..."
            className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          />
          <button type="submit" className="h-9 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium inline-flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Save Revision Note
          </button>
        </form>

        <div className="flex flex-wrap gap-2 items-center justify-between">
          <input
            type="search"
            value={noteSearch}
            onChange={(e) => setNoteSearch(e.target.value)}
            placeholder="Filter notes..."
            className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => downloadText(visibleNotes.map((n) => `# ${n.title} (${n.system})\n${n.content}`).join('\n\n'), `anatomy-notes-${todayYmd()}.md`, 'text/markdown')}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Markdown
            </button>
            <button
              type="button"
              onClick={() => void exportNotesPdf()}
              className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> PDF
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {visibleNotes.map((n) => (
            <div key={n.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</h3>
                  <div className="text-[11px] text-slate-500">{n.system} · {n.updatedAt}</div>
                </div>
                <button type="button" onClick={() => void removeNote(n.id)} className="text-rose-600 text-xs hover:underline inline-flex items-center gap-1">
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{n.content}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // #2400 Human Anatomy & Physiology Learning Dashboard
  const suiteTools = useMemo(
    () =>
      ALL_TOOLS.filter((t) => t.suiteId === 'suite-93' && t.componentKey !== 'b24-2400').sort(
        (a, b) => Number(a.batchNumber || 0) - Number(b.batchNumber || 0)
      ),
    []
  );

  const avgQuizPct = useMemo(() => {
    if (quizScores.length === 0) return 0;
    const sum = quizScores.reduce((acc, q) => acc + (q.total > 0 ? (q.score / q.total) * 100 : 0), 0);
    return Math.round(sum / quizScores.length);
  }, [quizScores]);

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <SuiteNotice tone="amber" text={EDUCATIONAL_DISCLAIMER} />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {label: 'Known Flashcards', value: fcStates.filter((f) => f.status === 'known').length},
          {label: 'Quiz / Exam Runs', value: quizScores.length},
          {label: 'Avg Assessment', value: `${avgQuizPct}%`},
          {label: 'Revision Notes', value: revNotes.length},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">{m.value}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{m.label}</div>
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">All Suite 93 Anatomy & Physiology Tools (#2351–#2399)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {suiteTools.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onOpenTool?.(t.id)}
              className="text-left p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <div className="text-[11px] font-mono text-slate-500">#{t.batchNumber} · {t.subcategory}</div>
              <div className="text-xs font-medium text-slate-900 dark:text-white truncate">{t.name}</div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};

export function renderBatch24AnatomyPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!PART_B_KEYS.has(k)) return null;
  const num = Number(k.replace('b24-', ''));
  if (num <= 2387) return <SensoryAndSystemExplorersPartB {...props} />;
  if (num <= 2393 || num === 2398 || num === 2399) return <InteractiveSimulatorsAndReferencePartB {...props} />;
  return <StudyAndDashboardPartB {...props} />;
}
