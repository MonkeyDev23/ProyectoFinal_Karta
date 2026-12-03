import type { ReactNode } from 'react';

export type KartaBadgeTone = 'coral' | 'success' | 'neutral' | 'warning' | 'blue';
export type KartaBadgeSize = 'sm' | 'md' | 'lg';

export interface KartaBadgeProps {
  children: ReactNode;
  tone?: KartaBadgeTone;
  active?: boolean;
  interactive?: boolean;
  onClick?: () => void;
  icon?: ReactNode;
  size?: KartaBadgeSize;
  className?: string;
}

const TONE_IDLE_CLASSES: Record<KartaBadgeTone, string> = {
  coral: 'bg-[#F96F62]/15 text-[#F96F62] border-[#F96F62]/35',
  success: 'bg-[#2ECC71]/15 text-[#2ECC71] border-[#2ECC71]/35',
  warning: 'bg-[#F5A623]/15 text-[#F5A623] border-[#F5A623]/35',
  blue: 'bg-[#4DA3FF]/15 text-[#75BCFF] border-[#4DA3FF]/35',
  neutral: 'bg-[#2B2E33] text-[#F1F2F4] border-white/[0.08]',
};

const TONE_ACTIVE_CLASSES: Record<KartaBadgeTone, string> = {
  coral: 'bg-[#F96F62] text-[#FFFFFF] border-[#F96F62]',
  success: 'bg-[#2ECC71] text-[#141517] border-[#2ECC71]',
  warning: 'bg-[#F5A623] text-[#141517] border-[#F5A623]',
  blue: 'bg-[#4DA3FF] text-[#141517] border-[#4DA3FF]',
  neutral: 'bg-[#F96F62] text-[#FFFFFF] border-[#F96F62]',
};

const SIZE_CLASSES: Record<KartaBadgeSize, string> = {
  sm: 'px-2.5 py-1 text-[11px] gap-1',
  md: 'px-3.5 py-2 text-[12px] gap-1.5',
  lg: 'h-10 px-4 text-[13px] font-semibold gap-2',
};

export function KartaBadge({
  children,
  tone = 'neutral',
  active = false,
  interactive = false,
  onClick,
  icon,
  size = 'md',
  className = '',
}: KartaBadgeProps) {
  const isButton = interactive || Boolean(onClick);
  const toneClass = active ? TONE_ACTIVE_CLASSES[tone] : TONE_IDLE_CLASSES[tone];
  const baseClasses = `inline-flex items-center justify-center rounded-full border font-medium leading-none whitespace-nowrap select-none transition-all duration-150 ${SIZE_CLASSES[size]} ${toneClass}`;

  if (isButton) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`${baseClasses} cursor-pointer hover:brightness-110 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F96F62] ${className}`.trim()}
      >
        {icon ? <span className="inline-flex shrink-0 items-center">{icon}</span> : null}
        <span>{children}</span>
      </button>
    );
  }

  return (
    <span className={`${baseClasses} ${className}`.trim()}>
      {icon ? <span className="inline-flex shrink-0 items-center">{icon}</span> : null}
      <span>{children}</span>
    </span>
  );
}
