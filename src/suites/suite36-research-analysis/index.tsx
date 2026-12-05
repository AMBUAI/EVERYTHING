import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch10ResearchPartA} from '../suite15-files/batch10ResearchPartA';
import {renderBatch10ResearchPartB} from '../suite15-files/batch10ResearchPartB';

const SUITE_KEYS = new Set([
  'b10-901', 'b10-902', 'b10-903', 'b10-904', 'b10-905',
  'b10-906', 'b10-907', 'b10-908', 'b10-909', 'b10-910',
  'b10-911', 'b10-912', 'b10-913', 'b10-914', 'b10-915',
  'b10-916', 'b10-917', 'b10-918', 'b10-919', 'b10-920',
  'b10-921', 'b10-922', 'b10-923', 'b10-924', 'b10-925',
]);

export default function Suite36ResearchAnalysis(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch10ResearchPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch10ResearchPartB(props);
  if (b) return <>{b}</>;
  return null;
}
