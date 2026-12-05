import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch19EcommercePartA} from './batch19EcommercePartA';
import {renderBatch19EcommercePartB} from './batch19EcommercePartB';

const SUITE_KEYS = new Set([
  'b19-1801', 'b19-1802', 'b19-1803', 'b19-1804', 'b19-1805',
  'b19-1806', 'b19-1807', 'b19-1808', 'b19-1809', 'b19-1810',
  'b19-1811', 'b19-1812', 'b19-1813', 'b19-1814', 'b19-1815',
  'b19-1816', 'b19-1817', 'b19-1818', 'b19-1819', 'b19-1820',
  'b19-1821', 'b19-1822', 'b19-1823', 'b19-1824', 'b19-1825',
]);

export default function Suite72Ecommerce(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch19EcommercePartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch19EcommercePartB(props);
  if (b) return <>{b}</>;
  return null;
}
