import test from "node:test";
import assert from "node:assert/strict";
import { artInner } from "../void-live-deploy/lib/card-art.js";
import { subjectOf, motifsFor } from "../void-live-deploy/lib/card-subject.js";
test("dice card gets dice art, not generic plate/chart", () => {
  const card = { key: "2 dice", name: "2 dice", kind: "Dice", typeLine: "Dice", hue: 210, rarity: "common" };
  const dice = artInner(card); assert.notEqual(dice, artInner({ ...card, kind: "Answer" })); assert.doesNotMatch(dice, /M10 90H92/);
  assert.deepEqual(motifsFor(subjectOf("2 dice", "").nouns), ["dice"]);
});
test("coin card gets coin art, not generic plate/chart", () => {
  const card = { key: "Coin", name: "Coin", kind: "Coin", typeLine: "Coin", hue: 44, rarity: "common" };
  const coin = artInner(card); assert.notEqual(coin, artInner({ ...card, kind: "Answer" })); assert.match(coin, /<ellipse/); assert.doesNotMatch(coin, /M10 90H92/);
  assert.deepEqual(motifsFor(subjectOf("flip a coin", "").nouns), ["coin"]);
});
