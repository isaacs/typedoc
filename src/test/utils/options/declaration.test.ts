import { assert, describe, test } from "ubqtest";
import "../../setup.js";
import { join, resolve } from "path";
import {
    type ArrayDeclarationOption,
    convert,
    type DeclarationOption,
    getDefaultValue,
    type MapDeclarationOption,
    type MixedDeclarationOption,
    type NumberDeclarationOption,
    type ObjectDeclarationOption,
    ParameterType,
    type StringDeclarationOption,
} from "../../../lib/utils/options/declaration.js";
import { normalizePath } from "#node-utils";

const emptyHelp = () => "";

describe("Options - conversions", () => {
    const optionWithType = (type: ParameterType) =>
        ({
            type,
            defaultValue: undefined,
            name: "test",
            help: emptyHelp,
        }) as DeclarationOption;

    test("Converts to numbers", () => {
        assert.deepEqual(
            convert("123", optionWithType(ParameterType.Number), ""),
            123,
        );
        assert.deepEqual(convert("a", optionWithType(ParameterType.Number), ""), 0);
        assert.deepEqual(convert(NaN, optionWithType(ParameterType.Number), ""), 0);
    });

    test("Converts to number if value is the lowest allowed value for a number option", () => {
        const declaration: NumberDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Number,
            minValue: 1,
            maxValue: 10,
            defaultValue: 1,
        };
        assert.deepEqual<unknown>(convert(1, declaration, ""), 1);
    });

    test("Generates an error if value is too low for a number option", () => {
        const declaration: NumberDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Number,
            minValue: 1,
            maxValue: 10,
            defaultValue: 1,
        };
        assert.throws(
            () => convert(0, declaration, ""),
            { message: "test must be between 1 and 10" },
        );
    });

    test("Generates an error if value is too low for a number option with no max", () => {
        const declaration: NumberDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Number,
            minValue: 1,
            defaultValue: 1,
        };
        assert.throws(
            () => convert(0, declaration, ""),
            { message: "test must be equal to or greater than 1" },
        );
    });

    test("Generates an error if value is too high for a number option with no min", () => {
        const declaration: NumberDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Number,
            maxValue: 10,
            defaultValue: 1,
        };
        assert.throws(
            () => convert(11, declaration, ""),
            { message: "test must be less than or equal to 10" },
        );
    });

    test("Converts to number if value is the highest allowed value for a number option", () => {
        const declaration: NumberDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Number,
            minValue: 1,
            maxValue: 10,
            defaultValue: 1,
        };
        assert.deepEqual<unknown>(convert(10, declaration, ""), 10);
    });

    test("Generates an error if value is too high for a number option", () => {
        const declaration: NumberDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Number,
            minValue: 1,
            maxValue: 10,
            defaultValue: 1,
        };
        assert.throws(
            () => convert(11, declaration, ""),
            { message: "test must be between 1 and 10" },
        );
    });

    test("Validates number options", () => {
        const declaration: NumberDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Number,
            validate: (value: number) => {
                if (value % 2 !== 0) {
                    throw new Error("test must be even");
                }
            },
        };
        assert.deepEqual<unknown>(convert(0, declaration, ""), 0);
        assert.deepEqual<unknown>(convert(2, declaration, ""), 2);
        assert.deepEqual<unknown>(convert(4, declaration, ""), 4);
        assert.throws(
            () => convert(1, declaration, ""),
            { message: "test must be even" },
        );
    });

    test("Converts to strings", () => {
        assert.deepEqual(
            convert("123", optionWithType(ParameterType.String), ""),
            "123",
        );
        assert.deepEqual(
            convert(123, optionWithType(ParameterType.String), ""),
            "123",
        );
        assert.deepEqual(
            convert(["1", "2"], optionWithType(ParameterType.String), ""),
            "1,2",
        );
        assert.deepEqual(
            convert(null, optionWithType(ParameterType.String), ""),
            "",
        );
        assert.deepEqual(
            convert(void 0, optionWithType(ParameterType.String), ""),
            "",
        );
    });

    test("Validates string options", () => {
        const declaration: StringDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.String,
            validate: (value: string) => {
                if (value !== value.toUpperCase()) {
                    throw new Error("test must be upper case");
                }
            },
        };
        assert.deepEqual<unknown>(convert("TOASTY", declaration, ""), "TOASTY");
        assert.throws(
            () => convert("toasty", declaration, ""),
            { message: "test must be upper case" },
        );
    });

    test("Converts to booleans", () => {
        assert.deepEqual(
            convert("a", optionWithType(ParameterType.Boolean), ""),
            true,
        );
        assert.deepEqual(
            convert([1], optionWithType(ParameterType.Boolean), ""),
            true,
        );
        assert.deepEqual<unknown>(
            convert(false, optionWithType(ParameterType.Boolean), ""),
            false,
        );
    });

    test("Converts to arrays", () => {
        assert.deepEqual<unknown>(convert("12,3", optionWithType(ParameterType.Array), ""), [
            "12,3",
        ]);
        assert.deepEqual<unknown>(
            convert(["12,3"], optionWithType(ParameterType.Array), ""),
            ["12,3"],
        );
        assert.throws(
            () => convert(true, optionWithType(ParameterType.Array), ""),
            { message: "The 'test' option must be set to an array of strings" },
        );

        assert.deepEqual<unknown>(
            convert("/,a", optionWithType(ParameterType.PathArray), ""),
            [normalizePath(resolve("/,a"))],
        );
        assert.deepEqual<unknown>(
            convert(
                ["/foo"],
                optionWithType(ParameterType.PathArray),
                "",
            ),
            [normalizePath(resolve("/foo"))],
        );
        assert.throws(
            () => convert(true, optionWithType(ParameterType.PathArray), ""),
            { message: "The 'test' option must be set to an array of strings" },
        );

        assert.deepEqual<unknown>(
            convert("a,b", optionWithType(ParameterType.ModuleArray), ""),
            ["a,b"],
        );
        assert.deepEqual<unknown>(
            convert(
                ["a,b"],
                optionWithType(ParameterType.ModuleArray),
                "",
            ),
            ["a,b"],
        );
        assert.throws(
            () => convert(true, optionWithType(ParameterType.ModuleArray), ""),
            { message: "The 'test' option must be set to an array of strings" },
        );

        assert.deepEqual(
            convert("a,b", optionWithType(ParameterType.PluginArray), ""),
            ["a,b"],
        );
        assert.deepEqual<unknown>(
            convert(
                ["a,b"],
                optionWithType(ParameterType.PluginArray),
                "",
            ),
            ["a,b"],
        );
        const fn = () => {};
        assert.deepEqual<unknown>(
            convert(
                ["a", fn],
                optionWithType(ParameterType.PluginArray),
                "",
            ),
            ["a", fn],
        );
        assert.throws(
            () => convert(true, optionWithType(ParameterType.PluginArray), ""),
            { message: "The 'test' option must be set to an array of strings/functions" },
        );

        assert.throws(
            () => convert(true, optionWithType(ParameterType.GlobArray), ""),
            { message: "The 'test' option must be set to an array of strings" },
        );
    });

    test("ModuleArray is resolved if relative", () => {
        assert.deepEqual(
            convert(
                ["./foo"],
                optionWithType(ParameterType.ModuleArray),
                "",
            ),
            [normalizePath(join(process.cwd(), "foo"))],
        );
    });

    test("PluginArray is resolved if relative", () => {
        assert.deepEqual(
            convert(
                ["./foo"],
                optionWithType(ParameterType.PluginArray),
                "",
            ),
            [normalizePath(join(process.cwd(), "foo"))],
        );
    });

    test("Validates array options", () => {
        const declaration: ArrayDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Array,
            validate: (value: string[]) => {
                if (value.length === 0) {
                    throw new Error("test must not be empty");
                }
            },
        };
        assert.deepEqual<unknown>(convert(["1"], declaration, ""), ["1"]);
        assert.deepEqual<unknown>(convert(["1", "2"], declaration, ""), ["1", "2"]);
        assert.throws(
            () => convert([], declaration, ""),
            { message: "test must not be empty" },
        );
    });

    test("Converts to mapped types", () => {
        const declaration: MapDeclarationOption<number> = {
            name: "",
            help: emptyHelp,
            type: ParameterType.Map,
            map: {
                a: 1,
                b: 2,
            },
            defaultValue: 1,
        };
        assert.deepEqual(convert("a", declaration, ""), 1);
        assert.deepEqual(convert("b", declaration, ""), 2);
        assert.deepEqual(convert(2, declaration, ""), 2);
    });

    test("Converts to mapped types with a map", () => {
        const declaration: MapDeclarationOption<number> = {
            name: "",
            help: emptyHelp,
            type: ParameterType.Map,
            map: new Map([
                ["a", 1],
                ["b", 2],
            ]),
            defaultValue: 1,
        };
        assert.deepEqual(convert("a", declaration, ""), 1);
        assert.deepEqual<unknown>(convert("b", declaration, ""), 2);
        assert.deepEqual<unknown>(convert(2, declaration, ""), 2);
    });

    test("Generates a nice error if value is invalid", () => {
        const declaration: MapDeclarationOption<number> = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Map,
            map: new Map([
                ["a", 1],
                ["b", 2],
            ]),
            defaultValue: 1,
        };
        assert.throws(
            () => convert("c", declaration, ""),
            { message: "test must be one of a, b" },
        );
    });

    test("Correctly handles enum types in the map error", () => {
        enum Enum {
            a,
            b,
        }
        const declaration = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Map,
            map: Enum,
            defaultValue: Enum.a,
        } as const;
        assert.throws(
            () => convert("c", declaration, ""),
            { message: "test must be one of a, b" },
        );
    });

    test("Passes through mixed", () => {
        const data = Symbol();
        assert.deepEqual(
            convert(data, optionWithType(ParameterType.Mixed), ""),
            data,
        );
    });

    test("Validates mixed options", () => {
        const declaration: MixedDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Mixed,
            defaultValue: "default",
            validate: (value: unknown) => {
                if (typeof value === "number") {
                    throw new Error("test must not be a number");
                }
            },
        };
        assert.deepEqual<unknown>(convert("text", declaration, ""), "text");
        assert.throws(
            () => convert(1, declaration, ""),
            { message: "test must not be a number" },
        );
    });
    test("Passes through object", () => {
        const data = {};
        assert.deepEqual(
            convert(data, optionWithType(ParameterType.Object), ""),
            data,
        );
    });

    test("Validates object options", () => {
        const declaration: ObjectDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Object,
            defaultValue: "default",
            validate: (value: unknown) => {
                if (typeof value !== "object" || Array.isArray(value)) {
                    throw new Error("test must be an object");
                }
            },
        };
        assert.deepEqual<unknown>(convert({}, declaration, ""), {});
        assert.throws(
            () => convert(1, declaration, ""),
            { message: "test must be an object" },
        );
    });

    test("Converts object options", () => {
        const declaration: ObjectDeclarationOption = {
            name: "test",
            help: emptyHelp,
            type: ParameterType.Object,
            defaultValue: { a: 1, b: 2 },
        };
        assert.deepEqual(
            convert({ b: 3 }, declaration, "", declaration.defaultValue),
            {
                a: 1,
                b: 3,
            },
        );
    });
});

