import React from 'react';
import { TextFieldConfig, FieldRenderProps } from './types';
import { getFieldThemeStyles } from './fieldStyles';
import { normalizePhone } from '@/lib/forms/inputValidation';

type TextFieldProps = Omit<TextFieldConfig, 'type'> & { type?: TextFieldConfig['type']; disabled?: boolean } & FieldRenderProps<string>;

export const TextField: React.FC<TextFieldProps> = ({
  name,
  label,
  badge,
  note,
  required,
  placeholder = '-',
  type = 'text',
  value,
  onChange,
  isDarkMode,
  theme = 'neutral',
  disabled = false,
}) => {
  const styles = getFieldThemeStyles(theme, isDarkMode);
  const exemptFromTextMinimum = ['firstName', 'lastName', 'middleName', 'pseudonym', 'title', 'titles'].includes(name);

  return (
    <div className="space-y-0.5">
      {label && (
        <label className={`${styles.label} truncate`}>
          {label}
          {required && ' *'}
          {badge && <span className="text-space-sparkle font-normal"> ({badge})</span>}
          {note && <span className="text-micro font-archivo font-normal opacity-70"> {note}</span>}
        </label>
      )}
      <input
        type={type}
        name={name}
        required={required}
        minLength={type === 'text' && !exemptFromTextMinimum ? 3 : undefined}
        pattern={type === 'tel' ? '\\+[1-9][0-9]{7,14}' : undefined}
        value={value}
        onChange={(e) => onChange(name, e.target.value)}
        onBlur={type === 'tel' ? (e) => onChange(name, normalizePhone(e.currentTarget.value)) : undefined}
        placeholder={placeholder}
        disabled={disabled}
        className={`${styles.input} ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
      />
    </div>
  );
};
