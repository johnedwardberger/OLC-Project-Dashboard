import { resolve } from 'node:path'
import { expect, test } from './mock.ts'

test('an admin can upload contacts from Excel into the directory', async ({ page, mock }) => {
  mock.data.contacts = [
    {
      id: 'c-existing',
      project_id: null,
      name: 'Hannah Weiss',
      role: '',
      organization: '',
      email: 'hannah.weiss@riverarts.example',
      phone: '',
      notes: '',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      created_by: null,
    },
  ] as never
  await page.goto('./#/settings?tab=workspace')
  await page.getByRole('button', { name: 'Upload Excel' }).click()
  const dialog = page.getByRole('dialog', { name: 'Upload contacts from Excel' })
  await dialog.locator('input[type=file]').setInputFiles(resolve(import.meta.dirname, '../fixtures/sample-contacts.xlsx'))
  await expect(dialog.getByText('sample-contacts.xlsx')).toBeVisible()
  await dialog.getByRole('button', { name: 'Next: match columns' }).click()

  await expect(dialog.getByLabel('Import “E-mail Address” as')).toHaveValue('email')
  await expect(dialog.getByLabel('Import “Internal ID” as')).toHaveValue('')
  // Two columns on one field blocks the import until it's fixed.
  await dialog.getByLabel('Import “Comments” as').selectOption('email')
  await expect(dialog.getByRole('alert')).toContainText('Email is chosen for more than one column')
  await expect(dialog.getByRole('button', { name: 'Next: preview' })).toBeDisabled()
  await dialog.getByLabel('Import “Comments” as').selectOption('notes')
  await dialog.getByRole('button', { name: 'Next: preview' }).click()

  await expect(dialog.getByText('4 contacts to import')).toBeVisible()
  await expect(dialog.getByText('2 duplicates to skip')).toBeVisible()
  await expect(dialog.getByText('2 rows with errors to skip')).toBeVisible()
  await dialog.getByRole('button', { name: 'Confirm: import 4 contacts' }).click()

  await expect(dialog.getByText('4 contacts imported, 2 skipped as duplicates, 2 skipped due to errors.')).toBeVisible()
  await expect(dialog.getByText(/Row 8 \(Grace Liu\): Error. Email is missing/)).toBeVisible()
  const insert = mock.writes.find((w) => w.startsWith('POST /rest/v1/contacts'))!
  const body = JSON.parse(insert.slice(insert.indexOf('[')))
  expect(body.map((c: { email: string }) => c.email)).toEqual([
    'priya.raman@harborworks.example',
    'marcus.bell@cityplanning.example',
    'elena.ortiz@greenline.example',
    'tom.okafor@buildright.example',
  ])
  expect(body.every((c: { project_id: unknown }) => c.project_id === null)).toBe(true)
})
