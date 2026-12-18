import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { createGlobString, getCommonDirectory, normalizePath, splitGlobToPathAndSpecial } from "#node-utils";
import type { NormalizedPath } from "#utils";

describe("paths.ts", () => {
    describe("splitGlobToPathAndSpecial", () => {
        test("Returns the entire glob as path if there are no special parts", () => {
            assert.deepEqual(splitGlobToPathAndSpecial(""), { modifiers: "", path: "", glob: "" });
            assert.deepEqual(splitGlobToPathAndSpecial("src/test.ts"), {
                modifiers: "",
                path: "src/test.ts",
                glob: "",
            });
        });

        test("Splits the glob based on stars", () => {
            assert.deepEqual(splitGlobToPathAndSpecial("src/*.test.ts"), {
                modifiers: "",
                path: "src",
                glob: "*.test.ts",
            });
            assert.deepEqual(splitGlobToPathAndSpecial("*.test.ts"), { modifiers: "", path: "", glob: "*.test.ts" });
        });

        test("Splits the glob based on brackets", () => {
            assert.deepEqual(splitGlobToPathAndSpecial("src/[ui]/*.test.ts"), {
                modifiers: "",
                path: "src",
                glob: "[ui]/*.test.ts",
            });
        });

        test("Handles globs with brace expansion", () => {
            assert.deepEqual(splitGlobToPathAndSpecial("{a,b}/*.ts"), { modifiers: "", path: "", glob: "{a,b}/*.ts" });
        });

        test("Handles commented globs", () => {
            assert.deepEqual(splitGlobToPathAndSpecial("#{a,b}/*.ts"), {
                modifiers: "#",
                path: "",
                glob: "{a,b}/*.ts",
            });
            assert.deepEqual(splitGlobToPathAndSpecial("#src/*.ts"), { modifiers: "#", path: "src", glob: "*.ts" });
            assert.deepEqual(splitGlobToPathAndSpecial("#src/index.ts"), {
                modifiers: "#",
                path: "src/index.ts",
                glob: "",
            });
        });

        test("Handles escaped glob parts", () => {
            assert.deepEqual(splitGlobToPathAndSpecial("src/\\[ui\\]/*.ts"), {
                modifiers: "",
                path: "src/[ui]",
                glob: "*.ts",
            });

            assert.deepEqual(splitGlobToPathAndSpecial("src/\\[ui]/*.ts"), {
                modifiers: "",
                path: "src/[ui]",
                glob: "*.ts",
            });
        });

        test("Handles escaped glob parts with braces", () => {
            assert.deepEqual(splitGlobToPathAndSpecial("src/{\\[ui\\],abc}/*.ts"), {
                modifiers: "",
                path: "src",
                glob: "{\\[ui\\]/*.ts,abc/*.ts}",
            });
        });
    });

    describe("createGlobString", () => {
        test("Handles global globs", () => {
            assert.deepEqual<unknown>(
                createGlobString("/d/test/typedoc" as NormalizedPath, "**/abc/*.ts"),
                "**/abc/*.ts",
            );
        });

        test("Handles negated global globs", () => {
            assert.deepEqual<unknown>(
                createGlobString("/d/test/typedoc" as NormalizedPath, "!**/abc/*.ts"),
                "!**/abc/*.ts",
            );
        });

        test("Handles commented global globs", () => {
            assert.deepEqual<unknown>(
                createGlobString("/d/test/typedoc" as NormalizedPath, "#**/abc/*.ts"),
                "#**/abc/*.ts",
            );
        });

        test("Handles file paths", () => {
            if (process.platform == "win32") {
                assert.deepEqual<unknown>(
                    createGlobString("C:/test/typedoc" as NormalizedPath, "src/index.ts"),
                    "C:/test/typedoc/src/index.ts",
                );
            } else {
                assert.deepEqual<unknown>(
                    createGlobString("/test/typedoc" as NormalizedPath, "src/index.ts"),
                    "/test/typedoc/src/index.ts",
                );
            }
        });
    });

    describe("getCommonDirectory", () => {
        test("Returns the empty string if no files are provided", () => {
            assert.deepEqual(getCommonDirectory([]), "");
        });

        test("Returns the dirname if only one file is provided", () => {
            assert.deepEqual<unknown>(getCommonDirectory(["a/b/c.ts"]), "a/b");
        });

        test("Handles duplicates paths appropriately", () => {
            const p = "a/b/c";
            assert.deepEqual<unknown>(getCommonDirectory([p, p]), p);
        });

        test("Gets the path common to all files", () => {
            assert.deepEqual<unknown>(
                getCommonDirectory(["/a/b/c", "/a/b/c/d/e", "/a/b/d"]),
                "/a/b",
            );
        });

        test("Does not respect Windows path separator, #2825", () => {
            assert.deepEqual<unknown>(getCommonDirectory(["/a/b\\]/c", "/a/b\\]/d"]), "/a/b\\]");
        });
    });

    describe("normalizePath", () => {
        const winTest = (name: string, fn: () => void) =>
            test(name, { skip: process.platform !== "win32" && "only on Windows" }, fn);
        const nixTest = (name: string, fn: () => void) =>
            test(name, { skip: process.platform === "win32" && "not on Windows" }, fn);

        winTest("Returns paths with forward slashes", () => {
            assert.deepEqual<unknown>(
                normalizePath("test\\test\\another/forward"),
                "test/test/another/forward",
            );
        });

        winTest("Normalizes drive letters", () => {
            assert.deepEqual<unknown>(normalizePath("c:\\foo"), "C:/foo");
            assert.deepEqual<unknown>(normalizePath("D:/foo"), "D:/foo");
        });

        winTest("Checks for unix style paths", () => {
            assert.deepEqual<unknown>(normalizePath("/c/users/you"), "C:/users/you");
        });

        nixTest("Returns the original path", () => {
            assert.deepEqual<unknown>(normalizePath("/c/users\\foo"), "/c/users\\foo");
        });

        describe("fast-path", () => {
            test("returns input unchanged when already normalized (POSIX-style)", () => {
                assert.deepEqual<unknown>(normalizePath("/Users/foo/bar.ts"), "/Users/foo/bar.ts");
            });

            test("returns input unchanged when already normalized (Windows-style upper-cased)", () => {
                assert.deepEqual<unknown>(normalizePath("C:/Users/foo/bar.ts"), "C:/Users/foo/bar.ts");
            });

            winTest("still normalizes when input has backslashes", () => {
                // On non-Windows this is a no-op (backslashes are legal POSIX filename chars
                // and pass through unchanged); on Windows the slow path converts them to `/`.
                // We just check no error and the result is a string.
                const result = normalizePath("C:\\Users\\foo\\bar.ts");
                assert.deepEqual<unknown>(result, "C:/Users/foo/bar.ts");
            });
        });
    });
});
