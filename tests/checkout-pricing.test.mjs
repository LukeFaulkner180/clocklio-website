import { readFile } from 'node:fs/promises'
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkoutQuote, monthlyPricePence, signupSelectionUrl } from '../public/pricing.js';

test('Clockx monthly and yearly options use server-compatible tier prices', () => {
  for (const [employees, yearly, monthly, seats] of [
    [1, 14999, 1499, 5], [5, 14999, 1499, 5],
    [6, 21999, 2199, 10], [10, 21999, 2199, 10],
    [11, 36999, 3699, 20], [20, 36999, 3699, 20],
  ]) {
    const annual = checkoutQuote('clocking', employees, 'year');
    const month = checkoutQuote('clocking', employees, 'month');
    assert.equal(annual.recurringPence, yearly);
    assert.equal(month.recurringPence, monthly);
    assert.equal(month.employeeLimit, seats);
    assert.equal(month.twelveMonthCostPence, monthly * 12);
    assert.equal(annual.annualSavingPence, monthly * 12 - yearly);
  }
});

test('Full Workspace monthly premium applies across all existing tiers', () => {
  for (const [count, annual, monthly] of [
    [5, 29999, 2999], [6, 34499, 3499], [7, 38999, 3899],
    [8, 43499, 4399], [9, 47999, 4799], [10, 64999, 6499],
    [15, 64999, 6499], [16, 114999, 11499], [30, 114999, 11499],
    [31, 189999, 18999], [50, 189999, 18999],
  ]) {
    const quote = checkoutQuote('full', count, 'month');
    assert.equal(quote.recurringPence, monthly);
    assert.equal(quote.annualPence, annual);
    assert.ok(monthly * 12 > annual);
  }
});

test('Invalid package, size and billing interval cannot produce a quote', () => {
  assert.equal(checkoutQuote('unknown', 5), null);
  assert.equal(checkoutQuote('full', 0), null);
  assert.equal(checkoutQuote('full', 51), null);
  assert.equal(checkoutQuote('clocking', 21), null);
  assert.equal(checkoutQuote('full', 6.5), null);
  assert.equal(checkoutQuote('full', 5, 'weekly'), null);
  assert.equal(monthlyPricePence(-10), null);
});

test('pricing can navigate to checkout without sending a payment request', async () => {
  const html=await readFile(new URL('../public/pricing/index.html',import.meta.url),'utf8')
  const script=await readFile(new URL('../public/checkout.js',import.meta.url),'utf8')
  assert.match(html,/id="dayridge-checkout-form"/)
  assert.match(html,/action="\/contact\/" method="get"/)
  assert.match(html,/name="billing" value="year" checked/)
  assert.match(html,/name="billing" value="month"/)
  assert.match(html,/Continue to business signup/)
  assert.match(script,/window\.location\.assign\(signupUrl\)/)
  assert.match(script,/signupSelectionUrl\(packageField\.value, employees, interval\)/)
  assert.doesNotMatch(script,/interval !== 'year'/)
  assert.doesNotMatch(script,/fetch\(|stripe\.checkout|STRIPE_SECRET_KEY/i)
  assert.doesNotMatch(html,/name="ownerEmail"|name="businessName"|name="cardNumber"/)
})
test('checkout page shows a clear coming-soon message and cannot process payment', async () => {
  const html=await readFile(new URL('../public/checkout/index.html',import.meta.url),'utf8')
  const script=await readFile(new URL('../public/checkout-page.js',import.meta.url),'utf8')
  assert.match(html,/Online checkout isn't set up just yet/)
  assert.match(html,/No payment will be taken/)
  assert.match(html,/disabled aria-disabled="true"/)
  assert.match(html,/href="\/contact\/\?topic=plan"/)
  assert.match(html,/id="checkout-selected-total"/)
  assert.match(html,/content="noindex, follow"/)
  assert.match(html,/id="checkout-owner-details"/)
  assert.match(html,/name="email" type="email"/)
  assert.match(html,/name="business"/)
  assert.match(html,/name="name"/)
  assert.match(html,/I agree for DayRidge to store these details/)
  assert.match(html,/id="checkout-owner-confirmed"/)
  assert.match(html,/id="checkout-payment-unavailable"|checkout-payment-disabled/)
  assert.doesNotMatch(html,/<iframe|stripe\.com|type="password"|name="cardNumber"/i)
  assert.match(script,/contact-config\.js/)
  assert.match(script,/topic: 'plan'/)
  assert.match(script,/elapsedMs: Date\.now\(\) - startedAt/)
  assert.match(script,/response\.ok/)
  assert.doesNotMatch(script,/stripe\.checkout|stripe\.com|create-business|createUser|paymentIntent/i)
})

test('every standard monthly and annual employee count hands off the exact selection', () => {
  for (const [packageCode, limit] of [['clocking',20],['full',50]]) {
    for (const billing of ['month','year']) {
      for (let employees=1; employees<=limit; employees++) {
        const url = new URL(signupSelectionUrl(packageCode, employees, billing));
        assert.equal(url.origin, 'https://app.dayridge.co.uk');
        assert.equal(url.pathname, '/start');
        assert.deepEqual(Object.fromEntries(url.searchParams), {
          package:packageCode, employees:String(employees), billing,
        });
      }
    }
  }
});
test('custom or malformed choices cannot redirect to a standard checkout', () => {
  for (const args of [['clocking',21,'month'],['full',51,'year'],['full',0,'month'],
    ['full',1.5,'year'],['full','5','year'],['unknown',5,'year'],['clocking',5,'week']]) {
    assert.equal(signupSelectionUrl(...args), null);
  }
});
test('all standard Full Workspace tier cards hand off the advertised capacity', async () => {
  const html=await readFile(new URL('../public/pricing/index.html',import.meta.url),'utf8');
  for (const employees of [5,15,30,50]) {
    assert.ok(html.includes('https://app.dayridge.co.uk/start?package=full&amp;employees='+employees+'&amp;billing=year'));
  }
  assert.match(html,/href="\/contact\/\?topic=custom"/);
});
