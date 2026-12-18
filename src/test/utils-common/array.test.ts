import { assert, describe, test } from "ubqtest";
import "../setup.js";
import {
    binaryFindPartition,
    insertOrderSorted,
    insertPrioritySorted,
    maxElementByScore,
    removeIfPresent,
} from "#utils";

describe("Array utils", () => {
    describe("insertPrioritySorted", () => {
        const item1 = { priority: 1 };
        const item2 = { priority: 2 };
        const item3 = { priority: 3 };
        const item4 = { priority: 4 };

        test("works with an empty array", () => {
            assert.deepEqual(insertPrioritySorted([], item1), [item1]);
        });

        test("inserts at the start", () => {
            assert.deepEqual(insertPrioritySorted([item1], item2), [item2, item1]);
        });

        test("inserts in the middle", () => {
            assert.deepEqual(insertPrioritySorted([item3, item1], item2), [
                item3,
                item2,
                item1,
            ]);
        });

        test("inserts at the end", () => {
            assert.deepEqual(insertPrioritySorted([item4, item3], item2), [
                item4,
                item3,
                item2,
            ]);
        });

        test("inserts new items last", () => {
            const item0 = { priority: 1, first: false };
            assert.deepEqual(insertPrioritySorted([item1], item0), [item1, item0]);
        });
    });

    describe("insertOrderSorted", () => {
        const item1 = { order: 1 };
        const item2 = { order: 2 };
        const item3 = { order: 3 };
        const item4 = { order: 4 };

        test("works with an empty array", () => {
            assert.deepEqual(insertOrderSorted([], item1), [item1]);
        });

        test("inserts at the start", () => {
            assert.deepEqual(insertOrderSorted([item2], item1), [item1, item2]);
        });

        test("inserts in the middle", () => {
            assert.deepEqual(insertOrderSorted([item1, item3], item2), [
                item1,
                item2,
                item3,
            ]);
        });

        test("inserts at the end", () => {
            assert.deepEqual(insertOrderSorted([item2, item3], item4), [
                item2,
                item3,
                item4,
            ]);
        });

        test("inserts new items last", () => {
            const item0 = { order: 1, last: true };
            assert.deepEqual(insertOrderSorted([item1], item0), [item1, item0]);
        });
    });

    describe("binaryFindPartition", () => {
        const always = () => true;

        test("works with empty array", () => {
            assert.deepEqual(binaryFindPartition([], always), -1);
        });

        test("works with one item", () => {
            assert.deepEqual(binaryFindPartition([1], always), 0);
        });

        test("works with more items", () => {
            assert.deepEqual(
                binaryFindPartition([1, 2, 3], (n) => n > 2),
                2,
            );
            assert.deepEqual(
                binaryFindPartition([1, 2, 3, 4, 5, 6, 7], (n) => n > 5),
                5,
            );
        });

        test("works with no partition", () => {
            assert.deepEqual(
                binaryFindPartition([1, 2, 3], () => false),
                -1,
            );
        });

        test("works with big arrays", () => {
            const index = 50168;
            const arr = Array.from<number>({ length: 1e5 })
                .fill(0, 0, index)
                .fill(1, index);

            assert.deepEqual(
                binaryFindPartition(arr, (v) => v === 1),
                index,
            );
        });
    });

    describe("removeIfPresent", () => {
        test("Supports a missing array", () => {
            assert.equal(removeIfPresent(undefined, true), undefined);
        });

        test("Does not remove items if the item is not in the array", () => {
            const arr = [1, 2, 3];
            removeIfPresent(arr, 4);
            assert.deepEqual(arr, [1, 2, 3]);
        });

        test("Removes a single item if it is present in the array", () => {
            const arr = [1, 2, 1];
            removeIfPresent(arr, 1);
            assert.deepEqual(arr, [2, 1]);
        });
    });

    describe("maxElementByScore", () => {
        test("Gets the max element", () => {
            const arr = [1, 2, 3];
            const item = maxElementByScore(arr, (x) => x);
            assert.deepEqual(item, 3);
        });

        test("Prioritizes elements earlier in the array", () => {
            const arr = [1, 2, 3];
            const item = maxElementByScore(arr, () => 1);
            assert.deepEqual(item, 1);
        });

        test("Returns undefined for an empty array", () => {
            const arr: unknown[] = [];
            const item = maxElementByScore(arr, () => 1);
            assert.deepEqual(item, undefined);
        });
    });
});
