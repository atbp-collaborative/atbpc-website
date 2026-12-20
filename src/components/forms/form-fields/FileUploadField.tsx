'use client';

import React, { useRef, useState } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import { FileFieldConfig, FieldRenderProps } from './types';
import { getFieldThemeStyles } from './fieldStyles';
import { CATALOG_MAX_FILE_BYTES, STANDARD_MAX_FILE_BYTES, validateUpload } from '@/lib/forms/fileValidation';

type FileUploadFieldProps = Omit<FileFieldConfig, 'type'> & {
  type?: FileFieldConfig['type']; maxBytes?: number; canAcceptFile?: (file: File) => string | null;
  onRemove?: () => void;
} & FieldRenderProps<File | { name: string; size: number; type: string } | null>;

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export const FileUploadField: React.FC<FileUploadFieldProps> = ({
  name,
  label,
  badge,
  required,
  accept = '.pdf',
  dropHint = 'Click / Drag to Upload',
  typeHint,
  value,
  onChange,
  isDarkMode,
  theme = 'neutral',
  variant = 'default',
  maxBytes,
  canAcceptFile,
  onRemove,
}) => {
  const styles = getFieldThemeStyles(theme, isDarkMode);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const acceptFile = async (file: File) => {
    const error = await validateUpload(file, accept, maxBytes ?? (name === 'catalog' ? CATALOG_MAX_FILE_BYTES : STANDARD_MAX_FILE_BYTES)) || canAcceptFile?.(file);
    if (error) {
      const labelText = typeof label === 'string' ? label : name;
      alert(`${labelText}: ${error}`);
      return;
    }
    onChange(name, file);
  };

  const isCompact = variant === 'compact';

  return (
    <div className={`min-w-0 flex flex-col justify-end h-full ${isCompact ? 'space-y-0.5' : 'space-y-1'}`}>
      <label className={`${styles.label} truncate`}>
        {label}
        {required && ' *'}
        {badge && <span className="text-space-sparkle font-normal"> ({badge})</span>}
      </label>
      <input
        type="file"
        ref={inputRef}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) void acceptFile(e.target.files[0]);
          e.target.value = '';
        }}
        accept={accept}
        className="hidden"
      />
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) void acceptFile(e.dataTransfer.files[0]);
        }}
        onClick={() => inputRef.current?.click()}
        className={`${
          isCompact 
            ? 'h-[34px] px-3 py-1.5 flex-row justify-start text-left' 
            : 'h-20 p-2 flex-col justify-center text-center'
        } min-w-0 border rounded-xl flex items-center cursor-pointer transition-all ${
          dragOver ? 'border-space-sparkle bg-space-sparkle/10' : styles.borderColor
        }`}
      >
        {value ? (
          <div className={`max-w-full overflow-hidden flex items-center ${isCompact ? 'gap-2 w-full' : 'flex-col space-y-0.5 px-1'}`}>
            <FileText size={isCompact ? 14 : 16} className={`shrink-0 text-space-sparkle ${!isCompact && 'mx-auto'}`} />
            <div className="flex-1 min-w-0 flex flex-col justify-center">
              <p title={value.name} className={`${isCompact ? 'text-caption' : 'text-micro font-archivo'} font-medium truncate opacity-90`}>{value.name}</p>
              {!isCompact && <p className="text-micro font-archivo opacity-60">{formatFileSize(value.size)}</p>}
            </div>
            {onRemove && <button
              type="button"
              aria-label={`Remove ${value.name}`}
              title="Remove file"
              onClick={(event) => { event.stopPropagation(); onRemove(); }}
              className="ml-auto shrink-0 rounded p-1 text-red-500 hover:bg-space-sparkle/10"
            ><X size={16} /></button>}
          </div>
        ) : (
          <div className={`flex items-center ${isCompact ? 'gap-2 w-full' : 'flex-col space-y-1 w-full'}`}>
            <Upload size={14} className={`shrink-0 opacity-70 ${!isCompact && 'mx-auto'}`} />
            <p className={`${isCompact ? 'text-caption truncate' : 'text-micro font-archivo leading-tight'} font-medium opacity-80`}>
              {dropHint} <span className={`${isCompact ? 'inline' : 'block'} opacity-60 ${isCompact ? '' : 'text-micro font-archivo'}`}>{typeHint || '(PDF only)'} · max {maxBytes ? maxBytes / (1024 * 1024) : name === 'catalog' ? '100' : '5'} MB</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
