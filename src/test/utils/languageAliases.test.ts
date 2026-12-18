import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { isSupportedLanguage } from "../../lib/utils/highlighter.js";

describe("Language aliases", () => {
    describe("Original language aliases", () => {
        test("js is present", () => {
            assert.deepEqual(isSupportedLanguage("js"), true);
        });
        test("ts is present", () => {
            assert.deepEqual(isSupportedLanguage("ts"), true);
        });
        test("sh is present", () => {
            assert.deepEqual(isSupportedLanguage("sh"), true);
        });
        test("bash is present", () => {
            assert.deepEqual(isSupportedLanguage("bash"), true);
        });
        test("zsh is present", () => {
            assert.deepEqual(isSupportedLanguage("zsh"), true);
        });
        test("text is present", () => {
            assert.deepEqual(isSupportedLanguage("text"), true);
        });
    });

    // non-exhaustive, just shows that some of the uncovered ones are now covered
    describe("Extended language aliases", () => {
        test("rb is present", () => {
            assert.deepEqual(isSupportedLanguage("rb"), true);
        });
        test("py is present", () => {
            assert.deepEqual(isSupportedLanguage("py"), true);
        });
        test("jssm is present", () => {
            assert.deepEqual(isSupportedLanguage("jssm"), true);
        });
    });

    // non-exhaustive, just shows that the basic names are upheld too
    describe("Basic ids", () => {
        test("ruby is present", () => {
            assert.deepEqual(isSupportedLanguage("ruby"), true);
        });
        test("python is present", () => {
            assert.deepEqual(isSupportedLanguage("python"), true);
        });
        test("javascript is present", () => {
            assert.deepEqual(isSupportedLanguage("javascript"), true);
        });
        test("typescript is present", () => {
            assert.deepEqual(isSupportedLanguage("typescript"), true);
        });
        test("fsl is present", () => {
            assert.deepEqual(isSupportedLanguage("fsl"), true);
        });
    });

    describe("Improper language aliases", () => {
        test("js2 is not present", () => {
            assert.deepEqual(isSupportedLanguage("js2"), false);
        });
    });
});
