import { afterEach, assert, beforeEach, describe, test } from "ubqtest";
import "../../../setup.js";

import { createGlobString, normalizePath, Options } from "../../../../lib/utils/index.js";
import { ArgumentsReader } from "../../../../lib/utils/options/readers/index.js";
import {
    type MapDeclarationOption,
    type NumberDeclarationOption,
    ParameterType,
} from "../../../../lib/utils/options/index.js";
import { join } from "path";
import { TestLogger } from "../../../TestLogger.js";

const emptyHelp = () => "";

describe("Options - ArgumentsReader", () => {
    const logger = new TestLogger();
    afterEach(() => logger.reset());
    // Note: We lie about the type of Options here since we want the less strict
    // behavior for tests. If TypeDoc ever gets a numeric option, then we can
    // exclusively use the builtin options for tests and this cast can go away.
    let options: Options & {
        addDeclaration(
            declaration: Readonly<NumberDeclarationOption> & {
                name: "numOption";
            },
        ): void;
        addDeclaration(
            declaration: Readonly<MapDeclarationOption<number>> & {
                name: "mapped";
            },
        ): void;
        getValue(name: "numOption"): number;
        getValue(name: "mapped"): number;
    };

    beforeEach(() => {
        options = new Options();
        options.addDeclaration({
            name: "numOption",
            help: emptyHelp,
            type: ParameterType.Number,
        });
        options.addDeclaration({
            name: "mapped",
            type: ParameterType.Map,
            help: emptyHelp,
            map: { a: 1, b: 2 },
            defaultValue: 3,
        });
    });

    function testCase(name: string, args: string[], cb: () => void) {
        test(name, async () => {
            const reader = new ArgumentsReader(1, args);
            options.reset();
            options.addReader(reader);
            await options.read(logger);
            cb();
        });
    }

    testCase("Puts arguments with no flag into inputFiles", ["foo", "bar"], () => {
        assert.deepEqual(options.getValue("entryPoints"), [
            createGlobString(normalizePath(process.cwd()), "foo"),
            createGlobString(normalizePath(process.cwd()), "bar"),
        ]);
    });

    testCase("Works with string options", ["--out", "outDir"], () => {
        assert.deepEqual(options.getValue("out"), normalizePath(join(process.cwd(), "outDir")));
    });

    testCase("Works with number options", ["-numOption", "123"], () => {
        assert.deepEqual(options.getValue("numOption"), 123);
    });

    testCase("Works with boolean options", ["--includeVersion"], () => {
        assert.deepEqual(options.getValue("includeVersion"), true);
    });

    testCase(
        "Allows setting boolean options with a value",
        ["--includeVersion", "TrUE"],
        () => {
            assert.deepEqual(options.getValue("includeVersion"), true);
            assert.deepEqual(options.getValue("entryPoints"), []);
        },
    );

    testCase(
        "Allows setting boolean options to false with a value",
        ["--includeVersion", "FALse"],
        () => {
            assert.deepEqual(options.getValue("includeVersion"), false);
            assert.deepEqual(options.getValue("entryPoints"), []);
        },
    );

    testCase(
        "Bool options do not improperly consume arguments",
        ["--includeVersion", "foo"],
        () => {
            assert.deepEqual(options.getValue("includeVersion"), true);
            assert.deepEqual(options.getValue("entryPoints"), [
                createGlobString(normalizePath(process.cwd()), "foo"),
            ]);
        },
    );

    testCase("Works with map options", ["--mapped", "b"], () => {
        assert.deepEqual(options.getValue("mapped"), 2);
    });

    testCase("Works with array options", ["--exclude", "a"], () => {
        assert.deepEqual(options.getValue("exclude"), [createGlobString(normalizePath(process.cwd()), "a")]);
    });

    testCase(
        "Works with array options passed multiple times",
        ["--exclude", "a", "--exclude", "b"],
        () => {
            assert.deepEqual(options.getValue("exclude"), [
                createGlobString(normalizePath(process.cwd()), "a"),
                createGlobString(normalizePath(process.cwd()), "b"),
            ]);
        },
    );

    test("Errors if given an unknown option", async () => {
        const similarOptions = options.getSimilarOptions("badOption");
        const reader = new ArgumentsReader(1, ["--badOption"]);
        options.reset();
        options.addReader(reader);
        await options.read(logger);
        logger.expectMessage(
            `error: Unknown option: --badOption, you may have meant:\n\t${
                similarOptions.join(
                    "\n\t",
                )
            }`,
        );
    });

    test("Warns if option is expecting a value but no value is provided", async () => {
        const reader = new ArgumentsReader(1, ["--out"]);
        options.reset();
        options.addReader(reader);
        const logger = new TestLogger();
        await options.read(logger);
        logger.expectMessage(
            "warn: --out expected a value, but none was given as an argument",
        );
        logger.expectNoOtherMessages();
    });

    testCase(
        "Works with flag values without specifying a value",
        ["--validation.invalidLink"],
        () => {
            assert.deepEqual(logger.hasErrors(), false);
            assert.deepEqual(logger.hasWarnings(), false);
            assert.deepEqual(options.getValue("validation"), {
                notExported: true,
                notDocumented: false,
                invalidLink: true,
                invalidPath: true,
                rewrittenLink: true,
                unusedMergeModuleWith: true,
            });
        },
    );

    testCase(
        "Works with flag values with specifying a value",
        [
            "--validation.invalidLink",
            "true",
            "--validation.notExported",
            "false",
        ],
        () => {
            assert.deepEqual(logger.hasErrors(), false);
            assert.deepEqual(logger.hasWarnings(), false);
            assert.deepEqual(options.getValue("validation"), {
                notExported: false,
                notDocumented: false,
                invalidLink: true,
                invalidPath: true,
                rewrittenLink: true,
                unusedMergeModuleWith: true,
            });
        },
    );

    testCase(
        "Works with flag values without specifying a specific flag",
        ["--validation"],
        () => {
            assert.deepEqual(logger.hasErrors(), false);
            assert.deepEqual(logger.hasWarnings(), false);
            assert.deepEqual(options.getValue("validation"), {
                notExported: true,
                notDocumented: true,
                invalidLink: true,
                invalidPath: true,
                rewrittenLink: true,
                unusedMergeModuleWith: true,
            });
        },
    );

    testCase(
        "Works with flag values without specifying a specific flag and setting true",
        ["--validation", "true"],
        () => {
            assert.deepEqual(logger.hasErrors(), false);
            assert.deepEqual(logger.hasWarnings(), false);
            assert.deepEqual(options.getValue("validation"), {
                notExported: true,
                notDocumented: true,
                invalidLink: true,
                invalidPath: true,
                rewrittenLink: true,
                unusedMergeModuleWith: true,
            });
        },
    );

    testCase(
        "Works with flag values without specifying a specific flag and setting false",
        ["--validation", "false"],
        () => {
            assert.deepEqual(logger.hasErrors(), false);
            assert.deepEqual(logger.hasWarnings(), false);
            assert.deepEqual(options.getValue("validation"), {
                notExported: false,
                notDocumented: false,
                invalidLink: false,
                invalidPath: false,
                rewrittenLink: false,
                unusedMergeModuleWith: false,
            });
        },
    );
});
