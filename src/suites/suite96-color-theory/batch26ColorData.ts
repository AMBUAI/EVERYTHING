export interface RybWheelSegment {
  index: number;
  name: string;
  tier: 'Primary' | 'Secondary' | 'Tertiary';
  rybAngle: number;
  displayHue: number;
  hex: string;
  temperature: 'Warm' | 'Cool';
  notes: string;
}

export const RYB_12_SEGMENTS: RybWheelSegment[] = [
  {index: 0, name: 'Red', tier: 'Primary', rybAngle: 0, displayHue: 0, hex: '#E11D48', temperature: 'Warm', notes: 'Traditional subtractive artist primary.'},
  {index: 1, name: 'Red-Orange', tier: 'Tertiary', rybAngle: 30, displayHue: 14, hex: '#EA580C', temperature: 'Warm', notes: 'Mix of Red primary and Orange secondary.'},
  {index: 2, name: 'Orange', tier: 'Secondary', rybAngle: 60, displayHue: 28, hex: '#F97316', temperature: 'Warm', notes: 'Traditional secondary from Red + Yellow.'},
  {index: 3, name: 'Yellow-Orange', tier: 'Tertiary', rybAngle: 90, displayHue: 42, hex: '#F59E0B', temperature: 'Warm', notes: 'Warm amber tertiary between Orange and Yellow.'},
  {index: 4, name: 'Yellow', tier: 'Primary', rybAngle: 120, displayHue: 54, hex: '#FACC15', temperature: 'Warm', notes: 'Traditional subtractive artist primary with high lightness.'},
  {index: 5, name: 'Yellow-Green', tier: 'Tertiary', rybAngle: 150, displayHue: 84, hex: '#84CC16', temperature: 'Warm', notes: 'Bridge hue between warm yellow and cool green.'},
  {index: 6, name: 'Green', tier: 'Secondary', rybAngle: 180, displayHue: 140, hex: '#16A34A', temperature: 'Cool', notes: 'Traditional secondary from Yellow + Blue.'},
  {index: 7, name: 'Blue-Green', tier: 'Tertiary', rybAngle: 210, displayHue: 175, hex: '#0D9488', temperature: 'Cool', notes: 'Teal-cyan tertiary sitting opposite Red-Orange.'},
  {index: 8, name: 'Blue', tier: 'Primary', rybAngle: 240, displayHue: 218, hex: '#2563EB', temperature: 'Cool', notes: 'Traditional primary with naturally deep tonal value.'},
  {index: 9, name: 'Blue-Violet', tier: 'Tertiary', rybAngle: 270, displayHue: 252, hex: '#4F46E5', temperature: 'Cool', notes: 'Indigo tertiary sitting opposite Yellow-Orange.'},
  {index: 10, name: 'Violet', tier: 'Secondary', rybAngle: 300, displayHue: 275, hex: '#7C3AED', temperature: 'Cool', notes: 'Traditional secondary from Blue + Red.'},
  {index: 11, name: 'Red-Violet', tier: 'Tertiary', rybAngle: 330, displayHue: 325, hex: '#C026D3', temperature: 'Warm', notes: 'Bridge magenta-plum between Violet and Red.'},
];

export interface PigmentEntry {
  id: string;
  name: string;
  kind: 'Pigment' | 'Dye';
  swatchHex: string;
  colourIndexCode: string;
  origin: string;
  opacity: 'Opaque' | 'Semi-Transparent' | 'Transparent';
  lightfastness: string;
  notes: string;
}

