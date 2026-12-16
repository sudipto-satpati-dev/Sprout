import { expect, test, type Page } from '@playwright/test';

const MOCK_SUPABASE_RESET_URL = 'http://127.0.0.1:54399/__test/reset';

async function resetMockDbIfPresent() {
  if (process.env.RUN_E2E_LIVE === 'true') return;
  await fetch(MOCK_SUPABASE_RESET_URL, { method: 'POST' }).catch(() => undefined);
}

async function loginAs(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel(/email or username/i).fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await page.getByRole('button', { name: /^log in$/i }).click();
}

test.describe('Sprout core v1 E2E flows', () => {
  test.beforeEach(async () => {
    await resetMockDbIfPresent();
  });

  test('1. Onboarding wizard computes targets and lands on Today', async ({ page }) => {
    await loginAs(page, 'newuser@sprout.test', 'Password123!');
    await page.waitForURL('**/onboarding');

    // Step 1: About you
    await expect(page.getByRole('heading', { name: 'Tell us about you' })).toBeVisible();
    await page.getByRole('radio', { name: 'Male', exact: true }).click();
    await page.getByLabel('Date of birth').fill('1995-04-12');
    await page.getByRole('button', { name: 'Next', exact: true }).click();

    // Step 2: Goal
    await expect(page.getByRole('heading', { name: "What's your goal?" })).toBeVisible();
    await page.getByRole('button', { name: 'Next', exact: true }).click();

    // Step 3: Lifestyle
    await expect(
      page.getByRole('heading', { name: 'How active are you?' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Next', exact: true }).click();

    // Step 4: Food preferences
    await expect(
      page.getByRole('heading', { name: 'Your food preferences' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Next', exact: true }).click();

    // Step 5: Your daily plan
    await expect(page.getByRole('heading', { name: 'Your daily plan' })).toBeVisible();
    await page.getByRole('button', { name: 'Start my journey', exact: true }).click();

    await page.waitForURL('**/today');
    await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  });

  test('2. Log food via natural language ("2 roti, 1 bowl dal")', async ({ page }) => {
    await loginAs(page, 'main@sprout.test', 'Password123!');
    await page.waitForURL('**/today');

    await page.goto('/food/add?meal=lunch');
    await expect(
      page.getByRole('heading', { name: 'Add food', exact: true }).first(),
    ).toBeVisible();

    const mealInput = page.getByLabel('Describe what you ate');
    await mealInput.fill('2 roti, 1 bowl dal');
    await mealInput.press('Enter');

    await expect(page.getByRole('heading', { name: 'Review your meal' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Roti / Chapati' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tadka Dal' })).toBeVisible();

    await page.getByRole('button', { name: /save to lunch/i }).click();
    await page.waitForURL('**/food**');
    await expect(page.getByText('Roti / Chapati').first()).toBeVisible();
  });

  test('3. Log workout from template and finish to summary', async ({ page }) => {
    await loginAs(page, 'main@sprout.test', 'Password123!');
    await page.waitForURL('**/today');

    await page.goto('/workouts');
    await expect(page.getByRole('heading', { name: 'Workouts' })).toBeVisible();
    await expect(page.getByText('Push Day').first()).toBeVisible();

    await page
      .getByRole('link', { name: /start workout/i })
      .first()
      .click();
    await page.waitForURL('**/workouts/active**');

    await expect(page.getByText('Barbell Bench Press')).toBeVisible();
    await page.getByRole('button', { name: 'Complete set 1' }).click();

    await page.getByRole('button', { name: /^finish$/i }).click();
    await page.waitForURL('**/workouts/summary/**');
    await expect(page.getByText(/great session/i)).toBeVisible();
  });

  test('4. Cook and log recipe as home-cooked meal', async ({ page }) => {
    await loginAs(page, 'main@sprout.test', 'Password123!');
    await page.waitForURL('**/today');

    await page.goto('/cook');
    await expect(page.getByText('Warm Cinnamon Oatmeal Bowl').first()).toBeVisible();

    await page.getByText('Warm Cinnamon Oatmeal Bowl').first().click();
    await page.waitForURL('**/cook/recipes/**');

    await page.getByRole('button', { name: 'Log as meal' }).click();
    await expect(page.getByRole('heading', { name: 'Enjoy your meal' })).toBeVisible();

    await page.getByRole('button', { name: /log meal/i }).click();
    await expect(page.getByText(/logged as home-cooked meal/i)).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: 'Food' })
      .click();
    await page.waitForURL('**/food**');
    await expect(page.getByText(/Warm Cinnamon Oatmeal Bowl/i).first()).toBeVisible();
  });

  test('5. Join group with invite code and view leaderboard', async ({ page }) => {
    await loginAs(page, 'main@sprout.test', 'Password123!');
    await page.waitForURL('**/today');

    await page.goto('/groups');
    await expect(page.getByRole('heading', { name: 'Friends & groups' })).toBeVisible();

    await page
      .getByRole('button', { name: /join with code/i })
      .first()
      .click();
    await page.getByLabel('Invite code').fill('WARR1234');
    await page.getByRole('button', { name: /^join group$/i }).click();

    await page.waitForURL('**/groups/**');
    await expect(page.getByText('Morning Warriors')).toBeVisible();
    await expect(page.getByText(/leaderboard/i).first()).toBeVisible();
  });
});
