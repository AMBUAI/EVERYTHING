// ============================================================================
// Curated Offline Linguistic Datasets for Batch 11 Suite 41 (#1033-#1046)
// Every entry here is verified; tools honestly report unlisted words rather
// than fabricating phonetic transcriptions, conjugations, or definitions.
// ============================================================================

export const SUPPORTED_LANG_OPTIONS = [
  {code: 'en', name: 'English', native: 'English', rtl: false},
  {code: 'es', name: 'Spanish', native: 'Español', rtl: false},
  {code: 'fr', name: 'French', native: 'Français', rtl: false},
  {code: 'de', name: 'German', native: 'Deutsch', rtl: false},
  {code: 'it', name: 'Italian', native: 'Italiano', rtl: false},
  {code: 'pt', name: 'Portuguese', native: 'Português', rtl: false},
  {code: 'hi', name: 'Hindi', native: 'हिन्दी', rtl: false},
  {code: 'ar', name: 'Arabic', native: 'العربية', rtl: true},
  {code: 'ja', name: 'Japanese', native: '日本語', rtl: false},
  {code: 'zh', name: 'Chinese', native: '中文', rtl: false},
  {code: 'ru', name: 'Russian', native: 'Русский', rtl: false},
  {code: 'ko', name: 'Korean', native: '한국어', rtl: false},
  {code: 'el', name: 'Greek', native: 'Ελληνικά', rtl: false},
  {code: 'he', name: 'Hebrew', native: 'עברית', rtl: true},
] as const;

export interface PhoneticEntry {
  word: string;
  lang: 'en' | 'es' | 'fr' | 'de';
  ipa: string;
  arpabet?: string;
  notes?: string;
}

export const CURATED_PHONETICS: PhoneticEntry[] = [
  {word: 'hello', lang: 'en', ipa: '/həˈloʊ/', arpabet: 'HH AH0 L OW1', notes: 'General American'},
  {word: 'world', lang: 'en', ipa: '/wɜːrld/', arpabet: 'W ER1 L D'},
  {word: 'water', lang: 'en', ipa: '/ˈwɔːtər/', arpabet: 'W AO1 T ER0'},
  {word: 'language', lang: 'en', ipa: '/ˈlæŋɡwɪdʒ/', arpabet: 'L AE1 NG G W AH0 JH'},
  {word: 'translate', lang: 'en', ipa: '/trænsˈleɪt/', arpabet: 'T R AE2 N S L EY1 T'},
  {word: 'pronunciation', lang: 'en', ipa: '/prəˌnʌnsiˈeɪʃən/', arpabet: 'P R AH0 N AH2 N S IY0 EY1 SH AH0 N'},
  {word: 'schedule', lang: 'en', ipa: '/ˈskɛdʒuːl/', arpabet: 'S K EH1 JH UW2 L', notes: 'US; UK /ˈʃɛdjuːl/'},
  {word: 'through', lang: 'en', ipa: '/θruː/', arpabet: 'TH R UW1'},
  {word: 'though', lang: 'en', ipa: '/ðoʊ/', arpabet: 'DH OW1'},
  {word: 'thought', lang: 'en', ipa: '/θɔːt/', arpabet: 'TH AO1 T'},
  {word: 'rough', lang: 'en', ipa: '/rʌf/', arpabet: 'R AH1 F'},
  {word: 'cough', lang: 'en', ipa: '/kɔːf/', arpabet: 'K AO1 F'},
  {word: 'phoenix', lang: 'en', ipa: '/ˈfiːnɪks/', arpabet: 'F IY1 N IH0 K S'},
  {word: 'psychology', lang: 'en', ipa: '/saɪˈkɒlədʒi/', arpabet: 'S AY0 K AA1 L AH0 JH IY0'},
  {word: 'rhythm', lang: 'en', ipa: '/ˈrɪðəm/', arpabet: 'R IH1 DH AH0 M'},
  {word: 'choir', lang: 'en', ipa: '/ˈkwaɪər/', arpabet: 'K W AY1 ER0'},
  {word: 'knight', lang: 'en', ipa: '/naɪt/', arpabet: 'N AY1 T'},
  {word: 'Wednesday', lang: 'en', ipa: '/ˈwɛnzdeɪ/', arpabet: 'W EH1 N Z D EY2'},
  {word: 'February', lang: 'en', ipa: '/ˈfɛbruˌɛri/', arpabet: 'F EH1 B R UW0 EH2 R IY0'},
  {word: 'library', lang: 'en', ipa: '/ˈlaɪˌbrɛri/', arpabet: 'L AY1 B R EH2 R IY0'},
  {word: 'comfortable', lang: 'en', ipa: '/ˈkʌmftərbəl/', arpabet: 'K AH1 M F T ER0 B AH0 L'},
  {word: 'emergency', lang: 'en', ipa: '/ɪˈmɜːrdʒənsi/', arpabet: 'IH0 M ER1 JH AH0 N S IY0'},
  {word: 'hospital', lang: 'en', ipa: '/ˈhɒspɪtəl/', arpabet: 'HH AA1 S P IH0 T AH0 L'},
  {word: 'station', lang: 'en', ipa: '/ˈsteɪʃən/', arpabet: 'S T EY1 SH AH0 N'},
  {word: 'thank', lang: 'en', ipa: '/θæŋk/', arpabet: 'TH AE1 NG K'},
  {word: 'hola', lang: 'es', ipa: '/ˈola/', notes: 'Silent h'},
  {word: 'gracias', lang: 'es', ipa: '/ˈɡɾaθjas/ (ES) · /ˈɡɾasjas/ (LA)'},
  {word: 'agua', lang: 'es', ipa: '/ˈaɣwa/'},
  {word: 'mañana', lang: 'es', ipa: '/maˈɲana/'},
  {word: 'ciudad', lang: 'es', ipa: '/θjuˈðað/ (ES) · /sjuˈðað/ (LA)'},
  {word: 'bonjour', lang: 'fr', ipa: '/bɔ̃.ʒuʁ/'},
  {word: 'merci', lang: 'fr', ipa: '/mɛʁ.si/'},
  {word: 'eau', lang: 'fr', ipa: '/o/'},
  {word: 'français', lang: 'fr', ipa: '/fʁɑ̃.sɛ/'},
  {word: 'rendez-vous', lang: 'fr', ipa: '/ʁɑ̃.de.vu/'},
  {word: 'hallo', lang: 'de', ipa: '/ˈhalo/'},
  {word: 'danke', lang: 'de', ipa: '/ˈdaŋkə/'},
  {word: 'wasser', lang: 'de', ipa: '/ˈvasɐ/'},
  {word: 'sprache', lang: 'de', ipa: '/ˈʃpʁaːxə/'},
  {word: 'tschüss', lang: 'de', ipa: '/tʃʏs/'},
];

