import { type NormalizedPath, NormalizedPathUtils } from "#utils";
import { assert, describe, test } from "ubqtest";
import "../setup.js";

const p = (p: string) => p as NormalizedPath;

describe("NormalizedPathUtils - Posix", () => {
    test("dirname", () => {
        assert.deepEqual<unknown>(
            NormalizedPathUtils.dirname(p("/home/typedoc/typedoc/package.json")),
            "/home/typedoc/typedoc",
        );

        assert.deepEqual<unknown>(NormalizedPathUtils.dirname(p("/home/typedoc/typedoc/")), "/home/typedoc");

        assert.deepEqual(NormalizedPathUtils.dirname(p("/")), "/");
        assert.deepEqual<unknown>(NormalizedPathUtils.dirname(p("")), ".");
    });

    test("basename", () => {
        assert.deepEqual<unknown>(
            NormalizedPathUtils.basename(p("/home/typedoc/typedoc/package.json")),
            "package.json",
        );
        assert.deepEqual<unknown>(NormalizedPathUtils.basename(p("package")), "package");
        assert.deepEqual<unknown>(NormalizedPathUtils.basename(p("/home/")), "home");
        assert.deepEqual(NormalizedPathUtils.basename(p("")), "");
        assert.deepEqual<unknown>(NormalizedPathUtils.basename(p("/home/typedoc")), "typedoc");
    });

    test("relative", () => {
        assert.deepEqual(NormalizedPathUtils.relative(p("/home/typedoc"), p("/home/typedoc")), "");
        assert.deepEqual<unknown>(
            NormalizedPathUtils.relative(p("/home/typedoc/"), p("/home/typedoc/src/index.ts")),
            "src/index.ts",
        );
        assert.deepEqual<unknown>(
            NormalizedPathUtils.relative(p("/home/typedoc"), p("/home/typedoc/src/index.ts")),
            "src/index.ts",
        );
        assert.deepEqual<unknown>(
            NormalizedPathUtils.relative(p("/home/typedoc/src2/"), p("/home/typedoc/src/index.ts")),
            "../src/index.ts",
        );
        assert.deepEqual<unknown>(
            NormalizedPathUtils.relative(p("/home/typedoc/src2"), p("/home/typedoc/src/index.ts")),
            "../src/index.ts",
        );

        assert.deepEqual<unknown>(NormalizedPathUtils.relative(p("/e"), p("/")), "../");
        assert.deepEqual<unknown>(NormalizedPathUtils.relative(p("/a/b/c"), p("/a")), "../..");
    });

    test("normalize", () => {
        assert.deepEqual<unknown>(NormalizedPathUtils.normalize(p("/foo")), "/foo");
        assert.deepEqual<unknown>(NormalizedPathUtils.normalize(p("/foo/../bar")), "/bar");
        assert.deepEqual<unknown>(NormalizedPathUtils.normalize(p("/foo/../bar/../baz")), "/baz");
        assert.deepEqual<unknown>(NormalizedPathUtils.normalize(p("../../foo/../bar")), "../../bar");
    });

    test("resolve", () => {
        assert.deepEqual<unknown>(
            NormalizedPathUtils.resolve(p("/home/gerrit/typedoc"), p("/home/gerrit/typedoc/src/index.ts")),
            "/home/gerrit/typedoc/src/index.ts",
        );

        assert.deepEqual<unknown>(
            NormalizedPathUtils.resolve(p("/home/gerrit/typedoc"), p("src/index.ts")),
            "/home/gerrit/typedoc/src/index.ts",
        );

        assert.deepEqual<unknown>(
            NormalizedPathUtils.resolve(p("/home/gerrit/typedoc"), p("../bob/src/index.ts")),
            "/home/gerrit/bob/src/index.ts",
        );
    });

    test("isAbsolute", () => {
        assert.deepEqual(NormalizedPathUtils.isAbsolute(p("test.json")), false);
        assert.deepEqual(NormalizedPathUtils.isAbsolute(p("/test.json")), true);
    });

    test("splitFilename", () => {
        assert.deepEqual(NormalizedPathUtils.splitFilename(p("package.json")), { name: "package", ext: ".json" });
        assert.deepEqual(NormalizedPathUtils.splitFilename(p("package")), { name: "package", ext: "" });
        assert.deepEqual(NormalizedPathUtils.splitFilename(p(".bashrc")), { name: ".bashrc", ext: "" });
    });
});

