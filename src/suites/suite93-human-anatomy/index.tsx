import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch24AnatomyPartA} from './batch24AnatomyPartA';
import {renderBatch24AnatomyPartB} from './batch24AnatomyPartB';

const Suite93Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch24AnatomyPartA(props) ||
    renderBatch24AnatomyPartB(props) || (
      <div className="text-xs text-slate-500">Human Anatomy & Physiology tool unavailable.</div>
    )
  );
};

export default Suite93Module;
