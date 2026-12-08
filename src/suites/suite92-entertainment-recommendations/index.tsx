import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch24EntPartA} from './batch24EntPartA';
import {renderBatch24EntPartB} from './batch24EntPartB';

const Suite92Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch24EntPartA(props) ||
    renderBatch24EntPartB(props) || (
      <div className="text-xs text-slate-500">Entertainment recommendation tool unavailable.</div>
    )
  );
};

export default Suite92Module;
