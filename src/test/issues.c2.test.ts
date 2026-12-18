import { afterEach, assert, beforeEach, describe, isDeepEqual, test as ubqTest } from "ubqtest";
import "./setup.js";
import {
    Comment,
    CommentTag,
    DeclarationReflection,
    IntrinsicType,
    LiteralType,
    type ProjectReflection,
    QueryType,
    ReferenceReflection,
    ReflectionKind,
    ReflectionType,
    SignatureReflection,
    UnionType,
} from "../lib/models/index.js";
import type { InlineTagDisplayPart } from "../lib/models/Comment.js";
import { getConverter2App, getConverter2Project } from "./programs.js";
import { TestLogger } from "./TestLogger.js";
import { equalKind, getComment, getLinks, getSigComment, query, querySig, reflToTree } from "./utils.js";
import { DefaultTheme, type FileId, i18n, KindRouter, PageEvent, ReflectionSymbolId } from "../lib/index.js";
import { normalizePath, TYPEDOC_ROOT } from "#node-utils";
import { NormalizedPathUtils } from "#utils";

const app = getConverter2App();

let issueNumber: string | undefined;

// The default entry point of a test is the file of the issue that
// the name of the test gives.
function test(name: string, fn: () => void | Promise<void>) {
    ubqTest(name, () => {
        issueNumber = name.match(/#(\d+)/)?.[1];
        if (!issueNumber) {
            throw new Error("Test name must contain an issue number.");
        }
        return fn();
    });
}

describe("Issue Tests", () => {
    let logger: TestLogger;
    let convert: (...entries: string[]) => ProjectReflection;
    let optionsSnap: { __optionSnapshot: never };

    beforeEach(() => {
        app.logger = logger = new TestLogger();
        optionsSnap = app.options.snapshot();
        convert = (...entries) =>
            getConverter2Project(
                entries.length ? entries : [`gh${issueNumber}`],
                "issues",
            );
    });

    afterEach(() => {
        app.options.restore(optionsSnap);
        logger.expectNoOtherMessages();
    });

    test("#567", () => {
        const project = convert();
        const foo = query(project, "foo");
        const sig = foo.signatures?.[0];
        assert(sig, "Missing signature");
        assert(sig.comment, "No comment for signature");
        const param = sig.parameters?.[0];
        assert.deepEqual(param?.name, "x");
        assert.deepEqual(
            Comment.combineDisplayParts(param!.comment?.summary),
            "JSDoc style param name",
        );
    });

    test("#671", () => {
        const project = convert();
        const toNumber = query(project, "toNumber");
        const sig = toNumber.signatures?.[0];
        assert(sig, "Missing signatures");

        const paramComments = sig.parameters?.map((param) => Comment.combineDisplayParts(param.comment?.summary));
        assert.deepEqual(paramComments, [
            "the string to parse as a number",
            "whether to parse as an integer or float",
        ]);
    });

    test("#869", () => {
        const project = convert();
        const classFoo = project.children?.find(
            (r) => r.name === "Foo" && r.kind === ReflectionKind.Class,
        );
        assert(classFoo instanceof DeclarationReflection);
        assert.deepEqual(
            classFoo.children?.find((r) => r.name === "x"),
            undefined,
        );

        const nsFoo = project.children?.find(
            (r) => r.name === "Foo" && r.kind === ReflectionKind.Namespace,
        );
        assert(nsFoo instanceof DeclarationReflection);
        assert(nsFoo.children?.find((r) => r.name === "x"));
    });

    test("#941 Supports computed names ", () => {
        const project = convert();
        const obj = query(project, "Obj");
        assert.deepEqual(
            obj.type?.visit({
                reflection(r) {
                    return r.declaration.children?.map((c) => c.name);
                },
            }),
            ["[propertyName2]", "p1"],
        );
    });

    test("#1124", () => {
        const project = convert();
        assert.deepEqual(
            project.children?.length,
            1,
            "Namespace with type and value converted twice",
        );
    });

    test("#1150", () => {
        const project = convert();
        const refl = query(project, "IntersectFirst");
        assert.deepEqual(refl.kind, ReflectionKind.TypeAlias);
        assert.deepEqual(refl.type?.type, "indexedAccess");
    });

    test("#1164", () => {
        const project = convert();
        const refl = query(project, "gh1164");
        assert.deepEqual(
            Comment.combineDisplayParts(
                refl.signatures?.[0]?.parameters?.[0]?.comment?.summary,
            ),
            "{@link CommentedClass} Test description.",
        );
        const tag = refl.signatures?.[0]?.comment?.blockTags.find(
            (x) => x.tag === "@returns",
        );
        assert(tag);
        assert.deepEqual(Comment.combineDisplayParts(tag.content), "Test description.");
    });

    test("#1215", () => {
        const project = convert();
        const foo = query(project, "Foo.bar");
        assert(foo.setSignature instanceof SignatureReflection);
        assert.deepEqual(foo.setSignature.type?.toString(), "void");
    });

    test("#1255", () => {
        const project = convert();
        const foo = query(project, "C.foo");
        assert.deepEqual(Comment.combineDisplayParts(foo.comment?.summary), "Docs!");
    });

    test("#1261", () => {
        const project = convert();
        const prop = query(project, "X.prop");
        assert.deepEqual(
            Comment.combineDisplayParts(prop.comment?.summary),
            "The property of X.",
        );
    });

    test("#1330", () => {
        const project = convert();
        const example = query(project, "ExampleParam");
        assert.deepEqual(example.type?.type, "reference");
        assert.deepEqual(example.type!.toString(), "Example");
    });

    test("#1366", () => {
        const project = convert();
        const foo = query(project, "GH1366.Foo");
        assert.deepEqual(foo.kind, ReflectionKind.Reference);
    });

    test("#1408", () => {
        const project = convert();
        const foo = querySig(project, "foo");
        const type = foo.typeParameters?.[0].type;
        assert.deepEqual(type?.toString(), "unknown[]");
    });

    test("#1436", () => {
        const project = convert();
        assert.deepEqual(
            project.children?.map((c) => c.name),
            ["gh1436"],
        );
    });

    test("#1449", () => {
        const project = convert();
        const refl = query(project, "gh1449").signatures?.[0];
        assert.deepEqual(
            refl?.typeParameters?.[0].type?.toString(),
            "[foo: any, bar?: any]",
        );
    });

    test("#1454", () => {
        const project = convert();
        const foo = querySig(project, "foo");
        assert.deepEqual(foo.type?.type, "reference");
        assert.deepEqual(foo.type!.toString(), "Foo");

        const bar = querySig(project, "bar");
        assert.deepEqual(bar.type?.type, "reference");
        assert.deepEqual(bar.type!.toString(), "Bar");
    });

    test("#1462", () => {
        const project = convert();
        const prop = query(project, "PROP");
        assert.deepEqual(prop.type?.toString(), "number");

        // Would be nice to get this to work someday
        assert.deepEqual(prop.comment?.summary, void 0);

        const method = query(project, "METHOD");
        assert.deepEqual(
            Comment.combineDisplayParts(
                method.signatures?.[0].comment?.summary,
            ),
            "method docs",
        );
    });

    test("#1481", () => {
        const project = convert();
        const signature = query(project, "GH1481.static").signatures?.[0];
        assert.deepEqual(
            Comment.combineDisplayParts(signature?.comment?.summary),
            "static docs",
        );
        assert.deepEqual(signature?.type?.toString(), "void");
    });

    test("#1483", () => {
        const project = convert();
        assert.deepEqual(
            query(project, "gh1483.namespaceExport").kind,
            ReflectionKind.Method,
        );
        assert.deepEqual(
            query(project, "gh1483_2.staticMethod").kind,
            ReflectionKind.Method,
        );
    });

    test("#1490", () => {
        const project = convert();
        const refl = query(project, "GH1490.optionalMethod");
        assert.deepEqual(
            Comment.combineDisplayParts(refl.signatures?.[0]?.comment?.summary),
            "With comment",
        );
    });

    test("#1509", () => {
        const project = convert();
        const pFoo = query(project, "PartialFoo.foo");
        assert.deepEqual(pFoo.flags.isOptional, true);

        const rFoo = query(project, "ReadonlyFoo.foo");
        assert.deepEqual(rFoo.flags.isReadonly, true);
        assert.deepEqual(rFoo.flags.isOptional, true);
    });

    test("#1514", () => {
        const project = convert();
        // Not ideal. Really we want to handle these names nicer...
        query(project, "ComputedUniqueName.[UNIQUE_SYMBOL]");
    });

    test("#1522", () => {
        app.options.setValue("categorizeByGroup", true);
        const project = convert();
        assert.deepEqual(
            project.groups?.map((g) => g.categories?.map((c) => c.title)),
            [["cat"]],
        );
    });

    test("#1524", () => {
        const project = convert();
        const nullableParam = query(project, "nullable").signatures?.[0]
            ?.parameters?.[0];
        assert.deepEqual(nullableParam?.type?.toString(), "string | null");

        const nonNullableParam = query(project, "nonNullable").signatures?.[0]
            ?.parameters?.[0];
        assert.deepEqual(nonNullableParam?.type?.toString(), "string");
    });

    test("#1534", () => {
        const project = convert();
        const func = query(project, "gh1534");
        assert.deepEqual(
            func.signatures?.[0]?.parameters?.[0]?.type?.toString(),
            "readonly [number, string]",
        );
    });

    test("#1547", () => {
        const project = convert();
        assert.deepEqual(
            project.children?.map((c) => c.name),
            ["Test", "ThingA", "ThingB"],
        );
    });

    test("#1552", () => {
        const project = convert();
        assert.deepEqual(query(project, "emptyArr").defaultValue, "[]");
        assert.deepEqual(query(project, "nonEmptyArr").defaultValue, "...");
        assert.deepEqual(query(project, "emptyObj").defaultValue, "{}");
        assert.deepEqual(query(project, "nonEmptyObj").defaultValue, "...");
    });

    test("#1578", () => {
        const project = convert();
        assert(query(project, "notIgnored"));
        assert(
            !project.getChildByName("ignored"),
            "Symbol re-exported from ignored file is ignored.",
        );
    });

    test("#1580", () => {
        const project = convert();
        assert(
            query(project, "B.prop").hasComment(),
            "Overwritten property with no comment should be inherited",
        );
        assert(
            query(project, "B.run").signatures?.[0]?.hasComment(),
            "Overwritten method with no comment should be inherited",
        );
    });

    test("#1624", () => {
        const project = convert();
        // #1637
        assert.deepEqual(query(project, "Bar.baz").kind, ReflectionKind.Property);

        assert.deepEqual(
            Comment.combineDisplayParts(
                query(project, "Foo.baz").comment?.summary,
            ),
            "Some property style doc.",
            "Property methods declared in interface should still allow comment inheritance",
        );
    });

    test("#1626", () => {
        const project = convert();
        const ctor = query(project, "Foo.constructor");
        assert.deepEqual(ctor.sources?.[0]?.line, 2);
        assert.deepEqual(ctor.sources![0].character, 4);
    });

    test("#1651 Handles comment discovery with expando functions ", () => {
        const project = convert();
        assert.deepEqual(
            project.children?.map((c) => c.name),
            ["bar"],
        );

        assert.deepEqual(
            project.children![0].children?.map((c) => c.name),
            ["metadata", "fn"],
        );

        const comments = [
            query(project, "bar"),
            query(project, "bar.metadata"),
            querySig(project, "bar.fn"),
            querySig(project, "bar"),
        ].map((r) => Comment.combineDisplayParts(r.comment?.summary));

        assert.deepEqual(comments, ["", "metadata", "fn", "bar"]);
    });

    test("#1660", () => {
        const project = convert();
        const alias = query(project, "SomeType");
        assert(alias.type instanceof QueryType);
        assert.deepEqual(alias.type.queryType.name, "m.SomeClass.someProp");
    });

    test("#1733", () => {
        const project = convert();
        const alias = query(project, "Foo");
        assert.deepEqual(alias.typeParameters?.[0].comment?.summary, [
            { kind: "text", text: "T docs" },
        ]);
        const cls = query(project, "Bar");
        assert.deepEqual(cls.typeParameters?.[0].comment?.summary, [
            { kind: "text", text: "T docs" },
        ]);
    });

    test("#1734", () => {
        const project = convert();
        const alias = query(project, "Foo");

        const expectedComment = new Comment();
        expectedComment.blockTags = [
            new CommentTag("@asdf", [
                { kind: "text", text: "Some example text" },
            ]),
        ];
        assert.deepEqual(alias.comment, expectedComment);

        logger.expectMessage("warn: Encountered an unknown block tag @asdf");
    });

    test("#1745", () => {
        app.options.setValue("categorizeByGroup", true);
        const project = convert();
        const Foo = query(project, "Foo");
        assert(Foo.type instanceof ReflectionType, "invalid type");

        const group = project.groups?.find((g) => g.title === "Type Aliases");
        assert(group, "missing group");
        const cat = group.categories?.find(
            (cat) => cat.title === "My category",
        );
        assert(cat, "missing cat");

        assert(cat.children.includes(Foo), "not included in cat");
    });

    test("#1770", () => {
        const project = convert();
        const sym1 = querySig(project, "sym1");
        assert.deepEqual(
            Comment.combineDisplayParts(sym1.comment?.summary),
            "Docs for Sym1",
        );

        const sym2 = query(project, "sym2");
        assert.deepEqual(
            Comment.combineDisplayParts(sym2.comment?.summary),
            "Docs for Sym2",
        );
    });

    test("#1771", () => {
        const project = convert();
        const check = query(project, "check");
        const tag = check.comment?.summary[0] as
            | InlineTagDisplayPart
            | undefined;
        assert.deepEqual(tag?.kind, "inline-tag");
        assert.deepEqual(tag!.text, "Test2.method");
        assert(
            tag!.target === query(project, "Test.method"),
            "Incorrect resolution",
        );
    });

    test("#1795", () => {
        const project = convert();
        assert.deepEqual(
            project.children?.map((c) => c.name),
            ["foo", "default"],
        );
        assert(project.children![0].kind !== ReflectionKind.Reference);
        assert(project.children![1].kind === ReflectionKind.Reference);
    });

    test("#1804", () => {
        const project = convert();
        const foo = query(project, "foo");
        const sig = foo.signatures?.[0];
        assert(sig);
        const param = sig.parameters?.[0];
        assert(param);
        assert(param.flags.isOptional);
    });

    test("#1875", () => {
        const project = convert();
        const testCase = query(project, "test");
        assert.deepEqual(
            testCase.signatures?.[0].parameters?.map((p) => p.type?.toString()),
            ["typeof globalThis", "string"],
        );

        const test2 = query(project, "test2");
        assert.deepEqual(
            test2.signatures?.[0].parameters?.map((p) => p.type?.toString()),
            ["any", "string"],
        );
    });

    test("#1876", () => {
        const project = convert();
        const foo = query(project, "foo");
        const fooSig = foo.signatures?.[0].parameters?.[0];
        assert(fooSig);
        assert(fooSig.type instanceof UnionType);
        assert(fooSig.type.types[1] instanceof ReflectionType);
        assert.deepEqual(
            Comment.combineDisplayParts(
                fooSig.type.types[1].declaration.getChildByName("min")?.comment
                    ?.summary,
            ),
            "Nested",
        );

        const bar = query(project, "bar");
        const barSig = bar.signatures?.[0].parameters?.[0];
        assert(barSig);
        assert(barSig.type instanceof UnionType);
        assert(barSig.type.types[0] instanceof ReflectionType);
        assert(barSig.type.types[1] instanceof ReflectionType);
        assert.deepEqual(
            Comment.combineDisplayParts(
                barSig.type.types[0].declaration.getChildByName("min")?.comment
                    ?.summary,
            ),
            "Nested",
        );
        assert.deepEqual(
            Comment.combineDisplayParts(
                barSig.type.types[1].declaration.getChildByName("min")?.comment
                    ?.summary,
            ),
            "Nested",
        );
    });

    test("#1880", () => {
        const project = convert();
        const SomeEnum = query(project, "SomeEnum");
        assert.deepEqual(SomeEnum.kind, ReflectionKind.Enum);
        assert(SomeEnum.hasComment(), "Missing @enum variable comment");

        const auto = query(project, "SomeEnum.AUTO");
        assert(auto.hasComment(), "Missing @enum member comment");
    });

    test("#1896", () => {
        const project = convert();
        const Type1 = query(project, "Type1");
        const Type2 = query(project, "Type2");
        assert.deepEqual(Type1.type?.type, "reflection" as const);
        assert.deepEqual(Type2.type?.type, "reflection" as const);

        assert.deepEqual(Type1.comment, new Comment([{ kind: "text", text: "On Tag" }]));
        assert.deepEqual(
            Type2.comment,
            new Comment([{ kind: "text", text: "Some type 2." }]),
        );
    });

    test("#1898", () => {
        app.options.setValue("validation", true);
        const project = convert();
        app.validate(project);
        logger.expectMessage(
            "warn: UnDocFn (TypeAlias), defined in */gh1898.ts, does not have any documentation",
        );
    });

    test("#1903", () => {
        const project = convert();
        assert.deepEqual(
            Object.values(project.reflections).map((r) => r.name),
            ["typedoc"],
        );
    });

    test("#1903b", () => {
        const project = convert("gh1903b");
        assert.deepEqual(
            Object.values(project.reflections).map((r) => r.name),
            ["typedoc"],
        );
    });

    test("#1907", () => {
        const project = convert();
        // gh2190 - we now skip the first package.json we encounter because it doesn't contain a name field.
        assert.deepEqual(project.packageName, "typedoc");
    });

    test("#1913", () => {
        const project = convert();
        const fn = query(project, "fn");

        assert.deepEqual(
            fn.signatures?.[0].comment,
            new Comment(
                [],
                [new CommentTag("@returns", [{ kind: "text", text: "ret" }])],
            ),
        );
    });

    test("#1927", () => {
        const project = convert();
        const ref = query(project, "Derived.getter");

        assert.deepEqual(
            ref.getSignature?.comment,
            new Comment([{ kind: "text", text: "Base" }]),
        );
    });

    test("#1942", () => {
        const project = convert();
        assert.deepEqual(query(project, "Foo.A").type, new LiteralType(0));
        assert.deepEqual(query(project, "Foo.B").type, new IntrinsicType("number"));
        assert.deepEqual(query(project, "Bar.C").type, new LiteralType("C"));
    });

    test("#1961", () => {
        const project = convert();
        assert.deepEqual(
            Comment.combineDisplayParts(
                query(project, "WithDocs1").comment?.summary,
            ),
            "second",
        );
    });

    test("#1962", () => {
        const project = convert();
        const foo = query(project, "foo");
        assert(foo.signatures);
        assert(project.hasComment(), "Missing module comment");
        assert(
            !foo.signatures[0].hasComment(),
            "Module comment attached to signature",
        );
    });

    test("#1963", () => {
        const project = convert();
        assert(project.hasComment(), "Missing module comment");
    });

    test("#1967", () => {
        const project = convert();
        assert.deepEqual(
            query(project, "abc").comment,
            new Comment(
                [],
                [
                    new CommentTag("@example", [
                        {
                            kind: "code",
                            text: "```ts\n\n```",
                        },
                    ]),
                ],
            ),
        );
    });

    test("#1968", () => {
        const project = convert();
        const comments = ["Bar.x", "Bar.y", "Bar.z"].map((n) =>
            Comment.combineDisplayParts(query(project, n).comment?.summary)
        );
        assert.deepEqual(comments, ["getter", "getter", "setter"]);
    });

    test("#1973", () => {
        const project = convert();
        const comments = ["A", "B"].map((n) => Comment.combineDisplayParts(query(project, n).comment?.summary));

        assert.deepEqual(comments, ["A override", "B module"]);

        const comments2 = ["A.a", "B.b"].map((n) => Comment.combineDisplayParts(querySig(project, n).comment?.summary));

        assert.deepEqual(comments2, ["Comment for a", "Comment for b"]);
    });

    test("#1980", () => {
        const project = convert();
        const link = query(project, "link");
        assert.deepEqual(
            link.comment?.summary.filter((t) => t.kind === "inline-tag"),
            [
                {
                    kind: "inline-tag",
                    tag: "@link",
                    target: "http://example.com",
                    text: "http://example.com",
                },
                {
                    kind: "inline-tag",
                    tag: "@link",
                    target: "http://example.com",
                    text: "with text",
                },
                {
                    kind: "inline-tag",
                    tag: "@link",
                    target: "http://example.com",
                    text: "jsdoc support",
                },
            ],
        );
    });

    test("#1986", () => {
        const project = convert();
        const a = query(project, "a");
        assert.deepEqual(
            Comment.combineDisplayParts(a.comment?.summary),
            "[[include:file.md]] this is not a link.",
        );
    });

    test("#1994", () => {
        app.options.setValue("excludeNotDocumented", true);
        const project = convert();
        for (const exp of ["documented", "documented2", "Docs.x", "Docs.y"]) {
            query(project, exp);
        }
        for (const rem of ["notDocumented", "Docs.z"]) {
            assert(!project.getChildByName(rem));
        }

        const y = query(project, "Docs.y");
        assert.deepEqual(y.sources?.length, 1);
        assert(y.getSignature);
        assert(!y.setSignature);
    });

    test("#1996", () => {
        const project = convert();
        const a = querySig(project, "a");
        assert.deepEqual<unknown>(a.sources?.[0].fileName, "gh1996.ts");
        assert.deepEqual(a.sources![0].line, 1);
        assert.deepEqual(a.sources![0].character, 17);
        const b = querySig(project, "b");
        assert.deepEqual<unknown>(b.sources?.[0].fileName, "gh1996.ts");
        assert.deepEqual(b.sources![0].line, 3);
        assert.deepEqual(b.sources![0].character, 16);
    });

    test("#2008", () => {
        const project = convert();
        const fn = querySig(project, "myFn");
        assert.deepEqual(Comment.combineDisplayParts(fn.comment?.summary), "Docs");
    });

    test("#2011", () => {
        const project = convert();
        const readable = query(project, "Readable").signatures![0];
        const type = readable.type!;
        assert(type.type === "intersection");
        assert(!isDeepEqual(type.types[0], "intersection"));
        assert(!isDeepEqual(type.types[1], "intersection"));
    });

    test("#2019", () => {
        const project = convert();
        const param = query(project, "A.constructor").signatures![0]
            .parameters![0];
        const prop = query(project, "A.property");

        assert.deepEqual(
            Comment.combineDisplayParts(param.comment?.summary),
            "Param comment",
            "Constructor parameter",
        );
        assert.deepEqual(
            Comment.combineDisplayParts(prop.comment?.summary),
            "Param comment",
            "Property",
        );
    });

    test("#2020", () => {
        const project = convert();
        const opt = query(project, "Options");
        assert.deepEqual(Comment.combineDisplayParts(opt.comment?.summary), "Desc");
        assert.deepEqual(
            Comment.combineDisplayParts(
                opt.getChildByName("url")?.comment?.summary,
            ),
            "Desc2",
        );
        assert.deepEqual(
            Comment.combineDisplayParts(
                opt.getChildByName("apiKey")?.comment?.summary,
            ),
            "Desc3",
        );
    });

    test("#2031", () => {
        const project = convert();
        const sig = query(project, "MyClass.aMethod").signatures![0];
        const summaryLink = sig.comment?.summary[0];
        assert(summaryLink?.kind === "inline-tag");
        assert(summaryLink.target);

        const paramLink = sig.parameters![0].comment?.summary[0];
        assert(paramLink?.kind === "inline-tag");
        assert(paramLink.target);
    });

    test("#2033", () => {
        const project = convert();
        const cls = project.children!.find(
            (c) => c.name === "Foo" && c.kind === ReflectionKind.Class,
        );
        assert(cls);

        const link = cls.comment?.summary[0];
        assert(link?.kind === "inline-tag");
        assert(link.target);
    });

    test("#2036", () => {
        const project = convert();
        const SingleSimpleCtor = query(project, "SingleSimpleCtor");
        const MultipleSimpleCtors = query(project, "MultipleSimpleCtors");
        const AnotherCtor = query(project, "AnotherCtor");

        assert(SingleSimpleCtor.type?.type === "reflection");
        assert(MultipleSimpleCtors.type?.type === "reflection");
        assert(AnotherCtor.type?.type === "reflection");

        assert.deepEqual(SingleSimpleCtor.type.declaration.signatures?.length, 1);
        assert.deepEqual(MultipleSimpleCtors.type.declaration.signatures?.length, 2);
        assert.deepEqual(AnotherCtor.type.declaration.signatures?.length, 1);
    });

    test("#2042", () => {
        const project = convert();
        for (
            const [name, docs, sigDocs] of [
                ["built", "", "inner docs"],
                ["built2", "outer docs", "inner docs"],
                ["fn", "", "inner docs"],
                ["fn2", "outer docs", "inner docs"],
            ]
        ) {
            const refl = query(project, name);
            assert(refl.signatures?.[0]);
            assert.deepEqual(
                Comment.combineDisplayParts(refl.comment?.summary),
                docs,
                name + " docs",
            );
            assert.deepEqual(
                Comment.combineDisplayParts(
                    refl.signatures[0].comment?.summary,
                ),
                sigDocs,
                name + " sig docs",
            );
        }
    });

    test("#2044", () => {
        const project = convert();
        for (
            const [name, ref] of [
                ["Foo", false],
                ["RenamedFoo", true],
                ["Generic", false],
                ["RenamedGeneric", true],
                ["NonGeneric", false],
            ] as const
        ) {
            const decl = query(project, name);
            assert.deepEqual(decl instanceof ReferenceReflection, ref, `${name} = ${ref}`);
        }
    });

    test("#2064", () => {
        app.options.setValue("excludePrivate", false);
        const project = convert();
        query(project, "PrivateCtorDecl.x");
    });

    test("#2079", () => {
        const project = convert();
        const cap = query(project, "capitalize");
        const sig = cap.signatures![0];
        assert.deepEqual(sig.type?.toString(), "Capitalize<T>");
    });

    test("#2087", () => {
        const project = convert();
        const x = query(project, "Bar.x");
        assert.deepEqual(
            Comment.combineDisplayParts(x.comment?.summary),
            "Foo type comment",
        );
    });

    test("#2106 Handles types/values with same name ", () => {
        const project = convert();
        const balance = querySig(project, "balance");
        assert(balance.type?.type === "reference");
        assert.deepEqual(balance.type.reflection?.kind, ReflectionKind.Interface);

        const TypeOf = query(project, "TypeOf");
        assert(TypeOf.type?.type === "query");
        assert.deepEqual(TypeOf.type.queryType.reflection?.kind, ReflectionKind.Variable);
    });

    test("#2135", () => {
        const project = convert();
        const hook = query(project, "Camera.useCameraPermissions");
        assert.deepEqual(hook.type?.type, "reflection" as const);
        assert.deepEqual(Comment.combineDisplayParts(hook.comment?.summary), "One");
    });

    test("#2150", () => {
        const project = convert();
        const intFn = query(project, "FileInt.intFn");
        assert.deepEqual(intFn.kind, ReflectionKind.Method, "intFn interface method");
        assert.deepEqual(
            Comment.combineDisplayParts(intFn.signatures?.[0].comment?.summary),
            "intFn doc",
        );

        const intProp = query(project, "FileInt.intVar");
        assert.deepEqual(intProp.kind, ReflectionKind.Property, "intVar interface prop");
        assert.deepEqual(
            Comment.combineDisplayParts(intProp.comment?.summary),
            "intVar doc",
        );

        const constFn = query(project, "FileInt.constFn");
        assert.deepEqual(constFn.kind, ReflectionKind.Method, "constFn interface method");
        assert.deepEqual(
            Comment.combineDisplayParts(
                constFn.signatures?.[0].comment?.summary,
            ),
            "constFn doc",
        );

        const intFn2 = query(project, "FileClass.intFn");
        assert.deepEqual(intFn2.kind, ReflectionKind.Method, "intFn class method");

        const intProp2 = query(project, "FileClass.intVar");
        assert.deepEqual(intProp2.kind, ReflectionKind.Property, "intVar class prop");

        const constFn2 = query(project, "FileClass.constFn");
        assert.deepEqual(constFn2.kind, ReflectionKind.Method, "constFn class method");
        assert.deepEqual(
            Comment.combineDisplayParts(
                constFn2.signatures?.[0].comment?.summary,
            ),
            "constFn doc",
        );
    });

    test("#2156", () => {
        app.options.setValue("excludeNotDocumented", true);
        const project = convert();
        const foo = querySig(project, "foo");
        assert.deepEqual(
            Comment.combineDisplayParts(foo.comment?.summary),
            "Is documented",
        );
    });

    test("#2165 module comments on global files", () => {
        const project = convert();
        assert.deepEqual(
            Comment.combineDisplayParts(project.comment?.summary),
            "'module' comment",
        );
    });

    test("#2175", () => {
        const project = convert();
        const def = query(project, "default");
        assert.deepEqual(def.type?.type, "intrinsic");
        assert.deepEqual(def.type!.toString(), "undefined");
    });

    test("#2200", () => {
        const project = convert();
        const Test = query(project, "Test");
        assert(Test.type?.type === "reflection");
        assert.deepEqual(
            Test.type.declaration.getChildByName("x")?.flags.isOptional,
            true,
        );
    });

    test("#2207", () => {
        const project = convert();
        const mod = query(project, "Mod");
        assert.deepEqual(mod.sources?.[0].line, 1);
    });

    test("#2220", () => {
        const project = convert();
        const fn = query(project, "createAssetEmitter");
        const param = fn.signatures?.[0].parameters?.[0];
        assert(param);
        assert(param.type?.type === "query");
        assert.deepEqual(param.type.queryType.reflection?.name, "TypeEmitter");
    });

    test("#2222", () => {
        const project = convert();
        const example = query(project, "example");
        assert.deepEqual(
            Comment.combineDisplayParts(
                example.comment?.getTag("@example")?.content,
            ),
            "```ts\nlet x = `str`\n```",
        );
    });

    test("#2233", () => {
        const project = convert();
        const int = query(project, "Int");
        const cls = query(project, "IntImpl");

        for (const name of ["prop", "prop2", "method", "method2"]) {
            const intFn = int.getChildByName(name) as DeclarationReflection;
            const clsFn = cls.getChildByName(name) as DeclarationReflection;
            assert.deepEqual(
                clsFn.implementationOf?.reflection?.getFullName(),
                intFn.getFullName(),
                `${name} method not properly linked`,
            );

            const intTarget = intFn.signatures?.[0] || intFn;
            const clsSig = clsFn.signatures?.[0] ||
                clsFn.type?.visit({
                    reflection: (r) => r.declaration.signatures?.[0],
                });

            assert.deepEqual(
                clsSig!.implementationOf?.reflection?.getFullName(),
                intTarget.getFullName(),
                `${name} signature not properly linked`,
            );
        }
    });

    test("#2234 Handles implementationOf with symbols ", () => {
        const project = convert();
        const cm = query(project, "CharMap");
        assert.deepEqual(
            cm.children?.map((c) => c.name),
            ["constructor", "[iterator]", "at"],
        );

        assert.deepEqual(
            cm.children![1].implementationOf?.name,
            "ReadonlyCharMap.[iterator]",
        );
    });

    test("#2270 Handles http links with TS link resolution ", () => {
        const project = convert();
        const links = getLinks(query(project, "A"));
        assert.deepEqual(links, [
            {
                display: "Immutable",
                target: [ReflectionKind.TypeAlias, "Immutable"],
            },
            {
                display: "Immutable Objects",
                target: "https://en.wikipedia.org/wiki/Immutable_object",
            },
        ]);
    });

    test("#2290 Handles comments on interfaces with call signatures ", () => {
        const project = convert();

        assert.deepEqual(getComment(project, "CallSignature"), "Int comment");
        assert.deepEqual(getComment(project, "CallSignature2"), "Int comment");
        assert.deepEqual(getComment(project, "CallSignature2.prop"), "Prop comment");

        assert.deepEqual(
            Comment.combineDisplayParts(
                query(project, "CallSignature").signatures![0].comment?.summary,
            ),
            "Sig comment",
        );

        assert.deepEqual(
            Comment.combineDisplayParts(
                query(project, "CallSignature2").signatures![0].comment
                    ?.summary,
            ),
            "Sig comment",
        );
    });

    test("#2291 Does not warn on notDocumented edge case ", () => {
        app.options.setValue("validation", { notDocumented: true });
        const project = convert();
        app.validate(project);
        logger.expectNoOtherMessages();
    });

    test("#2296 Supports TS 5.0 ", () => {
        const project = convert();
        const names = query(project, "names");
        assert.deepEqual(names.type?.toString(), 'readonly ["Alice", "Bob", "Eve"]');

        const getNamesExactly = query(project, "getNamesExactly");
        const sig = getNamesExactly.signatures![0];
        const tp = sig.typeParameters![0];
        assert.deepEqual(tp.flags.isConst, true);
    });

    test("#2307 Detects source locations coming from types and prefers value declarations, ", () => {
        const project = convert();

        const getLines = (name: string) => {
            const refl = query(project, name);
            return refl.signatures?.flatMap((sig) => sig.sources!.map((src) => src.line));
        };

        assert.deepEqual(getLines("double"), [4]);
        assert.deepEqual(getLines("foo"), [6]);
        assert.deepEqual(getLines("all"), [10, 11]);
    });

    test("#2320 Uses type parameters from parent class in arrow-methods, ", () => {
        const project = convert();
        const arrow = querySig(project, "ResolvedSubclass.arrowFunction");

        assert.deepEqual(arrow.typeParameters![0].type?.toString(), '"one" | "two"');
    });

    test("#2336 Handles comments with nested methods ", () => {
        const project = convert();

        const outer = querySig(project, "ClassVersion.outer");
        assert.deepEqual(Comment.combineDisplayParts(outer.comment?.summary), "Outer");

        assert(outer.type?.type === "reflection");
        assert.deepEqual(
            Comment.combineDisplayParts(
                outer.type.declaration.signatures![0].comment?.summary,
            ),
            "",
        );
    });

    test("#2360 Supports nested paths with tsLinkResolution ", () => {
        const project = convert();
        const x = query(project, "x");
        const link = x.comment?.summary[0];
        assert(link?.kind === "inline-tag");
        assert.deepEqual(link.target, query(project, "Foo.bar"));
    });

    test("#2364 Handles duplicate declarations with @namespace ", () => {
        const project = convert();
        assert.deepEqual(
            project.children?.map((c) => c.name),
            ["NS", "NS2", "NS2"],
        );
        const ns = query(project, "NS");
        assert.deepEqual(
            ns.children?.map((c) => c.name),
            ["T", "property"],
        );
    });

    test("#2364 Gets properties when types/variables are merged with @namespace ", () => {
        const project = convert();
        const ns = project.children?.find(
            (c) => c.name == "NS2" && c.kind == ReflectionKind.Namespace,
        );
        assert.deepEqual(
            ns?.children?.map((c) => c.name),
            ["property"],
        );
    });

    test("#2372 Puts delegate type alias comments on the type alias ", () => {
        const project = convert();
        assert.deepEqual(
            getComment(project, "EventHandler"),
            "The signature for a function acting as an event handler.",
        );

        const typeSig = query(project, "EventHandler").type?.visit({
            reflection(r) {
                return r.declaration.signatures![0];
            },
        });

        assert.deepEqual(Comment.combineDisplayParts(typeSig?.comment?.summary), "");
    });

    test("#2384 Handles spaces in JSDoc default parameter names ", () => {
        const project = convert();
        const Typed = query(project, "Typed");
        assert.deepEqual(Typed.typeParameters?.length, 1);
        assert.deepEqual(
            Comment.combineDisplayParts(
                Typed.typeParameters![0].comment?.summary,
            ),
            "desc",
        );
    });

    test("#2389 Handles @template parameter constraints correctly, ", () => {
        const project = convert();
        const foo = query(project, "foo");
        assert.deepEqual(foo.signatures?.length, 1);
        assert.deepEqual(foo.signatures![0].typeParameters?.length, 2);

        const [T, U] = foo.signatures![0].typeParameters!;
        assert.deepEqual(T.type?.toString(), "string");
        assert.deepEqual(U.type?.toString(), undefined);
    });

    // This is rather unfortunate, we need to do this so that files which include only
    // a single declare module can still have a comment on them, but it looks really
    // weird and wrong if there are multiple declare module statements in a file...
    // there's probably some nicer way of doing this that I'm not seeing right now.
    test("#2401 Uses module comment discovery on 'declare module \"foo\"' ", () => {
        const project = convert();
        assert.deepEqual(
            Comment.combineDisplayParts(project.comment?.summary),
            "Comment for module",
        );
    });

    test("#2414 Includes index signature comments ", () => {
        const project = convert();
        assert.deepEqual(
            Comment.combineDisplayParts(
                query(project, "ObjectWithIndexSignature").indexSignatures?.[0]
                    ?.comment?.summary,
            ),
            "Index comment.",
        );
    });

    test("#2430 Handles destructured object parameter defaults, ", () => {
        const project = convert();
        const Checkbox = querySig(project, "Checkbox");
        assert.deepEqual(Checkbox.parameters?.length, 1);
        assert.deepEqual(Checkbox.parameters![0].name, "props");
        const type = Checkbox.parameters![0].type;
        assert(type?.type === "reflection");
        assert.deepEqual(
            type.declaration.children?.map((c) => c.name),
            ["falseValue", "trueValue", "value"],
        );
        assert.deepEqual(
            type.declaration.children!.map((c) => c.defaultValue),
            ["false", "true", undefined],
        );
    });

    test("#2436 Handles function-namespaces created with Object.assign ", () => {
        const project = convert();
        assert.deepEqual(query(project, "bug").kind, ReflectionKind.Function);
        const foo = query(project, "bug.foo");
        const bar = query(project, "bug.bar");
        // It'd be kind of nice if foo became a method, but the symbol only has
        // a Property flag, and there are other nicer ways to formulate this that do.
        assert.deepEqual(foo.kind, ReflectionKind.Property, "method");
        assert.deepEqual(bar.kind, ReflectionKind.Property, "property");
    });

    test("#2437 Does not warn due to the diamond problem in comment discovery ", () => {
        convert();
        logger.expectNoOtherMessages();
    });

    test("#2438 Handles recursive aliases without looping infinitely ", () => {
        const bad = query(convert(), "Bad");
        assert.deepEqual(bad.kind, ReflectionKind.Interface);
    });

    test("#2444 Handles transient symbols correctly, ", () => {
        const project = convert();
        const boolEq = query(project, "Boolean.equal");
        const numEq = query(project, "Number.equal");
        assert.deepEqual(boolEq.signatures![0].parameters![0].type?.toString(), "boolean");
        assert.deepEqual(numEq.signatures![0].parameters![0].type?.toString(), "number");
    });

    test("#2451 Handles unions created due to union within intersection, ", () => {
        const project = convert();

        const is = querySig(project, "FooA.is");
        assert.deepEqual(is.type?.toString(), "this is Foo & { type: Type }");
    });

    test("#2466 Does not care about conversion order for @link resolution, ", () => {
        const project = convert();

        const Two = query(project, "Two");
        assert.deepEqual(getLinks(Two), [
            {
                display: "method1",
                target: [ReflectionKind.Method, "Two.method1"],
            },
        ]);

        const Three = query(project, "Three");
        assert.deepEqual(getLinks(Three), [
            {
                display: "method2",
                target: [ReflectionKind.Method, "Three.method2"],
            },
        ]);
    });

    test("#2476 Creates a separate namespace for `declare namespace` case ", () => {
        const project = convert();

        assert.deepEqual(
            project.children?.map((c) => [c.name, c.kind]),
            [
                ["test", ReflectionKind.Namespace],
                ["test", ReflectionKind.Function],
            ],
        );

        assert.deepEqual(
            project.children![0].children?.map((c) => c.name),
            ["Options"],
        );
    });

    test("#2478 Creates a separate namespace for `declare namespace` case with variables ", () => {
        const project = convert();

        assert.deepEqual(
            project.children?.map((c) => [c.name, c.kind]),
            [
                ["test", ReflectionKind.Namespace],
                ["test", ReflectionKind.Function],
            ],
        );

        assert.deepEqual(
            project.children![0].children?.map((c) => c.name),
            ["Options"],
        );
    });

    test("#2495 Does not crash when rendering recursive hierarchy, ", () => {
        const project = convert();

        const theme = new DefaultTheme(app.renderer);
        theme.router = new KindRouter(app);
        theme.router.buildPages(project);
        const page = new PageEvent(project);
        page.project = project;
        const context = theme.getRenderContext(page);
        context.hierarchyTemplate(page);
    });

    test("#2496 Correctly cleans up references to functions ", () => {
        app.options.setValue("excludeNotDocumented", true);
        convert();
    });

    test("#2502 Sorts literal numeric unions when converting a type, ", () => {
        const project = convert();
        const refl = query(project, "Test");
        assert.deepEqual(refl.type?.toString(), "1 | 2 | 3");
    });

    test("#2507 Handles an infinitely recursive type, ", () => {
        const project = convert();
        const type = querySig(project, "fromPartial").typeParameters![0].type;

        assert.deepEqual(
            type?.toString(),
            "Value & { values: Value[] & (Value & { values: Value[] & (Value & { values: (...) & (...) })[] })[] }",
        );
    });

    test("#2508 Handles constructed references to enumeration types, ", () => {
        const project = convert();
        const refl = query(project, "Bar.color");
        assert(refl.type?.type === "reference");
        assert.deepEqual(refl.type.toString(), "Color");
        assert.deepEqual(refl.type.reflection?.id, query(project, "Color").id);
    });

    test("#2509 Does not duplicate comments due to signatures being present, ", () => {
        const project = convert();
        const cb = query(project, "Int.cb");
        assert.deepEqual(Comment.combineDisplayParts(cb.comment?.summary), "Cb");
        assert(cb.type?.type === "reflection");
        assert.deepEqual(cb.type.declaration.signatures![0].comment, undefined);

        const nested = query(project, "Int.nested");
        assert(nested.type?.type === "reflection");
        const cb2 = nested.type.declaration.children![0];
        assert.deepEqual(Comment.combineDisplayParts(cb2.comment?.summary), "Cb2");
        assert(cb2.type?.type === "reflection");
        assert.deepEqual(cb2.type.declaration.signatures![0].comment, undefined);
    });

    test("#2521 Specifying comment on variable still inherits signature comments, ", () => {
        const project = convert();

        assert.deepEqual(getComment(project, "fooWithoutComment"), "");
        assert.deepEqual(getSigComment(project, "fooWithoutComment", 0), "Overload 1");
        assert.deepEqual(getSigComment(project, "fooWithoutComment", 1), "Overload 2");

        assert.deepEqual(getComment(project, "fooWithComment"), "New comment.");
        assert.deepEqual(getSigComment(project, "fooWithComment", 0), "Overload 1");
        assert.deepEqual(getSigComment(project, "fooWithComment", 1), "Overload 2");
    });

    test("#2524 Handles links to type alias properties", () => {
        const project = convert();
        app.options.setValue("validation", false);
        app.options.setValue("validation", { invalidLink: true });
        app.validate(project);

        const def = query(project, "Alias.default");
        assert.deepEqual(getLinks(def), [
            {
                display: "other",
                target: [ReflectionKind.Property, "Alias.other"],
            },
            {
                display: "other",
                target: [ReflectionKind.Property, "Alias.other"],
            },
        ]);

        const other = query(project, "Alias.other");
        assert.deepEqual(getLinks(other), [
            {
                display: "default",
                target: [ReflectionKind.Property, "Alias.default"],
            },
            {
                display: "default",
                target: [ReflectionKind.Property, "Alias.default"],
            },
        ]);
    });

    test("#2545 discovers comments from non-exported 'parent' methods", () => {
        const project = convert();

        assert.deepEqual(getSigComment(project, "Child.notAbstract"), "notAbstract docs");
        assert.deepEqual(
            getSigComment(project, "Child.notAbstract2"),
            "notAbstract2 docs",
        );
        assert.deepEqual(getSigComment(project, "Child.isAbstract"), "isAbstract docs");
        assert.deepEqual(
            getComment(project, "Child.abstractProperty"),
            "abstractProperty docs",
        );

        // #2084
        assert.deepEqual(
            querySig(project, "Bar.isInternal").comment?.hasModifier(
                "@internal",
            ),
            true,
        );
    });

    test("#2552 Ignores @license and @import comments, ", () => {
        const project = convert();
        assert.deepEqual(
            Comment.combineDisplayParts(project.comment?.summary),
            "This is an awesome module.",
        );
        assert.deepEqual(getComment(project, "something"), "");
    });

    test("#2553 Does not warn about documented constructor signature type aliases, ", () => {
        const project = convert();
        app.validate(project);
        logger.expectNoOtherMessages();
    });

    test("#2555 allows nested @param comments", () => {
        const project = convert();
        const sig = querySig(project, "ComponentWithOptions");
        const param = sig.parameters?.[0];
        assert(param?.type?.type === "reflection");
        const title = param.type.declaration.getChildOrTypePropertyByName([
            "title",
        ]);
        const options = param.type.declaration.getChildOrTypePropertyByName([
            "options",
        ]);
        const featureA = param.type.declaration.getChildOrTypePropertyByName([
            "options",
            "featureA",
        ]);
        const featureB = param.type.declaration.getChildOrTypePropertyByName([
            "options",
            "featureB",
        ]);

        const comments = [param, title, options, featureA, featureB].map((d) =>
            Comment.combineDisplayParts(d?.comment?.summary)
        );

        assert.deepEqual(comments, [
            "Component properties.",
            "Title.",
            "Options.",
            "Turn on or off featureA.",
            "Turn on or off featureB.",
        ]);
    });

    test("#2574 default export", () => {
        const project = convert();
        const sig = querySig(project, "usesDefaultExport");
        const param = sig.parameters?.[0];
        assert(param, "Missing parameter");
        assert.deepEqual(param.name, "param", "Incorrect parameter name");
        assert(param.type?.type === "reference", "Parameter is not a reference type");
        assert.deepEqual(param.type.name, "DefaultExport", "Incorrect reference name");
        assert.deepEqual(param.type.qualifiedName, "default", "Incorrect qualified name");
    });

    test("#2574 not default export", () => {
        const project = convert();
        const sig = querySig(project, "usesNonDefaultExport");
        const param = sig.parameters?.[0];
        assert(param, "Missing parameter");
        assert.deepEqual(param.name, "param", "Incorrect parameter name");
        assert(param.type?.type === "reference", "Parameter is not a reference type");
        assert.deepEqual(param.type.name, "NotDefaultExport", "Incorrect reference name");
        assert.deepEqual(
            param.type.qualifiedName,
            "NotDefaultExport",
            "Incorrect qualified name",
        );
    });

    test("#2582 nested @namespace", () => {
        const project = convert();

        equalKind(query(project, "f32"), ReflectionKind.Namespace);
        equalKind(query(project, "f32.a"), ReflectionKind.Namespace);
        equalKind(query(project, "f32.a.member"), ReflectionKind.Variable);
        equalKind(query(project, "f32.a.fn"), ReflectionKind.Function);
        equalKind(query(project, "f32.b"), ReflectionKind.Namespace);
        equalKind(query(project, "f32.b.member"), ReflectionKind.Reference); // Somewhat odd, but not wrong...
        equalKind(query(project, "f32.b.fn"), ReflectionKind.Function);

        assert.deepEqual(getComment(project, "f32"), "f32 comment");
        assert.deepEqual(getComment(project, "f32.a"), "A comment");
        assert.deepEqual(getComment(project, "f32.a.member"), "Member comment");
        assert.deepEqual(getSigComment(project, "f32.a.fn"), "Fn comment");
        assert.deepEqual(getComment(project, "f32.b"), "B comment");
    });

    test("#2585 supports comments on union members", () => {
        const project = convert();
        const Foo = query(project, "Foo");
        assert(Foo.type?.type === "union");

        assert.deepEqual(Foo.type.elementSummaries?.length, 2);
        assert.deepEqual(Foo.type.elementSummaries!.map(Comment.combineDisplayParts), [
            "Doc of foo1.",
            "Doc of foo2.",
        ]);
    });

    test("#2587 comment on shorthand property declaration", () => {
        const project = convert();

        const sig = querySig(project, "foo");
        assert(sig.type?.type === "reflection");
        const x = sig.type.declaration.getChildByName("x");
        assert(x);

        assert.deepEqual(
            Comment.combineDisplayParts(x.comment?.summary),
            "Shorthand comment",
        );
    });

    test("#2603 handles @author tag", () => {
        const project = convert();
        const x = query(project, "x");
        assert.deepEqual(
            x.comment?.getTag("@author"),
            new CommentTag("@author", [{ kind: "text", text: "Ian Awesome" }]),
        );

        logger.expectNoOtherMessages();
    });

    test("#2611 can suppress warnings from comments in declaration files", () => {
        app.options.setValue(
            "suppressCommentWarningsInDeclarationFiles",
            false,
        );
        convert();
        logger.expectMessage(
            "warn: Encountered an unknown block tag @tagThatIsNotDefined",
        );
        logger.expectNoOtherMessages();
        logger.reset();

        app.options.setValue("suppressCommentWarningsInDeclarationFiles", true);
        convert();
        logger.expectNoOtherMessages();
    });

    test("#2614 supports @since tag", () => {
        const project = convert();
        const foo = querySig(project, "foo");
        assert.deepEqual(
            foo.comment?.getTag("@since"),
            new CommentTag("@since", [{ kind: "text", text: "1.0.0" }]),
        );

        logger.expectNoOtherMessages();
    });

    test("#2631 handles CRLF line endings in frontmatter", () => {
        const project = convert();
        assert.deepEqual(
            project.documents?.map((d) => d.name),
            ["Windows Line Endings"],
        );
    });

    test("#2634 handles @hidden on function implementations", () => {
        const project = convert();
        assert.deepEqual(project.children?.map((c) => c.name) || [], []);
    });

    test("#2636 does not treat parameters as class properties", () => {
        const project = convert();
        const sig = querySig(project, "B.constructor");
        assert.deepEqual(sig.parameters?.length, 1);
    });

    test("#2638 empty markdown file", () => {
        const project = convert();
        assert.deepEqual(
            project.documents?.map((d) => d.content),
            [[]],
        );
    });

    test("#2644 allows comments on signature parents to count for being documented", () => {
        app.options.setValue("validation", { notDocumented: true });
        const project = convert();
        app.validate(project);
        logger.expectNoOtherMessages();
    });

    test("#2683 supports @param on parameters with functions", () => {
        const project = convert();
        const action = querySig(project, "action");
        const callback = action.parameters![0];
        assert.deepEqual(
            Comment.combineDisplayParts(callback.comment?.summary),
            "Param comment",
        );

        assert(callback.type?.type === "reflection");
        const data = callback.type.declaration.signatures![0].parameters![0];
        assert.deepEqual(Comment.combineDisplayParts(data?.comment?.summary), "Data");

        const action2 = querySig(project, "action2");
        const callback2 = action2.parameters![0];
        assert.deepEqual(
            Comment.combineDisplayParts(callback2.comment?.summary),
            "Param comment2",
        );

        assert(callback2.type?.type === "reflection");
        const data2 = callback2.type.declaration.signatures![0].parameters![0];
        // Overwritten by the @param on the wrapping signature, so we never
        // had a chance to copy the data's @param to the parameter.
        assert.deepEqual(data2.comment, undefined);
    });

    test("#2693 handles the @abstract tag", () => {
        const project = convert();
        assert(query(project, "Foo.foo").flags.isAbstract);
        assert(!querySig(project, "Foo.foo").flags.isAbstract);
        assert(query(project, "Foo.x").flags.isAbstract);

        assert(query(project, "Bar.foo").flags.isAbstract);
        assert(!querySig(project, "Bar.foo").flags.isAbstract);
        assert(query(project, "Bar.x").flags.isAbstract);
    });

    test("#2698 handles this parameters present in type but not node", () => {
        const project = convert();
        const animator = querySig(project, "animator");
        assert.deepEqual(
            animator.parameters?.map((p) => p.name),
            ["this", "numSpins", "direction"],
        );

        assert.deepEqual(
            animator.parameters!.map((p) => p.defaultValue),
            [undefined, "2", '"counterclockwise"'],
        );
    });

    test("#2700 respects user specified link text when resolving external links", () => {
        const project = convert();

        const abc = query(project, "abc");
        assert(abc.comment);

        const resolvers = app.converter["_externalSymbolResolvers"].slice();
        app.converter.addUnknownSymbolResolver(() => {
            return {
                target: "https://typedoc.org",
                caption: "resolver caption",
            };
        });
        app.converter.resolveLinks(abc);
        app.converter["_externalSymbolResolvers"] = resolvers;

        assert.deepEqual(getLinks(abc), [
            { display: "size user specified", target: "https://typedoc.org" },
            { display: "user specified", target: "https://typedoc.org" },
            { display: "resolver caption", target: "https://typedoc.org" },
        ]);
    });

    test("#2704 implicitly adds symbols tagged with @ignore to intentionallyNotExported list", () => {
        app.options.setValue("validation", {
            notExported: true,
            notDocumented: false,
        });
        const project = convert();
        app.validate(project);
        logger.expectNoOtherMessages();
    });

    test("#2718 uses the comment on the first signature for subsequent signatures", () => {
        const project = convert();
        assert.deepEqual(getSigComment(project, "foo", 0), "First");
        assert.deepEqual(getSigComment(project, "foo", 1), "First");
        assert.deepEqual(getSigComment(project, "foo", 2), "Third");

        assert.deepEqual(getSigComment(project, "Foo.bar", 0), "First");
        assert.deepEqual(getSigComment(project, "Foo.bar", 1), "First");
        assert.deepEqual(getSigComment(project, "Foo.bar", 2), "Third");
    });

    test("#2719 handles @enum where types are declared before the variable", () => {
        const project = convert();
        const tz = query(project, "Timezone");
        assert.deepEqual(tz.kind, ReflectionKind.Enum);

        assert.deepEqual(
            tz.children?.map((c) => c.name),
            ["Africa/Abidjan", "Africa/Accra"],
        );
    });

    test("#2721 handles bigint literals in default values", () => {
        const project = convert();
        assert.deepEqual(query(project, "big").defaultValue, "123n");
        assert.deepEqual(query(project, "neg").defaultValue, "-123n");
    });

    test("#2725 respects symbol IDs when resolving links with user configured resolver", () => {
        app.options.setValue("externalSymbolLinkMappings", {
            typescript: {
                Node: "https://typescriptlang.org",
            },
        });
        const project = convert();
        assert.deepEqual(getLinks(query(project, "node")), [
            { display: "Node", target: "https://typescriptlang.org" },
        ]);
    });

    test("#2755 handles multiple signature when discovering inherited comments", () => {
        const project = convert();
        assert.deepEqual(getSigComment(project, "Test.method", 0), "A");
        assert.deepEqual(getSigComment(project, "Test.method", 1), "B");

        assert.deepEqual(getSigComment(project, "Class.method", 0), "A");
        assert.deepEqual(getSigComment(project, "Class.method", 1), "B");

        assert.deepEqual(getSigComment(project, "Callable", 0), "A");
        assert.deepEqual(getSigComment(project, "Callable", 1), "B");
    });

    test("#2774 gets global symbols in a consistent manner", () => {
        const project = convert(
            "gh2774/gh2774.ts",
            "gh2774/globalAugment.ts",
            "gh2774/moduleAugment.ts",
        );

        const decl = query(project, "gh2774/gh2774.GH2774");
        assert.deepEqual(
            decl.children?.map((c) => c.name),
            ["Extensions"],
        );
    });

    test("#2778 creates modules for declare module blocks", () => {
        const project = convert();
        assert.deepEqual(
            project.children?.map((c) => c.name),
            ["common", "foo/bar1", "foo/bar2"],
        );
        assert.deepEqual(
            project.children!.map((c) => c.kind),
            [
                ReflectionKind.Module,
                ReflectionKind.Module,
                ReflectionKind.Module,
            ],
        );
    });

    test("#2779 handles import type references", () => {
        const project = convert();
        const Bar = query(project, "bar.Nested.Bar");
        const Foo = query(project, "foo.Foo");

        assert(Foo.type?.type === "reference");
        assert.deepEqual(Foo.type.reflection?.getFullName(), Bar.getFullName());
    });

    test("#2792 handles @ts-expect-error on import types by converting to any", () => {
        const project = convert();
        const node = query(project, "TypeNodeType.generated");
        assert.deepEqual(node.type?.toString(), "any");

        const type = query(project, "typeType");
        assert.deepEqual(type.type?.toString(), "any");
    });

    test("#2800 handles @include tags on project", () => {
        const project = convert();
        const includeTag = project.comment?.summary.find(
            (t) => t.kind === "inline-tag",
        );
        assert.deepEqual(includeTag, undefined);

        assert(
            Comment.combineDisplayParts(project.comment?.summary).includes(
                "const bug",
            ),
        );
    });

    test("#2802 preserves @alpha tags on signature types", () => {
        const project = convert();
        const alpha1 = query(project, "AlphaOk");
        assert.deepEqual(Comment.combineDisplayParts(alpha1.comment?.summary), "Docs");
        assert(alpha1.comment?.hasModifier("@alpha"));

        const alpha2 = query(project, "AlphaNoGo");
        assert.deepEqual(Comment.combineDisplayParts(alpha2.comment?.summary), "Docs2");
        assert(alpha2.comment?.hasModifier("@alpha"));

        // Modifiers should not have been cascaded
        assert(alpha2.type?.type === "reflection");
        assert.deepEqual(alpha2.type.declaration.comment, undefined);
    });

    test("#2811 avoids references to references", () => {
        const project = convert();
        const abc = query(project, "abc");
        const rename1 = query(project, "rename1");
        assert(rename1.isReference());
        assert(rename1.getTargetReflection() === abc);

        const rename2 = query(project, "rename2");
        assert(rename2.isReference());
        assert(rename2.getTargetReflection() === abc);
    });

    test("#2817 handles edge cases with lifted type aliases", () => {
        const project = convert();
        assert.deepEqual(reflToTree(project), {
            Ctor: "TypeAlias",
            Edges: {
                "Constructor:constructor": "Constructor",
                getter: "Accessor",
                prop: "Property",
            },
            Edges2: {
                getter: "Accessor",
                prop: "Property",
            },
            NotLifted: "TypeAlias",
        });

        const edges = query(project, "Edges2");
        assert.deepEqual(edges.indexSignatures?.length, 1);
        assert.deepEqual(edges.signatures?.length, 3);

        assert.deepEqual(edges.signatures![0].name, edges.name);
    });

    test("#2820 does not include defaulted type arguments", () => {
        const project = convert();
        const f = querySig(project, "f");

        assert.deepEqual(f.type?.toString(), "Uint8Array");
        assert.deepEqual(f.parameters?.[0].type?.toString(), "Uint8Array");
    });

    test("#2823 avoids including defaulted type arguments", () => {
        const project = convert();

        const sigNames = ["f0", "f1", "f2", "f3", "f4", "f5", "f6", "f7"];
        const sigs = sigNames.map((name) => querySig(project, name));
        const returnTypes = sigs.map((s) => s.type?.toString());
        const paramTypes = sigs.map((s) => s.parameters?.[0].type?.toString());

        const expectedTypes = [
            "T<number, number, boolean>",
            "T<string>",
            "T<number>",
            "T<number, number>",
            "T<number, string>",
            "T<string, string>",
            "T<number, string, string>",
            "T<number, number, string>",
        ];

        assert.deepEqual(returnTypes, expectedTypes);
        assert.deepEqual(paramTypes, expectedTypes);
    });

    test("#2842 handles computed properties with @class", () => {
        const project = convert();
        const hello = query(project, "ComputedClass.hello");

        assert.deepEqual(hello.kind, ReflectionKind.Property);
        assert.deepEqual(hello.type?.toString(), "string");
    });

    test("#2844 treats partially-external symbols as not external", () => {
        app.options.setValue("excludeExternals", true);
        const project = convert();
        const url = query(project, "globalThis.URL");
        assert.deepEqual(
            url.children?.map((c) => c.name),
            ["customMethod"],
        );
    });

    test("#2856 supports deferring export conversion", () => {
        const project = convert();

        assert(!query(project, "A.definedInA").isReference());
        assert(query(project, "A.definedInB").isReference());

        assert(query(project, "B.definedInA").isReference());
        assert(!query(project, "B.definedInB").isReference());
    });

    test("#2876 converts both expando and namespace properties", () => {
        const project = convert();

        assert.deepEqual(reflToTree(project), {
            "Namespace:MyComponent": {
                "Props": {
                    "children": "Property",
                },
                "propTypes": "Variable",
            },
            "Function:MyComponent": "Function",
        });
    });

    test("#2881 converts variables as functions if desired", () => {
        const project = convert();

        assert.deepEqual(reflToTree(project), {
            Callable: "Interface",
            fnByDefault: "Function",
            fnByTag: "Function",
            notFn: "Variable",
        });
    });

    test("#2909 handles array export declarations", () => {
        const project = convert();
        const exp = query(project, "export=");
        // TypeScript 7 gives the type `any[]` to an empty array in a
        // JavaScript file.
        assert.deepEqual(exp.type?.toString(), "any[]");
    });

    test("#2914 does not categorize @class constructor if class is categorized", () => {
        app.options.setValue("categorizeByGroup", false);
        const project = convert();
        const Bug1 = query(project, "Bug1");
        assert.deepEqual(Bug1.children?.map(c => c.name), ["constructor", "x"]);
        assert.deepEqual(Bug1.categories === undefined, true, "Should not have categories");

        assert.deepEqual(project.categories?.length, 2);
        assert.deepEqual(project.categories![0].title, "Bug");
        assert.deepEqual(project.categories![1].title, "Other");
    });

    test("#2914 includes constructor parameters", () => {
        app.options.setValue("categorizeByGroup", false);
        const project = convert();
        const ctor = querySig(project, "Bug2.constructor");
        assert.deepEqual(ctor.parameters?.length, 1);
        assert.deepEqual(ctor.parameters![0].name, "x");
        assert.deepEqual(ctor.parameters![0].type?.toString(), "string");
    });

    test("#2914 converts constructor type parameters as class type parameters", () => {
        const project = convert();
        const Bug3 = query(project, "Bug3");
        assert.deepEqual(Bug3.typeParameters?.length, 1);
        assert.deepEqual(Bug3.typeParameters![0].type?.toString(), "string");
        const ctor = querySig(project, "Bug3.constructor");
        assert.deepEqual(ctor.typeParameters, undefined);
    });

    test("#2914 includes call signatures on the class type", () => {
        const project = convert();
        const Bug4 = query(project, "Bug4");
        assert.deepEqual(Bug4.signatures?.length, 1);
        assert.deepEqual(Bug4.signatures![0].type?.toString(), "U");
    });

    test("#2916 handles @inline on @typedef declared types", () => {
        const project = convert();
        const hello = querySig(project, "hello");
        assert.deepEqual(hello.parameters?.[0].type?.toString(), "{ name: string }");
    });

    test("#2917 stringifies index signatures", () => {
        const project = convert();
        const data = query(project, "Foo.data");
        assert.deepEqual(data.type?.toString(), "{ [key: string]: any }");
        const mixed = query(project, "Foo.mixed");
        assert.deepEqual(mixed.type?.toString(), "{ (): string; a: string; [key: string]: any }");
    });

    test("#2920 handles inlining union types", () => {
        const project = convert();
        const testCase = querySig(project, "test");
        assert.deepEqual(testCase.parameters?.[0].type?.toString(), '"main" | "test"');

        const test2 = query(project, "NotInlined");
        assert.deepEqual(test2.type?.toString(), "InlinedConditional<string>");

        const test3 = query(project, "InlineArray");
        assert.deepEqual(test3.type?.toString(), "string[]");
    });

    test("#2929 handles type parameters on JS classes", () => {
        const project = convert();
        const NumberManager = query(project, "NumberManager");
        assert.deepEqual(NumberManager.typeParameters?.map(t => t.type?.toString()), ["number"]);
        assert.deepEqual(NumberManager.typeParameters?.map(t => t.default?.toString()), ["1"]);

        const EdgeCases = query(project, "EdgeCases");
        assert.deepEqual(EdgeCases.typeParameters?.map(t => t.type?.toString()), ["number", undefined]);
    });

    test("#2932 handles @inline on tuple types", () => {
        const project = convert();
        const sig = querySig(project, "doStuff");
        assert.deepEqual(sig.parameters?.[0].type?.toString(), "[start: number, end: number]");
    });

    test("#2937 resolves symbols before checking if they are excluded/external", () => {
        app.options.setValue("exclude", ["!**/not-excluded.ts"]);
        const project = convert();
        assert.deepEqual(project.children?.map(c => c.name), ["notExcluded"]);
    });

    test("#2949 handles JSDoc wildcard types", () => {
        const project = convert();
        assert.deepEqual(query(project, "Test").type?.toString(), "() => Promise<any>");
    });

    test("#2954 handles Readonly with Record type", () => {
        const project = convert();
        assert.deepEqual(query(project, "InterfaceA.propertyA").type?.toString(), "AliasA");
        assert.deepEqual(query(project, "InterfaceA.propertyB").type?.toString(), "AliasB<string>");
        assert.deepEqual(query(project, "InterfaceA.propertyC").type?.toString(), "AliasC");
    });

    test("#2962 handles type-only exports", () => {
        const project = convert();
        assert.deepEqual(project.children?.map(c => [c.name, ReflectionKind[c.kind]]), [
            ["Class", "Interface"],
            ["Class2", "Interface"],
            ["Func", "TypeAlias"],
            ["Func2", "TypeAlias"],
            ["Var", "TypeAlias"],
            ["Var2", "TypeAlias"],
        ]);

        assert.deepEqual(query(project, "Class").children?.map(c => c.name), ["msg"]);
        assert.deepEqual(query(project, "Func").type?.toString(), "(a: T) => void");
        assert.deepEqual(query(project, "Var").type?.toString(), "123");
    });

    test("#2964 handles ignored instances of wildcard declared modules", () => {
        const project = convert();
        assert.deepEqual(project.children?.map(c => c.name), ["third"]);
    });

    test("#2970 includes comments on type only exports", () => {
        const project = convert();
        assert.deepEqual(project.children?.map(c => [c.name, Comment.combineDisplayParts(c.comment?.summary)]), [
            ["Class", "Comment"],
            ["Func", "Comment"],
            ["Var", "Comment"],
        ]);
    });

    test("#2978 handles parent properties through mapped types", () => {
        const project = convert();
        const prop = query(project, "Child.prop");
        assert.deepEqual(prop.inheritedFrom?.reflection?.getFullName(), "Parent.prop");
        const x = query(project, "InheritsX.x");
        assert.deepEqual(x.inheritedFrom?.reflection?.getFullName(), undefined);
        assert.deepEqual(x.inheritedFrom?.name, "Tricky.x");
    });

    test("#2994 uses TS link resolution in first comment of file", () => {
        const project = convert();
        const link = project.comment?.summary.find(part => part.kind === "inline-tag");
        assert(link?.target instanceof ReflectionSymbolId);
    });

    test("#2999 picks up parent comments from shorthand property assignments", () => {
        const project = convert();
        const opts = query(project, "Options");
        assert(opts.type?.type === "reflection");
        const local = opts.type.declaration.getChildByName("LocalObject");
        assert.deepEqual(Comment.combineDisplayParts(local?.comment?.summary), "A test object with property a.");
    });

    test("#3003 handles @enum on properties within @namespace", () => {
        const project = convert();

        const a = query(project, "ExportedObject.CustomEnum");
        equalKind(a, ReflectionKind.Enum);
        assert.deepEqual(a.children?.map(c => c.name), ["A"]);
        assert.deepEqual(a.children?.map(c => c.type?.toString()), ['"A"']);
        const b = query(project, "ExportedObject.CustomEnum2");
        equalKind(b, ReflectionKind.Enum);
        assert.deepEqual(b.children?.map(c => c.name), ["A", "D"]);
        assert.deepEqual(b.children?.map(c => c.type?.toString()), ['"A"', '"D"']);
    });

    test("#3006 handles documents containing spaces in their names", () => {
        const project = convert();
        assert.deepEqual<unknown>(["two words"], project.documents?.map(doc => doc.name));
        const doc = project.documents?.[0];
        const x = query(project, "x");

        assert(x.comment?.summary[1].kind === "relative-link");
        assert(x.comment.summary[1].target);
        assert(project.files.resolve(x.comment.summary[1].target, project) === doc);
    });

    test("#3009 supports a base path for resolving relative links", () => {
        app.options.setValue("basePath", TYPEDOC_ROOT);
        const project = convert();
        const x = query(project, "x");
        const links = x.comment?.summary.filter(part => part.kind === "relative-link");
        assert.deepEqual(links?.length, 3);
        assert.deepEqual<unknown>(links![0].target, 1);
        assert.deepEqual<unknown>(links![1].target, 1);
        assert.deepEqual<unknown>(links![2].target, 2);
        assert(app.files.resolve(1 as FileId, project) == project);
        assert.deepEqual(
            app.files.resolve(2 as FileId, project),
            NormalizedPathUtils.resolve(normalizePath(TYPEDOC_ROOT), normalizePath("CHANGELOG.md")),
        );
    });

    test("#3012 removes @remarks from inheriting comment", () => {
        const project = convert();
        const nullProto = query(project, "NullProtoObjectSchema");
        assert.deepEqual(nullProto.comment?.blockTags.map(t => t.tag), ["@remarks"]);
        assert.deepEqual(nullProto.comment?.blockTags.map(t => Comment.combineDisplayParts(t.content)), [
            "DictRemarks",
        ]);

        logger.expectMessage("warn: Content in the @remarks block will be overwritten*");
    });

    test("#3017 supports excluding #private fields only", () => {
        app.options.setValue("excludePrivate", false);
        app.options.setValue("excludePrivateClassFields", false);
        let project = convert();
        assert.deepEqual(query(project, "GH3017").children?.map(c => c.name), ["#hashPriv", "priv", "prot", "pub"]);

        app.options.setValue("excludePrivate", false);
        app.options.setValue("excludePrivateClassFields", true);
        project = convert();
        assert.deepEqual(query(project, "GH3017").children?.map(c => c.name), ["priv", "prot", "pub"]);

        app.options.setValue("excludePrivate", true);
        app.options.setValue("excludePrivateClassFields", false);
        project = convert();
        assert.deepEqual(query(project, "GH3017").children?.map(c => c.name), ["prot", "pub"]);

        app.options.setValue("excludePrivate", true);
        app.options.setValue("excludePrivateClassFields", true);
        project = convert();
        assert.deepEqual(query(project, "GH3017").children?.map(c => c.name), ["prot", "pub"]);
    });

    test("#3019 correctly parses accessor types", () => {
        const project = convert();
        assert.deepEqual(query(project, "GH3019.x").type?.toString(), "string");
        assert.deepEqual(query(project, "GH3019.y").type?.toString(), "number");
    });

    test("#3020 permits preserving type annotations", () => {
        app.options.setValue("blockTags", ["@fires"]);
        app.options.setValue("preservedTypeAnnotationTags", ["@fires"]);
        const project = convert();
        const btn = query(project, "ButtonControlElement");

        assert.deepEqual(btn.comment?.blockTags.length, 1);
        assert.deepEqual(btn.comment!.blockTags[0].tag, "@fires");
        assert.deepEqual(btn.comment!.blockTags[0].typeAnnotation, "{CustomEvent<{id: string, source: Element}>}");
    });

    test("#3024 places null and undefined last in unions converted from types", () => {
        const project = convert();
        const method = querySig(project, "GH3024.method");
        assert.deepEqual(method.parameters?.[0].type?.toString(), "string | undefined");

        const method2 = querySig(project, "GH3024.method2");
        assert.deepEqual(method2.parameters?.[0].type?.toString(), "string | null");

        const method3 = querySig(project, "GH3024.method3");
        assert.deepEqual(method3.parameters?.[0].type?.toString(), "string | null | undefined");
    });

    test("#3026 handles @this parameter comments and destructured parameter renames with this parameters", () => {
        const project = convert();
        const sig = querySig(project, "extendedResponse");
        assert.deepEqual(sig.parameters?.map(p => p.name), ["this", "params"]);

        const comments = sig.parameters!.map(p => Comment.combineDisplayParts(p.comment?.summary));
        assert.deepEqual(comments, ["this param", "params"]);

        const types = sig.parameters!.map(p => p.type?.toString());
        assert.deepEqual(types, ["{ x: string }", "{ y: string }"]);
    });

    test("#3031 handles @template type parameters on JS classes", () => {
        app.options.setValue("validation", { notDocumented: true });
        app.options.setValue("requiredToBeDocumented", ["Class", "TypeParameter"]);

        const project = convert();
        app.validate(project);

        logger.expectNoOtherMessages();
    });

    test("#3050 supports alternative inline tag syntax for modifiers when parsing JSDoc comments", () => {
        const project = convert();

        const bar = query(project, "Bar");
        equalKind(bar, ReflectionKind.Interface);
        // This happens twice, once for Foo and once for Bar
        logger.expectMessage("warn: " + i18n.inline_tag_0_not_parsed_as_modifier_tag_1("@interface", "with text"));
        logger.expectMessage("warn: " + i18n.inline_tag_0_not_parsed_as_modifier_tag_1("@interface", "with text"));
    });

    test("#3064 does not produce warnings regarding duplicate comments for declaration merged types/functions", () => {
        const project = convert();

        assert.deepEqual(project.children?.length, 2);
        equalKind(project.children![0], ReflectionKind.TypeAlias);
        equalKind(project.children![1], ReflectionKind.Function);

        assert.deepEqual(Comment.combineDisplayParts(project.children![0].comment?.summary), "A");
        assert.deepEqual(Comment.combineDisplayParts(project.children![1].signatures?.[0].comment?.summary), "B");
    });

    test("#3070 does not warn due to bad comment in declaration file", () => {
        app.options.setValue("excludeExternals", false);
        app.options.setValue("suppressCommentWarningsInDeclarationFiles", true);
        convert();
    });

    test("#3071 correctly handles substitution types", () => {
        const project = convert();
        const m = querySig(project, "m");
        assert.deepEqual(m.type?.toString(), "Content extends object ? Content : Other");
    });

    test("#3111 correctly handles @hidden on a parameter property", () => {
        const project = convert();
        const C = query(project, "C");
        assert.deepEqual(reflToTree(C), {
            "Constructor:constructor": "Constructor",
            y: "Property",
            method: "Method",
        });

        const ctor = querySig(project, "C.constructor");
        assert.deepEqual(ctor.parameters?.map(p => p.name), ["x", "y"]);

        const method = querySig(project, "C.method");
        assert.deepEqual(method.parameters, undefined);
    });
});
