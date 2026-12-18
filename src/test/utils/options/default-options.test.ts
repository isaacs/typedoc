import { assert, describe, test } from "ubqtest";
import "../../setup.js";
import { Options, TYPEDOC_ROOT } from "../../../lib/utils/index.js";
import { readFileSync } from "fs";
import { rootPackageOptions } from "../../../lib/utils/options/declaration.js";

describe("Default Options", () => {
    const opts = new Options();

    describe("Highlighting theme", () => {
        test("Errors if an invalid theme is provided", () => {
            assert.throws(() => opts.setValue("lightHighlightTheme", "randomTheme" as never), Error);
            opts.setValue("lightHighlightTheme", "github-light");
            assert.deepEqual(opts.getValue("lightHighlightTheme"), "github-light");

            assert.throws(() => opts.setValue("darkHighlightTheme", "randomTheme" as never), Error);
            opts.setValue("darkHighlightTheme", "github-light");
            assert.deepEqual(opts.getValue("darkHighlightTheme"), "github-light");
        });
    });

    describe("highlightLanguages", () => {
        test("Supports aliased languages", () => {
            opts.setValue("highlightLanguages", ["bash"]);
            assert.deepEqual(opts.getValue("highlightLanguages"), ["bash"]);
        });
    });

    describe("sort", () => {
        test("Errors if an invalid sort version is provided", () => {
            assert.throws(() => opts.setValue("sort", ["random", "alphabetical"] as never), Error);
        });

        test("Reports which sort option(s) was invalid", () => {
            try {
                opts.setValue("sort", [
                    "random",
                    "alphabetical",
                    "foo",
                ] as never);
            } catch (e) {
                assert(e instanceof Error);
                assert(e.message.includes("random"));
                assert(e.message.includes("foo"));
            }
        });
    });

    describe("markdownItOptions", () => {
        test("Errors if given a non-object", () => {
            assert.throws(() => opts.setValue("markdownItOptions", null as never), Error);
            assert.throws(() => opts.setValue("markdownItOptions", "bad" as never), Error);
            assert.throws(() => opts.setValue("markdownItOptions", [] as never), Error);
        });
    });

    describe("compilerOptions", () => {
        test("Errors if given a non-object", () => {
            assert.throws(() => opts.setValue("compilerOptions", "bad"), Error);
            assert.throws(() => opts.setValue("compilerOptions", null), Error);
            assert.throws(() => opts.setValue("compilerOptions", []), Error);
        });
    });

    describe("requiredToBeDocumented", () => {
        test("Works with valid values", () => {
            assert.equal(opts.setValue("requiredToBeDocumented", ["Enum"]), undefined);
        });

        test("Throws on invalid values", () => {
            assert.throws(() => opts.setValue("requiredToBeDocumented", ["Enum2" as never]), Error);
        });
    });

    describe("searchCategoryBoosts", () => {
        test("Should disallow non-objects", () => {
            assert.throws(() => opts.setValue("searchCategoryBoosts", null as never), Error);
        });

        test("Should disallow non-numbers", () => {
            assert.throws(() =>
                opts.setValue("searchCategoryBoosts", {
                    cat: true as any as number,
                }), Error);
        });
    });

    describe("searchGroupBoosts", () => {
        test("Should disallow non-objects", () => {
            assert.throws(() => opts.setValue("searchGroupBoosts", null as never), Error);
        });

        test("Should disallow non-numbers", () => {
            assert.throws(() =>
                opts.setValue("searchGroupBoosts", {
                    Enum: true as any as number,
                }), Error);
        });

        test("Should allow groups", () => {
            assert.equal(opts.setValue("searchGroupBoosts", { Enum: 5 }), undefined);
        });
    });

    describe("headerLinks", () => {
        test("Should disallow non-objects", () => {
            assert.throws(() => opts.setValue("navigationLinks", null as never), Error);
        });

        test("Should disallow non-strings", () => {
            assert.throws(() =>
                opts.setValue("navigationLinks", {
                    Home: true as any as string,
                }), Error);
        });
    });

    describe("sidebarLinks", () => {
        test("Should disallow non-objects", () => {
            assert.throws(() => opts.setValue("sidebarLinks", null as never), Error);
        });

        test("Should disallow non-strings", () => {
            assert.throws(() =>
                opts.setValue("sidebarLinks", {
                    Home: true as any as string,
                }), Error);
        });
    });

    describe("locales", () => {
        test("Should disallow non-objects", () => {
            assert.throws(() => opts.setValue("locales", null as never), Error);
        });

        test("Should disallow objects containing non-objects", () => {
            assert.throws(() => opts.setValue("locales", { test: false } as never), Error);
        });

        test("Should disallow locales containing non-strings", () => {
            assert.throws(() => opts.setValue("locales", { test: { key: false } } as never), Error);
        });

        test("Should allow valid locale shapes", () => {
            assert.equal(opts.setValue("locales", { test: { key: "hi" } }), undefined);
        });
    });

    describe("packageOptions", () => {
        test("Should disallow non-objects", () => {
            assert.throws(() => opts.setValue("packageOptions", null as never), Error);
        });

        test("Should allow objects", () => {
            assert.equal(opts.setValue("packageOptions", { test: false } as never), undefined);
        });
    });

    describe("blockTags", () => {
        test("Should disallow non-tags", () => {
            assert.throws(() => opts.setValue("blockTags", ["@bad_tag"]), Error);
            assert.throws(() => opts.setValue("blockTags", ["@2bad"]), Error);
        });

        test("Should allow tags", () => {
            assert.equal(opts.setValue("blockTags", ["@good"]), undefined);
            assert.equal(opts.setValue("blockTags", ["@good2"]), undefined);
            assert.equal(opts.setValue("blockTags", ["@Good"]), undefined);
            assert.equal(opts.setValue("blockTags", ["@good-tag"]), undefined);
        });
    });

    describe("excludeNotDocumentedKinds", () => {
        test("Should disallow invalid kind strings", () => {
            assert.throws(() => opts.setValue("excludeNotDocumentedKinds", ["InvalidKind"] as never), Error);
        });

        test("Should disallow disallowed kind strings", () => {
            assert.throws(() => opts.setValue("excludeNotDocumentedKinds", ["Project"] as never), Error);
        });

        test("Should kinds", () => {
            assert.equal(opts.setValue("excludeNotDocumentedKinds", ["Variable"]), undefined);
        });
    });

    describe("externalSymbolLinkMappings", () => {
        test("Should disallow non-objects", () => {
            assert.throws(() => opts.setValue("externalSymbolLinkMappings", null as never), Error);
        });

        test("Should disallow objects containing non-objects", () => {
            assert.throws(() => opts.setValue("externalSymbolLinkMappings", { test: false } as never), Error);
        });

        test("Should disallow mappings containing non-strings", () => {
            assert.throws(() => opts.setValue("externalSymbolLinkMappings", { test: { key: false } } as never), Error);
        });

        test("Should allow valid mapping shapes", () => {
            assert.equal(opts.setValue("externalSymbolLinkMappings", { test: { key: "hi" } }), undefined);
        });
    });

    describe("outputs", () => {
        test("Should disallow non-arrays", () => {
            assert.throws(() => opts.setValue("outputs", null as never), Error);
        });

        test("Should arrays of invalid shape", () => {
            assert.throws(() => opts.setValue("outputs", [{}] as never), Error);
        });

        test("Should allow valid shapes", () => {
            assert.equal(opts.setValue("outputs", [{ name: "html", path: "out" }]), undefined);
        });
    });

    describe("highlightLanguages", () => {
        test("Should disallow non-arrays", () => {
            assert.throws(() => opts.setValue("highlightLanguages", null as never), Error);
        });

        test("Should disallow arrays containing unknown languages", () => {
            assert.throws(() => opts.setValue("highlightLanguages", ["notASupportedLanguage"] as never), Error);
        });

        test("Should allow valid languages", () => {
            assert.equal(opts.setValue("highlightLanguages", ["typescript"]), undefined);
        });
    });

    describe("markdownItLoader", () => {
        test("Should disallow non-functions", () => {
            assert.throws(() => opts.setValue("markdownItLoader", null as never), Error);
        });

        test("Should allow functions", () => {
            assert.equal(opts.setValue("markdownItLoader", () => {}), undefined);
        });
    });

    describe("favicon", () => {
        test("Should disallow paths with an unknown extension", () => {
            assert.throws(() => opts.setValue("favicon", "test.txt"), Error);
        });

        test("Should allow remote paths with an unknown extension", () => {
            assert.equal(opts.setValue("favicon", "https://example.com/test.txt"), undefined);
        });

        test("Should allow paths with a known extension", () => {
            assert.equal(opts.setValue("favicon", "test.png"), undefined);
        });
    });

    describe("hostedBaseurl", () => {
        test("Should disallow non-http urls", () => {
            assert.throws(() => opts.setValue("hostedBaseUrl", "test"), Error);
            assert.throws(() => opts.setValue("hostedBaseUrl", "ftp://test"), Error);
        });

        test("Should allow http and https urls", () => {
            assert.equal(opts.setValue("hostedBaseUrl", "http://example.com/"), undefined);
            assert.equal(opts.setValue("hostedBaseUrl", "https://example.com/"), undefined);
        });
    });

    describe("visibilityFilters", () => {
        test("Should disallow non-objects", () => {
            assert.throws(() => opts.setValue("visibilityFilters", "test" as never), Error);
        });

        test("Should disallow objects with an invalid key", () => {
            assert.throws(() => opts.setValue("visibilityFilters", { bad: true } as never), Error);
        });

        test("Should disallow objects with a non-boolean values", () => {
            assert.throws(() => opts.setValue("visibilityFilters", { private: "bad" } as never), Error);
        });

        test("Should allow objects with a valid shape", () => {
            assert.equal(opts.setValue("visibilityFilters", { private: true }), undefined);
            assert.equal(opts.setValue("visibilityFilters", { "@test": true }), undefined);
        });
    });

    describe("kindSortOrder", () => {
        test("Should disallow non-kind strings", () => {
            assert.throws(() => opts.setValue("kindSortOrder", ["Bad"] as never), Error);
        });
        test("Should allow valid sort orders", () => {
            assert.equal(opts.setValue("kindSortOrder", ["Accessor"]), undefined);
        });
    });

    test("Package Options Documentation", () => {
        const allOptions = opts
            .getDeclarations()
            .map((opt) => opt.name)
            .sort((a, b) => a.localeCompare(b));

        const linkedOptions: string[] = [];
        for (
            const line of readFileSync(
                `${TYPEDOC_ROOT}/site/options/package-options.md`,
                "utf-8",
            ).split("\n")
        ) {
            const match = line.match(/\[`(.*?)`\]\(/);
            if (match) {
                linkedOptions.push(match[1]);
            }
        }

        linkedOptions.sort((a, b) => a.localeCompare(b));

        assert.deepEqual(
            linkedOptions,
            allOptions,
            "Option added but not documented in package-options.md",
        );
    });

    test("Root package option documentation matches", () => {
        const rootOptions: string[] = [];
        for (
            const line of readFileSync(
                `${TYPEDOC_ROOT}/site/options/package-options.md`,
                "utf-8",
            ).split("\n")
        ) {
            const match = line.match(/\[`(.*?)`\]\(.*?\)\s*\| Root/);
            if (match) {
                rootOptions.push(match[1]);
            }
        }

        assert.deepEqual<unknown>(
            rootOptions,
            rootPackageOptions,
            "Documented root options to not match internal list of root options",
        );
    });

    test("Option documentation", () => {
        const allOptions = opts
            .getDeclarations()
            .map((opt) => opt.name)
            .sort((a, b) => a.localeCompare(b));

        const documentedOptions: string[] = [];
        for (
            const file of [
                "comments.md",
                "configuration.md",
                "input.md",
                "organization.md",
                "other.md",
                "output.md",
                "validation.md",
            ]
        ) {
            for (
                const line of readFileSync(
                    `${TYPEDOC_ROOT}/site/options/${file}`,
                    "utf-8",
                ).split("\n")
            ) {
                const match = line.match(/^## (.*)/);
                if (match) {
                    documentedOptions.push(match[1]);
                }
            }
        }

        documentedOptions.sort((a, b) => a.localeCompare(b));

        assert.deepEqual(
            documentedOptions,
            allOptions,
            "Option added but not documented in site/options/",
        );
    });
});
