import React from 'react';
import { TextAreaFieldConfig, FieldRenderProps } from './types';
import { getFieldThemeStyles } from './fieldStyles';
import { MAX_TEXT_WORDS, wordCount } from '@/lib/forms/inputValidation';

type TextAreaFieldProps = Omit<TextAreaFieldConfig, 'type'> & { type?: TextAreaFieldConfig['type'] } & FieldRenderProps<string>;

export const TextAreaField: React.FC<TextAreaFieldProps> = ({
  name,
  label,
  badge,
  required,
  placeholder,
  variant = 'default',
  rows,
  grow = false,
  value,
  onChange,
  isDarkMode,
  theme = 'neutral',
}) => {
  const styles = getFieldThemeStyles(theme, isDarkMode);

  if (variant === 'compact') {
    // A small bordered box for pasting a link — the box itself carries the
    // border/theme color, the textarea inside it is just a transparent fill.
    return (
      <div className="space-y-1">
        <label className={`${styles.label} truncate`}>
          {label}
          {required && ' *'}
          {badge && <span className="text-space-sparkle font-normal"> ({badge})</span>}
        </label>
        <div className={`h-20 p-2 border rounded-xl flex flex-col justify-center ${styles.borderColor}`}>
          <textarea
            name={name}
            required={required}
            value={value}
            onChange={(e) => { if (wordCount(e.target.value) <= MAX_TEXT_WORDS) onChange(name, e.target.value); }}
            minLength={3}
            placeholder={placeholder}
            className="w-full h-full bg-transparent text-micro leading-tight outline-none resize-none placeholder-inherit"
          />
        </div>
      </div>
    );
  }

  const textareaClass = theme === 'accent'
    ? styles.input
    : `w-full ${grow ? 'flex-1' : ''} p-3 rounded-lg border outline-none resize-none text-caption transition-all ${styles.borderColor}`;

  return (
    <div className={`space-y-1 ${grow ? 'flex-1 flex flex-col min-h-[120px] lg:min-h-[70px]' : ''}`}>
      {label && <label className={styles.label}>{label}{required && ' *'}</label>}
      <textarea
        name={name}
        required={required}
        value={value}
        onChange={(e) => { if (wordCount(e.target.value) <= MAX_TEXT_WORDS) onChange(name, e.target.value); }}
        minLength={3}
        placeholder={placeholder}
        rows={rows}
        className={textareaClass}
      />
    </div>
  );
};
