import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch20LimsPartA} from './batch20LimsPartA';
import {renderBatch20LimsPartB} from './batch20LimsPartB';

const Suite76Module: React.FC<ToolComponentProps> = (props) => {
  return renderBatch20LimsPartA(props) || renderBatch20LimsPartB(props) || (
    <div className="text-xs text-slate-500">Laboratory module unavailable.</div>
  );
};

export default Suite76Module;
