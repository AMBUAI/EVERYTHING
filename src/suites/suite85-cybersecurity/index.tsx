import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch22CyberPartA} from './batch22CyberPartA';
import {renderBatch22CyberPartB} from './batch22CyberPartB';

const Suite85Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch22CyberPartA(props) ||
    renderBatch22CyberPartB(props) || (
      <div className="text-xs text-slate-500">Cybersecurity Operations tool unavailable.</div>
    )
  );
};

export default Suite85Module;
