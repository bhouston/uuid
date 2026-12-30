import validate from './validate.js';

/**
 * Get the value of the digit of the version in a valid UUID: 0 to 8, or f
 */
function getVersionDigit(digit: string): number {
  const code = digit.charCodeAt(0);
  return code > 57 ? 15 : code - 48;
}

/**
 * Detect the RFC version of a UUID
 */
function version(uuid: string): number {
  if (!validate(uuid)) {
    throw new TypeError('Invalid UUID');
  }

  const digit = uuid.slice(14, 15);
  return getVersionDigit(digit);
}

export default version;
