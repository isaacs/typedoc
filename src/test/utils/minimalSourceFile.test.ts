import { assert, describe, test } from "ubqtest";
import "../setup.js";
import type { LineAndCharacter } from "typescript";
import { MinimalSourceFile } from "#utils";

describe("MinimalSourceFile", () => {
    test("Should do bounds checking", () => {
        const sf = new MinimalSourceFile("abc\n123\n4\n5", "");

        assert.throws(() => sf.getLineAndCharacterOfPosition(-1), Error);
        assert.throws(() => sf.getLineAndCharacterOfPosition(1000), Error);
    });

    test("Should support calculating lines", () => {
        const sf = new MinimalSourceFile("abc\n123\n4\n5", "");

        const check = (s: string, pos: LineAndCharacter) =>
            assert.deepEqual(sf.getLineAndCharacterOfPosition(sf.text.indexOf(s)), pos);

        check("a", { line: 0, character: 0 });
        check("b", { line: 0, character: 1 });
        check("\n", { line: 0, character: 3 });
        check("1", { line: 1, character: 0 });
        check("2", { line: 1, character: 1 });
        check("4", { line: 2, character: 0 });
        check("5", { line: 3, character: 0 });
    });

    test("#2605 Should handle multiple consecutive newlines", () => {
        const sf = new MinimalSourceFile("a\n\nb", "");

        assert.deepEqual(sf.getLineAndCharacterOfPosition(0), { line: 0, character: 0 }); // a
        assert.deepEqual(sf.getLineAndCharacterOfPosition(1), { line: 0, character: 1 }); // \n
        assert.deepEqual(sf.getLineAndCharacterOfPosition(2), { line: 1, character: 0 }); // \n
        assert.deepEqual(sf.getLineAndCharacterOfPosition(3), { line: 2, character: 0 }); // b
    });
});
