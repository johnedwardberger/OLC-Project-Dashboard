import { expect, test } from './mock.ts'

test('projects are grouped by sector, and a sector can be collapsed or picked', async ({ page, mock }) => {
  void mock
  await page.goto('./#/projects')
  const table = page.getByRole('table')
  const national = table.getByRole('button', { name: /National Engagement/ })
  // Sectors start closed.
  await expect(national).toHaveAttribute('aria-expanded', 'false')
  await expect(table.getByRole('link', { name: 'Website redesign' })).toHaveCount(0)

  await national.click()
  await expect(national).toHaveAttribute('aria-expanded', 'true')
  await expect(table.getByRole('link', { name: 'Website redesign' })).toBeVisible()
  await expect(table.getByRole('link', { name: 'Annual audit' })).toHaveCount(0)

  // The opened sector stays open after a reload.
  await page.reload()
  await expect(page.getByRole('table').getByRole('button', { name: /National Engagement/ })).toHaveAttribute('aria-expanded', 'true')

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

test('the dashboard lists projects by sector with details folded in', async ({ page, mock }) => {
  void mock
  await page.goto('./')
  const panel = page.getByRole('region', { name: 'Projects' })
  const sector = panel.getByRole('button', { name: /National Engagement/ })
  // Sectors start closed, with their health still showing.
  await expect(sector).toHaveAttribute('aria-expanded', 'false')
  await expect(panel.getByText('1 at risk')).toBeVisible()
  await expect(panel.getByRole('link', { name: 'Website redesign' })).toHaveCount(0)

  // An opened sector stays open after a reload.
  await sector.click()
  await page.reload()
  await expect(panel.getByRole('button', { name: /National Engagement/ })).toHaveAttribute('aria-expanded', 'true')

  // Details open in place.
  await panel.getByRole('button', { name: 'Show details for Website redesign' }).click()
  await expect(panel.getByText('Latest update')).toBeVisible()

  // Closing it again is remembered too.
  await sector.click()
  await expect(panel.getByRole('link', { name: 'Website redesign' })).toHaveCount(0)
  await page.reload()
  await expect(panel.getByRole('button', { name: /National Engagement/ })).toHaveAttribute('aria-expanded', 'false')

})
