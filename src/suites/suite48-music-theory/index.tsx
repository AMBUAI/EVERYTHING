import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch13MusicPartA} from '../suite06-audio/batch13MusicPartA';
import {renderBatch13MusicPartB} from '../suite06-audio/batch13MusicPartB';

const SUITE_KEYS = new Set([
  'b13-1201', 'b13-1202', 'b13-1203', 'b13-1204', 'b13-1205',
  'b13-1206', 'b13-1207', 'b13-1208', 'b13-1209', 'b13-1210',
  'b13-1211', 'b13-1212', 'b13-1213', 'b13-1214', 'b13-1215',
  'b13-1216', 'b13-1217', 'b13-1218', 'b13-1219', 'b13-1220',
  'b13-1221', 'b13-1222', 'b13-1223', 'b13-1224', 'b13-1225',
]);

export default function Suite48MusicTheory(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch13MusicPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch13MusicPartB(props);
  if (b) return <>{b}</>;
  return null;
}