describe("NormalizedPathUtils - Windows", () => {
    test("dirname", () => {
        assert.deepEqual<unknown>(
            NormalizedPathUtils.dirname(p("C:/home/typedoc/typedoc/package.json")),
            "C:/home/typedoc/typedoc",
        );

        assert.deepEqual<unknown>(NormalizedPathUtils.dirname(p("C:/home/typedoc/typedoc/")), "C:/home/typedoc");

        assert.deepEqual<unknown>(NormalizedPathUtils.dirname(p("C:/")), "C:/");
        assert.deepEqual<unknown>(NormalizedPathUtils.dirname(p("")), ".");
    });

    test("basename", () => {
        assert.deepEqual<unknown>(
            NormalizedPathUtils.basename(p("C:/home/typedoc/typedoc/package.json")),
            "package.json",
        );
        assert.deepEqual<unknown>(NormalizedPathUtils.basename(p("package")), "package");
        assert.deepEqual<unknown>(NormalizedPathUtils.basename(p("C:/home/")), "home");
        assert.deepEqual(NormalizedPathUtils.basename(p("")), "");
        assert.deepEqual<unknown>(NormalizedPathUtils.basename(p("C:/home/typedoc")), "typedoc");
    });

    test("relative", () => {
        assert.deepEqual(NormalizedPathUtils.relative(p("C:/home/typedoc"), p("C:/home/typedoc")), "");
        assert.deepEqual<unknown>(
            NormalizedPathUtils.relative(p("C:/home/typedoc/"), p("C:/home/typedoc/src/index.ts")),
            "src/index.ts",
        );
        assert.deepEqual<unknown>(
            NormalizedPathUtils.relative(p("C:/home/typedoc"), p("C:/home/typedoc/src/index.ts")),
            "src/index.ts",
        );
        assert.deepEqual<unknown>(
            NormalizedPathUtils.relative(p("C:/home/typedoc/src2/"), p("C:/home/typedoc/src/index.ts")),
            "../src/index.ts",
        );
        assert.deepEqual<unknown>(
            NormalizedPathUtils.relative(p("C:/home/typedoc/src2"), p("C:/home/typedoc/src/index.ts")),
            "../src/index.ts",
        );

        assert.deepEqual<unknown>(NormalizedPathUtils.relative(p("C:/e"), p("C:/")), "../");
        assert.deepEqual<unknown>(NormalizedPathUtils.relative(p("C:/a/b/c"), p("C:/a")), "../..");
    });

    test("normalize", () => {
        assert.deepEqual<unknown>(NormalizedPathUtils.normalize(p("C:/foo")), "C:/foo");
        assert.deepEqual<unknown>(NormalizedPathUtils.normalize(p("C:/foo/../bar")), "C:/bar");
        assert.deepEqual<unknown>(NormalizedPathUtils.normalize(p("C:/foo/../bar/../baz")), "C:/baz");
        assert.deepEqual<unknown>(NormalizedPathUtils.normalize(p("../../foo/../bar")), "../../bar");
        assert.deepEqual<unknown>(NormalizedPathUtils.normalize(p("C:/../../foo/../bar")), "C:/bar");
    });

    test("resolve", () => {
        assert.deepEqual<unknown>(
            NormalizedPathUtils.resolve(p("C:/home/gerrit/typedoc"), p("C:/home/gerrit/typedoc/src/index.ts")),
            "C:/home/gerrit/typedoc/src/index.ts",
        );

        assert.deepEqual<unknown>(
            NormalizedPathUtils.resolve(p("C:/home/gerrit/typedoc"), p("src/index.ts")),
            "C:/home/gerrit/typedoc/src/index.ts",
        );

        assert.deepEqual<unknown>(
            NormalizedPathUtils.resolve(p("C:/home/gerrit/typedoc"), p("../bob/src/index.ts")),
            "C:/home/gerrit/bob/src/index.ts",
        );
    });

    test("isAbsolute", () => {
        assert.deepEqual(NormalizedPathUtils.isAbsolute(p("test.json")), false);
        assert.deepEqual(NormalizedPathUtils.isAbsolute(p("C:/test.json")), true);
    });
});
