import type {ToolDefinition} from '../types/tool';
import {ALL_TOOLS} from './toolsRegistry';

export type ToolFilterMode = 'all' | 'offline' | 'online' | 'device' | 'favorites';

export interface SearchOptions {
  query: string;
  filterMode?: ToolFilterMode;
  suiteId?: string;
  favorites?: string[];
}

export function searchTools({
  query,
  filterMode = 'all',
  suiteId,
  favorites = [],
}: SearchOptions): ToolDefinition[] {
  const q = query.trim().toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  const favSet = new Set(favorites);

  let pool = ALL_TOOLS;

  if (suiteId && suiteId !== 'all') {
    pool = pool.filter((t) => t.suiteId === suiteId);
  }

  if (filterMode === 'offline') {
    pool = pool.filter((t) => t.availability === 'OFFLINE' || t.availability === 'HYBRID');
  } else if (filterMode === 'online') {
    pool = pool.filter((t) => t.availability === 'ONLINE_REQUIRED' || t.availability === 'HYBRID');
  } else if (filterMode === 'device') {
    pool = pool.filter(
      (t) => t.availability === 'DEVICE_DEPENDENT' || t.availability === 'NATIVE_ANDROID_REQUIRED'
    );
  } else if (filterMode === 'favorites') {
    pool = pool.filter((t) => favSet.has(t.id));
  }

  if (!tokens.length) {
    return pool;
  }

  const scored: Array<{tool: ToolDefinition; score: number}> = [];

  for (const tool of pool) {
    const name = tool.name.toLowerCase();
    const id = tool.id.toLowerCase();
    const batch = (tool.batchNumber || '').toLowerCase();
    const batchTag = batch ? `#${batch}` : '';
    const desc = tool.description.toLowerCase();
    const cat = tool.category.toLowerCase();
    const sub = tool.subcategory.toLowerCase();
    const keywords = tool.keywords.join(' ').toLowerCase();
    const synonyms = tool.synonyms.join(' ').toLowerCase();

    let score = 0;

    if (name === q || id === q || (batch && (q === batch || q === batchTag))) score += 120;
    else if (name.startsWith(q)) score += 80;
    else if (name.includes(q)) score += 60;

    if (synonyms.includes(q)) score += 90;
    if (keywords.includes(q)) score += 50;

    let allTokensMatched = true;
    for (const tok of tokens) {
      let tokScore = 0;
      if (batch && (batch === tok || batchTag === tok || batch.includes(tok))) tokScore += 30;
      if (id.includes(tok)) tokScore += 24;
      if (name.includes(tok)) tokScore += 24;
      if (synonyms.includes(tok)) tokScore += 22;
      if (keywords.includes(tok)) tokScore += 18;
      if (sub.includes(tok)) tokScore += 12;
      if (cat.includes(tok)) tokScore += 10;
      if (desc.includes(tok)) tokScore += 6;

      if (tokScore === 0) {
        allTokensMatched = false;
      } else {
        score += tokScore;
      }
    }

    if (allTokensMatched && score > 0) {
      scored.push({tool, score: score + (tool.popular ? 4 : 0)});
    } else if (score >= 40) {
      scored.push({tool, score});
    }
  }

  scored.sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name));
  return scored.map((s) => s.tool);
}
