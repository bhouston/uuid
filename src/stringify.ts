import validate from './validate.js';

/**
 * Convert a byte to two lower-case hexadecimal digits
 *
 * @numeric int
 * @requires 0 <= byte && byte < 256
 * @ensures result.length === 2
 * @ensures '0123456789abcdef'.includes(result.charAt(0)) && '0123456789abcdef'.includes(result.charAt(1))
 */
function toHex(byte: number): string {
  // Note: A missing byte gives text that is not hexadecimal, so that
  // `stringify()` finds it.
  return (
    '0123456789abcdef'[Math.floor(byte / 16)] + '0123456789abcdef'[byte % 16]
  );
}

/**
 * Convert array of 16 byte values to UUID string format of the form:
 * XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX
 *
 * @numeric int
 * @requires 0 <= offset && offset <= arr.length - 16
 * @ensures result === result.toLowerCase()
 */
export function unsafeStringify(arr: Uint8Array, offset = 0): string {
  // Note: Be careful editing this code!  It's been tuned for performance
  // and works in ways you may not expect. See https://github.com/uuidjs/uuid/pull/434
  //
  // Note to future-self: No, you can't remove the `toLowerCase()` call.
  // REF: https://github.com/uuidjs/uuid/pull/677#issuecomment-1757351351
  const uuid =
    toHex(arr[offset + 0]) +
    toHex(arr[offset + 1]) +
    toHex(arr[offset + 2]) +
    toHex(arr[offset + 3]) +
    '-' +
    toHex(arr[offset + 4]) +
    toHex(arr[offset + 5]) +
    '-' +
    toHex(arr[offset + 6]) +
    toHex(arr[offset + 7]) +
    '-' +
    toHex(arr[offset + 8]) +
    toHex(arr[offset + 9]) +
    '-' +
    toHex(arr[offset + 10]) +
    toHex(arr[offset + 11]) +
    toHex(arr[offset + 12]) +
    toHex(arr[offset + 13]) +
    toHex(arr[offset + 14]) +
    toHex(arr[offset + 15]);
  /** @assert uuid.length === 36 */
  return uuid.toLowerCase();
}

function stringify(arr: Uint8Array, offset = 0) {
  const uuid = unsafeStringify(arr, offset);

  // Consistency check for valid UUID.  If this throws, it's likely due to one
  // of the following:
  // - One or more input array values don't map to a hex octet (leading to
  // "undefined" in the uuid)
  // - Invalid input values for the RFC `version` or `variant` fields
  if (!validate(uuid)) {
    throw new TypeError('Stringified UUID is invalid');
  }

  return uuid;
}

export default stringify;
