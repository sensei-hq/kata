import { expect, test } from './fixtures';

// Screen matrix row: Diet (/diet) flex adherence (DR-13, DR-20-era
// flex trigger): automatic flex when the Feast template is eaten
// (Saturday rotation = meal-d), manual Flex button on other days.
test('feast day: primary button logs flex automatically', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-09T19:00:00') }); // Saturday
  await page.goto('/diet');
  await page.getByRole('button', { name: /Feast done · flex/ }).click();
  await expect(page.getByText(/flex \(planned\)/).first()).toBeVisible();
});

test('non-feast day: manual Flex button logs flex', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-05T19:00:00') }); // Tuesday
  await page.goto('/diet');
  await page.getByRole('button', { name: /Flex/ }).click();
  await expect(page.getByText(/flex \(planned\)/).first()).toBeVisible();
});
