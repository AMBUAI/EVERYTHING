import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch12OutdoorPartA} from '../suite18-travel/batch12OutdoorPartA';
import {renderBatch12OutdoorPartB} from '../suite18-travel/batch12OutdoorPartB';

const SUITE_KEYS = new Set([
  'b12-1126', 'b12-1127', 'b12-1128', 'b12-1129', 'b12-1130',
  'b12-1131', 'b12-1132', 'b12-1133', 'b12-1134', 'b12-1135',
  'b12-1136', 'b12-1137', 'b12-1138', 'b12-1139', 'b12-1140',
  'b12-1141', 'b12-1142', 'b12-1143', 'b12-1144', 'b12-1145',
  'b12-1146', 'b12-1147', 'b12-1148', 'b12-1149', 'b12-1150',
]);

export default function Suite45OutdoorCamping(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch12OutdoorPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch12OutdoorPartB(props);
  if (b) return <>{b}</>;
  return null;
}
