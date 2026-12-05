import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch17EnergyPartA} from './batch17EnergyPartA';
import {renderBatch17EnergyPartB} from './batch17EnergyPartB';

const SUITE_KEYS = new Set([
  'b17-1626', 'b17-1627', 'b17-1628', 'b17-1629', 'b17-1630',
  'b17-1631', 'b17-1632', 'b17-1633', 'b17-1634', 'b17-1635',
  'b17-1636', 'b17-1637', 'b17-1638', 'b17-1639', 'b17-1640',
  'b17-1641', 'b17-1642', 'b17-1643', 'b17-1644', 'b17-1645',
  'b17-1646', 'b17-1647', 'b17-1648', 'b17-1649', 'b17-1650',
]);

export default function Suite65EnergyUtility(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch17EnergyPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch17EnergyPartB(props);
  if (b) return <>{b}</>;
  return null;
}
