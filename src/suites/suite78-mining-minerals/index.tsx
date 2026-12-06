import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch20MiningPartA} from './batch20MiningPartA';
import {renderBatch20MiningPartB} from './batch20MiningPartB';

export const Batch20MiningSuite: React.FC<ToolComponentProps> = (props) => {
  return renderBatch20MiningPartA(props) || renderBatch20MiningPartB(props);
};

export default Batch20MiningSuite;
