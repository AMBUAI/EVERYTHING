export type ElementTuple = [
  number, // atomicNumber
  string, // symbol
  string, // name
  number, // atomicMass
  string, // category
  number, // group (1..18)
  number, // period (1..7)
];

export const ELEMENTS: ElementTuple[] = [
  [1, 'H', 'Hydrogen', 1.008, 'Nonmetal', 1, 1],
  [2, 'He', 'Helium', 4.0026, 'Noble Gas', 18, 1],
  [3, 'Li', 'Lithium', 6.94, 'Alkali Metal', 1, 2],
  [4, 'Be', 'Beryllium', 9.0122, 'Alkaline Earth', 2, 2],
  [5, 'B', 'Boron', 10.81, 'Metalloid', 13, 2],
  [6, 'C', 'Carbon', 12.011, 'Nonmetal', 14, 2],
  [7, 'N', 'Nitrogen', 14.007, 'Nonmetal', 15, 2],
  [8, 'O', 'Oxygen', 15.999, 'Nonmetal', 16, 2],
  [9, 'F', 'Fluorine', 18.998, 'Halogen', 17, 2],
  [10, 'Ne', 'Neon', 20.18, 'Noble Gas', 18, 2],
  [11, 'Na', 'Sodium', 22.99, 'Alkali Metal', 1, 3],
  [12, 'Mg', 'Magnesium', 24.305, 'Alkaline Earth', 2, 3],
  [13, 'Al', 'Aluminium', 26.982, 'Post-Transition', 13, 3],
  [14, 'Si', 'Silicon', 28.085, 'Metalloid', 14, 3],
  [15, 'P', 'Phosphorus', 30.974, 'Nonmetal', 15, 3],
  [16, 'S', 'Sulfur', 32.06, 'Nonmetal', 16, 3],
  [17, 'Cl', 'Chlorine', 35.45, 'Halogen', 17, 3],
  [18, 'Ar', 'Argon', 39.948, 'Noble Gas', 18, 3],
  [19, 'K', 'Potassium', 39.098, 'Alkali Metal', 1, 4],
  [20, 'Ca', 'Calcium', 40.078, 'Alkaline Earth', 2, 4],
  [21, 'Sc', 'Scandium', 44.956, 'Transition Metal', 3, 4],
  [22, 'Ti', 'Titanium', 47.867, 'Transition Metal', 4, 4],
  [23, 'V', 'Vanadium', 50.942, 'Transition Metal', 5, 4],
  [24, 'Cr', 'Chromium', 51.996, 'Transition Metal', 6, 4],
  [25, 'Mn', 'Manganese', 54.938, 'Transition Metal', 7, 4],
  [26, 'Fe', 'Iron', 55.845, 'Transition Metal', 8, 4],
  [27, 'Co', 'Cobalt', 58.933, 'Transition Metal', 9, 4],
  [28, 'Ni', 'Nickel', 58.693, 'Transition Metal', 10, 4],
  [29, 'Cu', 'Copper', 63.546, 'Transition Metal', 11, 4],
  [30, 'Zn', 'Zinc', 65.38, 'Transition Metal', 12, 4],
  [31, 'Ga', 'Gallium', 69.723, 'Post-Transition', 13, 4],
  [32, 'Ge', 'Germanium', 72.63, 'Metalloid', 14, 4],
  [33, 'As', 'Arsenic', 74.922, 'Metalloid', 15, 4],
  [34, 'Se', 'Selenium', 78.971, 'Nonmetal', 16, 4],
  [35, 'Br', 'Bromine', 79.904, 'Halogen', 17, 4],
  [36, 'Kr', 'Krypton', 83.798, 'Noble Gas', 18, 4],
  [37, 'Rb', 'Rubidium', 85.468, 'Alkali Metal', 1, 5],
  [38, 'Sr', 'Strontium', 87.62, 'Alkaline Earth', 2, 5],
  [39, 'Y', 'Yttrium', 88.906, 'Transition Metal', 3, 5],
  [40, 'Zr', 'Zirconium', 91.224, 'Transition Metal', 4, 5],
  [41, 'Nb', 'Niobium', 92.906, 'Transition Metal', 5, 5],
  [42, 'Mo', 'Molybdenum', 95.95, 'Transition Metal', 6, 5],
  [43, 'Tc', 'Technetium', 98, 'Transition Metal', 7, 5],
  [44, 'Ru', 'Ruthenium', 101.07, 'Transition Metal', 8, 5],
  [45, 'Rh', 'Rhodium', 102.91, 'Transition Metal', 9, 5],
  [46, 'Pd', 'Palladium', 106.42, 'Transition Metal', 10, 5],
  [47, 'Ag', 'Silver', 107.87, 'Transition Metal', 11, 5],
  [48, 'Cd', 'Cadmium', 112.41, 'Transition Metal', 12, 5],
  [49, 'In', 'Indium', 114.82, 'Post-Transition', 13, 5],
  [50, 'Sn', 'Tin', 118.71, 'Post-Transition', 14, 5],
  [51, 'Sb', 'Antimony', 121.76, 'Metalloid', 15, 5],
  [52, 'Te', 'Tellurium', 127.6, 'Metalloid', 16, 5],
  [53, 'I', 'Iodine', 126.9, 'Halogen', 17, 5],
  [54, 'Xe', 'Xenon', 131.29, 'Noble Gas', 18, 5],
  [55, 'Cs', 'Cesium', 132.91, 'Alkali Metal', 1, 6],
  [56, 'Ba', 'Barium', 137.33, 'Alkaline Earth', 2, 6],
  [57, 'La', 'Lanthanum', 138.91, 'Lanthanide', 3, 6],
  [58, 'Ce', 'Cerium', 140.12, 'Lanthanide', 3, 6],
  [59, 'Pr', 'Praseodymium', 140.91, 'Lanthanide', 3, 6],
  [60, 'Nd', 'Neodymium', 144.24, 'Lanthanide', 3, 6],
  [61, 'Pm', 'Promethium', 145, 'Lanthanide', 3, 6],
  [62, 'Sm', 'Samarium', 150.36, 'Lanthanide', 3, 6],
  [63, 'Eu', 'Europium', 151.96, 'Lanthanide', 3, 6],
  [64, 'Gd', 'Gadolinium', 157.25, 'Lanthanide', 3, 6],
  [65, 'Tb', 'Terbium', 158.93, 'Lanthanide', 3, 6],
  [66, 'Dy', 'Dysprosium', 162.5, 'Lanthanide', 3, 6],
  [67, 'Ho', 'Holmium', 164.93, 'Lanthanide', 3, 6],
  [68, 'Er', 'Erbium', 167.26, 'Lanthanide', 3, 6],
  [69, 'Tm', 'Thulium', 168.93, 'Lanthanide', 3, 6],
  [70, 'Yb', 'Ytterbium', 173.05, 'Lanthanide', 3, 6],
  [71, 'Lu', 'Lutetium', 174.97, 'Lanthanide', 3, 6],
  [72, 'Hf', 'Hafnium', 178.49, 'Transition Metal', 4, 6],
  [73, 'Ta', 'Tantalum', 180.95, 'Transition Metal', 5, 6],
  [74, 'W', 'Tungsten', 183.84, 'Transition Metal', 6, 6],
  [75, 'Re', 'Rhenium', 186.21, 'Transition Metal', 7, 6],
  [76, 'Os', 'Osmium', 190.23, 'Transition Metal', 8, 6],
  [77, 'Ir', 'Iridium', 192.22, 'Transition Metal', 9, 6],
  [78, 'Pt', 'Platinum', 195.08, 'Transition Metal', 10, 6],
  [79, 'Au', 'Gold', 196.97, 'Transition Metal', 11, 6],
  [80, 'Hg', 'Mercury', 200.59, 'Transition Metal', 12, 6],
  [81, 'Tl', 'Thallium', 204.38, 'Post-Transition', 13, 6],
  [82, 'Pb', 'Lead', 207.2, 'Post-Transition', 14, 6],
  [83, 'Bi', 'Bismuth', 208.98, 'Post-Transition', 15, 6],
  [84, 'Po', 'Polonium', 209, 'Post-Transition', 16, 6],
  [85, 'At', 'Astatine', 210, 'Halogen', 17, 6],
  [86, 'Rn', 'Radon', 222, 'Noble Gas', 18, 6],
  [87, 'Fr', 'Francium', 223, 'Alkali Metal', 1, 7],
  [88, 'Ra', 'Radium', 226, 'Alkaline Earth', 2, 7],
  [89, 'Ac', 'Actinium', 227, 'Actinide', 3, 7],
  [90, 'Th', 'Thorium', 232.04, 'Actinide', 3, 7],
  [91, 'Pa', 'Protactinium', 231.04, 'Actinide', 3, 7],
  [92, 'U', 'Uranium', 238.03, 'Actinide', 3, 7],
  [93, 'Np', 'Neptunium', 237, 'Actinide', 3, 7],
  [94, 'Pu', 'Plutonium', 244, 'Actinide', 3, 7],
  [95, 'Am', 'Americium', 243, 'Actinide', 3, 7],
  [96, 'Cm', 'Curium', 247, 'Actinide', 3, 7],
  [97, 'Bk', 'Berkelium', 247, 'Actinide', 3, 7],
  [98, 'Cf', 'Californium', 251, 'Actinide', 3, 7],
  [99, 'Es', 'Einsteinium', 252, 'Actinide', 3, 7],
  [100, 'Fm', 'Fermium', 257, 'Actinide', 3, 7],
  [101, 'Md', 'Mendelevium', 258, 'Actinide', 3, 7],
  [102, 'No', 'Nobelium', 259, 'Actinide', 3, 7],
  [103, 'Lr', 'Lawrencium', 266, 'Actinide', 3, 7],
  [104, 'Rf', 'Rutherfordium', 267, 'Transition Metal', 4, 7],
  [105, 'Db', 'Dubnium', 268, 'Transition Metal', 5, 7],
  [106, 'Sg', 'Seaborgium', 269, 'Transition Metal', 6, 7],
  [107, 'Bh', 'Bohrium', 270, 'Transition Metal', 7, 7],
  [108, 'Hs', 'Hassium', 277, 'Transition Metal', 8, 7],
  [109, 'Mt', 'Meitnerium', 278, 'Transition Metal', 9, 7],
  [110, 'Ds', 'Darmstadtium', 281, 'Transition Metal', 10, 7],
  [111, 'Rg', 'Roentgenium', 282, 'Transition Metal', 11, 7],
  [112, 'Cn', 'Copernicium', 285, 'Transition Metal', 12, 7],
  [113, 'Nh', 'Nihonium', 286, 'Post-Transition', 13, 7],
  [114, 'Fl', 'Flerovium', 289, 'Post-Transition', 14, 7],
  [115, 'Mc', 'Moscovium', 290, 'Post-Transition', 15, 7],
  [116, 'Lv', 'Livermorium', 293, 'Post-Transition', 16, 7],
  [117, 'Ts', 'Tennessine', 294, 'Halogen', 17, 7],
  [118, 'Og', 'Oganesson', 294, 'Noble Gas', 18, 7],
];

