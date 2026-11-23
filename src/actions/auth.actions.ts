'use server';

import bcrypt from 'bcryptjs';
import type {
  ActionResult,
  AuditLogEntry,
  AuthSession,
  DataSourceMode,
  LoginInput,
  RegisterInput,
  UserRole,
} from '@/types/karta';
import { fail, ok } from '@/lib/action-result';
import {
  createUserAccount,
  findSeedUserByRole,
  findUserByEmail,
  findUserById,
  getDataSourceMode,
  getRecentAuditLogs,
  recordAuditLog,
} from '@/lib/db';
import {
  clearSessionCookie,
  getSessionPayload,
  setSessionCookie,
} from '@/lib/session';
import {
  isUserRole,
  validateLoginInput,
  validateRegisterInput,
} from '@/lib/validation';

export async function getDbStatusAction(): Promise<
  ActionResult<{ dataSource: DataSourceMode; connected: boolean }>
> {
  try {
    const dataSource = await getDataSourceMode();
    return ok({
      dataSource,
      connected: dataSource === 'mysql-spider',
    });
  } catch {
    return ok({
      dataSource: 'demo-memory',
      connected: false,
    });
  }
}

export async function getCurrentUserAction(): Promise<
  ActionResult<AuthSession | null>
> {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return ok(null);
    }

    const found = await findUserById(payload.userId);
    if (!found) {
      await clearSessionCookie();
      return ok(null);
    }

    const dataSource = await getDataSourceMode();
    return ok({
      user: found.user,
      dataSource,
    });
  } catch {
    return fail('INTERNAL_ERROR', 'No se pudo obtener la sesión actual.');
  }
}

export async function loginAction(
  input: LoginInput,
): Promise<ActionResult<AuthSession>> {
  const validation = validateLoginInput(input);
  if (!validation.valid) {
    return fail('VALIDATION_ERROR', validation.message, validation.fieldErrors);
  }

  try {
    const found = await findUserByEmail(validation.data.email);
    if (!found) {
      return fail('UNAUTHORIZED', 'Correo o contraseña incorrectos.');
    }

    const passwordMatches = await bcrypt.compare(
      validation.data.password,
      found.passwordHash,
    );
    if (!passwordMatches) {
      return fail('UNAUTHORIZED', 'Correo o contraseña incorrectos.');
    }

    await setSessionCookie(found.user.id, found.user.role);
    await recordAuditLog({
      actorId: found.user.id,
      actorRole: found.user.role,
      actionType: 'LOGIN',
      tableName: 'users_auth',
      recordId: found.user.id,
      summary: `Inicio de sesión de ${found.user.email} (${found.user.role})`,
    });

    const dataSource = await getDataSourceMode();
    return ok({
      user: found.user,
      dataSource,
    });
  } catch {
    return fail('INTERNAL_ERROR', 'Error al iniciar sesión.');
  }
}

export async function registerAction(
  input: RegisterInput,
): Promise<ActionResult<AuthSession>> {
  const validation = validateRegisterInput(input);
  if (!validation.valid) {
    return fail('VALIDATION_ERROR', validation.message, validation.fieldErrors);
  }

  try {
    const existing = await findUserByEmail(validation.data.email);
    if (existing) {
      return fail('CONFLICT', 'Ya existe una cuenta registrada con ese correo.', {
        email: 'Este correo ya está registrado.',
      });
    }

    const passwordHash = await bcrypt.hash(validation.data.password, 10);
    const createdUser = await createUserAccount({
      fullName: validation.data.fullName,
      email: validation.data.email,
      passwordHash,
      role: validation.data.role,
    });

    await setSessionCookie(createdUser.id, createdUser.role);
    await recordAuditLog({
      actorId: createdUser.id,
      actorRole: createdUser.role,
      actionType: 'REGISTER',
      tableName: 'users_auth',
      recordId: createdUser.id,
      summary: `Registro vertical (auth + profile) de ${createdUser.email} como ${createdUser.role}`,
    });

    const dataSource = await getDataSourceMode();
    return ok({
      user: createdUser,
      dataSource,
    });
  } catch {
    return fail('INTERNAL_ERROR', 'No se pudo completar el registro.');
  }
}

export async function logoutAction(): Promise<ActionResult<{ ok: true }>> {
  try {
    await clearSessionCookie();
    return ok({ ok: true });
  } catch {
    return fail('INTERNAL_ERROR', 'No se pudo cerrar la sesión.');
  }
}

export async function switchDemoRoleAction(
  role: UserRole,
): Promise<ActionResult<AuthSession>> {
  if (!isUserRole(role)) {
    return fail('VALIDATION_ERROR', 'Rol demo inválido.');
  }

  try {
    const previousSession = await getSessionPayload();
    const target = await findSeedUserByRole(role);
    if (!target) {
      return fail(
        'NOT_FOUND',
        `No existe una cuenta semilla configurada para el rol ${role}.`,
      );
    }

    await setSessionCookie(target.user.id, target.user.role);
    await recordAuditLog({
      actorId: target.user.id,
      actorRole: target.user.role,
      actionType: 'ROLE_SWITCH',
      tableName: 'v_users_unified',
      recordId: target.user.id,
      summary: `Cambio de rol demo (${previousSession?.role ?? 'guest'} -> ${target.user.role}) para ${target.user.email}`,
    });

    const dataSource = await getDataSourceMode();
    return ok({
      user: target.user,
      dataSource,
    });
  } catch {
    return fail('INTERNAL_ERROR', 'No se pudo cambiar el rol demo.');
  }
}

export async function getRecentAuditLogsAction(
  limit = 25,
): Promise<ActionResult<AuditLogEntry[]>> {
  try {
    const safeLimit = Number.isFinite(limit) ? limit : 25;
    const logs = await getRecentAuditLogs(safeLimit);
    return ok(logs);
  } catch {
    return fail('DATABASE_ERROR', 'No se pudo consultar la bitácora de auditoría.');
  }
}
