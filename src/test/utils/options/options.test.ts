import { Options, ParameterType } from "../../../lib/utils/index.js";
import { type MapDeclarationOption, type NumberDeclarationOption, Option } from "../../../lib/utils/index.js";
import { assert, beforeEach, describe, test } from "ubqtest";
import "../../setup.js";
import type { DeclarationOption, EmitStrategy } from "../../../lib/utils/options/index.js";
import { LogLevel } from "#utils";
import { TestLogger } from "../../TestLogger.js";
import { ts } from "#node-utils";

describe("Options", () => {
    let options: Options & {
        addDeclaration(declaration: Readonly<DeclarationOption>): void;
        getValue(name: string): unknown;
    };

    beforeEach(() => {
        options = new Options();
        options.addDeclaration({
            name: "mapped",
            type: ParameterType.Map,
            map: { a: 1 },
            defaultValue: 2,
            help: () => "",
        });
    });

    test("Errors on duplicate declarations", () => {
        let threw = false;
        try {
            options.addDeclaration({
                name: "help",
                help: () => "",
                type: ParameterType.Boolean,
            });
        } catch {
            threw = true;
        }

        assert.deepEqual(threw, true);
    });

    test("Does not throw if number declaration has no min and max values", () => {
        const declaration: NumberDeclarationOption = {
            name: "test-number-declaration",
            help: () => "",
            type: ParameterType.Number,
            defaultValue: 1,
        };
        options.addDeclaration(declaration);
        assert.deepEqual(options.getDeclaration(declaration.name), declaration);
    });

    test("Does not throw if default value is out of range for number declaration", () => {
        const declaration: NumberDeclarationOption = {
            name: "test-number-declaration",
            help: () => "",
            type: ParameterType.Number,
            minValue: 1,
            maxValue: 10,
            defaultValue: 0,
        };
        options.addDeclaration(declaration);
        assert.deepEqual(options.getDeclaration(declaration.name), declaration);
    });

    test("Does not throw if a map declaration has a default value that is not part of the map of possible values", () => {
        const declaration: MapDeclarationOption<number> = {
            name: "testMapDeclarationWithForeignDefaultValue",
            help: () => "",
            type: ParameterType.Map,
            map: new Map([
                ["a", 1],
                ["b", 2],
            ]),
            defaultValue: 0,
        };
        options.addDeclaration(declaration);
        assert.deepEqual(options.getDeclaration(declaration.name), declaration);
    });

    test("Throws on attempt to get an undeclared option", () => {
        assert.throws(() => options.getValue("does-not-exist"), Error);
    });

    test("Does not allow fetching compiler options through getValue", () => {
        assert.throws(() => options.getValue("target"), Error);
    });

    test("Errors if converting a set value errors", () => {
        assert.throws(() => options.setValue("mapped" as any, "nonsense" as any), Error);
    });

    test("Errors if setting flags to an invalid value", () => {
        assert.throws(() => options.setValue("validation", "bad" as never), Error);
        assert.throws(() => options.setValue("validation", void 0 as never), Error);
        assert.throws(() => options.setValue("validation", { notExported: "bad" } as never), Error);
    });

    test("Errors if setting a flag which does not exist", () => {
        assert.throws(() => options.setValue("validation", { doesNotExist: true } as never), Error);
    });

    test("Allows setting flag objects to true/false", () => {
        options.setValue("validation", true);
        assert.deepEqual(options.getValue("validation"), {
            notExported: true,
            notDocumented: true,
            invalidLink: true,
            invalidPath: true,
            rewrittenLink: true,
            unusedMergeModuleWith: true,
        });

        options.setValue("validation", false);
        assert.deepEqual(options.getValue("validation"), {
            notExported: false,
            notDocumented: false,
            invalidLink: false,
            invalidPath: false,
            rewrittenLink: false,
            unusedMergeModuleWith: false,
        });
    });

    test("Resets a flag to the default if set to null", () => {
        const options = new Options();

        options.setValue("validation", { notExported: true });
        options.setValue("validation", { notExported: null! });
        assert.deepEqual(options.getValue("validation").notExported, true);

        options.setValue("validation", { notExported: false });
        options.setValue("validation", { notExported: null! });
        assert.deepEqual(options.getValue("validation").notExported, true);
    });

    test("Handles mapped enums properly", () => {
        const options = new Options();

        assert.deepEqual(options.getValue("logLevel"), LogLevel.Info);
        options.setValue("logLevel", LogLevel.Error);
        assert.deepEqual(options.getValue("logLevel"), LogLevel.Error);
        options.setValue("logLevel", "Verbose");
        assert.deepEqual(options.getValue("logLevel"), LogLevel.Verbose);
    });

    test("Supports directly getting values", () => {
        assert.deepEqual(options.getRawValues().entryPoints, []);
    });

    test("Supports checking if an option is set", () => {
        const options = new Options();
        assert.deepEqual(options.isSet("excludePrivate"), false);
        options.setValue("excludePrivate", false);
        assert.deepEqual(options.isSet("excludePrivate"), true);
        options.reset();
        assert.deepEqual(options.isSet("excludePrivate"), false);

        assert.throws(() => options.isSet("does not exist" as never), Error);
    });

    test("Supports resetting values", () => {
        const options = new Options();

        options.setValue("entryPoints", ["x"]);
        const oldExcludeTags = options.getValue("excludeTags");
        options.setValue("excludeTags", ["@x"]);
        options.reset();

        assert.deepEqual(options.getValue("entryPoints"), []);
        assert.deepEqual(options.getValue("excludeTags"), oldExcludeTags);
    });

    test("Supports resetting a single value", () => {
        const options = new Options();

        options.setValue("name", "test");
        const originalExclude = options.getValue("excludeTags");
        options.setValue("excludeTags", ["@x"]);
        options.reset("excludeTags");

        assert.deepEqual(options.getValue("name"), "test");
        assert.deepEqual(options.getValue("excludeTags"), originalExclude);
    });

    test("Throws if resetting a single value which does not exist", () => {
        const options = new Options();

        assert.throws(() => options.reset("thisOptionDoesNotExist" as never), Error);
    });

    test("Handles tsconfig overrides which aren't strings, #3000", () => {
        const logger = new TestLogger();
        const options = new Options();

        options.setValue("compilerOptions", {
            moduleResolution: "bundler",
        });

        const compilerOptions = options.getCompilerOptions(logger);
        assert.deepEqual(compilerOptions.moduleResolution, ts.ModuleResolutionKind.Bundler);
    });

    test("Handles tsconfig overrides which are invalid, #3000", () => {
        const logger = new TestLogger();
        const options = new Options();

        options.setValue("compilerOptions", {
            moduleResolution: "bad",
        });

        const compilerOptions = options.getCompilerOptions(logger);
        assert.deepEqual(compilerOptions.moduleResolution, undefined);

        logger.expectMessage("error: Failed to apply compilerOptions overrides: *");
    });
});

describe("Option", () => {
    class Container {
        constructor(public options: Options) {}

        @Option("emit")
        accessor emit!: EmitStrategy;
    }

    test("Supports fetching options", () => {
        const options = new Options();

        const container = new Container(options);
        assert.deepEqual(container.emit, "docs");
    });

    test("Updates as option values change", () => {
        const options = new Options();

        const container = new Container(options);
        assert.deepEqual(container.emit, "docs");

        options.setValue("emit", "both");
        assert.deepEqual(container.emit, "both");
    });
});
