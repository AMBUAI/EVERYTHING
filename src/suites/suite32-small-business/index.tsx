import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch09BizPartA} from '../suite27-business/batch09BizPartA';
import {renderBatch09BizPartB} from '../suite27-business/batch09BizPartB';

const SUITE_KEYS = new Set([
  'b9-801', 'b9-802', 'b9-803', 'b9-804', 'b9-805',
  'b9-806', 'b9-807', 'b9-808', 'b9-809', 'b9-810',
  'b9-811', 'b9-812', 'b9-813', 'b9-814', 'b9-815',
  'b9-816', 'b9-817', 'b9-818', 'b9-819', 'b9-820',
  'b9-821', 'b9-822', 'b9-823', 'b9-824', 'b9-825',
]);

export default function Suite32SmallBusiness(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch09BizPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch09BizPartB(props);
  if (b) return <>{b}</>;
  return null;
}
