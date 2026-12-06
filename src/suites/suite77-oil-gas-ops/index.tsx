import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch20OilGasPartA} from './batch20OilGasPartA';
import {renderBatch20OilGasPartB} from './batch20OilGasPartB';

const Suite77Module: React.FC<ToolComponentProps> = (props) => {
  return renderBatch20OilGasPartA(props) || renderBatch20OilGasPartB(props) || (
    <div className="text-xs text-slate-500">Oil & Gas operations module unavailable.</div>
  );
};

export default Suite77Module;
