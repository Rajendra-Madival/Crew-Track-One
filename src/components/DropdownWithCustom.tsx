import React, { useState } from 'react';

interface DropdownWithCustomProps {
  label?: string;
  value: string;
  options: string[];
  placeholder?: string;
  customOptionLabel?: string;
  maxLength?: number;
  disabled?: boolean;
  onChange: (nextValue: string) => void;
  ariaLabel?: string;
  compact?: boolean;
}

const CUSTOM_SENTINEL = '__CUSTOM__';

export const DropdownWithCustom: React.FC<DropdownWithCustomProps> = ({
  label,
  value,
  options,
  placeholder = 'Enter custom value...',
  customOptionLabel = 'Other (Custom)...',
  maxLength = 140,
  disabled = false,
  onChange,
  ariaLabel,
  compact = false,
}) => {
  const isKnownPreset = value === '' || options.includes(value);
  const [forceCustom, setForceCustom] = useState(!isKnownPreset);

  const showCustomInput = forceCustom || (!isKnownPreset && value !== '');
  const selectValue = showCustomInput ? CUSTOM_SENTINEL : value;

  const baseInputClass = compact
    ? 'w-full px-2.5 py-1.5 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900 disabled:bg-stone-50 min-h-[36px]'
    : 'w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 disabled:bg-stone-50 min-h-[40px]';

  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-medium text-stone-600">{label}</label>}
      <select
        aria-label={ariaLabel || label}
        disabled={disabled}
        value={selectValue}
        onChange={(e) => {
          const picked = e.target.value;
          if (picked === CUSTOM_SENTINEL) {
            setForceCustom(true);
            if (options.includes(value)) {
              onChange('');
            }
          } else {
            setForceCustom(false);
            onChange(picked);
          }
        }}
        className={baseInputClass}
      >
        <option value="">Select option...</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
        <option value={CUSTOM_SENTINEL}>{customOptionLabel}</option>
      </select>

      {showCustomInput && (
        <input
          type="text"
          disabled={disabled}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={baseInputClass}
        />
      )}
    </div>
  );
};
