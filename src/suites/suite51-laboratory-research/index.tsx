import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch13LabPartA} from '../suite23-engineering/batch13LabPartA';
import {renderBatch13LabPartB} from '../suite23-engineering/batch13LabPartB';

const SUITE_KEYS = new Set([
  'b13-1276', 'b13-1277', 'b13-1278', 'b13-1280', 'b13-1281',
  'b13-1282', 'b13-1283', 'b13-1284', 'b13-1285', 'b13-1286',
  'b13-1287', 'b13-1288', 'b13-1289', 'b13-1290', 'b13-1291',
  'b13-1292', 'b13-1293', 'b13-1294', 'b13-1295', 'b13-1296',
  'b13-1297', 'b13-1298', 'b13-1299', 'b13-1300',
]);

export default function Suite51LaboratoryResearch(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch13LabPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch13LabPartB(props);
  if (b) return <>{b}</>;
  return null;
}
