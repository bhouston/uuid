import { getByte } from './bytes.js';
import type { NonSharedArrayBuffer } from './types.js';
import validate from './validate.js';

function parse(uuid: string): NonSharedArrayBuffer {
  if (!validate(uuid)) {
    throw new TypeError('Invalid UUID');
  }

  let v: number;
  return Uint8Array.of(
    getByte((v = parseInt(uuid.slice(0, 8), 16)), 0x1000000),
    getByte(v, 0x10000),
    getByte(v, 0x100),
    getByte(v, 1),

    // Parse ........-####-....-....-............
    getByte((v = parseInt(uuid.slice(9, 13), 16)), 0x100),
    getByte(v, 1),

    // Parse ........-....-####-....-............
    getByte((v = parseInt(uuid.slice(14, 18), 16)), 0x100),
    getByte(v, 1),

    // Parse ........-....-....-####-............
    getByte((v = parseInt(uuid.slice(19, 23), 16)), 0x100),
    getByte(v, 1),

    // Parse ........-....-....-....-############
    getByte((v = parseInt(uuid.slice(24, 36), 16)), 0x10000000000),
    getByte(v, 0x100000000),
    getByte(v, 0x1000000),
    getByte(v, 0x10000),
    getByte(v, 0x100),
    getByte(v, 1),
  );
}

export default parse;
