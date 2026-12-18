import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { Validation } from "#utils";

describe("Validation Utils", () => {
    test("Should be able to validate optional values", () => {
        assert(Validation.validate(Validation.optional(String), null));
        assert(Validation.validate(Validation.optional(String), undefined));
        assert(Validation.validate(Validation.optional(String), ""));
    });

    test("Should be able to validate a boolean", () => {
        assert(Validation.validate(Boolean, false));
        assert(!Validation.validate(Boolean, 123));
        assert(!Validation.validate(Boolean, ""));
    });

    test("Should be able to validate a number", () => {
        assert(!Validation.validate(Number, false));
        assert(Validation.validate(Number, 123));
        assert(!Validation.validate(Number, ""));
    });

    test("Should be able to validate a string", () => {
        assert(!Validation.validate(String, false));
        assert(!Validation.validate(String, 123));
        assert(Validation.validate(String, ""));
    });

    test("Should be able to validate an array", () => {
        assert(Validation.validate([Array, String], []));
        assert(Validation.validate([Array, String], ["a"]));
        assert(!Validation.validate([Array, String], ["a", 1]));
    });

    test("Should be able to validate with a custom function", () => {
        assert(Validation.validate(Validation.isTagString, "@foo"));
        assert(!Validation.validate(Validation.isTagString, true));
    });

    test("Should be able to validate a set of literals", () => {
        assert(Validation.validate(["a", "b", "c"] as const, "a"));
        assert(Validation.validate(["a", "b", "c"] as const, "c"));
        assert(!Validation.validate(["a", "b", "c"] as const, "d"));
    });

    test("Should be able to validate an object", () => {
        const schema = {
            x: String,
            y: Validation.optional(Number),
        };

        assert(Validation.validate(schema, { x: "" }));
        assert(Validation.validate(schema, { x: "", y: 0 }));
        assert(Validation.validate(schema, { x: "", y: 0, z: 123 }));
        assert(!Validation.validate(schema, { y: 123 }));
        assert(!Validation.validate(schema, null));
        assert(!Validation.validate(schema, true));
    });

    test("Should support not checking for excess properties (default)", () => {
        const schema = {
            x: String,
            [Validation.additionalProperties]: true,
        };

        assert(Validation.validate(schema, { x: "" }));
        assert(Validation.validate(schema, { x: "", y: "" }));
    });

    test("Should support checking for excess properties", () => {
        const schema = {
            x: String,
            [Validation.additionalProperties]: false,
        };

        assert(Validation.validate(schema, { x: "" }));
        assert(!Validation.validate(schema, { x: "", y: "" }));
    });
});
