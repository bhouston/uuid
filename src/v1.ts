import { getByte, setVersion } from './bytes.js';
import rng from './rng.js';
import { unsafeStringify } from './stringify.js';
import type { UUIDTypes, Version1Options } from './types.js';

// **`v1()` - Generate time-based UUID**
//
// Inspired by https://github.com/LiosK/UUID.js
// and http://docs.python.org/library/uuid.html

type V1State = {
  node?: Uint8Array; // node id (47-bit random)
  clockseq?: number; // sequence number (14-bit)

  // v1 & v6 timestamps are a pain to deal with.  They specify time from the
  // Gregorian epoch in 100ns intervals, which requires values with 57+ bits of
  // precision.  But that's outside the precision of IEEE754 floats (i.e. JS
  // numbers).  To work around this, we represent them internally using 'msecs'
  // (milliseconds since unix epoch) and 'nsecs' (100-nanoseconds offset from
  // `msecs`).

  msecs?: number; // timestamp (milliseconds, unix epoch)
  nsecs?: number; // timestamp (100-nanoseconds offset from 'msecs')
};

const _state: V1State = {};

function v1(
  options?: Version1Options,
  buf?: undefined,
  offset?: number,
): string;
function v1<Buf extends Uint8Array = Uint8Array>(
  options: Version1Options | undefined,
  buf: Buf,
  offset?: number,
): Buf;
function v1<TBuf extends Uint8Array = Uint8Array>(
  options?: Version1Options,
  buf?: TBuf,
  offset?: number,
): UUIDTypes<TBuf> {
  let bytes: Uint8Array;

  // Extract _v6 flag from options, clearing options if appropriate
  const isV6 = options?._v6 ?? false;
  if (options) {
    const optionsKeys = Object.keys(options);
    if (optionsKeys.length === 1 && optionsKeys[0] === '_v6') {
      options = undefined;
    }
  }

  if (options) {
    // With options: Make UUID independent of internal state
    bytes = v1Bytes(
      options.random ?? options.rng?.() ?? rng(),
      options.msecs,
      options.nsecs,
      options.clockseq,
      options.node,
      buf,
      offset,
    );
  } else {
    // Without options: Make UUID from internal state
    const now = Date.now();
    const rnds = rng();

    updateV1State(_state, now, rnds);

    // Geenerate UUID.  Note that v6 uses random values for `clockseq` and
    // `node`.
    //
    // https://www.rfc-editor.org/rfc/rfc9562.html#section-5.6-4
    bytes = v1Bytes(
      rnds,
      _state.msecs,
      _state.nsecs,
      // v6 UUIDs get random `clockseq` and `node` for every UUID
      // https://www.rfc-editor.org/rfc/rfc9562.html#section-5.6-4
      isV6 ? undefined : _state.clockseq,
      isV6 ? undefined : _state.node,
      buf,
      offset,
    );
  }

  return buf ?? unsafeStringify(bytes);
}

// (Private!)  Do not use.  This method is only exported for testing purposes
// and may change without notice.
export function updateV1State(state: V1State, now: number, rnds: Uint8Array) {
  state.msecs ??= -Infinity;
  state.nsecs ??= 0;

  // Update timestamp
  const time = nextV1Time(state.msecs, state.nsecs, now);
  state.nsecs = time.nsecs;
  if (time.isNewNode) {
    // Note: Unsetting node here causes both it and clockseq to be randomized,
    // below.
    state.node = undefined;
  }

  // Init node and clock sequence (do this after timestamp update which may
  // reset the node) https://www.rfc-editor.org/rfc/rfc9562.html#section-5.1-7
  //
  // Note:
  if (!state.node) {
    state.node = rnds.slice(10, 16);

    // Set multicast bit
    // https://www.rfc-editor.org/rfc/rfc9562.html#section-6.10-3
    state.node[0] |= 0x01; // Set multicast bit

    // Clock sequence must be randomized
    // https://www.rfc-editor.org/rfc/rfc9562.html#section-5.1-8
    state.clockseq = getClockSeq(rnds);
  }

  state.msecs = now;

  return state;
}

/**
 * Get the 100-nanosecond offset of the next UUID.  Its time is later than the
 * one before, or it needs a new node and clock sequence.
 *
 * @requires Number.isInteger(now) && -12219292800000 <= now && now <= 8640000000000000
 * @requires msecs === -Infinity || Number.isInteger(msecs)
 * @requires Number.isInteger(nsecs) && 0 <= nsecs && nsecs <= 9999
 * @ensures 0 <= result.nsecs && result.nsecs <= 9999
 * @ensures result.isNewNode || now > msecs || (now === msecs && result.nsecs > nsecs)
 */
function nextV1Time(
  msecs: number,
  nsecs: number,
  now: number,
): { readonly nsecs: number; readonly isNewNode: boolean } {
  if (now === msecs) {
    // Same msec-interval = simulate higher clock resolution by bumping `nsecs`
    // https://www.rfc-editor.org/rfc/rfc9562.html#section-6.1-2.6
    //
    // Check for `nsecs` overflow (nsecs is capped at 10K intervals / msec)
    if (nsecs + 1 >= 10000) {
      // Prior to uuid@11 this would throw an error, however the RFCs allow for
      // changing the node in this case.  This slightly breaks monotonicity at
      // msec granularity, but that's not a significant concern.
      // https://www.rfc-editor.org/rfc/rfc9562.html#section-6.1-2.16
      return { nsecs: 0, isNewNode: true };
    }
    return { nsecs: nsecs + 1, isNewNode: false };
  }

  if (now > msecs) {
    // Reset nsec counter when clock advances to a new msec interval
    return { nsecs: 0, isNewNode: false };
  }

  // Handle clock regression
  // https://www.rfc-editor.org/rfc/rfc9562.html#section-6.1-2.7
  return { nsecs, isNewNode: true };
}

