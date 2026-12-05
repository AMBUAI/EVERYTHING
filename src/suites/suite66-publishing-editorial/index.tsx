import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch17PublishingPartA} from './batch17PublishingPartA';
import {renderBatch17PublishingPartB} from './batch17PublishingPartB';

const SUITE_KEYS = new Set([
  'b17-1651', 'b17-1652', 'b17-1653', 'b17-1654', 'b17-1655',
  'b17-1656', 'b17-1657', 'b17-1658', 'b17-1659', 'b17-1660',
  'b17-1661', 'b17-1662', 'b17-1663', 'b17-1664', 'b17-1665',
  'b17-1666', 'b17-1667', 'b17-1668', 'b17-1669', 'b17-1670',
  'b17-1671', 'b17-1672', 'b17-1673', 'b17-1674', 'b17-1675',
]);

export default function Suite66PublishingEditorial(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch17PublishingPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch17PublishingPartB(props);
  if (b) return <>{b}</>;
  return null;
}
