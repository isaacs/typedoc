import { JSONOutput, splitUnquotedString } from "../lib/index.js";
import { assert, describe, test } from "ubqtest";
import "./setup.js";
import { JSON_SCHEMA_VERSION } from "../lib/models/ProjectReflection.js";

describe("Project", function () {
    describe("splitUnquotedString", () => {
        let result: string[] | undefined;

        test("unquoted string", function () {
            result = splitUnquotedString("foo.bar", ".");
            assert.equal(result.length, 2, "Wrong length");
            assert.equal(result[0], "foo", "Wrong split");
            assert.equal(result[1], "bar", "Wrong split");
        });

        test("quoted string", function () {
            result = splitUnquotedString('"foo.bar"', ".");
            assert.equal(result.length, 1, "Wrong length");
            assert.equal(result[0], '"foo.bar"', "Wrong split");
        });

        test("quoted start, unquoted end", function () {
            result = splitUnquotedString('"foo.d".bar', ".");
            assert.equal(result.length, 2, "Wrong length");
            assert.equal(result[0], '"foo.d"', "Wrong split");
            assert.equal(result[1], "bar", "Wrong split");
        });

        test("unmatched quotes", function () {
            result = splitUnquotedString('"foo.d', ".");
            assert.equal(result.length, 2, "Wrong length");
            assert.equal(result[0], '"foo', "Wrong split");
            assert.equal(result[1], "d", "Wrong split");
        });
    });

    describe("JSON schema version", () => {
        assert.equal(JSON_SCHEMA_VERSION, JSONOutput.SCHEMA_VERSION);
    });
});
