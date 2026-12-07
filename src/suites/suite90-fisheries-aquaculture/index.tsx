import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch23FishPartA} from './batch23FishPartA';
import {renderBatch23FishPartB} from './batch23FishPartB';

const Suite90Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch23FishPartA(props) ||
    renderBatch23FishPartB(props) || (
      <div className="text-xs text-slate-500">Fisheries & Aquaculture tool unavailable.</div>
    )
  );
};

export default Suite90Module;
