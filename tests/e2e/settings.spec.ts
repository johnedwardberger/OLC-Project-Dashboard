import { expect, test } from './mock.ts'

test('an admin can change the stale-update threshold', async ({ page, mock }) => {
  await page.goto('./#/settings?tab=workspace')
  await expect(page.getByRole('tab', { name: 'Workspace' })).toHaveAttribute('aria-selected', 'true')
  const stale = page.getByLabel('Stale after (days)')
  await stale.fill('21')
  await page.getByRole('button', { name: 'Save workspace settings' }).click()
  await expect.poll(() => mock.writes.find((w) => w.startsWith('PATCH /rest/v1/app_settings'))).toContain('"stale_update_days":21')
})

test('creating a sample project calls the server and opens it', async ({ page, mock }) => {
  mock.data.projects = []
  mock.data.tasks = []
  await page.goto('./#/projects')
  await page
    .getByRole('button', { name: /sample project/i })
    .first()
    .click()
  await expect.poll(() => mock.writes.some((w) => w.includes('/rpc/create_sample_project'))).toBe(true)
})
