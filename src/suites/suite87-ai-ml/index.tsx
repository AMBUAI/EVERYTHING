import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch22MlPartA} from './batch22MlPartA';
import {renderBatch22MlPartB} from './batch22MlPartB';

const Suite87Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch22MlPartA(props) ||
    renderBatch22MlPartB(props) || (
      <div className="text-xs text-slate-500">AI, Machine Learning & Data Science tool unavailable.</div>
    )
  );
};

export default Suite87Module;
