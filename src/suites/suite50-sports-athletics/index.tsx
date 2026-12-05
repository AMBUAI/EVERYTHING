import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch13SportsPartA} from '../suite17-health/batch13SportsPartA';
import {renderBatch13SportsPartB} from '../suite17-health/batch13SportsPartB';

const SUITE_KEYS = new Set([
  'b13-1251', 'b13-1252', 'b13-1253', 'b13-1254', 'b13-1255',
  'b13-1256', 'b13-1257', 'b13-1258', 'b13-1259', 'b13-1260',
  'b13-1261', 'b13-1262', 'b13-1263', 'b13-1264', 'b13-1265',
  'b13-1267', 'b13-1268', 'b13-1269', 'b13-1270', 'b13-1271',
  'b13-1272', 'b13-1273', 'b13-1274', 'b13-1275',
]);

export default function Suite50SportsAthletics(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch13SportsPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch13SportsPartB(props);
  if (b) return <>{b}</>;
  return null;
}
