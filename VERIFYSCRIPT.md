# VerifyScript contracts

The JSDoc comments of some functions in `src` contain contracts: `@requires` states what a function
needs, and `@ensures` states what it guarantees. VerifyScript proves them for all inputs.

```sh
bun install --frozen-lockfile
bun run verify
```

Expected result: `68 verified, 1 trusted, 0 diagnostics`.

The contracts cover line breaking, white space, segment kinds, letter spacing, tab stops, kerning of
fullwidth marks and the start and fit of a line. `hasProperty` in `src/line-breaks.ts` is trusted:
VerifyScript takes its contract as given.

`verifyscript.test.mjs` checks the public functions with generated inputs, and holds the inputs of one
finding. `bun test` runs it.
