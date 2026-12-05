import Decimal from 'decimal.js';
import {buildCsv, makeB12Id} from '../suite17-health/batch12PetEngines';

export interface CatalogueFieldDef {
  key: string;
  label: string;
  placeholder?: string;
  type?: 'text' | 'select';
  options?: string[];
}

export interface CatalogueSchema {
  componentKey: string;
  toolNumber: string;
  kind: string;
  label: string;
  singular: string;
  fields: CatalogueFieldDef[];
  disclaimer?: string;
  privacyMaskField?: string;
}

export const COLLECTION_CATALOGUES: CatalogueSchema[] = [
  {
    componentKey: 'b12-1176', toolNumber: '#1176', kind: 'b12_col_stamps',
    label: 'Stamp Catalogue', singular: 'Stamp',
    fields: [
      {key: 'country', label: 'Country', placeholder: 'Great Britain / Japan'},
      {key: 'denomination', label: 'Denomination / Face Value', placeholder: '1 Penny / 80 Yen'},
      {key: 'year', label: 'Issue Year', placeholder: '1965'},
      {key: 'catalogueRef', label: 'Scott / Stanley Gibbons Ref', placeholder: 'SG #712'},
      {key: 'mintUsed', label: 'Mint / Used State', type: 'select', options: ['Mint Never Hinged (MNH)', 'Mint Hinged (MH)', 'Used / Cancelled', 'First Day Cover']},
      {key: 'perforation', label: 'Perforation', placeholder: '14 × 14.5'},
      {key: 'gumState', label: 'Gum / Paper', placeholder: 'Original gum, intact'},
    ],
  },
  {
    componentKey: 'b12-1177', toolNumber: '#1177', kind: 'b12_col_coins',
    label: 'Coin Catalogue', singular: 'Coin',
    fields: [
      {key: 'country', label: 'Country / Issuer', placeholder: 'United States'},
      {key: 'denomination', label: 'Denomination', placeholder: '1 Dollar / 50 Pence'},
      {key: 'year', label: 'Mint Year', placeholder: '1921'},
      {key: 'mintMark', label: 'Mint Mark', placeholder: 'D / S / None'},
      {key: 'metal', label: 'Metal / Alloy', placeholder: '90% Silver / Cupronickel'},
      {key: 'collectionGroup', label: 'Collection Group', placeholder: 'Type Set'},
      {key: 'acquisitionNote', label: 'Acquisition Source / Note', placeholder: 'Inherited / Coin show'},
    ],
    disclaimer: 'Owner-Entered Catalogue Only: Does not authenticate mint genuineness or assign certified numismatic grades (PCGS/NGC).',
  },
  {
    componentKey: 'b12-1178', toolNumber: '#1178', kind: 'b12_col_banknotes',
    label: 'Banknote Catalogue', singular: 'Banknote',
    privacyMaskField: 'serialNumber',
    fields: [
      {key: 'country', label: 'Country / Bank', placeholder: 'Bank of England'},
      {key: 'currency', label: 'Currency Name', placeholder: 'GBP / JPY'},
      {key: 'denomination', label: 'Denomination', placeholder: '10 Pounds'},
      {key: 'year', label: 'Issue Year', placeholder: '2017'},
      {key: 'catalogueRef', label: 'Pick Ref', placeholder: 'P-394'},
      {key: 'series', label: 'Series / Signature', placeholder: 'Series F'},
      {key: 'serialNumber', label: 'Serial Number (Private Masked)', placeholder: 'JA14 829104'},
    ],
  },
  {
    componentKey: 'b12-1179', toolNumber: '#1179', kind: 'b12_col_tcg',
    label: 'Trading Card Manager', singular: 'Trading Card',
    fields: [
      {key: 'game', label: 'TCG Game', placeholder: 'Magic / Pokemon / Yu-Gi-Oh'},
      {key: 'series', label: 'Set / Expansion', placeholder: 'Base Set'},
      {key: 'catalogueRef', label: 'Card Number', placeholder: '004/102'},
      {key: 'rarity', label: 'Rarity', placeholder: 'Holo Rare / Mythic / Secret Rare'},
      {key: 'edition', label: 'Foil / Variant', type: 'select', options: ['Regular', 'Foil / Holo', 'Reverse Holo', 'Full Art', 'First Edition', 'Promo']},
    ],
  },
  {
    componentKey: 'b12-1180', toolNumber: '#1180', kind: 'b12_col_comics',
    label: 'Comic Book Catalogue', singular: 'Comic Issue',
    fields: [
      {key: 'series', label: 'Series Title', placeholder: 'Amazing Spider-Man'},
      {key: 'catalogueRef', label: 'Issue #', placeholder: '#300'},
      {key: 'publisher', label: 'Publisher', placeholder: 'Marvel / Image'},
      {key: 'releaseDate', label: 'Release / Cover Date', placeholder: 'May 1988'},
      {key: 'writer', label: 'Writer', placeholder: 'David Michelinie'},
      {key: 'artist', label: 'Cover / Interior Artist', placeholder: 'Todd McFarlane'},
      {key: 'edition', label: 'Cover Variant', placeholder: 'Direct Edition / Variant B'},
      {key: 'ownershipStatus', label: 'Ownership Status', type: 'select', options: ['Owned', 'Wish List', 'Lent', 'Sold / Traded']},
      {key: 'protection', label: 'Preservation', type: 'select', options: ['Bag & Board (Mylar)', 'Bag & Board (Poly)', 'Toploader', 'Encapsulated Slab', 'Raw / Shelf']},
    ],
  },
  {
    componentKey: 'b12-1181', toolNumber: '#1181', kind: 'b12_col_vinyl',
    label: 'Vinyl Record Catalogue', singular: 'Vinyl Record',
    fields: [
      {key: 'artist', label: 'Artist / Band', placeholder: 'Miles Davis'},
      {key: 'label', label: 'Record Label', placeholder: 'Columbia'},
      {key: 'catalogueRef', label: 'Cat# / Matrix Runout', placeholder: 'CL 1355'},
      {key: 'edition', label: 'Pressing / Edition', placeholder: '1st Mono Pressing / 180g Reissue'},
      {key: 'year', label: 'Pressing Year', placeholder: '1959'},
      {key: 'purchaseDate', label: 'Purchase Date', placeholder: '2026-04-12'},
      {key: 'formatSpec', label: 'Size / Speed', type: 'select', options: ['12" 33⅓ RPM', '12" 45 RPM', '7" 45 RPM', '10" 78 RPM']},
      {key: 'sleeveCond', label: 'Sleeve Condition', placeholder: 'VG+'},
    ],
  },
  {
    componentKey: 'b12-1182', toolNumber: '#1182', kind: 'b12_col_cdcassettes',
    label: 'CD & Cassette Catalogue', singular: 'Disc / Tape',
    fields: [
      {key: 'artist', label: 'Artist', placeholder: 'Daft Punk'},
      {key: 'format', label: 'Media Format', type: 'select', options: ['CD', 'Cassette', 'MiniDisc', 'Custom']},
      {key: 'edition', label: 'Edition / Pressing', placeholder: 'Japanese Obi / Deluxe 2CD'},
      {key: 'year', label: 'Release Year', placeholder: '2001'},
      {key: 'catalogueRef', label: 'Catalogue / Barcode', placeholder: '7243 849606'},
      {key: 'caseState', label: 'Jewel / Shell State', placeholder: 'Original case, obi intact'},
      {key: 'bookletNotes', label: 'Booklet / J-Card Notes', placeholder: '12-page lyric booklet'},
    ],
  },
  {
    componentKey: 'b12-1183', toolNumber: '#1183', kind: 'b12_col_boardgames',
    label: 'Board Game Manager', singular: 'Board Game',
    fields: [
      {key: 'publisher', label: 'Publisher', placeholder: 'Stonemaier Games'},
      {key: 'edition', label: 'Edition / Printing', placeholder: '2nd Printing'},
      {key: 'playerCount', label: 'Player Count', placeholder: '1–6 players'},
      {key: 'playDuration', label: 'Play Duration', placeholder: '45–90 min'},
      {key: 'expansions', label: 'Owned Expansions', placeholder: 'Tuscany + Moor Visitors'},
      {key: 'sleeveSize', label: 'Card Sleeve Size', placeholder: 'Standard Euro (59×92mm)'},
      {key: 'purchaseDate', label: 'Purchase Date', placeholder: '2026-02-18'},
    ],
  },
  {
    componentKey: 'b12-1184', toolNumber: '#1184', kind: 'b12_col_videogames',
    label: 'Video Game Physical Manager', singular: 'Physical Game',
    fields: [
      {key: 'platform', label: 'Platform / Console', placeholder: 'Nintendo Switch / PS2 / SNES'},
      {key: 'region', label: 'Region', type: 'select', options: ['NTSC-U (North America)', 'PAL (Europe/AU)', 'NTSC-J (Japan)', 'Region-Free']},
      {key: 'format', label: 'Physical Format', type: 'select', options: ['Cartridge', 'Optical Disc', 'UMD / HuCard', 'Big Box PC']},
      {key: 'edition', label: 'Edition', placeholder: 'Black Label / Greatest Hits'},
      {key: 'purchaseDate', label: 'Purchase Date', placeholder: '2025-12-20'},
    ],
  },
  {
    componentKey: 'b12-1185', toolNumber: '#1185', kind: 'b12_col_figures',
    label: 'Action Figure Catalogue', singular: 'Action Figure',
    fields: [
      {key: 'line', label: 'Toy Line / Wave', placeholder: 'Star Wars Black Series'},
      {key: 'manufacturer', label: 'Manufacturer', placeholder: 'Hasbro / Bandai'},
      {key: 'scale', label: 'Scale', placeholder: '1:12 (6-inch)'},
      {key: 'year', label: 'Release Year', placeholder: '2023'},
      {key: 'packageState', label: 'Packaging State', type: 'select', options: ['Mint in Sealed Box (MISB)', 'Opened Complete in Box', 'Loose Display', 'Carded (MOC)']},
    ],
  },
  {
    componentKey: 'b12-1186', toolNumber: '#1186', kind: 'b12_col_modelkits',
    label: 'Model Kit Manager', singular: 'Model Kit',
    fields: [
      {key: 'kitType', label: 'Kit Medium', type: 'select', options: ['Plastic', 'Resin', 'Die-Cast', 'Wooden', 'Custom']},
      {key: 'subjectType', label: 'Subject Type', placeholder: 'Aircraft / Sci-Fi / Ship / Car / Mech'},
      {key: 'manufacturer', label: 'Maker', placeholder: 'Tamiya / Bandai / Airfix'},
      {key: 'kitNumber', label: 'Kit #', placeholder: '61121 / HGUC-234'},
      {key: 'scale', label: 'Scale', placeholder: '1:48 / 1:144 / 1:35'},
      {key: 'buildStatus', label: 'Build Progress', type: 'select', options: ['Unbuilt', 'In Progress', 'Painted', 'Completed']},
      {key: 'missingPartsNote', label: 'Missing / Decal Notes', placeholder: 'Clear canopy masked'},
    ],
  },
  {
    componentKey: 'b12-1187', toolNumber: '#1187', kind: 'b12_col_watches',
    label: 'Watch Collection Register', singular: 'Watch',
    privacyMaskField: 'serialNumber',
    fields: [
      {key: 'brand', label: 'Brand / Maker', placeholder: 'Seiko / Omega'},
      {key: 'catalogueRef', label: 'Reference #', placeholder: 'SKX007K2'},
      {key: 'movement', label: 'Movement / Calibre', placeholder: 'Automatic 7S26'},
      {key: 'purchaseDate', label: 'Purchase Date', placeholder: '2024-08-10'},
      {key: 'serialNumber', label: 'Serial Number (Private Masked)', placeholder: '7N4812'},
    ],
    disclaimer: 'Personal Registry Only: Does not authenticate watch parts or estimate secondary market prices.',
  },
  {
    componentKey: 'b12-1188', toolNumber: '#1188', kind: 'b12_col_perfumes',
    label: 'Perfume Catalogue', singular: 'Fragrance Bottle',
    fields: [
      {key: 'house', label: 'Perfume House', placeholder: 'Guerlain / Diptyque'},
      {key: 'concentration', label: 'Concentration', type: 'select', options: ['EDT', 'EDP', 'Parfum', 'Extrait', 'Cologne']},
      {key: 'bottleMl', label: 'Bottle Size (mL)', placeholder: '100 mL'},
      {key: 'batchCode', label: 'Batch Code', placeholder: '3G01'},
      {key: 'remainingPct', label: 'Remaining (%)', placeholder: '85%'},
      {key: 'purchaseDate', label: 'Purchase Date', placeholder: '2025-05-03'},
      {key: 'scentNotes', label: 'Personal Scent Impressions', placeholder: 'Bergamot opening, cedar base'},
    ],
  },
  {
    componentKey: 'b12-1189', toolNumber: '#1189', kind: 'b12_col_books',
    label: 'Book Ownership Catalogue', singular: 'Owned Book',
    fields: [
      {key: 'author', label: 'Author', placeholder: 'Ursula K. Le Guin'},
      {key: 'publisher', label: 'Publisher', placeholder: 'Ace Books / Gollancz'},
      {key: 'catalogueRef', label: 'ISBN-10 / ISBN-13', placeholder: '978-0441478125'},
      {key: 'edition', label: 'Edition / Printing / Signed', placeholder: 'Hardcover 1st Ed.'},
      {key: 'year', label: 'Publication Year', placeholder: '1969'},
      {key: 'purchaseDate', label: 'Purchase Date', placeholder: '2026-01-19'},
      {key: 'ownershipStatus', label: 'Ownership Status', type: 'select', options: ['Owned', 'Wish List', 'Lent Out', 'Read & Archived']},
    ],
  },
  {
    componentKey: 'b12-1190', toolNumber: '#1190', kind: 'b12_col_posters',
    label: 'Poster & Art Print Catalogue', singular: 'Print / Poster',
    fields: [
      {key: 'artist', label: 'Artist / Designer', placeholder: 'Studio Printmaker'},
      {key: 'medium', label: 'Medium / Technique', placeholder: 'Screenprint / Lithograph / Giclée'},
      {key: 'edition', label: 'Edition Run (e.g. 14/100)', placeholder: '14/100 Signed'},
      {key: 'dimensions', label: 'Dimensions', placeholder: '18 × 24 in'},
      {key: 'purchaseDate', label: 'Purchase Date', placeholder: '2025-09-28'},
      {key: 'storageMethod', label: 'Preservation Format', type: 'select', options: ['Framed', 'Flat Portfolio', 'Rolled Tube']},
    ],
  },
  {
    componentKey: 'b12-1191', toolNumber: '#1191', kind: 'b12_col_minerals',
    label: 'Mineral & Rock Catalogue', singular: 'Specimen',
    fields: [
      {key: 'locality', label: 'Mine / Locality', placeholder: 'Elmwood Mine, Tennessee'},
      {key: 'catalogueRef', label: 'Specimen # / Catalogue Ref', placeholder: 'MIN-042'},
      {key: 'dimensions', label: 'Specimen Size (mm)', placeholder: '65 × 48 × 32 mm'},
      {key: 'weightGrams', label: 'Weight (g)', placeholder: '184 g'},
      {key: 'dateAcquired', label: 'Date Acquired', placeholder: '2026-03-22'},
      {key: 'mineralClass', label: 'Owner Identification Note', placeholder: 'Fluorite on Calcite (Owner-ID)'},
    ],
    disclaimer: 'Owner-Identified Label Only: Visual specimen classification is recorded by you and never confirmed by automated gemological testing.',
  },
  {
    componentKey: 'b12-1192', toolNumber: '#1192', kind: 'b12_col_shells',
    label: 'Shell Catalogue', singular: 'Shell Specimen',
    fields: [
      {key: 'species', label: 'Species / Common Name', placeholder: 'Scallop / Cowrie'},
      {key: 'locality', label: 'Beach / Coastline Locality', placeholder: 'Sanibel Island (Dead-collected)'},
      {key: 'catalogueRef', label: 'Specimen # / Catalogue Ref', placeholder: 'SH-019'},
      {key: 'sizeMm', label: 'Length (mm)', placeholder: '42 mm'},
      {key: 'dateCollected', label: 'Date Found / Acquired', placeholder: '2026-06-14'},
    ],
    disclaimer: 'Wildlife & CITES Compliance Warning: Never collect live mollusks, protected marine shells, or reef material where prohibited by local conservation laws or CITES treaties.',
  },
  {
    componentKey: 'b12-1193', toolNumber: '#1193', kind: 'b12_col_sports',
    label: 'Sports Memorabilia Catalogue', singular: 'Memorabilia Item',
    fields: [
      {key: 'sport', label: 'Sport / League', placeholder: 'Football / Baseball / F1'},
      {key: 'playerTeam', label: 'Athlete / Team', placeholder: 'FC Barcelona / Player'},
      {key: 'event', label: 'Match / Championship Event', placeholder: '1999 UCL Final'},
      {key: 'year', label: 'Season / Year', placeholder: '1999'},
      {key: 'dateAcquired', label: 'Date Acquired', placeholder: '2025-10-10'},
      {key: 'provenance', label: 'Provenance / Origin Note', placeholder: 'Match-day shop purchase'},
      {key: 'catalogueRef', label: 'Cert / Hologram Ref#', placeholder: 'Owner Ref #SM-104'},
    ],
    disclaimer: 'Owner-Entered Provenance Only: Recording a certificate number does not independently verify authenticity.',
  },
  {
    componentKey: 'b12-1194', toolNumber: '#1194', kind: 'b12_col_autographs',
    label: 'Autograph Catalogue', singular: 'Autograph',
    fields: [
      {key: 'signer', label: 'Signer Name', placeholder: 'Author / Musician'},
      {key: 'itemSigned', label: 'Signed Item', placeholder: 'Hardcover Title Page'},
      {key: 'eventDate', label: 'Event / Signing Date', placeholder: '2025-11-12 Book Tour'},
      {key: 'acquisitionSource', label: 'Acquisition Source / Event', placeholder: 'In-person signing / Comic-Con'},
      {key: 'signatureLocation', label: 'Signature Location on Item', placeholder: 'Lower right title page'},
      {key: 'catalogueRef', label: 'COA / Witness Ref', placeholder: 'Self-obtained in person'},
    ],
    disclaimer: '[Owner-Entered Status — Not Independently Verified]: This registry does not verify handwriting or external COA databases.',
  },
];

