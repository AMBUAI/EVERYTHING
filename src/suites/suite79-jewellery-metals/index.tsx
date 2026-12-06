import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch20JewelleryPartA} from './batch20JewelleryPartA';
import {renderBatch20JewelleryPartB} from './batch20JewelleryPartB';

export const Batch20JewellerySuite: React.FC<ToolComponentProps> = (props) => {
  return renderBatch20JewelleryPartA(props) || renderBatch20JewelleryPartB(props);
};

export default Batch20JewellerySuite;
