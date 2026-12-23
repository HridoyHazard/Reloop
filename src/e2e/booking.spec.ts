import { expect, test, type Page } from '@playwright/test';

async function chooseFirstAvailableDate(page: Page) {
  const dates = page.getByRole('group', { name: 'Available dates' });
  await expect(dates).toBeVisible();
  await dates.locator('button:not([disabled])').first().click();
}

async function chooseFirstAvailableSlot(page: Page) {
  const times = page.getByRole('group', { name: 'Available times' });
  await expect(times).toBeVisible();
  await times.locator('button:not([disabled])').first().click();
}

async function goToDetailsStep(page: Page, path: string) {
  await page.goto(path);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: 'How would you like to hand it over?' }),
  ).toBeVisible();
}

async function fillDetails(
  page: Page,
  options: { email: string; brand?: string; model?: string; address?: boolean },
) {
  await page.getByLabel('First name').fill('Ada');
  await page.getByLabel('Last name').fill('Lovelace');
  await page.getByLabel('Email address').fill(options.email);
  await page.getByLabel('Phone number').fill('07700 900123');
  await page.getByLabel('Device brand').selectOption(options.brand ?? 'Apple');
  await page.getByLabel('Model').fill(options.model ?? 'iPhone 13');
  if (options.address) {
    await page.getByLabel('Address', { exact: true }).fill('12 Loop Street, Flat 2');
    await page.getByLabel('Postcode').fill('e2 6ab');
  }
  await page.getByLabel(/I understand the price is confirmed/).check();
}

test.describe('Home estimator', () => {
  test('recalculates the quote, toggles the student discount and prefills booking', async ({ page }) => {
    await page.goto('/');

    const estimator = page.getByRole('complementary', { name: 'Repair price estimator' });
    await expect(estimator.getByTestId('estimate-price')).toContainText('£50.15');
    await expect(estimator.getByTestId('estimate-price')).toContainText('You save £8.85');

    await estimator.getByRole('button', { name: 'Laptop' }).click();
    await expect(estimator.getByTestId('estimate-price')).toContainText('£58.65');

    await estimator.getByRole('combobox', { name: 'Repair type' }).selectOption('laptop-ssd');
    // £79 minus 15% = £67.15
    await expect(estimator.getByTestId('estimate-price')).toContainText('£67.15');

    await estimator.locator('label.student-toggle').click();
    await expect(estimator.getByRole('checkbox', { name: /student/i })).not.toBeChecked();
    await expect(estimator.getByTestId('estimate-price')).toContainText('£79');
    await expect(estimator.getByTestId('estimate-price')).toContainText('Estimated price');

    await estimator.getByRole('link', { name: /Book this repair/i }).click();
    await expect(page).toHaveURL(/\/book\?repair=laptop-ssd&student=0$/);
    await expect(page.getByRole('radio', { name: /SSD upgrade/i })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /Apply the 15% student discount/i })).not.toBeChecked();
    await expect(page.getByRole('complementary', { name: 'Booking summary' })).toContainText('£79');
  });
});

