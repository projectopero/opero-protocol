# opero-protocol

The receipt specification and reference verifier for
[Opero AI](https://github.com/projectopero).

An agent's published records should be independently checkable. Take a batch of
trade records, recompute its Merkle root, and compare it to the root anchored on
chain. A single altered field changes its leaf, changes the root, and fails the
check.

The verifier needs no keys or private API access: only the published records, a
public RPC and this code. It verifies that those records reproduce an on-chain
commitment. It does not prove that every trade was published, that reported
fills are accurate, or that a strategy was profitable.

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
import { verifyAgainstChain } from "./src/onchain.mjs";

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

## Current Robinhood Chain anchor

The first Public V2 graph on Robinhood Chain mainnet includes an
[`AttestationAnchor` at `0xB63C…5cCd`](https://robinhoodchain.blockscout.com/address/0xB63C7409F1059d9a5Fe95C4e5b7341C7a5E55cCd).
Its immutable publisher is the graph's
[`0x3306…FbD0` vault](https://robinhoodchain.blockscout.com/address/0x3306559d54c62311789769Ad839A8845DA77FbD0).
“Public V2” names the deployment cohort; the receipt format remains version 1.

The deployment record is published in
[`opero-contracts`](https://github.com/projectopero/opero-contracts/blob/main/deployments/robinhood-mainnet-public-v2.json).
An anchor address alone does not prove that trading occurred. Verification still
requires the published records and an anchored sequence, and current trading
availability is reported on the [status page](https://projectopero.com/status).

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
