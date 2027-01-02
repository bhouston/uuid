// Calculations on single bytes, shared by the functions that read and write UUIDs

/**
 * Get one byte of a whole number of up to 48 bits.  `unit` is the value of the
 * lowest bit of that byte.  This divides, because a shift truncates to 32 bits.
 *
 * @numeric int
 * @requires 0 <= value && value < 281474976710656
 * @requires unit === 1 || unit === 256 || unit === 65536 || unit === 16777216 || unit === 4294967296 || unit === 1099511627776
 * @ensures result === Math.floor(value / unit) % 256
 */
export function getByte(value: number, unit: number): number {
  return Math.trunc(value / unit) & 0xff;
}

/**
 * Join the low half of one byte and the high half of the next one
 *
 * @numeric int
 * @requires 0 <= high && high <= 255 && 0 <= low && low <= 255
 * @ensures 0 <= result && result <= 255
 * @ensures (result >> 4) === (high & 15) && (result & 15) === (low >> 4)
 */
export function joinHalves(high: number, low: number): number {
  return ((high & 0x0f) << 4) | ((low & 0xf0) >> 4);
}

/**
 * Write the version, in the high half of `version`, into a byte
 *
 * @numeric int
 * @requires 0 <= byte && byte <= 255
 * @requires 16 <= version && version <= 128 && version % 16 === 0
 * @ensures 0 <= result && result <= 255
 * @ensures (result & 0xf0) === version
 * @ensures (result & 0x0f) === (byte & 0x0f)
 */
export function setVersion(byte: number, version: number): number {
  return (byte & 0x0f) | version;
}

/**
 * Write the RFC variant (binary 10) into a byte
 *
 * @numeric int
 * @requires 0 <= byte && byte <= 255
 * @ensures 128 <= result && result < 192
 * @ensures result % 64 === byte % 64
 */
export function setVariant(byte: number): number {
  return (byte & 0x3f) | 0x80;
}
