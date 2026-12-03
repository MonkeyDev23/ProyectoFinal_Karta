'use client';

export interface KartaSegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export interface KartaSegmentedProps<T extends string> {
  options: readonly KartaSegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  className?: string;
  ariaLabel?: string;
}

export function KartaSegmented<T extends string>({
  options,
  value,
  onChange,
  className = '',
  ariaLabel = 'Selector de vista',
}: KartaSegmentedProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex w-full items-center gap-1 rounded-full border border-white/[0.06] bg-[#2B2E33] p-1 ${className}`.trim()}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(option.value)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-[12px] font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F96F62] ${isActive
              ? 'bg-[#1E2023] text-[#F1F2F4] shadow-sm'
              : 'text-[#9499A1] hover:text-[#F1F2F4]'
              }`}
          >
            <span className="truncate">{option.label}</span>
            {option.count !== undefined ? (
              <span
                className={`inline-flex min-w-4.5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${isActive
                  ? 'bg-[#F96F62]/20 text-[#F96F62]'
                  : 'bg-[#1E2023]/70 text-[#9499A1]'
                  }`}
              >
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