export interface ConjugationEntry {
  lang: 'en' | 'es' | 'fr' | 'de';
  infinitive: string;
  meaning: string;
  regularity: 'Regular' | 'Irregular';
  moodsSummary?: string;
  tenses: Record<string, Record<string, string>>;
}

export const CURATED_CONJUGATIONS: ConjugationEntry[] = [
  {
    lang: 'en',
    infinitive: 'to be',
    meaning: 'exist / identity',
    regularity: 'Irregular',
    moodsSummary: 'Indicative · Subjunctive ("If I were...") · Imperative ("Be")',
    tenses: {
      'Present Indicative': {'I': 'am', 'you': 'are', 'he/she/it': 'is', 'we': 'are', 'they': 'are'},
      'Simple Past': {'I': 'was', 'you': 'were', 'he/she/it': 'was', 'we': 'were', 'they': 'were'},
      'Subjunctive / Irrealis': {'If I': 'were', 'If he/she': 'were', 'Imperative': 'be'},
      'Past Participle / Gerund': {'Past Participle': 'been', 'Present Participle': 'being'},
    },
  },
  {
    lang: 'en',
    infinitive: 'to go',
    meaning: 'move / travel',
    regularity: 'Irregular',
    moodsSummary: 'Indicative · Imperative ("Go!") · Non-finite Participles',
    tenses: {
      'Present Indicative': {'I': 'go', 'you': 'go', 'he/she/it': 'goes', 'we': 'go', 'they': 'go'},
      'Simple Past': {'I': 'went', 'you': 'went', 'he/she/it': 'went', 'we': 'went', 'they': 'went'},
      'Imperative / Participles': {'Imperative': 'go / do not go', 'Past Participle': 'gone', 'Present Participle': 'going'},
    },
  },
  {
    lang: 'es',
    infinitive: 'hablar',
    meaning: 'to speak (-ar regular)',
    regularity: 'Regular',
    tenses: {
      'Presente (Indicative)': {'yo': 'hablo', 'tú': 'hablas', 'él/ella/usted': 'habla', 'nosotros': 'hablamos', 'vosotros': 'habláis', 'ellos/ustedes': 'hablan'},
      'Pretérito Indefinido': {'yo': 'hablé', 'tú': 'hablaste', 'él/ella/usted': 'habló', 'nosotros': 'hablamos', 'vosotros': 'hablasteis', 'ellos/ustedes': 'hablaron'},
      'Futuro Simple': {'yo': 'hablaré', 'tú': 'hablarás', 'él/ella/usted': 'hablará', 'nosotros': 'hablaremos', 'vosotros': 'hablaréis', 'ellos/ustedes': 'hablarán'},
    },
  },
  {
    lang: 'es',
    infinitive: 'ser',
    meaning: 'to be (essence / permanent)',
    regularity: 'Irregular',
    tenses: {
      'Presente (Indicative)': {'yo': 'soy', 'tú': 'eres', 'él/ella/usted': 'es', 'nosotros': 'somos', 'vosotros': 'sois', 'ellos/ustedes': 'son'},
      'Pretérito Indefinido': {'yo': 'fui', 'tú': 'fuiste', 'él/ella/usted': 'fue', 'nosotros': 'fuimos', 'vosotros': 'fuisteis', 'ellos/ustedes': 'fueron'},
      'Imperfecto': {'yo': 'era', 'tú': 'eras', 'él/ella/usted': 'era', 'nosotros': 'éramos', 'vosotros': 'erais', 'ellos/ustedes': 'eran'},
    },
  },
  {
    lang: 'es',
    infinitive: 'ir',
    meaning: 'to go',
    regularity: 'Irregular',
    tenses: {
      'Presente (Indicative)': {'yo': 'voy', 'tú': 'vas', 'él/ella/usted': 'va', 'nosotros': 'vamos', 'vosotros': 'vais', 'ellos/ustedes': 'van'},
      'Pretérito Indefinido': {'yo': 'fui', 'tú': 'fuiste', 'él/ella/usted': 'fue', 'nosotros': 'fuimos', 'vosotros': 'fuisteis', 'ellos/ustedes': 'fueron'},
    },
  },
  {
    lang: 'fr',
    infinitive: 'parler',
    meaning: 'to speak (-er regular)',
    regularity: 'Regular',
    tenses: {
      'Présent': {'je': 'parle', 'tu': 'parles', 'il/elle': 'parle', 'nous': 'parlons', 'vous': 'parlez', 'ils/elles': 'parlent'},
      'Imparfait': {'je': 'parlais', 'tu': 'parlais', 'il/elle': 'parlait', 'nous': 'parlions', 'vous': 'parliez', 'ils/elles': 'parlaient'},
      'Futur Simple': {'je': 'parlerai', 'tu': 'parleras', 'il/elle': 'parlera', 'nous': 'parlerons', 'vous': 'parlerez', 'ils/elles': 'parleront'},
    },
  },
  {
    lang: 'fr',
    infinitive: 'être',
    meaning: 'to be',
    regularity: 'Irregular',
    tenses: {
      'Présent': {'je': 'suis', 'tu': 'es', 'il/elle': 'est', 'nous': 'sommes', 'vous': 'êtes', 'ils/elles': 'sont'},
      'Futur Simple': {'je': 'serai', 'tu': 'seras', 'il/elle': 'sera', 'nous': 'serons', 'vous': 'serez', 'ils/elles': 'seront'},
      'Subjonctif Présent': {'que je': 'sois', 'que tu': 'sois', 'qu’il/elle': 'soit', 'que nous': 'soyons', 'que vous': 'soyez', 'qu’ils/elles': 'soient'},
    },
  },
  {
    lang: 'de',
    infinitive: 'machen',
    meaning: 'to make / do (weak regular)',
    regularity: 'Regular',
    tenses: {
      'Präsens': {'ich': 'mache', 'du': 'machst', 'er/sie/es': 'macht', 'wir': 'machen', 'ihr': 'macht', 'sie/Sie': 'machen'},
      'Präteritum': {'ich': 'machte', 'du': 'machtest', 'er/sie/es': 'machte', 'wir': 'machten', 'ihr': 'machtet', 'sie/Sie': 'machten'},
    },
  },
  {
    lang: 'de',
    infinitive: 'sein',
    meaning: 'to be',
    regularity: 'Irregular',
    tenses: {
      'Präsens': {'ich': 'bin', 'du': 'bist', 'er/sie/es': 'ist', 'wir': 'sind', 'ihr': 'seid', 'sie/Sie': 'sind'},
      'Präteritum': {'ich': 'war', 'du': 'warst', 'er/sie/es': 'war', 'wir': 'waren', 'ihr': 'wart', 'sie/Sie': 'waren'},
    },
  },
];

