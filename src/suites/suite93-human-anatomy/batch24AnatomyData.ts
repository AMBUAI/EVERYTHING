export interface BodySystemRef {
  id: string;
  name: string;
  keyOrgans: string[];
  primaryFunction: string;
  homeostasisRole: string;
  latinNote: string;
}

export interface AnatomyStructureRef {
  id: string;
  name: string;
  latinName: string;
  system: string;
  region: string;
  category: 'Organ' | 'Bone' | 'Muscle' | 'Tissue' | 'Sensory' | 'Neuro' | 'Vascular' | 'Endocrine';
  location: string;
  structureSummary: string;
  normalFunction: string;
  supplyOrInnervation: string;
  svgPin?: {x: number; y: number; view?: 'anterior' | 'posterior'};
}

export interface BoneRef {
  id: string;
  name: string;
  division: 'Axial' | 'Appendicular';
  region: string;
  shapeType: 'Long' | 'Short' | 'Flat' | 'Irregular' | 'Sesamoid';
  countInBody: number;
  articulations: string;
  function: string;
}

export interface MuscleRef {
  id: string;
  name: string;
  region: string;
  origin: string;
  insertion: string;
  primaryAction: string;
  innervation: string;
  antagonist: string;
}

export interface JointRef {
  id: string;
  name: string;
  structuralClass: 'Fibrous' | 'Cartilaginous' | 'Synovial';
  subtype: string;
  mobility: 'Synarthrosis (Immovable)' | 'Amphiarthrosis (Slightly Movable)' | 'Diarthrosis (Freely Movable)';
  examples: string[];
  allowedMovements: string[];
}

export interface HormoneRef {
  id: string;
  name: string;
  gland: string;
  chemicalClass: 'Peptide / Protein' | 'Steroid' | 'Amine / Amino Acid Derivative';
  targetTissues: string;
  normalPhysiologicalRole: string;
  regulationMechanism: string;
}

