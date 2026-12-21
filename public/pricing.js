export function fullWorkspacePlan(employees) {
  if (!Number.isInteger(employees) || employees < 1 || employees > 50) return null;
  if (employees < 10) return { code: 'starter', name: 'Starter', employeeLimit: Math.max(5, employees), price: 29999 + Math.max(0, employees - 5) * 4500 };
  if (employees <= 15) return { code: 'team', name: 'Team', employeeLimit: 15, price: 64999 };
  if (employees <= 30) return { code: 'business', name: 'Business', employeeLimit: 30, price: 114999 };
  return { code: 'scale', name: 'Scale', employeeLimit: 50, price: 189999 };
}
export function fullWorkspaceAnnualPence(employees) {
  return fullWorkspacePlan(employees)?.price ?? null;
}

export function clockxPlan(employees) {
  if (!Number.isInteger(employees) || employees < 1 || employees > 20) return null;
  if (employees <= 5) return { code: 'starter', name: 'Clockx 5', employeeLimit: 5, price: 14999 };
  if (employees <= 10) return { code: 'team', name: 'Clockx 10', employeeLimit: 10, price: 21999 };
  return { code: 'business', name: 'Clockx 20', employeeLimit: 20, price: 36999 };
}

// Monthly subscriptions cost approximately 20% more across a full year.
// Round down by 1p from an exact 20% premium to retain familiar .99 endings.
export function monthlyPricePence(annualPence) {
  if (!Number.isInteger(annualPence) || annualPence <= 0) return null;
  return Math.round(annualPence / 10) - 1;
}

export function checkoutQuote(packageCode, employees, billingInterval = 'year') {
  if (!['month', 'year'].includes(billingInterval)) return null;
  const plan = packageCode === 'clocking'
    ? clockxPlan(employees)
    : packageCode === 'full' ? fullWorkspacePlan(employees) : null;
  if (!plan) return null;
  // The 6–9 employee monthly prices are the approved Stripe tiers,
  // not estimates derived by rounding the annual price.
  const fullMonthlyTiers = { 6: 3499, 7: 3899, 8: 4399, 9: 4799 };
  const monthlyPence = packageCode === 'full' && employees >= 6 && employees <= 9
    ? fullMonthlyTiers[employees] : monthlyPricePence(plan.price);
  return {
    ...plan,
    packageCode,
    billingInterval,
    annualPence: plan.price,
    monthlyPence,
    recurringPence: billingInterval === 'month' ? monthlyPence : plan.price,
    twelveMonthCostPence: billingInterval === 'month' ? monthlyPence * 12 : plan.price,
    annualSavingPence: monthlyPence * 12 - plan.price,
  };
}

/** Carry the selected standard plan to the application without accepting payment
 * or trusting client prices. The app and Edge Function independently gate payment.
 * A custom or invalid selection must never be silently changed to a cheaper plan.
 */
export function signupSelectionUrl(packageCode, employees, billingInterval) {
  if (!checkoutQuote(packageCode, employees, billingInterval)) return null;
  const selection = new URLSearchParams({
    package: packageCode, employees: String(employees), billing: billingInterval,
  });
  return 'https://app.dayridge.co.uk/start?' + selection.toString();
}