export const ALL_COLLECTION_KINDS = new Set(COLLECTION_CATALOGUES.map((c) => c.kind));

export interface NormalizedCollectionRecord {
  id: string;
  kind: string;
  categoryLabel: string;
  title: string;
  edition: string;
  year: string;
  catalogueRef: string;
  series: string;
  condition: string;
  storageLocation: string;
  quantity: number;
  estimatedValue: number;
  currency: string;
  photoDataUrl?: string;
  notes: string;
  raw: Record<string, unknown>;
}

export function normalizeCollectionRecord(raw: Record<string, unknown>): NormalizedCollectionRecord | null {
  const kind = String(raw.kind || '');
  const schema = COLLECTION_CATALOGUES.find((c) => c.kind === kind);
  if (!schema) return null;

  return {
    id: String(raw.id || ''),
    kind,
    categoryLabel: schema.label,
    title: String(raw.title || raw.name || 'Untitled'),
    edition: String(raw.edition || raw.mintUsed || raw.format || raw.kitType || ''),
    year: String(raw.year || raw.eventDate || raw.dateCollected || raw.releaseDate || raw.purchaseDate || raw.dateAcquired || ''),
    catalogueRef: String(raw.catalogueRef || raw.refNumber || raw.kitNumber || raw.userIdentifier || ''),
    series: String(raw.series || raw.line || raw.artist || raw.brand || raw.house || raw.author || raw.playerTeam || raw.subjectType || ''),
    condition: String(raw.condition || 'Good / Unchecked'),
    storageLocation: String(raw.storageLocation || ''),
    quantity: Math.max(1, Number(raw.quantity) || 1),
    estimatedValue: Math.max(0, Number(raw.estimatedValue) || 0),
    currency: String(raw.currency || 'USD').toUpperCase(),
    photoDataUrl: typeof raw.photoDataUrl === 'string' ? raw.photoDataUrl : undefined,
    notes: String(raw.notes || ''),
    raw,
  };
}

