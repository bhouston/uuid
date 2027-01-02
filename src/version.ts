import validate from './validate.js';

/**
 * Get the value of the digit of the version in a valid UUID: 0 to 8, or f
 *
 * @numeric int
 * @requires digit.length === 1 && /^[0-8f]$/i.test(digit)
 * @ensures result === 15 || (0 <= result && result <= 8)
 * @ensures (result === 15) === /^f$/i.test(digit)
 * @ensures result === 15 || digit.charCodeAt(0) === 48 + result
 */
function getVersionDigit(digit: string): number {
  const code = digit.charCodeAt(0);
  return code > 57 ? 15 : code - 48;
}

/**
 * Detect the RFC version of a UUID
 *
 * @numeric int
 * @ensures uuid.length === 36
 * @ensures result === 15 || (0 <= result && result <= 8 && uuid.charCodeAt(14) === 48 + result)
 */
function version(uuid: string): number {
  if (!validate(uuid)) {
    throw new TypeError('Invalid UUID');
  }

  const digit = uuid.slice(14, 15);
  /** @assert digit.length === 1 && /^[0-8f]$/i.test(digit) */
  return getVersionDigit(digit);
}

export default version;