export interface AnatomyQuestion {
  id: string;
  system: string;
  difficulty: 'Foundation' | 'Intermediate' | 'Advanced';
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const BODY_SYSTEMS: BodySystemRef[] = [
  {
    id: 'sys-integumentary',
    name: 'Integumentary System',
    keyOrgans: ['Skin (Epidermis, Dermis, Hypodermis)', 'Hair Follicles', 'Sebaceous & Sweat Glands', 'Nails'],
    primaryFunction: 'Forms the external physical barrier, synthesises vitamin D precursors, senses touch/temperature, and regulates heat dissipation.',
    homeostasisRole: 'Thermoregulation via eccrine sweating and cutaneous vasodilation/vasoconstriction.',
    latinNote: 'Integumentum (covering)',
  },
  {
    id: 'sys-skeletal',
    name: 'Skeletal System',
    keyOrgans: ['206 Named Adult Bones', 'Cartilage', 'Ligaments', 'Joints', 'Red & Yellow Bone Marrow'],
    primaryFunction: 'Provides structural framework, protects vital cavities, anchors skeletal muscles for leverage, stores calcium/phosphate, and houses haematopoiesis.',
    homeostasisRole: 'Mineral reservoir maintaining plasma Ca2+ and PO4^3- equilibrium; blood cell production in red marrow.',
    latinNote: 'Systema skeletale',
  },
  {
    id: 'sys-muscular',
    name: 'Muscular System',
    keyOrgans: ['Skeletal Muscles (>600)', 'Tendons', 'Aponeuroses'],
    primaryFunction: 'Generates coordinated voluntary posture, joint movement, facial expression, and physiological heat production.',
    homeostasisRole: 'Contributes >75% of resting heat generation via ATP hydrolysis and shivering thermogenesis.',
    latinNote: 'Systema musculare',
  },
  {
    id: 'sys-nervous',
    name: 'Nervous System',
    keyOrgans: ['Brain', 'Spinal Cord', 'Cranial & Spinal Nerves', 'Sensory Organs (Eye, Ear, Receptors)'],
    primaryFunction: 'Detects internal and external stimuli, integrates sensory input, coordinates rapid motor/autonomic responses, and supports cognition.',
    homeostasisRole: 'Primary rapid feedback controller via brainstem autonomic centres and hypothalamic integration.',
    latinNote: 'Systema nervosum',
  },
  {
    id: 'sys-endocrine',
    name: 'Endocrine System',
    keyOrgans: ['Hypothalamus', 'Pituitary', 'Thyroid & Parathyroids', 'Adrenal Glands', 'Pancreatic Islets', 'Pineal', 'Gonads'],
    primaryFunction: 'Secretes blood-borne hormones regulating metabolism, growth, electrolyte balance, stress adaptation, and reproduction.',
    homeostasisRole: 'Maintains slower, sustained negative-feedback axes (HPA, HPT, insulin/glucagon glycaemic control).',
    latinNote: 'Glandulae endocrinae',
  },
  {
    id: 'sys-cardiovascular',
    name: 'Cardiovascular System',
    keyOrgans: ['Heart (4 Chambers, 4 Valves)', 'Arteries', 'Capillaries', 'Veins', 'Blood'],
    primaryFunction: 'Circulates oxygen, carbon dioxide, nutrients, hormones, immune cells, and thermal energy throughout systemic and pulmonary circuits.',
    homeostasisRole: 'Maintains arterial perfusion pressure (MAP) and distributes metabolic heat and pH buffers.',
    latinNote: 'Systema cardiovasculare',
  },
  {
    id: 'sys-lymphatic',
    name: 'Lymphatic & Immune System',
    keyOrgans: ['Lymphatic Vessels & Thoracic Duct', 'Lymph Nodes', 'Spleen', 'Thymus', 'Tonsils', 'Bone Marrow'],
    primaryFunction: 'Returns interstitial fluid to venous circulation, absorbs dietary lipids via lacteals, and mounts innate/adaptive immune surveillance.',
    homeostasisRole: 'Prevents interstitial oedema (~3 L/day fluid recovery) and clears cellular debris and pathogens.',
    latinNote: 'Systema lymphoideum',
  },
  {
    id: 'sys-respiratory',
    name: 'Respiratory System',
    keyOrgans: ['Nasal Cavity', 'Pharynx', 'Larynx', 'Trachea', 'Bronchi & Bronchioles', 'Alveoli', 'Diaphragm'],
    primaryFunction: 'Ventilates lungs, conducts gas exchange (O2 uptake and CO2 elimination) across alveolar-capillary membranes, and supports vocalisation.',
    homeostasisRole: 'Regulates blood partial pressure of CO2 and arterial pH through central/peripheral chemoreceptor drive.',
    latinNote: 'Systema respiratorium',
  },
  {
    id: 'sys-digestive',
    name: 'Digestive System',
    keyOrgans: ['Oral Cavity', 'Oesophagus', 'Stomach', 'Small Intestine', 'Large Intestine', 'Liver', 'Gallbladder', 'Pancreas'],
    primaryFunction: 'Performs mechanical breakdown, enzymatic hydrolysis, nutrient/electrolyte/water absorption, and elimination of indigestible residue.',
    homeostasisRole: 'Supplies cellular energy substrates, amino acids, essential vitamins, and maintains water absorption.',
    latinNote: 'Systema digestorium',
  },
  {
    id: 'sys-urinary',
    name: 'Urinary System',
    keyOrgans: ['Kidneys (~1M Nephrons each)', 'Ureters', 'Urinary Bladder', 'Urethra'],
    primaryFunction: 'Filters plasma water and solutes, reabsorbs essential ions/glucose, excretes nitrogenous wastes (urea/creatinine), and produces urine.',
    homeostasisRole: 'Long-term regulator of blood volume, osmolarity, Na+/K+/Ca2+ balance, erythropoietin release, and HCO3- pH buffering.',
    latinNote: 'Systema urinarium',
  },
  {
    id: 'sys-reproductive',
    name: 'Reproductive System',
    keyOrgans: ['Gonads (Ovaries / Testes)', 'Uterine Tubes, Uterus & Vagina', 'Epididymis, Vas Deferens & Prostate'],
    primaryFunction: 'Produces haploid gametes (oocytes and spermatozoa), synthesises sex steroid hormones, and supports gestation.',
    homeostasisRole: 'Regulated by hypothalamic-pituitary-gonadal (GnRH, FSH, LH) feedback loops.',
    latinNote: 'Systema genitale',
  },
];

export const ANATOMY_STRUCTURES: AnatomyStructureRef[] = [
  {
    id: 'st-brain',
    name: 'Brain (Encephalon)',
    latinName: 'Encephalon',
    system: 'Nervous System',
    region: 'Cranial',
    category: 'Organ',
    location: 'Within the cranial cavity protected by the neurocranium, meninges, and cerebrospinal fluid.',
    structureSummary: 'Divided into cerebrum (frontal, parietal, temporal, occipital lobes), cerebellum, diencephalon, and brainstem (midbrain, pons, medulla).',
    normalFunction: 'Processes conscious thought, sensory integration, motor planning, posture balance, and vital autonomic rhythms.',
    supplyOrInnervation: 'Internal carotid & vertebral arteries forming the Circle of Willis.',
    svgPin: {x: 100, y: 24, view: 'anterior'},
  },
  {
    id: 'st-heart',
    name: 'Heart',
    latinName: 'Cor',
    system: 'Cardiovascular System',
    region: 'Thoracic (Middle Mediastinum)',
    category: 'Organ',
    location: 'Middle mediastinum between the lungs, slightly left of midline posterior to the sternum.',
    structureSummary: 'Four muscular chambers (RA, RV, LA, LV), four one-way valves (tricuspid, pulmonary, mitral, aortic), fibrous skeleton, and pacemaker conduction system.',
    normalFunction: 'Pumps deoxygenated blood to lungs via pulmonary circuit and oxygenated blood to body via systemic circuit (~70 mL stroke volume at rest).',
    supplyOrInnervation: 'Left & right coronary arteries; autonomic modulation via vagus nerve (CN X) and cardiac sympathetic fibres.',
    svgPin: {x: 108, y: 84, view: 'anterior'},
  },
  {
    id: 'st-lungs',
    name: 'Lungs',
    latinName: 'Pulmones',
    system: 'Respiratory System',
    region: 'Thoracic (Pleural Cavities)',
    category: 'Organ',
    location: 'Paired spongy organs flanking the mediastinum inside visceral/parietal pleura.',
    structureSummary: 'Right lung has 3 lobes (superior, middle, inferior); left lung has 2 lobes plus the cardiac notch; contains ~300–500 million alveoli.',
    normalFunction: 'Facilitates passive diffusion of O2 into pulmonary capillaries and CO2 into alveolar air across a ~0.5 um respiratory membrane.',
    supplyOrInnervation: 'Pulmonary circulation (gas exchange) and bronchial arteries (parenchymal nutrition).',
    svgPin: {x: 80, y: 82, view: 'anterior'},
  },
  {
    id: 'st-liver',
    name: 'Liver',
    latinName: 'Hepar',
    system: 'Digestive System',
    region: 'Abdominal (Right Upper Quadrant)',
    category: 'Organ',
    location: 'Inferior to the right hemidiaphragm beneath ribs 7–11.',
    structureSummary: 'Right, left, caudate, and quadrate lobes built of hexagonal hepatic lobules arranged around central veins.',
    normalFunction: 'Produces bile for lipid emulsification, regulates blood glucose (glycogenesis/gluconeogenesis), synthesises plasma albumin/clotting factors, and metabolises xenobiotics.',
    supplyOrInnervation: 'Dual blood supply: ~75% nutrient-rich hepatic portal vein + ~25% oxygenated hepatic artery proper.',
    svgPin: {x: 84, y: 112, view: 'anterior'},
  },
  {
    id: 'st-stomach',
    name: 'Stomach',
    latinName: 'Gaster',
    system: 'Digestive System',
    region: 'Abdominal (Left Upper Quadrant / Epigastrium)',
    category: 'Organ',
    location: 'Between abdominal oesophagus and duodenum beneath left diaphragm.',
    structureSummary: 'Regions include cardia, fundus, body, and pylorus; wall contains three smooth muscle layers (oblique, circular, longitudinal) and gastric rugae.',
    normalFunction: 'Churns food into chyme; parietal cells secrete HCl and intrinsic factor; chief cells secrete pepsinogen for initial protein digestion.',
    supplyOrInnervation: 'Coeliac trunk branches; vagus nerve (parasympathetic) & coeliac plexus (sympathetic).',
    svgPin: {x: 115, y: 115, view: 'anterior'},
  },
  {
    id: 'st-kidneys',
    name: 'Kidneys',
    latinName: 'Renes',
    system: 'Urinary System',
    region: 'Abdominal (Retroperitoneal T12–L3)',
    category: 'Organ',
    location: 'Posterior abdominal wall flanking vertebral column; right kidney sits slightly lower due to the liver.',
    structureSummary: 'Outer renal cortex, inner renal medulla (pyramids), renal pelvis, and functional filtration units called nephrons.',
    normalFunction: 'Filters ~180 L/day of plasma filtrate via glomeruli, concentrates urine (~1–2 L/day), balances electrolytes/pH, and releases renin & erythropoietin.',
    supplyOrInnervation: 'Renal arteries directly off the abdominal aorta (~20% of resting cardiac output).',
    svgPin: {x: 116, y: 126, view: 'posterior'},
  },
  {
    id: 'st-pancreas',
    name: 'Pancreas',
    latinName: 'Pancreas',
    system: 'Digestive & Endocrine Systems',
    region: 'Abdominal (Retroperitoneal)',
    category: 'Organ',
    location: 'Head nested inside duodenal C-loop; body and tail extend horizontally toward spleen.',
    structureSummary: 'Dual gland: >98% exocrine acinar cells + pancreatic ducts; ~1–2% endocrine Islets of Langerhans (alpha, beta, delta cells).',
    normalFunction: 'Exocrine portion secretes amylase, lipase, proteases & bicarbonate into duodenum; endocrine portion secretes insulin and glucagon into blood.',
    supplyOrInnervation: 'Splenic, gastroduodenal, and superior mesenteric arteries.',
    svgPin: {x: 104, y: 123, view: 'anterior'},
  },
  {
    id: 'st-spleen',
    name: 'Spleen',
    latinName: 'Splen / Lien',
    system: 'Lymphatic & Immune System',
    region: 'Abdominal (Left Hypochondrium)',
    category: 'Organ',
    location: 'Posterolateral left upper quadrant tucked beneath ribs 9–11.',
    structureSummary: 'Encapsulated lymphoid organ containing white pulp (B/T lymphocytes around arterioles) and red pulp (venous sinusoids & macrophages).',
    normalFunction: 'Filters blood-borne antigens, recycles senescent erythrocytes and iron, and stores platelets.',
    supplyOrInnervation: 'Splenic artery from coeliac trunk; splenic vein drains to hepatic portal system.',
    svgPin: {x: 126, y: 112, view: 'anterior'},
  },
  {
    id: 'st-small-intestine',
    name: 'Small Intestine',
    latinName: 'Intestinum tenue',
    system: 'Digestive System',
    region: 'Abdominal (Umbilical / Central)',
    category: 'Organ',
    location: 'Coiled central abdominal cavity suspended by the mesentery from pylorus to ileocaecal valve.',
    structureSummary: 'Three segments: Duodenum (~25 cm), Jejunum (~2.5 m), Ileum (~3.5 m); lined with circular folds, villi, and microvilli (brush border).',
    normalFunction: 'Completes chemical digestion and performs ~90% of nutrient, mineral, vitamin, and fluid absorption.',
    supplyOrInnervation: 'Superior mesenteric artery (SMA) and enteric nervous system (Auerbach & Meissner plexuses).',
    svgPin: {x: 100, y: 142, view: 'anterior'},
  },
  {
    id: 'st-thyroid',
    name: 'Thyroid Gland',
    latinName: 'Glandula thyroidea',
    system: 'Endocrine System',
    region: 'Cervical (Anterior Neck)',
    category: 'Endocrine',
    location: 'Anterior neck wrapping anterolaterally around trachea inferior to the laryngeal thyroid cartilage.',
    structureSummary: 'Butterfly-shaped bilobed gland connected by an isthmus; microscopic follicles filled with thyroglobulin colloid + parafollicular C cells.',
    normalFunction: 'Synthesises T4 (thyroxine) and T3 (triiodothyronine) regulating basal metabolic rate, plus calcitonin.',
    supplyOrInnervation: 'Superior and inferior thyroid arteries.',
    svgPin: {x: 100, y: 55, view: 'anterior'},
  },
  {
    id: 'st-spinal-cord',
    name: 'Spinal Cord',
    latinName: 'Medulla spinalis',
    system: 'Nervous System',
    region: 'Vertebral Canal',
    category: 'Neuro',
    location: 'Foramen magnum down to L1–L2 conus medullaris inside vertebral canal.',
    structureSummary: 'Butterfly-shaped central grey matter (dorsal sensory horns, ventral motor horns) surrounded by ascending/descending white-matter tracts; 31 spinal nerve pairs.',
    normalFunction: 'Transmits bidirectional sensory/motor signals between brain and periphery and integrates spinal reflex arcs.',
    supplyOrInnervation: 'Anterior and two posterior spinal arteries + segmental medullary arteries.',
    svgPin: {x: 100, y: 105, view: 'posterior'},
  },
  {
    id: 'st-diaphragm',
    name: 'Thoracic Diaphragm',
    latinName: 'Diaphragma',
    system: 'Respiratory & Muscular Systems',
    region: 'Thoracoabdominal Boundary',
    category: 'Muscle',
    location: 'Dome-shaped musculotendinous partition separating thoracic and abdominal cavities.',
    structureSummary: 'Peripheral radial skeletal muscle fibres converging onto a central trefoil aponeurotic tendon.',
    normalFunction: 'Primary muscle of quiet inhalation: contracts and flattens downward (~1–2 cm), expanding thoracic volume and lowering intrapulmonary pressure.',
    supplyOrInnervation: 'Phrenic nerves (C3, C4, C5 — "C3, 4, 5 keeps the diaphragm alive").',
    svgPin: {x: 100, y: 98, view: 'anterior'},
  },
];

export const SKELETAL_BONES: BoneRef[] = [
  {id: 'bn-frontal', name: 'Frontal Bone', division: 'Axial', region: 'Cranium (Skull)', shapeType: 'Flat', countInBody: 1, articulations: 'Parietals, sphenoid, ethmoid, nasals, maxillae, zygomatics', function: 'Forms forehead and superior orbital roofs protecting frontal brain lobes.'},
  {id: 'bn-parietal', name: 'Parietal Bones', division: 'Axial', region: 'Cranium (Skull)', shapeType: 'Flat', countInBody: 2, articulations: 'Opposite parietal (sagittal suture), frontal, occipital, temporal, sphenoid', function: 'Forms superior and lateral sides of the cranial vault.'},
  {id: 'bn-mandible', name: 'Mandible', division: 'Axial', region: 'Facial Skeleton', shapeType: 'Irregular', countInBody: 1, articulations: 'Temporal bones at temporomandibular joints (TMJ)', function: 'Only freely movable skull bone; anchors lower teeth and mastication muscles.'},
  {id: 'bn-sternum', name: 'Sternum (Manubrium, Body, Xiphoid)', division: 'Axial', region: 'Thoracic Cage', shapeType: 'Flat', countInBody: 1, articulations: 'Clavicles and costal cartilages of ribs 1–7', function: 'Protects anterior mediastinum, heart, and great vessels.'},
  {id: 'bn-ribs', name: 'Ribs (12 Pairs)', division: 'Axial', region: 'Thoracic Cage', shapeType: 'Flat', countInBody: 24, articulations: 'Thoracic vertebrae T1–T12 posteriorly; sternum anteriorly (true/false)', function: 'Shields heart and lungs; elevates during forced inspiration ("bucket-handle" motion).'},
  {id: 'bn-vertebrae', name: 'Vertebrae (7C, 12T, 5L, Sacrum, Coccyx)', division: 'Axial', region: 'Vertebral Column', shapeType: 'Irregular', countInBody: 26, articulations: 'Intervertebral discs & facet joints between adjacent vertebrae', function: 'Transfers axial weight to pelvis, houses spinal cord, enables multi-planar trunk motion.'},
  {id: 'bn-clavicle', name: 'Clavicle (Collarbone)', division: 'Appendicular', region: 'Pectoral Girdle', shapeType: 'Long', countInBody: 2, articulations: 'Manubrium medially; acromion of scapula laterally', function: 'Struts shoulder away from ribcage, transmitting upper-limb force to axial skeleton.'},
  {id: 'bn-scapula', name: 'Scapula (Shoulder Blade)', division: 'Appendicular', region: 'Pectoral Girdle', shapeType: 'Flat', countInBody: 2, articulations: 'Clavicle & humerus (glenoid cavity)', function: 'Mobile muscular anchor providing wide multi-axial shoulder range.'},
  {id: 'bn-humerus', name: 'Humerus', division: 'Appendicular', region: 'Upper Limb (Arm)', shapeType: 'Long', countInBody: 2, articulations: 'Scapula at glenohumeral joint; radius & ulna at elbow', function: 'Primary upper-arm lever supporting shoulder and elbow flexion/extension.'},
  {id: 'bn-radius-ulna', name: 'Radius & Ulna', division: 'Appendicular', region: 'Upper Limb (Forearm)', shapeType: 'Long', countInBody: 4, articulations: 'Humerus, proximal/distal radioulnar joints, proximal carpals (radius)', function: 'Radius pivots across ulna during pronation/supination; ulna forms olecranon elbow hinge.'},
  {id: 'bn-pelvis', name: 'Coxal Bones (Ilium, Ischium, Pubis)', division: 'Appendicular', region: 'Pelvic Girdle', shapeType: 'Irregular', countInBody: 2, articulations: 'Sacrum (SI joint), contralateral pubis, femur (acetabulum)', function: 'Transfers upper-body load to lower limbs and protects pelvic viscera.'},
  {id: 'bn-femur', name: 'Femur (Thigh Bone)', division: 'Appendicular', region: 'Lower Limb (Thigh)', shapeType: 'Long', countInBody: 2, articulations: 'Acetabulum of pelvis proximally; tibia & patella distally', function: 'Longest and strongest human bone supporting standing weight and locomotion.'},
  {id: 'bn-patella', name: 'Patella (Kneecap)', division: 'Appendicular', region: 'Lower Limb (Knee)', shapeType: 'Sesamoid', countInBody: 2, articulations: 'Patellar groove of distal femur', function: 'Increases mechanical leverage of quadriceps tendon and shields anterior knee.'},
  {id: 'bn-tibia-fibula', name: 'Tibia & Fibula', division: 'Appendicular', region: 'Lower Limb (Leg)', shapeType: 'Long', countInBody: 4, articulations: 'Femur (tibia), tibiofibular joints, talus of ankle', function: 'Tibia bears axial leg weight; lateral fibula stabilises ankle mortise & muscle attachments.'},
  {id: 'bn-carpals-tarsals', name: 'Carpals (Wrist) & Tarsals (Ankle)', division: 'Appendicular', region: 'Hands & Feet', shapeType: 'Short', countInBody: 30, articulations: 'Forearm/leg distally and metacarpals/metatarsals', function: '8 carpals per wrist glide for fine dexterity; 7 tarsals per foot distribute body weight.'},
];

export const MUSCLES_LIST: MuscleRef[] = [
  {id: 'ms-biceps', name: 'Biceps Brachii', region: 'Anterior Arm', origin: 'Scapula (supraglenoid tubercle & coracoid process)', insertion: 'Radial tuberosity', primaryAction: 'Flexes elbow, supinates forearm, assists shoulder flexion', innervation: 'Musculocutaneous nerve (C5–C6)', antagonist: 'Triceps Brachii'},
  {id: 'ms-triceps', name: 'Triceps Brachii', region: 'Posterior Arm', origin: 'Infraglenoid tubercle of scapula; posterior humerus', insertion: 'Olecranon process of ulna', primaryAction: 'Extends forearm at elbow', innervation: 'Radial nerve (C6–C8)', antagonist: 'Biceps Brachii & Brachialis'},
  {id: 'ms-deltoid', name: 'Deltoid', region: 'Shoulder', origin: 'Lateral clavicle, acromion, spine of scapula', insertion: 'Deltoid tuberosity of humerus', primaryAction: 'Abducts arm (middle fibres); flexes/internally rotates (anterior); extends/externally rotates (posterior)', innervation: 'Axillary nerve (C5–C6)', antagonist: 'Latissimus Dorsi / Pectoralis Major'},
  {id: 'ms-pectoralis', name: 'Pectoralis Major', region: 'Anterior Thorax', origin: 'Clavicle, sternum, upper costal cartilages', insertion: 'Intertubercular sulcus of humerus', primaryAction: 'Adducts and medially rotates arm', innervation: 'Medial & lateral pectoral nerves', antagonist: 'Posterior Deltoid / Rhomboids'},
  {id: 'ms-latissimus', name: 'Latissimus Dorsi', region: 'Back / Trunk', origin: 'T7–L5 spinous processes, thoracolumbar fascia, iliac crest', insertion: 'Intertubercular groove of humerus', primaryAction: 'Extends, adducts, and medially rotates humerus', innervation: 'Thoracodorsal nerve (C6–C8)', antagonist: 'Deltoid (anterior/middle)'},
  {id: 'ms-trapezius', name: 'Trapezius', region: 'Upper Back & Neck', origin: 'External occipital protuberance, ligamentum nuchae, C7–T12', insertion: 'Lateral clavicle, acromion, scapular spine', primaryAction: 'Elevates, retracts, depresses, and upwardly rotates scapula', innervation: 'Spinal accessory nerve (CN XI)', antagonist: 'Serratus Anterior (for retraction)'},
  {id: 'ms-rectus-abdominis', name: 'Rectus Abdominis', region: 'Anterior Abdominal Wall', origin: 'Pubic crest and pubic symphysis', insertion: 'Xiphoid process and costal cartilages 5–7', primaryAction: 'Flexes lumbar spine and compresses abdominal viscera', innervation: 'Thoracoabdominal nerves (T7–T11)', antagonist: 'Erector Spinae'},
  {id: 'ms-quadriceps', name: 'Quadriceps Femoris (4 heads)', region: 'Anterior Thigh', origin: 'Anterior inferior iliac spine (rectus femoris) & femur shaft (vasti)', insertion: 'Tibial tuberosity via patellar ligament', primaryAction: 'Extends knee; rectus femoris also flexes hip', innervation: 'Femoral nerve (L2–L4)', antagonist: 'Hamstrings (Biceps Femoris, Semitendinosus, Semimembranosus)'},
  {id: 'ms-hamstrings', name: 'Hamstrings Group', region: 'Posterior Thigh', origin: 'Ischial tuberosity (and femur linea aspera for short head)', insertion: 'Proximal tibia and fibular head', primaryAction: 'Flexes knee and extends hip', innervation: 'Sciatic nerve (Tibial & Common Fibular divisions)', antagonist: 'Quadriceps Femoris'},
  {id: 'ms-gluteus-max', name: 'Gluteus Maximus', region: 'Gluteal / Hip', origin: 'Posterior ilium, sacrum, coccyx', insertion: 'Iliotibial tract and gluteal tuberosity of femur', primaryAction: 'Extends and externally rotates hip (rising from sitting / climbing)', innervation: 'Inferior gluteal nerve (L5–S2)', antagonist: 'Iliopsoas'},
  {id: 'ms-gastrocnemius', name: 'Gastrocnemius', region: 'Posterior Leg (Calf)', origin: 'Medial and lateral femoral condyles', insertion: 'Calcaneus via calcaneal (Achilles) tendon', primaryAction: 'Plantarflexes ankle and assists knee flexion', innervation: 'Tibial nerve (S1–S2)', antagonist: 'Tibialis Anterior'},
  {id: 'ms-tibialis-ant', name: 'Tibialis Anterior', region: 'Anterior Leg', origin: 'Lateral tibia and interosseous membrane', insertion: 'Medial cuneiform and 1st metatarsal base', primaryAction: 'Dorsiflexes and inverts foot', innervation: 'Deep fibular nerve (L4–L5)', antagonist: 'Gastrocnemius / Soleus'},
];

export const JOINTS_LIST: JointRef[] = [
  {id: 'jt-sutures', name: 'Cranial Sutures', structuralClass: 'Fibrous', subtype: 'Suture', mobility: 'Synarthrosis (Immovable)', examples: ['Sagittal suture', 'Coronal suture', 'Lambdoid suture'], allowedMovements: ['Minimal microscopic compliance in adulthood']},
  {id: 'jt-pubic', name: 'Pubic Symphysis & Intervertebral Discs', structuralClass: 'Cartilaginous', subtype: 'Symphysis (Fibrocartilage)', mobility: 'Amphiarthrosis (Slightly Movable)', examples: ['Pubic symphysis', 'Intervertebral symphyses'], allowedMovements: ['Shock absorption, slight compression & flexion']},
  {id: 'jt-hinge', name: 'Hinge Joint (Ginglymus)', structuralClass: 'Synovial', subtype: 'Uniaxial Hinge', mobility: 'Diarthrosis (Freely Movable)', examples: ['Elbow (humeroulnar)', 'Knee (modified hinge)', 'Interphalangeal joints'], allowedMovements: ['Flexion', 'Extension']},
  {id: 'jt-ball-socket', name: 'Ball-and-Socket Joint (Spheroidal)', structuralClass: 'Synovial', subtype: 'Multiaxial Ball & Socket', mobility: 'Diarthrosis (Freely Movable)', examples: ['Shoulder (glenohumeral)', 'Hip (acetabulofemoral)'], allowedMovements: ['Flexion', 'Extension', 'Abduction', 'Adduction', 'Medial/Lateral Rotation', 'Circumduction']},
  {id: 'jt-pivot', name: 'Pivot Joint (Trochoid)', structuralClass: 'Synovial', subtype: 'Uniaxial Pivot', mobility: 'Diarthrosis (Freely Movable)', examples: ['Atlantoaxial joint (C1–C2)', 'Proximal radioulnar joint'], allowedMovements: ['Uniaxial rotation (head "no", forearm pronation/supination)']},
  {id: 'jt-saddle', name: 'Saddle Joint (Sellar)', structuralClass: 'Synovial', subtype: 'Biaxial Saddle', mobility: 'Diarthrosis (Freely Movable)', examples: ['1st Carpometacarpal joint (thumb base)'], allowedMovements: ['Flexion/Extension', 'Abduction/Adduction', 'Opposition']},
  {id: 'jt-condyloid', name: 'Condyloid / Ellipsoid Joint', structuralClass: 'Synovial', subtype: 'Biaxial Condyloid', mobility: 'Diarthrosis (Freely Movable)', examples: ['Radiocarpal wrist joint', 'Metacarpophalangeal knuckles'], allowedMovements: ['Flexion/Extension', 'Radial/Ulnar deviation (Abduction/Adduction)']},
  {id: 'jt-plane', name: 'Plane / Gliding Joint', structuralClass: 'Synovial', subtype: 'Non-axial Gliding', mobility: 'Diarthrosis (Freely Movable)', examples: ['Intercarpal joints', 'Acromioclavicular joint', 'Vertebral facet joints'], allowedMovements: ['Translation / gliding across flat articular facets']},
];

export const HORMONES_LIST: HormoneRef[] = [
  {id: 'hr-insulin', name: 'Insulin', gland: 'Pancreas (Beta cells)', chemicalClass: 'Peptide / Protein', targetTissues: 'Skeletal muscle, adipose tissue, liver', normalPhysiologicalRole: 'Promotes cellular glucose uptake (GLUT4), glycogenesis, protein synthesis, and lipogenesis, lowering blood glucose.', regulationMechanism: 'Stimulated by rising blood glucose; inhibited by fasting/somatostatin.'},
  {id: 'hr-glucagon', name: 'Glucagon', gland: 'Pancreas (Alpha cells)', chemicalClass: 'Peptide / Protein', targetTissues: 'Hepatocytes (Liver)', normalPhysiologicalRole: 'Stimulates hepatic glycogenolysis and gluconeogenesis to raise blood glucose during fasting.', regulationMechanism: 'Stimulated by low blood glucose; inhibited by insulin.'},
  {id: 'hr-t3t4', name: 'Thyroxine (T4) & Triiodothyronine (T3)', gland: 'Thyroid Follicular Cells', chemicalClass: 'Amine / Amino Acid Derivative', targetTissues: 'Most nucleated body cells', normalPhysiologicalRole: 'Increases basal metabolic rate, mitochondrial O2 consumption, thermogenesis, and normal neuro-skeletal maturation.', regulationMechanism: 'Hypothalamic TRH -> Anterior Pituitary TSH -> negative feedback.'},
  {id: 'hr-cortisol', name: 'Cortisol', gland: 'Adrenal Cortex (Zona Fasciculata)', chemicalClass: 'Steroid', targetTissues: 'Liver, muscle, adipose, immune tissues', normalPhysiologicalRole: 'Supports diurnal energy mobilisation, gluconeogenesis, vascular tone sensitivity, and anti-inflammatory modulation.', regulationMechanism: 'HPA axis (CRH -> ACTH -> Cortisol negative feedback).'},
  {id: 'hr-adh', name: 'Antidiuretic Hormone (ADH / Vasopressin)', gland: 'Hypothalamus (released by Posterior Pituitary)', chemicalClass: 'Peptide / Protein', targetTissues: 'Renal collecting ducts, vascular smooth muscle', normalPhysiologicalRole: 'Inserts aquaporin-2 water channels to concentrate urine and conserve body water.', regulationMechanism: 'Hypothalamic osmoreceptors & arterial baroreceptors.'},
  {id: 'hr-aldosterone', name: 'Aldosterone', gland: 'Adrenal Cortex (Zona Glomerulosa)', chemicalClass: 'Steroid', targetTissues: 'Renal distal convoluted tubule & collecting duct', normalPhysiologicalRole: 'Increases Na+ reabsorption and K+ excretion, expanding extracellular volume and supporting blood pressure.', regulationMechanism: 'Renin-Angiotensin-Aldosterone System (RAAS) & serum K+.'},
  {id: 'hr-pth', name: 'Parathyroid Hormone (PTH)', gland: 'Parathyroid Glands', chemicalClass: 'Peptide / Protein', targetTissues: 'Bone, kidneys, indirectly small intestine (via calcitriol)', normalPhysiologicalRole: 'Raises plasma Ca2+ via bone resorption, renal Ca2+ reabsorption, and 1-alpha-hydroxylation of vitamin D.', regulationMechanism: 'Direct Ca2+-sensing receptor negative feedback.'},
  {id: 'hr-epinephrine', name: 'Adrenaline (Epinephrine)', gland: 'Adrenal Medulla', chemicalClass: 'Amine / Amino Acid Derivative', targetTissues: 'Heart, bronchioles, arterioles, liver', normalPhysiologicalRole: 'Rapidly increases heart rate, cardiac contractility, bronchodilation, and hepatic glycogen breakdown.', regulationMechanism: 'Preganglionic sympathetic splanchnic innervation.'},
  {id: 'hr-melatonin', name: 'Melatonin', gland: 'Pineal Gland', chemicalClass: 'Amine / Amino Acid Derivative', targetTissues: 'Suprachiasmatic nucleus (SCN)', normalPhysiologicalRole: 'Synchronises circadian sleep-wake rhythm with ambient light/dark cycles.', regulationMechanism: 'Retinohypothalamic tract suppresses secretion during daylight.'},
];

export const ANATOMY_QUESTION_BANK: AnatomyQuestion[] = [
  {
    id: 'aq-1',
    system: 'Cardiovascular System',
    difficulty: 'Foundation',
    prompt: 'Which heart valve lies between the left atrium and the left ventricle?',
    options: ['Tricuspid valve', 'Pulmonary semilunar valve', 'Mitral (bicuspid) valve', 'Aortic semilunar valve'],
    correctIndex: 2,
    explanation: 'The mitral (bicuspid) valve guards the left atrioventricular orifice, preventing backflow into the left atrium during ventricular systole.',
  },
  {
    id: 'aq-2',
    system: 'Respiratory System',
    difficulty: 'Foundation',
    prompt: 'According to Boyle\'s Law during quiet inhalation, what happens when the diaphragm contracts and flattens?',
    options: [
      'Thoracic volume decreases and intrapulmonary pressure rises',
      'Thoracic volume increases and intrapulmonary pressure drops below atmospheric pressure',
      'Alveoli collapse completely before air enters',
      'Intercostal muscles cease all tone immediately',
    ],
    correctIndex: 1,
    explanation: 'Increasing thoracic cavity volume lowers intrapulmonary pressure slightly below atmospheric pressure (~ -1 to -2 mmHg), drawing air inward.',
  },
  {
    id: 'aq-3',
    system: 'Skeletal System',
    difficulty: 'Foundation',
    prompt: 'How many pairs of thoracic vertebrae exist in the typical adult human vertebral column?',
    options: ['5', '7', '12', '24'],
    correctIndex: 2,
    explanation: 'The human spine typically has 7 cervical (C1–C7), 12 thoracic (T1–T12), and 5 lumbar (L1–L5) individual vertebrae plus sacrum and coccyx.',
  },
  {
    id: 'aq-4',
    system: 'Skeletal System',
    difficulty: 'Intermediate',
    prompt: 'Which bone is classified as a sesamoid bone developed within a tendon?',
    options: ['Clavicle', 'Patella', 'Sternum', 'Scapula'],
    correctIndex: 1,
    explanation: 'The patella forms within the quadriceps femoris tendon, improving knee extension leverage and protecting the anterior joint.',
  },
  {
    id: 'aq-5',
    system: 'Nervous System',
    difficulty: 'Intermediate',
    prompt: 'In a typical 5-component somatic spinal reflex arc, which component transmits signals away from the spinal cord to the skeletal muscle?',
    options: ['Sensory receptor', 'Afferent sensory neuron', 'Integration interneuron', 'Efferent motor neuron'],
    correctIndex: 3,
    explanation: 'The sequence is Receptor -> Sensory (Afferent) Neuron -> Integration Centre -> Motor (Efferent) Neuron -> Effector.',
  },
  {
    id: 'aq-6',
    system: 'Digestive System',
    difficulty: 'Intermediate',
    prompt: 'Which major vessels provide the dual blood supply to the liver?',
    options: [
      'Coeliac trunk and renal artery',
      'Hepatic portal vein (~75%) and hepatic artery proper (~25%)',
      'Superior mesenteric vein and pulmonary vein',
      'Inferior vena cava and splenic artery',
    ],
    correctIndex: 1,
    explanation: 'The hepatic portal vein delivers absorbed nutrients from the GI tract (~75% of flow), while the hepatic artery proper delivers oxygenated blood (~25%).',
  },
  {
    id: 'aq-7',
    system: 'Urinary System',
    difficulty: 'Intermediate',
    prompt: 'What is the basic structural and functional filtration unit of the human kidney?',
    options: ['Alveolus', 'Sarcomere', 'Nephron', 'Osteon'],
    correctIndex: 2,
    explanation: 'Each kidney houses roughly one million nephrons (renal corpuscle + proximal tubule + loop of Henle + distal tubule).',
  },
  {
    id: 'aq-8',
    system: 'Muscular System',
    difficulty: 'Advanced',
    prompt: 'In a contracting skeletal muscle sarcomere, which structure narrows as actin thin filaments slide past myosin thick filaments?',
    options: ['A-band length', 'Z-disc thickness', 'I-band and H-zone width', 'Myosin filament length'],
    correctIndex: 2,
    explanation: 'Filaments themselves do not shorten (A-band stays constant); overlap increases so the H-zone and I-band narrow as Z-discs move closer.',
  },
  {
    id: 'aq-9',
    system: 'Endocrine System',
    difficulty: 'Intermediate',
    prompt: 'Which pancreatic islet cells secrete insulin in response to elevated blood glucose?',
    options: ['Alpha cells', 'Beta cells', 'Delta cells', 'Acinar cells'],
    correctIndex: 1,
    explanation: 'Pancreatic beta cells in the Islets of Langerhans secrete insulin; alpha cells secrete glucagon; acinar cells perform exocrine enzyme secretion.',
  },
  {
    id: 'aq-10',
    system: 'Nervous System',
    difficulty: 'Foundation',
    prompt: 'Which cerebral lobe primarily houses the primary visual cortex?',
    options: ['Frontal lobe', 'Parietal lobe', 'Temporal lobe', 'Occipital lobe'],
    correctIndex: 3,
    explanation: 'The occipital lobe at the posterior pole of the cerebrum integrates visual pathways via the optic radiations.',
  },
  {
    id: 'aq-11',
    system: 'Nervous System',
    difficulty: 'Intermediate',
    prompt: 'Which anatomical plane divides the body into anterior (front) and posterior (back) portions?',
    options: ['Midsagittal plane', 'Coronal (frontal) plane', 'Transverse (axial) plane', 'Oblique plane'],
    correctIndex: 1,
    explanation: 'The coronal (frontal) plane runs vertically from side to side, separating anterior from posterior structures.',
  },
  {
    id: 'aq-12',
    system: 'Cardiovascular System',
    difficulty: 'Advanced',
    prompt: 'In normal resting adults, approximately what proportion of total blood volume consists of plasma vs formed elements?',
    options: ['20% plasma / 80% cells', '55% plasma / 45% formed elements', '75% plasma / 25% formed elements', '45% plasma / 55% formed elements'],
    correctIndex: 1,
    explanation: 'Whole blood typically separates on centrifugation into ~55% liquid plasma and ~45% formed elements (predominantly erythrocytes).',
  },
];
