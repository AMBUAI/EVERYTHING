import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch12PetPartA} from '../suite17-health/batch12PetPartA';
import {renderBatch12PetPartB} from '../suite17-health/batch12PetPartB';

const SUITE_KEYS = new Set([
  'b12-1101', 'b12-1102', 'b12-1103', 'b12-1104', 'b12-1105',
  'b12-1106', 'b12-1107', 'b12-1108', 'b12-1109', 'b12-1110',
  'b12-1111', 'b12-1112', 'b12-1113', 'b12-1114', 'b12-1115',
  'b12-1116', 'b12-1117', 'b12-1118', 'b12-1119', 'b12-1120',
  'b12-1121', 'b12-1122', 'b12-1123', 'b12-1124', 'b12-1125',
]);

export default function Suite44PetCare(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch12PetPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch12PetPartB(props);
  if (b) return <>{b}</>;
  return null;
}
