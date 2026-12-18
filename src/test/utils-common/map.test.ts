import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { DefaultMap, StableKeyMap } from "#utils";

describe("DefaultMap", () => {
    test("Creates entries if they do not exist", () => {
        const map = new DefaultMap<string, number>(() => 123);

        assert.deepEqual(map.get("a"), 123);
        map.set("b", 5);
        assert.deepEqual(map.get("b"), 5);
        assert.deepEqual(map.getNoInsert("c"), undefined);
    });
});

describe("StableKeyMap", () => {
    interface StableKeyed {
        getStableKey(): string;
    }
    const a = {
        id: 1,
        getStableKey() {
            return "a";
        },
    };
    const a2 = {
        id: 2,
        getStableKey() {
            return "a";
        },
    };

    test("Inserts objects via a stable key", () => {
        const map = new StableKeyMap<StableKeyed, number>();

        assert.deepEqual(map.size, 0);
        map.set(a, 1);
        assert.deepEqual(map.size, 1);
        assert.deepEqual(map.get(a), 1);
        assert.deepEqual(map.get(a2), 1);
    });

    test("Supports clear()", () => {
        const map = new StableKeyMap<StableKeyed, number>();
        map.set(a, 1);
        map.clear();
        assert.deepEqual(map.size, 0);
    });

    test("Supports delete()", () => {
        const map = new StableKeyMap<StableKeyed, number>();
        map.set(a, 1);
        assert.deepEqual(map.delete(a2), true);
        assert.deepEqual(map.size, 0);
    });

    test("Supports forEach()", () => {
        const map = new StableKeyMap<StableKeyed, number>();
        map.set(a, 1);
        let called = false;
        map.forEach((value, key, map2) => {
            called = true;
            assert.deepEqual(value, 1);
            assert(key === a);
            assert(map === map2);
        });
        assert(called);
    });

    test("Supports entries()", () => {
        const map = new StableKeyMap<StableKeyed, number>();
        map.set(a, 1);
        let called = false;
        for (const [key, value] of map.entries()) {
            called = true;
            assert.deepEqual(value, 1);
            assert(key === a);
        }
        assert(called);
    });

    test("Supports keys()", () => {
        const map = new StableKeyMap<StableKeyed, number>();
        map.set(a, 1);
        let called = false;
        for (const key of map.keys()) {
            called = true;
            assert(key === a);
        }
        assert(called);
    });

    test("Supports values()", () => {
        const map = new StableKeyMap<StableKeyed, number>();
        map.set(a, 1);
        let called = false;
        for (const value of map.values()) {
            called = true;
            assert.deepEqual(value, 1);
        }
        assert(called);
    });

    test("Supports [Symbol.iterator]", () => {
        const map = new StableKeyMap<StableKeyed, number>();
        map.set(a, 1);
        let called = false;
        for (const [key, value] of map) {
            called = true;
            assert.deepEqual(value, 1);
            assert(key === a);
        }
        assert(called);
    });
});