export const PIGMENT_AND_DYE_LIBRARY: PigmentEntry[] = [
  {
    id: 'ultramarine',
    name: 'Ultramarine Blue',
    kind: 'Pigment',
    swatchHex: '#1D3FA3',
    colourIndexCode: 'PB29',
    origin: 'Originally ground lapis lazuli; synthetically manufactured since 1828',
    opacity: 'Transparent',
    lightfastness: 'ASTM I (Excellent)',
    notes: 'Warm-biased blue leaning slightly toward violet; prized for luminous glazes and optical greys with burnt umber.',
  },
  {
    id: 'titanium-white',
    name: 'Titanium White',
    kind: 'Pigment',
    swatchHex: '#F8FAFC',
    colourIndexCode: 'PW6',
    origin: 'Synthetic titanium dioxide (introduced early 20th century)',
    opacity: 'Opaque',
    lightfastness: 'ASTM I (Excellent)',
    notes: 'Highest tinting strength and opacity of common whites; shifts mixtures quickly toward chalky tints if over-applied.',
  },
  {
    id: 'yellow-ochre',
    name: 'Yellow Ochre',
    kind: 'Pigment',
    swatchHex: '#C68B2C',
    colourIndexCode: 'PY43',
    origin: 'Natural hydrated iron oxide earth mineral',
    opacity: 'Semi-Transparent',
    lightfastness: 'ASTM I (Excellent)',
    notes: 'Foundational earth pigment used from cave art through classical flesh-tone Zorn palettes.',
  },
  {
    id: 'cadmium-red',
    name: 'Cadmium Red Medium',
    kind: 'Pigment',
    swatchHex: '#DC2626',
    colourIndexCode: 'PR108',
    origin: 'Inorganic cadmium sulfoselenide compound',
    opacity: 'Opaque',
    lightfastness: 'ASTM I (Excellent)',
    notes: 'High-chroma dense red; modern studios often substitute non-toxic pyrrole red (PR254) for safety.',
  },
  {
    id: 'phthalo-green',
    name: 'Phthalocyanine Green',
    kind: 'Pigment',
    swatchHex: '#047857',
    colourIndexCode: 'PG7',
    origin: 'Synthetic organometallic copper phthalocyanine (1930s)',
    opacity: 'Transparent',
    lightfastness: 'ASTM I (Excellent)',
    notes: 'Extraordinarily high tinting strength; small traces powerfully shift mixes toward emerald.',
  },
  {
    id: 'cobalt-blue',
    name: 'Cobalt Blue',
    kind: 'Pigment',
    swatchHex: '#2563EB',
    colourIndexCode: 'PB28',
    origin: 'Calcined cobalt aluminate ceramic pigment (1802)',
    opacity: 'Semi-Transparent',
    lightfastness: 'ASTM I (Excellent)',
    notes: 'Clean middle blue that resists leaning green or purple, widely used for atmospheric sky washes.',
  },
  {
    id: 'burnt-sienna',
    name: 'Burnt Sienna',
    kind: 'Pigment',
    swatchHex: '#9A3412',
    colourIndexCode: 'PBr7',
    origin: 'Roasted natural raw sienna iron-rich clay',
    opacity: 'Transparent',
    lightfastness: 'ASTM I (Excellent)',
    notes: 'Warm transparent earth orange-brown; mixes clean chromatic greys when combined with Ultramarine Blue.',
  },
  {
    id: 'indigo-dye',
    name: 'Natural Indigo',
    kind: 'Dye',
    swatchHex: '#1E3A8A',
    colourIndexCode: 'NB1 / Vat Blue 1',
    origin: 'Fermented leaves of Indigofera plants or synthetic vat indigo',
    opacity: 'Transparent',
    lightfastness: 'Moderate in textiles (fades with UV)',
    notes: 'Classic soluble vat dye that binds mechanically to cellulose denim fibres rather than sitting in an acrylic binder.',
  },
  {
    id: 'cochineal-carmine',
    name: 'Carmine / Cochineal',
    kind: 'Dye',
    swatchHex: '#BE123C',
    colourIndexCode: 'NR4',
    origin: 'Carminic acid extracted from Dactylopius coccus scale insects',
    opacity: 'Transparent',
    lightfastness: 'ASTM IV (Fugitive under strong light)',
    notes: 'Historic lake dye fixed onto an inert mineral base; illustrates why organic dyes fade faster than mineral pigments.',
  },
  {
    id: 'ivory-black',
    name: 'Ivory / Bone Black',
    kind: 'Pigment',
    swatchHex: '#1E293B',
    colourIndexCode: 'PBk9',
    origin: 'Charred bone calcium phosphate & carbon',
    opacity: 'Semi-Transparent',
    lightfastness: 'ASTM I (Excellent)',
    notes: 'Cool slightly blue-biased black pigment; acts as a cool pseudo-blue in limited palettes when mixed with yellow ochre.',
  },
];

export interface PsychologyTopic {
  id: string;
  colour: string;
  hex: string;
  documentedAssociations: string[];
  empiricalCaveats: string;
  designApplications: string;
}

export const PSYCHOLOGY_GUIDE: PsychologyTopic[] = [
  {
    id: 'red',
    colour: 'Red',
    hex: '#DC2626',
    documentedAssociations: ['Physiological arousal & alertness', 'Urgency / warning cues', 'Passion, celebration, or danger depending on framing'],
    empiricalCaveats: 'Research shows lightness and chroma drive emotional response nearly as much as hue; muted terracotta behaves very differently from vivid crimson.',
    designApplications: 'Best reserved in restrained accents (CTAs, critical error icons paired with text/shapes) so alarm fatigue does not occur.',
  },
  {
    id: 'blue',
    colour: 'Blue',
    hex: '#2563EB',
    documentedAssociations: ['Perceived calmness & reliability in cross-national surveys', 'Lower subjective arousal than vivid red/orange', 'Institutional / technical focus'],
    empiricalCaveats: 'Preference for blue is common across many surveyed populations, yet specific emotional effects vary heavily with saturation and brightness (icy pastel vs navy).',
    designApplications: 'Frequently chosen for productivity workspaces, financial interfaces, and neutral calm surfaces.',
  },
  {
    id: 'green',
    colour: 'Green',
    hex: '#16A34A',
    documentedAssociations: ['Natural foliage & restorative outdoor cues', 'Balance & confirmation states in UI', 'Moderate cognitive relaxation'],
    empiricalCaveats: 'Sickly yellow-greens often trigger aversion rather than calm; context (hospital corridor vs forest illustration) reverses responses.',
    designApplications: 'Effective for environmental themes, confirmation badges (paired with checkmarks), and long-reading dark-emerald tones.',
  },
  {
    id: 'yellow',
    colour: 'Yellow / Amber',
    hex: '#EAB308',
    documentedAssociations: ['High luminance attention capture', 'Cheerfulness or caution', 'Warmth when shifted toward ochre'],
    empiricalCaveats: 'Pure yellow has extremely high relative luminance (~0.93), making white text illegible on it and causing visual fatigue in large blocks.',
    designApplications: 'Ideal as a focused highlight or warning badge with dark charcoal ink rather than a primary text colour on white.',
  },
  {
    id: 'purple',
    colour: 'Violet / Purple',
    hex: '#7C3AED',
    documentedAssociations: ['Historical scarcity & luxury', 'Creative / speculative tone', 'Depth when darkened'],
    empiricalCaveats: 'Rare in natural botanical/mineral pigments historically (Tyrian purple), shaping cultural prestige rather than any innate biological response.',
    designApplications: 'Effective for creative tools, dark-mode accents, and editorial highlights.',
  },
  {
    id: 'neutrals',
    colour: 'Neutrals (Slate, Off-White, Charcoal)',
    hex: '#475569',
    documentedAssociations: ['Visual rest & structural framing', 'Typography hierarchy', 'Low cognitive friction'],
    empiricalCaveats: 'Slight warm vs cool undertones in neutrals dramatically shift how adjacent saturated hues are perceived via simultaneous contrast.',
    designApplications: 'Composes the 60%–90% structural canvas in balanced design systems.',
  },
];

