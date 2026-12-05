import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch16PropertyPartA} from './batch16PropertyPartA';
import {renderBatch16PropertyPartB} from './batch16PropertyPartB';

const SUITE_KEYS = new Set([
  'b16-1551', 'b16-1552', 'b16-1553', 'b16-1554', 'b16-1555',
  'b16-1556', 'b16-1557', 'b16-1558', 'b16-1559', 'b16-1560',
  'b16-1561', 'b16-1562', 'b16-1563', 'b16-1564', 'b16-1565',
  'b16-1566', 'b16-1567', 'b16-1568', 'b16-1569', 'b16-1570',
  'b16-1571', 'b16-1572', 'b16-1573', 'b16-1574', 'b16-1575',
]);

export default function Suite62PropertyFacility(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch16PropertyPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch16PropertyPartB(props);
  if (b) return <>{b}</>;
  return null;
}
