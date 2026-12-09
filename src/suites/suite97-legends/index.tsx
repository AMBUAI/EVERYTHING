import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {LegendsWorkspace} from './batch27LegendsViews';

const Suite97Module: React.FC<ToolComponentProps> = (props) => {
  if (props.tool.componentKey === 'b27-2551') {
    return <LegendsWorkspace {...props} />;
  }
  return (
    <div className="text-xs text-slate-500 dark:text-slate-400">
      Knowledge &amp; Legendary Personalities tool unavailable.
    </div>
  );
};

export default Suite97Module;
