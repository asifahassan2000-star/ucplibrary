export const CURRENCY_CODE = 'PKR';
export const CURRENCY_SYMBOL = 'Rs.';

/**
 * Formats an integer paisa amount (1 PKR = 100 paisa) as Pakistani Rupees (Rs.)
 * using pure integer arithmetic with zero floating-point division drift.
 * Examples:
 *   10000 -> "Rs. 100.00" (or "Rs. 100" when omitZeroDecimals is true)
 *   25050 -> "Rs. 250.50"
 *   150000 -> "Rs. 1,500.00"
 */
export function formatPkr(paisa: number, options?: { omitZeroDecimals?: boolean }): string {
  const safe = Number.isFinite(paisa) ? Math.trunc(paisa) : 0;
  const negative = safe < 0;
  const absPaisa = Math.abs(safe);
  const remPaisa = absPaisa % 100;
  const wholeRupees = (absPaisa - remPaisa) / 100;
  const formattedWhole = wholeRupees.toLocaleString('en-US');
  const sign = negative ? '-' : '';

  if (options?.omitZeroDecimals && remPaisa === 0) {
    return `${sign}${CURRENCY_SYMBOL} ${formattedWhole}`;
  }
  return `${sign}${CURRENCY_SYMBOL} ${formattedWhole}.${String(remPaisa).padStart(2, '0')}`;
}

/**
 * Converts integer paisa to a plain decimal string for numeric text inputs (e.g. 25050 -> "250.50").
 * Uses pure integer arithmetic only.
 */
export function paisaToInputString(paisa: number): string {
  const safe = Number.isFinite(paisa) ? Math.trunc(Math.max(0, paisa)) : 0;
  const rem = safe % 100;
  const whole = (safe - rem) / 100;
  return `${whole}.${String(rem).padStart(2, '0')}`;
}

/**
 * Parses a decimal Rupee string (e.g. "250", "250.50", "1,500.00") into exact integer paisa
 * using string splitting and integer arithmetic only (no parseFloat / IEEE-754 float math).
 */
export function parsePkrToPaisa(raw: string | number): number {
  const cleaned = String(raw).trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error('Enter a valid PKR amount with up to 2 decimal places (e.g. 100 or 250.50).');
  }
  const [wholeStr, fracStr = ''] = cleaned.split('.');
  const whole = Number.parseInt(wholeStr, 10);
  const fracPaisa = Number.parseInt(fracStr.padEnd(2, '0'), 10);
  const total = whole * 100 + fracPaisa;
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error('PKR amount is out of supported numeric range.');
  }
  return total;
}
