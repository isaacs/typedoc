import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { ReflectionKind } from "../../lib/models/index.js";
import { debugFlags, getEnumFlags, getEnumKeys, hasAllFlags, hasAnyFlag, removeFlag } from "#utils";

describe("Enum utils", () => {
    test("getEnumFlags", () => {
        const keys = getEnumFlags(123);
        assert.deepEqual<unknown>(keys, [1, 2, 8, 16, 32, 64]);
    });

    test("removeFlag", () => {
        assert.deepEqual<unknown>(removeFlag(3, 2), 1);
        assert.deepEqual<unknown>(removeFlag(3, 1), 2);
        assert.deepEqual(removeFlag(3, 4), 3);
    });

    test("hasAllFlags", () => {
        assert.deepEqual(hasAllFlags(3, 1), true);
        assert.deepEqual(hasAllFlags(3, 1 | 2), true);
        assert.deepEqual(hasAllFlags(3, 1 | 4), false);
    });

    test("hasAnyFlag", () => {
        assert.deepEqual(hasAnyFlag(3, 1), true);
        assert.deepEqual(hasAnyFlag(3, 1 | 2), true);
        assert.deepEqual(hasAnyFlag(3, 1 | 4), true);
        assert.deepEqual(hasAnyFlag(3, 4), false);
    });

    test("debugFlags", () => {
        enum Flags {
            A = 1,
            B = 2,
            C = 4,
        }
        assert.deepEqual(debugFlags(Flags, Flags.A), ["A"]);
        assert.deepEqual(debugFlags(Flags, Flags.A | Flags.B), ["A", "B"]);
        assert.deepEqual(debugFlags(Flags, Flags.A | Flags.C), ["A", "C"]);
        assert.deepEqual(debugFlags(Flags, 0), []);
    });

    test("getEnumKeys", () => {
        const keys = getEnumKeys(ReflectionKind);
        assert(keys.includes("Project"));
        assert(!keys.includes("SignatureContainer"));
    });
});
