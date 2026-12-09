import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch26CatA} from './batch26CatA_Fundamentals';
import {renderBatch26CatB} from './batch26CatB_Harmony';
import {renderBatch26CatC} from './batch26CatC_Science';
import {renderBatch26CatD} from './batch26CatD_Design';
import {renderBatch26CatE} from './batch26CatE_Analysis';

const Suite96Module: React.FC<ToolComponentProps> = (props) => {
  return (
    renderBatch26CatA(props) ||
    renderBatch26CatB(props) ||
    renderBatch26CatC(props) ||
    renderBatch26CatD(props) ||
    renderBatch26CatE(props) || (
      <div className="text-xs text-slate-500">Color Theory, Colour Science & Design tool unavailable.</div>
    )
  );
};

export default Suite96Module;
