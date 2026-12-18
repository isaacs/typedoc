import { assert, describe, test } from "ubqtest";
import "./setup.js";
import {
    meaningToString,
    parseComponent,
    parseComponentPath,
    parseDeclarationReference,
    parseMeaning,
    parseModuleSource,
    parseString,
    parseSymbolReference,
} from "#utils";

describe("Declaration References", () => {
    describe("String parsing", () => {
        const parse = (s: string) => parseString(s, 0, s.length)?.[0];

        test("Fails if string does not start with a double quote", () => {
            assert.deepEqual(parse("x"), undefined);
        });

        test("Fails if string includes a line terminator", () => {
            assert.deepEqual(parse('"a\nb"'), undefined);
        });

        test("Fails if string is unclosed", () => {
            assert.deepEqual(parse('"abc'), undefined);
        });

        test("Bails on bad escapes", () => {
            assert.deepEqual(parse('"\\123"'), undefined);
            assert.deepEqual(parse('"\\xZZ"'), undefined);
            assert.deepEqual(parse('"\\uAAAZ"'), undefined);
            assert.deepEqual(parse('"\\u4"'), undefined);
            assert.deepEqual(parse('"\\u{41"'), undefined);
            assert.deepEqual(parse('"\\uZ"'), undefined);
            assert.deepEqual(parse('"\\u{FFFFFFFFFFFFFFFFFFFFFFF}"'), undefined);
        });

        test("Parses successfully", () => {
            assert.deepEqual(parse('"abc\\x41\\u0041\\u{42}z\\n\\a\\0"'), "abcAABz\na\0");
        });
    });

    describe("Component parsing", () => {
        const parse = (s: string) => parseComponent(s, 0, s.length)?.[0];

        test("Fails if it is an invalid string", () => {
            assert.deepEqual(parse('"asdf'), undefined);
        });

        test("Fails if there is no valid string", () => {
            assert.deepEqual(parse(""), undefined);
            assert.deepEqual(parse("\n"), undefined);
        });

        test("Reads valid component", () => {
            assert.deepEqual(parse("abc"), "abc");
            assert.deepEqual(parse('"abc"'), "abc");
        });
    });

    describe("Component Path parsing", () => {
        const parse = (s: string) => parseComponentPath(s, 0, s.length)?.[0];

        test("Fails if it is an invalid string", () => {
            assert.deepEqual(parse('"asdf'), undefined);
        });

        test("Fails if a later part of the path fails to parse", () => {
            assert.deepEqual(parse('a."asdf'), undefined);
        });

        test("Parses a path", () => {
            assert.deepEqual(parse("a.b"), [
                { navigation: ".", path: "a" },
                { navigation: ".", path: "b" },
            ]);
            assert.deepEqual(parse('a#"b"'), [
                { navigation: ".", path: "a" },
                { navigation: "#", path: "b" },
            ]);
        });
    });

    describe("Meaning parsing", () => {
        const parse = (s: string) => {
            const meaning = parseMeaning(s, 0, s.length);
            if (meaning) {
                assert.deepEqual(
                    meaning[1],
                    s.length,
                    "Parse did not consume full string",
                );
            }
            return meaning?.[0];
        };

        test("Fails if string does not start with :", () => {
            assert.deepEqual(parse("class"), undefined);
        });

        test("Parses a bare keyword", () => {
            assert.deepEqual(parse(":class"), { keyword: "class" });
        });

        test("Parses a keyword with index", () => {
            assert.deepEqual(parse(":class(123)"), { keyword: "class", index: 123 });
        });

        test("Does not parse index if invalid", () => {
            const input = ":class(123";
            const meaning = parseMeaning(input, 0, input.length);
            assert.deepEqual(meaning, [{ keyword: "class" }, ":class".length]);
        });

        test("Parses an index", () => {
            assert.deepEqual(parse(":(123)"), { keyword: undefined, index: 123 });
        });

        test("Parses a bare index", () => {
            assert.deepEqual(parse(":123"), { index: 123 });
        });

        test("Parses a user identifier", () => {
            assert.deepEqual(parse(":USER_IDENT"), { label: "USER_IDENT" });
        });
    });

    describe("Symbol reference parsing", () => {
        const parse = (s: string) => parseSymbolReference(s, 0, s.length)?.[0];

        test("Fails if both parses fail", () => {
            assert.deepEqual(parse(":bad"), undefined);
        });

        test("Succeeds if path succeeds", () => {
            assert.deepEqual(parse("a"), {
                path: [{ navigation: ".", path: "a" }],
                meaning: undefined,
            });
        });

        test("Succeeds if meaning succeeds", () => {
            assert.deepEqual(parse(":class"), {
                path: undefined,
                meaning: { keyword: "class" },
            });
        });

        test("Succeeds both succeed", () => {
            assert.deepEqual(parse("a:class(1)"), {
                path: [{ navigation: ".", path: "a" }],
                meaning: { keyword: "class", index: 1 },
            });
        });
    });

    describe("Module source parsing", () => {
        const parse = (s: string) => parseModuleSource(s, 0, s.length)?.[0];

        test("Fails if empty", () => {
            assert.deepEqual(parse(""), undefined);
            assert.deepEqual(parse("!"), undefined);
        });

        test("Parses strings", () => {
            assert.deepEqual(parse('"ab"'), "ab");
        });

        test("Parses module source characters", () => {
            assert.deepEqual(parse("abc.def"), "abc.def");
        });
    });

    describe("Full reference parsing", () => {
        const parse = (s: string) => parseDeclarationReference(s, 0, s.length)?.[0];

        test("Parses module if there is one", () => {
            assert.deepEqual(parse("abc!"), {
                moduleSource: "abc",
                resolutionStart: "global",
                symbolReference: undefined,
            });
        });

        test("Does not parse module if there is not one", () => {
            assert.deepEqual(parse("abc#def"), {
                moduleSource: undefined,
                resolutionStart: "local",
                symbolReference: {
                    path: [
                        { navigation: ".", path: "abc" },
                        { navigation: "#", path: "def" },
                    ],
                    meaning: undefined,
                },
            });
        });

        test("Supports referencing global symbols", () => {
            assert.deepEqual(parse("!abc#def"), {
                moduleSource: undefined,
                resolutionStart: "global",
                symbolReference: {
                    path: [
                        { navigation: ".", path: "abc" },
                        { navigation: "#", path: "def" },
                    ],
                    meaning: undefined,
                },
            });
        });

        test("Doesn't crash with an empty/invalid reference", () => {
            assert.deepEqual(parse(""), undefined);
            assert.deepEqual(parse("@test/foo"), undefined);
        });

        test("Handles module reference with top level ~ reference", () => {
            assert.deepEqual(parse("mod!~foo"), {
                moduleSource: "mod",
                resolutionStart: "global",
                symbolReference: {
                    path: [{ navigation: "~", path: "foo" }],
                    meaning: undefined,
                },
            });
        });
    });

    describe("meaningToString", () => {
        test("Converts to string", () => {
            assert.deepEqual(meaningToString({ keyword: "class" }), "class");
            assert.deepEqual(meaningToString({ keyword: "class", index: 1 }), "class(1)");
            assert.deepEqual(meaningToString({ label: "X" }), "X");
            assert.deepEqual(meaningToString({}), "");
        });
    });
});
