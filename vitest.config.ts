import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react-swc';
import path from 'path';
import { readFileSync } from 'fs';

// Same as vite.config.ts; this config does not extend that one.
const { version } = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './tests/setup.ts',
    // Server tests run real scrypt (about 0.7 s a hash); several hashes in one test
    // passed 5 s whenever the full suite loaded the machine.
    testTimeout: 15_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      // Vitest 4 dropped `coverage.all`; without include, files no test imports go uncounted.
      include: ['src/**/*.{ts,tsx}', 'server/**/*.ts'],
      exclude: [
        'node_modules/',
        'tests/',
        '**/*.d.ts',
        '**/*.config.*',
        '**/dist/',
        '**/coverage/',
        '**/playwright-report/',
        '**/test-results/',
        // Vendored shadcn/ui, copied from upstream rather than authored here.
        // It is 26% of the source by line count and is presentational wrappers
        // over Radix primitives; testing it would measure upstream's work, not
        // ours. Anything moved out of here and given real logic should be
        // covered like any other file.
        'src/components/ui/**',
        // Storybook stories are documentation, run by Storybook, not the app.
        '**/*.stories.tsx',
        // Type-only modules compile to nothing meaningful to execute.
        'src/types/**',
        'src/vite-env.d.ts',
        // Build and documentation tooling. These are developer scripts run by
        // hand, never imported by the app, and never shipped in a bundle;
        // counting them would measure the toolbox rather than the product.
        'scripts/**',
      ],
      // Ratchet floor, not the goal. Set just under the measured coverage so
      // it cannot regress; raise them as suites land. Re-baselined on the move to
      // Vitest 4, whose AST-aware v8 remapping measures stricter than Vitest 2
      // did (88/87/80/88 before, same tests). Branches and functions are now
      // under the project's 80% standard and need suites to climb back.
      thresholds: {
        statements: 80,
        branches: 74,
        functions: 78,
        lines: 81,
      },
    },
    include: ['tests/**/*.{test,spec}.{ts,tsx}', 'src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['tests/e2e/**', 'tests/e2e-server/**', '**/node_modules/**', '**/dist/**'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
