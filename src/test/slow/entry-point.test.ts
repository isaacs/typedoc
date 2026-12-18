import { tempdirProject } from "../fs-fixture-builder.js";
import { afterEach, assert, beforeEach, describe, test } from "ubqtest";
import "../setup.js";
import { join } from "path";
import { Application, EntryPointStrategy, normalizePath } from "../../lib/index.js";

describe("Entry Points", () => {
    using fixture = tempdirProject();
    const tsconfig = join(fixture.cwd, "tsconfig.json");

    beforeEach(() => {
        fixture.files.length = 0;
        fixture.addJsonFile("tsconfig.json", {
            include: ["."],
        });
        fixture.addJsonFile("package.json", {
            main: "index.ts",
        });
        fixture.addFile("index.ts", "export function fromIndex() {}");
        fixture.addFile("extra.ts", "export function extra() {}");
        fixture.write();
    });

    afterEach(() => {
        fixture.rm();
    });

    test("Supports expanding existing paths", async () => {
        const app = await Application.bootstrap({
            tsconfig,
            entryPoints: [normalizePath(fixture.cwd)],
            entryPointStrategy: EntryPointStrategy.Expand,
        });

        assert.deepEqual<unknown>(app.options.getValue("entryPoints"), [normalizePath(fixture.cwd)]);

        const entryPoints = app.getDefinedEntryPoints();
        assert(entryPoints);
        assert.deepEqual(
            entryPoints.length,
            2,
            "There are two files, so both should be expanded",
        );
    });

    test("Supports expanding globs in paths", async () => {
        const app = await Application.bootstrap({
            entryPointStrategy: EntryPointStrategy.Expand,
            tsconfig,
        });
        app.options.setValue("entryPoints", ["*.ts"], fixture.cwd);

        assert.deepEqual<unknown>(app.options.getValue("entryPoints"), [
            `${normalizePath(fixture.cwd)}/*.ts`,
        ]);

        const entryPoints = app.getDefinedEntryPoints();
        assert(entryPoints);
        assert.deepEqual(
            entryPoints.length,
            2,
            "There are two files, so both should be expanded",
        );
    });

    test("Supports resolving directories", async () => {
        const app = await Application.bootstrap({
            tsconfig: normalizePath(tsconfig),
            entryPoints: [normalizePath(fixture.cwd)],
            entryPointStrategy: EntryPointStrategy.Resolve,
        });

        const entryPoints = app.getDefinedEntryPoints();
        assert(entryPoints);
        assert.deepEqual(
            entryPoints.length,
            1,
            "entry-points/index.ts should have been the sole entry point",
        );
    });
});
