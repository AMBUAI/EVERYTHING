import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch12CollectiblesPartA} from '../suite26-games/batch12CollectiblesPartA';
import {renderBatch12CollectiblesPartB} from '../suite26-games/batch12CollectiblesPartB';

const SUITE_KEYS = new Set([
  'b12-1176', 'b12-1177', 'b12-1178', 'b12-1179', 'b12-1180',
  'b12-1181', 'b12-1182', 'b12-1183', 'b12-1184', 'b12-1185',
  'b12-1186', 'b12-1187', 'b12-1188', 'b12-1189', 'b12-1190',
  'b12-1191', 'b12-1192', 'b12-1193', 'b12-1194', 'b12-1195',
  'b12-1196', 'b12-1197', 'b12-1198', 'b12-1199', 'b12-1200',
]);

export default function Suite47Collectibles(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch12CollectiblesPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch12CollectiblesPartB(props);
  if (b) return <>{b}</>;
  return null;
}