/**
 * Get a random clock sequence of 14 bits
 *
 * @numeric int
 * @requires rnds.length >= 16
 * @ensures 0 <= result && result <= 0x3fff
 * @ensures (result & 255) === rnds[9] && (result >>> 8) === (rnds[8] & 63)
 */
function getClockSeq(rnds: Uint8Array): number {
  return ((rnds[8] << 8) | rnds[9]) & 0x3fff;
}

/**
 * Split the milliseconds since the Gregorian epoch at bit 28
 *
 * The timestamp is `msecs * 10000 + nsecs`, which needs more precision than a
 * JS number has, so it is computed as a 32-bit low half and a 28-bit high
 * half.  `msecs` is split at bit 28, because `0x10000000 * 10000` is exactly
 * `625 * 0x100000000`: its high bits then contribute only to the high half of
 * the timestamp, and its low bits only to the low half.
 *
 * @numeric int
 * @requires 0 <= msecs && msecs < 115292150460684
 * @ensures result[0] * 268435456 + result[1] === msecs
 * @ensures 0 <= result[0] && result[0] < 429497 && 0 <= result[1] && result[1] < 268435456
 */
function splitMsecs(msecs: number): readonly [number, number] {
  return [Math.trunc(msecs / 0x10000000) | 0, msecs & 0xfffffff];
}

/**
 * Get the low 32 bits of the timestamp.  The bits of `msecs` above `low` do not
 * change them.
 *
 * @numeric int
 * @requires 0 <= low && low < 268435456 && 0 <= nsecs && nsecs <= 9999
 * @ensures 0 <= result && result < 4294967296 && (low * 10000 + nsecs - result) % 4294967296 === 0
 */
function getTimeLow(low: number, nsecs: number): number {
  return (low * 10000 + nsecs) >>> 0;
}

/**
 * Get the bits above the low 32 of `low * 10000 + nsecs`.  Adding `nsecs` may
 * have carried out of the low half.
 *
 * @numeric int
 * @requires 0 <= t && t < 2684354570000
 * @ensures result * 4294967296 <= t && t < (result + 1) * 4294967296
 * @ensures 0 <= result && result < 626
 */
function getCarry(t: number): number {
  return Math.trunc(t / 0x100000000) | 0;
}

/**
 * Get the high 28 bits of the timestamp
 *
 * @numeric int
 * @requires 0 <= high && high < 429497 && 0 <= low && low < 268435456
 * @requires 0 <= nsecs && nsecs <= 9999
 * @requires high * 268435456 + low < 115292150460684
 * @ensures BigInt(result) === (BigInt(high * 268435456 + low) * 10000n + BigInt(nsecs)) / 4294967296n
 */
function getTimeHigh(high: number, low: number, nsecs: number): number {
  const carry = getCarry(low * 10000 + nsecs);
  const sum = high * 625 + carry;
  /** @assert sum < 268435456 */
  return sum & 0xfffffff;
}

function v1Bytes(
  rnds: Uint8Array,
  msecs?: number,
  nsecs?: number,
  clockseq?: number,
  node?: Uint8Array,
  buf?: Uint8Array,
  offset = 0,
) {
  if (rnds.length < 16) {
    throw new Error('Random bytes length must be >= 16');
  }

  // Defaults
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

  msecs ??= Date.now();
  nsecs ??= 0;
  clockseq ??= getClockSeq(rnds);
  if (node == null) {
    node = rnds.slice(10, 16);

    // Set multicast bit
    // https://www.rfc-editor.org/rfc/rfc9562.html#section-6.10-3
    node[0] |= 0x01;
  }

  // Offset to Gregorian epoch
  // https://www.rfc-editor.org/rfc/rfc9562.html#section-5.1-1
  msecs += 12219292800000;

  const [high, low] = splitMsecs(msecs);

  // `time_low`
  const tl = getTimeLow(low, nsecs);
  buf[offset++] = getByte(tl, 0x1000000);
  buf[offset++] = getByte(tl, 0x10000);
  buf[offset++] = getByte(tl, 0x100);
  buf[offset++] = getByte(tl, 1);

  // `time_mid`
  const tmh = getTimeHigh(high, low, nsecs);
  buf[offset++] = getByte(tmh, 0x100);
  buf[offset++] = getByte(tmh, 1);

  // `time_high_and_version`
  buf[offset++] = setVersion(getByte(tmh, 0x1000000), 0x10); // include version
  buf[offset++] = getByte(tmh, 0x10000);

  // `clock_seq_hi_and_reserved` | variant
  buf[offset++] = (clockseq >>> 8) | 0x80;

  // `clock_seq_low`
  buf[offset++] = clockseq & 0xff;

  // `node`
  for (let n = 0; n < 6; ++n) {
    buf[offset++] = node[n];
  }

  return buf;
}

export default v1;
