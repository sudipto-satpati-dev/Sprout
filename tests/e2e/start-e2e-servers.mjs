import { spawn } from 'node:child_process';
import { startMockSupabaseServer } from './mock-supabase.mjs';

const MOCK_PORT = 54399;
const APP_PORT = 3100;
const useLiveSupabase = process.env.RUN_E2E_LIVE === 'true';

async function main() {
  let mockServer = null;
  if (!useLiveSupabase) {
    mockServer = await startMockSupabaseServer(MOCK_PORT);
    console.log(`[e2e] Mock Supabase ready on http://127.0.0.1:${MOCK_PORT}`);
  }

  const nextEnv = {
    ...process.env,
    PORT: String(APP_PORT),
    NEXT_DIST_DIR: '.next-e2e',
    ...(useLiveSupabase
      ? {}
      : {
          NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: 'mock-anon-key',
          SUPABASE_SERVICE_ROLE_KEY: 'mock-service-role-key',
          GEMINI_API_KEY: '',
          SENTRY_DSN: '',
          NEXT_PUBLIC_SENTRY_DSN: '',
        }),
  };

  const nextBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const nextProc = spawn(
    nextBin,
    ['next', 'dev', '--webpack', '--port', String(APP_PORT)],
    {
      env: nextEnv,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    },
  );

  const shutdown = () => {
    nextProc.kill('SIGTERM');
    if (mockServer) mockServer.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  nextProc.on('exit', (code) => {
    if (mockServer) mockServer.close();
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
