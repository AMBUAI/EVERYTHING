import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch09EventsPartA} from '../suite20-productivity/batch09EventsPartA';
import {renderBatch09EventsPartB} from '../suite20-productivity/batch09EventsPartB';

const SUITE_KEYS = new Set([
  'b9-876', 'b9-877', 'b9-878', 'b9-879', 'b9-880',
  'b9-881', 'b9-882', 'b9-883', 'b9-884', 'b9-885',
  'b9-886', 'b9-887', 'b9-888', 'b9-889', 'b9-890',
  'b9-891', 'b9-892', 'b9-893', 'b9-894', 'b9-895',
  'b9-896', 'b9-897', 'b9-898', 'b9-899', 'b9-900',
]);

export default function Suite35EventsAdmin(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch09EventsPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch09EventsPartB(props);
  if (b) return <>{b}</>;
  return null;
}
