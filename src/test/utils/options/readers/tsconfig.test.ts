import { basename, join } from "path";
import { assert, describe, test } from "ubqtest";
import "../../../setup.js";

import { normalizePath, Options, TSConfigReader } from "#node-utils";
import { TestLogger } from "../../../TestLogger.js";
import { type Project, tempdirProject } from "../../../fs-fixture-builder.js";
import { tmpdir } from "os";
import { fileURLToPath } from "url";

describe("Options - TSConfigReader", () => {
    const options = new Options();
    options.addReader(new TSConfigReader());
    const logger = new TestLogger();

    async function readWithProject(
        project: Project,
        reset = true,
        noErrors = true,
    ) {
        if (reset) {
            options.reset();
        }
        logger.reset();
        options.setValue("tsconfig", normalizePath(project.cwd));
        project.addFile("temp.ts", "export {}");
        project.write();
        await options.read(logger);
        if (noErrors) {
            logger.expectNoOtherMessages();
        }
    }

    test("Errors if the file cannot be found", async () => {
        options.reset();
        logger.reset();

        options.setValue(
            "tsconfig",
            normalizePath(join(tmpdir(), "typedoc/does-not-exist.json")),
        );
        await options.read(logger);
        logger.expectMessage("error: *");
    });

    function testError(name: string, file: object) {
        test(name, async () => {
            using project = tempdirProject();
            project.addJsonFile("tsconfig.json", file);
            await readWithProject(project, true, false);
            assert.deepEqual(logger.hasErrors(), true, "No error was logged");
        });
    }

    testError("Errors if the data is invalid", {
        typedocOptions: "Will cause an error",
    });

    testError("Errors if any set option errors", {
        typedocOptions: {
            someOptionThatDoesNotExist: true,
        },
    });

    testError("Errors if tsconfig tries to set options file", {
        typedocOptions: {
            options: "any",
        },
    });

    testError("Errors if tsconfig tries to set tsconfig file", {
        typedocOptions: {
            tsconfig: "any",
        },
    });

    test("Errors if a tsconfig file cannot be parsed", async () => {
        using project = tempdirProject();
        project.addFile("tsconfig.json", '{"test}');
        await readWithProject(project, true, false);
        logger.expectMessage("error: *");
    });

    test("Does not error if the option file cannot be found but was not set.", async () => {
        const logger = new TestLogger();

        const options = new (class LyingOptions extends Options {
            override isSet() {
                return false;
            }
        })();

        options.setValue(
            "tsconfig",
            normalizePath(join(fileURLToPath(import.meta.url), "../data/does_not_exist.json")),
        );
        options.addReader(new TSConfigReader());
        await options.read(logger);
        assert.deepEqual(logger.hasErrors(), false);
    });

    test("Reads typedocOptions from extended tsconfig files", async () => {
        using project = tempdirProject();
        project.addFile("file.ts", "export const abc = 123");
        project.addJsonFile("tsconfig.json", {
            extends: ["./base.tsconfig.json"],
            files: ["./file.ts"],
            typedocOptions: { plugin: ["a"] },
        });
        project.addJsonFile("base.tsconfig.json", {
            typedocOptions: { name: "a", plugin: ["b"] },
        });

        await readWithProject(project);
        logger.expectNoOtherMessages();
        assert.deepEqual(options.getValue("name"), "a");
        assert.deepEqual<unknown>(options.getValue("plugin"), ["a"]);
    });

    async function readTsconfig(tsconfig: object) {
        using project = tempdirProject();
        project.addFile("file.ts", "export const abc = 123");
        project.addJsonFile("tsconfig.json", tsconfig);

        await readWithProject(project);
        logger.expectNoOtherMessages();
    }

    test("Sets files for the program", async () => {
        await readTsconfig({
            files: ["./file.ts"],
        });
        assert.deepEqual(
            options.getFileNames().map((f) => basename(f)),
            ["file.ts"],
        );
    });

    test("Allows stripInternal to set excludeInternal", async () => {
        await readTsconfig({
            compilerOptions: {
                stripInternal: true,
            },
        });
        assert.deepEqual(options.getValue("excludeInternal"), true);
    });

    test("Does not set excludeInternal by stripInternal if already set", async () => {
        using project = tempdirProject();
        project.addJsonFile("tsconfig.json", {
            compilerOptions: { stripInternal: true },
        });

        options.reset();
        options.setValue("excludeInternal", false);
        await readWithProject(project, false);
        assert.deepEqual(options.getValue("excludeInternal"), false);
    });

    test("Correctly handles folder names ending with .json (#1712)", async () => {
        using project = tempdirProject();
        project.addJsonFile("tsconfig.json", {
            compilerOptions: { strict: true },
        });
        await readWithProject(project);
        assert.deepEqual(options.getCompilerOptions(logger).strict, true);
    });

    async function testTsdoc(tsdoc: object, cb?: () => void, reset = true) {
        using project = tempdirProject();
        project.addFile("file.ts", "export const abc = 123");
        project.addJsonFile("tsconfig.json", {});
        project.addJsonFile("tsdoc.json", tsdoc);

        await readWithProject(project, reset, false);
        cb?.();
        logger.expectNoOtherMessages();
    }

    test("Handles failed tsdoc reads", async () => {
        await testTsdoc([], () => {
            logger.expectMessage(
                "error: Failed to read tsdoc.json file at */tsdoc.json",
            );
        });
    });

    test("Handles invalid tsdoc files", async () => {
        await testTsdoc(
            {
                doesNotMatchSchema: true,
            },
            () => {
                logger.expectMessage(
                    `error: The file */tsdoc.json is not a valid tsdoc.json file`,
                );
            },
        );
    });

    test("Warns if an option will be overwritten", async () => {
        options.reset();
        options.setValue("blockTags", []);
        options.setValue("modifierTags", []);
        await testTsdoc(
            {},
            () => {
                logger.expectMessage(
                    "warn: The blockTags, modifierTags defined in typedoc.json " +
                        "will be overwritten by configuration in tsdoc.json",
                );
            },
            false,
        );
    });

    test("Reads tsdoc.json", async () => {
        await testTsdoc({
            noStandardTags: true,
            tagDefinitions: [
                {
                    tagName: "@tag",
                    syntaxKind: "block",
                },
                {
                    tagName: "@tag2",
                    syntaxKind: "inline",
                },
                {
                    tagName: "@tag3",
                    syntaxKind: "modifier",
                },
            ],
        });

        assert.deepEqual(options.getValue("blockTags"), ["@tag"]);
        assert.deepEqual(options.getValue("inlineTags"), ["@tag2"]);
        assert.deepEqual(options.getValue("modifierTags"), ["@tag3"]);
    });

    test("Handles extends in tsdoc.json", async () => {
        using project = tempdirProject();
        project.addFile("file.ts", "export const abc = 123");
        project.addJsonFile("tsconfig.json", {});
        project.addJsonFile("tsdoc.json", { extends: ["./tsdoc2.json"] });
        project.addJsonFile("tsdoc2.json", {
            noStandardTags: true,
            tagDefinitions: [
                {
                    tagName: "@tag",
                    syntaxKind: "block",
                },
            ],
        });

        await readWithProject(project);
        assert.deepEqual(options.getValue("blockTags"), ["@tag"]);
        logger.expectNoOtherMessages();
    });

    test("Handles supportForTags in tsdoc.json", async () => {
        await testTsdoc({
            noStandardTags: true,
            tagDefinitions: [
                {
                    tagName: "@tag",
                    syntaxKind: "block",
                },
                {
                    tagName: "@tag2",
                    syntaxKind: "inline",
                },
                {
                    tagName: "@tag3",
                    syntaxKind: "modifier",
                },
            ],
            supportForTags: {
                "@tag": true,
            },
        });

        assert.deepEqual(options.getValue("blockTags"), ["@tag"]);
        assert.deepEqual(options.getValue("inlineTags"), []);
        assert.deepEqual(options.getValue("modifierTags"), []);
    });

    test("Handles circular extends", async () => {
        await testTsdoc(
            {
                extends: ["./tsdoc.json"],
            },
            () => {
                logger.expectMessage(
                    'error: Circular reference encountered for "extends" field of */tsdoc.json',
                );
            },
        );
    });

    test("Handles extends which reference invalid files", async () => {
        await testTsdoc(
            {
                extends: ["typedoc/nope"],
            },
            () => {
                logger.expectMessage(
                    "error: Failed to resolve typedoc/nope to a file in */tsdoc.json",
                );
            },
        );
    });
});
