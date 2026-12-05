import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch19LegalPartA} from './batch19LegalPartA';
import {renderBatch19LegalPartB} from './batch19LegalPartB';

const SUITE_KEYS = new Set([
  'b19-1851', 'b19-1852', 'b19-1853', 'b19-1854', 'b19-1855',
  'b19-1856', 'b19-1857', 'b19-1858', 'b19-1859', 'b19-1860',
  'b19-1861', 'b19-1862', 'b19-1863', 'b19-1864', 'b19-1865',
  'b19-1866', 'b19-1867', 'b19-1868', 'b19-1869', 'b19-1870',
  'b19-1871', 'b19-1872', 'b19-1873', 'b19-1874', 'b19-1875',
]);

export default function Suite74LegalPractice(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch19LegalPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch19LegalPartB(props);
  if (b) return <>{b}</>;
  return null;
}
