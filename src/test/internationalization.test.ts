import { afterEach, assert, beforeEach, describe, test } from "ubqtest";
import "./setup.js";
import { readdirSync } from "fs";
import { join } from "path";
import translatable from "../lib/internationalization/locales/en.js";
import { i18n, setDifference } from "#utils";
import { blockTags, inlineTags, modifierTags } from "../lib/utils/options/tsdoc-defaults.js";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Internationalization } from "../lib/internationalization/internationalization.js";

const allValidTranslationKeys = Object.keys(translatable);
// The tag names do not actually exist in the default locale, but are valid
// for translation, so include them here.
allValidTranslationKeys.push(...blockTags.map((s) => "tag_" + s.substring(1)));
allValidTranslationKeys.push(
    ...modifierTags.map((s) => "tag_" + s.substring(1)),
);
allValidTranslationKeys.push(...inlineTags.map((s) => "tag_" + s.substring(1)));

describe("Internationalization", () => {
    let inter: Internationalization;
    beforeEach(() => {
        inter = new Internationalization();
    });
    afterEach(() => inter.setLocale("en"));

    test("Supports getting the list of supported languages", () => {
        const langs = inter.getSupportedLanguages();
        assert(langs.includes("en"));
        assert(langs.includes("ko"));
        assert(langs.includes("ja"));
        assert(langs.includes("de"));
    });

    test("Supports translating without placeholders", () => {
        assert.deepEqual<unknown>(
            i18n.no_entry_points_to_merge(),
            "No entry points provided to merge",
        );
        inter.setLocale("zh");
        assert.deepEqual<unknown>(i18n.no_entry_points_to_merge(), "没有提供合并的入口点");
    });

    test("Supports translating with placeholders", () => {
        assert.deepEqual<unknown>(i18n.loaded_plugin_0("X"), "Loaded plugin X");
        inter.setLocale("zh");
        assert.deepEqual<unknown>(i18n.loaded_plugin_0("X"), "已加载插件 X");
    });

    test("Handles locales which do not exist", () => {
        assert.deepEqual<unknown>(i18n.loaded_plugin_0("X"), "Loaded plugin X");
        inter.setLocale("fakeLocale");
        assert.deepEqual<unknown>(i18n.loaded_plugin_0("X"), "Loaded plugin X");
    });

    test("Supports adding translations for loaded locale", () => {
        inter.addTranslations("en", { testTranslation: "Test translation" });
        // @ts-expect-error testTranslation isn't a defined translation
        assert.deepEqual(i18n.testTranslation(), "Test translation");
    });

    test("Supports adding translations for not-loaded locale", () => {
        inter.addTranslations("fake", { testTranslation: "Fake translation" });
        inter.setLocale("fake");
        // @ts-expect-error testTranslation isn't a defined translation
        assert.deepEqual(i18n.testTranslation(), "Fake translation");
    });

    test("Considers translations which have only been added by plugins to be real", () => {
        inter.addTranslations("fake", { testTranslation: "Fake translation" });
        const supported = inter.getSupportedLanguages();
        assert(supported.includes("fake"));
    });
});

describe("Locales", () => {
    const localeRoot = join(
        fileURLToPath(import.meta.url),
        "../../lib/internationalization/locales",
    );

    for (const locale of readdirSync(localeRoot)) {
        test(`${locale} defines a valid locale`, async () => {
            const translations = (await import(pathToFileURL(join(localeRoot, locale)).toString())).default as Record<
                string,
                string
            >;

            for (const [key, translation] of Object.entries(translations)) {
                const validPlaceholders = Array.from(
                    key.matchAll(/_(\d+)_|(\d+)$/g),
                    (m) => m[1] || m[2],
                );

                for (const placeholder of translation.matchAll(/\{(\d+?)\}/g)) {
                    assert(
                        validPlaceholders.includes(placeholder[1]),
                        `${key} translation references "${placeholder[0]}" which will not be available at runtime.`,
                    );
                }
            }

            const extraKeys = Array.from(
                setDifference(
                    Object.keys(translations),
                    allValidTranslationKeys,
                ),
            );
            assert.deepEqual(
                extraKeys,
                [],
                `${locale} defines translations which do not exist in the default locale.`,
            );
        });
    }
});
