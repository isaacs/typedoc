import { tempdirProject } from "../fs-fixture-builder.js";
import { type Application, normalizePath } from "../../lib/index.js";
import { loadPlugins } from "../../lib/utils/plugins.js";
import { TestLogger } from "../TestLogger.js";
import { join, resolve } from "path";
import { assert, beforeEach, describe, test } from "ubqtest";
import "../setup.js";

describe("loadPlugins", () => {
    let logger: TestLogger;
    const fakeApp = {} as any as Application;
    beforeEach(() => {
        logger = fakeApp.logger = new TestLogger();
    });

    test("Should support loading a CJS plugin with directory target", async () => {
        using project = tempdirProject();
        project.addJsonFile("package.json", {
            type: "commonjs",
            main: "index.js",
        });
        project.addFile("index.js", "exports.load = function load() {}");
        project.write();

        const plugin = normalizePath(resolve(project.cwd, "index.js"));
        await loadPlugins(fakeApp, [plugin]);
        logger.expectMessage(`info: Loaded plugin ${plugin}`);
    });

    test("Should support loading a CJS plugin with full path", async () => {
        using project = tempdirProject();
        project.addJsonFile("package.json", {
            type: "commonjs",
            main: "index.js",
        });
        const plugin = normalizePath(
            project.addFile(
                "index.js",
                "exports.load = function load() {}",
            ).path,
        );
        project.write();

        await loadPlugins(fakeApp, [plugin]);
        logger.expectMessage(`info: Loaded plugin ${plugin}`);
    });

    test("Should support loading a ESM plugin", async () => {
        using project = tempdirProject();
        project.addJsonFile("package.json", {
            type: "module",
            main: "index.js",
        });
        project.addFile("index.js", "export function load() {}");
        project.write();

        const plugin = normalizePath(join(resolve(project.cwd), "index.js"));
        await loadPlugins(fakeApp, [plugin]);
        logger.expectMessage(`info: Loaded plugin ${plugin}`);
    });

    test("Should support loading a function plugin", async () => {
        let called = false as boolean;
        function testFn() {
            called = true;
        }
        await loadPlugins(fakeApp, [testFn]);
        logger.expectMessage(`info: Loaded plugin testFn`);
        assert.deepEqual(called, true);
    });

    test("Should handle errors when requiring plugins", async () => {
        using project = tempdirProject();
        project.addJsonFile("package.json", {
            type: "commonjs",
            main: "index.js",
        });
        project.addFile("index.js", "throw Error('bad')");
        project.write();

        const plugin = normalizePath(join(resolve(project.cwd), "index.js"));
        await loadPlugins(fakeApp, [plugin]);
        logger.expectMessage(`error: The plugin ${plugin} could not be loaded`);
    });

    test("Should handle errors when loading plugins", async () => {
        using project = tempdirProject();
        project.addJsonFile("package.json", {
            type: "commonjs",
            main: "index.js",
        });
        project.addFile(
            "index.js",
            "exports.load = function load() { throw Error('bad') }",
        );
        project.write();

        const plugin = normalizePath(join(resolve(project.cwd), "index.js"));
        await loadPlugins(fakeApp, [plugin]);
        logger.expectMessage(`error: The plugin ${plugin} could not be loaded`);
    });

    test("Should handle plugins without a load method", async () => {
        using project = tempdirProject();
        project.addJsonFile("package.json", {
            type: "commonjs",
            main: "index.js",
        });
        project.addFile("index.js", "");
        project.write();

        const plugin = normalizePath(join(resolve(project.cwd), "index.js"));
        await loadPlugins(fakeApp, [plugin]);
        logger.expectMessage(
            `error: Invalid structure in plugin ${plugin}, no load function found`,
        );
    });
});
