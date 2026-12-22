import decodeApiKey from './decode_api_key.ts';

export class InputError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function credentials(headers: Headers) {
  const email = headers.get('email');
  const password = headers.get('password');
  const key = headers.get('x-api-key');
  if (key && (email || password)) {
    throw new InputError('Use one credential format per request.');
  }
  const pair = key ? decodeApiKey(key) : { email, password };
  if (!pair || typeof pair.email !== 'string' || !pair.email.trim() ||
      typeof pair.password !== 'string' || !pair.password) {
    throw new InputError('Authentication required', 401);
  }
  return { email: pair.email.trim(), password: pair.password };
}

export function textField(value: unknown, name: string, limit = 4096): string {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) {
    throw new InputError(`${name} must contain 1 to ${limit} characters`);
  }
  return value.trim();
}

export function count(value: unknown, fallback: number, min: number, max: number) {
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new InputError(`Expected an integer from ${min} to ${max}`);
  }
  return value;
}

export function parseFilter(value: unknown): Record<string, string[]> | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new InputError('filter must be a field map');
  }
  const entries = Object.entries(value);
  if (entries.length > 16) throw new InputError('Too many filter fields');
  const result: Record<string, string[]> = Object.create(null);
  for (const [name, choices] of entries) {
    if (!/^[a-zA-Z][a-zA-Z0-9_.]{0,63}$/.test(name) ||
        ['constructor', 'prototype'].includes(name)) {
      throw new InputError('Invalid filter name');
    }
    if (!Array.isArray(choices) || choices.length < 1 || choices.length > 64) {
      throw new InputError('Expected 1 to 64 filter choices');
    }
    result[name] = [...new Set(choices.map(item => textField(item, name, 256)))];
  }
  return entries.length ? result : undefined;
}

export function searchParams(body: Record<string, unknown>) {
  return {
    query: textField(body.query, 'query'),
    filter: parseFilter(body.filter),
    topK: count(body.topK, 5, 1, 50),
    extK: count(body.extK, 0, 0, 10),
  };
}

export function partition(value: unknown): string {
  const day = textField(value, 'date', 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new InputError('Use YYYY-MM-DD');
  }
  const parsed = new Date(day + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) {
    throw new InputError('Invalid partition date');
  }
  return day;
}
