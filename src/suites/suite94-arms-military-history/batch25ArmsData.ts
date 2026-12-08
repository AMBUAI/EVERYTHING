export interface HistoricalFirearmEntry {
  id: string;
  name: string;
  era: string;
  yearIntroduced: number;
  origin: string;
  category: 'Handgonne & Matchlock' | 'Flintlock & Wheel-Lock' | 'Percussion & Revolver' | 'Rifle' | 'Shotgun' | 'Pistol' | 'Military Service Arm';
  ignitionSystem: string;
  museumClassification: string;
  historicalContext: string;
  museumNote: string;
  sourceCitation: string;
}

export interface ClassificationEntry {
  id: string;
  category: string;
  group: 'Firearm' | 'Ammunition';
  historicalOrigin: string;
  distinguishingTraits: string;
  archivalExamples: string;
}

export interface GlossaryEntry {
  term: string;
  domain: 'Firearm History' | 'Ammunition Science' | 'Military History';
  definition: string;
  eraNote: string;
}

export interface CalibreNamingEntry {
  designation: string;
  convention: 'Imperial (inch-based nominal)' | 'Metric (mm nominal)' | 'Historical / Named';
  originYear: string;
  namingExplanation: string;
  context: string;
}

export interface ShotgunGaugeEntry {
  gauge: string;
  historicalBasis: string;
  nominalBoreMm: string;
  historicalContext: string;
}

export interface AmmoEraEntry {
  id: string;
  eraName: string;
  period: string;
  origin: string;
  archivalDescription: string;
  museumSignificance: string;
}

export interface MilitaryTechMilestone {
  id: string;
  domain: 'Artillery' | 'Armoured Vehicles' | 'Military Aircraft' | 'Naval Technology' | 'Military Communications' | 'Military Uniforms' | 'Field Equipment';
  title: string;
  year: number;
  era: string;
  countryOrRegion: string;
  historicalSignificance: string;
  source: string;
}

export interface MilitaryMuseumEntry {
  id: string;
  name: string;
  city: string;
  country: string;
  founded: string;
  focus: string;
  highlightExhibits: string;
  officialUrl: string;
}

export interface MultilingualTermEntry {
  english: string;
  french: string;
  german: string;
  spanish: string;
  hindi: string;
  japanese: string;
  context: string;
}

export interface ArmsLawReferenceEntry {
  id: string;
  jurisdiction: string;
  primaryStatute: string;
  keyAuthority: string;
  summary: string;
  officialSourceUrl: string;
  lastVerified: string;
}

export interface SafetyEducationEntry {
  id: string;
  topic: 'Safe Storage' | 'Accident Prevention';
  title: string;
  principle: string;
  guidanceNote: string;
  sourceAttribution: string;
}

export interface ConflictTimelineEntry {
  id: string;
  conflict: string;
  years: string;
  startYear: number;
  region: string;
  technologicalShift: string;
  historicalOutcome: string;
}

export interface MilitaryUnitLevel {
  level: number;
  unitName: string;
  typicalHistoricalSize: string;
  traditionalCommandRank: string;
  roleSummary: string;
}

export interface ResearchSourceEntry {
  id: string;
  title: string;
  authorOrInstitution: string;
  year: string;
  topic: string;
  referenceUrl: string;
  summary: string;
}

