import { buildRendererSpecs } from "./testRendererUtils.js";
import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { glob, readFile } from "#node-utils";
import type { GlobString, NormalizedPath } from "#utils";
import { join, relative } from "path";

describe("DefaultTheme", () => {
    test("Matches render snapshot", async function () {
        const SPEC_PATH = "src/test/renderer/specs" as NormalizedPath;
        const outPath = "tmp/renderer" as NormalizedPath;

        await buildRendererSpecs(outPath);

        const expectedFiles = glob("**/*" as GlobString, SPEC_PATH);
        const actualFiles = glob("**/*" as GlobString, outPath);
        const relPaths = expectedFiles.map(p => relative(SPEC_PATH, p)).sort();

        assert.deepEqual(
            actualFiles.map(p => relative(outPath, p)).sort(),
            relPaths,
        );

        for (const rel of relPaths) {
            const expected = JSON.parse(readFile(join(SPEC_PATH, rel)));
            const actual = JSON.parse(readFile(join(outPath, rel)));

            assert.deepEqual(actual, expected);
        }
    });
});
