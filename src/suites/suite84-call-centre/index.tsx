import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch22CallCentrePartA} from './batch22CallCentrePartA';
import {renderBatch22CallCentrePartB} from './batch22CallCentrePartB';

const Suite84Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch22CallCentrePartA(props) ||
    renderBatch22CallCentrePartB(props) || (
      <div className="text-xs text-slate-500">Call Centre & Customer Support tool unavailable.</div>
    )
  );
};

export default Suite84Module;
