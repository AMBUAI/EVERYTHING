import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch18AviationMaritimePartA} from './batch18AviationMaritimePartA';
import {renderBatch18AviationMaritimePartB} from './batch18AviationMaritimePartB';

const SUITE_KEYS = new Set([
  'b18-1726', 'b18-1727', 'b18-1728', 'b18-1729', 'b18-1730',
  'b18-1731', 'b18-1732', 'b18-1733', 'b18-1734', 'b18-1735',
  'b18-1736', 'b18-1737', 'b18-1738', 'b18-1739', 'b18-1740',
  'b18-1741', 'b18-1742', 'b18-1743', 'b18-1744', 'b18-1745',
  'b18-1746', 'b18-1747', 'b18-1748', 'b18-1749', 'b18-1750',
]);

export default function Suite69AviationMaritime(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch18AviationMaritimePartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch18AviationMaritimePartB(props);
  if (b) return <>{b}</>;
  return null;
}
