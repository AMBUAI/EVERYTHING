import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch25GeoPartA} from './batch25GeoPartA';
import {renderBatch25GeoPartB} from './batch25GeoPartB';

const Suite95Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch25GeoPartA(props) ||
    renderBatch25GeoPartB(props) || (
      <div className="text-xs text-slate-500">Geography, World Atlas & Learning tool unavailable.</div>
    )
  );
};

export default Suite95Module;
