import assert from "node:assert/strict";
import { checkInclusion, checkInclusionOfRecord, prove, proveInclusion, verify } from "./batch.mjs";
import { buildRoot } from "./merkle.mjs";
import { leaf, record as normalize } from "./record.mjs";

const record = {
  seq: 0,
  ts: 1_783_886_400_000,
  symbol: "TEST",
  side: "open",
  spotToken: "0x5AaeB5a094F0EA6dBE685B2b69e56c112e4568BF",
  spotAmount: 1,
  spotPriceUsd: 1,
  perpMarketId: 0,
  perpSize: -1,
  perpMark: 1,
  basisBps: 0,
  netDeltaUsd: 0,
};

assert.throws(() => prove([], 1), /empty batch/);
assert.throws(() => prove([{ ...record, spotAmount: 0 }], 1), /positive/);
assert.throws(() => prove([{ ...record, seq: 2 ** 32 }], 1), /seq is out of range/);
assert.throws(() => prove([{ ...record, perpMark: Number.NaN }], 1), /perpMark must be finite/);
assert.throws(() => proveInclusion([record], 1), /proof index is out of range/);

const { root } = prove([record], 1);
assert.equal(verify([record], root).ok, true);

// A four-record batch has one internal node per pair, and that node is a valid 32-byte value to
// hand to checkInclusion — the construction does not distinguish a leaf from a parent. Deriving
// the leaf from the record instead is what closes it. See "Known properties" in SPEC.md.
const batch = [0, 1, 2, 3].map((seq) => ({ ...record, seq }));
const four = prove(batch, 1);
const parentOfFirstPair = buildRoot(four.leaves.slice(0, 2));
const parentOfSecondPair = buildRoot(four.leaves.slice(2));

assert.equal(
  checkInclusion(parentOfFirstPair, [{ sibling: parentOfSecondPair, right: true }], four.root),
  true,
  "an internal node passes checkInclusion against a shortened path",
);

const inclusion = proveInclusion(batch, 2);
assert.equal(checkInclusionOfRecord(batch[2], inclusion.path, four.root), true);
assert.equal(
  checkInclusionOfRecord({ ...batch[2], spotPriceUsd: 999 }, inclusion.path, four.root),
  false,
  "a record altered to claim a better fill no longer proves inclusion",
);
assert.equal(leaf(normalize(batch[2])), inclusion.leaf);

console.log("record validation assertions passed");
