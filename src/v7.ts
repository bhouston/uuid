import { getByte, setVariant, setVersion } from './bytes.js';
import rng from './rng.js';
import { unsafeStringify } from './stringify.js';
import type { UUIDTypes, Version7Options } from './types.js';

type V7State = {
  msecs?: number; // time, milliseconds
  seq?: number; // sequence number (32-bits)
};

const _state: V7State = {};

function v7(
  options?: Version7Options,
  buf?: undefined,
  offset?: number,
): string;
function v7<TBuf extends Uint8Array = Uint8Array>(
  options: Version7Options | undefined,
  buf: TBuf,
  offset?: number,
): TBuf;
function v7<TBuf extends Uint8Array = Uint8Array>(
  options?: Version7Options,
  buf?: TBuf,
  offset?: number,
): UUIDTypes<TBuf> {
  let bytes: Uint8Array;

  if (options) {
    // With options: Make UUID independent of internal state
    bytes = v7Bytes(
      options.random ?? options.rng?.() ?? rng(),
      options.msecs,
      options.seq,
      buf,
      offset,
    );
  } else {
    // No options: Use internal state
    const now = Date.now();
    const rnds = rng();

    updateV7State(_state, now, rnds);

    bytes = v7Bytes(rnds, _state.msecs, _state.seq, buf, offset);
  }

  return buf ?? unsafeStringify(bytes);
}

// (Private!)  Do not use.  This method is only exported for testing purposes
// and may change without notice.
export function updateV7State(state: V7State, now: number, rnds: Uint8Array) {
  state.msecs ??= -Infinity;
  state.seq ??= 0;

  if (now > state.msecs) {
    // Time has moved on! Pick a new random sequence number
    state.seq = v7Sequence(rnds);
    state.msecs = now;
  } else {
    [state.msecs, state.seq] = bumpV7State(state.msecs, state.seq);
  }

  return state;
}

/**
 * Get the next time and sequence number within the same millisecond.  Together
 * they always increase, which keeps the UUIDs in order.
 *
 * @numeric int
 * @requires 0 <= msecs && msecs < 281474976710655
 * @requires -2147483648 <= seq && seq <= 4294967295
 * @ensures result[0] > msecs || (result[0] === msecs && (result[1] >>> 0) > (seq >>> 0))
 * @ensures result[0] === msecs || (result[0] === msecs + 1 && result[1] === 0)
 */
function bumpV7State(msecs: number, seq: number): readonly [number, number] {
  // Bump sequence counter w/ 32-bit rollover
  const next = (seq + 1) | 0;

  // In case of rollover, bump timestamp to preserve monotonicity. This is
  // allowed by the RFC and should self-correct as the system clock catches
  // up. See https://www.rfc-editor.org/rfc/rfc9562.html#section-6.2-9.4
  return [next === 0 ? msecs + 1 : msecs, next];
}

/**
 * Split the 32 bits of the sequence number into the parts of 4, 8, 6, 8 and 6
 * bits that a v7 UUID stores
 *
 * @numeric int
 * @requires -2147483648 <= seq && seq <= 4294967295
 * @ensures result[0] * 268435456 + result[1] * 1048576 + result[2] * 16384 + result[3] * 64 + result[4] === (seq >>> 0)
 * @ensures 0 <= result[0] && result[0] < 16 && 0 <= result[1] && result[1] < 256
 * @ensures 0 <= result[2] && result[2] < 64 && 0 <= result[3] && result[3] < 256
 * @ensures 0 <= result[4] && result[4] < 64
 */
function splitSequence(
  seq: number,
): readonly [number, number, number, number, number] {
  return [
    (seq >>> 28) & 0x0f,
    (seq >>> 20) & 0xff,
    (seq >>> 14) & 0x3f,
    (seq >>> 6) & 0xff,
    seq & 0x3f,
  ];
}

function v7Bytes(
  rnds: Uint8Array,
  msecs?: number,
  seq?: number,
  buf?: Uint8Array,
  offset = 0,
) {
  if (rnds.length < 16) {
    throw new Error('Random bytes length must be >= 16');
  }

  if (!buf) {
    buf = new Uint8Array(16);
    offset = 0;
  } else {
    if (offset < 0 || offset + 16 > buf.length) {
      throw new RangeError(
        `UUID byte range ${offset}:${offset + 15} is out of buffer bounds`,
      );
    }
  }

  // Defaults
  msecs ??= Date.now();
  seq ??= v7Sequence(rnds);

  // byte 0-5: timestamp (48 bits)
  buf[offset++] = getByte(msecs, 0x10000000000);
  buf[offset++] = getByte(msecs, 0x100000000);
  buf[offset++] = getByte(msecs, 0x1000000);
  buf[offset++] = getByte(msecs, 0x10000);
  buf[offset++] = getByte(msecs, 0x100);
  buf[offset++] = getByte(msecs, 1);

  const [seq28, seq20, seq14, seq6, seq0] = splitSequence(seq);

  // byte 6: `version` (4 bits) | sequence bits 28-31 (4 bits)
  buf[offset++] = setVersion(seq28, 0x70);

  // byte 7: sequence bits 20-27 (8 bits)
  buf[offset++] = seq20;

  // byte 8: `variant` (2 bits) | sequence bits 14-19 (6 bits)
  buf[offset++] = setVariant(seq14);

  // byte 9: sequence bits 6-13 (8 bits)
  buf[offset++] = seq6;

  // byte 10: sequence bits 0-5 (6 bits) | random (2 bits)
  buf[offset++] = (seq0 << 2) | (rnds[10] & 0x03);

  // bytes 11-15: random (40 bits)
  buf[offset++] = rnds[11];
  buf[offset++] = rnds[12];
  buf[offset++] = rnds[13];
  buf[offset++] = rnds[14];
  buf[offset++] = rnds[15];

  return buf;
}

/**
 * Get a random sequence number.  Its highest bit is 0, which leaves room to
 * count up within a millisecond.
 *
 * @numeric int
 * @requires rnds.length >= 16
 * @ensures 0 <= result && result < 2147483648
 * @ensures (result & 255) === rnds[9] && ((result >>> 8) & 255) === rnds[8]
 * @ensures ((result >>> 16) & 255) === rnds[7] && (result >>> 24) === (rnds[6] & 127)
 */
function v7Sequence(rnds: Uint8Array) {
  return ((rnds[6] & 0x7f) << 24) | (rnds[7] << 16) | (rnds[8] << 8) | rnds[9];
}

export default v7;
