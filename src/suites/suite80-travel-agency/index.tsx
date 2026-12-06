import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch21TravelPartA} from './batch21TravelPartA';
import {renderBatch21TravelPartB} from './batch21TravelPartB';

const Suite80Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch21TravelPartA(props) ||
    renderBatch21TravelPartB(props) || (
      <div className="text-xs text-slate-500">Travel Agency & Tour Operations tool unavailable.</div>
    )
  );
};

export default Suite80Module;
