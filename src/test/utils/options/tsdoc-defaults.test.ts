import { assert, beforeAll, describe, test } from "ubqtest";
import "../../setup.js";
import { join } from "path";
import { readJsonConfigFile } from "#node-utils";
import { TSDocDefaults as defaults } from "#node-utils";
import { fileURLToPath } from "url";
import { TYPEDOC_ROOT } from "../../../lib/utils/general.js";
import { readFile } from "../../../lib/utils/fs.js";

describe("tsdoc-defaults.ts", () => {
    const tsdoc = readJsonConfigFile(
        join(fileURLToPath(import.meta.url), "../../../../../tsdoc.json"),
    ) as { config?: { tagDefinitions?: unknown }; error?: unknown };
    const tagDefinitions = tsdoc.config?.tagDefinitions as Array<{
        tagName: string;
        syntaxKind: "block" | "modifier" | "inline";
    }>;

    function tagsByKind(kind: "block" | "modifier" | "inline") {
        return tagDefinitions
            .filter((t) => t.syntaxKind === kind)
            .map((t) => t.tagName)
            .sort((a, b) => a.localeCompare(b));
    }

    beforeAll(() => {
        assert.deepEqual(tsdoc.error, undefined);
    });

    test("Should expose the same block tags as the tsdoc.json file", () => {
        const tsdocTags = tagsByKind("block");

        const typedocTags = defaults.blockTags
            .filter((t) => !defaults.tsdocBlockTags.includes(t as never))
            .sort((a, b) => a.localeCompare(b));

        // @inheritDoc is a special case. We can't specify it in the tsdoc.json
        // or the official parser blows up, because it thinks that it is only
        // an inline tag.
        typedocTags.splice(typedocTags.indexOf("@inheritDoc"), 1);

        assert.deepEqual(tsdocTags, typedocTags);
    });

    test("Should expose the same modifier tags as the tsdoc.json file", () => {
        const tsdocTags = tagsByKind("modifier");

        const typedocTags = defaults.modifierTags
            .filter((t) => !defaults.tsdocModifierTags.includes(t as never))
            .sort((a, b) => a.localeCompare(b));

        assert.deepEqual(tsdocTags, typedocTags);
    });

    test("Should expose the same inline tags as the tsdoc.json file", () => {
        const tsdocTags = tagsByKind("inline");

        const typedocTags = defaults.inlineTags
            .filter((t) => !defaults.tsdocInlineTags.includes(t as never))
            .sort((a, b) => a.localeCompare(b));

        assert.deepEqual(tsdocTags, typedocTags);
    });

    const allDocumentedTags = getDocumentedTags();

    test("Should only include block tags which are documented on the website", () => {
        const tags: string[] = [...defaults.blockTags].sort();
        const documentedTags = allDocumentedTags
            .filter((tag) => tags.includes(tag))
            .sort();
        assert.deepEqual(tags, documentedTags);
    });

    test("Should only include modifier tags which are documented on the website", () => {
        const tags: string[] = [...defaults.modifierTags].sort();
        const documentedTags = allDocumentedTags
            .filter((tag) => tags.includes(tag))
            .sort();
        assert.deepEqual(tags, documentedTags);
    });

    test("Should only include inline tags which are documented on the website", () => {
        const tags: string[] = [...defaults.inlineTags].sort();
        const documentedTags = allDocumentedTags
            .filter((tag) => tags.includes(tag))
            .sort();
        assert.deepEqual(tags, documentedTags);
    });
});

function getDocumentedTags() {
    const text = readFile(TYPEDOC_ROOT + "/site/tags.md");
    const tags: string[] = [];

    for (const line of text.split("\n")) {
        if (line.startsWith("- [")) {
            tags.push(...Array.from(line.matchAll(/(@\w+)/g), (m) => m[1]));
        }
    }

    return tags;
}