export interface ArmsQuizQuestion {
  id: string;
  topic: 'Firearms History' | 'Ammunition Science' | 'Military Technology' | 'Museums & Law' | 'Safety Education';
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export const HISTORICAL_FIREARMS: HistoricalFirearmEntry[] = [
  {
    id: 'hf-handgonne',
    name: 'Medieval Bronze Hand Cannon (Handgonne)',
    era: 'Late Medieval',
    yearIntroduced: 1326,
    origin: 'China / Europe',
    category: 'Handgonne & Matchlock',
    ignitionSystem: 'Manual touch-hole',
    museumClassification: 'Early Handheld Thermal Arm',
    historicalContext: 'One of the earliest documented portable black-powder tubes mounted on a wooden tiller.',
    museumNote: 'Catalogued in 14th-century Florentine municipal records and the Heilongjiang archaeological specimens (c. 1288).',
    sourceCitation: 'Royal Armouries Leeds & Needham Science & Civilisation Archive',
  },
  {
    id: 'hf-arquebus',
    name: 'Matchlock Arquebus',
    era: 'Renaissance (15th–16th Century)',
    yearIntroduced: 1475,
    origin: 'Habsburg Europe / Ottoman Empire / Japan (Tanegashima)',
    category: 'Handgonne & Matchlock',
    ignitionSystem: 'Serpentine matchlock',
    museumClassification: 'Long Gun · Smoothbore Matchlock',
    historicalContext: 'Introduced a mechanical S-shaped serpentine arm allowing the operator to aim with both hands instead of holding an external ember.',
    museumNote: 'Adopted rapidly across Europe, the Ottoman Janissary corps, Mughal armies, and Sengoku-period Japan after 1543.',
    sourceCitation: 'Musée de l’Armée, Paris & Metropolitan Museum Arms & Armor',
  },
  {
    id: 'hf-wheellock',
    name: 'Nuremberg Wheel-Lock Pistol',
    era: 'Renaissance (16th Century)',
    yearIntroduced: 1505,
    origin: 'Germany / Austria',
    category: 'Flintlock & Wheel-Lock',
    ignitionSystem: 'Spring-wound serrated steel wheel & pyrite',
    museumClassification: 'Short Arm · Wheel-Lock Mechanism',
    historicalContext: 'Early clockwork-inspired ignition mechanism removing the need for a burning slow match, famously used by Renaissance cavalry.',
    museumNote: 'Ornately inlaid examples survive in Dresden Armory and Kunsthistorisches Museum Vienna.',
    sourceCitation: 'Kunsthistorisches Museum Vienna',
  },
  {
    id: 'hf-charleville',
    name: 'Charleville Model 1777 Musket',
    era: '18th-Century Enlightenment',
    yearIntroduced: 1777,
    origin: 'France',
    category: 'Flintlock & Wheel-Lock',
    ignitionSystem: 'Flintlock (battery & frizzen)',
    museumClassification: 'Infantry Smoothbore Flintlock Musket',
    historicalContext: 'Standard French infantry long arm supplied extensively during the American Revolutionary War and Napoleonic campaigns.',
    museumNote: 'Demonstrates 18th-century arsenals moving toward standardised barrel bands and interchangeable parts research.',
    sourceCitation: 'Musée de l’Armée, Paris',
  },
  {
    id: 'hf-brownbess',
    name: 'Land Pattern Flintlock Musket ("Brown Bess")',
    era: 'Georgian / Napoleonic Era',
    yearIntroduced: 1722,
    origin: 'Great Britain',
    category: 'Military Service Arm',
    ignitionSystem: 'Flintlock',
    museumClassification: 'Standard British Infantry Smoothbore Musket',
    historicalContext: 'Served across more than a century of British military history in North America, Europe, and India.',
    museumNote: 'Famous in museum collections for brass furniture and Tower of London proof marks.',
    sourceCitation: 'Royal Armouries Collection, Leeds',
  },
  {
    id: 'hf-baker-rifle',
    name: 'Baker Infantry Rifle (Pattern 1800)',
    era: 'Napoleonic Wars',
    yearIntroduced: 1800,
    origin: 'Great Britain',
    category: 'Rifle',
    ignitionSystem: 'Flintlock',
    museumClassification: 'Rifled Flintlock Long Arm',
    historicalContext: 'Designed by Ezekiel Baker for British light infantry rifle regiments, illustrating the contrast between slower-loading rifles and smoothbore muskets.',
    museumNote: 'Distinguished by quarter-turn rifling and shorter 30-inch barrel relative to line infantry muskets.',
    sourceCitation: 'National Army Museum, London',
  },
  {
    id: 'hf-colt-paterson',
    name: 'Colt Paterson Percussion Revolver',
    era: 'Early 19th Century',
    yearIntroduced: 1836,
    origin: 'United States',
    category: 'Percussion & Revolver',
    ignitionSystem: 'Percussion cap (caplock)',
    museumClassification: 'Revolving Cylinder Percussion Handgun',
    historicalContext: 'Samuel Colt’s 1836 patent popularised mechanically indexed revolving chambers using Alexander Forsyth’s fulminate percussion concept.',
    museumNote: 'Preserved specimens at the Smithsonian National Museum of American History.',
    sourceCitation: 'Smithsonian Institution',
  },
  {
    id: 'hf-enfield-1853',
    name: 'Pattern 1853 Enfield Rifle-Musket',
    era: 'Mid-19th Century',
    yearIntroduced: 1853,
    origin: 'United Kingdom',
    category: 'Rifle',
    ignitionSystem: 'Percussion cap',
    museumClassification: 'Muzzle-Loading Percussion Rifle-Musket',
    historicalContext: 'Key mid-19th century historical artefact noted in Crimean War history and the 1857 Indian Uprising due to controversies over greased paper cartridges.',
    museumNote: 'Displays transition from smoothbore muskets to Minié-style expanding projectile rifling.',
    sourceCitation: 'Imperial War Museum & National Archives UK',
  },
  {
    id: 'hf-dreyse',
    name: 'Dreyse Needle Gun (Zündnadelgewehr M1841)',
    era: 'Mid-19th Century',
    yearIntroduced: 1841,
    origin: 'Prussia (Germany)',
    category: 'Military Service Arm',
    ignitionSystem: 'Breech-loading bolt & internal needle',
    museumClassification: 'Early Breech-Loading Bolt Rifle',
    historicalContext: 'First widely adopted military breech-loading bolt rifle using self-contained paper cartridges, allowing soldiers to reload while prone.',
    museumNote: 'Catalogued as a turning point in mid-19th-century European infantry tactics (1866 Austro-Prussian War).',
    sourceCitation: 'Militärhistorisches Museum der Bundeswehr, Dresden',
  },
  {
    id: 'hf-henry-1860',
    name: 'Henry Model 1860 Repeating Rifle',
    era: '19th Century',
    yearIntroduced: 1860,
    origin: 'United States',
    category: 'Rifle',
    ignitionSystem: 'Rimfire metallic cartridge',
    museumClassification: 'Lever-Action Tubular-Magazine Rifle',
    historicalContext: 'Demonstrated how self-contained metallic cartridges enabled reliable multi-shot lever-action mechanisms.',
    museumNote: 'Precursor to late-19th-century Winchester museum series at Cody Firearms Museum.',
    sourceCitation: 'Cody Firearms Museum, Buffalo Bill Center of the West',
  },
  {
    id: 'hf-saa-1873',
    name: 'Colt Single Action Army (M1873)',
    era: 'Late 19th Century',
    yearIntroduced: 1873,
    origin: 'United States',
    category: 'Percussion & Revolver',
    ignitionSystem: 'Centre-fire metallic cartridge',
    museumClassification: 'Single-Action Metallic-Cartridge Revolver',
    historicalContext: 'Iconic transition from percussion cap revolvers to brass centre-fire cartridge handguns during late 19th-century US cavalry service.',
    museumNote: 'Well-documented factory ledger provenance archives survive at the Wadsworth Atheneum & Cody Museum.',
    sourceCitation: 'Cody Firearms Museum Archive',
  },
  {
    id: 'hf-double-shotgun',
    name: 'Anson & Deeley Boxlock Side-by-Side Shotgun',
    era: 'Victorian Sporting Era',
    yearIntroduced: 1875,
    origin: 'Birmingham, United Kingdom',
    category: 'Shotgun',
    ignitionSystem: 'Hammerless boxlock centre-fire',
    museumClassification: 'Break-Action Double-Barrel Smoothbore Shotgun',
    historicalContext: 'Patented in 1875 by William Anson and John Deeley, transforming classic English sporting shotguns from external hammers to enclosed boxlock actions.',
    museumNote: 'Exhibited globally as a milestone in Victorian precision metalworking.',
    sourceCitation: 'Royal Armouries / Birmingham Proof House History',
  },
  {
    id: 'hf-lebel-1886',
    name: 'Lebel Model 1886 Service Rifle',
    era: 'Fin de Siècle',
    yearIntroduced: 1886,
    origin: 'France',
    category: 'Military Service Arm',
    ignitionSystem: 'Bolt-action smokeless-era cartridge',
    museumClassification: 'First Smokeless-Propellant Service Rifle',
    historicalContext: 'Marked the global transition in 1886 away from black-powder infantry arms after Paul Vieille’s Poudre B innovation.',
    museumNote: 'Extensively displayed in WWI collections at Verdun Memorial & Musée de l’Armée.',
    sourceCitation: 'Musée de l’Armée, Paris',
  },
  {
    id: 'hf-mauser-1898',
    name: 'Gewehr 98 (Mauser System 98)',
    era: 'Turn of the 20th Century',
    yearIntroduced: 1898,
    origin: 'Germany',
    category: 'Rifle',
    ignitionSystem: 'Controlled-feed bolt action',
    museumClassification: 'Standardised 20th-Century Bolt-Action Rifle',
    historicalContext: 'Paul Mauser’s 1898 bolt architecture influenced the majority of 20th-century sporting and service bolt-action rifles worldwide.',
    museumNote: 'Analysed in engineering museums for twin front locking lugs and internal box magazine geometry.',
    sourceCitation: 'Bundeswehr Museum of German Defense Technology, Koblenz',
  },
  {
    id: 'hf-luger-p08',
    name: 'Parabellum-Pistole (Luger P08)',
    era: 'Early 20th Century',
    yearIntroduced: 1900,
    origin: 'Switzerland / Germany',
    category: 'Pistol',
    ignitionSystem: 'Toggle-lock short-recoil',
    museumClassification: 'Early Self-Loading Semi-Automatic Pistol',
    historicalContext: 'Georg Luger refined Hugo Borchardt’s articulated toggle-lock mechanism, adopted first by Switzerland (1900) and later Imperial Germany (1908).',
    museumNote: 'Noted in museum design studies for its ergonomic grip angle and articulated knee-joint visual mechanism.',
    sourceCitation: 'Swiss National Museum & IWM London',
  },
  {
    id: 'hf-lee-enfield',
    name: 'Short Magazine Lee-Enfield (SMLE No. 1 Mk III)',
    era: 'First & Second World Wars',
    yearIntroduced: 1907,
    origin: 'United Kingdom / Commonwealth',
    category: 'Military Service Arm',
    ignitionSystem: 'Rear-locking bolt action',
    museumClassification: 'Commonwealth Bolt-Action Service Rifle',
    historicalContext: 'Served British, Indian, Australian, Canadian, and New Zealand forces across two World Wars with a characteristic 10-round charger-fed magazine.',
    museumNote: 'Extensively preserved at IWM London, Australian War Memorial, and Indian military heritage museums.',
    sourceCitation: 'Imperial War Museum London',
  },
  {
    id: 'hf-m1911',
    name: 'Model 1911 Self-Loading Pistol',
    era: 'Early 20th Century',
    yearIntroduced: 1911,
    origin: 'United States',
    category: 'Pistol',
    ignitionSystem: 'Short-recoil tilting barrel',
    museumClassification: 'Service Semi-Automatic Handgun',
    historicalContext: 'John Moses Browning’s tilting-barrel locked-breech layout became the foundational architecture for modern self-loading pistols.',
    museumNote: 'Historic specimens documented in US Army Ordnance Museum archives.',
    sourceCitation: 'US Army Ordnance Museum',
  },
  {
    id: 'hf-m1-garand',
    name: 'M1 Garand Service Rifle',
    era: 'Mid-20th Century (WWII)',
    yearIntroduced: 1936,
    origin: 'United States',
    category: 'Military Service Arm',
    ignitionSystem: 'Gas-operated semi-automatic',
    museumClassification: 'Standard Semi-Automatic Infantry Rifle',
    historicalContext: 'Designed by John Garand at Springfield Armory; became the first standard-issue semi-automatic infantry rifle of a major armed force in WWII.',
    museumNote: 'Recognised in museums for its eight-round en-bloc clip ejection.',
    sourceCitation: 'Springfield Armory National Historic Site',
  },
  {
    id: 'hf-pump-shotgun',
    name: 'Winchester Model 1912 Pump-Action Shotgun',
    era: 'Early 20th Century',
    yearIntroduced: 1912,
    origin: 'United States',
    category: 'Shotgun',
    ignitionSystem: 'Slide / Pump action',
    museumClassification: 'Hammerless Pump-Action Repeating Shotgun',
    historicalContext: 'Designed by T.C. Johnson, demonstrating smoothbore repeating engineering in 12-, 16-, and 20-gauge sporting and utility roles.',
    museumNote: 'Documented at the Cody Firearms Museum.',
    sourceCitation: 'Cody Firearms Museum',
  },
];

export const FIREARM_CLASSES: ClassificationEntry[] = [
  {
    id: 'fc-handgun',
    category: 'Handguns (Pistols & Revolvers)',
    group: 'Firearm',
    historicalOrigin: '16th-century wheel-lock cavalry pistols to 19th-century revolvers & 20th-century self-loaders',
    distinguishingTraits: 'Short barrel designed to be held and fired one-handed or two-handed without a shoulder stock.',
    archivalExamples: 'Wheel-lock pistol, Flintlock duelling pistol, Colt Paterson, Luger P08, M1911',
  },
  {
    id: 'fc-rifle',
    category: 'Rifles',
    group: 'Firearm',
    historicalOrigin: '15th–16th century central European rifled hunting arms',
    distinguishingTraits: 'Shoulder-fired long gun with helical grooves (rifling) machined inside the bore to stabilise a single projectile.',
    archivalExamples: 'Baker Rifle, Dreyse Needle Gun, Mauser Gewehr 98, SMLE, M1 Garand',
  },
  {
    id: 'fc-shotgun',
    category: 'Shotguns (Smoothbore)',
    group: 'Firearm',
    historicalOrigin: '17th-century fowling pieces evolving into break-action & repeating smoothbores',
    distinguishingTraits: 'Shoulder-fired long arm typically featuring a smoothbore barrel and sized by gauge.',
    archivalExamples: 'Flintlock fowling piece, Anson & Deeley boxlock double, Winchester Model 1912',
  },
  {
    id: 'fc-musket',
    category: 'Historical Muskets & Arquebuses',
    group: 'Firearm',
    historicalOrigin: '15th–19th centuries',
    distinguishingTraits: 'Muzzle-loading long arms historically used before metallic cartridges and standard infantry rifles.',
    archivalExamples: 'Tanegashima matchlock, Charleville 1777, Brown Bess',
  },
  {
    id: 'ac-rimfire',
    category: 'Rimfire Cartridges',
    group: 'Ammunition',
    historicalOrigin: 'Patented by Louis-Nicolas Flobert (1845) & Smith & Wesson (.22 Short, 1857)',
    distinguishingTraits: 'Historical self-contained cartridge format with priming compound inside the hollow outer rim.',
    archivalExamples: 'Historic Flobert saloon rounds, Henry 1860 rimfire heritage specimens',
  },
  {
    id: 'ac-centrefire',
    category: 'Centre-Fire Cartridges',
    group: 'Ammunition',
    historicalOrigin: 'Mid-19th century (Pottet, Boxer & Berdan historical patents, 1850s–1860s)',
    distinguishingTraits: 'Metallic case with a centrally seated primer pocket in the base headstamp.',
    archivalExamples: 'Snider-Enfield Boxer heritage round, .303 British archival cases, .45 Colt archival',
  },
  {
    id: 'ac-shotshell',
    category: 'Shotshells',
    group: 'Ammunition',
    historicalOrigin: 'Transitioned from brass/waxed paper hulls (1870s) to 20th-century ribbed polymer hulls',
    distinguishingTraits: 'Cylindrical hull designed for smoothbore shotguns sized by gauge and length nomenclature.',
    archivalExamples: 'Vintage paper-cased Eley & Kynoch museum shells',
  },
  {
    id: 'ac-artillery',
    category: 'Artillery & Naval Ordinance Cases (Museum)',
    group: 'Ammunition',
    historicalOrigin: 'Late 19th-century quick-firing naval & field artillery',
    distinguishingTraits: 'Distinguished by fixed, semi-fixed, or separate-loading large-calibre museum casing systems.',
    archivalExamples: 'French 75 mm Mle 1897 fixed brass museum case',
  },
];

export const FIREARM_GLOSSARY: GlossaryEntry[] = [
  {term: 'Matchlock', domain: 'Firearm History', definition: 'Early mechanical lock holding a smouldering cord (slow match) moved toward a priming pan when the trigger is pulled.', eraNote: 'c. 1470s–1700'},
  {term: 'Wheel-lock', domain: 'Firearm History', definition: 'Spring-tensioned serrated steel wheel spinning against iron pyrite to generate sparks without an exposed match.', eraNote: 'c. 1500–1680'},
  {term: 'Flintlock', domain: 'Firearm History', definition: 'Lock mechanism striking a piece of flint against a hinged steel frizzen to direct sparks into a priming pan.', eraNote: 'c. 1610–1840s'},
  {term: 'Percussion Cap (Caplock)', domain: 'Firearm History', definition: 'External copper cap seated on a hollow nipple; hammer impact initiates ignition inside the breech.', eraNote: 'c. 1820s–1860s'},
  {term: 'Rifling', domain: 'Firearm History', definition: 'Helical grooves (lands and grooves) cut into a barrel bore to impart gyroscopic spin to a projectile.', eraNote: '15th century onward'},
  {term: 'Breech-Loader', domain: 'Firearm History', definition: 'Firearm loaded from the rear end of the barrel (breech) rather than down the muzzle.', eraNote: '19th century adoption'},
  {term: 'Bolt Action', domain: 'Firearm History', definition: 'Manual breech mechanism operated by lifting and retracting a cylindrical bolt handle.', eraNote: '1841 onward'},
  {term: 'Headstamp', domain: 'Ammunition Science', definition: 'Stamped markings on the flat base of a cartridge case identifying manufacturer, calibre designation, or year of museum archive.', eraNote: 'Late 19th century onward'},
  {term: 'Nominal Calibre', domain: 'Ammunition Science', definition: 'Historical naming label referring approximately to internal bore or projectile diameter; actual naming varies across imperial and metric traditions.', eraNote: '19th century onward'},
  {term: 'Gauge', domain: 'Ammunition Science', definition: 'Traditional smoothbore bore sizing based on the count of equal-sized pure lead spheres weighing one avoirdupois pound.', eraNote: '17th century onward'},
  {term: 'Case / Hull', domain: 'Ammunition Science', definition: 'Protective outer body of a self-contained cartridge or shotshell (brass, steel, copper, or historic paper).', eraNote: '1840s onward'},
  {term: 'Casemate', domain: 'Military History', definition: 'Fortified vaulted chamber or armoured shipboard compartment housing historical artillery.', eraNote: '16th–20th centuries'},
];

export const AMMO_EVOLUTION: AmmoEraEntry[] = [
  {id: 'ae-loose', eraName: 'Loose Powder & Flask Era', period: '14th–16th Century', origin: 'Eurasia', archivalDescription: 'Separate horn or metal flasks carried dry powder while lead balls were kept in pouches; vulnerable to dampness.', museumSignificance: 'Museum flasks illustrate early guild craftsmanship in antler, brass, and leather.'},
  {id: 'ae-paper', eraName: 'Pre-Measured Paper Cartridge', period: '16th–Mid-19th Century', origin: 'Europe', archivalDescription: 'Paper tubes wrapped a single measured projectile and charge for faster muzzle-loading infantry drill.', museumSignificance: 'Historical inflection point in the 1853 Enfield controversy in colonial India.'},
  {id: 'ae-pinfire', eraName: 'Lefaucheux Pinfire Metallic Cartridge', period: '1835–1880s', origin: 'France', archivalDescription: 'Early brass-base cartridge featuring a protruding radial brass pin struck by the hammer.', museumSignificance: 'First widely marketed self-contained metallic cartridge design in museum collections.'},
  {id: 'ae-rimfire', eraName: 'Early Metallic Rimfire Era', period: '1845–1870s', origin: 'France / USA', archivalDescription: 'Spun copper cartridges containing primer around the base rim, enabling practical tubular magazine repeaters.', museumSignificance: 'Key enabler for mid-19th century repeating sporting rifles.'},
  {id: 'ae-centrefire', eraName: 'Standardised Centre-Fire Brass Era', period: '1860s–20th Century', origin: 'UK / Europe / USA', archivalDescription: 'Drawn brass cylindrical or bottlenecked cases with standardised headstamps and replaceable base primers.', museumSignificance: 'Established international CIP/SAAMI nomenclature standards for identification and archival cataloguing.'},
];

export const CALIBRE_NAMING_GUIDE: CalibreNamingEntry[] = [
  {designation: '.303 British', convention: 'Imperial (inch-based nominal)', originYear: '1888', namingExplanation: 'Named in inches for nominal bore land diameter before rifling grooves; paired historically with the Lee-Metford and Lee-Enfield.', context: 'Commonwealth military museum collections'},
  {designation: '.45 Colt (Long Colt)', convention: 'Imperial (inch-based nominal)', originYear: '1873', namingExplanation: 'Named for nominal bullet/bore diameter in hundredths of an inch plus the developing manufacturer.', context: '19th-century US cavalry revolver archives'},
  {designation: '.30-06 Springfield', convention: 'Historical / Named', originYear: '1906', namingExplanation: 'Combined the nominal .30 calibre designation with the year of US Army standardisation (1906).', context: 'WWI & WWII archival US infantry collections'},
  {designation: '7.62×51mm (Metric notation)', convention: 'Metric (mm nominal)', originYear: '1954', namingExplanation: 'European metric convention lists nominal bore/projectile diameter (mm) × case length (mm) for exact dimensional cataloguing.', context: 'International NATO/CIP reference standards'},
  {designation: '9×19mm Parabellum', convention: 'Metric (mm nominal)', originYear: '1902', namingExplanation: 'Named from Georg Luger’s DWM factory cable address ("Parabellum") and nominal 9 mm diameter by 19 mm case length.', context: 'Early 20th-century European museum pistols'},
  {designation: '8×50mmR Lebel', convention: 'Metric (mm nominal)', originYear: '1886', namingExplanation: 'Metric notation with "R" denoting a rimmed ("Rimmed" / "Rand") base geometry for museum identification.', context: 'First smokeless-era service cartridge'},
];

export const SHOTGUN_GAUGE_CHART: ShotgunGaugeEntry[] = [
  {gauge: '4 Gauge', historicalBasis: '4 equal pure lead spheres totaling 1 lb (453.6 g)', nominalBoreMm: '26.73 mm (1.052 in)', historicalContext: '19th-century punt & wildfowling museum guns'},
  {gauge: '8 Gauge', historicalBasis: '8 equal lead spheres totaling 1 lb', nominalBoreMm: '21.21 mm (0.835 in)', historicalContext: 'Historic heavy wildfowling & industrial kiln-clearing pieces'},
  {gauge: '10 Gauge', historicalBasis: '10 equal lead spheres totaling 1 lb', nominalBoreMm: '19.69 mm (0.775 in)', historicalContext: 'Traditional heavy sporting & coach gun museums'},
  {gauge: '12 Gauge', historicalBasis: '12 equal lead spheres totaling 1 lb', nominalBoreMm: '18.53 mm (0.729 in)', historicalContext: 'Most common historical sporting & clay-target classification globally'},
  {gauge: '16 Gauge', historicalBasis: '16 equal lead spheres totaling 1 lb', nominalBoreMm: '16.83 mm (0.662 in)', historicalContext: 'Classic European & mid-20th century upland sporting guns'},
  {gauge: '20 Gauge', historicalBasis: '20 equal lead spheres totaling 1 lb', nominalBoreMm: '15.63 mm (0.615 in)', historicalContext: 'Light sporting smoothbores in museum collections'},
  {gauge: '28 Gauge', historicalBasis: '28 equal lead spheres totaling 1 lb', nominalBoreMm: '13.97 mm (0.550 in)', historicalContext: 'Small-frame classic sporting shotguns'},
  {gauge: '.410 Bore (Exception)', historicalBasis: 'Named directly in inches (0.410 in), NOT by the 1-lb sphere gauge rule', nominalBoreMm: '10.41 mm (0.410 in)', historicalContext: 'Would correspond mathematically to roughly 67-gauge if calculated by lead sphere weight'},
];

export const AMMUNITION_MUSEUM_COLLECTIONS = [
  {id: 'amc-1', archive: 'Imperial War Museum Headstamp Archive', location: 'London / Duxford, UK', period: '1880–1945', notes: 'Comprehensive Commonwealth brass headstamp classification ledgers used by historians to date archaeological sites.'},
  {id: 'amc-2', archive: 'IAA (International Ammunition Association) Reference', location: 'International Archival Network', period: '1835–Present', notes: 'Academic collector society documenting historical headstamps, patents, and non-operational museum cutaways.'},
  {id: 'amc-3', archive: 'Musée de l’Armée Artillery Shell Gallery', location: 'Paris, France', period: '1750–1945', notes: 'Preserves 18th-century solid shot, Gribeauval system gauges, and 1897 quick-fire brass shell casings.'},
  {id: 'amc-4', archive: 'Royal Armouries Leeds Cartridges & Locks Gallery', location: 'Leeds, UK', period: '1550–1980', notes: 'Showcases paper cartridges, Forsyth scent-bottle priming flasks, pinfire, and early Boxer brass casings.'},
];

export const MILITARY_TECH_MILESTONES: MilitaryTechMilestone[] = [
  {id: 'mt-1', domain: 'Artillery', title: 'Gribeauval Standardised Artillery System', year: 1765, era: '18th Century', countryOrRegion: 'France', historicalSignificance: 'Introduced interchangeable carriage wheels, lighter cast barrels, and calibrated sights, reshaping European field artillery.', source: 'Musée de l’Armée, Paris'},
  {id: 'mt-2', domain: 'Artillery', title: 'Canon de 75 modèle 1897 (Hydro-Pneumatic Recoil)', year: 1897, era: 'Late 19th Century', countryOrRegion: 'France', historicalSignificance: 'First field gun with a hydro-pneumatic recoil system keeping the carriage stationary after discharge.', source: 'Imperial War Museum'},
  {id: 'mt-3', domain: 'Armoured Vehicles', title: 'Mark I Tank (First Fielded Tracked Armoured Vehicle)', year: 1916, era: 'World War I', countryOrRegion: 'United Kingdom', historicalSignificance: 'First tracked armoured combat vehicle deployed at Flers-Courcelette in September 1916 to cross trenches and barbed wire.', source: 'The Tank Museum, Bovington'},
  {id: 'mt-4', domain: 'Armoured Vehicles', title: 'T-34 Medium Tank (Sloped Armour & Wide Tracks)', year: 1940, era: 'World War II', countryOrRegion: 'Soviet Union', historicalSignificance: 'Combined sloped glacis armour, wide tracks for mud/snow mobility, and mass-production engineering.', source: 'Bovington & Kubinka Historical Records'},
  {id: 'mt-5', domain: 'Military Aircraft', title: 'Sopwith Camel Biplane Fighter', year: 1917, era: 'World War I', countryOrRegion: 'United Kingdom', historicalSignificance: 'Demonstrated rapid evolution of rotary-engined aviation just 14 years after the Wright Flyer.', source: 'RAF Museum Hendon'},
  {id: 'mt-6', domain: 'Military Aircraft', title: 'Supermarine Spitfire & Hawker Hurricane', year: 1938, era: 'World War II', countryOrRegion: 'United Kingdom', historicalSignificance: 'All-metal stressed-skin monoplanes integrated with the Dowding radar early-warning network in 1940.', source: 'IWM Duxford'},
  {id: 'mt-7', domain: 'Naval Technology', title: 'HMS Warrior (Ocean-Going Ironclad Warship)', year: 1860, era: 'Victorian Naval Era', countryOrRegion: 'United Kingdom', historicalSignificance: 'First armour-plated, iron-hulled oceangoing warship, rendering wooden ships of the line obsolete overnight.', source: 'National Museum of the Royal Navy, Portsmouth'},
  {id: 'mt-8', domain: 'Naval Technology', title: 'HMS Dreadnought (All-Big-Gun Steam Turbine Battleship)', year: 1906, era: 'Edwardian Naval Era', countryOrRegion: 'United Kingdom', historicalSignificance: 'Introduced uniform heavy turrets and Parsons steam turbines, launching a global naval architectural revolution.', source: 'National Maritime Museum Greenwich'},
  {id: 'mt-9', domain: 'Military Communications', title: 'Chappe Optical Semaphore Telegraph', year: 1794, era: 'French Revolutionary Era', countryOrRegion: 'France', historicalSignificance: 'Relay towers transmitted encoded mechanical arm positions across France in minutes instead of days.', source: 'Musée des Arts et Métiers, Paris'},
  {id: 'mt-10', domain: 'Military Communications', title: 'Bletchley Park Bombe & Cipher Cryptanalysis', year: 1940, era: 'World War II', countryOrRegion: 'Poland / United Kingdom', historicalSignificance: 'Marian Rejewski, Alan Turing, and Gordon Welchman pioneered electro-mechanical cryptanalysis of encrypted radio traffic.', source: 'Bletchley Park Trust Archive'},
  {id: 'mt-11', domain: 'Military Uniforms', title: 'Adoption of Khaki Camouflage Service Dress', year: 1848, era: 'Mid-19th Century', countryOrRegion: 'British India (Corps of Guides)', historicalSignificance: 'Sir Harry Lumsden dyed white cotton uniforms in mud/tea hues ("khaki" = dust-coloured in Hindustani), beginning the shift away from bright scarlet/blue coats.', source: 'National Army Museum, London'},
  {id: 'mt-12', domain: 'Military Uniforms', title: 'Adrian & Brodie Steel Combat Helmets', year: 1915, era: 'World War I', countryOrRegion: 'France & United Kingdom', historicalSignificance: 'Reintroduced protective steel headgear to reduce head fragment injuries in industrialised trench warfare.', source: 'Musée de l’Armée & IWM'},
  {id: 'mt-13', domain: 'Field Equipment', title: 'Prismatic Lensatic Compass & Map Case', year: 1885, era: 'Late 19th Century', countryOrRegion: 'Europe', historicalSignificance: 'Enabled accurate artillery bearing sighting and field navigation alongside topographic ordnance survey maps.', source: 'Royal Geographical Society / Military Survey Archive'},
  {id: 'mt-14', domain: 'Field Equipment', title: 'Individual Field Dressing & Medical Tin', year: 1914, era: 'World War I', countryOrRegion: 'International', historicalSignificance: 'Standardised sterile gauze packets sewn into service tunics sharply reduced battlefield wound infection mortality.', source: 'Wellcome Collection & Army Medical Services Museum'},
];

export const MILITARY_MUSEUMS: MilitaryMuseumEntry[] = [
  {id: 'mm-1', name: 'Royal Armouries Museum', city: 'Leeds', country: 'United Kingdom', founded: '1660 (Tower origins; 1996 Leeds)', focus: 'Global arms, armour, medieval-to-modern firearms & hunting history', highlightExhibits: 'Oriental Gallery, Henry VIII Tournament Armour, Pattern Room heritage collection', officialUrl: 'https://royalarmouries.org'},
  {id: 'mm-2', name: 'Imperial War Museum (IWM London & Duxford)', city: 'London / Duxford', country: 'United Kingdom', founded: '1917', focus: 'Modern conflicts from 1914 to present, aviation, naval & social history', highlightExhibits: 'First World War Galleries, Historic Aviation Hangars at Duxford', officialUrl: 'https://www.iwm.org.uk'},
  {id: 'mm-3', name: 'Musée de l’Armée (Les Invalides)', city: 'Paris', country: 'France', founded: '1905', focus: 'Ancient, medieval, Louis XIV, Napoleonic & World War collections', highlightExhibits: 'Cabinet of Artillery Models, Charles de Gaulle Historial', officialUrl: 'https://www.musee-armee.fr'},
  {id: 'mm-4', name: 'The Tank Museum', city: 'Bovington, Dorset', country: 'United Kingdom', founded: '1923', focus: 'Armoured fighting vehicle engineering history from 1915 onward', highlightExhibits: 'Little Willie prototype, Mark I, Tiger 131', officialUrl: 'https://tankmuseum.org'},
  {id: 'mm-5', name: 'Heeresgeschichtliches Museum', city: 'Vienna', country: 'Austria', founded: '1869', focus: 'Central European military history from 16th century to 1945', highlightExhibits: 'Sarajevo 1914 Room, Naval Gallery of the Adriatic', officialUrl: 'https://www.hgm.at'},
  {id: 'mm-6', name: 'National Museum of the U.S. Air Force', city: 'Dayton, Ohio', country: 'United States', founded: '1923', focus: 'Aviation, radar, space and military aeronautics heritage', highlightExhibits: 'Wright B Flyer, Memphis Belle B-17F, Cold War Gallery', officialUrl: 'https://www.nationalmuseum.af.mil'},
  {id: 'mm-7', name: 'Australian War Memorial', city: 'Canberra', country: 'Australia', founded: '1941', focus: 'Commonwealth military history, Gallipoli, Pacific & peacekeeping archives', highlightExhibits: 'Hall of Memory, WWI & WWII Dioramas', officialUrl: 'https://www.awm.gov.au'},
  {id: 'mm-8', name: 'Cavalry Tank Museum', city: 'Ahilyanagar (Ahmednagar)', country: 'India', founded: '1994', focus: 'Indian Army armoured corps & historic captured/service vehicles', highlightExhibits: 'Rolls-Royce Armoured Car, Centurion & Vijayanta tanks', officialUrl: 'https://indianarmy.nic.in'},
  {id: 'mm-9', name: 'Cody Firearms Museum (Buffalo Bill Center)', city: 'Cody, Wyoming', country: 'United States', founded: '1975', focus: 'Historic American sporting and 19th-century repeating arms ledgers', highlightExhibits: 'Winchester factory archival records & engraved Victorian sporting rifles', officialUrl: 'https://centerofthewest.org'},
  {id: 'mm-10', name: 'Smithsonian National Museum of American History', city: 'Washington, D.C.', country: 'United States', founded: '1964', focus: 'National historic arms, Star-Spangled Banner & technological artefacts', highlightExhibits: 'The Price of Freedom exhibition', officialUrl: 'https://americanhistory.si.edu'},
];

export const ARMS_MULTILINGUAL_TERMS: MultilingualTermEntry[] = [
  {english: 'Barrel', french: 'Canon', german: 'Lauf', spanish: 'Cañón', hindi: 'नाल (Naal)', japanese: '銃身 (Jūshin)', context: 'Tubular metal component of a firearm or artillery piece'},
  {english: 'Breech', french: 'Culasse', german: 'Verschluss', spanish: 'Recámara / Cierre', hindi: 'ब्रीच (पिछला भाग)', japanese: '薬室部 (Yakushitsu)', context: 'Rear opening of a barrel where cartridges are loaded'},
  {english: 'Trigger', french: 'Détente', german: 'Abzug', spanish: 'Gatillo / Disparador', hindi: 'ट्रिगर', japanese: '引き金 (Hikigane)', context: 'Lever releasing the sear mechanism'},
  {english: 'Stock', french: 'Crosse', german: 'Schaft', spanish: 'Culata', hindi: 'बट / कुंदा', japanese: '銃床 (Jūshō)', context: 'Wooden or composite shoulder-braced body'},
  {english: 'Cartridge', french: 'Cartouche', german: 'Patrone', spanish: 'Cartucho', hindi: 'कारतूस (Kartoos)', japanese: '薬莢・実包 (Yakkyō)', context: 'Self-contained historic or modern casing unit'},
  {english: 'Bayonet', french: 'Baïonnette', german: 'Bajonett', spanish: 'Bayoneta', hindi: 'संगीन (Sangeen)', japanese: '銃剣 (Jūken)', context: 'Historic edged attachment mounted beneath a musket/rifle muzzle'},
  {english: 'Armour', french: 'Blindage / Armure', german: 'Panzerung', spanish: 'Blindaje', hindi: 'कवच (Kavach)', japanese: '装甲 (Sōkō)', context: 'Protective plate or medieval personal mail/plate'},
  {english: 'Artillery', french: 'Artillerie', german: 'Artillerie', spanish: 'Artillería', hindi: 'तोपखाना (Topkhana)', japanese: '砲兵・火砲 (Kahō)', context: 'Large-calibre field, siege, or naval guns'},
  {english: 'Fortification', french: 'Fortification', german: 'Befestigung', spanish: 'Fortificación', hindi: 'किलेबंदी', japanese: '要塞 (Yōsai)', context: 'Defensive earthwork, bastion, or masonry fortress'},
  {english: 'Museum Archive', french: 'Archives du musée', german: 'Museumsarchiv', spanish: 'Archivo del museo', hindi: 'संग्रहालय अभिलेख', japanese: '博物館資料室', context: 'Catalogued historical provenance records'},
];

export const ARMS_LAW_REFERENCES: ArmsLawReferenceEntry[] = [
  {
    id: 'law-in',
    jurisdiction: 'India',
    primaryStatute: 'The Arms Act, 1959 & Arms Rules, 2016 (amended 2019)',
    keyAuthority: 'Ministry of Home Affairs (NDAL-ALIS Portal)',
    summary: 'Establishes licensing tiers for non-prohibited/prohibited categories, unique identification numbers (UIN), storage duties, and maximum firearm limits per licensee under the 2019 amendment.',
    officialSourceUrl: 'https://www.indiacode.nic.in/handle/123456789/1398',
    lastVerified: '2026-12',
  },
  {
    id: 'law-uk',
    jurisdiction: 'United Kingdom (England, Wales & Scotland)',
    primaryStatute: 'Firearms Act 1968 (as amended by 1988 & 1997 Acts)',
    keyAuthority: 'Home Office & Local Police Firearms Licensing Units',
    summary: 'Differentiates Section 1 firearms, Section 2 shotguns, and antique exemptions (Section 58(2)), requiring police certification, home security inspection, and legitimate reason.',
    officialSourceUrl: 'https://www.legislation.gov.uk/ukpga/1968/27',
    lastVerified: '2026-12',
  },
  {
    id: 'law-us',
    jurisdiction: 'United States (Federal Overview)',
    primaryStatute: 'Gun Control Act of 1968 (18 U.S.C. Ch. 44) & National Firearms Act (26 U.S.C. Ch. 53)',
    keyAuthority: 'ATF & State/Local Statutory Authorities',
    summary: 'Federal baseline covering FFL dealer licensing, NICS background checks, interstate transfer rules, antique pre-1898 definitions, and distinct state-level statutory frameworks.',
    officialSourceUrl: 'https://uscode.house.gov',
    lastVerified: '2026-12',
  },
  {
    id: 'law-ca',
    jurisdiction: 'Canada',
    primaryStatute: 'Firearms Act (S.C. 1995, c. 39) & Criminal Code Part III',
    keyAuthority: 'RCMP Canadian Firearms Program',
    summary: 'Classifies non-restricted, restricted, and prohibited items; mandates Possession and Acquisition Licence (PAL), safety course certification, and regulatory storage rules.',
    officialSourceUrl: 'https://laws-lois.justice.gc.ca/eng/acts/f-11.6/',
    lastVerified: '2026-12',
  },
  {
    id: 'law-au',
    jurisdiction: 'Australia (National Framework)',
    primaryStatute: 'National Firearms Agreement (1996 / updated 2017) & State/Territory Acts',
    keyAuthority: 'State & Territory Police Firearms Registries',
    summary: 'Categories A–D and H implemented via state legislation requiring genuine reason, mandatory waiting periods, and certified safe storage.',
    officialSourceUrl: 'https://www.ag.gov.au',
    lastVerified: '2026-12',
  },
  {
    id: 'law-jp',
    jurisdiction: 'Japan',
    primaryStatute: 'Firearms and Swords Possession Control Law (Act No. 6 of 1958)',
    keyAuthority: 'National Public Safety Commission & Prefectural Police',
    summary: 'General prohibition with strictly vetted hunting/sport shotgun and antique sword cultural-heritage (Tōrokushō) registration.',
    officialSourceUrl: 'https://elaws.e-gov.go.jp',
    lastVerified: '2026-12',
  },
  {
    id: 'law-eu',
    jurisdiction: 'European Union (Directive Baseline)',
    primaryStatute: 'Directive (EU) 2021/555 on control of the acquisition and possession of weapons',
    keyAuthority: 'EU Member State National Authorities',
    summary: 'Sets harmonised minimum European categories (A, B, C), deactivation standards, marking/traceability rules, and European Firearms Pass for cross-border museum/sport travel.',
    officialSourceUrl: 'https://eur-lex.europa.eu',
    lastVerified: '2026-12',
  },
];

export const SAFE_STORAGE_PRINCIPLES: SafetyEducationEntry[] = [
  {
    id: 'ss-1',
    topic: 'Safe Storage',
    title: 'Locked Container & Certified Safe Standards',
    principle: 'Store historic or licensed items unloaded inside a purpose-built locked steel safe or security cabinet bolted to structural framing.',
    guidanceNote: 'Check jurisdictional requirements (e.g. UK Home Office Firearm Security Handbook or local statutory safe thickness standards).',
    sourceAttribution: 'UK Home Office Security Handbook / NSSF Project ChildSafe Educational Summary',
  },
  {
    id: 'ss-2',
    topic: 'Safe Storage',
    title: 'Separation & Key/Combination Control',
    principle: 'Prevent unauthorised access by keeping safe keys or biometric/digital access codes solely under authorised control—never leave keys hidden nearby.',
    guidanceNote: 'Separate locked compartments for museum inert items vs regulated materials reduce accidental misuse.',
    sourceAttribution: 'International Safety Education Best Practices',
  },
  {
    id: 'ss-3',
    topic: 'Safe Storage',
    title: 'Humidity & Environmental Preservation (Museum & Collector Care)',
    principle: 'Maintain stable relative humidity (typically ~40–50% RH with silica desiccants) to prevent corrosion, brass tarnish, or swelling of historic wooden stocks.',
    guidanceNote: 'Never store antique items inside moisture-trapping open-cell foam cases long-term.',
    sourceAttribution: 'Canadian Conservation Institute Museum Care Guidelines',
  },
];

export const ACCIDENT_PREVENTION_RULES: SafetyEducationEntry[] = [
  {
    id: 'ap-1',
    topic: 'Accident Prevention',
    title: 'Four Universal Education Safety Rules (Conceptual Awareness)',
    principle: '1) Always assume any item is loaded. 2) Never point toward anything unintended. 3) Keep fingers clear of triggers/mechanisms. 4) Know surrounding environment and backstop hazards.',
    guidanceNote: 'Summary for educational literacy only; never replaces certified in-person range or museum conservation training.',
    sourceAttribution: 'Universal Safety Curriculum',
  },
  {
    id: 'ap-2',
    topic: 'Accident Prevention',
    title: 'Child & Youth Accident Prevention ("Stop. Don’t Touch. Leave. Tell an Adult.")',
    principle: 'Educate children that if they ever encounter an unattended firearm or unknown metallic object/relic: Stop, do not touch it, leave the area immediately, and tell a trusted adult.',
    guidanceNote: 'Public health educational protocol proven to reduce unsupervised curiosity incidents.',
    sourceAttribution: 'Public Safety Youth Prevention Curriculum',
  },
  {
    id: 'ap-3',
    topic: 'Accident Prevention',
    title: 'Deteriorated & Unexploded Historic Ordnance (UXO) Caution',
    principle: 'If corroded historical artillery shells, grenades, or unknown old ammunition are unearthed or discovered in attics/collections, NEVER touch, clean, disassemble, heat, or transport them.',
    guidanceNote: 'Evacuate the immediate vicinity and contact local police / explosive ordnance disposal (EOD) authorities immediately.',
    sourceAttribution: 'UK / EU Heritage & UXO Public Safety Guidance',
  },
];

export const MILITARY_CONFLICT_TIMELINE: ConflictTimelineEntry[] = [
  {id: 'mc-1', conflict: 'Hundred Years’ War (Crécy & Castillon)', years: '1337–1453', startYear: 1337, region: 'Western Europe', technologicalShift: 'Transition from longbow dominance toward early siege bombard artillery at Castillon (1453).', historicalOutcome: 'Accelerated centralised state arsenals in Europe.'},
  {id: 'mc-2', conflict: 'Thirty Years’ War', years: '1618–1648', startYear: 1618, region: 'Central Europe', technologicalShift: 'Standardised matchlock muskets, pike-and-shot formations, and lighter mobile field guns under Maurice of Nassau and Gustavus Adolphus.', historicalOutcome: 'Treaty of Westphalia & standing professional armies.'},
  {id: 'mc-3', conflict: 'Napoleonic Wars', years: '1803–1815', startYear: 1803, region: 'Europe & Global Oceans', technologicalShift: 'Gribeauval field artillery mobility, optical Chappe telegraphs, and Brown Bess / Charleville flintlock mass armies.', historicalOutcome: 'Congress of Vienna & institutional military engineering academies.'},
  {id: 'mc-4', conflict: 'Crimean War', years: '1853–1856', startYear: 1853, region: 'Black Sea / Crimea', technologicalShift: 'First widespread conflict combining rifled percussion muskets, electric telegraphy, steam warships, railways, and war photography.', historicalOutcome: 'Major military medical & logistical reforms (Florence Nightingale).'},
  {id: 'mc-5', conflict: 'World War I', years: '1914–1918', startYear: 1914, region: 'Global (Europe, Middle East, Africa, Pacific)', technologicalShift: 'Quick-fire hydro-pneumatic artillery, machine guns, steel helmets, aircraft reconnaissance, armoured tanks, and radio.', historicalOutcome: 'Collapse of four empires & modern industrialised logistics.'},
  {id: 'mc-6', conflict: 'World War II', years: '1939–1945', startYear: 1939, region: 'Global', technologicalShift: 'Radar early warning, Enigma/cryptanalytic intelligence, aircraft carriers, radar-directed air defence, and jet/rocket prototypes.', historicalOutcome: 'United Nations establishment & postwar decolonisation.'},
];

export const MILITARY_ORG_HIERARCHY: MilitaryUnitLevel[] = [
  {level: 1, unitName: 'Section / Squad', typicalHistoricalSize: '8–12 personnel', traditionalCommandRank: 'Corporal / Sergeant', roleSummary: 'Smallest tactical infantry grouping.'},
  {level: 2, unitName: 'Platoon / Troop', typicalHistoricalSize: '30–45 personnel (3–4 squads)', traditionalCommandRank: 'Lieutenant / Second Lieutenant', roleSummary: 'Basic sub-unit led by a junior commissioned officer.'},
  {level: 3, unitName: 'Company / Battery / Squadron', typicalHistoricalSize: '100–180 personnel', traditionalCommandRank: 'Captain / Major', roleSummary: 'Primary administrative and tactical building block of an infantry battalion or artillery battery.'},
  {level: 4, unitName: 'Battalion / Cavalry Regiment', typicalHistoricalSize: '500–900 personnel', traditionalCommandRank: 'Lieutenant Colonel', roleSummary: 'Self-contained fighting unit with headquarters and support companies.'},
  {level: 5, unitName: 'Regiment / Brigade', typicalHistoricalSize: '2,000–5,000 personnel', traditionalCommandRank: 'Colonel / Brigadier', roleSummary: 'Combined-arms formation uniting multiple battalions with artillery and signals.'},
  {level: 6, unitName: 'Division', typicalHistoricalSize: '10,000–18,000 personnel', traditionalCommandRank: 'Major General', roleSummary: 'Full combined-arms formation capable of sustained independent operations.'},
  {level: 7, unitName: 'Corps', typicalHistoricalSize: '25,000–50,000+ personnel', traditionalCommandRank: 'Lieutenant General', roleSummary: 'Operational group uniting two or more divisions.'},
  {level: 8, unitName: 'Field Army / Army Group', typicalHistoricalSize: '100,000+ personnel', traditionalCommandRank: 'General / Field Marshal', roleSummary: 'Theatre-level strategic formation.'},
];

export const MILITARY_BIBLIOGRAPHY: ResearchSourceEntry[] = [
  {id: 'bib-1', title: 'Arms and Armor of the Medieval Knight & Renaissance Archives', authorOrInstitution: 'The Metropolitan Museum of Art (Heilbrunn Timeline)', year: '2024', topic: 'Museum Arms & Armour History', referenceUrl: 'https://www.metmuseum.org/toah', summary: 'Curated curatorial essays on European and Asian historic arms, metallurgy, and conservation.'},
  {id: 'bib-2', title: 'Royal Armouries Online Collection Catalogue', authorOrInstitution: 'Royal Armouries Museum, Leeds', year: '2025', topic: 'Firearms & Artillery Archival Catalogue', referenceUrl: 'https://collections.royalarmouries.org', summary: 'Publicly searchable national UK museum database covering matchlocks, flintlocks, pattern rooms, and armour.'},
  {id: 'bib-3', title: 'Science and Civilisation in China, Vol. 5, Part 7: Military Technology; The Gunpowder Epic', authorOrInstitution: 'Joseph Needham & Ho Peng Yoke (Cambridge Univ. Press)', year: '1986', topic: 'Early Black Powder & Handgonne History', referenceUrl: 'https://www.cambridge.org', summary: 'Foundational academic history documenting 10th–14th century Chinese origins of early thermal tubes and cannons.'},
  {id: 'bib-4', title: 'Imperial War Museum Collections Research Archive', authorOrInstitution: 'Imperial War Museum (UK)', year: '2025', topic: '20th-Century Military Technology & Social History', referenceUrl: 'https://www.iwm.org.uk/collections', summary: 'Primary photography, oral histories, field equipment, and WWII communication artefacts.'},
  {id: 'bib-5', title: 'Care and Conservation of Historic Firearms & Metal Artefacts', authorOrInstitution: 'Canadian Conservation Institute (CCI)', year: '2023', topic: 'Museum Conservation & Safe Storage', referenceUrl: 'https://www.canada.ca/en/conservation-institute.html', summary: 'Non-destructive museum conservation guidance on humidity, corrosion prevention, and handling.'},
];

export const ARMS_QUESTION_BANK: ArmsQuizQuestion[] = [
  {
    id: 'aq-1',
    topic: 'Firearms History',
    question: 'Which historical ignition mechanism used a spring-wound serrated steel wheel rubbing against iron pyrite?',
    options: ['Matchlock', 'Wheel-lock', 'Percussion cap', 'Pinfire'],
    answerIndex: 1,
    explanation: 'Developed around 1500 in German-speaking regions, the wheel-lock created sparks mechanically without a burning match cord.',
  },
  {
    id: 'aq-2',
    topic: 'Firearms History',
    question: 'Why was the Prussian Dreyse Needle Gun (1841) historically significant?',
    options: [
      'It was the first bronze hand cannon',
      'It was the first widely adopted military breech-loading bolt rifle using self-contained paper cartridges',
      'It introduced steel combat helmets',
      'It was a smoothbore flintlock musket',
    ],
    answerIndex: 1,
    explanation: 'Loading at the rear breech allowed infantry to reload rapidly while lying prone rather than standing to ram from the muzzle.',
  },
  {
    id: 'aq-3',
    topic: 'Ammunition Science',
    question: 'How is the traditional smoothbore shotgun "12 Gauge" unit historically defined?',
    options: [
      'Exactly 12 millimetres in barrel diameter',
      'The diameter of one of 12 equal spheres of pure lead that together weigh 1 pound',
      '12 turns of rifling per inch',
      'Introduced in the year 1912',
    ],
    answerIndex: 1,
    explanation: 'Traditional gauge comes from dividing 1 avoirdupois pound of pure lead into N equal spheres; .410 bore is the notable exception named in inches.',
  },
  {
    id: 'aq-4',
    topic: 'Ammunition Science',
    question: 'In metric cartridge notation such as "7.62×51mm", what do the two numbers traditionally describe?',
    options: [
      'Year invented and barrel weight',
      'Nominal bore/projectile diameter (mm) and cartridge case length (mm)',
      'Maximum elevation and museum catalog number',
      'Number of lead spheres and primer count',
    ],
    answerIndex: 1,
    explanation: 'Metric CIP nomenclature identifies nominal diameter followed by case length in millimetres for archival identification.',
  },
  {
    id: 'aq-5',
    topic: 'Military Technology',
    question: 'What major 1897 French artillery innovation allowed a field gun carriage to remain steady between shots?',
    options: [
      'Hydro-pneumatic recoil recuperator mechanism',
      'Wood-rimmed cannon wheels',
      'Smoothbore cast-bronze muzzle loading',
      'External pyrite sparking wheel',
    ],
    answerIndex: 0,
    explanation: 'The Canon de 75 modèle 1897 absorbed barrel recoil and smoothly returned the tube to battery without shifting the gun carriage.',
  },
  {
    id: 'aq-6',
    topic: 'Military Technology',
    question: 'What was the world’s first oceangoing iron-hulled, armour-plated warship launched in 1860?',
    options: ['HMS Victory', 'HMS Warrior', 'HMS Dreadnought', 'Mary Rose'],
    answerIndex: 1,
    explanation: 'Launched in 1860 at Thames Ironworks, HMS Warrior is preserved today at Portsmouth Historic Dockyard.',
  },
  {
    id: 'aq-7',
    topic: 'Military Technology',
    question: 'Where did the military uniform colour "khaki" originate in 1848?',
    options: [
      'Prussian cavalry units',
      'The Corps of Guides in British India dyeing white uniforms in dust-coloured ("khaki") tones',
      'French cuirassiers in Paris',
      'World War I steel helmet factories',
    ],
    answerIndex: 1,
    explanation: '"Khaki" comes from the Hindustani/Persian word for dust/earth, adopted by Sir Harry Lumsden’s unit in 1848 for practical field concealment.',
  },
  {
    id: 'aq-8',
    topic: 'Museums & Law',
    question: 'Which city houses the UK’s Royal Armouries main national arms and armour museum opened in 1996?',
    options: ['Manchester', 'Leeds', 'Bristol', 'Edinburgh'],
    answerIndex: 1,
    explanation: 'Royal Armouries Museum in Leeds holds the UK’s national collection of arms and armour alongside historic Tower of London galleries.',
  },
  {
    id: 'aq-9',
    topic: 'Museums & Law',
    question: 'Under India’s statutory framework, which primary Act governs arms licensing and classification?',
    options: ['The Arms Act, 1959 (and Arms Rules, 2016)', 'Marine Insurance Act 1963', 'Merchant Shipping Act 1958', 'Copyright Act 1957'],
    answerIndex: 0,
    explanation: 'The Arms Act, 1959 and Arms Rules, 2016 (as amended) establish India’s statutory licensing and UIN framework.',
  },
  {
    id: 'aq-10',
    topic: 'Safety Education',
    question: 'If corroded historical artillery ordnance or an unknown old shell is discovered during excavation or estate clearance, what is the ONLY safe action?',
    options: [
      'Clean off the rust with steel wool to read the date',
      'Store it indoors inside a cardboard box',
      'Leave it undisturbed, evacuate the vicinity, and notify police / EOD authorities immediately',
      'Tap the base lightly to check if it is hollow',
    ],
    answerIndex: 2,
    explanation: 'Historic unexploded ordnance (UXO) can become more unstable with age; never touch or disturb it and alert emergency authorities immediately.',
  },
  {
    id: 'aq-11',
    topic: 'Firearms History',
    question: 'Which 1886 rifle became the first military service arm issued specifically for smokeless propellant?',
    options: ['Brown Bess', 'Lebel Model 1886', 'Matchlock Arquebus', 'Colt Paterson'],
    answerIndex: 1,
    explanation: 'France’s Lebel Mle 1886 adopted Paul Vieille’s Poudre B, spurring every major military power to redesign infantry rifles.',
  },
  {
    id: 'aq-12',
    topic: 'Military Technology',
    question: 'In traditional military hierarchy, which unit sits directly between a Company and a Brigade?',
    options: ['Section', 'Battalion', 'Corps', 'Platoon'],
    answerIndex: 1,
    explanation: 'Typical hierarchy ascends: Section/Squad -> Platoon -> Company -> Battalion -> Regiment/Brigade -> Division -> Corps.',
  },
];
