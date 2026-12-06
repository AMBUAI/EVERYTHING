import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch21SalonPartA} from './batch21SalonPartA';
import {renderBatch21SalonPartB} from './batch21SalonPartB';

const Suite82Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch21SalonPartA(props) ||
    renderBatch21SalonPartB(props) || (
      <div className="text-xs text-slate-500">Salon, Spa & Beauty Business tool unavailable.</div>
    )
  );
};

export default Suite82Module;