test.describe('Booking flow', () => {
  test('student books a studio repair, sees confirmation and cancels from manage booking', async ({ page }) => {
    await page.goto('/book?repair=phone-battery&student=1');
    await expect(page.getByRole('radio', { name: /Battery replacement/i })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /Apply the 15% student discount/i })).toBeChecked();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(
      page.getByRole('heading', { level: 2, name: 'How would you like to hand it over?' }),
    ).toBeVisible();

    await expect(page.getByRole('radio', { name: /East London studio/i })).toBeChecked();
    await chooseFirstAvailableDate(page);
    await chooseFirstAvailableSlot(page);
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'Who are we fixing it for?' })).toBeVisible();
    await fillDetails(page, { email: 'ada@ucl.ac.uk' });
    await expect(page.locator('.student-verify')).toContainText(/verified with your university email/i);
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'Check everything over.' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your price' })).toContainText('£38.25');
    await page.getByRole('button', { name: /Confirm booking/i }).click();

    await expect(page).toHaveURL(/\/booking\/RL-[A-F0-9]{8}$/);
    const reference = page.url().split('/booking/')[1];
    await expect(page.getByRole('heading', { level: 1, name: /You're booked in, Ada\./ })).toBeVisible();
    await expect(page.getByText('Booking confirmed').first()).toBeVisible();
    await expect(page.locator('.reference-box')).toContainText(reference);
    await expect(page.getByText('Battery replacement').first()).toBeVisible();
    await expect(page.getByText('£38.25').first()).toBeVisible();

    await page.getByRole('link', { name: /Manage this booking/i }).click();
    await expect(page).toHaveURL(new RegExp(`/manage\\?reference=${reference}$`));
    await expect(page.getByLabel('Booking reference')).toHaveValue(reference);

    await page.getByLabel('Email you booked with').fill('ada@ucl.ac.uk');
    await page.getByRole('button', { name: /Find my booking/i }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Battery replacement' })).toBeFocused();
    await expect(page.getByText('ada@ucl.ac.uk').first()).toBeVisible();

    await page.getByRole('button', { name: 'Cancel this booking' }).click();
    await expect(page.getByRole('group', { name: 'Cancel this booking?' })).toBeVisible();
    await page.getByRole('button', { name: 'Yes, cancel booking' }).click();
    await expect(page.getByRole('heading', { name: 'This booking is cancelled.' })).toBeVisible();
    await expect(page.getByText('Cancelled').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel this booking' })).toHaveCount(0);
  });

  test('non-university student email is marked as pending an ID check', async ({ page }) => {
    await goToDetailsStep(page, '/book?repair=phone-screen&student=1');

    await chooseFirstAvailableDate(page);
    await chooseFirstAvailableSlot(page);
    await page.getByRole('button', { name: 'Continue' }).click();

    await fillDetails(page, { email: 'ada@gmail.com' });
    await expect(page.locator('.student-verify')).toContainText(/bring your student ID/i);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('region', { name: 'Your price' })).toContainText('£50.15');
    await page.getByRole('button', { name: /Confirm booking/i }).click();

    await expect(page).toHaveURL(/\/booking\/RL-[A-F0-9]{8}$/);
    await expect(page.getByRole('heading', { level: 1, name: /You're booked in, Ada\./ })).toBeVisible();
    const callout = page.locator('.student-callout');
    await expect(callout).toContainText('Bring your student ID');
    await expect(callout).toContainText(/not yet verified/i);
  });

  test('postal repair collects a return address and shows postal next steps', async ({ page }) => {
    await goToDetailsStep(page, '/book?repair=laptop-screen&student=0&method=postal');

    await expect(page.getByRole('radio', { name: /Post it in/i })).toBeChecked();
    await chooseFirstAvailableDate(page);
    await expect(page.getByText('Tracked 48 postal repair')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();

    await fillDetails(page, { email: 'ada@example.com', brand: 'Dell', model: 'XPS 13', address: true });
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('region', { name: 'Your price' })).toContainText('£85');
    await page.getByRole('button', { name: /Confirm booking/i }).click();

    await expect(page).toHaveURL(/\/booking\/RL-[A-F0-9]{8}$/);
    await expect(page.getByText(/Post on /)).toBeVisible();
    await expect(page.getByText('12 Loop Street, Flat 2')).toBeVisible();
    await expect(page.getByText(/E2 6AB/).first()).toBeVisible();
    await expect(page.getByText('Dell XPS 13').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What happens next' })).toBeVisible();
    await expect(page.getByRole('list', { name: /next steps/i }).or(page.locator('.next-steps'))).toContainText(
      /send the studio address and a packing guide/i,
    );
  });

  test('shows a recoverable error when availability fails and retries', async ({ page }) => {
    let failNext = true;
    await page.route('**/api/availability**', async (route) => {
      if (failNext) {
        failNext = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'internal_error', message: 'Something went wrong.' } }),
        });
        return;
      }
      await route.fallback();
    });

    await goToDetailsStep(page, '/book?repair=phone-battery&student=0');

    const alert = page.locator('.availability').getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('We could not load available times');
    await alert.getByRole('button', { name: 'Try again' }).click();

    await expect(page.getByRole('group', { name: 'Available dates' })).toBeVisible();
    await expect(alert).toHaveCount(0);
  });

  test('recovers when the chosen slot is taken before confirmation', async ({ page }) => {
    let conflictOnce = true;
    await page.route('**/api/bookings', async (route) => {
      if (route.request().method() === 'POST' && conflictOnce) {
        conflictOnce = false;
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            error: {
              code: 'slot_unavailable',
              message: 'That slot has just filled up. Choose another time.',
            },
          }),
        });
        return;
      }
      await route.fallback();
    });

    await goToDetailsStep(page, '/book?repair=phone-battery&student=0');
    await chooseFirstAvailableDate(page);
    await chooseFirstAvailableSlot(page);
    await page.getByRole('button', { name: 'Continue' }).click();
    await fillDetails(page, { email: 'ada@example.com' });
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: /Confirm booking/i }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'How would you like to hand it over?' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText(/just filled up|choose another slot/i);
    await expect(page.getByRole('group', { name: 'Available dates' })).toBeVisible();

    // Choose a fresh slot and finish.
    await chooseFirstAvailableDate(page);
    await chooseFirstAvailableSlot(page);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Who are we fixing it for?' })).toBeVisible();
    // Details were preserved from before the conflict.
    await expect(page.getByLabel('Email address')).toHaveValue('ada@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: /Confirm booking/i }).click();
    await expect(page).toHaveURL(/\/booking\/RL-[A-F0-9]{8}$/);
  });
});

