import electron from 'electron'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * A build made for one computer (scripts/install-local.mjs) has local.json among its resources: the YOGURT_ settings a
 * start from source gets from the terminal, which an icon can't give. What is already set wins. Releases have no such file.
 */
export function localSettings(json: string, env: NodeJS.ProcessEnv): void {
  let set: unknown
  try { set = JSON.parse(json) } catch { return }
  if (!set || typeof set !== 'object') return
  for (const [name, value] of Object.entries(set)) if (name.startsWith('YOGURT_') && typeof value === 'string') env[name] ??= value
}

// a default import, so plain Node (tests) can load this file too
if (electron.app?.isPackaged) {
  try { localSettings(readFileSync(join(process.resourcesPath, 'local.json'), 'utf8'), process.env) } catch { /* a release */ }
}
