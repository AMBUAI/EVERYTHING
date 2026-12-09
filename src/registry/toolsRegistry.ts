import type {ToolDefinition} from '../types/tool';
import {SUITES} from './suites';
import {TOOLS_BATCH_01_EXTRAS} from './toolsBatch01Extras';
import {TOOLS_BATCH_02} from './toolsBatch02';
import {TOOLS_BATCH_03} from './toolsBatch03';
import {TOOLS_BATCH_04} from './toolsBatch04';
import {TOOLS_BATCH_05} from './toolsBatch05';
import {TOOLS_BATCH_06} from './toolsBatch06';
import {TOOLS_BATCH_07} from './toolsBatch07';
import {TOOLS_BATCH_08} from './toolsBatch08';
import {TOOLS_BATCH_09} from './toolsBatch09';
import {TOOLS_BATCH_10} from './toolsBatch10';
import {TOOLS_BATCH_11} from './toolsBatch11';
import {TOOLS_BATCH_12} from './toolsBatch12';
import {TOOLS_BATCH_13} from './toolsBatch13';
import {TOOLS_BATCH_14} from './toolsBatch14';
import {TOOLS_BATCH_15} from './toolsBatch15';
import {TOOLS_BATCH_16} from './toolsBatch16';
import {TOOLS_BATCH_17} from './toolsBatch17';
import {TOOLS_BATCH_18} from './toolsBatch18';
import {TOOLS_BATCH_19} from './toolsBatch19';
import {TOOLS_BATCH_20} from './toolsBatch20';
import {TOOLS_BATCH_21} from './toolsBatch21';
import {TOOLS_BATCH_22} from './toolsBatch22';
import {TOOLS_BATCH_23} from './toolsBatch23';
import {TOOLS_BATCH_24} from './toolsBatch24';
import {TOOLS_BATCH_25} from './toolsBatch25';
import {TOOLS_BATCH_26} from './toolsBatch26';
import {TOOLS_BATCH_27} from './toolsBatch27';
import {TOOLS_PART_1} from './toolsPart1';
import {TOOLS_PART_2} from './toolsPart2';
import {TOOLS_PART_3} from './toolsPart3';

export const ALL_TOOLS: ToolDefinition[] = [
  ...TOOLS_PART_1,
  ...TOOLS_BATCH_01_EXTRAS,
  ...TOOLS_BATCH_02,
  ...TOOLS_BATCH_03,
  ...TOOLS_BATCH_04,
  ...TOOLS_BATCH_05,
  ...TOOLS_BATCH_06,
  ...TOOLS_BATCH_07,
  ...TOOLS_BATCH_08,
  ...TOOLS_BATCH_09,
  ...TOOLS_BATCH_10,
  ...TOOLS_BATCH_11,
  ...TOOLS_BATCH_12,
  ...TOOLS_BATCH_13,
  ...TOOLS_BATCH_14,
  ...TOOLS_BATCH_15,
  ...TOOLS_BATCH_16,
  ...TOOLS_BATCH_17,
  ...TOOLS_BATCH_18,
  ...TOOLS_BATCH_19,
  ...TOOLS_BATCH_20,
  ...TOOLS_BATCH_21,
  ...TOOLS_BATCH_22,
  ...TOOLS_BATCH_23,
  ...TOOLS_BATCH_24,
  ...TOOLS_BATCH_25,
  ...TOOLS_BATCH_26,
  ...TOOLS_BATCH_27,
  ...TOOLS_PART_2,
  ...TOOLS_PART_3,
];

const TOOL_BY_ID = new Map<string, ToolDefinition>(ALL_TOOLS.map((t) => [t.id, t]));

export function getToolById(id: string): ToolDefinition | undefined {
  return TOOL_BY_ID.get(id);
}

export function getToolsBySuite(suiteId: string): ToolDefinition[] {
  return ALL_TOOLS.filter((t) => t.suiteId === suiteId).sort((a, b) => {
    const ba = a.batchNumber ? Number(a.batchNumber) : 9999;
    const bb = b.batchNumber ? Number(b.batchNumber) : 9999;
    return ba - bb;
  });
}

export function getBatchTools(batchId: string): ToolDefinition[] {
  return ALL_TOOLS.filter((t) => t.batchId === batchId).sort((a, b) => Number(a.batchNumber || 0) - Number(b.batchNumber || 0));
}

export function getSuiteById(suiteId: string) {
  return SUITES.find((s) => s.id === suiteId);
}

export function getPopularTools(): ToolDefinition[] {
  return ALL_TOOLS.filter((t) => t.popular);
}

export function getImplementationSummary() {
  const counts = {
    total: ALL_TOOLS.length,
    implemented: 0,
    tested: 0,
    inProgress: 0,
    onlineDependent: 0,
    deviceDependent: 0,
    deferred: 0,
    unsupported: 0,
  };

  for (const t of ALL_TOOLS) {
    if (t.status === 'Tested') {
      counts.tested++;
      counts.implemented++;
    } else if (t.status === 'Implemented') {
      counts.implemented++;
    } else if (t.status === 'In Progress') {
      counts.inProgress++;
    } else if (t.status === 'Deferred') {
      counts.deferred++;
    } else if (t.status === 'Unsupported') {
      counts.unsupported++;
    }

    if (t.availability === 'ONLINE_REQUIRED' || t.availability === 'HYBRID') {
      counts.onlineDependent++;
    }
    if (t.availability === 'DEVICE_DEPENDENT' || t.availability === 'NATIVE_ANDROID_REQUIRED') {
      counts.deviceDependent++;
    }
  }

  return counts;
}