test.describe('Validation and error recovery', () => {
  test('missing repair, handover and details produce a focused error summary with linked fields', async ({ page }) => {
    await page.goto('/book');
    await page.getByRole('button', { name: 'Continue' }).click();

    const summary = page.getByRole('group', { name: 'There is a problem' });
    await expect(summary).toBeFocused();
    await expect(summary).toContainText('Choose a repair to continue');
    await summary.locator('a[href="#field-repairId"]').click();
    await expect(page.locator('#field-repairId')).toBeFocused();

    // Pick a repair by clicking its card, the way a pointer user would.
    await expect(page.getByRole('radio', { name: /Screen replacement/i })).not.toBeChecked();
    await page.locator('label.repair-choice', { hasText: 'Screen replacement' }).click();
    await expect(page.getByRole('radio', { name: /Screen replacement/i })).toBeChecked();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'How would you like to hand it over?' })).toBeVisible();

    // No date or time chosen yet.
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(summary).toBeFocused();
    await expect(summary.getByRole('link')).toHaveCount(2);
    await summary.locator('a[href="#field-date"]').click();
    await expect(page.locator('#field-date')).toBeFocused();

    await chooseFirstAvailableDate(page);
    await chooseFirstAvailableSlot(page);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Who are we fixing it for?' })).toBeVisible();

    // Submit the details step empty.
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(summary).toBeFocused();
    const expectedFields = [
      'firstName',
      'lastName',
      'email',
      'phone',
      'brand',
      'model',
      'termsAccepted',
    ];
    for (const field of expectedFields) {
      await expect(summary.locator(`a[href="#field-${field}"]`)).toHaveCount(1);
    }
    await expect(page.locator('#field-email')).toHaveAttribute('aria-invalid', 'true');
    await summary.locator('a[href="#field-email"]').click();
    await expect(page.locator('#field-email')).toBeFocused();

    // Invalid email keeps the user on the details step with an inline error.
    await fillDetails(page, { email: 'not-an-email' });
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(summary).toBeFocused();
    await expect(summary).toContainText('Enter a valid email address');
    await expect(page.getByText('Enter a valid email address')).toHaveCount(2);

    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Check everything over.' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your price' })).toContainText('£59');
  });

  test('postal bookings require a return address and postcode', async ({ page }) => {
    await goToDetailsStep(page, '/book?repair=laptop-battery&student=0&method=postal');
    await chooseFirstAvailableDate(page);
    await page.getByRole('button', { name: 'Continue' }).click();

    await page.getByLabel('First name').fill('Ada');
    await page.getByLabel('Last name').fill('Lovelace');
    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByLabel('Phone number').fill('07700 900123');
    await page.getByLabel('Device brand').selectOption('Apple');
    await page.getByLabel('Model').fill('MacBook Air M1');
    await page.getByLabel(/I understand the price is confirmed/).check();
    await page.getByRole('button', { name: 'Continue' }).click();

    const summary = page.getByRole('group', { name: 'There is a problem' });
    await expect(summary).toBeFocused();
    await expect(summary.locator('a[href="#field-addressLine"]')).toHaveCount(1);
    await expect(summary.locator('a[href="#field-postcode"]')).toHaveCount(1);
    await expect(page.locator('#field-addressLine')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#field-postcode')).toHaveAttribute('aria-invalid', 'true');
  });

  test('manage booking rejects an empty lookup and reports unknown bookings generically', async ({ page }) => {
    await page.goto('/manage');
    await page.getByRole('button', { name: /Find my booking/i }).click();

    const summary = page.getByRole('group', { name: 'Check your booking details' });
    await expect(summary).toBeFocused();
    await expect(summary.locator('a[href="#field-reference"]')).toHaveCount(1);
    await expect(summary.locator('a[href="#field-email"]')).toHaveCount(1);

    await page.getByLabel('Booking reference').fill('RL-DOESNOT1');
    await page.getByLabel('Email you booked with').fill('nobody@example.com');
    await page.getByRole('button', { name: /Find my booking/i }).click();

    const alert = page.getByRole('alert');
    await expect(alert).toContainText("We couldn't find a booking with those details");
    await expect(alert).not.toContainText(/reference exists|no such email/i);
    await expect(page.getByRole('heading', { level: 2, name: 'Find your booking' })).toBeVisible();
  });

  test('confirmation page explains when a booking is not in this browser session', async ({ page }) => {
    await page.goto('/booking/RL-MISSING1');
    await expect(page.getByRole('heading', { level: 1, name: /We can't show that booking here/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Find my booking/i })).toHaveAttribute(
      'href',
      '/manage?reference=RL-MISSING1',
    );
  });

  test('unknown routes render the not-found page with a way back', async ({ page }) => {
    await page.goto('/this-page-does-not-exist');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: /Book a repair/i }).first()).toBeVisible();
    await page.getByRole('link', { name: /Back home/i }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});
