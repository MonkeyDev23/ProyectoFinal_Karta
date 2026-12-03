'use client';

import type { ReactNode } from 'react';
import { Dialog, Flex, IconButton, Text } from '@radix-ui/themes';
import { X } from 'lucide-react';

export type KartaModalSize = 'sm' | 'md' | 'lg';

export interface KartaModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  maxWidth?: KartaModalSize;
  children: ReactNode;
  footer?: ReactNode;
  hideCloseButton?: boolean;
}

const MODAL_WIDTH_MAP: Record<KartaModalSize, string> = {
  sm: '380px',
  md: '460px',
  lg: '520px',
};

export function KartaModal({
  open,
  onOpenChange,
  title,
  description,
  maxWidth = 'md',
  children,
  footer,
  hideCloseButton = false,
}: KartaModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content
        maxWidth={MODAL_WIDTH_MAP[maxWidth]}
        style={{
          backgroundColor: 'var(--karta-surface-elevated)',
          border: '1px solid var(--karta-border)',
          borderRadius: '20px',
          padding: 0,
          overflow: 'hidden',
        }}
      >
        <Flex
          align="start"
          justify="between"
          gap="3"
          className="border-b border-white/[0.08] px-5 py-4"
        >
          <div className="min-w-0 flex-1">
            <Dialog.Title
              size="4"
              weight="bold"
              mb="0"
              className="truncate text-[#F1F2F4]"
            >
              {title}
            </Dialog.Title>
            {description ? (
              <Dialog.Description size="2" mt="1" className="text-[#9499A1]">
                {description}
              </Dialog.Description>
            ) : (
              <Dialog.Description className="sr-only">
                <Text>{title}</Text>
              </Dialog.Description>
            )}
          </div>

          {!hideCloseButton ? (
            <Dialog.Close>
              <IconButton
                type="button"
                variant="soft"
                color="gray"
                radius="full"
                size="2"
                aria-label="Cerrar ventana"
                style={{
                  backgroundColor: '#2B2E33',
                  color: '#F1F2F4',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </IconButton>
            </Dialog.Close>
          ) : null}
        </Flex>

        <div className="karta-scroll-area max-h-[68vh] overflow-y-auto px-5 py-4 text-[#F1F2F4]">
          {children}
        </div>

        {footer ? (
          <Flex
            align="center"
            justify="end"
            gap="2"
            className="border-t border-white/[0.08] bg-[#1E2023] px-5 py-3.5"
          >
            {footer}
          </Flex>
        ) : null}
      </Dialog.Content>
    </Dialog.Root>
  );
}