export interface GrammarGuideSection {
  lang: string;
  partsOfSpeech: string;
  wordOrder: string;
  tensesOverview: string;
  articles: string;
  cases: string;
  genderNumber: string;
  punctuation: string;
  keyExamples: Array<{rule: string; example: string}>;
}

export const CURATED_GRAMMAR_GUIDES: GrammarGuideSection[] = [
  {
    lang: 'English',
    partsOfSpeech: 'Nouns, verbs, adjectives, adverbs, pronouns, prepositions, conjunctions, determiners, interjections.',
    wordOrder: 'Subject – Verb – Object (SVO) in declarative clauses; Auxiliary inversion in questions (Do you...?).',
    tensesOverview: 'Simple, Continuous (be + -ing), Perfect (have + past participle), Perfect Continuous.',
    articles: 'Definite: "the"; Indefinite: "a" (before consonant sound) / "an" (before vowel sound).',
    cases: 'No noun case endings; pronouns preserve Subject (I/he/they), Object (me/him/them), and Possessive (my/his/their) cases.',
    genderNumber: 'No grammatical noun gender; plural typically adds -s/-es (irregulars: child→children).',
    punctuation: 'Comma before coordinating conjunctions joining independent clauses; apostrophe for possession/contraction.',
    keyExamples: [
      {rule: 'Subject–verb agreement', example: 'She writes every day. / They write every day.'},
      {rule: 'Adjective order', example: 'Opinion → Size → Age → Shape → Colour → Origin → Material + Noun.'},
    ],
  },
  {
    lang: 'Spanish',
    partsOfSpeech: 'Sustantivos (nouns), verbos, adjetivos, adverbios (-mente), pronombres, preposiciones (a, de, en, por, para).',
    wordOrder: 'Flexible SVO; subject pronouns frequently dropped because verb endings encode person/number.',
    tensesOverview: 'Distinguishes ser (identity/trait) vs estar (location/state) and preterite vs imperfect past; full Indicative & Subjunctive.',
    articles: 'Masculine: el / los / un / unos; Feminine: la / las / una / unas.',
    cases: 'Nouns do not decline by case; pronouns mark Subject (yo), Direct Object (lo/la), Indirect Object (le/les), and Prepositional (mí/ti).',
    genderNumber: 'Nouns are masculine or feminine; adjectives and determiners agree in both gender and number.',
    punctuation: 'Opening inverted ¿ and ¡ paired with closing ? and !.',
    keyExamples: [
      {rule: 'Adjective agreement', example: 'el libro rojo / las casas blancas'},
      {rule: 'Question marks', example: '¿Dónde está la estación?'},
    ],
  },
  {
    lang: 'French',
    partsOfSpeech: 'Noms, verbes (3 conjugation groups), adjectifs, adverbes (-ment), pronoms, prépositions (à, de, dans, sur).',
    wordOrder: 'SVO; negation wraps the conjugated verb with ne ... pas.',
    tensesOverview: 'Passé composé for completed past actions; imparfait for background/habitual past; active Subjonctif.',
    articles: 'le / la / l’ / les (definite); un / une / des (indefinite); du / de la (partitive).',
    cases: 'No morphological noun cases; clitic pronouns distinguish Subject (je), Direct (le/la), Indirect (lui/leur), and y/en.',
    genderNumber: 'Masculine and feminine nouns; adjectives and past participles with être agree in gender/number.',
    punctuation: 'Space before ; : ! ? in standard French typography; guillemets « ... » for quotes.',
    keyExamples: [
      {rule: 'Negation', example: 'Je ne comprends pas.'},
      {rule: 'Elision', example: 'le + ami → l’ami'},
    ],
  },
  {
    lang: 'German',
    partsOfSpeech: 'Nomen (capitalized), Verben, Adjektive (declined before nouns), Adverbien, Präpositionen (case-governing).',
    wordOrder: 'V2 (conjugated verb in 2nd position) in main clauses; verb moves to final position in subordinate clauses.',
    tensesOverview: 'Präsens used for present and near future; Perfekt common in spoken past; Konjunktiv I/II.',
    articles: 'Masculine (der/ein), Feminine (die/eine), Neuter (das/ein), Plural (die) changing across all 4 cases.',
    cases: '4 active grammatical cases: Nominative (subject), Accusative (direct object), Dative (indirect object), Genitive (possession).',
    genderNumber: 'All nouns are capitalized regardless of sentence position and carry Masculine, Feminine, or Neuter gender.',
    punctuation: 'Commas separate subordinate clauses introduced by dass, weil, wenn.',
    keyExamples: [
      {rule: 'Noun capitalization', example: 'Das Haus ist groß.'},
      {rule: 'Subordinate verb-end', example: 'Ich bleibe, weil es regnet.'},
    ],
  },
  {
    lang: 'Japanese',
    partsOfSpeech: 'Nouns (名詞), Verbs (動詞), i-Adjectives, na-Adjectives, Adverbs, Case/Topic Particles (助詞), Counters.',
    wordOrder: 'Subject – Object – Verb (SOV); particles (は, が, を, に, で, へ) mark grammatical roles.',
    tensesOverview: 'Non-past (present/future) vs past (-た / -ました); polite (-ます/-です) vs plain registers.',
    articles: 'No definite/indefinite articles ("a"/"the").',
    cases: 'Grammatical cases are marked explicitly by postpositional particles: が (nominative/subject), を (accusative/object), に/へ (dative/direction), の (genitive/possessive).',
    genderNumber: 'No grammatical gender or plural verb conjugation; counters attach to numbers.',
    punctuation: 'Full stop 。 and pause comma 、; quotation marks 「...」.',
    keyExamples: [
      {rule: 'Topic + Object + Verb', example: '私は日本語を勉強します。(Watashi wa Nihongo o benkyō shimasu.)'},
    ],
  },
  {
    lang: 'Hindi',
    partsOfSpeech: 'संज्ञा (Nouns), सर्वनाम (Pronouns), क्रिया (Verbs), विशेषण (Adjectives), क्रियाविशेषण (Adverbs), परसर्ग (Postpositions).',
    wordOrder: 'Subject – Object – Verb (SOV); postpositions (में, पर, को, से) follow nouns instead of prepositions.',
    tensesOverview: 'Aspect-based (habitual, progressive, perfective) combined with auxiliary होना (to be).',
    articles: 'No formal articles; एक (ek) or demonstrative वह/यह serve similar functions.',
    cases: 'Direct (unmarked), Oblique (before postpositions like में/को/से), and Vocative cases; ergative ने marks transitive past subjects.',
    genderNumber: 'Masculine and Feminine grammatical gender affecting adjectives (-आ/-ई) and verb participles.',
    punctuation: 'Sentence ends with Devanagari danda । rather than an ASCII period.',
    keyExamples: [
      {rule: 'Postposition', example: 'किताब मेज़ पर है। (The book is on the table.)'},
    ],
  },
  {
    lang: 'Arabic',
    partsOfSpeech: 'Three classical classes: اسم (Noun/Adjective/Pronoun), فعل (Verb), حرف (Particle/Preposition).',
    wordOrder: 'Both VSO (verbal) and SVO (nominal) sentences; written Right-to-Left (RTL).',
    tensesOverview: 'Perfective (past) and Imperfective (present/future with سـ / سوف) built around trilateral roots.',
    articles: 'Definite prefix الـ (al-) attached directly to the noun; no indefinite article word.',
    cases: '3 Standard Arabic grammatical cases (I‘rab): Nominative (مرفوع -u), Accusative (منصوب -a), Genitive (مجرور -i).',
    genderNumber: 'Masculine and feminine gender plus Singular, Dual (-ān/-ayn), and Plural forms.',
    punctuation: 'Arabic comma ، and mirrored question mark ؟.',
    keyExamples: [
      {rule: 'Definite prefix', example: 'كتاب (a book) → الكتاب (the book)'},
    ],
  },
];

