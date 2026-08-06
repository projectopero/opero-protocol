# Opero receipt specification

Version 1. This document defines the format of the records an Opero agent
publishes, how they are hashed into a batch commitment, and the procedure an
independent party follows to check a published batch against the root anchored on
chain. `src/` is the reference implementation and is normative where this
document is ambiguous.

The design goal is narrow and worth stating plainly: an agent cannot be forced to
publish, but anything it does publish must be checkable, and nothing it has
already committed can be quietly rewritten.

## 1. Record

A record is one leg-balanced trade — a spot position and the offsetting perpetual
— together with the basis captured and the residual delta left over.

| Field | Type | Scale | Notes |
| --- | --- | --- | --- |
| `seq` | `uint32` | — | Position in the batch. |
| `ts` | `uint64` | ms | Unix milliseconds. |
| `symbol` | `string` | — | Trimmed; must be non-empty. |
| `side` | `uint8` | — | `0` open, `1` close. |
| `spotToken` | `address` | — | EIP-55 checksummed. |
| `spotAmount` | `uint256` | 1e18 | Positive. |
| `spotPriceE8` | `uint256` | 1e8 | Positive. |
| `perpMarketId` | `uint32` | — | Venue market identifier. |
| `perpSizeE8` | `int256` | 1e8 | Signed; negative is short. |
| `perpMarkE8` | `uint256` | 1e8 | Positive. |
| `basisBpsE2` | `int32` | 1e2 | Signed basis in hundredths of a basis point. |
| `netDeltaE8` | `int256` | 1e8 | Signed residual delta in USD. |

Every quantity enters the hash as an integer. No floating-point value is ever
hashed: human inputs are multiplied by their scale and rounded once, at the edge,
before encoding. `spotAmount` is scaled through 1e6 and multiplied by 1e12 rather
than through 1e18 directly, which keeps the intermediate inside the safe-integer
range.

A record that would hash ambiguously is rejected rather than normalised: an
unknown `side`, an empty `symbol`, a non-finite number, an out-of-range `seq` or
`perpMarketId`, a non-positive amount or price, or an address that fails
checksumming.

## 2. Leaf

```
leaf = keccak256(abi.encode(
  uint32 seq, uint64 ts, string symbol, uint8 side, address spotToken,
  uint256 spotAmount, uint256 spotPriceE8, uint32 perpMarketId,
  int256 perpSizeE8, uint256 perpMarkE8, int32 basisBpsE2, int256 netDeltaE8
))
```

Field order is fixed and is part of the specification. Standard ABI encoding
applies, so `symbol` is encoded as a dynamic type.

## 3. Batch commitment

Leaves form an order-preserving binary Merkle tree.

- Pairs are hashed left to right and **are not sorted**. A trade log is a
  sequence, and its order is part of what is being committed to.
- `parent = keccak256(left ++ right)` over the concatenated 32-byte hashes.
- A level with an odd number of nodes promotes its last node unchanged.
- An empty batch is invalid.

The root of the final single-node level is the batch commitment.

## 4. Anchor

The root is submitted to `AttestationAnchor.anchor(root, sequence, tradeCount)`
in [opero-contracts](https://github.com/projectopero/opero-contracts).

- Only the configured publisher may call it.
- `sequence` must be exactly the previous head plus one. There is no path that
  overwrites an existing sequence.
- A zero root is rejected.
- `tradeCount` is the number of records in the batch and is checked during
  verification, not by the contract.

## 5. Verification

Given published records, an anchor address, a sequence and any public RPC:

1. Rebuild every leaf from the records.
2. Rebuild the root.
3. Read `batches(sequence)` — or `latest()` — from the anchor.
4. The batch verifies only if the recomputed root equals the on-chain root **and**
   the on-chain `tradeCount` equals the number of published records.

`verifyAgainstChain` in `src/onchain.mjs` performs all four and reports which
condition failed rather than a bare boolean. A single altered field in any record
changes its leaf, changes the root, and fails step 4.

## 6. Inclusion proofs

`proveInclusion(records, index)` returns the leaf, the sibling path and the root,
so one record can be shown to belong to a batch without disclosing the others.
Each path step carries the sibling hash and a `right` flag giving the side the
accumulator sits on.

## Known properties

These are properties of version 1, stated so implementers do not have to discover
them:

- **Leaves and internal nodes are not domain-separated.** Both are a bare
  `keccak256`, with no distinguishing prefix byte. A consequence is that
  `checkInclusion`, which accepts any 32-byte value as a leaf, will validate an
  internal node presented against a correspondingly shortened path. It is
  therefore not safe to conclude "this hash is a record in the batch" from
  `checkInclusion` alone. Use `checkInclusionOfRecord`, which derives the leaf
  from the record and removes the caller's ability to choose it. Full-batch
  verification (§5) is unaffected: it rebuilds every leaf from records and never
  accepts a caller-supplied hash.
- **Odd nodes are promoted, not duplicated.** Duplicating the last node is the
  other common convention and produces different roots; implementations must
  promote.
- **The contract stores only the root.** Publication is the agent's choice. What
  is enforced is that a published batch either reproduces the anchored root or is
  provably not what was committed.

A future version that adds domain separation will change every root and is
therefore a new version, not a patch.

## Reference implementation

| File | Contents |
| --- | --- |
| `src/record.mjs` | Field validation, integer scaling, leaf encoding. |
| `src/merkle.mjs` | Order-preserving tree, root, inclusion proofs. |
| `src/batch.mjs` | `prove`, `verify`, `proveInclusion`, `checkInclusionOfRecord`. |
| `src/onchain.mjs` | Reads the anchored root and closes the loop against the chain. |