export interface CulturalMeaningEntry {
  colour: string;
  hex: string;
  western: string;
  eastAsian: string;
  southAsian: string;
  middleEastern: string;
  contextNote: string;
}

export const CULTURAL_COLOUR_MEANINGS: CulturalMeaningEntry[] = [
  {
    colour: 'Red',
    hex: '#DC2626',
    western: 'Passion, urgency, stop/danger signage, festive warmth',
    eastAsian: 'Good fortune, joy, celebratory envelopes, bridal attire',
    southAsian: 'Auspicious vitality, traditional bridal wear, sacred rituals',
    middleEastern: 'Courage, vitality, caution in modern traffic signage',
    contextNote: 'Demonstrates how one hue carries opposite emotional valence (danger vs celebration) purely via cultural convention.',
  },
  {
    colour: 'White',
    hex: '#F1F5F9',
    western: 'Cleanliness, weddings, simplicity, clinical sterility',
    eastAsian: 'Traditionally linked with mourning, purity, and solemn ceremonies',
    southAsian: 'Peace, simplicity, traditional mourning garments in several regions',
    middleEastern: 'Purity, peace, traditional pilgrimage attire',
    contextNote: 'Critical reminder for global product design: white is not universally a festive colour.',
  },
  {
    colour: 'Yellow / Gold',
    hex: '#EAB308',
    western: 'Optimism, warmth, caution/warning signage',
    eastAsian: 'Imperial heritage (historical China), prosperity, autumn',
    southAsian: 'Auspicious learning, turmeric traditions, spring festivals',
    middleEastern: 'Golden warmth, sunshine, desert heritage',
    contextNote: 'Metallic gold vs flat lemon yellow trigger very different cultural and material associations.',
  },
  {
    colour: 'Green',
    hex: '#16A34A',
    western: 'Nature, ecology, "go" signals, finance',
    eastAsian: 'Renewal, jade harmony, spring growth',
    southAsian: 'Harvest, fertility, auspicious festivals',
    middleEastern: 'Oasis greenery, heritage, traditional art motifs',
    contextNote: 'Strong shared association with vegetation, though exact shades carry distinct regional folklore.',
  },
  {
    colour: 'Blue',
    hex: '#2563EB',
    western: 'Trust, corporate stability, melancholy ("feeling blue")',
    eastAsian: 'Immortality, porcelain artistry, calm continuity',
    southAsian: 'Depth, devotion in classical painting, sky & ocean symbolism',
    middleEastern: 'Protection motifs (cobalt glass/tilework), spiritual calm',
    contextNote: 'Historically expensive mineral cobalt and ultramarine shaped architectural tile traditions.',
  },
  {
    colour: 'Black',
    hex: '#0F172A',
    western: 'Formality, elegance, mourning, authoritative typography',
    eastAsian: 'Ink-wash brushwork, water element, formal discipline',
    southAsian: 'Protective kohl traditions, contrast against bright textiles',
    middleEastern: 'Dignity, formal attire, calligraphic ink',
    contextNote: 'Dual role as mourning/solemn tone and modern minimalist elegance.',
  },
];

export interface NamedColorEntry {
  name: string;
  hex: string;
  family: string;
  munsellApprox: string;
  notes: string;
}

