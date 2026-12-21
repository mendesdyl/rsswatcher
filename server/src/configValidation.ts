/**
 * Pure validation for incoming POST /api/config bodies.
 * Returns a list of human-readable problems; an empty list means the body is valid.
 */

const NTFY_PRIORITY_NAMES = ['urgent', 'high', 'default', 'low', 'min'];

export function isHttpUrl(value: unknown): boolean {
  if (typeof value !== 'string' || value.trim() === '') return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidPriority(value: unknown): boolean {
  if (typeof value === 'string') {
    if (NTFY_PRIORITY_NAMES.includes(value)) return true;
    return /^[1-5]$/.test(value);
  }
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 5;
}

export function validateAppConfig(body: unknown): string[] {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return ['Request body must be a JSON object'];
  }
  const config = body as Record<string, unknown>;
  const errors: string[] = [];

  if (!Array.isArray(config.feeds)) {
    errors.push('feeds must be an array');
  } else {
    config.feeds.forEach((feed: unknown, index: number) => {
      const label = `feeds[${index}]`;
      if (typeof feed !== 'object' || feed === null || Array.isArray(feed)) {
        errors.push(`${label} must be an object`);
        return;
      }
      const f = feed as Record<string, unknown>;
      if (!isHttpUrl(f.url)) {
        errors.push(`${label}.url must be a valid http or https URL`);
      }
      if (f.title !== undefined && typeof f.title !== 'string') {
        errors.push(`${label}.title must be a string`);
      }
      if (!Array.isArray(f.keywords) || !f.keywords.every(k => typeof k === 'string')) {
        errors.push(`${label}.keywords must be an array of strings`);
      }
      const settings = f.notificationSettings;
      if (settings !== undefined && settings !== null && typeof settings === 'object') {
        const s = settings as Record<string, unknown>;
        if (s.ntfyTopic !== undefined && typeof s.ntfyTopic !== 'string') {
          errors.push(`${label}.notificationSettings.ntfyTopic must be a string`);
        }
        if (s.priority !== undefined && !isValidPriority(s.priority)) {
          errors.push(`${label}.notificationSettings.priority must be one of urgent, high, default, low, min, or an integer from 1 to 5`);
        }
      }
    });
  }

  if (!isHttpUrl(config.ntfyServerAddress)) {
    errors.push('ntfyServerAddress must be a valid http or https URL');
  }

  if (!Number.isInteger(config.checkIntervalMinutes) || (config.checkIntervalMinutes as number) < 1) {
    errors.push('checkIntervalMinutes must be a positive integer');
  }

  if (config.defaultNtfyTopic !== undefined && typeof config.defaultNtfyTopic !== 'string') {
    errors.push('defaultNtfyTopic must be a string');
  }

  return errors;
}