export interface DictionaryLexiconEntry {
  word: string;
  lang: string;
  pos: string;
  meaning: string;
  example: string;
  synonyms: string[];
  antonyms: string[];
}

export const CURATED_LEXICON: DictionaryLexiconEntry[] = [
  {word: 'resilient', lang: 'en', pos: 'adjective', meaning: 'Able to recover quickly from difficult conditions or setbacks.', example: 'Resilient systems degrade gracefully when offline.', synonyms: ['adaptable', 'hardy', 'durable', 'buoyant'], antonyms: ['fragile', 'brittle', 'vulnerable']},
  {word: 'concise', lang: 'en', pos: 'adjective', meaning: 'Giving a lot of information clearly and in a few words.', example: 'Keep emergency instructions concise and readable.', synonyms: ['brief', 'succinct', 'terse', 'compact'], antonyms: ['verbose', 'wordy', 'rambling']},
  {word: 'verify', lang: 'en', pos: 'verb', meaning: 'Make sure or demonstrate that something is true, accurate, or justified.', example: 'Verify emergency phone numbers locally before travel.', synonyms: ['confirm', 'validate', 'authenticate', 'check'], antonyms: ['disprove', 'refute', 'fabricate']},
  {word: 'transparent', lang: 'en', pos: 'adjective', meaning: 'Easy to perceive or detect; open about methods and limitations.', example: 'Transparent tools report sensor limits honestly.', synonyms: ['clear', 'candid', 'explicit', 'lucid'], antonyms: ['opaque', 'ambiguous', 'obscure']},
  {word: 'calibrate', lang: 'en', pos: 'verb', meaning: 'Adjust or mark an instrument against a known standard.', example: 'Calibrate the on-screen ruler with a standard card.', synonyms: ['standardize', 'align', 'tune', 'zero'], antonyms: ['skew', 'distort']},
  {word: 'mitigate', lang: 'en', pos: 'verb', meaning: 'Make less severe, serious, or painful.', example: 'Preparation helps mitigate storm disruption.', synonyms: ['alleviate', 'lessen', 'moderate', 'reduce'], antonyms: ['aggravate', 'intensify', 'worsen']},
  {word: 'hola', lang: 'es', pos: 'interjection', meaning: 'Hello / hi (standard Spanish greeting).', example: '¡Hola! ¿Cómo estás hoy?', synonyms: ['saludos', 'buenos días'], antonyms: ['adiós']},
  {word: 'gracias', lang: 'es', pos: 'interjection', meaning: 'Thank you (expression of gratitude in Spanish).', example: 'Muchas gracias por su ayuda.', synonyms: ['agradecido'], antonyms: []},
  {word: 'agua', lang: 'es', pos: 'noun (f.)', meaning: 'Water (uses "el agua" in singular for phonetic euphony).', example: 'Necesito una botella de agua.', synonyms: [], antonyms: ['fuego']},
  {word: 'bonjour', lang: 'fr', pos: 'interjection', meaning: 'Hello / good day (French polite daytime greeting).', example: 'Bonjour madame, comment allez-vous ?', synonyms: ['salut'], antonyms: ['au revoir']},
  {word: 'merci', lang: 'fr', pos: 'interjection', meaning: 'Thank you in French.', example: 'Merci beaucoup pour votre patience.', synonyms: [], antonyms: []},
  {word: 'danke', lang: 'de', pos: 'interjection', meaning: 'Thank you in German.', example: 'Danke für die schnelle Antwort!', synonyms: ['dankeschön'], antonyms: []},
  {word: 'wasser', lang: 'de', pos: 'noun (n.)', meaning: 'Water (das Wasser).', example: 'Ein Glas Wasser, bitte.', synonyms: [], antonyms: ['feuer']},
  {word: 'arigatō', lang: 'ja', pos: 'expression', meaning: 'Thank you (ありがとう) in Japanese.', example: '助けてくれてありがとうございます。', synonyms: ['感謝'], antonyms: []},
  {word: 'namaste', lang: 'hi', pos: 'interjection', meaning: 'Respectful greeting / hello (नमस्ते) in Hindi.', example: 'नमस्ते, आप कैसे हैं?', synonyms: ['प्रणाम'], antonyms: ['अलविदा']},
  {word: 'shukran', lang: 'ar', pos: 'interjection', meaning: 'Thank you (شكراً) in Arabic.', example: 'شكراً جزيلاً على المساعدة.', synonyms: ['مشكور'], antonyms: []},
];

