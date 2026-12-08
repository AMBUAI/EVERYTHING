export interface ContinentEntry {
  id: string;
  name: string;
  areaKm2: number;
  pctEarthLand: string;
  sovereignStatesNote: string;
  highestPeak: string;
  lowestPoint: string;
  geographicNotes: string;
}

export interface CountryEntry {
  iso2: string;
  name: string;
  capital: string;
  continent: string;
  subregion: string;
  areaKm2: number;
  populationM: number;
  popRefYear: string;
  lat: number;
  lon: number;
  utcOffsetHours: number;
  landBorders: string[];
  officialOrMajorLanguages: string;
  flagSummary: string;
}

export interface PhysicalFeatureEntry {
  id: string;
  kind: 'Range' | 'Peak' | 'River' | 'Lake' | 'OceanSea' | 'Desert' | 'Volcano' | 'Island' | 'Waterfall';
  name: string;
  regionOrCountry: string;
  continent: string;
  metricLabel: string;
  metricValue: string;
  numericMeasure: number;
  notes: string;
  sourceCitation: string;
}

export interface LandformEntry {
  id: string;
  name: string;
  category: 'Fluvial' | 'Tectonic / Highland' | 'Coastal / Marine' | 'Glacial';
  definition: string;
  famousExamples: string;
}

export interface ClimateBiomeEntry {
  id: string;
  code: string;
  name: string;
  group: 'Climate Zone' | 'Biome' | 'Natural Vegetation';
  typicalRegions: string;
  precipitationTempProfile: string;
  ecologicalTraits: string;
}

export interface IndianStateUtEntry {
  name: string;
  type: 'State' | 'Union Territory';
  capital: string;
  region: 'North' | 'South' | 'East' | 'West' | 'Central' | 'Northeast' | 'Islands';
  formedOrStatusYear: string;
  majorRiversOrFeatures: string;
}

