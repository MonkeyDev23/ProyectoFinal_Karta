'use client';

import { Switch, Text } from '@radix-ui/themes';
import type { BusinessHour } from '@/types/karta';
import { DAY_NAMES, DAY_ORDER } from '@/lib/ui-helpers';

export interface KartaBusinessHoursEditorProps {
  hours: BusinessHour[];
  onChange: (dayOfWeek: number, patch: Partial<BusinessHour>) => void;
  disabled?: boolean;
}

export function KartaBusinessHoursEditor({
  hours,
  onChange,
  disabled = false,
}: KartaBusinessHoursEditorProps) {
  return (
    <div className="overflow-hidden rounded-[18px] border border-white/[0.08] bg-[#1E2023] px-3 py-1.5">
      <div className="grid grid-cols-[minmax(86px,1.15fr)_minmax(0,1fr)_minmax(0,1fr)_52px] items-center gap-2 border-b border-white/[0.10] py-2">
        <Text size="1" weight="bold" className="text-[10px] uppercase tracking-wider text-[#9499A1]">
          Día
        </Text>
        <Text
          size="1"
          weight="bold"
          className="text-center text-[10px] uppercase tracking-wider text-[#9499A1]"
        >
          Apertura
        </Text>
        <Text
          size="1"
          weight="bold"
          className="text-center text-[10px] uppercase tracking-wider text-[#9499A1]"
        >
          Cierre
        </Text>
        <Text
          size="1"
          weight="bold"
          className="text-center text-[10px] uppercase tracking-wider text-[#9499A1]"
        >
          Abierto
        </Text>
      </div>

      <div className="divide-y divide-[#2B2E33]/80">
        {DAY_ORDER.map((day) => {
          const hour = hours.find((item) => item.dayOfWeek === day);
          if (!hour) {
            return null;
          }

          const dayLabel = DAY_NAMES[day] ?? `Día ${day}`;
          const isOpen = !hour.isClosed;

          return (
            <div
              key={day}
              className="grid min-h-14.5 grid-cols-[minmax(86px,1.15fr)_minmax(0,1fr)_minmax(0,1fr)_52px] items-center gap-2 py-2"
            >
              <div className="min-w-0">
                <Text as="p" size="2" weight="medium" className="truncate text-[#F1F2F4]">
                  {dayLabel}
                </Text>
                <Text
                  as="p"
                  size="1"
                  className={`text-[11px] ${isOpen ? 'text-[#2ECC71]' : 'text-[#9499A1]'}`}
                >
                  {isOpen ? 'Abierto' : 'Cerrado'}
                </Text>
              </div>

              {isOpen ? (
                <>
                  <input
                    type="time"
                    aria-label={`Hora de apertura, ${dayLabel}`}
                    value={hour.openTime}
                    disabled={disabled}
                    onChange={(event) => onChange(day, { openTime: event.target.value })}
                    className="h-9 w-full min-w-0 rounded-[10px] border border-white/[0.10] bg-[#141517] px-2 text-center text-[12px] font-medium text-[#F1F2F4] outline-none transition-colors focus:border-[#F96F62] disabled:opacity-50"
                  />
                  <input
                    type="time"
                    aria-label={`Hora de cierre, ${dayLabel}`}
                    value={hour.closeTime}
                    disabled={disabled}
                    onChange={(event) => onChange(day, { closeTime: event.target.value })}
                    className="h-9 w-full min-w-0 rounded-[10px] border border-white/[0.10] bg-[#141517] px-2 text-center text-[12px] font-medium text-[#F1F2F4] outline-none transition-colors focus:border-[#F96F62] disabled:opacity-50"
                  />
                </>
              ) : (
                <div className="col-span-2 flex items-center justify-center rounded-[10px] border border-dashed border-white/[0.10] bg-[#141517]/50 py-2">
                  <Text size="1" className="text-[#9499A1]">
                    Sin servicio
                  </Text>
                </div>
              )}

              <div className="flex items-center justify-center">
                <Switch
                  aria-label={`${isOpen ? 'Cerrar' : 'Abrir'} ${dayLabel}`}
                  checked={isOpen}
                  disabled={disabled}
                  color="tomato"
                  radius="full"
                  size="2"
                  onCheckedChange={(checked) => onChange(day, { isClosed: !checked })}
                  style={{ cursor: disabled ? 'not-allowed' : 'pointer' }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
