import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch11LangPartA} from '../suite03-text/batch11LangPartA';
import {renderBatch11LangPartB} from '../suite03-text/batch11LangPartB';

const SUITE_KEYS = new Set([
  'b11-1026', 'b11-1027', 'b11-1028', 'b11-1029', 'b11-1030',
  'b11-1031', 'b11-1032', 'b11-1033', 'b11-1034', 'b11-1035',
  'b11-1036', 'b11-1037', 'b11-1038', 'b11-1039', 'b11-1040',
  'b11-1041', 'b11-1042', 'b11-1043', 'b11-1044', 'b11-1045',
  'b11-1046', 'b11-1047', 'b11-1048', 'b11-1049', 'b11-1050',
]);

export default function Suite41TranslationLanguage(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch11LangPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch11LangPartB(props);
  if (b) return <>{b}</>;
  return null;
}