export const STANDARD_NAMED_COLORS: NamedColorEntry[] = [
  {name: 'Crimson', hex: '#DC143C', family: 'Red', munsellApprox: '5R 4/14', notes: 'Deep slightly blue-leaning vivid red (CSS named standard).'},
  {name: 'Coral', hex: '#FF7F50', family: 'Orange-Red', munsellApprox: '10R 6/12', notes: 'Warm pink-orange reef tone (CSS named standard).'},
  {name: 'Tomato', hex: '#FF6347', family: 'Orange-Red', munsellApprox: '7.5R 6/14', notes: 'High-chroma warm red-orange.'},
  {name: 'Salmon', hex: '#FA8072', family: 'Red-Orange', munsellApprox: '7.5R 7/10', notes: 'Softened tint of warm coral-red.'},
  {name: 'IndianRed', hex: '#CD5C5C', family: 'Red', munsellApprox: '5R 5/8', notes: 'Muted brick-rose neutralised red.'},
  {name: 'FireBrick', hex: '#B22222', family: 'Red', munsellApprox: '5R 3.5/10', notes: 'Low-value architectural brick red.'},
  {name: 'DarkRed', hex: '#8B0000', family: 'Red', munsellApprox: '5R 2/8', notes: 'Deep shaded pure red.'},
  {name: 'OrangeRed', hex: '#FF4500', family: 'Orange', munsellApprox: '10R 5.5/16', notes: 'Maximum-saturation vermilion boundary.'},
  {name: 'DarkOrange', hex: '#FF8C00', family: 'Orange', munsellApprox: '2.5YR 6.5/14', notes: 'Amber-rich orange.'},
  {name: 'Gold', hex: '#FFD700', family: 'Yellow', munsellApprox: '2.5Y 8.5/14', notes: 'Warm saturated solar yellow.'},
  {name: 'GoldenRod', hex: '#DAA520', family: 'Yellow-Orange', munsellApprox: '10YR 7/10', notes: 'Ochre-like muted metallic yellow.'},
  {name: 'Khaki', hex: '#F0E68C', family: 'Yellow', munsellApprox: '5Y 9/6', notes: 'Desaturated light earth yellow.'},
  {name: 'LemonChiffon', hex: '#FFFACD', family: 'Yellow', munsellApprox: '5Y 9.5/4', notes: 'High-value pastel warm tint.'},
  {name: 'Chartreuse', hex: '#7FFF00', family: 'Yellow-Green', munsellApprox: '5GY 8.5/14', notes: 'Exact 50/50 RGB blend of yellow and green.'},
  {name: 'Olive', hex: '#808000', family: 'Yellow-Green', munsellApprox: '5Y 5/6', notes: 'Shaded, low-luminance earthy yellow-green.'},
  {name: 'OliveDrab', hex: '#6B8E23', family: 'Yellow-Green', munsellApprox: '5GY 5/6', notes: 'Muted botanical foliage green.'},
  {name: 'ForestGreen', hex: '#228B22', family: 'Green', munsellApprox: '2.5G 5/10', notes: 'Mid-value natural woodland green.'},
  {name: 'SeaGreen', hex: '#2E8B57', family: 'Green', munsellApprox: '7.5G 5/8', notes: 'Cool balanced emerald-green.'},
  {name: 'MediumAquamarine', hex: '#66CDAA', family: 'Spring Green', munsellApprox: '5BG 7.5/8', notes: 'Light cool seafoam.'},
  {name: 'Teal', hex: '#008080', family: 'Cyan', munsellApprox: '5BG 4.5/8', notes: 'Shaded equal green-blue cyan.'},
  {name: 'DarkCyan', hex: '#008B8B', family: 'Cyan', munsellApprox: '5BG 5/8', notes: 'Slightly brighter cool cyan.'},
  {name: 'Turquoise', hex: '#40E0D0', family: 'Cyan', munsellApprox: '10G 8/10', notes: 'Bright gem-like blue-green.'},
  {name: 'CadetBlue', hex: '#5F9EA0', family: 'Cyan-Blue', munsellApprox: '5B 6/4', notes: 'Muted slate-cyan tone.'},
  {name: 'SteelBlue', hex: '#4682B4', family: 'Azure', munsellApprox: '2.5PB 5/6', notes: 'Greyed cool industrial blue.'},
  {name: 'CornflowerBlue', hex: '#6495ED', family: 'Azure', munsellApprox: '7.5PB 6/10', notes: 'Mid-value clear periwinkle-sky blue.'},
  {name: 'DodgerBlue', hex: '#1E90FF', family: 'Azure', munsellApprox: '5PB 5.5/14', notes: 'Vivid UI standard blue.'},
  {name: 'RoyalBlue', hex: '#4169E1', family: 'Blue', munsellApprox: '7.5PB 4.5/12', notes: 'Slightly violet-leaning rich cobalt blue.'},
  {name: 'Navy', hex: '#000080', family: 'Blue', munsellApprox: '7.5PB 1.5/10', notes: 'Deep dark half-intensity pure blue.'},
  {name: 'MidnightBlue', hex: '#191970', family: 'Blue', munsellApprox: '7.5PB 1.5/8', notes: 'Very low-value night sky blue.'},
  {name: 'SlateBlue', hex: '#6A5ACD', family: 'Indigo', munsellApprox: '10PB 4.5/10', notes: 'Muted purple-blue transitional hue.'},
  {name: 'Indigo', hex: '#4B0082', family: 'Violet', munsellApprox: '5P 2/10', notes: 'Deep spectral blue-violet.'},
  {name: 'RebeccaPurple', hex: '#663399', family: 'Violet', munsellApprox: '5P 3/8', notes: 'CSS4 commemorative mid-violet.'},
  {name: 'BlueViolet', hex: '#8A2BE2', family: 'Violet', munsellApprox: '5P 4/14', notes: 'High-chroma vivid violet.'},
  {name: 'Plum', hex: '#DDA0DD', family: 'Purple', munsellApprox: '10P 7/6', notes: 'Softened pastel magenta-violet.'},
  {name: 'Orchid', hex: '#DA70D6', family: 'Magenta', munsellApprox: '5RP 6/12', notes: 'Bright floral pink-violet.'},
  {name: 'DeepPink', hex: '#FF1493', family: 'Rose', munsellApprox: '5RP 5/16', notes: 'High-saturation cool rose.'},
  {name: 'HotPink', hex: '#FF69B4', family: 'Rose', munsellApprox: '5RP 6.5/12', notes: 'Luminous bright rose tint.'},
  {name: 'SaddleBrown', hex: '#8B4513', family: 'Earth / Warm Neutral', munsellApprox: '5YR 3/6', notes: 'Shaded warm orange-brown.'},
  {name: 'Sienna', hex: '#A0522D', family: 'Earth / Warm Neutral', munsellApprox: '2.5YR 4/8', notes: 'Natural reddish-brown earth tone.'},
  {name: 'Peru', hex: '#CD853F', family: 'Earth / Warm Neutral', munsellApprox: '7.5YR 6/8', notes: 'Warm golden tan.'},
  {name: 'Tan', hex: '#D2B48C', family: 'Neutral', munsellApprox: '10YR 7.5/4', notes: 'Warm low-chroma beige.'},
  {name: 'Beige', hex: '#F5F5DC', family: 'Neutral', munsellApprox: '5Y 9.5/2', notes: 'Very light warm off-white.'},
  {name: 'Ivory', hex: '#FFFFF0', family: 'Neutral', munsellApprox: '5Y 9.8/1', notes: 'Near-white with subtle yellow warmth.'},
  {name: 'AliceBlue', hex: '#F0F8FF', family: 'Neutral', munsellApprox: '5PB 9.7/1', notes: 'Cool blue-tinted off-white.'},
  {name: 'SlateGray', hex: '#708090', family: 'Cool Neutral', munsellApprox: '5PB 5.5/2', notes: 'Cool blue-biased mid grey.'},
  {name: 'DimGray', hex: '#696969', family: 'Neutral', munsellApprox: 'N 4.5', notes: 'Pure achromatic dark mid-grey.'},
  {name: 'Silver', hex: '#C0C0C0', family: 'Neutral', munsellApprox: 'N 7.8', notes: 'Light pure achromatic grey.'},
  {name: 'Charcoal (DarkSlate)', hex: '#2F4F4F', family: 'Cool Neutral', munsellApprox: '5BG 3/2', notes: 'Deep cool teal-grey.'},
];