export interface DuplicateCluster {
  clusterKey: string;
  reason: 'Multiple Entries' | 'Quantity > 1';
  categoryLabel: string;
  displayName: string;
  items: NormalizedCollectionRecord[];
}

export function findCollectionDuplicates(records: NormalizedCollectionRecord[]): DuplicateCluster[] {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const groups = new Map<string, NormalizedCollectionRecord[]>();

  for (const r of records) {
    const keyParts = [
      r.kind,
      norm(r.title),
      norm(r.series),
      norm(r.catalogueRef || String(r.raw.userIdentifier || '')),
      norm(r.edition),
      norm(r.year),
    ];
    const key = keyParts.join('|');
    const arr = groups.get(key) || [];
    arr.push(r);
    groups.set(key, arr);
  }

  const clusters: DuplicateCluster[] = [];
  for (const [key, items] of groups.entries()) {
    if (items.length > 1) {
      clusters.push({
        clusterKey: key,
        reason: 'Multiple Entries',
        categoryLabel: items[0].categoryLabel,
        displayName: items[0].title,
        items,
      });
    } else if (items[0].quantity > 1) {
      clusters.push({
        clusterKey: `${key}#qty`,
        reason: 'Quantity > 1',
        categoryLabel: items[0].categoryLabel,
        displayName: `${items[0].title} (qty: ${items[0].quantity})`,
        items,
      });
    }
  }
  return clusters;
}

