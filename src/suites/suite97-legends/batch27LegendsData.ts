import {LEGENDS_DATA_PART_A} from './batch27LegendsDataPartA';
import {LEGENDS_DATA_PART_B} from './batch27LegendsDataPartB';
import {LEGENDS_DATA_PART_C} from './batch27LegendsDataPartC';
import type {HistoricalEra, LegendCategory, LegendProfile} from './batch27LegendsTypes';

export const LEGEND_CATEGORIES: LegendCategory[] = [
  {
    id: 'cat-a',
    code: 'A',
    name: 'History and leadership',
    description:
      'Monarchs, elected heads of state, revolutionaries, freedom fighters, reformers, diplomats, military commanders, authoritarian rulers (documented critically), and ancient civilization figures.',
    subcategories: [
      {id: 'a-kings-queens', name: 'Historical kings and queens'},
      {id: 'a-emperors-empresses', name: 'Emperors and empresses'},
      {id: 'a-presidents-pms', name: 'Presidents and prime ministers'},
      {id: 'a-world-leaders', name: 'World leaders'},
      {id: 'a-dictators-authoritarian', name: 'Dictators and authoritarian rulers'},
      {id: 'a-revolutionaries', name: 'Revolutionaries'},
      {id: 'a-freedom-fighters', name: 'Freedom fighters'},
      {id: 'a-political-reformers', name: 'Political reformers'},
      {id: 'a-diplomats', name: 'Diplomats'},
      {id: 'a-military-leaders', name: 'Historical military leaders'},
      {id: 'a-ancient-civilizations', name: "Ancient civilizations' important figures"},
    ],
  },
  {
    id: 'cat-b',
    code: 'B',
    name: 'Cinema and entertainment',
    description:
      'Global and Indian film industries — Hollywood, Bollywood, Sandalwood (Kannada), Tollywood (Telugu), Kollywood (Tamil), Malayalam, Bengali, and international cinema crafts.',
    subcategories: [
      {id: 'b-hollywood', name: 'Hollywood legends'},
      {id: 'b-bollywood', name: 'Bollywood legends'},
      {id: 'b-sandalwood', name: 'Sandalwood (Kannada cinema) legends'},
      {id: 'b-tollywood', name: 'Tollywood legends'},
      {id: 'b-kollywood', name: 'Kollywood legends'},
      {id: 'b-malayalam', name: 'Malayalam cinema legends'},
      {id: 'b-bengali', name: 'Bengali cinema legends'},
      {id: 'b-other-indian-cinema', name: 'Other Indian cinema personalities'},
      {id: 'b-international-cinema', name: 'International cinema personalities'},
      {id: 'b-actors-actresses', name: 'Actors and actresses'},
      {id: 'b-directors', name: 'Directors'},
      {id: 'b-producers', name: 'Producers'},
      {id: 'b-screenwriters', name: 'Screenwriters'},
      {id: 'b-cinematographers', name: 'Cinematographers'},
      {id: 'b-comedians', name: 'Comedians'},
      {id: 'b-stunt-performers', name: 'Stunt performers'},
      {id: 'b-film-composers', name: 'Film composers'},
    ],
  },
  {
    id: 'cat-c',
    code: 'C',
    name: 'Sports',
    description:
      'Cricket, Football, Chess, Athletics, Badminton, Tennis, Basketball, Field Hockey, Ice Hockey, Boxing, Wrestling, MMA, Olympics, Swimming, Motorsport, Kabaddi, and Baseball legends.',
    subcategories: [
      {id: 'c-cricket', name: 'Cricket legends'},
      {id: 'c-football', name: 'Football legends'},
      {id: 'c-ice-hockey', name: 'Ice hockey legends'},
      {id: 'c-field-hockey', name: 'Field hockey legends'},
      {id: 'c-basketball', name: 'Basketball legends'},
      {id: 'c-tennis', name: 'Tennis legends'},
      {id: 'c-badminton', name: 'Badminton legends'},
      {id: 'c-chess', name: 'Chess legends'},
      {id: 'c-boxing', name: 'Boxing legends'},
      {id: 'c-wrestling', name: 'Wrestling legends'},
      {id: 'c-mma', name: 'MMA legends'},
      {id: 'c-athletics', name: 'Athletics legends'},
      {id: 'c-olympic', name: 'Olympic legends'},
      {id: 'c-swimming', name: 'Swimming legends'},
      {id: 'c-formula-racing', name: 'Formula racing legends'},
      {id: 'c-motorsport', name: 'Motorsport legends'},
      {id: 'c-volleyball', name: 'Volleyball legends'},
      {id: 'c-kabaddi', name: 'Kabaddi legends'},
      {id: 'c-baseball', name: 'Baseball legends'},
      {id: 'c-other-sports', name: 'Other sports personalities'},
    ],
  },
  {
    id: 'cat-d',
    code: 'D',
    name: 'Science and space',
    description:
      'Physicists, chemists, biologists, mathematicians, astronomers, cosmologists, astronauts, engineers, inventors, computer science and AI pioneers, and medical scientists.',
    subcategories: [
      {id: 'd-physicists', name: 'Physicists'},
      {id: 'd-chemists', name: 'Chemists'},
      {id: 'd-biologists', name: 'Biologists'},
      {id: 'd-mathematicians', name: 'Mathematicians'},
      {id: 'd-astronomers', name: 'Astronomers'},
      {id: 'd-cosmologists', name: 'Cosmologists'},
      {id: 'd-space-explorers', name: 'Space explorers'},
      {id: 'd-astronauts', name: 'Astronauts'},
      {id: 'd-engineers', name: 'Engineers'},
      {id: 'd-inventors', name: 'Inventors'},
      {id: 'd-computer-scientists', name: 'Computer scientists'},
      {id: 'd-ai-pioneers', name: 'Artificial intelligence pioneers'},
      {id: 'd-medical-pioneers', name: 'Medical pioneers'},
      {id: 'd-archaeologists', name: 'Archaeologists'},
      {id: 'd-geologists', name: 'Geologists'},
      {id: 'd-env-scientists', name: 'Environmental scientists'},
    ],
  },
  {
    id: 'cat-e',
    code: 'E',
    name: 'Arts and culture',
    description:
      'Writers, poets, novelists, philosophers, musicians, vocalists, classical composers, painters, sculptors, photographers, architects, designers, dancers, and theatre figures.',
    subcategories: [
      {id: 'e-writers', name: 'Writers'},
      {id: 'e-poets', name: 'Poets'},
      {id: 'e-novelists', name: 'Novelists'},
      {id: 'e-philosophers', name: 'Philosophers'},
      {id: 'e-musicians', name: 'Musicians'},
      {id: 'e-singers', name: 'Singers'},
      {id: 'e-composers', name: 'Composers'},
      {id: 'e-classical-musicians', name: 'Classical musicians'},
      {id: 'e-painters', name: 'Painters'},
      {id: 'e-sculptors', name: 'Sculptors'},
      {id: 'e-photographers', name: 'Photographers'},
      {id: 'e-architects', name: 'Architects'},
      {id: 'e-fashion-designers', name: 'Fashion designers'},
      {id: 'e-dancers', name: 'Dancers'},
      {id: 'e-theatre', name: 'Theatre personalities'},
    ],
  },
  {
    id: 'cat-f',
    code: 'F',
    name: 'Business and technology',
    description:
      'Entrepreneurs, industrialists, business leaders, software and internet pioneers, company founders, economists, financial thinkers, and marketing innovators.',
    subcategories: [
      {id: 'f-entrepreneurs', name: 'Entrepreneurs'},
      {id: 'f-industrialists', name: 'Industrialists'},
      {id: 'f-business-leaders', name: 'Business leaders'},
      {id: 'f-tech-pioneers', name: 'Technology pioneers'},
      {id: 'f-software-pioneers', name: 'Software pioneers'},
      {id: 'f-internet-pioneers', name: 'Internet pioneers'},
      {id: 'f-company-founders', name: 'Company founders'},
      {id: 'f-economists', name: 'Economists'},
      {id: 'f-financial-thinkers', name: 'Financial thinkers'},
      {id: 'f-marketing-pioneers', name: 'Marketing pioneers'},
    ],
  },
  {
    id: 'cat-g',
    code: 'G',
    name: 'Exploration and discovery',
    description:
      'Explorers, mountaineers, adventurers, ocean and polar expeditions, aviation pioneers, archaeological discoverers, and geographic chroniclers.',
    subcategories: [
      {id: 'g-explorers', name: 'Explorers'},
      {id: 'g-mountaineers', name: 'Mountaineers'},
      {id: 'g-adventurers', name: 'Adventurers'},
      {id: 'g-ocean-explorers', name: 'Ocean explorers'},
      {id: 'g-polar-explorers', name: 'Polar explorers'},
      {id: 'g-aviation-pioneers', name: 'Aviation pioneers'},
      {id: 'g-archaeological-explorers', name: 'Archaeological explorers'},
      {id: 'g-geographic-discoverers', name: 'Geographic discoverers'},
    ],
  },
  {
    id: 'cat-h',
    code: 'H',
    name: 'Additional categories',
    description:
      'Spiritual historical figures, clearly marked mythological/traditional narratives, legal & medical pioneers, educators, humanitarians, social & environmental reformers, gaming/animation pioneers, and strategists.',
    subcategories: [
      {id: 'h-religious-spiritual', name: 'Religious and spiritual historical figures'},
      {id: 'h-mythological', name: 'Mythological figures (clearly labelled as mythological or traditional)'},
      {id: 'h-legal-pioneers', name: 'Legal pioneers'},
      {id: 'h-journalists', name: 'Journalists'},
      {id: 'h-tv-personalities', name: 'Television personalities'},
      {id: 'h-game-developers', name: 'Game developers'},
      {id: 'h-gaming-personalities', name: 'Gaming personalities'},
      {id: 'h-animation-pioneers', name: 'Animation pioneers'},
      {id: 'h-wrestling-entertainers', name: 'Wrestling entertainers'},
      {id: 'h-internet-culture', name: 'Internet culture personalities'},
      {id: 'h-famous-educators', name: 'Famous educators'},
      {id: 'h-humanitarian', name: 'Humanitarian figures'},
      {id: 'h-social-reformers', name: 'Social reformers'},
      {id: 'h-env-activists', name: 'Environmental activists'},
      {id: 'h-fashion-icons', name: 'Fashion icons'},
      {id: 'h-automobile-pioneers', name: 'Automobile pioneers'},
      {id: 'h-aviation-legends', name: 'Aviation legends'},
      {id: 'h-architecture-legends', name: 'Architecture legends'},
      {id: 'h-medical-pioneers', name: 'Medical pioneers'},
      {id: 'h-military-historians', name: 'Military historians'},
      {id: 'h-famous-chess-players', name: 'Famous chess players'},
      {id: 'h-strategists-thinkers', name: 'Famous strategists and thinkers'},
    ],
  },
];

