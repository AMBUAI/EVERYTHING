import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch15HospitalityPartA} from '../suite27-business/batch15HospitalityPartA';
import {renderBatch15HospitalityPartB} from '../suite27-business/batch15HospitalityPartB';

const SUITE_KEYS = new Set([
  'b15-1476', 'b15-1477', 'b15-1478', 'b15-1479', 'b15-1480',
  'b15-1481', 'b15-1482', 'b15-1483', 'b15-1484', 'b15-1485',
  'b15-1486', 'b15-1487', 'b15-1488', 'b15-1489', 'b15-1490',
  'b15-1491', 'b15-1492', 'b15-1493', 'b15-1494', 'b15-1495',
  'b15-1496', 'b15-1497', 'b15-1498', 'b15-1499', 'b15-1500',
]);

export default function Suite59HospitalityRestaurant(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch15HospitalityPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch15HospitalityPartB(props);
  if (b) return <>{b}</>;
  return null;
}