describe("Options - default values", () => {
    function getDeclaration(
        type: ParameterType,
        defaultValue: unknown,
    ): DeclarationOption {
        return {
            type,
            defaultValue,
            name: "test",
            help: emptyHelp,
        } as DeclarationOption;
    }

    test("String", () => {
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.String, void 0)),
            "",
        );
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.String, "foo")),
            "foo",
        );
    });

    test("Path", () => {
        assert.deepEqual(getDefaultValue(getDeclaration(ParameterType.Path, void 0)), "");
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.Path, "foo")),
            normalizePath(resolve("foo")),
        );
    });

    test("Number", () => {
        assert.deepEqual(getDefaultValue(getDeclaration(ParameterType.Number, void 0)), 0);
        assert.deepEqual(getDefaultValue(getDeclaration(ParameterType.Number, 123)), 123);
        assert(
            Number.isNaN(
                getDefaultValue(getDeclaration(ParameterType.Number, NaN)),
            ),
        );
    });

    test("Boolean", () => {
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.Boolean, void 0)),
            false,
        );
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.Boolean, true)),
            true,
        );
    });

    test("Map", () => {
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.Map, void 0)),
            void 0,
        );
        const def = {};
        assert(getDefaultValue(getDeclaration(ParameterType.Map, def)) === def);
    });

    test("Mixed", () => {
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.Mixed, void 0)),
            void 0,
        );
        const def = {};
        assert(getDefaultValue(getDeclaration(ParameterType.Mixed, def)) === def);
    });

    test("Array", () => {
        assert.deepEqual(getDefaultValue(getDeclaration(ParameterType.Array, void 0)), []);
        assert.deepEqual(getDefaultValue(getDeclaration(ParameterType.Array, ["a"])), [
            "a",
        ]);
    });

    test("PathArray", () => {
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.PathArray, void 0)),
            [],
        );
        assert.deepEqual(getDefaultValue(getDeclaration(ParameterType.PathArray, ["a"])), [
            normalizePath(resolve("a")),
        ]);
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.PathArray, ["/a"])),
            [normalizePath(resolve("/a"))],
        );
    });

    test("ModuleArray", () => {
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.ModuleArray, void 0)),
            [],
        );
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.ModuleArray, ["a"])),
            ["a"],
        );
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.ModuleArray, ["./a"])),
            [normalizePath(resolve("./a"))],
        );
    });

    test("PluginArray", () => {
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.PluginArray, void 0)),
            [],
        );
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.PluginArray, ["a"])),
            ["a"],
        );
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.PluginArray, ["./a"])),
            [normalizePath(resolve("./a"))],
        );
    });

    test("GlobArray", () => {
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.GlobArray, void 0)),
            [],
        );
        assert.deepEqual(getDefaultValue(getDeclaration(ParameterType.GlobArray, ["a"])), [
            normalizePath(resolve("a")),
        ]);
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.GlobArray, ["**a"])),
            ["**a"],
        );
        assert.deepEqual(
            getDefaultValue(getDeclaration(ParameterType.GlobArray, ["#!a"])),
            ["#!" + normalizePath(resolve("a"))],
        );
    });
});
