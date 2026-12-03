'use client';

import type { ReactNode } from 'react';
import { Button, Dialog, Flex, IconButton, Text } from '@radix-ui/themes';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';

export interface KartaWizardStep {
  id: string;
  title: string;
  subtitle?: string;
}

export interface KartaWizardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  steps: readonly KartaWizardStep[];
  currentStep: number;
  onStepChange: (next: number) => void;
  canAdvance?: boolean;
  isSubmitting?: boolean;
  submitLabel?: string;
  nextLabel?: string;
  backLabel?: string;
  onSubmit: () => void;
  children: ReactNode;
}

export function KartaWizardModal({
  open,
  onOpenChange,
  title,
  steps,
  currentStep,
  onStepChange,
  canAdvance = true,
  isSubmitting = false,
  submitLabel = 'Guardar',
  nextLabel = 'Siguiente',
  backLabel = 'Atrás',
  onSubmit,
  children,
}: KartaWizardModalProps) {
  const safeIndex = Math.max(0, Math.min(currentStep, Math.max(0, steps.length - 1)));
  const activeStep = steps[safeIndex];
  const isFirstStep = safeIndex === 0;
  const isLastStep = safeIndex >= steps.length - 1;

  const handleBack = () => {
    if (isSubmitting) return;
    if (isFirstStep) {
      onOpenChange(false);
    } else {
      onStepChange(safeIndex - 1);
    }
  };

  const handlePrimaryAction = () => {
    if (!canAdvance || isSubmitting) return;
    if (isLastStep) {
      onSubmit();
    } else {
      onStepChange(safeIndex + 1);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content
        maxWidth="500px"
        style={{
          backgroundColor: 'var(--karta-surface-elevated)',
          border: '1px solid var(--karta-border)',
          borderRadius: '22px',
          padding: 0,
          overflow: 'hidden',
        }}
      >
        <div className="border-b border-white/[0.08] px-5 pb-4 pt-4">
          <Flex align="center" justify="between" gap="3">
            <div className="min-w-0 flex-1">
              <Flex align="center" gap="2">
                <Dialog.Title size="4" weight="bold" mb="0" className="truncate text-[#F1F2F4]">
                  {title}
                </Dialog.Title>
                <span className="shrink-0 rounded-full bg-[#2B2E33] px-2 py-0.5 text-[11px] font-semibold text-[#F96F62]">
                  {safeIndex + 1}/{Math.max(1, steps.length)}
                </span>
              </Flex>
              <Dialog.Description className="sr-only">
                {activeStep ? `${title}: ${activeStep.title}` : title}
              </Dialog.Description>
            </div>

            <Dialog.Close>
              <IconButton
                type="button"
                variant="soft"
                color="gray"
                radius="full"
                size="2"
                disabled={isSubmitting}
                aria-label="Cerrar asistente"
                style={{
                  backgroundColor: '#2B2E33',
                  color: '#F1F2F4',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </IconButton>
            </Dialog.Close>
          </Flex>

          {/* Segmented Coral Progress Bars (OwnerFormScreen parity) */}
          <div className="mt-3.5 flex items-center gap-1.5" role="progressbar" aria-valuenow={safeIndex + 1} aria-valuemin={1} aria-valuemax={Math.max(1, steps.length)}>
            {steps.map((step, index) => {
              const isCompletedOrActive = index <= safeIndex;
              const isJumpable = index < safeIndex && !isSubmitting;
              return (
                <button
                  key={step.id}
                  type="button"
                  disabled={!isJumpable}
                  onClick={() => {
                    if (isJumpable) {
                      onStepChange(index);
                    }
                  }}
                  aria-label={`Paso ${index + 1}: ${step.title}`}
                  className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${
                    isCompletedOrActive ? 'bg-[#F96F62]' : 'bg-[#2B2E33]'
                  } ${isJumpable ? 'cursor-pointer hover:bg-[#FF8276]' : 'cursor-default'}`}
                />
              );
            })}
          </div>

          {activeStep ? (
            <div className="mt-3">
              <Text as="p" size="3" weight="bold" className="text-[#F1F2F4]">
                {activeStep.title}
              </Text>
              {activeStep.subtitle ? (
                <Text as="p" size="2" className="mt-0.5 text-[#9499A1]">
                  {activeStep.subtitle}
                </Text>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="karta-scroll-area max-h-[58vh] overflow-y-auto px-5 py-4 text-[#F1F2F4]">
          {children}
        </div>

        <Flex
          align="center"
          justify="between"
          gap="3"
          className="border-t border-white/[0.08] bg-[#1E2023] px-5 py-3.5"
        >
          <Button
            type="button"
            variant="soft"
            color="gray"
            size="2"
            radius="large"
            disabled={isSubmitting}
            onClick={handleBack}
            style={{
              backgroundColor: '#2B2E33',
              color: '#F1F2F4',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
            }}
          >
            {!isFirstStep ? <ArrowLeft size={14} /> : null}
            <span>{isFirstStep ? 'Cancelar' : backLabel}</span>
          </Button>

          <Button
            type="button"
            variant="solid"
            color="tomato"
            size="2"
            radius="large"
            disabled={!canAdvance || isSubmitting}
            loading={isSubmitting}
            onClick={handlePrimaryAction}
            style={{
              backgroundColor: !canAdvance || isSubmitting ? '#2B2E33' : '#F96F62',
              color: !canAdvance || isSubmitting ? '#9499A1' : '#FFFFFF',
              cursor: !canAdvance || isSubmitting ? 'not-allowed' : 'pointer',
            }}
          >
            <span>{isLastStep ? submitLabel : nextLabel}</span>
            {isLastStep ? <Check size={14} /> : <ArrowRight size={14} />}
          </Button>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}
