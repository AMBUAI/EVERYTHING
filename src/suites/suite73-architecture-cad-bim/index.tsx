import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch19CadBimPartA} from './batch19CadBimPartA';
import {renderBatch19CadBimPartB} from './batch19CadBimPartB';

const SUITE_KEYS = new Set([
  'b19-1826', 'b19-1827', 'b19-1828', 'b19-1829', 'b19-1830',
  'b19-1831', 'b19-1832', 'b19-1833', 'b19-1834', 'b19-1835',
  'b19-1836', 'b19-1837', 'b19-1838', 'b19-1839', 'b19-1840',
  'b19-1841', 'b19-1842', 'b19-1843', 'b19-1844', 'b19-1845',
  'b19-1846', 'b19-1847', 'b19-1848', 'b19-1849', 'b19-1850',
]);

export default function Suite73ArchitectureCadBim(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch19CadBimPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch19CadBimPartB(props);
  if (b) return <>{b}</>;
  return null;
}
