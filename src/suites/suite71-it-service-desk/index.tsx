import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch18ItDeskPartA} from './batch18ItDeskPartA';
import {renderBatch18ItDeskPartB} from './batch18ItDeskPartB';

const SUITE_KEYS = new Set([
  'b18-1776', 'b18-1777', 'b18-1778', 'b18-1779', 'b18-1780',
  'b18-1781', 'b18-1782', 'b18-1783', 'b18-1784', 'b18-1785',
  'b18-1786', 'b18-1787', 'b18-1788', 'b18-1789', 'b18-1790',
  'b18-1791', 'b18-1792', 'b18-1793', 'b18-1794', 'b18-1795',
  'b18-1796', 'b18-1797', 'b18-1798', 'b18-1799', 'b18-1800',
]);

export default function Suite71ItServiceDesk(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch18ItDeskPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch18ItDeskPartB(props);
  if (b) return <>{b}</>;
  return null;
}