export interface GeoQuizQuestion {
  id: string;
  topic: 'World Capitals' | 'Physical Geography' | 'Climate & Tectonics' | 'Indian Geography' | 'Map Reading';
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export const CONTINENTS: ContinentEntry[] = [
  {id: 'as', name: 'Asia', areaKm2: 44579000, pctEarthLand: '29.8%', sovereignStatesNote: '48 UN members (plus transcontinental states)', highestPeak: 'Mount Everest (8,848.86 m)', lowestPoint: 'Dead Sea (−430 m)', geographicNotes: 'Largest and most populous continent; bounded by the Ural Mountains, Arctic, Pacific, and Indian Oceans.'},
  {id: 'af', name: 'Africa', areaKm2: 30370000, pctEarthLand: '20.3%', sovereignStatesNote: '54 sovereign states', highestPeak: 'Mount Kilimanjaro (5,895 m)', lowestPoint: 'Lake Assal (−155 m)', geographicNotes: 'Spans both Northern and Southern hemispheres across the Equator; home to the Sahara, Congo Basin, and East African Rift.'},
  {id: 'na', name: 'North America', areaKm2: 24709000, pctEarthLand: '16.5%', sovereignStatesNote: '23 sovereign states', highestPeak: 'Denali (6,190 m)', lowestPoint: 'Badwater Basin, Death Valley (−86 m)', geographicNotes: 'Extends from the Canadian Arctic Archipelago to the Isthmus of Panama and Caribbean Sea.'},
  {id: 'sa', name: 'South America', areaKm2: 17840000, pctEarthLand: '11.9%', sovereignStatesNote: '12 sovereign states', highestPeak: 'Aconcagua (6,961 m)', lowestPoint: 'Laguna del Carbón (−105 m)', geographicNotes: 'Defined by the longest continental mountain range (Andes) and the world’s largest drainage basin (Amazon).'},
  {id: 'an', name: 'Antarctica', areaKm2: 14200000, pctEarthLand: '9.5%', sovereignStatesNote: 'Antarctic Treaty System (non-sovereign scientific continent)', highestPeak: 'Vinson Massif (4,892 m)', lowestPoint: 'Denman Glacier Subglacial Canyon (−3,500 m below sea level)', geographicNotes: 'Contains roughly 90% of Earth’s land ice volume and the largest cold desert.'},
  {id: 'eu', name: 'Europe', areaKm2: 10180000, pctEarthLand: '6.8%', sovereignStatesNote: '44 sovereign states', highestPeak: 'Mount Elbrus (5,642 m)', lowestPoint: 'Caspian Sea Shore (−28 m)', geographicNotes: 'Western peninsula of Eurasia shaped by Alpine orogeny, Nordic fjords, and major navigable river corridors.'},
  {id: 'oc', name: 'Oceania / Australia', areaKm2: 8525989, pctEarthLand: '5.7%', sovereignStatesNote: '14 sovereign states', highestPeak: 'Puncak Jaya (4,884 m in New Guinea) / Kosciuszko (2,228 m mainland Australia)', lowestPoint: 'Lake Eyre / Kati Thanda (−15 m)', geographicNotes: 'Includes continental Australia alongside Melanesia, Micronesia, and Polynesia across the Pacific.'},
];

export const COUNTRIES: CountryEntry[] = [
  {iso2: 'IN', name: 'India', capital: 'New Delhi', continent: 'Asia', subregion: 'Southern Asia', areaKm2: 3287263, populationM: 1441.7, popRefYear: 'UN WPP 2024', lat: 28.61, lon: 77.21, utcOffsetHours: 5.5, landBorders: ['Pakistan', 'China', 'Nepal', 'Bhutan', 'Bangladesh', 'Myanmar'], officialOrMajorLanguages: 'Hindi, English (22 Scheduled Languages)', flagSummary: 'Saffron, white, and India-green horizontal tricolour with 24-spoke navy Ashoka Chakra.'},
  {iso2: 'US', name: 'United States', capital: 'Washington, D.C.', continent: 'North America', subregion: 'Northern America', areaKm2: 9833517, populationM: 345.4, popRefYear: 'UN WPP 2024', lat: 38.91, lon: -77.04, utcOffsetHours: -5, landBorders: ['Canada', 'Mexico'], officialOrMajorLanguages: 'English, Spanish', flagSummary: 'Thirteen red-and-white stripes with fifty white stars on a blue canton.'},
  {iso2: 'CN', name: 'China', capital: 'Beijing', continent: 'Asia', subregion: 'Eastern Asia', areaKm2: 9596961, populationM: 1419.3, popRefYear: 'UN WPP 2024', lat: 39.9, lon: 116.41, utcOffsetHours: 8, landBorders: ['India', 'Nepal', 'Bhutan', 'Russia', 'Mongolia', 'Kazakhstan', 'Vietnam', 'Pakistan', 'Myanmar', 'Laos', 'North Korea', 'Kyrgyzstan', 'Tajikistan', 'Afghanistan'], officialOrMajorLanguages: 'Standard Mandarin', flagSummary: 'Crimson field with one large and four smaller five-pointed golden stars in canton.'},
  {iso2: 'BR', name: 'Brazil', capital: 'Brasília', continent: 'South America', subregion: 'South America', areaKm2: 8515767, populationM: 212.0, popRefYear: 'UN WPP 2024', lat: -15.79, lon: -47.88, utcOffsetHours: -3, landBorders: ['Argentina', 'Uruguay', 'Paraguay', 'Bolivia', 'Peru', 'Colombia', 'Venezuela', 'Guyana', 'Suriname', 'French Guiana'], officialOrMajorLanguages: 'Portuguese', flagSummary: 'Green field with yellow diamond enclosing a starry blue celestial globe banner.'},
  {iso2: 'GB', name: 'United Kingdom', capital: 'London', continent: 'Europe', subregion: 'Northern Europe', areaKm2: 243610, populationM: 69.1, popRefYear: 'UN WPP 2024', lat: 51.51, lon: -0.13, utcOffsetHours: 0, landBorders: ['Ireland'], officialOrMajorLanguages: 'English, Welsh, Scottish Gaelic', flagSummary: 'Union Flag combining crosses of St George, St Andrew, and St Patrick.'},
  {iso2: 'FR', name: 'France', capital: 'Paris', continent: 'Europe', subregion: 'Western Europe', areaKm2: 551695, populationM: 66.5, popRefYear: 'UN WPP 2024', lat: 48.86, lon: 2.35, utcOffsetHours: 1, landBorders: ['Spain', 'Andorra', 'Monaco', 'Italy', 'Switzerland', 'Germany', 'Luxembourg', 'Belgium'], officialOrMajorLanguages: 'French', flagSummary: 'Vertical tricolour of blue, white, and red.'},
  {iso2: 'DE', name: 'Germany', capital: 'Berlin', continent: 'Europe', subregion: 'Western Europe', areaKm2: 357592, populationM: 84.5, popRefYear: 'UN WPP 2024', lat: 52.52, lon: 13.4, utcOffsetHours: 1, landBorders: ['Denmark', 'Poland', 'Czechia', 'Austria', 'Switzerland', 'France', 'Luxembourg', 'Belgium', 'Netherlands'], officialOrMajorLanguages: 'German', flagSummary: 'Horizontal tricolour of black, red, and gold.'},
  {iso2: 'JP', name: 'Japan', capital: 'Tokyo', continent: 'Asia', subregion: 'Eastern Asia', areaKm2: 377975, populationM: 123.7, popRefYear: 'UN WPP 2024', lat: 35.68, lon: 139.77, utcOffsetHours: 9, landBorders: [], officialOrMajorLanguages: 'Japanese', flagSummary: 'White field centred with a crimson sun disc (Nisshōki).'},
  {iso2: 'AU', name: 'Australia', capital: 'Canberra', continent: 'Oceania / Australia', subregion: 'Australia and New Zealand', areaKm2: 7692024, populationM: 26.7, popRefYear: 'UN WPP 2024', lat: -35.28, lon: 149.13, utcOffsetHours: 10, landBorders: [], officialOrMajorLanguages: 'English', flagSummary: 'Blue ensign featuring Union Jack, Commonwealth Star, and Southern Cross.'},
  {iso2: 'CA', name: 'Canada', capital: 'Ottawa', continent: 'North America', subregion: 'Northern America', areaKm2: 9984670, populationM: 39.7, popRefYear: 'UN WPP 2024', lat: 45.42, lon: -75.7, utcOffsetHours: -5, landBorders: ['United States'], officialOrMajorLanguages: 'English, French', flagSummary: 'Red-white-red Canadian pale featuring an eleven-pointed red maple leaf.'},
  {iso2: 'EG', name: 'Egypt', capital: 'Cairo', continent: 'Africa', subregion: 'Northern Africa', areaKm2: 1002450, populationM: 116.5, popRefYear: 'UN WPP 2024', lat: 30.04, lon: 31.24, utcOffsetHours: 2, landBorders: ['Libya', 'Sudan', 'Israel', 'State of Palestine'], officialOrMajorLanguages: 'Arabic', flagSummary: 'Red, white, and black horizontal bands with the golden Eagle of Saladin.'},
  {iso2: 'ZA', name: 'South Africa', capital: 'Pretoria (Admin) / Cape Town (Leg.)', continent: 'Africa', subregion: 'Southern Africa', areaKm2: 1221037, populationM: 64.0, popRefYear: 'UN WPP 2024', lat: -25.75, lon: 28.23, utcOffsetHours: 2, landBorders: ['Namibia', 'Botswana', 'Zimbabwe', 'Mozambique', 'Eswatini', 'Lesotho'], officialOrMajorLanguages: '12 official languages incl. isiZulu, isiXhosa, Afrikaans, English', flagSummary: 'Horizontal red and blue bands separated by a green Y-shape and black triangle.'},
  {iso2: 'NG', name: 'Nigeria', capital: 'Abuja', continent: 'Africa', subregion: 'Western Africa', areaKm2: 923768, populationM: 232.7, popRefYear: 'UN WPP 2024', lat: 9.08, lon: 7.4, utcOffsetHours: 1, landBorders: ['Benin', 'Niger', 'Chad', 'Cameroon'], officialOrMajorLanguages: 'English, Hausa, Yoruba, Igbo', flagSummary: 'Vertical triband of green, white, and green.'},
  {iso2: 'KE', name: 'Kenya', capital: 'Nairobi', continent: 'Africa', subregion: 'Eastern Africa', areaKm2: 580367, populationM: 56.4, popRefYear: 'UN WPP 2024', lat: -1.29, lon: 36.82, utcOffsetHours: 3, landBorders: ['Ethiopia', 'Somalia', 'Tanzania', 'Uganda', 'South Sudan'], officialOrMajorLanguages: 'Swahili, English', flagSummary: 'Black, red, and green bands with white fimbriation and Maasai shield & spears.'},
  {iso2: 'AR', name: 'Argentina', capital: 'Buenos Aires', continent: 'South America', subregion: 'South America', areaKm2: 2780400, populationM: 45.7, popRefYear: 'UN WPP 2024', lat: -34.6, lon: -58.38, utcOffsetHours: -3, landBorders: ['Chile', 'Bolivia', 'Paraguay', 'Brazil', 'Uruguay'], officialOrMajorLanguages: 'Spanish', flagSummary: 'Sky-blue, white, sky-blue horizontal triband with the Sun of May.'},
  {iso2: 'CL', name: 'Chile', capital: 'Santiago', continent: 'South America', subregion: 'South America', areaKm2: 756102, populationM: 19.8, popRefYear: 'UN WPP 2024', lat: -33.45, lon: -70.67, utcOffsetHours: -4, landBorders: ['Peru', 'Bolivia', 'Argentina'], officialOrMajorLanguages: 'Spanish', flagSummary: 'White and red horizontal halves with a white star on a blue square canton.'},
  {iso2: 'MX', name: 'Mexico', capital: 'Mexico City', continent: 'North America', subregion: 'Central America', areaKm2: 1964375, populationM: 130.9, popRefYear: 'UN WPP 2024', lat: 19.43, lon: -99.13, utcOffsetHours: -6, landBorders: ['United States', 'Guatemala', 'Belize'], officialOrMajorLanguages: 'Spanish', flagSummary: 'Vertical green, white, and red tricolour with golden eagle and cactus coat of arms.'},
  {iso2: 'ID', name: 'Indonesia', capital: 'Jakarta (Nusantara planned)', continent: 'Asia', subregion: 'South-eastern Asia', areaKm2: 1904569, populationM: 283.5, popRefYear: 'UN WPP 2024', lat: -6.21, lon: 106.85, utcOffsetHours: 7, landBorders: ['Malaysia', 'Papua New Guinea', 'Timor-Leste'], officialOrMajorLanguages: 'Indonesian (Bahasa Indonesia)', flagSummary: 'Horizontal bicolour of red over white (Sang Saka Merah Putih).'},
  {iso2: 'NP', name: 'Nepal', capital: 'Kathmandu', continent: 'Asia', subregion: 'Southern Asia', areaKm2: 147516, populationM: 29.7, popRefYear: 'UN WPP 2024', lat: 27.72, lon: 85.32, utcOffsetHours: 5.75, landBorders: ['China', 'India'], officialOrMajorLanguages: 'Nepali', flagSummary: 'World’s only non-rectangular national flag, consisting of two crimson stacked pennants.'},
  {iso2: 'CH', name: 'Switzerland', capital: 'Bern (de facto)', continent: 'Europe', subregion: 'Western Europe', areaKm2: 41285, populationM: 8.9, popRefYear: 'UN WPP 2024', lat: 46.95, lon: 7.45, utcOffsetHours: 1, landBorders: ['France', 'Germany', 'Austria', 'Liechtenstein', 'Italy'], officialOrMajorLanguages: 'German, French, Italian, Romansh', flagSummary: 'Square red banner centred with an equilateral white cross.'},
  {iso2: 'NO', name: 'Norway', capital: 'Oslo', continent: 'Europe', subregion: 'Northern Europe', areaKm2: 385207, populationM: 5.6, popRefYear: 'UN WPP 2024', lat: 59.91, lon: 10.75, utcOffsetHours: 1, landBorders: ['Sweden', 'Finland', 'Russia'], officialOrMajorLanguages: 'Norwegian (Bokmål, Nynorsk), Sámi', flagSummary: 'Red field with an off-centre white-bordered dark-blue Nordic cross.'},
  {iso2: 'IT', name: 'Italy', capital: 'Rome', continent: 'Europe', subregion: 'Southern Europe', areaKm2: 301340, populationM: 59.3, popRefYear: 'UN WPP 2024', lat: 41.9, lon: 12.5, utcOffsetHours: 1, landBorders: ['France', 'Switzerland', 'Austria', 'Slovenia', 'San Marino', 'Vatican City'], officialOrMajorLanguages: 'Italian', flagSummary: 'Vertical green, white, and red tricolour.'},
  {iso2: 'TR', name: 'Türkiye', capital: 'Ankara', continent: 'Asia / Europe', subregion: 'Western Asia', areaKm2: 783562, populationM: 87.5, popRefYear: 'UN WPP 2024', lat: 39.93, lon: 32.86, utcOffsetHours: 3, landBorders: ['Greece', 'Bulgaria', 'Georgia', 'Armenia', 'Azerbaijan', 'Iran', 'Iraq', 'Syria'], officialOrMajorLanguages: 'Turkish', flagSummary: 'Red field bearing a white crescent moon and five-pointed star.'},
  {iso2: 'KR', name: 'South Korea', capital: 'Seoul', continent: 'Asia', subregion: 'Eastern Asia', areaKm2: 100210, populationM: 51.7, popRefYear: 'UN WPP 2024', lat: 37.57, lon: 126.98, utcOffsetHours: 9, landBorders: ['North Korea'], officialOrMajorLanguages: 'Korean', flagSummary: 'White field with red-and-blue Taegeuk emblem flanked by four black trigrams.'},
  {iso2: 'PE', name: 'Peru', capital: 'Lima', continent: 'South America', subregion: 'South America', areaKm2: 1285216, populationM: 34.2, popRefYear: 'UN WPP 2024', lat: -12.05, lon: -77.04, utcOffsetHours: -5, landBorders: ['Ecuador', 'Colombia', 'Brazil', 'Bolivia', 'Chile'], officialOrMajorLanguages: 'Spanish, Quechua, Aymara', flagSummary: 'Vertical red, white, and red bands.'},
  {iso2: 'IS', name: 'Iceland', capital: 'Reykjavík', continent: 'Europe', subregion: 'Northern Europe', areaKm2: 103000, populationM: 0.39, popRefYear: 'UN WPP 2024', lat: 64.15, lon: -21.94, utcOffsetHours: 0, landBorders: [], officialOrMajorLanguages: 'Icelandic', flagSummary: 'Blue field carrying a white-bordered red Nordic cross.'},
  {iso2: 'NZ', name: 'New Zealand', capital: 'Wellington', continent: 'Oceania / Australia', subregion: 'Australia and New Zealand', areaKm2: 268021, populationM: 5.2, popRefYear: 'UN WPP 2024', lat: -41.29, lon: 174.78, utcOffsetHours: 12, landBorders: [], officialOrMajorLanguages: 'English, Māori, NZ Sign Language', flagSummary: 'Blue ensign featuring the Union Jack and four red white-fimbriated Southern Cross stars.'},
  {iso2: 'SA', name: 'Saudi Arabia', capital: 'Riyadh', continent: 'Asia', subregion: 'Western Asia', areaKm2: 2149690, populationM: 33.9, popRefYear: 'UN WPP 2024', lat: 24.71, lon: 46.68, utcOffsetHours: 3, landBorders: ['Jordan', 'Iraq', 'Kuwait', 'Qatar', 'UAE', 'Oman', 'Yemen'], officialOrMajorLanguages: 'Arabic', flagSummary: 'Green banner bearing the white Thuluth Shahada above a white horizontal sword.'},
  {iso2: 'RU', name: 'Russia', capital: 'Moscow', continent: 'Europe / Asia', subregion: 'Eastern Europe / Northern Asia', areaKm2: 17098246, populationM: 144.8, popRefYear: 'UN WPP 2024', lat: 55.76, lon: 37.62, utcOffsetHours: 3, landBorders: ['Norway', 'Finland', 'Estonia', 'Latvia', 'Lithuania', 'Poland', 'Belarus', 'Ukraine', 'Georgia', 'Azerbaijan', 'Kazakhstan', 'China', 'Mongolia', 'North Korea'], officialOrMajorLanguages: 'Russian', flagSummary: 'Horizontal tricolour of white, blue, and red.'},
  {iso2: 'BD', name: 'Bangladesh', capital: 'Dhaka', continent: 'Asia', subregion: 'Southern Asia', areaKm2: 148460, populationM: 173.6, popRefYear: 'UN WPP 2024', lat: 23.81, lon: 90.41, utcOffsetHours: 6, landBorders: ['India', 'Myanmar'], officialOrMajorLanguages: 'Bengali', flagSummary: 'Bottle-green banner with an off-centre crimson sun disc.'},
];

export const PHYSICAL_FEATURES: PhysicalFeatureEntry[] = [
  // Ranges
  {id: 'pf-r1', kind: 'Range', name: 'Himalayas', regionOrCountry: 'India, Nepal, Bhutan, China, Pakistan', continent: 'Asia', metricLabel: 'Length', metricValue: '2,400 km', numericMeasure: 2400, notes: 'Young fold mountain arc formed by Indian-Eurasian tectonic convergence; houses Earth’s highest peaks.', sourceCitation: 'Geological Survey of India / Britannica'},
  {id: 'pf-r2', kind: 'Range', name: 'Andes', regionOrCountry: 'Venezuela to Argentina/Chile', continent: 'South America', metricLabel: 'Length', metricValue: '7,000+ km', numericMeasure: 7000, notes: 'World’s longest continental mountain range shaped by Nazca plate subduction.', sourceCitation: 'USGS / Encyclopaedia Britannica'},
  {id: 'pf-r3', kind: 'Range', name: 'Rocky Mountains', regionOrCountry: 'Canada & United States', continent: 'North America', metricLabel: 'Length', metricValue: '4,800 km', numericMeasure: 4800, notes: 'Major Cordilleran backbone forming the North American Continental Divide.', sourceCitation: 'USGS'},
  {id: 'pf-r4', kind: 'Range', name: 'Alps', regionOrCountry: 'France, Switzerland, Italy, Austria, Slovenia', continent: 'Europe', metricLabel: 'Length', metricValue: '1,200 km', numericMeasure: 1200, notes: 'Crescentic European alpine system giving rise to the Rhine, Rhône, and Po rivers.', sourceCitation: 'EEA Atlas'},
  {id: 'pf-r5', kind: 'Range', name: 'Western Ghats (Sahyadri)', regionOrCountry: 'India (Gujarat to Tamil Nadu)', continent: 'Asia', metricLabel: 'Length', metricValue: '1,600 km', numericMeasure: 1600, notes: 'UNESCO World Heritage biodiversity hotspot intercepting India’s southwest monsoon rains.', sourceCitation: 'UNESCO World Heritage Centre'},

  // Peaks
  {id: 'pf-p1', kind: 'Peak', name: 'Mount Everest (Sagarmatha / Qomolangma)', regionOrCountry: 'Nepal / China', continent: 'Asia', metricLabel: 'Elevation', metricValue: '8,848.86 m', numericMeasure: 8848.86, notes: 'Highest point above sea level on Earth; revised elevation jointly measured by Nepal & China in December 2020.', sourceCitation: 'Nepal Survey Dept & China MNR (2020)'},
  {id: 'pf-p2', kind: 'Peak', name: 'K2 (Godwin-Austen)', regionOrCountry: 'Karakoram', continent: 'Asia', metricLabel: 'Elevation', metricValue: '8,611 m', numericMeasure: 8611, notes: 'Second-highest mountain in the world, rising sharply in the Karakoram Range.', sourceCitation: 'Survey records'},
  {id: 'pf-p3', kind: 'Peak', name: 'Kangchenjunga', regionOrCountry: 'India (Sikkim) / Nepal', continent: 'Asia', metricLabel: 'Elevation', metricValue: '8,586 m', numericMeasure: 8586, notes: 'Third-highest mountain on Earth and the highest peak partially in India.', sourceCitation: 'Survey of India'},
  {id: 'pf-p4', kind: 'Peak', name: 'Aconcagua', regionOrCountry: 'Argentina', continent: 'South America', metricLabel: 'Elevation', metricValue: '6,961 m', numericMeasure: 6961, notes: 'Highest peak outside Asia and highest summit in the Western & Southern Hemispheres.', sourceCitation: 'IGN Argentina'},
  {id: 'pf-p5', kind: 'Peak', name: 'Denali', regionOrCountry: 'Alaska, United States', continent: 'North America', metricLabel: 'Elevation', metricValue: '6,190 m', numericMeasure: 6190, notes: 'Highest mountain peak in North America.', sourceCitation: 'USGS (2015 survey)'},
  {id: 'pf-p6', kind: 'Peak', name: 'Mount Kilimanjaro (Uhuru Peak)', regionOrCountry: 'Tanzania', continent: 'Africa', metricLabel: 'Elevation', metricValue: '5,895 m', numericMeasure: 5895, notes: 'Tallest free-standing volcanic mountain mass in the world and Africa’s highest summit.', sourceCitation: 'Tanzania National Parks / UNESCO'},
  {id: 'pf-p7', kind: 'Peak', name: 'Mount Elbrus', regionOrCountry: 'Caucasus, Russia', continent: 'Europe', metricLabel: 'Elevation', metricValue: '5,642 m', numericMeasure: 5642, notes: 'Highest peak in Europe under standard Greater Caucasus physiographic definition.', sourceCitation: 'World Seven Summits Reference'},

  // Rivers
  {id: 'pf-rv1', kind: 'River', name: 'Nile River', regionOrCountry: '11 African Basin States -> Egypt', continent: 'Africa', metricLabel: 'Approx. Length', metricValue: '6,650 km', numericMeasure: 6650, notes: 'Longest river system traditionally measured across White & Blue Nile tributaries into the Mediterranean.', sourceCitation: 'FAO / Nile Basin Initiative'},
  {id: 'pf-rv2', kind: 'River', name: 'Amazon River', regionOrCountry: 'Peru, Colombia, Brazil', continent: 'South America', metricLabel: 'Approx. Length', metricValue: '6,400 km', numericMeasure: 6400, notes: 'Largest river by water discharge and drainage basin (~7 million km²) on Earth.', sourceCitation: 'ANA Brazil'},
  {id: 'pf-rv3', kind: 'River', name: 'Yangtze (Chang Jiang)', regionOrCountry: 'China', continent: 'Asia', metricLabel: 'Approx. Length', metricValue: '6,300 km', numericMeasure: 6300, notes: 'Longest river in Asia, flowing from the Tibetan Plateau to Shanghai.', sourceCitation: 'Ministry of Water Resources PRC'},
  {id: 'pf-rv4', kind: 'River', name: 'Ganga (Ganges)', regionOrCountry: 'India & Bangladesh', continent: 'Asia', metricLabel: 'Approx. Length', metricValue: '2,525 km', numericMeasure: 2525, notes: 'Originates at Gangotri Glacier (Bhagirathi/Alaknanda at Devprayag); sustains one of the world’s densest fertile plains.', sourceCitation: 'India WRIS / CWC'},
  {id: 'pf-rv5', kind: 'River', name: 'Danube River', regionOrCountry: '10 European Countries (Germany to Romania)', continent: 'Europe', metricLabel: 'Approx. Length', metricValue: '2,850 km', numericMeasure: 2850, notes: 'Flows through or borders ten countries, the highest international country count of any river.', sourceCitation: 'ICPDR'},

  // Lakes
  {id: 'pf-l1', kind: 'Lake', name: 'Caspian Sea', regionOrCountry: 'Azerbaijan, Iran, Kazakhstan, Russia, Turkmenistan', continent: 'Asia / Europe', metricLabel: 'Surface Area', metricValue: '371,000 km²', numericMeasure: 371000, notes: 'World’s largest inland saline body / endorheic lake.', sourceCitation: 'Global Lakes Database'},
  {id: 'pf-l2', kind: 'Lake', name: 'Lake Superior', regionOrCountry: 'Canada & United States', continent: 'North America', metricLabel: 'Surface Area', metricValue: '82,100 km²', numericMeasure: 82100, notes: 'Largest freshwater lake in the world by surface area.', sourceCitation: 'NOAA Great Lakes Lab'},
  {id: 'pf-l3', kind: 'Lake', name: 'Lake Baikal', regionOrCountry: 'Siberia, Russia', continent: 'Asia', metricLabel: 'Max Depth', metricValue: '1,642 m', numericMeasure: 1642, notes: 'Deepest and oldest freshwater rift lake on Earth, holding ~22% of unfrozen surface freshwater.', sourceCitation: 'UNESCO World Heritage'},
  {id: 'pf-l4', kind: 'Lake', name: 'Lake Victoria', regionOrCountry: 'Kenya, Tanzania, Uganda', continent: 'Africa', metricLabel: 'Surface Area', metricValue: '59,947 km²', numericMeasure: 59947, notes: 'Africa’s largest lake and key reservoir for the White Nile.', sourceCitation: 'Lake Victoria Basin Commission'},

  // Oceans & Seas
  {id: 'pf-o1', kind: 'OceanSea', name: 'Pacific Ocean', regionOrCountry: 'Global (Asia/Oceania to Americas)', continent: 'Global', metricLabel: 'Approx. Area', metricValue: '165.25M km²', numericMeasure: 165250000, notes: 'Largest and deepest ocean (~10,920 m in Challenger Deep); ringed by the Ring of Fire.', sourceCitation: 'IHO / NOAA'},
  {id: 'pf-o2', kind: 'OceanSea', name: 'Atlantic Ocean', regionOrCountry: 'Americas to Europe & Africa', continent: 'Global', metricLabel: 'Approx. Area', metricValue: '106.46M km²', numericMeasure: 106460000, notes: 'Bisected north-to-south by the Mid-Atlantic Ridge.', sourceCitation: 'IHO / NOAA'},
  {id: 'pf-o3', kind: 'OceanSea', name: 'Indian Ocean', regionOrCountry: 'South Asia, East Africa, Australia', continent: 'Global', metricLabel: 'Approx. Area', metricValue: '70.56M km²', numericMeasure: 70560000, notes: 'Warmest major ocean, strongly modulating the Indian Ocean Dipole and South Asian monsoons.', sourceCitation: 'IHO / NOAA'},
  {id: 'pf-o4', kind: 'OceanSea', name: 'Southern Ocean', regionOrCountry: 'Surrounding Antarctica (south of 60° S)', continent: 'Antarctica', metricLabel: 'Approx. Area', metricValue: '21.96M km²', numericMeasure: 21960000, notes: 'Recognised as Earth’s fifth distinct ocean driven by the Antarctic Circumpolar Current.', sourceCitation: 'IHO / NOAA (2021)'},
  {id: 'pf-o5', kind: 'OceanSea', name: 'Arctic Ocean', regionOrCountry: 'North Polar Basin', continent: 'Global', metricLabel: 'Approx. Area', metricValue: '15.56M km²', numericMeasure: 15560000, notes: 'Smallest and shallowest of the five major oceans.', sourceCitation: 'IHO / NOAA'},

  // Deserts
  {id: 'pf-d1', kind: 'Desert', name: 'Sahara Desert', regionOrCountry: 'North Africa (11 Countries)', continent: 'Africa', metricLabel: 'Area', metricValue: '9,200,000 km²', numericMeasure: 9200000, notes: 'Largest hot subtropical desert in the world.', sourceCitation: 'UNESCO / NASA Earth Observatory'},
  {id: 'pf-d2', kind: 'Desert', name: 'Gobi Desert', regionOrCountry: 'Mongolia & Northern China', continent: 'Asia', metricLabel: 'Area', metricValue: '1,295,000 km²', numericMeasure: 1295000, notes: 'Rain-shadow cold continental desert north of the Tibetan Plateau.', sourceCitation: 'Britannica'},
  {id: 'pf-d3', kind: 'Desert', name: 'Thar Desert (Great Indian Desert)', regionOrCountry: 'Rajasthan (India) & Sindh/Punjab', continent: 'Asia', metricLabel: 'Area', metricValue: '200,000 km²', numericMeasure: 200000, notes: 'World’s most densely populated subtropical desert region.', sourceCitation: 'Survey of India / CAZRI Jodhpur'},
  {id: 'pf-d4', kind: 'Desert', name: 'Atacama Desert', regionOrCountry: 'Northern Chile', continent: 'South America', metricLabel: 'Mean Rainfall', metricValue: '< 15 mm/yr', numericMeasure: 15, notes: 'Driest non-polar desert on Earth due to the Humboldt Current and Andean rain shadow.', sourceCitation: 'WMO / ESO'},

  // Volcanoes
  {id: 'pf-v1', kind: 'Volcano', name: 'Mauna Loa', regionOrCountry: 'Hawaiʻi, United States', continent: 'Oceania / Pacific', metricLabel: 'Summit', metricValue: '4,169 m (above sea)', numericMeasure: 4169, notes: 'Earth’s largest active shield volcano by volume.', sourceCitation: 'USGS Hawaiian Volcano Observatory'},
  {id: 'pf-v2', kind: 'Volcano', name: 'Mount Etna', regionOrCountry: 'Sicily, Italy', continent: 'Europe', metricLabel: 'Summit', metricValue: '~3,357 m', numericMeasure: 3357, notes: 'Europe’s tallest active stratovolcano and a UNESCO World Heritage Site.', sourceCitation: 'INGV / Smithsonian GVP'},
  {id: 'pf-v3', kind: 'Volcano', name: 'Barren Island', regionOrCountry: 'Andaman Sea, India', continent: 'Asia', metricLabel: 'Summit', metricValue: '354 m', numericMeasure: 354, notes: 'Only confirmed active volcano in South Asia / India.', sourceCitation: 'Geological Survey of India / GVP'},

  // Islands
  {id: 'pf-i1', kind: 'Island', name: 'Greenland', regionOrCountry: 'Kingdom of Denmark (North Atlantic/Arctic)', continent: 'North America', metricLabel: 'Area', metricValue: '2,166,086 km²', numericMeasure: 2166086, notes: 'World’s largest non-continental island.', sourceCitation: 'Statistics Greenland'},
  {id: 'pf-i2', kind: 'Island', name: 'New Guinea', regionOrCountry: 'Indonesia & Papua New Guinea', continent: 'Oceania', metricLabel: 'Area', metricValue: '785,753 km²', numericMeasure: 785753, notes: 'Second-largest island globally with exceptional linguistic and biological diversity.', sourceCitation: 'UN Island Directory'},
  {id: 'pf-i3', kind: 'Island', name: 'Madagascar', regionOrCountry: 'Southwest Indian Ocean', continent: 'Africa', metricLabel: 'Area', metricValue: '587,041 km²', numericMeasure: 587041, notes: 'Fourth-largest island globally, famous for endemic flora and fauna.', sourceCitation: 'World Atlas / UN'},

  // Waterfalls
  {id: 'pf-w1', kind: 'Waterfall', name: 'Angel Falls (Salto Ángel)', regionOrCountry: 'Canaima, Venezuela', continent: 'South America', metricLabel: 'Total Drop', metricValue: '979 m', numericMeasure: 979, notes: 'Tallest uninterrupted waterfall in the world dropping off Auyán-tepui.', sourceCitation: 'UNESCO Canaima NP'},
  {id: 'pf-w2', kind: 'Waterfall', name: 'Victoria Falls (Mosi-oa-Tunya)', regionOrCountry: 'Zambia / Zimbabwe', continent: 'Africa', metricLabel: 'Width × Height', metricValue: '1,708 m × 108 m', numericMeasure: 108, notes: 'Classified as the world’s largest curtain of falling water by combined width and height.', sourceCitation: 'UNESCO World Heritage'},
  {id: 'pf-w3', kind: 'Waterfall', name: 'Jog Falls', regionOrCountry: 'Sharavathi River, Karnataka, India', continent: 'Asia', metricLabel: 'Plunge Height', metricValue: '253 m', numericMeasure: 253, notes: 'One of India’s tallest plunge waterfalls flowing in four distinct cascades (Raja, Rani, Roarer, Rocket).', sourceCitation: 'Karnataka Tourism / Gazetteer'},
];

export const LANDFORMS_GUIDE: LandformEntry[] = [
  {id: 'lf-delta', name: 'Delta', category: 'Fluvial', definition: 'Fan-shaped or arcuate depositional plain built where a sediment-laden river enters standing sea/lake water.', famousExamples: 'Sundarbans (Ganga-Brahmaputra), Nile Delta, Mississippi Bird’s-Foot Delta'},
  {id: 'lf-plateau', name: 'Plateau', category: 'Tectonic / Highland', definition: 'Elevated flat-topped highland bounded sharply by steep escarpments on one or more sides.', famousExamples: 'Tibetan Plateau, Deccan Plateau, Colorado Plateau'},
  {id: 'lf-fjord', name: 'Fjord', category: 'Glacial', definition: 'Deep, narrow coastal inlet carved originally by U-shaped valley glaciers and subsequently flooded by the sea.', famousExamples: 'Geirangerfjord & Sognefjord (Norway), Milford Sound (NZ)'},
  {id: 'lf-isthmus', name: 'Isthmus', category: 'Coastal / Marine', definition: 'Narrow strip of land linking two larger landmasses across two bodies of water.', famousExamples: 'Isthmus of Panama, Isthmus of Suez, Kra Isthmus'},
  {id: 'lf-rift', name: 'Rift Valley (Graben)', category: 'Tectonic / Highland', definition: 'Linear lowland formed where Earth’s crust pulls apart along divergent faults.', famousExamples: 'East African Rift Valley, Narmada-Tapi Rift, Rhine Graben'},
  {id: 'lf-archipelago', name: 'Archipelago', category: 'Coastal / Marine', definition: 'Chain or cluster of geologically related islands in a sea or ocean.', famousExamples: 'Indonesian Archipelago, Andaman & Nicobar Islands, Japanese Archipelago'},
];

export const CLIMATE_AND_BIOMES: ClimateBiomeEntry[] = [
  {id: 'cb-af', code: 'Af (Köppen)', name: 'Tropical Rainforest Climate & Biome', group: 'Climate Zone', typicalRegions: 'Amazon Basin, Congo Basin, Western Ghats, Indonesia', precipitationTempProfile: '> 2,000 mm annual rainfall; mean temp ≥ 18 °C every month.', ecologicalTraits: 'Broadleaf evergreen closed canopy supporting highest terrestrial biodiversity.'},
  {id: 'cb-am', code: 'Am / Aw', name: 'Tropical Monsoon & Savanna', group: 'Climate Zone', typicalRegions: 'Indian Subcontinent, Southeast Asia, East/West African Savanna', precipitationTempProfile: 'Strong wet monsoon vs distinct dry season controlled by ITCZ migration.', ecologicalTraits: 'Tropical moist deciduous teak/sal forests and savanna grasslands.'},
  {id: 'cb-bw', code: 'BWh / BWk', name: 'Arid Desert Climate', group: 'Climate Zone', typicalRegions: 'Sahara, Arabian, Thar, Gobi, Atacama', precipitationTempProfile: 'Annual precipitation below potential evapotranspiration (< 250 mm).', ecologicalTraits: 'Xerophytic shrubs, cacti/succulents, extreme diurnal temperature swing.'},
  {id: 'cb-csa', code: 'Csa / Cfb', name: 'Mediterranean & Oceanic Temperate', group: 'Climate Zone', typicalRegions: 'Mediterranean Basin, California, Western Europe, New Zealand', precipitationTempProfile: 'Mild winters; dry warm summers (Csa) or year-round oceanic rain (Cfb).', ecologicalTraits: 'Sclerophyll chaparral, olive/citrus woodlands, temperate broadleaf forests.'},
  {id: 'cb-dfc', code: 'Dfc (Taiga)', name: 'Boreal / Subarctic Taiga', group: 'Biome', typicalRegions: 'Siberia, Northern Canada, Scandinavia', precipitationTempProfile: 'Long severe winters below −20 °C; brief mild summers.', ecologicalTraits: 'World’s largest continuous coniferous forest belt (spruce, pine, larch).'},
  {id: 'cb-et', code: 'ET / EF', name: 'Tundra & Polar Ice Cap', group: 'Biome', typicalRegions: 'Arctic Coast, Greenland Interior, Antarctica, High Himalayas', precipitationTempProfile: 'Warmest month < 10 °C (ET) or permanently below 0 °C (EF).', ecologicalTraits: 'Permafrost soils, mosses, lichens, cushion alpine flora.'},
  {id: 'cb-nv1', code: 'Mangrove', name: 'Littoral & Mangrove Tidal Forest', group: 'Natural Vegetation', typicalRegions: 'Sundarbans (India/Bangladesh), Mekong Delta, Florida Everglades', precipitationTempProfile: 'Brackish tropical-subtropical intertidal zones.', ecologicalTraits: 'Salt-tolerant stilt-rooted trees buffering coastlines against storm surges.'},
];

export const RAINFALL_HIGHLIGHTS = [
  {location: 'Mawsynram, Meghalaya, India', annualMm: 11871, note: 'Wettest inhabited place on Earth; Khasi Hills orographic uplift funnels Bay of Bengal monsoon moisture.'},
  {location: 'Cherrapunji (Sohra), Meghalaya, India', annualMm: 11777, note: 'Co-record holder for extreme 48-hour and annual monsoon rainfall.'},
  {location: 'Quibdó / Lloró, Colombia', annualMm: 8990, note: 'Equatorial coastal Chocó convergence zone.'},
  {location: 'London, United Kingdom', annualMm: 615, note: 'Evenly distributed temperate maritime Cfb rainfall.'},
  {location: 'Cairo, Egypt', annualMm: 25, note: 'Hyper-arid Saharan belt; Nile flow depends on upstream East African & Ethiopian rainfall.'},
  {location: 'Arica, Atacama, Chile', annualMm: 2, note: 'Among Earth’s lowest long-term weather-station precipitation averages.'},
];

export const TECTONIC_PLATES = [
  {id: 'tp-pac', name: 'Pacific Plate', type: 'Oceanic (Largest ~103M km²)', keyBoundaries: 'Ring of Fire subduction trenches (Mariana, Japan, Aleutian) & San Andreas Transform Fault'},
  {id: 'tp-eur', name: 'Eurasian Plate', type: 'Continental & Oceanic', keyBoundaries: 'Collides with Indian & African plates (Alpine-Himalayan belt); separates from North America along Mid-Atlantic Ridge'},
  {id: 'tp-ind', name: 'Indian Plate', type: 'Continental / Oceanic', keyBoundaries: 'Fast northward convergence (~4–5 cm/yr) uplifting the Himalayas and Tibetan Plateau'},
  {id: 'tp-afr', name: 'African Plate', type: 'Continental & Oceanic', keyBoundaries: 'Splitting internally along the East African Rift Valley and diverging at Mid-Atlantic Ridge'},
  {id: 'tp-nam', name: 'North American Plate', type: 'Continental & Oceanic', keyBoundaries: 'Mid-Atlantic divergent ridge east; Cascadia subduction & San Andreas transform west'},
  {id: 'tp-sam', name: 'South American Plate', type: 'Continental & Oceanic', keyBoundaries: 'Overriding subducting Nazca Plate to form the Andes & Atacama Trench'},
  {id: 'tp-aus', name: 'Australian Plate', type: 'Continental & Oceanic', keyBoundaries: 'Colliding northward into the Sunda-Indonesian volcanic arc'},
];

export const MARITIME_CHOKEPOINTS = [
  {name: 'Strait of Malacca', region: 'Malaysia / Indonesia / Singapore', connects: 'Indian Ocean (Andaman Sea) <-> South China Sea / Pacific', strategicGeography: 'Shortest maritime shipping passage linking Middle East & India to East Asia.'},
  {name: 'Suez Canal', region: 'Egypt', connects: 'Mediterranean Sea <-> Red Sea (Gulf of Suez)', strategicGeography: 'Artificial 193 km sea-level waterway opened in 1869 cutting Europe–Asia maritime distance.'},
  {name: 'Strait of Hormuz', region: 'Iran / Oman / UAE', connects: 'Persian Gulf <-> Gulf of Oman & Arabian Sea', strategicGeography: 'Narrow sea strait (~39 km minimum width) vital for global energy shipments.'},
  {name: 'Panama Canal', region: 'Panama', connects: 'Atlantic (Caribbean) <-> Pacific Ocean', strategicGeography: 'Lock-based 82 km canal opened in 1914 bypassing Cape Horn.'},
  {name: 'Strait of Gibraltar', region: 'Spain / Morocco', connects: 'Mediterranean Sea <-> Atlantic Ocean', strategicGeography: 'Deep 14 km strait controlling Atlantic-Mediterranean water exchange.'},
];

export const INDIAN_STATES_AND_UTS: IndianStateUtEntry[] = [
  // 28 States
  {name: 'Andhra Pradesh', type: 'State', capital: 'Amaravati', region: 'South', formedOrStatusYear: '1956 (reorganised 2014)', majorRiversOrFeatures: 'Godavari, Krishna, Eastern Ghats, Coromandel Coast'},
  {name: 'Arunachal Pradesh', type: 'State', capital: 'Itanagar', region: 'Northeast', formedOrStatusYear: '1987', majorRiversOrFeatures: 'Siang (Brahmaputra), Eastern Himalayas, Namdapha'},
  {name: 'Assam', type: 'State', capital: 'Dispur', region: 'Northeast', formedOrStatusYear: '1950', majorRiversOrFeatures: 'Brahmaputra Valley, Majuli River Island, Kaziranga'},
  {name: 'Bihar', type: 'State', capital: 'Patna', region: 'East', formedOrStatusYear: '1950', majorRiversOrFeatures: 'Ganga, Kosi, Gandak, Son fertile alluvial plains'},
  {name: 'Chhattisgarh', type: 'State', capital: 'Raipur', region: 'Central', formedOrStatusYear: '2000', majorRiversOrFeatures: 'Mahanadi, Indravati, Chitrakote Falls, Bastar Plateau'},
  {name: 'Goa', type: 'State', capital: 'Panaji', region: 'West', formedOrStatusYear: '1987', majorRiversOrFeatures: 'Mandovi, Zuari, Konkan Coast, Western Ghats'},
  {name: 'Gujarat', type: 'State', capital: 'Gandhinagar', region: 'West', formedOrStatusYear: '1960', majorRiversOrFeatures: 'Rann of Kutch, Sabarmati, Narmada estuary, longest mainland coastline'},
  {name: 'Haryana', type: 'State', capital: 'Chandigarh', region: 'North', formedOrStatusYear: '1966', majorRiversOrFeatures: 'Ghaggar-Hakra basin, Yamuna eastern border, Indo-Gangetic Plain'},
  {name: 'Himachal Pradesh', type: 'State', capital: 'Shimla', region: 'North', formedOrStatusYear: '1971', majorRiversOrFeatures: 'Sutlej, Beas, Ravi, Chenab, Pir Panjal & Dhauladhar'},
  {name: 'Jharkhand', type: 'State', capital: 'Ranchi', region: 'East', formedOrStatusYear: '2000', majorRiversOrFeatures: 'Chota Nagpur Plateau, Damodar, Subarnarekha'},
  {name: 'Karnataka', type: 'State', capital: 'Bengaluru', region: 'South', formedOrStatusYear: '1956', majorRiversOrFeatures: 'Kaveri, Tungabhadra, Sharavathi (Jog Falls), Western Ghats'},
  {name: 'Kerala', type: 'State', capital: 'Thiruvananthapuram', region: 'South', formedOrStatusYear: '1956', majorRiversOrFeatures: 'Malabar Coast backwaters (Vembanad), Periyar, Anamudi (2,695 m)'},
  {name: 'Madhya Pradesh', type: 'State', capital: 'Bhopal', region: 'Central', formedOrStatusYear: '1956', majorRiversOrFeatures: 'Narmada, Vindhya & Satpura ranges, Malwa Plateau'},
  {name: 'Maharashtra', type: 'State', capital: 'Mumbai', region: 'West', formedOrStatusYear: '1960', majorRiversOrFeatures: 'Deccan Trap basalts, Godavari source, Lonar crater lake'},
  {name: 'Manipur', type: 'State', capital: 'Imphal', region: 'Northeast', formedOrStatusYear: '1972', majorRiversOrFeatures: 'Loktak Lake (floating phumdis), Manipur Valley'},
  {name: 'Meghalaya', type: 'State', capital: 'Shillong', region: 'Northeast', formedOrStatusYear: '1972', majorRiversOrFeatures: 'Garo-Khasi-Jaintia hills, Mawsynram/Cherrapunji plateau'},
  {name: 'Mizoram', type: 'State', capital: 'Aizawl', region: 'Northeast', formedOrStatusYear: '1987', majorRiversOrFeatures: 'Lushai Hills, Phawngpui (Blue Mountain)'},
  {name: 'Nagaland', type: 'State', capital: 'Kohima', region: 'Northeast', formedOrStatusYear: '1963', majorRiversOrFeatures: 'Naga Hills, Mount Saramati, Doyang river'},
  {name: 'Odisha', type: 'State', capital: 'Bhubaneswar', region: 'East', formedOrStatusYear: '1950', majorRiversOrFeatures: 'Mahanadi delta, Chilika brackish lagoon, Simlipal'},
  {name: 'Punjab', type: 'State', capital: 'Chandigarh', region: 'North', formedOrStatusYear: '1966', majorRiversOrFeatures: 'Sutlej, Beas, Ravi alluvial doabs ("Land of Five Rivers")'},
  {name: 'Rajasthan', type: 'State', capital: 'Jaipur', region: 'West', formedOrStatusYear: '1956', majorRiversOrFeatures: 'Thar Desert, Aravalli Range (Guru Shikhar 1,722 m), Sambhar Salt Lake'},
  {name: 'Sikkim', type: 'State', capital: 'Gangtok', region: 'Northeast', formedOrStatusYear: '1975', majorRiversOrFeatures: 'Kangchenjunga (8,586 m), Teesta River basin'},
  {name: 'Tamil Nadu', type: 'State', capital: 'Chennai', region: 'South', formedOrStatusYear: '1956', majorRiversOrFeatures: 'Kaveri delta, Nilgiri Hills (Doddabetta), Gulf of Mannar'},
  {name: 'Telangana', type: 'State', capital: 'Hyderabad', region: 'South', formedOrStatusYear: '2014', majorRiversOrFeatures: 'Deccan Plateau interior, Godavari & Krishna basins'},
  {name: 'Tripura', type: 'State', capital: 'Agartala', region: 'Northeast', formedOrStatusYear: '1972', majorRiversOrFeatures: 'Gomati, Jampui Hills, bordered on three sides by Bangladesh'},
  {name: 'Uttar Pradesh', type: 'State', capital: 'Lucknow', region: 'North', formedOrStatusYear: '1950', majorRiversOrFeatures: 'Upper/Middle Ganga-Yamuna Doab, Ghaghara, Triveni Sangam'},
  {name: 'Uttarakhand', type: 'State', capital: 'Dehradun (Winter) / Gairsain (Summer)', region: 'North', formedOrStatusYear: '2000', majorRiversOrFeatures: 'Gangotri & Yamunotri glaciers, Nanda Devi (7,816 m), Garhwal & Kumaon Himalayas'},
  {name: 'West Bengal', type: 'State', capital: 'Kolkata', region: 'East', formedOrStatusYear: '1950', majorRiversOrFeatures: 'Sundarbans mangrove delta, Hooghly, Darjeeling Himalayas'},
  // 8 Union Territories
  {name: 'Andaman and Nicobar Islands', type: 'Union Territory', capital: 'Sri Vijaya Puram (Port Blair)', region: 'Islands', formedOrStatusYear: '1956', majorRiversOrFeatures: 'Bay of Bengal archipelago, Saddle Peak, Barren Island volcano, Indira Point'},
  {name: 'Chandigarh', type: 'Union Territory', capital: 'Chandigarh', region: 'North', formedOrStatusYear: '1966', majorRiversOrFeatures: 'Shivalik foothills planned city; shared capital of Punjab & Haryana'},
  {name: 'Dadra and Nagar Haveli and Daman and Diu', type: 'Union Territory', capital: 'Daman', region: 'West', formedOrStatusYear: '2020 (merged)', majorRiversOrFeatures: 'Arabian Sea enclaves & Daman Ganga river'},
  {name: 'Delhi (NCT)', type: 'Union Territory', capital: 'New Delhi', region: 'North', formedOrStatusYear: '1991 (NCT)', majorRiversOrFeatures: 'Yamuna floodplains & Delhi Ridge (Aravalli tail)'},
  {name: 'Jammu and Kashmir', type: 'Union Territory', capital: 'Srinagar (Summer) / Jammu (Winter)', region: 'North', formedOrStatusYear: '2019 (Reorganisation)', majorRiversOrFeatures: 'Kashmir Valley, Jhelum, Wular & Dal Lakes, Chenab'},
  {name: 'Ladakh', type: 'Union Territory', capital: 'Leh', region: 'North', formedOrStatusYear: '2019 (Reorganisation)', majorRiversOrFeatures: 'Trans-Himalayan cold desert, Indus, Pangong Tso, Siachen Glacier'},
  {name: 'Lakshadweep', type: 'Union Territory', capital: 'Kavaratti', region: 'Islands', formedOrStatusYear: '1956', majorRiversOrFeatures: 'Arabian Sea coral atoll archipelago'},
  {name: 'Puducherry', type: 'Union Territory', capital: 'Puducherry', region: 'South', formedOrStatusYear: '1962', majorRiversOrFeatures: 'Four non-contiguous coastal enclaves (Puducherry, Karaikal, Yanam, Mahe)'},
];

export const GEO_QUESTION_BANK: GeoQuizQuestion[] = [
  {id: 'gq-1', topic: 'World Capitals', question: 'What is the capital city of Australia?', options: ['Sydney', 'Melbourne', 'Canberra', 'Perth'], answerIndex: 2, explanation: 'Canberra was chosen in 1908 and inaugurated as Australia’s federal capital as a compromise between Sydney and Melbourne.'},
  {id: 'gq-2', topic: 'World Capitals', question: 'What is the federal capital of Brazil?', options: ['Rio de Janeiro', 'São Paulo', 'Brasília', 'Salvador'], answerIndex: 2, explanation: 'Designed by Lúcio Costa and Oscar Niemeyer, Brasília became Brazil’s capital in 1960.'},
  {id: 'gq-3', topic: 'Physical Geography', question: 'Under the joint 2020 Nepal–China survey, what is Mount Everest’s official snow elevation?', options: ['8,611 m', '8,848.86 m', '8,586 m', '8,912 m'], answerIndex: 1, explanation: 'Nepal and China jointly announced 8,848.86 m above mean sea level in December 2020.'},
  {id: 'gq-4', topic: 'Physical Geography', question: 'Which is the deepest freshwater lake in the world at 1,642 m?', options: ['Lake Superior', 'Lake Victoria', 'Lake Baikal', 'Lake Titicaca'], answerIndex: 2, explanation: 'Siberia’s rift Lake Baikal holds roughly a fifth of the world’s unfrozen surface freshwater.'},
  {id: 'gq-5', topic: 'Climate & Tectonics', question: 'In the Köppen-Geiger climate classification, what does the letter "B" represent?', options: ['Tropical Rainy', 'Arid / Dry', 'Temperate Oceanic', 'Polar Ice'], answerIndex: 1, explanation: 'Group B denotes arid and semi-arid climates (deserts BW and steppes BS).'},
  {id: 'gq-6', topic: 'Climate & Tectonics', question: 'Why is the Atacama Desert in northern Chile the driest non-polar desert?', options: ['Cold Humboldt ocean current & Andean rain shadow', 'Proximity to the North Pole', 'Amazon river flooding', 'Volcanic geothermal heating'], answerIndex: 0, explanation: 'Cold offshore Humboldt upwelling suppresses evaporation while the Andes block Amazonian moisture.'},
  {id: 'gq-7', topic: 'Indian Geography', question: 'Where is India’s only confirmed active volcano located?', options: ['Lakshadweep', 'Barren Island (Andaman Sea)', 'Mount Abu', 'Rann of Kutch'], answerIndex: 1, explanation: 'Barren Island in the Andaman and Nicobar Islands is South Asia’s only active volcano.'},
  {id: 'gq-8', topic: 'Indian Geography', question: 'Which Indian state is home to Mawsynram, the wettest inhabited locality on Earth?', options: ['Assam', 'Kerala', 'Meghalaya', 'Sikkim'], answerIndex: 2, explanation: 'Funneled Bay of Bengal monsoon winds rise sharply up the Khasi Hills plateau in Meghalaya.'},
  {id: 'gq-9', topic: 'Indian Geography', question: 'Which city serves as the capital of Telangana?', options: ['Vijayawada', 'Amaravati', 'Hyderabad', 'Visakhapatnam'], answerIndex: 2, explanation: 'Hyderabad is Telangana’s state capital; Amaravati is Andhra Pradesh’s capital.'},
  {id: 'gq-10', topic: 'Map Reading', question: 'On a 1:50,000 topographic map, what real-world ground distance does 2 centimetres on the map represent?', options: ['100 metres', '1 kilometre (1,000 m)', '5 kilometres', '500 metres'], answerIndex: 1, explanation: '2 cm × 50,000 = 100,000 cm = 1,000 m = 1 km.'},
  {id: 'gq-11', topic: 'Map Reading', question: 'On a contour map, what terrain feature do closely packed concentric contour lines indicate?', options: ['Flat flood plain', 'Steep slope or escarpment', 'Deep sea trench', 'Oxbow lake'], answerIndex: 1, explanation: 'Tightly spaced contours represent rapid vertical elevation change over short horizontal distance.'},
  {id: 'gq-12', topic: 'World Capitals', question: 'Which country has the world’s only non-rectangular national flag?', options: ['Switzerland', 'Nepal', 'Iceland', 'Japan'], answerIndex: 1, explanation: 'Nepal’s national flag consists of two stacked crimson triangles (pennants).'},
];
