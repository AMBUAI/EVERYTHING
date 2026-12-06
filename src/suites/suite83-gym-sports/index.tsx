import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch21GymPartA} from './batch21GymPartA';
import {renderBatch21GymPartB} from './batch21GymPartB';

const Suite83Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch21GymPartA(props) ||
    renderBatch21GymPartB(props) || (
      <div className="text-xs text-slate-500">Gym & Sports Facility Management tool unavailable.</div>
    )
  );
};

export default Suite83Module;
