import fs from 'fs';

type Env = Record<string, string | undefined>;

/**
 * Read a secret from `NAME` or `NAME_FILE` (file contents, trailing newline trimmed).
 * Throws if both are set. Returns undefined if neither is set.
 */
export function readEnvSecret(name: string, env: Env = process.env): string | undefined {
  const direct = env[name];
  const file = env[`${name}_FILE`];
  if (direct !== undefined && direct !== '' && file !== undefined && file !== '') {
    throw new Error(`Both ${name} and ${name}_FILE are set; set only one.`);
  }
  if (file !== undefined && file !== '') {
    let content: string;
    try {
      content = fs.readFileSync(file, 'utf8');
    } catch {
      throw new Error(`Could not read ${name}_FILE (${file}).`);
    }
    return content.replace(/\r?\n+$/, '');
  }
  if (direct !== undefined && direct !== '') return direct;
  return undefined;
}
