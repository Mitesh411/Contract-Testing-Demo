// @ts-check

const provider = '<rootDir>/apps/provider/tests';
const consumer = '<rootDir>/apps/consumer/tests';

const typescript = {
  testEnvironment: 'node',
  // `npm run typecheck` covers types, so the tests only need transpiling.
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }] },
};
const withDatabase = {
  globalSetup: `${provider}/support/global-setup.ts`,
  globalTeardown: `${provider}/support/global-teardown.ts`,
};

// Each suite is run by its own npm script and gets its own report file.
const selected = process.argv.indexOf('--selectProjects');
const suite = (selected >= 0 && process.argv[selected + 1]) || 'all';

/** @type {import('jest').Config} */
module.exports = {
  testTimeout: 60_000,
  reporters: [
    'default',
    [
      'jest-html-reporter',
      {
        pageTitle: `API contract testing demo: ${suite}`,
        outputPath: `reports/jest/${suite}.html`,
        includeFailureMsg: true,
      },
    ],
  ],
  projects: [
    {
      ...typescript,
      displayName: 'unit',
      testMatch: [`${provider}/unit/**/*.test.ts`, `${consumer}/unit/**/*.test.ts`],
    },
    {
      ...typescript,
      ...withDatabase,
      displayName: 'integration',
      testMatch: [`${provider}/integration/**/*.test.ts`],
    },
    {
      ...typescript,
      displayName: 'consumer-contract',
      globalSetup: `${consumer}/contract/remove-old-pact.ts`,
      testMatch: [`${consumer}/contract/**/*.pact.test.ts`],
    },
    {
      ...typescript,
      ...withDatabase,
      displayName: 'provider-contract',
      testMatch: [`${provider}/contract/**/*.test.ts`],
    },
    {
      ...typescript,
      displayName: 'compatibility',
      testMatch: [`${provider}/compatibility/**/*.test.ts`],
    },
  ],
};
