import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch09NetPartA} from '../suite14-network/batch09NetPartA';
import {renderBatch09NetPartB} from '../suite14-network/batch09NetPartB';

const SUITE_KEYS = new Set([
  'b9-851', 'b9-852', 'b9-853', 'b9-854', 'b9-855',
  'b9-856', 'b9-857', 'b9-858', 'b9-859', 'b9-860',
  'b9-861', 'b9-862', 'b9-863', 'b9-864', 'b9-865',
  'b9-866', 'b9-867', 'b9-868', 'b9-869', 'b9-870',
  'b9-871', 'b9-872', 'b9-873', 'b9-874', 'b9-875',
]);

export default function Suite34InternetNetwork(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch09NetPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch09NetPartB(props);
  if (b) return <>{b}</>;
  return null;
}
