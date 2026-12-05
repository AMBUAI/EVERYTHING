import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch10DevicePartA} from '../suite13-device/batch10DevicePartA';
import {renderBatch10DevicePartB} from '../suite13-device/batch10DevicePartB';

const SUITE_KEYS = new Set([
  'b10-976', 'b10-977', 'b10-978', 'b10-979', 'b10-980',
  'b10-981', 'b10-982', 'b10-983', 'b10-984', 'b10-985',
  'b10-986', 'b10-987', 'b10-988', 'b10-989', 'b10-990',
  'b10-991', 'b10-992', 'b10-993', 'b10-994', 'b10-995',
  'b10-996', 'b10-997', 'b10-998', 'b10-999', 'b10-1000',
]);

export default function Suite39DeviceBrowser(props: ToolComponentProps): React.ReactElement | null {
  if (!SUITE_KEYS.has(props.tool.componentKey)) return null;
  const a = renderBatch10DevicePartA(props);
  if (a) return <>{a}</>;
  const b = renderBatch10DevicePartB(props);
  if (b) return <>{b}</>;
  return null;
}
