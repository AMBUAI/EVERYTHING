import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch25ArmsPartA} from './batch25ArmsPartA';
import {renderBatch25ArmsPartB} from './batch25ArmsPartB';

const Suite94Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch25ArmsPartA(props) ||
    renderBatch25ArmsPartB(props) || (
      <div className="text-xs text-slate-500">Arms, Ammunition & Military History tool unavailable.</div>
    )
  );
};

export default Suite94Module;
