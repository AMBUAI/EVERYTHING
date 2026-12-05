import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch10DesignPartA} from '../suite04-pdf/batch10DesignPartA';
import {renderBatch10DesignPartB} from '../suite04-pdf/batch10DesignPartB';

const SUITE_KEYS = new Set([
  'b10-926', 'b10-927', 'b10-928', 'b10-929', 'b10-930',
  'b10-931', 'b10-932', 'b10-933', 'b10-934', 'b10-935',
  'b10-936', 'b10-937', 'b10-938', 'b10-939', 'b10-940',
  'b10-941', 'b10-942', 'b10-943', 'b10-944', 'b10-945',
  'b10-946', 'b10-947', 'b10-948', 'b10-949', 'b10-950',
]);

export default function Suite37DesignPublishing(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch10DesignPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch10DesignPartB(props);
  if (b) return <>{b}</>;
  return null;
}
