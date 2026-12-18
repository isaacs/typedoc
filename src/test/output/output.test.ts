import { afterEach, assert, beforeAll, beforeEach, describe, test } from "ubqtest";
import "../setup.js";
import { getConverter2App } from "../programs.js";
import { resolve } from "path";
import { Outputs } from "../../lib/output/output.js";
import { TestLogger } from "../TestLogger.js";
import { FileRegistry, ProjectReflection } from "../../lib/models/index.js";
import { normalizePath } from "#node-utils";
import type { TranslatedString } from "#utils";

const app = getConverter2App();

describe("Output", () => {
    let optionsSnap: { __optionSnapshot: never };

    let outputs: Outputs;
    let logger: TestLogger;
    let htmlWritten = false;
    let jsonWritten = false;

    const dummyProject = new ProjectReflection("", new FileRegistry());

    beforeAll(() => {
        optionsSnap = app.options.snapshot();
    });

    beforeEach(() => {
        // Throw away output configuration for debug rendering of c2 projects
        app.options.reset();

        outputs = new Outputs(app);
        outputs.addOutput("html", () => {
            htmlWritten = true;
            return Promise.resolve();
        });
        outputs.addOutput("json", () => {
            jsonWritten = true;
            return Promise.resolve();
        });

        logger = app.logger = new TestLogger();

        htmlWritten = false;
        jsonWritten = false;
    });

    afterEach(() => {
        app.options.restore(optionsSnap);
        logger.expectNoOtherMessages();
    });

    test("Uses the --out output by default", () => {
        const specs = outputs.getOutputSpecs();
        assert.deepEqual(specs, [{ name: "html", path: normalizePath(resolve("./docs")) }]);
    });

    test("Does not use default value of --out if there is a specified output shortcut", () => {
        app.options.setValue("html", "./html_docs");
        const specs = outputs.getOutputSpecs();
        assert.deepEqual(specs, [{ name: "html", path: normalizePath(resolve("./html_docs")) }]);
    });

    test("Uses --out if specified", () => {
        app.options.setValue("html", "./html_docs");
        app.options.setValue("out", "./out_docs");
        const specs = outputs.getOutputSpecs();
        assert.deepEqual(specs, [
            { name: "html", path: normalizePath(resolve("./out_docs")) },
            { name: "html", path: normalizePath(resolve("./html_docs")) },
        ]);
    });

    test("Uses --outputs if specified", () => {
        app.options.setValue("outputs", [
            { name: "html", path: "./html_docs" },
        ]);
        const specs = outputs.getOutputSpecs();
        assert.deepEqual(specs, [{ name: "html", path: normalizePath(resolve("./html_docs")) }]);
    });

    test("Prioritizes shortcuts if both outputs and shortcuts are specified", () => {
        app.options.setValue("outputs", [
            { name: "html", path: "./html_docs" },
        ]);
        app.options.setValue("html", "./html_docs2");
        const specs = outputs.getOutputSpecs();
        assert.deepEqual(specs, [{ name: "html", path: normalizePath(resolve("./html_docs2")) }]);
    });

    test("Prioritizes --out if both outputs and --out are specified", () => {
        app.options.setValue("outputs", [
            { name: "html", path: "./html_docs" },
        ]);
        app.options.setValue("out", "./html_docs2");
        const specs = outputs.getOutputSpecs();
        assert.deepEqual(specs, [{ name: "html", path: normalizePath(resolve("./html_docs2")) }]);
    });

    test("Supports specifying a different default output name", () => {
        outputs.setDefaultOutputName("json");
        const specs = outputs.getOutputSpecs();
        try {
            assert.deepEqual<unknown>(specs, [{ name: "json", path: normalizePath(resolve("./docs")) }]);
        } finally {
            outputs.setDefaultOutputName("html");
        }
    });

    test("Errors if an output is attempted to be redefined", () => {
        assert.throws(
            () => outputs.addOutput("json", () => Promise.resolve()),
            { message: "Output type 'json' has already been defined" },
        );
    });

    test("Errors if an unspecified output is written", async () => {
        await outputs.writeOutput(
            {
                name: "notDefined",
                path: "./docs",
            },
            dummyProject,
        );

        logger.expectMessage(
            'error: Specified output "notDefined" has not been defined.',
        );
    });

    test("Writes all selected outputs, even if one fails", async () => {
        app.options.setValue("outputs", [
            { name: "html", path: "./html_docs" },
            { name: "notDefined", path: "./dummy" },
            { name: "json", path: "./json_docs" },
        ]);

        await outputs.writeOutputs(dummyProject);
        assert.deepEqual(htmlWritten, true);
        assert.deepEqual(jsonWritten, true);

        logger.expectMessage(
            'error: Specified output "notDefined" has not been defined.',
        );
        logger.expectMessage("info: html generated at ./html_docs");
        logger.expectMessage("info: json generated at ./json_docs");
    });

    test("Skips writing an output if setting options fails", async () => {
        app.options.setValue("outputs", [
            {
                name: "html",
                path: "./html_docs",
                options: { notDefined: true } as any,
            },
        ]);

        await outputs.writeOutputs(dummyProject);
        assert.deepEqual(htmlWritten, false);

        logger.expectMessage(
            "error: Unknown option 'notDefined' You may have meant:*",
        );
    });

    test("Logs an error if an output prints an error message", async () => {
        outputs.addOutput("test", () => {
            app.logger.error("Test Error" as TranslatedString);
            return Promise.resolve();
        });
        await outputs.writeOutput({ name: "test", path: "test" }, dummyProject);

        logger.expectMessage("error: Test Error");
        logger.expectMessage(
            "error: test output could not be generated due to the errors above",
        );
    });

    test("Logs an error if an output throws", async () => {
        outputs.addOutput("test", () => Promise.reject(new Error("Test Error")));
        await outputs.writeOutput({ name: "test", path: "test" }, dummyProject);

        logger.expectMessage("error: Test Error");
        logger.expectMessage(
            "error: test output could not be generated due to the errors above",
        );
    });

    test("Logs an error if an output throws a non-error", async () => {
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
        outputs.addOutput("test", () => Promise.reject("Test Error"));
        await outputs.writeOutput({ name: "test", path: "test" }, dummyProject);

        logger.expectMessage("error: Test Error");
        logger.expectMessage(
            "error: test output could not be generated due to the errors above",
        );
    });
});
