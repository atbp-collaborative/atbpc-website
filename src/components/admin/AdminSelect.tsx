import React from 'react';
import { ChevronDown } from 'lucide-react';

type AdminSelectProps = React.ComponentProps<'select'> & {
  containerClassName?: string;
};

/** Keep native select behavior with the same inset chevron as SelectField. */
export function AdminSelect({
  className = '',
  containerClassName = 'w-full',
  disabled,
  children,
  ...props
}: AdminSelectProps) {
  return (
    <div className={`relative ${containerClassName}`}>
      <select {...props} disabled={disabled} className={`${className} appearance-none pr-9`}>
        {children}
      </select>
      <ChevronDown
        size={14}
        aria-hidden="true"
        className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 ${disabled ? 'opacity-30' : 'opacity-60'}`}
      />
    </div>
  );
}
