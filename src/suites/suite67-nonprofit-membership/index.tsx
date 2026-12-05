import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch17NonprofitPartA} from './batch17NonprofitPartA';
import {renderBatch17NonprofitPartB} from './batch17NonprofitPartB';

const SUITE_KEYS = new Set([
  'b17-1676', 'b17-1677', 'b17-1678', 'b17-1679', 'b17-1680',
  'b17-1681', 'b17-1682', 'b17-1683', 'b17-1684', 'b17-1685',
  'b17-1686', 'b17-1687', 'b17-1688', 'b17-1689', 'b17-1690',
  'b17-1691', 'b17-1692', 'b17-1693', 'b17-1694', 'b17-1695',
  'b17-1696', 'b17-1697', 'b17-1698', 'b17-1699', 'b17-1700',
]);

export default function Suite67NonprofitMembership(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch17NonprofitPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch17NonprofitPartB(props);
  if (b) return <>{b}</>;
  return null;
}
