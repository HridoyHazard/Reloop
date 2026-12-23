/**
 * Shared pricing helpers used by both the React client and the Express API.
 * Prices are stored in integer pence so discount arithmetic never drifts.
 */

/**
 * @param {object} catalog
 * @param {string} repairId
 * @returns {object | null}
 */
export function getRepair(catalog, repairId) {
  return catalog.repairs.find((repair) => repair.id === repairId) ?? null;
}

/**
 * @param {object} catalog
 * @param {string} repairId
 * @param {boolean} isStudent
 * @returns {{ repairId: string, basePence: number, discountPercent: number, discountPence: number, totalPence: number, studentDiscountApplied: boolean } | null}
 */
export function calculateQuote(catalog, repairId, isStudent) {
  const repair = getRepair(catalog, repairId);
  if (!repair) return null;

  const basePence = Math.round(repair.price * 100);
  const discountPercent = catalog.discountPercent;
  const discountPence = isStudent ? Math.round((basePence * discountPercent) / 100) : 0;

  return {
    repairId,
    basePence,
    discountPercent,
    discountPence,
    totalPence: basePence - discountPence,
    studentDiscountApplied: Boolean(isStudent),
  };
}

/**
 * @param {string} email
 * @returns {boolean}
 */
export function isStudentEmail(email) {
  if (typeof email !== 'string') return false;
  return /\.ac\.uk$/i.test(email.trim());
}

/**
 * @param {number} pence
 * @returns {string}
 */
export function formatGBP(pence) {
  const hasPence = pence % 100 !== 0;
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: hasPence ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(pence / 100);
}
