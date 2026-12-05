import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch11SafetyPartA} from '../suite21-contacts/batch11SafetyPartA';
import {renderBatch11SafetyPartB} from '../suite21-contacts/batch11SafetyPartB';

const SUITE_KEYS = new Set([
  'b11-1076', 'b11-1077', 'b11-1078', 'b11-1079', 'b11-1080',
  'b11-1081', 'b11-1082', 'b11-1083', 'b11-1084', 'b11-1085',
  'b11-1086', 'b11-1087', 'b11-1088', 'b11-1089', 'b11-1090',
  'b11-1091', 'b11-1092', 'b11-1093', 'b11-1094', 'b11-1095',
  'b11-1096', 'b11-1097', 'b11-1098', 'b11-1099', 'b11-1100',
]);

export default function Suite43EmergencySafety(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch11SafetyPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch11SafetyPartB(props);
  if (b) return <>{b}</>;
  return null;
}
