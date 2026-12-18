import { assert, describe, test } from "ubqtest";
import "./setup.js";
import { join } from "path";
import { Application, EntryPointStrategy, normalizePath, ReferenceType } from "../lib/index.js";
import { getConverterBase } from "./programs.js";
import { TestLogger } from "./TestLogger.js";
import { query } from "./utils.js";

const base = getConverterBase();

describe("Merging projects", () => {
    test("Handles multiple projects", async () => {
        const app = await Application.bootstrap({
            entryPointStrategy: EntryPointStrategy.Merge,
            entryPoints: [
                normalizePath(join(base, "alias/specs.json")),
                normalizePath(join(base, "class/*specs.json")),
            ],
            projectDocuments: [],
            name: "typedoc",
        });
        const logger = new TestLogger();
        app.logger = logger;

        const project = await app.convert();
        logger.expectNoOtherMessages();

        assert.deepEqual(project?.name, "typedoc");
        assert.deepEqual(
            project!.children?.map((c) => c.name),
            ["alias", "class"],
        );

        const crossRef = query(project!, "alias.MergedCrossReference");
        const testClass = query(project!, "class.class.TestClass");
        assert(crossRef.type instanceof ReferenceType);

        assert(
            testClass === crossRef.type.reflection,
            "Cross project reference did not work",
        );
        const link = crossRef.comment?.summary[0];
        assert(link?.kind === "inline-tag");
        assert.deepEqual(link.target, testClass, "Cross project link did not work");
    });
});
