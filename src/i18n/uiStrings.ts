import type {AppSettings} from '../types/tool';

export interface UiStrings {
  nav: {
    home: string;
    all: string;
    categories: string;
    suitesShort: string;
    favorites: string;
    savedShort: string;
    history: string;
    settings: string;
    tracker: string;
  };
  status: {
    onlineReady: string;
    offlineActive: string;
    offlineShort: string;
  };
  home: {
    heroTitle: string;
    browseAll: string;
    searchPlaceholder: string;
    quickAccess: string;
    viewAllTools: string;
    favorites: string;
    manage: string;
    recent: string;
    popular: string;
    allSuites: string;
    browseBySuite: string;
    tracker: string;
    privacyBackup: string;
  };
  settingsTitle: string;
  settingsSubtitle: string;
}

const STRINGS: Record<AppSettings['language'], UiStrings> = {
  en: {
    nav: {
      home: 'Home',
      all: 'All Tools',
      categories: 'Categories',
      suitesShort: 'Suites',
      favorites: 'Favorites',
      savedShort: 'Saved',
      history: 'History',
      settings: 'Settings',
      tracker: 'Tracker',
    },
    status: {
      onlineReady: 'Online · Local cache ready',
      offlineActive: 'Offline mode active',
      offlineShort: 'Offline',
    },
    home: {
      heroTitle: 'One workbench for every task.',
      browseAll: 'Browse All Tools',
      searchPlaceholder: 'Search tools, tasks, or formulas (e.g., "convert cm to inches", "reduce PDF size", "calculate EMI", "word count")',
      quickAccess: 'Quick Access',
      viewAllTools: 'View all tools',
      favorites: 'Favorites',
      manage: 'Manage',
      recent: 'Recently Used',
      popular: 'Popular Tools',
      allSuites: 'All 95 Suites',
      browseBySuite: 'Browse by suite',
      tracker: 'Implementation Tracker',
      privacyBackup: 'Privacy & Backup',
    },
    settingsTitle: 'Settings, Backup & System',
    settingsSubtitle: 'Manage theme, accessibility aids, encrypted local backups, IndexedDB integrity, and implementation audit.',
  },
  es: {
    nav: {
      home: 'Inicio',
      all: 'Herramientas',
      categories: 'Categorías',
      suitesShort: 'Suites',
      favorites: 'Favoritos',
      savedShort: 'Guardado',
      history: 'Historial',
      settings: 'Ajustes',
      tracker: 'Progreso',
    },
    status: {
      onlineReady: 'En línea · Caché local lista',
      offlineActive: 'Modo sin conexión activo',
      offlineShort: 'Sin red',
    },
    home: {
      heroTitle: 'Un banco de trabajo para cada tarea.',
      browseAll: 'Ver todas las herramientas',
      searchPlaceholder: 'Buscar herramientas, tareas o fórmulas (ej. "convertir cm a pulgadas", "reducir PDF", "contar palabras")',
      quickAccess: 'Acceso rápido',
      viewAllTools: 'Ver todas',
      favorites: 'Favoritos',
      manage: 'Gestionar',
      recent: 'Usados recientemente',
      popular: 'Herramientas populares',
      allSuites: 'Las 95 Suites',
      browseBySuite: 'Explorar por suite',
      tracker: 'Registro de funciones',
      privacyBackup: 'Privacidad y respaldo',
    },
    settingsTitle: 'Ajustes, Respaldo y Sistema',
    settingsSubtitle: 'Configura tema, accesibilidad, copias locales cifradas, integridad de IndexedDB y auditoría.',
  },
  fr: {
    nav: {
      home: 'Accueil',
      all: 'Tous les outils',
      categories: 'Catégories',
      suitesShort: 'Suites',
      favorites: 'Favoris',
      savedShort: 'Favoris',
      history: 'Historique',
      settings: 'Paramètres',
      tracker: 'Suivi',
    },
    status: {
      onlineReady: 'En ligne · Cache local prêt',
      offlineActive: 'Mode hors ligne actif',
      offlineShort: 'Hors ligne',
    },
    home: {
      heroTitle: 'Un atelier unique pour chaque tâche.',
      browseAll: 'Parcourir les outils',
      searchPlaceholder: 'Rechercher outils, tâches ou formules (ex. "convertir cm", "compresser PDF", "compter mots")',
      quickAccess: 'Accès rapide',
      viewAllTools: 'Voir tout',
      favorites: 'Favoris',
      manage: 'Gérer',
      recent: 'Récents',
      popular: 'Outils populaires',
      allSuites: 'Les 95 Suites',
      browseBySuite: 'Parcourir par suite',
      tracker: 'Suivi d’avancement',
      privacyBackup: 'Confidentialité et sauvegarde',
    },
    settingsTitle: 'Paramètres, Sauvegarde et Système',
    settingsSubtitle: 'Gérez le thème, l’accessibilité, les sauvegardes locales chiffrées et le diagnostic IndexedDB.',
  },
  de: {
    nav: {
      home: 'Start',
      all: 'Alle Tools',
      categories: 'Kategorien',
      suitesShort: 'Suiten',
      favorites: 'Favoriten',
      savedShort: 'Gespeichert',
      history: 'Verlauf',
      settings: 'Einstellungen',
      tracker: 'Tracker',
    },
    status: {
      onlineReady: 'Online · Lokaler Cache bereit',
      offlineActive: 'Offline-Modus aktiv',
      offlineShort: 'Offline',
    },
    home: {
      heroTitle: 'Eine Werkbank für jede Aufgabe.',
      browseAll: 'Alle Tools ansehen',
      searchPlaceholder: 'Tools, Aufgaben oder Formeln suchen (z. B. "cm in Zoll", "PDF verkleinern", "Wörter zählen")',
      quickAccess: 'Schnellzugriff',
      viewAllTools: 'Alle ansehen',
      favorites: 'Favoriten',
      manage: 'Verwalten',
      recent: 'Zuletzt verwendet',
      popular: 'Beliebte Tools',
      allSuites: 'Alle 95 Suiten',
      browseBySuite: 'Nach Suite durchsuchen',
      tracker: 'Funktionsübersicht',
      privacyBackup: 'Datenschutz & Backup',
    },
    settingsTitle: 'Einstellungen, Backup & System',
    settingsSubtitle: 'Verwalten Sie Design, Barrierefreiheit, verschlüsselte lokale Backups und IndexedDB-Prüfung.',
  },
  hi: {
    nav: {
      home: 'होम',
      all: 'सभी टूल',
      categories: 'श्रेणियाँ',
      suitesShort: 'सूट्स',
      favorites: 'पसंदीदा',
      savedShort: 'सहेजे',
      history: 'इतिहास',
      settings: 'सेटिंग्स',
      tracker: 'ट्रैकर',
    },
    status: {
      onlineReady: 'ऑनलाइन · लोकल कैश तैयार',
      offlineActive: 'ऑफ़लाइन मोड सक्रिय',
      offlineShort: 'ऑफ़लाइन',
    },
    home: {
      heroTitle: 'हर कार्य के लिए एक वर्कबेंच।',
      browseAll: 'सभी टूल देखें',
      searchPlaceholder: 'टूल, कार्य या सूत्र खोजें (जैसे "cm से inch", "PDF छोटा करें", "शब्द गिनती")',
      quickAccess: 'त्वरित पहुँच',
      viewAllTools: 'सभी देखें',
      favorites: 'पसंदीदा',
      manage: 'प्रबंधित करें',
      recent: 'हाल ही में उपयोग किए गए',
      popular: 'लोकप्रिय टूल',
      allSuites: 'सभी 95 सूट्स',
      browseBySuite: 'सूट के अनुसार देखें',
      tracker: 'कार्यान्वयन ट्रैकर',
      privacyBackup: 'गोपनीयता और बैकअप',
    },
    settingsTitle: 'सेटिंग्स, बैकअप और सिस्टम',
    settingsSubtitle: 'थीम, एक्सेसिबिलिटी, एन्क्रिप्टेड लोकल बैकअप और IndexedDB जांच प्रबंधित करें।',
  },
};

export function getUiStrings(lang: AppSettings['language']): UiStrings {
  return STRINGS[lang] || STRINGS.en;
}