export const ELEMENT_BY_SYMBOL: Record<string, ElementTuple> = Object.fromEntries(
  ELEMENTS.map((el) => [el[1], el])
);

export function parseChemicalFormula(formula: string): Record<string, number> {
  const tokens = formula.match(/[A-Z][a-z]?|\d+|\(|\)/g);
  if (!tokens) throw new Error('Invalid chemical formula');
  const stack: Array<Record<string, number>> = [{}];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (t === '(') {
      stack.push({});
      i++;
    } else if (t === ')') {
      const top = stack.pop();
      if (!top || stack.length === 0) throw new Error('Unbalanced parentheses');
      let mult = 1;
      if (tokens[i + 1] && /^\d+$/.test(tokens[i + 1])) {
        mult = Number(tokens[i + 1]);
        i++;
      }
      const cur = stack[stack.length - 1];
      for (const [el, cnt] of Object.entries(top)) cur[el] = (cur[el] || 0) + cnt * mult;
      i++;
    } else if (/^[A-Z]/.test(t)) {
      if (!ELEMENT_BY_SYMBOL[t]) throw new Error(`Unknown element symbol: ${t}`);
      let mult = 1;
      if (tokens[i + 1] && /^\d+$/.test(tokens[i + 1])) {
        mult = Number(tokens[i + 1]);
        i++;
      }
      const cur = stack[stack.length - 1];
      cur[t] = (cur[t] || 0) + mult;
      i++;
    } else {
      throw new Error(`Unexpected token: ${t}`);
    }
  }
  if (stack.length !== 1) throw new Error('Unbalanced parentheses');
  return stack[0];
}

