export function validateRequired(body: any, fields: string[]): string | null {
  for (const field of fields) {
    if (body[field] === undefined || body[field] === null) {
      return `Missing required field: ${field}`;
    }
  }
  return null;
}

export function validateStringField(value: unknown, name: string, maxLength = 1000): string | null {
  if (typeof value !== 'string') return `${name} must be a string`;
  if (value.length > maxLength) return `${name} exceeds max length ${maxLength}`;
  return null;
}