export const HISTORICAL_ERAS: Array<{
  id: HistoricalEra;
  spanLabel: string;
  description: string;
}> = [
  {id: 'Ancient history', spanLabel: 'Before 500 BCE', description: 'Early textual traditions, bronze/iron age civilizations, and ancient philosophical teachers.'},
  {id: 'Classical history', spanLabel: '500 BCE – 500 CE', description: 'Mauryan Empire, Classical Greece and Rome, Ptolemaic Egypt, and foundational treatises.'},
  {id: 'Medieval history', spanLabel: '500 – 1450 CE', description: 'Silk Road exchanges, Joseon Korea, and medieval scholarship across Eurasia.'},
  {id: 'Early modern history', spanLabel: '1450 – 1800 CE', description: 'Renaissance polymaths, Scientific Revolution, early printing, and Enlightenment revolutions.'},
  {id: 'Modern history', spanLabel: '1800 – 1945', description: 'Industrialization, anti-colonial independence struggles, relativity, and world conflicts.'},
  {id: 'Contemporary history', spanLabel: '1945 – Present', description: 'Spaceflight, decolonization, digital computing, global cinema, and modern world sport.'},
];

export const FEATURED_COUNTRY_ORDER: string[] = [
  'India',
  'United States',
  'United Kingdom',
  'Russia',
  'China',
  'Japan',
  'Germany',
  'France',
  'Italy',
  'Brazil',
  'Australia',
  'Canada',
  'South Korea',
  'South Africa',
  'Pakistan',
  'Bangladesh',
  'Sri Lanka',
  'Nepal',
];

export const VERIFIED_LEGENDS_CATALOG: LegendProfile[] = [
  ...LEGENDS_DATA_PART_A,
  ...LEGENDS_DATA_PART_B,
  ...LEGENDS_DATA_PART_C,
];

export const LEGEND_BY_ID: Map<string, LegendProfile> = new Map(
  VERIFIED_LEGENDS_CATALOG.map((p) => [p.id, p])
);

export function getAllAvailableCountries(profiles: LegendProfile[] = VERIFIED_LEGENDS_CATALOG): string[] {
  const fromRecords = new Set<string>();
  for (const p of profiles) {
    if (p.countryOfOrigin) fromRecords.add(p.countryOfOrigin);
  }
  const merged = new Set<string>([...FEATURED_COUNTRY_ORDER, ...fromRecords]);
  return Array.from(merged);
}

export function getIndianStatesFromCatalog(profiles: LegendProfile[] = VERIFIED_LEGENDS_CATALOG): string[] {
  const states = new Set<string>();
  for (const p of profiles) {
    if (p.countryOfOrigin === 'India' && p.indianState) {
      states.add(p.indianState);
    }
  }
  return Array.from(states).sort((a, b) => a.localeCompare(b));
}
