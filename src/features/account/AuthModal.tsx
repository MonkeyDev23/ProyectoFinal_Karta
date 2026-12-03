'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button, Flex } from '@radix-ui/themes';
import { Compass, Lock, Mail, Store, User as UserIcon } from 'lucide-react';
import type { RegisterRole } from '@/types/karta';
import { KartaModal, KartaSegmented } from '@/components/ui';
import {
  useLoginMutation,
  useRegisterMutation,
} from '@/hooks/use-karta-queries';

type AuthMode = 'login' | 'register';

export interface AuthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: AuthMode;
  onAuthenticated?: () => void;
}

export function AuthModal({
  open,
  onOpenChange,
  initialMode = 'login',
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [fullName, setFullName] = useState<string>('');
  const [role, setRole] = useState<RegisterRole>('explorer');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loginMutation = useLoginMutation();
  const registerMutation = useRegisterMutation();

  const isBusy = loginMutation.isPending || registerMutation.isPending;

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setErrorMessage(null);
  }, [open, initialMode]);

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
  };

  const handleSuccess = () => {
    setErrorMessage(null);
    setPassword('');
    onOpenChange(false);
    onAuthenticated?.();
  };

  const handleLoginSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    loginMutation.mutate(
      { email: email.trim(), password },
      {
        onSuccess: handleSuccess,
        onError: (err) => setErrorMessage(err.message),
      },
    );
  };

  const handleRegisterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    if (fullName.trim().length < 2) {
      setErrorMessage('Ingresa tu nombre completo (mínimo 2 caracteres).');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    registerMutation.mutate(
      {
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
      },
      {
        onSuccess: handleSuccess,
        onError: (err) => setErrorMessage(err.message),
      },
    );
  };

  return (
    <KartaModal
      open={open}
      onOpenChange={handleOpenChange}
      title={mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta en Karta'}
      description={
        mode === 'login'
          ? 'Accede a tus favoritos, locales y registro de actividad.'
          : 'Elige tu rol y descubre menús reales en Baja California.'
      }
      maxWidth="sm"
    >
      <div className="space-y-4">
        <KartaSegmented<AuthMode>
          value={mode}
          onChange={(nextMode) => {
            setMode(nextMode);
            setErrorMessage(null);
          }}
          ariaLabel="Modo de autenticación"
          options={[
            { value: 'login', label: 'Iniciar sesión' },
            { value: 'register', label: 'Crear cuenta' },
          ]}
        />

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-[#F96F62]/40 bg-[#F96F62]/12 px-3 py-2.5 text-[12px] text-[#FFA399]"
          >
            {errorMessage}
          </div>
        ) : null}

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="karta-login-email"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                Correo electrónico
              </label>
              <div className="relative">
                <Mail
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9499A1]"
                />
                <input
                  id="karta-login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ava@karta.app"
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] pl-9 pr-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none transition-colors focus:border-[#F96F62]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="karta-login-password"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9499A1]"
                />
                <input
                  id="karta-login-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] pl-9 pr-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none transition-colors focus:border-[#F96F62]"
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="solid"
              color="tomato"
              size="3"
              radius="large"
              disabled={isBusy}
              loading={loginMutation.isPending}
              className="w-full"
              style={{
                width: '100%',
                backgroundColor: '#F96F62',
                color: '#FFFFFF',
                cursor: isBusy ? 'wait' : 'pointer',
              }}
            >
              Entrar a Karta
            </Button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="karta-register-name"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                Nombre completo
              </label>
              <div className="relative">
                <UserIcon
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9499A1]"
                />
                <input
                  id="karta-register-name"
                  type="text"
                  required
                  minLength={2}
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. Valeria Morales"
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] pl-9 pr-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none transition-colors focus:border-[#F96F62]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="karta-register-email"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                Correo electrónico
              </label>
              <div className="relative">
                <Mail
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9499A1]"
                />
                <input
                  id="karta-register-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] pl-9 pr-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none transition-colors focus:border-[#F96F62]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="karta-register-password"
                className="block text-[12px] font-medium text-[#F1F2F4]"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9499A1]"
                />
                <input
                  id="karta-register-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#141517] pl-9 pr-3 text-[13px] text-[#F1F2F4] placeholder:text-[#9499A1] outline-none transition-colors focus:border-[#F96F62]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[12px] font-medium text-[#F1F2F4]">
                ¿Cómo usarás Karta?
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRole('explorer')}
                  className={`flex flex-col items-start gap-1 rounded-[14px] border p-3 text-left transition-all cursor-pointer ${
                    role === 'explorer'
                      ? 'border-[#F96F62] bg-[#F96F62]/12'
                      : 'border-white/[0.08] bg-[#1E2023] hover:border-white/[0.16]'
                  }`}
                >
                  <Flex align="center" gap="2">
                    <Compass
                      size={16}
                      className={
                        role === 'explorer' ? 'text-[#F96F62]' : 'text-[#9499A1]'
                      }
                    />
                    <span className="text-[12px] font-bold text-[#F1F2F4]">
                      Explorador
                    </span>
                  </Flex>
                  <span className="text-[11px] leading-snug text-[#9499A1]">
                    Descubre menús y guarda favoritos
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setRole('owner')}
                  className={`flex flex-col items-start gap-1 rounded-[14px] border p-3 text-left transition-all cursor-pointer ${
                    role === 'owner'
                      ? 'border-[#F96F62] bg-[#F96F62]/12'
                      : 'border-white/[0.08] bg-[#1E2023] hover:border-white/[0.16]'
                  }`}
                >
                  <Flex align="center" gap="2">
                    <Store
                      size={16}
                      className={
                        role === 'owner' ? 'text-[#F96F62]' : 'text-[#9499A1]'
                      }
                    />
                    <span className="text-[12px] font-bold text-[#F1F2F4]">
                      Dueño
                    </span>
                  </Flex>
                  <span className="text-[11px] leading-snug text-[#9499A1]">
                    Publica tu local y gestiona tu menú
                  </span>
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="solid"
              color="tomato"
              size="3"
              radius="large"
              disabled={isBusy}
              loading={registerMutation.isPending}
              style={{
                width: '100%',
                backgroundColor: '#F96F62',
                color: '#FFFFFF',
                cursor: isBusy ? 'wait' : 'pointer',
              }}
            >
              Crear mi cuenta
            </Button>
          </form>
        )}
      </div>
    </KartaModal>
  );
}
