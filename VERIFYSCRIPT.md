# VerifyScript contracts

The JSDoc comments on 31 functions in `src` contain contracts: `@requires` states what a function needs, and `@ensures` states what it guarantees. [VerifyScript](https://verifyscript.org) proves them for all inputs that meet the `@requires` clauses.

```sh
npm ci --ignore-scripts
npx verifyscript@0.0.22 check -p verifyscript.tsconfig.json
```

The expected result is 31 verified functions and no diagnostics. The check takes several minutes.

The contracts cover:

- the bytes of a timestamp, the version and the variant (`bytes.ts`)
- the timestamp, the sequence numbers and the order of v1 and v7 UUIDs
- the validation of a UUID, its version, and the lower-case text for bytes
- the rounds of the MD5 hash, and the padding and length of messages in the browser versions of MD5 and SHA-1

VerifyScript 0.0.22 cannot create, return or change a `Uint8Array`, so it does not check functions such as `v7` and `parse` as a whole. The branch moves their calculations into small functions that they call. The table of hexadecimal digits is now a function, and the pattern for UUIDs is in `validate.ts`.

Two contracts name a limit that callers can exceed:

- `getOutputLength` and `getPaddingIndex` in `md5-browser.ts` require a message below 2^31 bits, or 256 MiB.
- `getByte` requires a value that is not negative. `v7` accepts a time before 1970.
