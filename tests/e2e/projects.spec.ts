import { expect, test } from './mock.ts'

test('projects are grouped by sector, and a sector can be collapsed or picked', async ({ page, mock }) => {
  void mock
  await page.goto('./#/projects')
  const table = page.getByRole('table')
  const national = table.getByRole('button', { name: /National Engagement/ })
  await expect(national).toHaveAttribute('aria-expanded', 'true')
  await expect(table.getByRole('link', { name: 'Website redesign' })).toBeVisible()

  await national.click()
  await expect(national).toHaveAttribute('aria-expanded', 'false')
  await expect(table.getByRole('link', { name: 'Website redesign' })).toHaveCount(0)
  await expect(table.getByRole('link', { name: 'Annual audit' })).toBeVisible()

  // The collapsed sector stays collapsed after a reload.
  await page.reload()
  await expect(page.getByRole('table').getByRole('button', { name: /National Engagement/ })).toHaveAttribute('aria-expanded', 'false')

  // A sector chip shows only that sector.
  await page.getByRole('navigation', { name: 'Sectors' }).getByRole('button', { name: /OLC Administration/ }).click()
  await expect(page.getByRole('table').getByRole('button', { name: /National Engagement/ })).toHaveCount(0)
  await expect(page.getByRole('table').getByRole('link', { name: 'Annual audit' })).toBeVisible()
})

test('with no sectors yet, a dismissible tip explains how to group projects', async ({ page, mock }) => {
  for (const p of mock.data.projects) p.sector = ''
  await page.goto('./#/projects')
  const tip = page.getByText('Group projects by sector:')
  await expect(tip).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Sectors' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Dismiss the sector tip' }).click()
  await expect(tip).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('table')).toBeVisible()
  await expect(page.getByText('Group projects by sector:')).toHaveCount(0)
})

test('the tip is not shown once a project has a sector', async ({ page, mock }) => {
  void mock
  await page.goto('./#/projects')
  await expect(page.getByRole('navigation', { name: 'Sectors' })).toBeVisible()
  await expect(page.getByText('Group projects by sector:')).toHaveCount(0)
})