export interface ValueSnapshotEntry {
  currency: string;
  amount: number;
  quantity?: number;
  categoryLabel: string;
}

export function summarizeCollectionValues(entries: ValueSnapshotEntry[]): {
  byCurrency: Array<{currency: string; total: string; itemCount: number}>;
  byCategoryAndCurrency: Array<{categoryLabel: string; currency: string; total: string; count: number}>;
} {
  const currMap = new Map<string, {sum: Decimal; count: number}>();
  const catMap = new Map<string, {categoryLabel: string; currency: string; sum: Decimal; count: number}>();

  for (const e of entries) {
    const cur = (e.currency || 'USD').trim().toUpperCase() || 'USD';
    const qty = Math.max(1, Number(e.quantity) || 1);
    const lineVal = new Decimal(Math.max(0, Number(e.amount) || 0)).mul(qty);

    const prevC = currMap.get(cur) || {sum: new Decimal(0), count: 0};
    currMap.set(cur, {sum: prevC.sum.plus(lineVal), count: prevC.count + qty});

    const ck = `${e.categoryLabel}|${cur}`;
    const prevCat = catMap.get(ck) || {categoryLabel: e.categoryLabel, currency: cur, sum: new Decimal(0), count: 0};
    catMap.set(ck, {...prevCat, sum: prevCat.sum.plus(lineVal), count: prevCat.count + qty});
  }

  return {
    byCurrency: Array.from(currMap.entries()).map(([currency, v]) => ({
      currency,
      total: v.sum.toFixed(2),
      itemCount: v.count,
    })),
    byCategoryAndCurrency: Array.from(catMap.values()).map((v) => ({
      categoryLabel: v.categoryLabel,
      currency: v.currency,
      total: v.sum.toFixed(2),
      count: v.count,
    })),
  };
}

