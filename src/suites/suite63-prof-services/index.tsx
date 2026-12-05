import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch16ProfServicesPartA} from './batch16ProfServicesPartA';
import {renderBatch16ProfServicesPartB} from './batch16ProfServicesPartB';

const SUITE_KEYS = new Set([
  'b16-1576', 'b16-1577', 'b16-1578', 'b16-1579', 'b16-1580',
  'b16-1581', 'b16-1582', 'b16-1583', 'b16-1584', 'b16-1585',
  'b16-1586', 'b16-1587', 'b16-1588', 'b16-1589', 'b16-1590',
  'b16-1591', 'b16-1592', 'b16-1593', 'b16-1594', 'b16-1595',
  'b16-1596', 'b16-1597', 'b16-1598', 'b16-1599', 'b16-1600',
]);

export default function Suite63ProfServices(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch16ProfServicesPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch16ProfServicesPartB(props);
  if (b) return <>{b}</>;
  return null;
}
