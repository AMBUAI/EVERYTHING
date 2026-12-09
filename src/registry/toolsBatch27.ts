import type {ToolDefinition} from '../types/tool';
import {makeTools} from './toolsPart1';

export const TOOLS_BATCH_27: ToolDefinition[] = makeTools([
  // =========================================================================
  // SUITE 97: KNOWLEDGE & LEGENDARY PERSONALITIES (2551)
  // =========================================================================
  [
    'b27-2551-legends',
    'LEGENDS',
    'suite-97',
    'Knowledge, History, People & Culture',
    'Universal Legends Encyclopedia',
    'Universal source-backed encyclopedia for discovering, searching, comparing, and studying verified historical and contemporary personalities across fields, countries, and eras.',
    'b27-2551',
    {
      batchNumber: '2551',
      batchId: 'batch-27',
      availability: 'HYBRID',
      dependencies: ['Local Verified Catalog (Offline)', 'Optional Wikipedia REST API'],
      popular: true,
      keywords: [
        'legends',
        'encyclopedia',
        'biography',
        'famous people',
        'historical figures',
        'world leaders',
        'cinema legends',
        'hollywood',
        'bollywood',
        'sandalwood',
        'tollywood',
        'kollywood',
        'sports legends',
        'cricket',
        'chess',
        'football',
        'olympics',
        'scientists',
        'space explorers',
        'inventors',
        'writers',
        'explorers',
        'timeline',
        'rivalries',
        'quiz',
      ],
      synonyms: [
        'universal legends encyclopedia',
        'biographies explorer',
        'notable personalities database',
      ],
    },
  ],
]);
