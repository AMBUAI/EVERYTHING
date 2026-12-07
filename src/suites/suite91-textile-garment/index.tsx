import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch23TextilePartA} from './batch23TextilePartA';
import {renderBatch23TextilePartB} from './batch23TextilePartB';

const Suite91Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch23TextilePartA(props) ||
    renderBatch23TextilePartB(props) || (
      <div className="text-xs text-slate-500">Textile, Garment & Fashion Production tool unavailable.</div>
    )
  );
};

export default Suite91Module;
