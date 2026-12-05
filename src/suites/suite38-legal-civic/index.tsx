import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch10LegalPartA} from '../suite27-business/batch10LegalPartA';
import {renderBatch10LegalPartB} from '../suite27-business/batch10LegalPartB';

const SUITE_KEYS = new Set([
  'b10-951', 'b10-952', 'b10-953', 'b10-954', 'b10-955',
  'b10-956', 'b10-957', 'b10-958', 'b10-959', 'b10-960',
  'b10-961', 'b10-962', 'b10-963', 'b10-964', 'b10-965',
  'b10-966', 'b10-967', 'b10-968', 'b10-969', 'b10-970',
  'b10-971', 'b10-972', 'b10-973', 'b10-974', 'b10-975',
]);

export default function Suite38LegalCivic(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch10LegalPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch10LegalPartB(props);
  if (b) return <>{b}</>;
  return null;
}
