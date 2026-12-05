import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch16TelecomPartA} from './batch16TelecomPartA';
import {renderBatch16TelecomPartB} from './batch16TelecomPartB';

const SUITE_KEYS = new Set([
  'b16-1501', 'b16-1502', 'b16-1503', 'b16-1504', 'b16-1505',
  'b16-1506', 'b16-1507', 'b16-1508', 'b16-1509', 'b16-1510',
  'b16-1511', 'b16-1512', 'b16-1513', 'b16-1514', 'b16-1515',
  'b16-1516', 'b16-1517', 'b16-1518', 'b16-1519', 'b16-1520',
  'b16-1521', 'b16-1522', 'b16-1523', 'b16-1524', 'b16-1525',
]);

export default function Suite60TelecomRadio(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch16TelecomPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch16TelecomPartB(props);
  if (b) return <>{b}</>;
  return null;
}
