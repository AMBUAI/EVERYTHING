import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch13GisPartA} from '../suite18-travel/batch13GisPartA';
import {renderBatch13GisPartB} from '../suite18-travel/batch13GisPartB';

const SUITE_KEYS = new Set([
  'b13-1226', 'b13-1227', 'b13-1228', 'b13-1229', 'b13-1230',
  'b13-1231', 'b13-1232', 'b13-1233', 'b13-1234', 'b13-1235',
  'b13-1236', 'b13-1237', 'b13-1238', 'b13-1239', 'b13-1240',
  'b13-1241', 'b13-1242', 'b13-1243', 'b13-1244', 'b13-1245',
  'b13-1246', 'b13-1248', 'b13-1249', 'b13-1250',
]);

export default function Suite49MappingGis(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch13GisPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch13GisPartB(props);
  if (b) return <>{b}</>;
  return null;
}
