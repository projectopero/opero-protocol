# opero-protocol

The receipt specification and reference verifier for
[Project Opero](https://github.com/projectopero).

An agent that reports its own results is asking to be trusted. This repository
removes that ask. Take a published batch of trade records, recompute the Merkle
root, and compare it to the root the agent anchored on chain. A single altered
field in any record changes its leaf, changes the root, and fails the check.

No keys, no API access, no trust in the operator — the published records, a
public RPC, and this code.

[`SPEC.md`](SPEC.md) is the specification. `src/` is the reference
implementation and is normative where the prose is ambiguous.

## Run the self-test

```bash
npm install
npm run demo
```

The demo builds a small batch, produces the arguments that anchor its root, then
shows an independent verifier recomputing it, rejecting a record tampered to
claim a better fill, and checking a single-record inclusion proof.

## Verifying a live batch

```js
import { verifyAgainstChain } from "@projectopero/protocol/onchain";

const result = await verifyAgainstChain({
  rpc: "https://your-rpc",
  anchor: "0x…",          // deployed AttestationAnchor
  sequence: 1,
  records: publishedRecords,
});
// result.ok is true only if the published records reproduce the on-chain root
// and the on-chain trade count matches
```

The result carries the recomputed root, the on-chain root and the reason, so a
verifier UI can show exactly which condition failed rather than a bare boolean.

## Pieces

| File | Contents |
| --- | --- |
| `src/record.mjs` | Field validation, integer scaling, leaf encoding. Deterministic — no floating-point value ever enters a hash. |
| `src/merkle.mjs` | Order-preserving keccak256 tree. A trade log is a sequence, so pairs are not sorted. |
| `src/batch.mjs` | `prove`, `verify`, `proveInclusion`, `checkInclusionOfRecord`. |
| `src/onchain.mjs` | Reads the anchored root and closes the loop against the chain. |

The contract that stores the root lives in
[opero-contracts](https://github.com/projectopero/opero-contracts).

## A property worth knowing before you build on this

Version 1 does not domain-separate leaves from internal nodes — both are a bare
`keccak256`. `checkInclusion` accepts any 32 bytes as a leaf, so an internal node
can be presented against a correspondingly shortened path and will validate.
Use `checkInclusionOfRecord`, which derives the leaf from the record and removes
the caller's ability to choose it. Full-batch verification is unaffected: it
rebuilds every leaf from the records and never accepts a supplied hash. This is
documented, and tested, under "Known properties" in [`SPEC.md`](SPEC.md).

## Status

The specification is versioned and stable at version 1. Adding domain separation
would change every root, so it would be version 2 rather than a patch.

## Security

Report vulnerabilities per the organization
[security policy](https://github.com/projectopero/.github/blob/main/SECURITY.md).
Please do not open a public issue for a suspected vulnerability.

## License

Apache-2.0. See [LICENSE](LICENSE).
