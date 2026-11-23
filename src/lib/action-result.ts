import type {
  ActionErrorCode,
  ActionFailure,
  ActionResult,
  ActionSuccess,
} from '@/types/karta';

export function ok<T>(data: T): ActionSuccess<T> {
  return {
    ok: true,
    data,
  };
}

export function fail(
  code: ActionErrorCode,
  message: string,
  fieldErrors?: Record<string, string>,
): ActionFailure {
  if (fieldErrors && Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      code,
      message,
      fieldErrors,
    };
  }
  return {
    ok: false,
    code,
    message,
  };
}

export function isActionSuccess<T>(
  result: ActionResult<T>,
): result is ActionSuccess<T> {
  return result.ok;
}
