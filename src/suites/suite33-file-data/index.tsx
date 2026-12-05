import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch09FilesPartA} from '../suite15-files/batch09FilesPartA';
import {renderBatch09FilesPartB} from '../suite15-files/batch09FilesPartB';

const SUITE_KEYS = new Set([
  'b9-826', 'b9-827', 'b9-828', 'b9-829', 'b9-830',
  'b9-831', 'b9-832', 'b9-833', 'b9-834', 'b9-835',
  'b9-836', 'b9-837', 'b9-838', 'b9-839', 'b9-840',
  'b9-841', 'b9-842', 'b9-843', 'b9-844', 'b9-845',
  'b9-846', 'b9-847', 'b9-848', 'b9-849', 'b9-850',
]);

export default function Suite33FileData(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch09FilesPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch09FilesPartB(props);
  if (b) return <>{b}</>;
  return null;
}
