import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch23FieldPartA} from './batch23FieldPartA';
import {renderBatch23FieldPartB} from './batch23FieldPartB';

const Suite88Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch23FieldPartA(props) ||
    renderBatch23FieldPartB(props) || (
      <div className="text-xs text-slate-500">Field Service & Repair Management tool unavailable.</div>
    )
  );
};

export default Suite88Module;