export interface ColorFlashcard {
  id: string;
  category: string;
  term: string;
  definition: string;
  exampleHint: string;
}

export const COLOR_FLASHCARDS: ColorFlashcard[] = [
  {id: 'fc-01', category: 'Fundamentals', term: 'Hue', definition: 'The pure spectral attribute (0°–360° around the colour wheel) that identifies a colour family such as red, yellow, or blue.', exampleHint: '0° Red, 120° Green, 240° Blue in HSL.'},
  {id: 'fc-02', category: 'Fundamentals', term: 'Saturation / Chroma', definition: 'The intensity or purity of a colour relative to neutral grey at the same lightness.', exampleHint: '0% = pure grey; 100% = full vibrancy.'},
  {id: 'fc-03', category: 'Fundamentals', term: 'Value (Tonal Lightness)', definition: 'How light or dark a colour appears, independent of its hue.', exampleHint: 'Pure yellow has much higher perceptual value (L* ≈ 97) than pure blue (L* ≈ 32).'},
  {id: 'fc-04', category: 'Fundamentals', term: 'Tint, Shade, and Tone', definition: 'Tint adds white (raising lightness); Shade adds black (lowering lightness); Tone adds neutral grey (lowering saturation).', exampleHint: 'Pink is a tint of red; maroon is a shade of red.'},
  {id: 'fc-05', category: 'Harmony', term: 'Complementary Harmony', definition: 'Two hues seated 180° opposite each other on the colour wheel, producing maximum chromatic contrast.', exampleHint: 'Blue & Orange (RYB) or Blue & Yellow (RGB).'},
  {id: 'fc-06', category: 'Harmony', term: 'Split-Complementary Harmony', definition: 'A base hue paired with the two colours adjacent to its direct opposite (180° ± 30°), keeping contrast high while reducing harsh vibration.', exampleHint: 'Blue paired with Red-Orange and Yellow-Orange.'},
  {id: 'fc-07', category: 'Harmony', term: 'Analogous Harmony', definition: 'Three or more neighbouring hues sitting side-by-side on the wheel, creating calm cohesive transitions.', exampleHint: 'Yellow-Green, Green, and Blue-Green.'},
  {id: 'fc-08', category: 'Harmony', term: '60-30-10 Proportion Rule', definition: 'A visual balance guideline allocating ~60% to a dominant surface colour, ~30% to a secondary supporting colour, and ~10% to a focal accent.', exampleHint: 'Neutral wall 60%, upholstery 30%, bright cushions 10%.'},
  {id: 'fc-09', category: 'Science', term: 'Additive Mixing (RGB)', definition: 'Combining emitted light beams (Red, Green, Blue) sums luminance upward; mixing all three yields White.', exampleHint: 'Red + Green light = Yellow on a backlit OLED/LCD.'},
  {id: 'fc-10', category: 'Science', term: 'Subtractive Mixing (CMYK)', definition: 'Layering pigments or inks absorbs wavelengths from reflected light; adding inks darkens toward black/brown.', exampleHint: 'Cyan + Yellow ink absorbs red & blue, reflecting Green.'},
  {id: 'fc-11', category: 'Science', term: 'CIELAB (L*a*b*)', definition: 'A device-independent perceptual colour space with Lightness L* (0–100), green–red opponent axis a*, and blue–yellow opponent axis b*.', exampleHint: 'Equal Euclidean steps correlate roughly with perceived colour change.'},
  {id: 'fc-12', category: 'Science', term: 'CIEDE2000 (ΔE00)', definition: 'An industry-standard perceptual colour-difference metric correcting CIELAB non-uniformities for lightness, chroma, and hue.', exampleHint: 'ΔE00 < 1.0 is generally imperceptible to the average eye.'},
  {id: 'fc-13', category: 'Science', term: 'Correlated Colour Temperature (CCT)', definition: 'Measured in Kelvin (K), describing the apparent warmth (~2700K amber) or coolness (~6500K daylight) of a light source.', exampleHint: 'Counter-intuitively, higher Kelvin temperatures look visually cooler/bluer.'},
  {id: 'fc-14', category: 'Vision', term: 'Trichromatic Cone Cells (S, M, L)', definition: 'Three classes of retinal cone photoreceptors sensitive to Short (blue), Medium (green), and Long (red-yellow) wavelengths.', exampleHint: 'Rods operate in dim scotopic light without discerning hue.'},
  {id: 'fc-15', category: 'Perception', term: 'Simultaneous Contrast', definition: 'When an identical colour appears lighter, darker, or shifted in hue depending on the surrounding background colour.', exampleHint: 'Mid-grey looks darker on white than on black.'},
  {id: 'fc-16', category: 'Perception', term: 'Chromatic Adaptation (Afterimage)', definition: 'Photoreceptor fatigue from staring at a saturated hue causes a complementary-hue afterimage when viewing white.', exampleHint: 'Staring at cyan triggers a pale red-orange afterimage.'},
  {id: 'fc-17', category: 'Accessibility', term: 'WCAG Contrast Ratio', definition: 'Ratio of relative luminance between lighter and darker colours (1:1 to 21:1). AA Normal text requires >= 4.5:1; Large text >= 3.0:1.', exampleHint: 'AAA Normal text requires >= 7.0:1.'},
  {id: 'fc-18', category: 'Accessibility', term: 'Deuteranopia vs Protanopia vs Tritanopia', definition: 'Dichromatic colour-vision deficiencies affecting M-cones (green), L-cones (red), or S-cones (blue-yellow), respectively.', exampleHint: 'Never rely solely on red vs green without labels or icons.'},
  {id: 'fc-19', category: 'Analysis', term: 'Display P3 vs sRGB Gamut', definition: 'Display P3 spans ~25% more visible colours (especially saturated reds and greens) than standard sRGB displays.', exampleHint: 'Values outside sRGB clamp or shift when rendered on standard sRGB monitors.'},
  {id: 'fc-20', category: 'Analysis', term: 'Gradient Grey Dead Zone', definition: 'Direct sRGB linear blending between complementary hues passes near achromatic grey in the midpoint; CIELAB or HSL keeps chroma richer.', exampleHint: '#FF0000 to #00FFFF in sRGB passes through #808080.'},
  {id: 'fc-21', category: 'Art & Paint', term: 'Zorn Limited Palette', definition: 'A classical four-pigment portrait palette (Titanium White, Ivory Black, Yellow Ochre, Vermilion/Cadmium Red) using Ivory Black as a cool blue substitute.', exampleHint: 'Achieves harmonious skin tones without pure blue pigment.'},
  {id: 'fc-22', category: 'Art & Paint', term: 'Atmospheric Perspective', definition: 'Visual depth cue where distant objects become lighter, lower-contrast, lower-saturation, and cooler/bluer due to light scattering.', exampleHint: 'Mountains fade toward sky blue as distance grows.'},
  {id: 'fc-23', category: 'Classification', term: 'Munsell Colour System', definition: 'A 3D perceptual taxonomy ordering colours by Hue, Value (lightness), and Chroma (purity), e.g., 5R 4/14.', exampleHint: 'Separated Value and Chroma long before modern digital pickers.'},
  {id: 'fc-24', category: 'Materials', term: 'Pigment vs Dye', definition: 'Pigments are insoluble particles suspended in a binder (generally opaque/lightfast); dyes dissolve into a solvent or substrate (vivid/transparent, often less lightfast).', exampleHint: 'Titanium White (PW6) is a pigment; Vat Indigo is a dye.'},
];

