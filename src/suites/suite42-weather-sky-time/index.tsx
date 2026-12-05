import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch11SkyPartA} from '../suite25-environment/batch11SkyPartA';
import {renderBatch11SkyPartB} from '../suite25-environment/batch11SkyPartB';

const SUITE_KEYS = new Set([
  'b11-1051', 'b11-1052', 'b11-1053', 'b11-1054', 'b11-1055',
  'b11-1056', 'b11-1057', 'b11-1058', 'b11-1059', 'b11-1060',
  'b11-1061', 'b11-1062', 'b11-1063', 'b11-1064', 'b11-1065',
  'b11-1066', 'b11-1067', 'b11-1068', 'b11-1069', 'b11-1070',
  'b11-1071', 'b11-1072', 'b11-1073', 'b11-1074', 'b11-1075',
]);

export default function Suite42WeatherSkyTime(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch11SkyPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch11SkyPartB(props);
  if (b) return <>{b}</>;
  return null;
}
