import { expect, test } from './mock.ts'

test('dashboard loads with the workspace projects', async ({ page, mock }) => {
  void mock
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // Sectors start closed, so look for the sector the project sits in.
  await expect(page.getByRole('region', { name: 'Projects' }).getByRole('button', { name: /National Engagement/ })).toBeVisible()
})

test('command palette finds a task and opens it', async ({ page, mock, isMobile }) => {
  void mock
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  if (isMobile) await page.getByRole('button', { name: 'Search' }).click()
  else await page.keyboard.press('Control+k')
  const box = page.getByRole('combobox')
  await expect(box).toBeFocused()
  await box.fill('homepage')
  await page.getByRole('option', { name: /Write homepage copy/ }).click()
  await expect(page).toHaveURL(/projects\/w1\/tasks\?task=t2/)
  await expect(page.getByRole('dialog').getByLabel('Title')).toHaveValue('Write homepage copy')
})

test('keyboard shortcuts: ? shows the list, g then p goes to Projects', async ({ page, mock, isMobile }) => {
  test.skip(isMobile, 'Keyboard shortcuts are for desktop.')
  void mock
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.keyboard.press('Shift+?')
  await expect(page.getByRole('dialog', { name: /Keyboard shortcuts/i })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('g')
  await page.keyboard.press('p')
  await expect(page).toHaveURL(/#\/projects$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible()
})

test('pages fit a phone screen without sideways scrolling', async ({ page, mock, isMobile }) => {
  test.skip(!isMobile, 'Phone layout check.')
  void mock
  for (const path of ['#/', '#/projects', '#/projects/w1', '#/kanban', '#/calendar', '#/settings']) {
    await page.goto('./' + path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, path).toBeLessThanOrEqual(0)
  }
})