export interface ColorQuizQuestion {
  id: string;
  topic: 'Fundamentals' | 'Harmony' | 'Science' | 'Accessibility' | 'Analysis';
  question: string;
  options: [string, string, string, string];
  answerIndex: number;
  explanation: string;
}

export const COLOR_QUIZ_BANK: ColorQuizQuestion[] = [
  {
    id: 'cq-01',
    topic: 'Fundamentals',
    question: 'Adding pure neutral grey to a saturated hue produces a:',
    options: ['Tint', 'Shade', 'Tone', 'Complement'],
    answerIndex: 2,
    explanation: 'A Tone lowers saturation by adding neutral grey; Tints add white and Shades add black.',
  },
  {
    id: 'cq-02',
    topic: 'Fundamentals',
    question: 'At equal HSL saturation (100%) and lightness (50%), which pure hue has the highest perceptual CIELAB L* lightness?',
    options: ['Pure Blue (#0000FF)', 'Pure Yellow (#FFFF00)', 'Pure Red (#FF0000)', 'Pure Violet (#8000FF)'],
    answerIndex: 1,
    explanation: 'Pure yellow activates both L and M cones strongly, giving L* ≈ 97.1, far brighter perceptually than pure blue (L* ≈ 32.3).',
  },
  {
    id: 'cq-03',
    topic: 'Fundamentals',
    question: 'In traditional subtractive RYB painter theory, what are the three secondary colours?',
    options: ['Cyan, Magenta, Yellow', 'Orange, Green, Violet', 'Red, Green, Blue', 'Ochre, Indigo, Rose'],
    answerIndex: 1,
    explanation: 'Mixing adjacent RYB primaries yields Orange (Red+Yellow), Green (Yellow+Blue), and Violet (Blue+Red).',
  },
  {
    id: 'cq-04',
    topic: 'Fundamentals',
    question: 'Which statement best describes relative colour temperature?',
    options: ['All blues are identically cool', 'A green-leaning yellow feels cooler than an orange-leaning yellow', 'Saturation defines temperature alone', 'Warm colours always have lower luminance'],
    answerIndex: 1,
    explanation: 'Even within a single hue family, leaning toward red/orange warms a hue while leaning toward blue/green cools it.',
  },
  {
    id: 'cq-05',
    topic: 'Harmony',
    question: 'How are Triadic harmony colours spaced around a 360° colour wheel?',
    options: ['30° apart', '90° apart', '120° apart', '180° apart'],
    answerIndex: 2,
    explanation: 'A triadic scheme divides the 360° colour wheel into three equal 120° intervals.',
  },
  {
    id: 'cq-06',
    topic: 'Harmony',
    question: 'Why do designers frequently choose Split-Complementary harmony instead of direct Complementary?',
    options: ['It removes all contrast', 'It pairs a base hue with the two hues adjacent to its complement, softening visual tension', 'It uses only neutral greys', 'It requires four distinct primary pigments'],
    answerIndex: 1,
    explanation: 'Split-complementary retains bold contrast while avoiding harsh chromatic vibration along edges.',
  },
  {
    id: 'cq-07',
    topic: 'Harmony',
    question: 'In the 60-30-10 colour balance guideline, what role does the 10% share play?',
    options: ['Wall/background canvas', 'Secondary structural furniture', 'High-contrast accent focal points', 'Shadows only'],
    answerIndex: 2,
    explanation: 'Keeping vivid accents near 10% directs attention without overwhelming visual hierarchy.',
  },
  {
    id: 'cq-08',
    topic: 'Harmony',
    question: 'What differentiates a Square tetradic harmony from a Rectangular tetradic harmony?',
    options: ['Square uses 90° equal spacing; Rectangular pairs two closer hues with their opposites (e.g., 60°/120°)', 'Square uses only one hue', 'Rectangular requires achromatic white', 'Square omits complements'],
    answerIndex: 0,
    explanation: 'Both are four-colour harmonies formed by two complementary pairs, differing in angular spacing.',
  },
  {
    id: 'cq-09',
    topic: 'Science',
    question: 'What happens when full-intensity Red, Green, and Blue light overlap in additive RGB mixing?',
    options: ['They produce muddy brown', 'They sum to Black', 'They sum to White', 'They absorb each other completely'],
    answerIndex: 2,
    explanation: 'Additive light adds spectral energy across S, M, and L cone channels, creating neutral white.',
  },
  {
    id: 'cq-10',
    topic: 'Science',
    question: 'Why does commercial four-colour printing add K (Key/Black) ink to Cyan, Magenta, and Yellow?',
    options: ['Because real pigments are imperfect and CMY mixes produce dark muddy brown rather than crisp black', 'To brighten neon greens', 'To convert print into additive light', 'Because yellow ink reflects UV'],
    answerIndex: 0,
    explanation: 'Adding dedicated Black (K) yields crisp text, deeper shadows, and lower total ink coverage on paper.',
  },
  {
    id: 'cq-11',
    topic: 'Science',
    question: 'In CIELAB colour space, what does a positive a* value indicate?',
    options: ['Green direction', 'Red / magenta direction', 'Blue direction', 'Pure lightness'],
    answerIndex: 1,
    explanation: 'In CIELAB, +a* runs toward red, −a* toward green, +b* toward yellow, and −b* toward blue.',
  },
  {
    id: 'cq-12',
    topic: 'Science',
    question: 'Under CIEDE2000 (ΔE00), a colour difference below ~1.0 typically signifies:',
    options: ['Complementary opposite hues', 'Imperceptible difference to most observers under normal viewing', 'Invalid colour conversion', 'Out-of-gamut clipping'],
    answerIndex: 1,
    explanation: 'ΔE00 < 1.0 is widely treated as the approximate threshold of human just-noticeable difference.',
  },
  {
    id: 'cq-13',
    topic: 'Science',
    question: 'Which Correlated Colour Temperature (CCT) looks visually cooler (bluer)?',
    options: ['2,000 K (Candlelight)', '3,000 K (Warm halogen)', '5,000 K (Horizon daylight)', '9,000 K (Clear blue sky)'],
    answerIndex: 3,
    explanation: 'Higher blackbody Kelvin temperatures radiate shorter blue wavelengths, appearing visually cooler.',
  },
  {
    id: 'cq-14',
    topic: 'Science',
    question: 'Which retinal photoreceptors enable high-acuity daylight colour vision?',
    options: ['Rod cells', 'S, M, and L Cone cells', 'Ganglion rods only', 'Corneal fibres'],
    answerIndex: 1,
    explanation: 'Trichromatic S, M, and L cones mediate photopic colour vision; rods handle low-light monochrome sensitivity.',
  },
  {
    id: 'cq-15',
    topic: 'Accessibility',
    question: 'What is the minimum WCAG AA contrast ratio required for normal-sized body text?',
    options: ['2.5 : 1', '3.0 : 1', '4.5 : 1', '7.0 : 1'],
    answerIndex: 2,
    explanation: 'WCAG AA specifies >= 4.5:1 for normal text (>= 3.0:1 for large text, >= 7.0:1 for AAA normal text).',
  },
  {
    id: 'cq-16',
    topic: 'Accessibility',
    question: 'Which design practice violates WCAG "Use of Colour" accessibility guidelines?',
    options: ['Pairing red error borders with an icon and clear text label', 'Marking required form fields solely by changing border colour from grey to red', 'Showing numeric contrast ratios alongside swatches', 'Supporting keyboard arrow controls'],
    answerIndex: 1,
    explanation: 'Important status or meaning must never rely on colour alone because CVD users or monochrome displays may miss it.',
  },
  {
    id: 'cq-17',
    topic: 'Accessibility',
    question: 'What is a key limitation of software colour-blindness simulators?',
    options: ['They only work offline', 'They approximate average cone shifts and cannot account for uncalibrated screens or individual variation', 'They permanently alter display hardware', 'They require CMYK printers'],
    answerIndex: 1,
    explanation: 'Matrix simulations model representative dichromatic/anomalous shifts, subject to monitor gamut and personal physiology.',
  },
  {
    id: 'cq-18',
    topic: 'Analysis',
    question: 'Why does a linear sRGB gradient between Red (#FF0000) and Cyan (#00FFFF) turn muddy grey in the middle?',
    options: ['Both channels average to (128, 128, 128) in RGB', 'Cyan cannot display on screens', 'CIELAB forces black midpoints', 'HSL rotates clockwise past green'],
    answerIndex: 0,
    explanation: 'Interpolating RGB channels straight across the cube passes through the neutral grey diagonal unless routed through CIELAB or HSL.',
  },
  {
    id: 'cq-19',
    topic: 'Analysis',
    question: 'Compared with sRGB, the Display P3 colour gamut:',
    options: ['Covers a smaller gamut', 'Expands primarily into richer greens and reds', 'Is strictly a CMYK ink profile', 'Eliminates blue wavelengths'],
    answerIndex: 1,
    explanation: 'Display P3 covers ~25% more area in the CIE xy diagram, extending green and red primaries.',
  },
  {
    id: 'cq-20',
    topic: 'Analysis',
    question: 'Why should cultural colour symbolism and colour psychology never be treated as universal scientific laws?',
    options: ['Cultural meanings vary widely (e.g., white for mourning vs weddings) and context strongly modifies perception', 'Wavelengths change by country', 'Delta E2000 depends on culture', 'RGB screens invert in Asia'],
    answerIndex: 0,
    explanation: 'Empirical colour psychology depends heavily on cultural conventions, luminance, saturation, and situational framing.',
  },
];
