import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch18ConstructionPartA} from './batch18ConstructionPartA';
import {renderBatch18ConstructionPartB} from './batch18ConstructionPartB';

const SUITE_KEYS = new Set([
  'b18-1701', 'b18-1702', 'b18-1703', 'b18-1704', 'b18-1705',
  'b18-1706', 'b18-1707', 'b18-1708', 'b18-1709', 'b18-1710',
  'b18-1711', 'b18-1712', 'b18-1713', 'b18-1714', 'b18-1715',
  'b18-1716', 'b18-1717', 'b18-1718', 'b18-1719', 'b18-1720',
  'b18-1721', 'b18-1722', 'b18-1723', 'b18-1724', 'b18-1725',
]);

export default function Suite68ConstructionCivil(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch18ConstructionPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch18ConstructionPartB(props);
  if (b) return <>{b}</>;
  return null;
}