export interface StorageContainerRecord {
  id: string;
  kind: 'b12_col_storage';
  room: string;
  cabinet: string;
  shelf: string;
  boxDrawer: string;
  position: string;
  assignedItemIds: string[];
  notes: string;
}

export function formatStoragePath(c: Pick<StorageContainerRecord, 'room' | 'cabinet' | 'shelf' | 'boxDrawer' | 'position'>): string {
  return [c.room, c.cabinet, c.shelf, c.boxDrawer, c.position]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' -> ');
}

export function searchStorageLocations(
  containers: StorageContainerRecord[],
  items: NormalizedCollectionRecord[],
  query: string
): Array<{item: NormalizedCollectionRecord; path: string; containerId: string | null}> {
  const q = query.trim().toLowerCase();
  const results: Array<{item: NormalizedCollectionRecord; path: string; containerId: string | null}> = [];
  for (const item of items) {
    const container = containers.find((c) => c.assignedItemIds.includes(item.id));
    const path = container ? formatStoragePath(container) : (item.storageLocation || 'Unassigned');
    const haystack = `${item.title} ${item.categoryLabel} ${item.catalogueRef} ${path}`.toLowerCase();
    if (!q || haystack.includes(q)) {
      results.push({item, path, containerId: container?.id ?? null});
    }
  }
  return results;
}

