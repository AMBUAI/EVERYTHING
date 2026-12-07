import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch22CloudPartA} from './batch22CloudPartA';
import {renderBatch22CloudPartB} from './batch22CloudPartB';

const Suite86Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch22CloudPartA(props) ||
    renderBatch22CloudPartB(props) || (
      <div className="text-xs text-slate-500">Cloud, DevOps & Server Management tool unavailable.</div>
    )
  );
};

export default Suite86Module;
