import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import eslintConfigPrettier from 'eslint-config-prettier';

const eslintConfig = [
  {
    ignores: [
      '.next/**',
      '.next-e2e/**',
      'node_modules/**',
      'public/sw.js',
      'public/sw.js.map',
      'public/swe-worker-*.js',
      'designs/**',
      'assets/**',
      'playwright-report/**',
      'test-results/**',
      'next-env.d.ts',
    ],
  },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/lib/supabase/admin', '**/lib/supabase/admin'],
              message:
                'Supabase admin client uses the service role key and is server-only.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/app/api/**/*.ts', 'src/lib/supabase/admin.ts'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  eslintConfigPrettier,
];

export default eslintConfig;
