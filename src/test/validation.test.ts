import { assert, describe, test } from "ubqtest";
import "./setup.js";
import { join } from "path";
import { validateDocumentation } from "../lib/validation/documentation.js";
import { validateExports } from "../lib/validation/exports.js";
import { validateFilePaths } from "../lib/validation/filePaths.js";
import { getConverter2App, getConverter2Program, getConverter2Project } from "./programs.js";
import { TestLogger } from "./TestLogger.js";
import { fileURLToPath } from "url";
import { validateMergeModuleWith } from "../lib/validation/unusedMergeModuleWith.js";
import { normalizePath } from "#node-utils";

function convertValidationFile(...files: [string, ...string[]]) {
    return getConverter2Project(files, "validation");
}

describe("validateExports", () => {
    function expectWarning(
        typeName: string,
        file: string,
        referencingName: string,
        intentionallyNotExported: readonly string[] = [],
    ) {
        const project = convertValidationFile(file);

        const logger = new TestLogger();
        validateExports(project, logger, intentionallyNotExported);

        logger.expectMessage(
            `warn: ${typeName}, defined in */${file}, is referenced by ${referencingName} but not included in the documentation`,
        );
    }

    function expectNoWarning(
        file: string,
        intentionallyNotExported: readonly string[] = [],
    ) {
        const app = getConverter2App();
        const program = getConverter2Program();
        const sourceFile = program.getSourceFile(
            join(fileURLToPath(import.meta.url), "../converter2/validation", file),
        );

        assert(sourceFile, "Specified source file does not exist.");

        const project = app.converter.convert([
            {
                displayName: "validation",
                program,
                sourceFile,
            },
        ]);

        const logger = new TestLogger();

        validateExports(project, logger, intentionallyNotExported);
        logger.expectNoOtherMessages();
    }

    test("Should warn if a variable type is missing", () => {
        expectWarning("Foo", "variable.ts", "foo");
    });

    test("Should warn if a type parameter clause is missing", () => {
        expectWarning("Foo", "typeParameter.ts", "Bar.T");
    });

    test("Should warn if an index signature type is missing", () => {
        expectWarning("Bar", "indexSignature.ts", "Foo.__index");
    });

    test("Should warn within object types", () => {
        expectWarning("Foo", "object.ts", "x.__type.foo");
    });

    test("Should warn if a get signature type is missing", () => {
        expectWarning("Bar", "getSignature.ts", "Foo.foo");
    });

    test("Should warn if a set signature type is missing", () => {
        expectWarning("Bar", "setSignature.ts", "Foo.foo._value");
    });

    test("Should warn if an implemented type is missing", () => {
        expectWarning("Bar", "implemented.ts", "Foo");
    });

    test("Should warn if a parameter type is missing", () => {
        expectWarning("Bar", "parameter.ts", "Foo.x");
    });

    test("Should warn if a return type is missing", () => {
        expectWarning("Bar", "return.ts", "foo");
    });

    test("Should allow filtering warnings by file name", () => {
        expectNoWarning("variable.ts", ["variable.ts:Foo"]);
        expectNoWarning("variable.ts", ["validation/variable.ts:Foo"]);
        expectNoWarning("variable.ts", ["Foo"]);
    });

    test("Should not apply warnings filtered by file name to other files", () => {
        expectWarning("Foo", "variable.ts", "foo", ["notVariable.ts:Foo"]);
    });

    test("Should not produce warnings for types originating in node_modules", () => {
        expectNoWarning("externalType.ts");
    });

    test("Should not warn if namespaced name is given to intentionallyNotExported", () => {
        expectNoWarning("namespace.ts", ["Bar.Baz"]);
    });

    test("Should warn if intentionallyNotExported contains unused values", () => {
        const app = getConverter2App();
        const program = getConverter2Program();
        const sourceFile = program.getSourceFile(
            join(
                fileURLToPath(import.meta.url),
                "../converter2/validation/variable.ts",
            ),
        );

        assert(sourceFile, "Specified source file does not exist.");

        const project = app.converter.convert([
            {
                displayName: "validation",
                program,
                sourceFile,
            },
        ]);

        const logger = new TestLogger();
        validateExports(project, logger, ["notDefined", "Foo"]);
        logger.expectMessage(
            "warn: The following symbols were marked as intentionally not exported, but were either not referenced in the documentation, or were exported:\n\tnotDefined",
        );
        logger.expectNoOtherMessages();
    });
});

