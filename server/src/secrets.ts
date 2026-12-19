import fs from 'fs';
import path from 'path';
import { writeFileAtomic } from './atomicWrite.js';

export interface Secrets {
  ntfySecret?: string;
}

export function readSecrets(dataDir: string): Secrets {
  const file = path.join(dataDir, 'secrets.json');
  try {
    if (!fs.existsSync(file)) return {};
    return JSON.parse(fs.readFileSync(file, 'utf8')) as Secrets;
  } catch {
    // Do not include file contents in the error.
    console.error('Error reading secrets.json');
    return {};
  }
}

export async function writeSecrets(dataDir: string, secrets: Secrets): Promise<void> {
  await writeFileAtomic(path.join(dataDir, 'secrets.json'), JSON.stringify(secrets, null, 2), 0o600);
}