export interface ScriptKeyboardPreset {
  id: string;
  name: string;
  rtl: boolean;
  rows: Array<Array<{char: string; latin: string}>>;
  drills: Array<{prompt: string; hint: string}>;
}

export const SCRIPT_KEYBOARDS: ScriptKeyboardPreset[] = [
  {
    id: 'devanagari',
    name: 'Devanagari (Hindi / Sanskrit)',
    rtl: false,
    rows: [
      [{char: 'अ', latin: 'a'}, {char: 'आ', latin: 'ā'}, {char: 'इ', latin: 'i'}, {char: 'ई', latin: 'ī'}, {char: 'उ', latin: 'u'}, {char: 'ए', latin: 'e'}, {char: 'ओ', latin: 'o'}, {char: 'ा', latin: 'ā matra'}, {char: 'ि', latin: 'i matra'}, {char: 'े', latin: 'e matra'}],
      [{char: 'क', latin: 'ka'}, {char: 'ख', latin: 'kha'}, {char: 'ग', latin: 'ga'}, {char: 'च', latin: 'ca'}, {char: 'ज', latin: 'ja'}, {char: 'ट', latin: 'ṭa'}, {char: 'त', latin: 'ta'}, {char: 'द', latin: 'da'}, {char: 'न', latin: 'na'}, {char: 'प', latin: 'pa'}],
      [{char: 'म', latin: 'ma'}, {char: 'य', latin: 'ya'}, {char: 'र', latin: 'ra'}, {char: 'ल', latin: 'la'}, {char: 'व', latin: 'va'}, {char: 'स', latin: 'sa'}, {char: 'ह', latin: 'ha'}, {char: '्', latin: 'halant'}, {char: 'ं', latin: 'ṃ'}, {char: '।', latin: 'danda'}],
    ],
    drills: [
      {prompt: 'नमस्ते', hint: 'na-ma-s-te (न + म + स + ् + त + े)'},
      {prompt: 'जल', hint: 'ja-la (ज + ल)'},
      {prompt: 'मदद', hint: 'ma-da-da (म + द + द)'},
    ],
  },
  {
    id: 'arabic',
    name: 'Arabic (العربية)',
    rtl: true,
    rows: [
      [{char: 'ا', latin: 'alif'}, {char: 'ب', latin: 'b'}, {char: 'ت', latin: 't'}, {char: 'ث', latin: 'th'}, {char: 'ج', latin: 'j'}, {char: 'ح', latin: 'ḥ'}, {char: 'خ', latin: 'kh'}, {char: 'د', latin: 'd'}, {char: 'ر', latin: 'r'}, {char: 'ز', latin: 'z'}],
      [{char: 'س', latin: 's'}, {char: 'ش', latin: 'sh'}, {char: 'ص', latin: 'ṣ'}, {char: 'ع', latin: 'ʿ'}, {char: 'ف', latin: 'f'}, {char: 'ق', latin: 'q'}, {char: 'ك', latin: 'k'}, {char: 'ل', latin: 'l'}, {char: 'م', latin: 'm'}, {char: 'ن', latin: 'n'}],
      [{char: 'ه', latin: 'h'}, {char: 'و', latin: 'w/ū'}, {char: 'ي', latin: 'y/ī'}, {char: 'ة', latin: 'tā marbūṭa'}, {char: 'أ', latin: 'hamza'}, {char: '؟', latin: '?'}],
    ],
    drills: [
      {prompt: 'سلام', hint: 's-l-ā-m (س + ل + ا + م)'},
      {prompt: 'ماء', hint: 'm-ā-ʾ (م + ا + ء or م ا أ)'},
      {prompt: 'كتاب', hint: 'k-t-ā-b (ك + ت + ا + ب)'},
    ],
  },
  {
    id: 'cyrillic',
    name: 'Cyrillic (Russian)',
    rtl: false,
    rows: [
      [{char: 'а', latin: 'a'}, {char: 'б', latin: 'b'}, {char: 'в', latin: 'v'}, {char: 'г', latin: 'g'}, {char: 'д', latin: 'd'}, {char: 'е', latin: 'ye'}, {char: 'ж', latin: 'zh'}, {char: 'з', latin: 'z'}, {char: 'и', latin: 'i'}, {char: 'к', latin: 'k'}],
      [{char: 'л', latin: 'l'}, {char: 'м', latin: 'm'}, {char: 'н', latin: 'n'}, {char: 'о', latin: 'o'}, {char: 'п', latin: 'p'}, {char: 'р', latin: 'r'}, {char: 'с', latin: 's'}, {char: 'т', latin: 't'}, {char: 'у', latin: 'u'}, {char: 'ф', latin: 'f'}],
      [{char: 'х', latin: 'kh'}, {char: 'ц', latin: 'ts'}, {char: 'ч', latin: 'ch'}, {char: 'ш', latin: 'sh'}, {char: 'ы', latin: 'y'}, {char: 'э', latin: 'e'}, {char: 'ю', latin: 'yu'}, {char: 'я', latin: 'ya'}],
    ],
    drills: [
      {prompt: 'привет', hint: 'privet (п-р-и-в-е-т)'},
      {prompt: 'вода', hint: 'voda (в-о-д-а)'},
      {prompt: 'мир', hint: 'mir (м-и-р)'},
    ],
  },
  {
    id: 'greek',
    name: 'Greek (Ελληνικά)',
    rtl: false,
    rows: [
      [{char: 'α', latin: 'a'}, {char: 'β', latin: 'v'}, {char: 'γ', latin: 'g'}, {char: 'δ', latin: 'dh'}, {char: 'ε', latin: 'e'}, {char: 'ζ', latin: 'z'}, {char: 'η', latin: 'i'}, {char: 'θ', latin: 'th'}, {char: 'ι', latin: 'i'}, {char: 'κ', latin: 'k'}],
      [{char: 'λ', latin: 'l'}, {char: 'μ', latin: 'm'}, {char: 'ν', latin: 'n'}, {char: 'ξ', latin: 'x'}, {char: 'ο', latin: 'o'}, {char: 'π', latin: 'p'}, {char: 'ρ', latin: 'r'}, {char: 'σ', latin: 's'}, {char: 'τ', latin: 't'}, {char: 'υ', latin: 'y'}],
      [{char: 'φ', latin: 'f'}, {char: 'χ', latin: 'ch'}, {char: 'ψ', latin: 'ps'}, {char: 'ω', latin: 'o'}],
    ],
    drills: [
      {prompt: 'νερο', hint: 'nero (ν-ε-ρ-ο)'},
      {prompt: 'φως', hint: 'fos (φ-ω-ς/σ)'},
    ],
  },
  {
    id: 'kana',
    name: 'Japanese Hiragana (ひらがな)',
    rtl: false,
    rows: [
      [{char: 'あ', latin: 'a'}, {char: 'い', latin: 'i'}, {char: 'う', latin: 'u'}, {char: 'え', latin: 'e'}, {char: 'お', latin: 'o'}, {char: 'か', latin: 'ka'}, {char: 'き', latin: 'ki'}, {char: 'く', latin: 'ku'}, {char: 'け', latin: 'ke'}, {char: 'こ', latin: 'ko'}],
      [{char: 'さ', latin: 'sa'}, {char: 'し', latin: 'shi'}, {char: 'す', latin: 'su'}, {char: 'せ', latin: 'se'}, {char: 'そ', latin: 'so'}, {char: 'た', latin: 'ta'}, {char: 'ち', latin: 'chi'}, {char: 'つ', latin: 'tsu'}, {char: 'て', latin: 'te'}, {char: 'と', latin: 'to'}],
      [{char: 'な', latin: 'na'}, {char: 'に', latin: 'ni'}, {char: 'ぬ', latin: 'nu'}, {char: 'ね', latin: 'ne'}, {char: 'の', latin: 'no'}, {char: 'は', latin: 'ha'}, {char: 'ま', latin: 'ma'}, {char: 'や', latin: 'ya'}, {char: 'ら', latin: 'ra'}, {char: 'ん', latin: 'n'}],
    ],
    drills: [
      {prompt: 'さくら', hint: 'sa-ku-ra (さ + く + ら)'},
      {prompt: 'みず', hint: 'mi-zu (み + ず)'},
      {prompt: 'あい', hint: 'a-i (あ + い)'},
    ],
  },
];
