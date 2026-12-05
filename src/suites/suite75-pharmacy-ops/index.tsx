import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch19PharmacyPartA} from './batch19PharmacyPartA';
import {renderBatch19PharmacyPartB} from './batch19PharmacyPartB';

const SUITE_KEYS = new Set([
  'b19-1876', 'b19-1877', 'b19-1878', 'b19-1879', 'b19-1880',
  'b19-1881', 'b19-1882', 'b19-1883', 'b19-1884', 'b19-1885',
  'b19-1886', 'b19-1887', 'b19-1888', 'b19-1889', 'b19-1890',
  'b19-1891', 'b19-1892', 'b19-1893', 'b19-1894', 'b19-1895',
  'b19-1896', 'b19-1897', 'b19-1898', 'b19-1899', 'b19-1900',
]);

export default function Suite75PharmacyOps(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch19PharmacyPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch19PharmacyPartB(props);
  if (b) return <>{b}</>;
  return null;
}