describe("validateDocumentation", () => {
    test("Should correctly handle functions", () => {
        const project = convertValidationFile("function.ts");
        const logger = new TestLogger();
        validateDocumentation(project, logger, ["Function"], [], ["typedoc"]);

        logger.expectMessage(
            "warn: bar (CallSignature), defined in */function.ts, does not have any documentation",
        );
        logger.expectNoOtherMessages();
    });

    test("Should correctly handle accessors", () => {
        const project = convertValidationFile("getSignature.ts");
        const logger = new TestLogger();
        validateDocumentation(project, logger, ["Accessor"], [], ["typedoc"]);

        logger.expectMessage(
            "warn: Foo.foo (GetSignature), defined in */getSignature.ts, does not have any documentation",
        );
        logger.expectNoOtherMessages();
    });

    test("Should correctly handle constructors", () => {
        const project = convertValidationFile("class.ts");
        const logger = new TestLogger();
        validateDocumentation(project, logger, ["Constructor"], [], ["typedoc"]);

        logger.expectMessage(
            "warn: Foo.constructor (ConstructorSignature), defined in */class.ts, does not have any documentation",
        );
        logger.expectNoOtherMessages();
    });

    test("Should correctly handle interfaces", () => {
        const project = convertValidationFile("interface.ts");
        const logger = new TestLogger();
        validateDocumentation(project, logger, ["Method"], [], ["typedoc"]);

        logger.expectMessage(
            "warn: Foo.method (CallSignature), defined in */interface.ts, does not have any documentation",
        );
        logger.expectNoOtherMessages();
    });

    test("Should correctly handle callback parameters", () => {
        const project = convertValidationFile("callbackParameters.ts");
        const logger = new TestLogger();
        validateDocumentation(project, logger, ["Parameter", "Property"], [], ["typedoc"]);

        logger.expectNoOtherMessages();
    });

    test("#2863 supports intentionallyNotDocumented", () => {
        const project = convertValidationFile("intentionallyNotDocumented.ts");

        const logger = new TestLogger();
        validateDocumentation(
            project,
            logger,
            ["Property"],
            ["Foo.notDoc", "Foo.doesNotExist"],
            ["typedoc"],
        );

        logger.expectMessage(
            "warn: Foo.notDoc2 * does not have any documentation",
        );
        logger.expectMessage("warn: The following qualified*Foo.doesNotExist");
        logger.expectNoOtherMessages();
    });
});

describe("validateMergeModuleWith", () => {
    test("Should warn if the project has a @mergeModuleWith tag", () => {
        const project = convertValidationFile("unusedMergeModuleWith.ts");

        const logger = new TestLogger();
        validateMergeModuleWith(project, logger);

        logger.expectMessage(
            `warn: <project> has a @mergeModuleWith tag which could not be resolved`,
        );
    });

    test("Should warn if the project's module has a @mergeModuleWith tag", () => {
        const project = convertValidationFile("unusedMergeModuleWith.ts", "return.ts");

        const logger = new TestLogger();
        validateMergeModuleWith(project, logger);

        logger.expectMessage(
            `warn: unusedMergeModuleWith has a @mergeModuleWith tag which could not be resolved`,
        );
    });
});

describe("validateFilePaths", () => {
    test("Should warn if a registered path is a directory", () => {
        const project = convertValidationFile("variable.ts");
        // Register a directory path (the converter2 directory itself) without a reflection association
        const dirPath = normalizePath(
            join(fileURLToPath(import.meta.url), "../converter2"),
        );
        project.files.registerAbsolute(dirPath);

        const logger = new TestLogger();
        validateFilePaths(project, logger);

        logger.expectMessage(
            `warn: The relative path ${dirPath} is not a file and will not be copied to the output directory`,
        );
    });

    test("Should not warn for registered files", () => {
        const project = convertValidationFile("variable.ts");
        const filePath = normalizePath(
            join(fileURLToPath(import.meta.url), "../converter2/validation/variable.ts"),
        );
        project.files.registerAbsolute(filePath);

        const logger = new TestLogger();
        validateFilePaths(project, logger);

        logger.expectNoOtherMessages();
    });

    test("Should not warn for directories with a reflection association", () => {
        const project = convertValidationFile("variable.ts");
        const dirPath = normalizePath(
            join(fileURLToPath(import.meta.url), "../converter2"),
        );
        project.files.registerReflectionPath(dirPath, project);

        const logger = new TestLogger();
        validateFilePaths(project, logger);

        logger.expectNoOtherMessages();
    });
});
