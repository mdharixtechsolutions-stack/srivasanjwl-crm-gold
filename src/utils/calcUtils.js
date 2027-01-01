/**
 * Sri Vasan Jewellers - Calculation & Valuation Utility Functions
 * Pure functions for gold valuations, LTV percentages, top-up eligibility,
 * margin call shortfall, monthly interest, and government 12% audit compliance.
 */

/**
 * Resolves the live silver rate per gram in INR.
 * Prefers `silverRatePerGram`, falling back to legacy `silverRate10g / 10` or `silver_rate_per_kg / 1000`.
 * @param {object} goldRates - Gold & silver rates object
 * @returns {number} Silver rate per gram in INR (rounded to 2 decimals)
 */
export function getSilverRatePerGram(goldRates) {
  const perGram = Number(goldRates?.silverRatePerGram);
  if (Number.isFinite(perGram) && perGram > 0) return Number(perGram.toFixed(2));
  const per10g = Number(goldRates?.silverRate10g);
  if (Number.isFinite(per10g) && per10g > 0) return Number((per10g / 10).toFixed(2));
  const perKg = Number(goldRates?.silver_rate_per_kg);
  if (Number.isFinite(perKg) && perKg > 0) return Number((perKg / 1000).toFixed(2));
  return 96;
}

/**
 * Calculates current market gold/silver rate for a given purity.
 * @param {string} purity - Karat purity string (e.g. '22K', '24K', '18K', 'SILVER')
 * @param {object} goldRates - Gold rates object
 * @returns {number} Rate per gram in INR
 */
export function getRateForPurity(purity, goldRates) {
  const p = String(purity || '22K').toUpperCase();
  if (p.includes('24')) return Number(goldRates?.rate24k || 7850);
  if (p.includes('18')) return Number(goldRates?.rate18k || 5890);
  if (p.includes('SILVER')) {
    return getSilverRatePerGram(goldRates);
  }
  return Number(goldRates?.rate22k || 7200);
}

/**
 * Computes valuation, permissible loan amount, and available Top-Up eligibility.
 * Formula:
 * - Valuation = Net Weight (g) * Current Rate/g
 * - Max Permissible Loan = Valuation * (LTV% / 100)
 * - Available Top-Up = Max(0, Max Permissible Loan - Active Principal)
 *
 * @param {object} params
 * @param {number} params.netWeight - Net gold weight in grams
 * @param {number} params.ratePerGram - Gram rate in INR
 * @param {number} params.ltvPercent - Sanction LTV ratio (e.g. 75%)
 * @param {number} params.currentPrincipal - Current active loan balance
 * @returns {object} Valuation & Top-Up eligibility metrics
 */
export function calculateTopUpEligibility({
  netWeight = 0,
  ratePerGram = 0,
  ltvPercent = 75,
  currentPrincipal = 0
}) {
  const safeWeight = Math.max(0, Number(netWeight) || 0);
  const safeRate = Math.max(0, Number(ratePerGram) || 0);
  const safeLtv = Math.min(90, Math.max(10, Number(ltvPercent) || 75));
  const safePrincipal = Math.max(0, Number(currentPrincipal) || 0);

  const currentValuation = Math.round(safeWeight * safeRate);
  const maxPermissibleLoan = Math.round(currentValuation * (safeLtv / 100));
  const availableTopUp = Math.max(0, maxPermissibleLoan - safePrincipal);
  const currentLtv = currentValuation > 0
    ? Number(((safePrincipal / currentValuation) * 100).toFixed(1))
    : 0;

  return {
    netWeight: safeWeight,
    ratePerGram: safeRate,
    ltvPercent: safeLtv,
    currentPrincipal: safePrincipal,
    currentValuation,
    maxPermissibleLoan,
    availableTopUp,
    currentLtv,
    isEligible: availableTopUp > 0
  };
}

/**
 * Computes Margin Call exposure when gold rate drops.
 * Formula:
 * - Current Collateral Value = Net Weight * Current Live Rate
 * - Safe Loan Threshold = Collateral Value * (Safe LTV% / 100)
 * - Shortfall (Principal to pay) = Max(0, Current Principal - Safe Loan Threshold)
 *
 * @param {object} params
 * @param {number} params.netWeight - Net gold weight in grams
 * @param {number} params.currentRatePerGram - Current dropped gold rate in INR
 * @param {number} params.safeLtvThreshold - Safe regulatory LTV cap (e.g. 75%)
 * @param {number} params.currentPrincipal - Active loan principal
 * @param {number} params.accruedInterest - Current accrued interest dues
 * @returns {object} Margin call exposure details
 */
export function calculateMarginCallExposure({
  netWeight = 0,
  currentRatePerGram = 0,
  safeLtvThreshold = 75,
  currentPrincipal = 0,
  accruedInterest = 0
}) {
  const safeWeight = Math.max(0, Number(netWeight) || 0);
  const safeRate = Math.max(0, Number(currentRatePerGram) || 0);
  const safeCap = Math.min(90, Math.max(10, Number(safeLtvThreshold) || 75));
  const safePrin = Math.max(0, Number(currentPrincipal) || 0);
  const safeInt = Math.max(0, Number(accruedInterest) || 0);

  const currentValuation = Math.round(safeWeight * safeRate);
  const maxSafePrincipal = Math.floor(currentValuation * (safeCap / 100));
  const requiredPartPrincipal = Math.max(0, safePrin - maxSafePrincipal);
  const recommendedPayment = requiredPartPrincipal + safeInt;
  const currentLtv = currentValuation > 0
    ? Number(((safePrin / currentValuation) * 100).toFixed(1))
    : 0;
  const isLtvBreach = currentLtv > safeCap;

  return {
    currentValuation,
    maxSafePrincipal,
    requiredPartPrincipal,
    accruedInterest: safeInt,
    recommendedTotalPayment: recommendedPayment,
    currentLtv,
    safeLtvThreshold: safeCap,
    isLtvBreach
  };
}

/**
 * Calculates Simple Interest for a gold loan.
 * @param {number} principal - Loan principal
 * @param {number} monthlyRate - Monthly rate in %
 * @param {number} daysElapsed - Days elapsed
 * @returns {number} Accrued interest rounded to INR
 */
export function calculateSimpleInterest(principal = 0, monthlyRate = 1.5, daysElapsed = 0) {
  const p = Math.max(0, Number(principal) || 0);
  const r = Math.max(0, Number(monthlyRate) || 0);
  const days = Math.max(0, Number(daysElapsed) || 0);
  const months = Math.ceil(days / 30);
  return Math.round(p * (r / 100) * months);
}