export function maskSerialNumber(serial: string): string {
  const clean = serial.trim();
  if (!clean) return '—';
  if (clean.length <= 3) return '***';
  return `${'*'.repeat(Math.max(2, clean.length - 3))}${clean.slice(-3)}`;
}

export function buildCollectiblesCsv(records: NormalizedCollectionRecord[], redactSensitive = true): string {
  return buildCsv(
    ['Category', 'Title', 'Series/Maker', 'CatalogueRef', 'Edition/Format', 'Year', 'Condition', 'Qty', 'EstValue', 'Currency', 'Storage', 'Notes'],
    records.map((r) => {
      const schema = COLLECTION_CATALOGUES.find((c) => c.kind === r.kind);
      const safeRef = redactSensitive && schema?.privacyMaskField === 'serialNumber'
        ? maskSerialNumber(String(r.raw.serialNumber || r.catalogueRef))
        : r.catalogueRef;
      return [
        r.categoryLabel,
        r.title,
        r.series,
        safeRef,
        r.edition,
        r.year,
        r.condition,
        r.quantity,
        r.estimatedValue.toFixed(2),
        r.currency,
        r.storageLocation,
        r.notes,
      ];
    })
  );
}

export function makeColId(prefix: string): string {
  return makeB12Id(prefix);
}
