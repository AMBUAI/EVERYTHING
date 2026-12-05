import React, {useRef, useState} from 'react';
import {Upload} from 'lucide-react';

interface FileDropZoneProps {
  accept?: string;
  multiple?: boolean;
  label?: string;
  hint?: string;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}

export const FileDropZone: React.FC<FileDropZoneProps> = ({
  accept,
  multiple = false,
  label = 'Drop file(s) here or tap to browse',
  hint,
  onFiles,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (list: FileList | null) => {
    if (!list || !list.length || disabled) return;
    const arr = Array.from(list);
    onFiles(multiple ? arr : [arr[0]]);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={`rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors cursor-pointer select-none ${
        disabled
          ? 'opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
          : dragging
            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
            : 'border-slate-300 dark:border-slate-700 hover:border-blue-400 bg-slate-50/70 dark:bg-slate-950/60'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => handleFiles(e.target.files)}
        className="sr-only"
      />
      <div className="flex flex-col items-center gap-1.5">
        <Upload className="w-5 h-5 text-blue-600 dark:text-blue-400" />
        <div className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100">{label}</div>
        {hint && <div className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</div>}
      </div>
    </div>
  );
};
