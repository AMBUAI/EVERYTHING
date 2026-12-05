import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch12CraftPartA} from '../suite19-shopping/batch12CraftPartA';
import {renderBatch12CraftPartB} from '../suite19-shopping/batch12CraftPartB';

const SUITE_KEYS = new Set([
  'b12-1151', 'b12-1152', 'b12-1153', 'b12-1154', 'b12-1155',
  'b12-1156', 'b12-1157', 'b12-1158', 'b12-1159', 'b12-1160',
  'b12-1161', 'b12-1162', 'b12-1163', 'b12-1164', 'b12-1165',
  'b12-1166', 'b12-1167', 'b12-1168', 'b12-1169', 'b12-1170',
  'b12-1171', 'b12-1172', 'b12-1173', 'b12-1174', 'b12-1175',
]);

export default function Suite46CraftingDiy(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch12CraftPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch12CraftPartB(props);
  if (b) return <>{b}</>;
  return null;
}
