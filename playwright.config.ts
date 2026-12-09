import { defineConfig, devices } from '@playwright/test'

// End-to-end tests run the real app against a fake Supabase (see tests/e2e/mock.ts),
// so they need no database or network. Run with: npm run e2e
const PORT = 5199

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}/OLC-Project-Dashboard/`, trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // Tests a production build, the same code GitHub Pages serves.
    command: `npx vite build --outDir .e2e-dist --emptyOutDir && npx vite preview --outDir .e2e-dist --port ${PORT} --strictPort --bypass-lock`,
    timeout: 180_000,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    env: { VITE_SUPABASE_URL: 'https://e2e-mock.supabase.co', VITE_SUPABASE_ANON_KEY: 'e2e-anon-key' },
  },
})
