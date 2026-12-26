import { API_URL } from './config';
import type { Answers, RegistrationResult, SignupFlow, SignupVariant } from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
  }

  /** Field errors returned by the API on 400, keyed by field. */
  get fieldErrors(): Record<string, string> {
    const errors = (this.body as { errors?: { field: string; message: string }[] })?.errors;
    return Object.fromEntries((errors ?? []).map((e) => [e.field, e.message]));
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new ApiError(`Can't reach the API at ${API_URL}`, 0, null);
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      (body as { message?: string })?.message ?? `Request failed with status ${res.status}`;
    throw new ApiError(String(message), res.status, body);
  }
  return body as T;
}

export function fetchSignupFlow(distinctId: string): Promise<SignupFlow> {
  return request(`/signup/flow?distinctId=${encodeURIComponent(distinctId)}`);
}

export function createRegistration(input: {
  distinctId: string;
  variant: SignupVariant;
  answers: Answers;
  durationMs: number;
}): Promise<RegistrationResult> {
  return request('/signup/registrations', { method: 'POST', body: JSON.stringify(input) });
}
