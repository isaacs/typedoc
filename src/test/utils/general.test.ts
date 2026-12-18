import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { assert as assertFn, assertNever, dedent } from "#utils";

describe("general.ts", () => {
    test("dedent works on empty string", () => {
        assert.deepEqual<unknown>(dedent(""), "");
    });

    test("dedent works with indented text", () => {
        assert.deepEqual<unknown>(
            dedent(`
                Text here
            `),
            "Text here",
        );
    });

    test("dedent works with multiple lines", () => {
        assert.deepEqual<unknown>(
            dedent(`
                Text here
                    More indented
            `),
            "Text here\n    More indented",
        );
    });

    test("assertNever", () => {
        assert.throws(
            () => assertNever("x" as never),
            { message: `Expected handling to cover all possible cases, but it didn't cover: "x"` },
        );
    });

    test("assert", () => {
        assert.equal<unknown>(assertFn(true), undefined);
        assert.throws(() => assertFn(false), { message: "Assertion failed" });
    });
});
