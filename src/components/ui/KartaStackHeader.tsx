'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Flex, Text } from '@radix-ui/themes';
import { ArrowLeft } from 'lucide-react';

export interface KartaStackHeaderProps {
  title: string;
  subtitle?: string;
  backHref?: string;
  onBack?: () => void;
  right?: ReactNode;
  hideBack?: boolean;
  className?: string;
}

export function KartaStackHeader({
  title,
  subtitle,
  backHref,
  onBack,
  right,
  hideBack = false,
  className = '',
}: KartaStackHeaderProps) {
  const router = useRouter();

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (backHref) {
      router.push(backHref);
      return;
    }
    router.back();
  };

  return (
    <header
      className={`sticky top-0 z-20 shrink-0 border-b border-white/8 bg-[#141517]/88 px-4 py-3 backdrop-blur-xl ${className}`.trim()}
    >
      <Flex align="center" justify="between" gap="3">
        <Flex align="center" gap="3" className="min-w-0 flex-1">
          {!hideBack ? (
            <button
              type="button"
              onClick={handleBack}
              aria-label="Regresar"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/8 bg-[#1E2023] text-[#F1F2F4] transition-colors duration-150 hover:border-white/16 hover:bg-[#2B2E33] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F96F62]"
            >
              <ArrowLeft size={17} strokeWidth={2.2} />
            </button>
          ) : null}

          <div className="min-w-0 flex-1">
            <Text
              as="p"
              size="3"
              weight="bold"
              className="truncate leading-tight text-[#F1F2F4]"
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                as="p"
                size="1"
                className="mt-0.5 truncate leading-tight text-[#9499A1]"
              >
                {subtitle}
              </Text>
            ) : null}
          </div>
        </Flex>

        {right ? <div className="flex shrink-0 items-center gap-2">{right}</div> : null}
      </Flex>
    </header>
  );
}
