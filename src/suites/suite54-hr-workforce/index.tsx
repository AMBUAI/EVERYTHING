import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch14HrPartA} from '../suite27-business/batch14HrPartA';
import {renderBatch14HrPartB} from '../suite27-business/batch14HrPartB';

const SUITE_KEYS = new Set([
  'b14-1351', 'b14-1352', 'b14-1353', 'b14-1354', 'b14-1355',
  'b14-1356', 'b14-1357', 'b14-1358', 'b14-1359', 'b14-1360',
  'b14-1361', 'b14-1362', 'b14-1363', 'b14-1364', 'b14-1365',
  'b14-1366', 'b14-1367', 'b14-1368', 'b14-1369', 'b14-1370',
  'b14-1371', 'b14-1372', 'b14-1373', 'b14-1374', 'b14-1375',
]);

export default function Suite54HrWorkforce(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch14HrPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch14HrPartB(props);
  if (b) return <>{b}</>;
  return null;
}
