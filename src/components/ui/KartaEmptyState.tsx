import type { ReactNode } from 'react';
import { Flex, Text } from '@radix-ui/themes';

export interface KartaEmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function KartaEmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className = '',
}: KartaEmptyStateProps) {
  return (
    <Flex
      direction="column"
      align="center"
      justify="center"
      gap={compact ? '2' : '3'}
      className={`rounded-[18px] border border-white/[0.08] bg-[#1E2023]/70 text-center ${compact ? 'px-4 py-6' : 'px-6 py-10'
        } ${className}`.trim()}
    >
      {icon ? (
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#2B2E33] text-[#F96F62]">
          {icon}
        </div>
      ) : null}

      <Flex direction="column" align="center" gap="1" className="max-w-75">
        <Text size="3" weight="bold" className="text-[#F1F2F4]">
          {title}
        </Text>
        {description ? (
          <Text size="2" className="leading-relaxed text-[#9499A1]">
            {description}
          </Text>
        ) : null}
      </Flex>

      {action ? <div className="mt-1">{action}</div> : null}
    </Flex>
  );
}
