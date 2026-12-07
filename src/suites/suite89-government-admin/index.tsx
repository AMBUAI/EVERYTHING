import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch23GovPartA} from './batch23GovPartA';
import {renderBatch23GovPartB} from './batch23GovPartB';

const Suite89Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch23GovPartA(props) ||
    renderBatch23GovPartB(props) || (
      <div className="text-xs text-slate-500">Government & Public Administration tool unavailable.</div>
    )
  );
};

export default Suite89Module;
