import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { wbr } from "../../lib/output/themes/lib.js";
import { JSX } from "#utils";

describe("wbr", () => {
    test("No breaks", () => {
        assert.deepEqual(wbr("hello"), ["hello"]);
    });

    test("Adds <wbr> to camelCased text", () => {
        assert.deepEqual(wbr("helloWorld"), ["hello", <wbr />, "World"]);
        assert.deepEqual(wbr("helloWorldMulti"), ["hello", <wbr />, "World", <wbr />, "Multi"]);
    });

    test("Adds <wbr> to snake_cased text", () => {
        assert.deepEqual(wbr("snake_case_text"), ["snake_", <wbr />, "case_", <wbr />, "text"]);
        assert.deepEqual(wbr("snake__case__text"), ["snake__", <wbr />, "case__", <wbr />, "text"]);
    });

    test("Adds <wbr> to dashed-text", () => {
        assert.deepEqual(wbr("dashed-text"), ["dashed-", <wbr />, "text"]);
    });

    test("Adds <wbr> appropriately with acronyms", () => {
        assert.deepEqual(wbr("HTMLImageElement"), ["HTML", <wbr />, "Image", <wbr />, "Element"]);
        assert.deepEqual(wbr("theHTMLImageElement"), ["the", <wbr />, "HTML", <wbr />, "Image", <wbr />, "Element"]);
    });
});
