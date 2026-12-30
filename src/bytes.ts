// Calculations on single bytes, shared by the functions that read and write UUIDs

/**
 * Get one byte of a whole number of up to 48 bits.  `unit` is the value of the
 * lowest bit of that byte.  This divides, because a shift truncates to 32 bits.
 */
export function getByte(value: number, unit: number): number {
  return Math.trunc(value / unit) & 0xff;
}

/**
 * Join the low half of one byte and the high half of the next one
 */
export function joinHalves(high: number, low: number): number {
  return ((high & 0x0f) << 4) | ((low & 0xf0) >> 4);
}

/**
 * Write the version, in the high half of `version`, into a byte
 */
export function setVersion(byte: number, version: number): number {
  return (byte & 0x0f) | version;
}

/**
 * Write the RFC variant (binary 10) into a byte
 */
export function setVariant(byte: number): number {
  return (byte & 0x3f) | 0x80;
}
