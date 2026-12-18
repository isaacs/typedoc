import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { Slugger } from "../../lib/output/index.js";

describe("Slugger", () => {
    test("Is case sensitive #2012", () => {
        const slugger = new Slugger({ lowercase: true });
        assert.deepEqual(slugger.slug("model"), "model");
        assert.deepEqual(slugger.slug("Model"), "model-1");
    });

    test("Is case sensitive even when lowercasing output is disabled", () => {
        const slugger = new Slugger({ lowercase: false });
        assert.deepEqual(slugger.slug("model"), "model");
        assert.deepEqual(slugger.slug("Model"), "Model-1");
    });

    test("Handles embedded html characters", () => {
        const slugger = new Slugger({ lowercase: true });
        assert.deepEqual(slugger.slug("test <T>"), "test-t");
        assert.deepEqual(slugger.slug("test <T>"), "test-t-1");
    });

    test("Handles adjacent whitespace", () => {
        const slugger = new Slugger({ lowercase: true });
        assert.deepEqual(slugger.slug("test    test2"), "test-test2");
    });

    test("Handles empty slugs", () => {
        const slugger = new Slugger({ lowercase: true });
        assert.deepEqual(slugger.slug("$"), "_");
        assert.deepEqual(slugger.slug("$"), "_-1");
    });
});
