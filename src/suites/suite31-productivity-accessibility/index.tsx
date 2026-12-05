import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch08ProdPartA} from '../suite20-productivity/batch08ProdPartA';
import {renderBatch08AccessPartA} from '../suite24-accessibility/batch08AccessPartA';

const SUITE_KEYS = new Set([
  'b8-776', 'b8-777', 'b8-778', 'b8-779', 'b8-780',
  'b8-781', 'b8-782', 'b8-783', 'b8-784', 'b8-785',
  'b8-786', 'b8-787', 'b8-788', 'b8-789', 'b8-790',
  'b8-791', 'b8-792', 'b8-793', 'b8-794', 'b8-795',
  'b8-796', 'b8-797', 'b8-798', 'b8-799', 'b8-800',
]);

export default function Suite31ProductivityAccessibility(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch08ProdPartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch08AccessPartA(props);
  if (b) return <>{b}</>;
  return null;
}
