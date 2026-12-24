import { expect, test } from '@playwright/test';
import {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  BASE_URL,
  FIXTURE_PHOTO,
  loginViaApi,
  registerViaUi,
  uniqueEmail,
} from './helpers';

test.describe('Parts Exchange journey', () => {
  test('submit a trade-in → admin assesses and approves → student pays in recorded mode → admin completes → history shows completed', async ({
    browser,
  }) => {
    test.setTimeout(120_000);

    const studentContext = await browser.newContext({ baseURL: BASE_URL });
    const studentPage = await studentContext.newPage();
    await registerViaUi(studentPage, {
      displayName: 'Ada Student',
      email: uniqueEmail('exchange'),
    });

    await studentPage.goto('/exchange/new?part=iphone-13-oled-display');
    await expect(studentPage.getByLabel('Replacement exchange part')).toHaveValue(
      'iphone-13-oled-display',
      { timeout: 10_000 },
    );
    await studentPage.getByLabel('Old part category').selectOption('phone');
    await studentPage.getByLabel('Old part condition').selectOption('good');
    await studentPage.getByLabel('Old part brand').fill('Apple');
    await studentPage.getByLabel('Old part model').fill('iPhone 11');
    await studentPage.getByLabel('Age of the old part (months)').fill('24');
    await studentPage.getByLabel('Faults or wear').fill('Light scratches on the back glass.');
    await studentPage.getByRole('button', { name: 'Continue' }).click();

    await expect(
      studentPage.getByRole('heading', { name: 'Add real photos of your old part' }),
    ).toBeVisible();
    await studentPage.getByLabel(/Add photos/i).setInputFiles(FIXTURE_PHOTO);
    await expect(studentPage.getByText('1 of 8 photos added')).toBeVisible();
    await studentPage.getByRole('button', { name: 'Continue' }).click();

    await expect(
      studentPage.getByRole('heading', { name: 'How should we collect it?' }),
    ).toBeVisible();
    await studentPage.getByLabel('Phone number').fill('07700 900123');
    await studentPage.getByRole('button', { name: 'Continue' }).click();

    await expect(
      studentPage.getByRole('heading', { name: 'Check everything over.' }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(studentPage.getByText('Indicative exchange breakdown')).toBeVisible();
    await studentPage.getByRole('button', { name: 'Submit exchange request' }).click();

    await studentPage.waitForURL(/\/account\/exchanges\/[0-9a-f-]{36}$/i);
    const requestId = new URL(studentPage.url()).pathname.split('/').pop() as string;
    const heading = studentPage.getByRole('heading', { level: 1 });
    await expect(heading).toHaveText(/^EX-[A-F0-9]{8}$/);
    const reference = (await heading.innerText()).trim();
    await expect(studentPage.getByText(/Exchange request .* submitted/)).toBeVisible();
    await expect(studentPage.getByText('Pending').first()).toBeVisible();

    // Admin opens the request, checks photos/details and approves a value.
    const adminContext = await browser.newContext({ baseURL: BASE_URL });
    await loginViaApi(adminContext, ADMIN_EMAIL, ADMIN_PASSWORD);
    const adminPage = await adminContext.newPage();
    await adminPage.goto(`/admin/trade-ins/${requestId}`);
    await expect(adminPage.getByRole('heading', { level: 1, name: reference })).toBeVisible();
    await expect(adminPage.getByAltText(`Old part photo 1 for ${reference}`)).toBeVisible();
    await expect(adminPage.getByRole('heading', { name: 'Assess trade-in value' })).toBeVisible();
    await expect(adminPage.getByText(/Indicative estimate:/)).toBeVisible();
    await adminPage.getByLabel('Assessed trade-in value (£)').fill('41');
    await adminPage.getByLabel(/Assessment notes/i).fill('Confirmed from photos.');
    await adminPage.getByRole('button', { name: 'Approve trade-in value' }).click();
    await expect(
      adminPage.getByText('Trade-in value approved at £41. The student has been notified.'),
    ).toBeVisible();
    await expect(adminPage.getByRole('heading', { name: 'Payment & handover' })).toBeVisible();

    // Student sees the approved value and starts paying the £88 difference in recorded mode.
    await studentPage.goto(`/account/exchanges/${requestId}`);
    await expect(studentPage.getByRole('heading', { level: 1, name: reference })).toBeVisible();
    await expect(studentPage.getByText('Confirmed trade-in value')).toBeVisible();
    await studentPage.getByRole('button', { name: 'Pay difference £88' }).click();
    await expect(
      studentPage.getByText('Pay on collection — an admin will mark this paid.'),
    ).toBeVisible();

    // Admin records the payment and completes the handover.
    await adminPage.getByRole('button', { name: 'Mark as paid' }).click();
    const paidDialog = adminPage.getByRole('dialog', { name: `Mark ${reference} as paid?` });
    await paidDialog.getByRole('button', { name: 'Mark as paid' }).click();
    await expect(
      adminPage.getByText(
        `Payment recorded for ${reference}. You can complete the handover once the student has collected the part.`,
      ),
    ).toBeVisible();
    await adminPage.getByRole('button', { name: 'Complete exchange' }).click();
    const completeDialog = adminPage.getByRole('dialog', {
      name: `Complete exchange request ${reference}?`,
    });
    await completeDialog.getByRole('button', { name: 'Complete exchange' }).click();
    await expect(
      adminPage.getByText(`Exchange request ${reference} is complete. The student has been notified.`),
    ).toBeVisible();
    await expect(
      adminPage.getByText('This exchange is complete. No further action is needed.'),
    ).toBeVisible();

    // Student sees the completed request and its entry in exchange history and payment history.
    await studentPage.goto(`/account/exchanges/${requestId}`);
    await expect(studentPage.getByRole('heading', { level: 1, name: reference })).toBeVisible();
    await expect(studentPage.getByText('Completed').first()).toBeVisible();
    await expect(
      studentPage.getByText('This exchange is complete. No further payment is due.'),
    ).toBeVisible();
    await expect(
      studentPage.getByRole('list', { name: 'Exchange request status history' }),
    ).toContainText('Completed');

    await studentPage.goto('/account/history');
    await expect(studentPage.getByRole('heading', { level: 1, name: 'Exchange history' })).toBeVisible();
    await expect(studentPage.getByRole('link', { name: reference })).toBeVisible();

    await studentPage.goto('/account/payments');
    await expect(studentPage.getByRole('heading', { level: 1, name: 'Payment history' })).toBeVisible();
    const ledgerRow = studentPage.locator('tr', { hasText: 'Exchange request' });
    await expect(ledgerRow).toBeVisible();
    await expect(ledgerRow).toContainText('£88 GBP');

    await Promise.all([studentContext.close(), adminContext.close()]);
  });
});
