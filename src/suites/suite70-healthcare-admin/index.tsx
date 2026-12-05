import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch18ClinicPartA} from './batch18ClinicPartA';
import {renderBatch18ClinicPartB} from './batch18ClinicPartB';

const SUITE_KEYS = new Set([
  'b18-1751', 'b18-1752', 'b18-1753', 'b18-1754', 'b18-1755',
  'b18-1756', 'b18-1757', 'b18-1758', 'b18-1759', 'b18-1760',
  'b18-1761', 'b18-1762', 'b18-1763', 'b18-1764', 'b18-1765',
  'b18-1766', 'b18-1767', 'b18-1768', 'b18-1769', 'b18-1770',
  'b18-1771', 'b18-1772', 'b18-1773', 'b18-1774', 'b18-1775',
]);

export default function Suite70HealthcareAdmin(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch18ClinicPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch18ClinicPartB(props);
  if (b) return <>{b}</>;
  return null;
}
