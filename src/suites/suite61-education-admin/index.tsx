import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch16EduAdminPartA} from './batch16EduAdminPartA';
import {renderBatch16EduAdminPartB} from './batch16EduAdminPartB';

const SUITE_KEYS = new Set([
  'b16-1526', 'b16-1527', 'b16-1528', 'b16-1529', 'b16-1530',
  'b16-1531', 'b16-1532', 'b16-1533', 'b16-1534', 'b16-1535',
  'b16-1536', 'b16-1537', 'b16-1538', 'b16-1539', 'b16-1540',
  'b16-1541', 'b16-1542', 'b16-1543', 'b16-1544', 'b16-1545',
  'b16-1546', 'b16-1547', 'b16-1548', 'b16-1549', 'b16-1550',
]);

export default function Suite61EducationAdmin(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch16EduAdminPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch16EduAdminPartB(props);
  if (b) return <>{b}</>;
  return null;
}
