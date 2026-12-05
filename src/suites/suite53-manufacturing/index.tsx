import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch14MfgPartA} from '../suite23-engineering/batch14MfgPartA';
import {renderBatch14MfgPartB} from '../suite23-engineering/batch14MfgPartB';

const SUITE_KEYS = new Set([
  'b14-1326', 'b14-1327', 'b14-1328', 'b14-1329', 'b14-1330',
  'b14-1331', 'b14-1332', 'b14-1333', 'b14-1334', 'b14-1335',
  'b14-1336', 'b14-1337', 'b14-1338', 'b14-1339', 'b14-1340',
  'b14-1341', 'b14-1342', 'b14-1343', 'b14-1344', 'b14-1345',
  'b14-1346', 'b14-1347', 'b14-1348', 'b14-1349', 'b14-1350',
]);

export default function Suite53Manufacturing(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch14MfgPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch14MfgPartB(props);
  if (b) return <>{b}</>;
  return null;
}
