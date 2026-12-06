import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch21LibraryPartA} from './batch21LibraryPartA';
import {renderBatch21LibraryPartB} from './batch21LibraryPartB';

const Suite81Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch21LibraryPartA(props) ||
    renderBatch21LibraryPartB(props) || (
      <div className="text-xs text-slate-500">Library & Archive Management tool unavailable.</div>
    )
  );
};

export default Suite81Module;
