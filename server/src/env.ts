import fs from 'fs';

/**
 * Read a secret from the environment. Supports `NAME` and `NAME_FILE`
 * (the latter names a file whose contents, minus trailing newlines, are the value).
 * Returns undefined when neither is set (or the value is empty).
 * Throws when both are set.
 */
export function readEnvSecret(
  name: string,
  env: NodeJS.ProcessEnv = process.env
): string | undefined {
  const direct = env[name];
  const filePath = env[`${name}_FILE`];
  if (direct !== undefined && direct !== '' && filePath !== undefined && filePath !== '') {
    throw new Error(`Both ${name} and ${name}_FILE are set; set only one.`);
  }
  if (filePath !== undefined && filePath !== '') {
    let contents: string;
    try {
      contents = fs.readFileSync(filePath, 'utf8');
    } catch (error) {
      throw new Error(
        `Could not read ${name}_FILE (${filePath}): ${error instanceof Error ? error.message : String(error)}`
      );
    }
    const value = contents.replace(/[\r\n]+$/, '');
    return value === '' ? undefined : value;
  }
  return direct === undefined || direct === '' ? undefined : direct;
}
