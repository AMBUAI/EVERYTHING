import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch15InsurancePartA} from '../suite27-business/batch15InsurancePartA';
import {renderBatch15InsurancePartB} from '../suite27-business/batch15InsurancePartB';

const SUITE_KEYS = new Set([
  'b15-1401', 'b15-1402', 'b15-1403', 'b15-1404', 'b15-1405',
  'b15-1406', 'b15-1407', 'b15-1408', 'b15-1409', 'b15-1410',
  'b15-1411', 'b15-1412', 'b15-1413', 'b15-1414', 'b15-1415',
  'b15-1416', 'b15-1417', 'b15-1418', 'b15-1419', 'b15-1420',
  'b15-1421', 'b15-1422', 'b15-1423', 'b15-1424', 'b15-1425',
]);

export default function Suite56InsuranceRisk(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch15InsurancePartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch15InsurancePartB(props);
  if (b) return <>{b}</>;
  return null;
}