export function calculateMolarMass(formula: string): {total: number; breakdown: Array<{symbol: string; count: number; mass: number}>} {
  const counts = parseChemicalFormula(formula);
  let total = 0;
  const breakdown: Array<{symbol: string; count: number; mass: number}> = [];
  for (const [symbol, count] of Object.entries(counts)) {
    const el = ELEMENT_BY_SYMBOL[symbol];
    const mass = el[3] * count;
    total += mass;
    breakdown.push({symbol, count, mass});
  }
  return {total, breakdown};
}

export const ELECTRON_CONFIGS: Record<number, string> = {
  1: '1s¹', 2: '1s²',
  3: '[He] 2s¹', 4: '[He] 2s²', 5: '[He] 2s² 2p¹', 6: '[He] 2s² 2p²', 7: '[He] 2s² 2p³', 8: '[He] 2s² 2p⁴', 9: '[He] 2s² 2p⁵', 10: '[He] 2s² 2p⁶',
  11: '[Ne] 3s¹', 12: '[Ne] 3s²', 13: '[Ne] 3s² 3p¹', 14: '[Ne] 3s² 3p²', 15: '[Ne] 3s² 3p³', 16: '[Ne] 3s² 3p⁴', 17: '[Ne] 3s² 3p⁵', 18: '[Ne] 3s² 3p⁶',
  19: '[Ar] 4s¹', 20: '[Ar] 4s²', 21: '[Ar] 3d¹ 4s²', 22: '[Ar] 3d² 4s²', 23: '[Ar] 3d³ 4s²', 24: '[Ar] 3d⁵ 4s¹', 25: '[Ar] 3d⁵ 4s²', 26: '[Ar] 3d⁶ 4s²', 27: '[Ar] 3d⁷ 4s²', 28: '[Ar] 3d⁸ 4s²', 29: '[Ar] 3d¹⁰ 4s¹', 30: '[Ar] 3d¹⁰ 4s²',
  31: '[Ar] 3d¹⁰ 4s² 4p¹', 32: '[Ar] 3d¹⁰ 4s² 4p²', 33: '[Ar] 3d¹⁰ 4s² 4p³', 34: '[Ar] 3d¹⁰ 4s² 4p⁴', 35: '[Ar] 3d¹⁰ 4s² 4p⁵', 36: '[Ar] 3d¹⁰ 4s² 4p⁶',
  37: '[Kr] 5s¹', 38: '[Kr] 5s²', 39: '[Kr] 4d¹ 5s²', 40: '[Kr] 4d² 5s²', 41: '[Kr] 4d⁴ 5s¹', 42: '[Kr] 4d⁵ 5s¹', 43: '[Kr] 4d⁵ 5s²', 44: '[Kr] 4d⁷ 5s¹', 45: '[Kr] 4d⁸ 5s¹', 46: '[Kr] 4d¹⁰', 47: '[Kr] 4d¹⁰ 5s¹', 48: '[Kr] 4d¹⁰ 5s²',
  49: '[Kr] 4d¹⁰ 5s² 5p¹', 50: '[Kr] 4d¹⁰ 5s² 5p²', 51: '[Kr] 4d¹⁰ 5s² 5p³', 52: '[Kr] 4d¹⁰ 5s² 5p⁴', 53: '[Kr] 4d¹⁰ 5s² 5p⁵', 54: '[Kr] 4d¹⁰ 5s² 5p⁶',
  55: '[Xe] 6s¹', 56: '[Xe] 6s²',
  57: '[Xe] 5d¹ 6s²', 58: '[Xe] 4f¹ 5d¹ 6s²', 59: '[Xe] 4f³ 6s²', 60: '[Xe] 4f⁴ 6s²', 61: '[Xe] 4f⁵ 6s²', 62: '[Xe] 4f⁶ 6s²', 63: '[Xe] 4f⁷ 6s²', 64: '[Xe] 4f⁷ 5d¹ 6s²', 65: '[Xe] 4f⁹ 6s²', 66: '[Xe] 4f¹⁰ 6s²', 67: '[Xe] 4f¹¹ 6s²', 68: '[Xe] 4f¹² 6s²', 69: '[Xe] 4f¹³ 6s²', 70: '[Xe] 4f¹⁴ 6s²', 71: '[Xe] 4f¹⁴ 5d¹ 6s²',
  72: '[Xe] 4f¹⁴ 5d² 6s²', 73: '[Xe] 4f¹⁴ 5d³ 6s²', 74: '[Xe] 4f¹⁴ 5d⁴ 6s²', 75: '[Xe] 4f¹⁴ 5d⁵ 6s²', 76: '[Xe] 4f¹⁴ 5d⁶ 6s²', 77: '[Xe] 4f¹⁴ 5d⁷ 6s²', 78: '[Xe] 4f¹⁴ 5d⁹ 6s¹', 79: '[Xe] 4f¹⁴ 5d¹⁰ 6s¹', 80: '[Xe] 4f¹⁴ 5d¹⁰ 6s²',
  81: '[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p¹', 82: '[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p²', 83: '[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p³', 84: '[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p⁴', 85: '[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p⁵', 86: '[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p⁶',
  87: '[Rn] 7s¹', 88: '[Rn] 7s²',
  89: '[Rn] 6d¹ 7s²', 90: '[Rn] 6d² 7s²', 91: '[Rn] 5f² 6d¹ 7s²', 92: '[Rn] 5f³ 6d¹ 7s²', 93: '[Rn] 5f⁴ 6d¹ 7s²', 94: '[Rn] 5f⁶ 7s²', 95: '[Rn] 5f⁷ 7s²', 96: '[Rn] 5f⁷ 6d¹ 7s²', 97: '[Rn] 5f⁹ 7s²', 98: '[Rn] 5f¹⁰ 7s²', 99: '[Rn] 5f¹¹ 7s²', 100: '[Rn] 5f¹² 7s²', 101: '[Rn] 5f¹³ 7s²', 102: '[Rn] 5f¹⁴ 7s²', 103: '[Rn] 5f¹⁴ 7s² 7p¹',
  104: '[Rn] 5f¹⁴ 6d² 7s²', 105: '[Rn] 5f¹⁴ 6d³ 7s²', 106: '[Rn] 5f¹⁴ 6d⁴ 7s²', 107: '[Rn] 5f¹⁴ 6d⁵ 7s²', 108: '[Rn] 5f¹⁴ 6d⁶ 7s²', 109: '[Rn] 5f¹⁴ 6d⁷ 7s²', 110: '[Rn] 5f¹⁴ 6d⁸ 7s²', 111: '[Rn] 5f¹⁴ 6d⁹ 7s²', 112: '[Rn] 5f¹⁴ 6d¹⁰ 7s²',
  113: '[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p¹', 114: '[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p²', 115: '[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p³', 116: '[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p⁴', 117: '[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p⁵', 118: '[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p⁶',
};

export function getElectronConfig(atomicNumber: number): string {
  return ELECTRON_CONFIGS[atomicNumber] || 'Unknown';
}

