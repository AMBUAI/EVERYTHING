import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch17FleetPartA} from './batch17FleetPartA';
import {renderBatch17FleetPartB} from './batch17FleetPartB';

const SUITE_KEYS = new Set([
  'b17-1601', 'b17-1602', 'b17-1603', 'b17-1604', 'b17-1605',
  'b17-1606', 'b17-1607', 'b17-1608', 'b17-1609', 'b17-1610',
  'b17-1611', 'b17-1612', 'b17-1613', 'b17-1614', 'b17-1615',
  'b17-1616', 'b17-1617', 'b17-1618', 'b17-1619', 'b17-1620',
  'b17-1621', 'b17-1622', 'b17-1623', 'b17-1624', 'b17-1625',
]);

export default function Suite64FleetTransport(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch17FleetPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch17FleetPartB(props);
  if (b) return <>{b}</>;
  return null;
}
