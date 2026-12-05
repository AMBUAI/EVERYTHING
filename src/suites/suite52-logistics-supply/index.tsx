import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch14LogisticsPartA} from '../suite27-business/batch14LogisticsPartA';
import {renderBatch14LogisticsPartB} from '../suite27-business/batch14LogisticsPartB';

const SUITE_KEYS = new Set([
  'b14-1301', 'b14-1302', 'b14-1303', 'b14-1304', 'b14-1305',
  'b14-1306', 'b14-1307', 'b14-1308', 'b14-1309', 'b14-1310',
  'b14-1311', 'b14-1312', 'b14-1313', 'b14-1314', 'b14-1315',
  'b14-1316', 'b14-1317', 'b14-1318', 'b14-1319', 'b14-1320',
  'b14-1321', 'b14-1322', 'b14-1323', 'b14-1324', 'b14-1325',
]);

export default function Suite52LogisticsSupply(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch14LogisticsPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch14LogisticsPartB(props);
  if (b) return <>{b}</>;
  return null;
}
