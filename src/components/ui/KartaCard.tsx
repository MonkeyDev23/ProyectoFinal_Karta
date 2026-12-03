import type { KeyboardEvent, ReactNode } from 'react';

export type KartaCardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface KartaCardProps {
  children: ReactNode;
  selected?: boolean;
  interactive?: boolean;
  padding?: KartaCardPadding;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
}

const PADDING_CLASSES: Record<KartaCardPadding, string> = {
  none: 'p-0',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5',
};

export function KartaCard({
  children,
  selected = false,
  interactive = false,
  padding = 'md',
  onClick,
  className = '',
  ariaLabel,
}: KartaCardProps) {
  const isClickable = interactive || Boolean(onClick);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!onClick) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick();
    }
  };

  const borderClass = selected
    ? 'border-[#F96F62] ring-1 ring-[#F96F62]/45'
    : isClickable
      ? 'border-white/[0.08] hover:border-white/[0.16]'
      : 'border-white/[0.08]';

  const interactiveClass = isClickable
    ? 'cursor-pointer transition-all duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F96F62]'
    : '';

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={ariaLabel}
      onClick={onClick}
      onKeyDown={onClick ? handleKeyDown : undefined}
      className={`rounded-2xl border bg-[#1E2023] text-[#F1F2F4] ${PADDING_CLASSES[padding]} ${borderClass} ${interactiveClass} ${className}`.trim()}
    >
      {children}
    </div>
  );
}
