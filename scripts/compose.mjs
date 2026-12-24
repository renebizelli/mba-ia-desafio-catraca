import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const project = process.env.CATRACA_PROJECT || 'catraca';
export const webPort = process.env.WEB_PORT || '3080';

/** Runs docker compose in the project root and returns the exit code. */
export function compose(projectName, args) {
  const result = spawnSync('docker', ['compose', '-p', projectName, ...args], {
    cwd: root,
    stdio: 'inherit',
    env: { BUILDX_NO_DEFAULT_ATTESTATIONS: '1', ...process.env, WEB_PORT: webPort },
  });
  if (result.error) {
    console.error(`Não foi possível executar o docker: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}
