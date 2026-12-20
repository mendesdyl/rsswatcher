import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

/** Write a file atomically: temp file in the same directory, then rename. */
export async function writeFileAtomic(filePath: string, data: string, mode = 0o644): Promise<void> {
  const dir = path.dirname(filePath);
  const tmp = path.join(dir, `.${path.basename(filePath)}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    await fs.promises.writeFile(tmp, data, { mode });
    await fs.promises.chmod(tmp, mode);
    await fs.promises.rename(tmp, filePath);
  } catch (error) {
    await fs.promises.rm(tmp, { force: true });
    throw error;
  }
}
