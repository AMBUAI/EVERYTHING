import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch15RetailPartA} from '../suite27-business/batch15RetailPartA';
import {renderBatch15RetailPartB} from '../suite27-business/batch15RetailPartB';

const SUITE_KEYS = new Set([
  'b15-1451', 'b15-1452', 'b15-1453', 'b15-1454', 'b15-1455',
  'b15-1456', 'b15-1457', 'b15-1458', 'b15-1459', 'b15-1460',
  'b15-1461', 'b15-1462', 'b15-1463', 'b15-1464', 'b15-1465',
  'b15-1466', 'b15-1467', 'b15-1468', 'b15-1469', 'b15-1470',
  'b15-1471', 'b15-1472', 'b15-1473', 'b15-1474', 'b15-1475',
]);

export default function Suite58RetailPos(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch15RetailPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch15RetailPartB(props);
  if (b) return <>{b}</>;
  return null;
}
