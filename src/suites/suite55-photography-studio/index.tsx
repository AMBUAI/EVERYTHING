import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch14PhotoPartA} from '../suite05-image/batch14PhotoPartA';
import {renderBatch14PhotoPartB} from '../suite05-image/batch14PhotoPartB';

const SUITE_KEYS = new Set([
  'b14-1376', 'b14-1377', 'b14-1378', 'b14-1379', 'b14-1380',
  'b14-1381', 'b14-1382', 'b14-1383', 'b14-1384', 'b14-1385',
  'b14-1386', 'b14-1387', 'b14-1388', 'b14-1390', 'b14-1391',
  'b14-1392', 'b14-1393', 'b14-1394', 'b14-1395', 'b14-1396',
  'b14-1397', 'b14-1398', 'b14-1399', 'b14-1400',
]);

export default function Suite55PhotographyStudio(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch14PhotoPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch14PhotoPartB(props);
  if (b) return <>{b}</>;
  return null;
}
