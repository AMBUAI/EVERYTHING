import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch15BankingPartA} from '../suite11-finance/batch15BankingPartA';
import {renderBatch15BankingPartB} from '../suite11-finance/batch15BankingPartB';

const SUITE_KEYS = new Set([
  'b15-1426', 'b15-1427', 'b15-1428', 'b15-1429', 'b15-1430',
  'b15-1431', 'b15-1432', 'b15-1433', 'b15-1434', 'b15-1435',
  'b15-1436', 'b15-1437', 'b15-1438', 'b15-1439', 'b15-1440',
  'b15-1441', 'b15-1442', 'b15-1443', 'b15-1444', 'b15-1445',
  'b15-1446', 'b15-1447', 'b15-1448', 'b15-1449', 'b15-1450',
]);

export default function Suite57BankingAdmin(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch15BankingPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch15BankingPartB(props);
  if (b) return <>{b}</>;
  return null;
}
