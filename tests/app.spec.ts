import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
async function signIn(p: Page, role: string) {
  await p.goto('/login')
  await p.getByRole('button', { name: role, exact: true }).click()
  await expect(p.getByRole('heading', { name: 'Contributions', exact: true })).toBeVisible()
}
async function confirm(p: Page) {
  await p.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click()
}
test('guest filters and shareable URLs, mobile, accessibility', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('article.card')).toHaveCount(3)
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  await page.getByRole('searchbox').fill('beds')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.locator('article.card')).toHaveCount(1)
  await page.getByRole('link', { name: /Hospital beds/ }).click()
  await expect(page.getByRole('heading', { name: 'Help needed' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Adjustable beds' })).toBeVisible()
  await page.getByRole('link', { name: 'Sign in to help' }).click()
  await expect(page).toHaveURL(/login/)
  await page.goto('/dashboard/admin')
  await expect(page).toHaveURL(/login/)
})
test('role isolation, saves and member offer', async ({ page, browserName }) => {
  await signIn(page, 'Member')
  await page.goto('/dashboard/admin')
  await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible()
  await page.goto('/needs?q=mangrove')
  await page.getByRole('button', { name: 'Save request' }).click()
  await expect(page.getByRole('button', { name: 'Remove from saved' })).toBeVisible()
  await page.goto('/dashboard/saved')
  await page.getByRole('link', { name: 'Mangrove restoration volunteers' }).click()
  await page.getByRole('button', { name: 'Offer help' }).click()
  await page.getByLabel('Message to requester').fill('Morning ' + browserName)
  await page.getByRole('dialog').getByRole('button', { name: 'Offer help' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goto('/dashboard/outgoing')
  const row = page.locator('article').filter({ hasText: 'Morning ' + browserName })
  await expect(row.getByText('pledged', { exact: true })).toBeVisible()
  await row.getByRole('button', { name: 'Cancel pledge' }).click()
  await confirm(page)
  await expect(row.getByText('cancelled', { exact: true })).toBeVisible()
  await page.goto('/dashboard/saved')
  await page.getByRole('button', { name: 'Remove from saved' }).click()
  await expect(page.locator('article.card')).toHaveCount(0)
})
test('verification evidence, review and nonstaff access', async ({ page, browser, browserName }) => {
  const label = 'Local learning group ' + browserName
  await signIn(page, 'Member')
  await page.goto('/dashboard/applications')
  await page.getByRole('button', { name: 'Start verification' }).click()
  const dlg = page.getByRole('dialog')
  await dlg.getByLabel('Requester type').selectOption('School')
  for (const [name, value] of Object.entries({
    name: label,
    reference: 'Demo reference',
    contact: 'Independent coordinator',
    statement: 'Authorized test coordinator',
  }))
    await dlg.locator('[name=' + name + ']').fill(value)
  await dlg.getByRole('button', { name: 'Start verification' }).click()
  const app = page.locator('article').filter({ hasText: label })
  await app.getByRole('button', { name: 'Upload authorization' }).click()
  await dlg.locator('input[type=file]').setInputFiles('tests/example.jpg')
  await dlg.getByRole('button', { name: 'Upload authorization' }).click()
  await expect(app.getByRole('button', { name: 'authorization 1', exact: true })).toBeVisible()
  await app.getByRole('button', { name: 'Submit application' }).click()
  await confirm(page)
  await expect(app.locator('.tag')).toHaveText('submitted')
  const staff = await browser.newPage()
  await signIn(staff, 'Moderator')
  await staff.goto('/dashboard/verification')
  const row = staff.locator('article').filter({ hasText: label })
  for (const action of ['Assign to me', 'approved']) {
    await row.getByRole('button', { name: action, exact: true }).click()
    const modal = staff.getByRole('dialog')
    for (const box of await modal.getByRole('checkbox').all()) await box.check()
    await modal.locator('[name=reason]').fill('Criteria checked')
    await modal.locator('[name=notes]').fill('Internal only')
    await modal.getByRole('button', { name: action, exact: true }).click()
    await expect(modal).toHaveCount(0)
  }
  await page.reload()
  await expect(app.locator('.tag')).toHaveText('approved')
  await expect(page.getByText('Internal only')).toHaveCount(0)
  await staff.close()
})
test('network failure and recovery', async ({ page }) => {
  await page.route('**/demo', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByRole('alert')).toBeVisible()
  await page.unroute('**/demo')
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.locator('article.card')).toHaveCount(3)
})
test('moderated publication and handover across three sessions', async ({ page, browser, browserName }) => {
  const title = 'Learning materials ' + browserName
  const requester = page,
    moderator = await browser.newPage(),
    member = await browser.newPage()
  await signIn(requester, 'Requester')
  await requester.goto('/dashboard/mine')
  await requester.getByRole('button', { name: 'Create request' }).click()
  const editor = requester.getByRole('dialog')
  for (const [key, value] of Object.entries({
    title,
    description: 'Reusable drawing supplies',
    justification: 'New learning centre',
    deadline: new Date(Date.now() + 864000000).toISOString().slice(0, 10),
    location: 'Town centre',
    arrangements: 'Weekdays at noon',
    label: 'Pencils',
    unit: 'sets',
    target: '10',
  }))
    await editor.locator('[name=' + key + ']').fill(value)
  await editor.getByRole('button', { name: 'Create request' }).click()
  const draft = requester.locator('article').filter({ hasText: title })
  await draft.getByRole('button', { name: 'Send for review' }).click()
  await confirm(requester)
  await expect(draft.getByText(/pending ·/)).toBeVisible()
  await signIn(moderator, 'Moderator')
  await moderator.goto('/dashboard/moderation')
  await moderator
    .locator('article')
    .filter({ hasText: title })
    .getByRole('button', { name: 'Publish' })
    .click()
  const review = moderator.getByRole('dialog')
  await review.getByRole('checkbox').check()
  await review.getByLabel('Decision reason').fill('Independently reviewed')
  await review.getByRole('button', { name: 'Publish' }).click()
  await expect(review).toHaveCount(0)
  await signIn(member, 'Second member')
  await member.goto('/needs?q=' + encodeURIComponent(title))
  await member.getByRole('link', { name: title }).click()
  await member.getByRole('button', { name: 'Offer help' }).click()
  await member.getByLabel(/Quantity/).fill('3')
  await member.getByRole('dialog').getByRole('button', { name: 'Offer help' }).click()
  await expect(member.getByRole('dialog')).toHaveCount(0)
  for (const [actor, section, action, expected] of [
    [requester, 'incoming', 'Accept', 'accepted'],
    [member, 'outgoing', 'Mark delivered', 'delivered'],
    [requester, 'incoming', 'Confirm receipt', 'confirmed'],
  ] as const) {
    await actor.goto('/dashboard/' + section)
    const row = actor.locator('article').filter({ hasText: title })
    await row.getByRole('button', { name: action }).click()
    await confirm(actor)
    await expect(row.locator('.tag')).toHaveText(expected)
  }
  await member.goto('/needs?q=' + encodeURIComponent(title))
  await expect(member.getByText('30% fulfilled')).toBeVisible()
  await moderator.close()
  await member.close()
})
