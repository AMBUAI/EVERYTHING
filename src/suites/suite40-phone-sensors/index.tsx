import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch11PhonePartA} from '../suite13-device/batch11PhonePartA';
import {renderBatch11PhonePartB} from '../suite13-device/batch11PhonePartB';

const SUITE_KEYS = new Set([
  'b11-1001', 'b11-1002', 'b11-1003', 'b11-1004', 'b11-1005',
  'b11-1006', 'b11-1007', 'b11-1008', 'b11-1009', 'b11-1010',
  'b11-1011', 'b11-1012', 'b11-1013', 'b11-1014', 'b11-1015',
  'b11-1016', 'b11-1017', 'b11-1018', 'b11-1019', 'b11-1020',
  'b11-1021', 'b11-1022', 'b11-1023', 'b11-1024', 'b11-1025',
]);

export default function Suite40PhoneSensors(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch11PhonePartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch11PhonePartB(props);
  if (b) return <>{b}</>;
  return null;
}
