import { afterEach, assert, beforeEach, describe, test } from "ubqtest";
import "./setup.js";
import {
    Comment,
    CommentTag,
    LiteralType,
    Reflection,
    ReflectionKind,
    SignatureReflection,
} from "../lib/models/index.js";
import { filterMap } from "#utils";
import { CommentStyle } from "../lib/utils/options/declaration.js";
import { TestLogger } from "./TestLogger.js";
import { getComment, getSigComment, query, querySig, reflToTree } from "./utils.js";
import { getConverter2App, getConverter2Project } from "./programs.js";

function getLinks(refl: Reflection) {
    assert(refl.comment);
    return filterMap(refl.comment.summary, (p) => {
        if (p.kind === "inline-tag" && p.tag === "@link") {
            if (typeof p.target === "string") {
                return p.target;
            }
            if (p.target instanceof SignatureReflection) {
                return [
                    p.target.getFullName(),
                    p.target.parent.signatures?.indexOf(p.target),
                ];
            }
            if (p.target instanceof Reflection) {
                return [p.target.kind, p.target.getFullName()];
            }
            return [p.target?.qualifiedName];
        }
    });
}

function getLinkTexts(refl: Reflection) {
    assert(refl.comment);
    return filterMap(refl.comment.summary, (p) => {
        if (p.kind === "inline-tag" && p.tag === "@link") {
            return p.text;
        }
    });
}

const app = getConverter2App();

function convert(...entries: [string, ...string[]]) {
    return getConverter2Project(entries, "behavior");
}

describe("Behavior Tests", () => {
    let logger: TestLogger;
    let optionsSnap: { __optionSnapshot: never };

    beforeEach(() => {
        app.logger = logger = new TestLogger();
        optionsSnap = app.options.snapshot();
    });

    afterEach(() => {
        app.options.restore(optionsSnap);
        logger.expectNoOtherMessages();
    });

    test("Handles 'as const' style enums", () => {
        const project = convert("asConstEnum");
        const SomeEnumLike = query(project, "SomeEnumLike");
        assert.deepEqual(SomeEnumLike.kind, ReflectionKind.Variable, "SomeEnumLike");
        const SomeEnumLikeTagged = query(project, "SomeEnumLikeTagged");
        assert.deepEqual(
            SomeEnumLikeTagged.kind,
            ReflectionKind.Enum,
            "SomeEnumLikeTagged",
        );
        const A = query(project, "SomeEnumLikeTagged.a");
        assert.deepEqual(A.type, new LiteralType("a"));
        assert.deepEqual(A.defaultValue, undefined);

        const ManualEnum = query(project, "ManualEnum");
        assert.deepEqual(ManualEnum.kind, ReflectionKind.Enum, "ManualEnum");

        const ManualWithoutHelper = query(project, "ManualEnumHelper");
        assert.deepEqual(
            ManualWithoutHelper.kind,
            ReflectionKind.Enum,
            "ManualEnumHelper",
        );

        const WithoutReadonly = query(project, "WithoutReadonly");
        assert.deepEqual(WithoutReadonly.kind, ReflectionKind.Enum, "WithoutReadonly");

        const SomeEnumLikeNumeric = query(project, "SomeEnumLikeNumeric");
        assert.deepEqual(
            SomeEnumLikeNumeric.kind,
            ReflectionKind.Variable,
            "SomeEnumLikeNumeric",
        );
        const SomeEnumLikeTaggedNumeric = query(
            project,
            "SomeEnumLikeTaggedNumeric",
        );
        assert.deepEqual(
            SomeEnumLikeTaggedNumeric.kind,
            ReflectionKind.Enum,
            "SomeEnumLikeTaggedNumeric",
        );
        const B = query(project, "SomeEnumLikeTaggedNumeric.b");
        assert.deepEqual(B.type, new LiteralType(1));
        assert.deepEqual(B.defaultValue, undefined);

        const ManualEnumNumeric = query(project, "ManualEnumNumeric");
        assert.deepEqual(ManualEnumNumeric.kind, ReflectionKind.Enum, "ManualEnumNumeric");

        const ManualWithoutHelperNumeric = query(
            project,
            "ManualEnumHelperNumeric",
        );
        assert.deepEqual(
            ManualWithoutHelperNumeric.kind,
            ReflectionKind.Enum,
            "ManualEnumHelperNumeric",
        );

        const WithoutReadonlyNumeric = query(project, "WithoutReadonlyNumeric");
        assert.deepEqual(
            WithoutReadonlyNumeric.kind,
            ReflectionKind.Enum,
            "WithoutReadonlyNumeric",
        );

        const WithInvalidTypeUnionMember = query(
            project,
            "WithInvalidTypeUnionMember",
        );
        assert.deepEqual(
            WithInvalidTypeUnionMember.kind,
            ReflectionKind.Variable,
            "WithInvalidTypeUnionMember",
        );

        const WithNumericExpression = query(project, "WithNumericExpression");
        assert.deepEqual(
            WithNumericExpression.kind,
            ReflectionKind.Enum,
            "WithNumericExpression",
        );
    });

    test("Handles non-jsdoc block comments", () => {
        app.options.setValue("commentStyle", CommentStyle.Block);
        const project = convert("blockComment");
        const a = query(project, "a");
        const b = query(project, "b");

        assert.deepEqual(Comment.combineDisplayParts(a.comment?.summary), "jsdoc block");
        assert.deepEqual(
            Comment.combineDisplayParts(b.comment?.summary),
            "block, but not jsdoc",
        );
    });

    test("Handles const variable namespace", () => {
        const project = convert("constNamespace");
        const someNs = query(project, "someNs");
        assert.deepEqual(someNs.kind, ReflectionKind.Namespace);
        assert.deepEqual(Comment.combineDisplayParts(someNs.comment?.summary), "ns doc");

        const a = query(project, "someNs.a");
        assert.deepEqual(Comment.combineDisplayParts(a.comment?.summary), "a doc");

        const b = query(project, "someNs.b");
        assert.deepEqual(
            Comment.combineDisplayParts(b.signatures?.[0].comment?.summary),
            "b doc",
        );
    });

    test("Should allow the user to mark a variable or function as a class with @class", () => {
        const project = convert("classTag");
        logger.expectMessage(
            `warn: BadClass is being converted as a class, but does not have any construct signatures`,
        );

        const CallableClass = query(project, "CallableClass");
        assert.deepEqual(CallableClass.signatures?.length, 2);
        assert.deepEqual(
            CallableClass.signatures!.map((sig) => sig.type?.toString()),
            ["number", "string"],
        );
        assert.deepEqual(
            CallableClass.signatures!.map((sig) => sig.flags.isStatic),
            [true, false],
        );
        assert.deepEqual(
            CallableClass.children?.map((child) => [
                child.name,
                ReflectionKind.singularString(child.kind),
            ]),
            [
                [
                    "constructor",
                    ReflectionKind.singularString(ReflectionKind.Constructor),
                ],
                [
                    "inst",
                    ReflectionKind.singularString(ReflectionKind.Property),
                ],
                [
                    "stat",
                    ReflectionKind.singularString(ReflectionKind.Property),
                ],
                [
                    "method",
                    ReflectionKind.singularString(ReflectionKind.Method),
                ],
            ],
        );

        assert.deepEqual(query(project, "CallableClass.stat").flags.isStatic, true);

        assert.deepEqual(
            ["VariableClass", "VariableClass.stat", "VariableClass.inst"].map(
                (name) => getComment(project, name),
            ),
            ["Variable class", "Stat docs", "Inst docs"],
        );

        assert.deepEqual(
            project.children?.map((c) => c.name),
            ["BadClass", "CallableClass", "VariableClass"],
        );
    });

    test("Handles const type parameters", () => {
        const project = convert("constTypeParam");
        const getNamesExactly = query(project, "getNamesExactly");
        const typeParams = getNamesExactly.signatures?.[0].typeParameters;
        assert.deepEqual(typeParams?.length, 1);
        assert.deepEqual(typeParams![0].flags.isConst, true);
    });

    test("Handles declare global 'modules'", () => {
        const project = convert("declareGlobal");
        assert.deepEqual(
            project.children?.map((c) => c.name),
            ["DeclareGlobal"],
        );
    });

    test("Handles duplicate heritage clauses", () => {
        const project = convert("duplicateHeritageClauses");
        const b = query(project, "B");
        assert.deepEqual(b.extendedTypes?.map(String), ["A"]);

        const c = query(project, "C");
        assert.deepEqual(c.extendedTypes?.map(String), ["A"]);
        assert.deepEqual(c.implementedTypes?.map(String), ["A"]);

        const d = query(project, "D");
        assert.deepEqual(d.extendedTypes?.map(String), [
            'Record<"a", 1>',
            'Record<"b", 1>',
        ]);
    });

    test("Handles @default tags with JSDoc compat turned on", () => {
        const project = convert("defaultTag");
        const foo = query(project, "foo");
        const tags = foo.comment?.blockTags.map((tag) => tag.content);

        assert.deepEqual(tags, [
            [{ kind: "code", text: "```ts\n\n```" }],
            [{ kind: "code", text: "```ts\nfn({})\n```" }],
        ]);

        logger.expectNoOtherMessages();
    });

    test("Handles @default tags with JSDoc compat turned off", () => {
        app.options.setValue("jsDocCompatibility", false);
        const project = convert("defaultTag");
        const foo = query(project, "foo");
        const tags = foo.comment?.blockTags.map((tag) => tag.content);

        assert.deepEqual(tags, [[], [{ kind: "text", text: "fn({})" }]]);

        logger.expectMessage(
            "warn: Encountered an unescaped open brace without an inline tag",
        );
        logger.expectMessage("warn: Unmatched closing brace");
        logger.expectNoOtherMessages();
    });

    test("Handles @defaultValue tags", () => {
        const project = convert("defaultValueTag");
        const foo = query(project, "foo");
        const tags = foo.comment?.blockTags.map((tag) => tag.content);

        assert.deepEqual(tags, [
            [{ kind: "code", text: "```ts\n\n```" }],
            [{ kind: "code", text: "```ts\nfn({})\n```" }],
        ]);

        logger.expectNoOtherMessages();
    });

    test("Handles @example tags with JSDoc compat turned on", () => {
        const project = convert("exampleTags");
        const foo = query(project, "foo");
        const tags = foo.comment?.blockTags.map((tag) => tag.content);
        const names = foo.comment?.blockTags.map((tag) => tag.name);

        assert.deepEqual(tags, [
            [{ kind: "code", text: "```ts\n// JSDoc style\ncodeHere();\n```" }],
            [
                {
                    kind: "code",
                    text: "```ts\n// JSDoc style\ncodeHere();\n```",
                },
            ],
            [
                {
                    kind: "code",
                    text: "```ts\nx.map(() => { return 1; })\n```",
                },
            ],
            [{ kind: "code", text: "```ts\n// TSDoc style\ncodeHere();\n```" }],
            [{ kind: "code", text: "```ts\n// TSDoc style\ncodeHere();\n```" }],
            [{ kind: "code", text: "```ts\noops();\n```" }],
        ]);

        assert.deepEqual(names, [
            undefined,
            "JSDoc specialness",
            "JSDoc with braces",
            undefined,
            "TSDoc name",
            "Bad {@link} name",
        ]);

        logger.expectMessage(
            "warn: The first line of an example tag will be taken literally as the example name, and should only contain text",
        );
        logger.expectNoOtherMessages();
    });

    test("Warns about example tags containing braces when compat options are off", () => {
        app.options.setValue("jsDocCompatibility", false);
        const project = convert("exampleTags");
        const foo = query(project, "foo");
        const tags = foo.comment?.blockTags.map((tag) => tag.content);
        const names = foo.comment?.blockTags.map((tag) => tag.name);

        assert.deepEqual(tags, [
            [{ kind: "text", text: "// JSDoc style\ncodeHere();" }],
            [
                {
                    kind: "text",
                    text: "// JSDoc style\ncodeHere();",
                },
            ],
            [
                {
                    kind: "text",
                    text: "x.map(() => { return 1; })",
                },
            ],
            [{ kind: "code", text: "```ts\n// TSDoc style\ncodeHere();\n```" }],
            [{ kind: "code", text: "```ts\n// TSDoc style\ncodeHere();\n```" }],
            [{ kind: "code", text: "```ts\noops();\n```" }],
        ]);

        assert.deepEqual(names, [
            undefined,
            "<caption>JSDoc specialness</caption>",
            "<caption>JSDoc with braces</caption>",
            undefined,
            "TSDoc name",
            "Bad {@link} name",
        ]);

        logger.expectMessage(
            "warn: Encountered an unescaped open brace without an inline tag",
        );
        logger.expectMessage("warn: Unmatched closing brace");
        logger.expectMessage(
            "warn: The first line of an example tag will be taken literally as the example name, and should only contain text",
        );
        logger.expectNoOtherMessages();
    });

    test("Handles excludeCategories", () => {
        app.options.setValue("excludeCategories", ["A", "Default"]);
        app.options.setValue("defaultCategory", "Default");
        const project = convert("excludeCategories");
        assert.deepEqual(
            project.children?.map((c) => c.name),
            ["c"],
        );
    });

    test("Handles excludeNotDocumentedKinds", () => {
        app.options.setValue("excludeNotDocumented", true);
        app.options.setValue("excludeNotDocumentedKinds", ["Property"]);
        const project = convert("excludeNotDocumentedKinds");
        assert.deepEqual(reflToTree(project), {
            NotDoc: {
                prop: "Property",
            },
            identity: "Function",
        });
    });

    test("Handles comments on export declarations", () => {
        const project = convert("exportComments");
        const abc = query(project, "abc");
        assert.deepEqual(abc.kind, ReflectionKind.Variable);
        assert.deepEqual(Comment.combineDisplayParts(abc.comment?.summary), "abc");

        const abcRef = query(project, "abcRef");
        assert.deepEqual(abcRef.kind, ReflectionKind.Reference);
        assert.deepEqual(
            Comment.combineDisplayParts(abcRef.comment?.summary),
            "export abc",
        );

        const foo = query(project, "foo");
        assert.deepEqual(Comment.combineDisplayParts(foo.comment?.summary), "export foo");
    });

    test("Handles user defined external symbol links", () => {
        app.options.setValue("externalSymbolLinkMappings", {
            global: {
                Promise: "/promise",
            },
            typescript: {
                Promise: "/promise2",
            },
            "@types/markdown-it": {
                "MarkdownIt.Token": "https://markdown-it.github.io/markdown-it/#Token",
                "*": "https://markdown-it.github.io/markdown-it/",
            },
        });
        const project = convert("externalSymbols");
        const p = query(project, "P");
        assert.deepEqual(p.comment?.summary[1], {
            kind: "inline-tag",
            tag: "@link",
            target: "/promise",
            text: "!Promise",
        });

        assert(p.type?.type === "reference");
        assert.deepEqual(p.type.externalUrl, "/promise2");

        const m = query(project, "T");
        assert(m.type?.type === "reference");
        assert.deepEqual(
            m.type.externalUrl,
            "https://markdown-it.github.io/markdown-it/#Token",
        );

        const s = query(project, "Pr");
        assert(s.type?.type === "reference");
        assert.deepEqual(s.type.externalUrl, "https://markdown-it.github.io/markdown-it/");
    });

    test("Handles @group tag", () => {
        const project = convert("groupTag");
        const A = query(project, "A");
        const B = query(project, "B");
        const C = query(project, "C");
        const D = query(project, "D");

        assert.deepEqual(
            project.groups?.map((g) => g.title),
            ["Variables", "A", "B", "With Spaces"],
        );

        assert.deepEqual(
            project.groups!.map((g) => Comment.combineDisplayParts(g.description)),
            ["Variables desc", "A description", "", "With spaces desc"],
        );

        assert.deepEqual(
            project.groups!.map((g) => g.children),
            [[D], [A, B], [B], [C]],
        );
    });

    test("Inherits @group tag if comment is not redefined", () => {
        const project = convert("groupInheritance");
        const cls = query(project, "Cls");
        assert.deepEqual(
            cls.groups?.map((g) => g.title),
            ["Constructors", "Group"],
        );
        assert.deepEqual(
            cls.groups!.map((g) => g.children),
            [[query(project, "Cls.constructor")], [query(project, "Cls.prop")]],
        );
    });

    test("Inherits @category tag if comment is not redefined", () => {
        app.options.setValue("categorizeByGroup", false);
        const project = convert("categoryInheritance");
        const cls = query(project, "Cls");
        assert.deepEqual(
            cls.categories?.map((g) => g.title),
            ["Cat", "Other"],
        );
        assert.deepEqual(
            cls.categories!.map((g) => Comment.combineDisplayParts(g.description)),
            ["Cat desc", ""],
        );
        assert.deepEqual(
            cls.categories!.map((g) => g.children),
            [[query(project, "Cls.prop")], [query(project, "Cls.constructor")]],
        );
    });

    test("Handles hidden accessors", () => {
        const project = convert("hiddenAccessor");
        const testCase = query(project, "Test");
        assert.deepEqual(
            testCase.children?.map((c) => c.name),
            ["constructor", "auto", "x", "y"],
        );
    });

    test("Handles @hideconstructor", () => {
        const project = convert("hideconstructor");

        assert(!project.getChildByName("StaticOnly.constructor"));
        assert(!!project.getChildByName("StaticOnly.notHidden"));
        assert(!project.getChildByName("IgnoredCtor.constructor"));
    });

    test("Handles simple @inheritDoc cases", () => {
        const project = convert("inheritDocBasic");
        const target = query(project, "InterfaceTarget");
        const comment = new Comment(
            [{ kind: "text", text: "Summary" }],
            [new CommentTag("@remarks", [{ kind: "text", text: "Remarks" }])],
        );
        assert.deepEqual(target.comment, comment);

        assert.deepEqual(
            Comment.combineDisplayParts(
                target.typeParameters?.[0].comment?.summary,
            ),
            "Type parameter",
        );

        const prop = query(project, "InterfaceTarget.property");
        assert.deepEqual(
            Comment.combineDisplayParts(prop.comment?.summary),
            "Property description",
        );

        const meth = query(project, "InterfaceTarget.someMethod");
        const example = new CommentTag("@example", [
            { kind: "code", text: "```ts\nsomeMethod(123)\n```" },
        ]);
        example.name = `This should still be present`;

        const methodComment = new Comment(
            [{ kind: "text", text: "Method description" }],
            [example],
        );
        assert.deepEqual(meth.signatures?.[0].comment, methodComment);
    });

    test("Handles more complicated @inheritDoc cases", () => {
        const project = convert("inheritDocJsdoc");
        const fooComment = query(project, "Foo").comment;
        const fooMemberComment = query(project, "Foo.member").signatures?.[0]
            .comment;
        const xComment = query(project, "Foo.member").signatures?.[0]
            .parameters?.[0].comment;

        assert(fooComment, "Foo");
        assert(fooMemberComment, "Foo.member");
        assert(xComment, "Foo.member.x");

        for (const name of ["Bar", "Baz"]) {
            assert.deepEqual(query(project, name).comment, fooComment, name);
        }

        for (const name of ["Bar.member", "Baz.member"]) {
            const refl = query(project, name);
            assert.deepEqual(refl.signatures?.length, 1, name);

            assert.deepEqual(
                refl.signatures![0].comment,
                fooMemberComment,
                `${name} signature`,
            );
            assert.deepEqual(
                refl.signatures![0].parameters?.[0].comment,
                xComment,
                `${name} parameter`,
            );
        }
    });

    test("Handles recursive @inheritDoc requests", () => {
        const project = convert("inheritDocRecursive");
        const a = query(project, "A");
        assert.deepEqual(a.comment?.getTag("@inheritDoc")?.name, "B");

        const b = query(project, "B");
        assert.deepEqual(b.comment?.getTag("@inheritDoc")?.name, "C");

        const c = query(project, "C");
        assert.deepEqual(c.comment?.getTag("@inheritDoc")?.name, "A");

        logger.expectMessage(
            "warn: @inheritDoc specifies a circular inheritance chain: B -> C -> A -> B",
        );
    });

    test("Handles @inheritDoc on signatures", () => {
        const project = convert("inheritDocSignature");
        const test1 = query(project, "SigRef.test1");
        assert.deepEqual(test1.signatures?.length, 2);
        assert.deepEqual(
            Comment.combineDisplayParts(test1.signatures![0].comment?.summary),
            "A",
        );
        assert.deepEqual(
            Comment.combineDisplayParts(test1.signatures![1].comment?.summary),
            "B",
        );

        const test2 = query(project, "SigRef.test2");
        assert.deepEqual(
            Comment.combineDisplayParts(test2.signatures?.[0].comment?.summary),
            "C",
        );
    });

    test("Handles @inheritDocs which produce warnings", () => {
        const project = convert("inheritDocWarnings");
        const target1 = query(project, "target1");
        assert.deepEqual(Comment.combineDisplayParts(target1.comment?.summary), "Source");
        assert.deepEqual(
            Comment.combineDisplayParts(
                target1.comment?.getTag("@remarks")?.content,
            ),
            "Remarks",
        );
        logger.expectMessage(
            "warn: Content in the summary section will be overwritten by the @inheritDoc tag in comment at ./src/test/converter2/behavior/inheritDocWarnings.ts:10",
        );

        const target2 = query(project, "target2");
        assert.deepEqual(Comment.combineDisplayParts(target2.comment?.summary), "Source");
        assert.deepEqual(
            Comment.combineDisplayParts(
                target2.comment?.getTag("@remarks")?.content,
            ),
            "Remarks",
        );
        logger.expectMessage(
            "warn: Content in the @remarks block will be overwritten by the @inheritDoc tag in comment at ./src/test/converter2/behavior/inheritDocWarnings.ts:16",
        );

        const target3 = query(project, "target3");
        assert(target3.comment?.getTag("@inheritDoc"));
        logger.expectMessage(
            'warn: Failed to find "doesNotExist" to inherit the comment from in the comment for target3',
        );

        const target4 = query(project, "target4");
        assert(target4.comment?.getTag("@inheritDoc"));
        logger.expectMessage(
            "warn: target4 tried to copy a comment from source2 with @inheritDoc, but the source has no associated comment",
        );

        logger.expectMessage(
            "warn: Declaration reference in @inheritDoc for badParse was not fully parsed and may resolve incorrectly",
        );

        logger.expectNoOtherMessages();
    });

    test("Handles line comments", () => {
        app.options.setValue("commentStyle", CommentStyle.Line);
        const project = convert("lineComment");
        const a = query(project, "a");
        const b = query(project, "b");
        const c = query(project, "c");

        assert.deepEqual(Comment.combineDisplayParts(a.comment?.summary), "docs");
        assert.deepEqual(
            Comment.combineDisplayParts(b.comment?.summary),
            "docs\nwith multiple lines",
        );
        assert.deepEqual(Comment.combineDisplayParts(c.comment?.summary), "");
    });

    test("Handles declaration reference link resolution", () => {
        app.options.setValue("sort", ["source-order"]);
        app.options.setValue("useTsLinkResolution", false);
        const project = convert("linkResolution");
        for (
            const [refl, target] of [
                ["Scoping.abc", "Scoping.abc"],
                ["Scoping.Foo", "Scoping.Foo.abc"],
                ["Scoping.Foo.abc", "Scoping.Foo.abc"],
                ["Scoping.Bar", "Scoping.abc"],
                ["Scoping.Bar.abc", "Scoping.abc"],
            ] as const
        ) {
            assert.deepEqual(
                getLinks(query(project, refl)).map((x) => x[1]),
                [query(project, target).getFullName()],
            );
        }

        const links = getLinks(query(project, "Meanings"));
        assert.deepEqual(links, [
            [ReflectionKind.Enum, "Meanings.A"],
            [ReflectionKind.Namespace, "Meanings.A"],
            [ReflectionKind.Enum, "Meanings.A"],

            [undefined],
            [ReflectionKind.Class, "Meanings.B"],

            [ReflectionKind.Interface, "Meanings.C"],
            [ReflectionKind.TypeAlias, "Meanings.D"],
            ["Meanings.E.E", 0],
            [ReflectionKind.Variable, "Meanings.F"],

            ["Meanings.B.constructor.B", 0],
            ["Meanings.B.constructor.B", 0],
            ["Meanings.B.constructor.B", 1],

            [ReflectionKind.EnumMember, "Meanings.A.A"],
            [undefined],

            ["Meanings.E.E", 0],
            ["Meanings.E.E", 1],

            ["Meanings.B.constructor.B", 0],
            ["Meanings.B.constructor.B", 1],

            ["Meanings.B.__index", undefined],
            [ReflectionKind.Interface, "Meanings.G"],

            ["Meanings.E.E", 1],
            [ReflectionKind.Class, "Meanings.B"],
        ]);

        assert.deepEqual(getLinks(query(project, "URLS")), [
            "https://example.com",
            "ftp://example.com",
        ]);

        assert.deepEqual(
            getLinks(query(project, "Globals.A")).map((x) => x[1]),
            ["URLS", "A", "Globals.A"],
        );

        assert.deepEqual(getLinks(query(project, "Navigation")), [
            [ReflectionKind.Method, "Navigation.Child.foo"],
            [ReflectionKind.Property, "Navigation.Child.foo"],
            [undefined],
        ]);

        const foo = query(project, "Navigation.Child.foo").signatures![0];
        assert.deepEqual(getLinks(foo), [[ReflectionKind.Method, "Navigation.Child.foo"]]);
    });

    test("Handles TypeScript based link resolution", () => {
        app.options.setValue("sort", ["source-order"]);
        const project = convert("linkResolutionTs");
        for (
            const [refl, target] of [
                ["Scoping.abc", "Scoping.abc"],
                ["Scoping.Foo", "Scoping.Foo.abc"],
                ["Scoping.Foo.abc", "Scoping.Foo.abc"],
                ["Scoping.Bar", "Scoping.abc"],
                ["Scoping.Bar.abc", "Scoping.abc"],
            ] as const
        ) {
            assert.deepEqual(
                getLinks(query(project, refl)).map((x) => x[1]),
                [query(project, target).getFullName()],
            );
        }

        const links = getLinks(query(project, "Meanings"));
        assert.deepEqual(links, [
            [ReflectionKind.Namespace, "Meanings"],
            [ReflectionKind.Namespace, "Meanings"],
            [ReflectionKind.Namespace, "Meanings"],

            [ReflectionKind.Enum, "Meanings.A"],
            [ReflectionKind.Class, "Meanings.B"],

            [ReflectionKind.Interface, "Meanings.C"],
            [ReflectionKind.TypeAlias, "Meanings.D"],
            [ReflectionKind.Function, "Meanings.E"],
            [ReflectionKind.Variable, "Meanings.F"],

            [ReflectionKind.Class, "Meanings.B"],
            [ReflectionKind.Class, "Meanings.B"],
            [ReflectionKind.Class, "Meanings.B"],

            [ReflectionKind.EnumMember, "Meanings.A.A"],
            [ReflectionKind.Property, "Meanings.B.prop"],

            [ReflectionKind.Function, "Meanings.E"],
            [ReflectionKind.Function, "Meanings.E"],

            [ReflectionKind.Class, "Meanings.B"],
            [ReflectionKind.Class, "Meanings.B"],

            [ReflectionKind.Class, "Meanings.B"],
            [ReflectionKind.Interface, "Meanings.G"],

            [ReflectionKind.Function, "Meanings.E"],
            [ReflectionKind.Class, "Meanings.B"],
        ]);

        assert.deepEqual(getLinks(query(project, "URLS")), [
            "https://example.com",
            "ftp://example.com",
        ]);

        assert.deepEqual(
            getLinks(query(project, "Globals.A")).map((x) => x[1]),
            ["URLS", "A", "Globals.A"],
        );

        assert.deepEqual(getLinks(query(project, "Navigation")), [
            [ReflectionKind.Namespace, "Navigation"],
            [ReflectionKind.Property, "Navigation.Child.foo"],
            [ReflectionKind.Class, "Navigation.Child"],
        ]);

        const foo = query(project, "Navigation.Child.foo").signatures![0];
        assert.deepEqual(getLinks(foo), [[ReflectionKind.Method, "Navigation.Child.foo"]]);

        const localSymbolRef = query(project, "localSymbolRef");

        assert.deepEqual(getLinks(localSymbolRef), [
            [ReflectionKind.Variable, "A"],
            [ReflectionKind.Variable, "A"],
            [ReflectionKind.Variable, "A"],
        ]);
        assert.deepEqual(getLinkTexts(localSymbolRef), ["A!", "A2!", "AnotherName"]);

        assert.deepEqual(getLinks(query(project, "scoped")), [
            [ReflectionKind.Property, "Meanings.B.prop"],
        ]);
        assert.deepEqual(getLinkTexts(query(project, "scoped")), ["p"]);
    });

    test("Handles links to deeply nested members", () => {
        const project = convert("linkResolution");
        // We detect a link to this deep property, but will warn about it actually linking
        // to GH2808DeeplyNestedLink.prop when rendering.
        assert.deepEqual(getLinks(query(project, "GH2808DeeplyNestedLink")), [
            [
                ReflectionKind.Property,
                "GH2808DeeplyNestedLink.prop.__type.nested.__type.here",
            ],
        ]);
    });

    test("Handles links which do not resolve correctly", () => {
        const project = convert("linkResolutionErrors");
        app.options.setValue("validation", {
            invalidLink: true,
            notDocumented: false,
            notExported: false,
        });

        app.validate(project);
        logger.expectMessage(
            'warn: The comment for abc links to "Map.size" which was resolved but is not included in the documentation. To fix this warning export it or add { "typescript": { "Map.size": "#" }} to the externalSymbolLinkMappings option',
        );
        logger.expectMessage(
            'warn: Failed to resolve link to "DoesNotExist" in comment for abc',
        );
        logger.expectMessage(
            'warn: Failed to resolve link to "@typedoc/foo.DoesNotExist" in comment for abc. You may have wanted "@typedoc/foo!DoesNotExist"',
        );
    });

    test("Handles merged declarations", () => {
        const project = convert("mergedDeclarations");
        const a = query(project, "SingleCommentMultiDeclaration");
        assert.deepEqual(
            Comment.combineDisplayParts(a.comment?.summary),
            "Comment on second declaration",
        );

        const b = query(project, "MultiCommentMultiDeclaration");
        assert.deepEqual(Comment.combineDisplayParts(b.comment?.summary), "Comment 1");

        logger.expectMessage(
            "warn: MultiCommentMultiDeclaration has multiple declarations with a comment. An arbitrary comment will be used",
        );
        logger.expectMessage(
            "info: The comments for MultiCommentMultiDeclaration are declared at*",
        );
    });

    test("Handles named tuple declarations", () => {
        const project = convert("namedTupleMembers");

        assert.deepEqual(
            query(project, "PartiallyNamedTuple").type?.toString(),
            "[name: string, number]",
        );
        assert.deepEqual(
            query(project, "PartiallyNamedTuple2").type?.toString(),
            "[name?: string, number?]",
        );
        assert.deepEqual(
            query(project, "PartiallyNamedTupleRest").type?.toString(),
            "[name?: string, ...number[]]",
        );
        assert.deepEqual(
            query(project, "partiallyNamedTupleRest").type?.toString(),
            "[name?: string, ...number[]]",
        );
    });

    test("Handles overloads", () => {
        const project = convert("overloads");
        const foo = query(project, "foo");
        const fooComments = foo.signatures?.map((sig) => Comment.combineDisplayParts(sig.comment?.summary));
        assert.deepEqual(fooComments, ["No arg comment\n", "No arg comment\n"]);
        assert.deepEqual(foo.comment, undefined);

        assert.deepEqual(
            foo.signatures?.map((s) => s.comment?.label),
            ["NO_ARGS", "WITH_X"],
        );

        const bar = query(project, "bar");
        const barComments = bar.signatures?.map((sig) => Comment.combineDisplayParts(sig.comment?.summary));
        assert.deepEqual(barComments, ["", "Custom comment"]);
        assert.deepEqual(
            Comment.combineDisplayParts(bar.comment?.summary),
            "Implementation comment",
        );

        logger.expectMessage(
            'warn: The label "bad" for badLabel cannot be referenced with a declaration reference. Labels may only contain A-Z, 0-9, and _, and may not start with a number',
        );
        logger.expectNoOtherMessages();
    });

    test("Handles @overload tags", () => {
        const project = convert("overloadTags");
        const printValue = query(project, "printValue");
        assert.deepEqual(printValue.signatures?.length, 2);

        const [first, second] = printValue.signatures!;

        assert.deepEqual(first.parameters?.length, 1);
        assert.deepEqual(
            Comment.combineDisplayParts(first.parameters![0].comment?.summary),
            "first docs",
        );

        assert.deepEqual(second.parameters?.length, 2);
        assert.deepEqual(
            Comment.combineDisplayParts(second.parameters![0].comment?.summary),
            "second docs",
        );
    });

    test("Handles @readonly tag", () => {
        const project = convert("readonlyTag");
        const title = query(project, "Book.title");
        const author = query(project, "Book.author");

        assert(!title.setSignature);
        assert(author.flags.isReadonly);
    });

    test("Removes all children of a reflection when the reflection is removed.", () => {
        const project = convert("removeReflection");
        project.removeReflection(query(project, "foo"));
        project.removeReflection(query(project, "nested"));
        assert.deepEqual(
            Object.values(project.reflections).map((r) => r.name),
            ["typedoc", "Base", "NotHidden", "NotHiddenImpl", "constructor", "NotHiddenImpl"],
        );
    });

    test("Removes heritage clause references to hidden classes.", () => {
        const project = convert("removeReflection");
        const Base = query(project, "Base");
        assert.deepEqual(Base.extendedBy, undefined);
        assert.deepEqual(Base.implementedBy, undefined);

        const NotHidden = query(project, "NotHidden");
        assert.deepEqual(NotHidden.extendedTypes, undefined);
        assert.deepEqual(NotHidden.implementedTypes, undefined);

        const NotHiddenImpl = query(project, "NotHiddenImpl");
        assert.deepEqual(NotHiddenImpl.extendedTypes, undefined);
        assert.deepEqual(NotHiddenImpl.implementedTypes, undefined);
    });

    test("Handles @see tags", () => {
        const project = convert("seeTags");
        const foo = query(project, "foo");
        assert.deepEqual(
            Comment.combineDisplayParts(foo.comment?.getTag("@see")?.content),
            " - Double tag\n - Second tag\n",
        );

        const bar = query(project, "bar");
        assert.deepEqual(
            Comment.combineDisplayParts(bar.comment?.getTag("@see")?.content),
            "Single tag",
        );
    });

    test("Handles type aliases marked with @interface", () => {
        const project = convert("typeAliasInterface");
        const bar = query(project, "Bar");
        assert.deepEqual(bar.kind, ReflectionKind.Interface);
        assert.deepEqual(
            bar.children?.map((c) => c.name),
            ["a", "b"],
        );

        const comments = [bar, bar.children![0], bar.children![1]].map((r) =>
            Comment.combineDisplayParts(r.comment?.summary)
        );

        assert.deepEqual(comments, ["Bar docs", "Bar.a docs", "Foo.b docs"]);
    });

    test("Allows specifying group sort order #2251", () => {
        app.options.setValue("groupOrder", ["B", "Variables", "A"]);
        const project = convert("groupTag");
        assert.deepEqual(
            project.groups?.map((g) => g.title),
            ["B", "Variables", "A", "With Spaces"],
        );
    });

    test("Supports disabling sorting of entry points #2393", () => {
        app.options.setValue("sort", ["alphabetical"]);
        const project = convert("blockComment", "asConstEnum");
        assert.deepEqual(
            project.children?.map((c) => c.name),
            ["asConstEnum", "blockComment"],
        );

        app.options.setValue("sortEntryPoints", false);
        const project2 = convert("blockComment", "asConstEnum");
        assert.deepEqual(
            project2.children?.map((c) => c.name),
            ["blockComment", "asConstEnum"],
        );
    });

    test("Respects resolution-mode when resolving types", () => {
        app.options.setValue("excludeExternals", false);
        const MergedType = query(convert("resolutionMode"), "MergedType");
        assert.deepEqual(
            MergedType.children?.map((child) => child.name),
            ["cjs", "esm"],
        );
    });

    test("Special cases some `this` type occurrences", () => {
        const project = convert("thisType");
        assert.deepEqual(query(project, "ThisClass.prop").type?.toString(), "ThisClass"); // Not special cased
        assert.deepEqual(
            querySig(project, "ThisClass.returnThisImplicit").type?.toString(),
            "ThisClass",
        ); // Not special cased

        assert.deepEqual(
            querySig(project, "ThisClass.returnThis").type?.toString(),
            "this",
        );
        assert.deepEqual(
            querySig(
                project,
                "ThisClass.paramThis",
            ).parameters?.[0].type?.toString(),
            "this",
        );
    });

    test("Handles renaming of destructured parameters via @param tag name inference", () => {
        const project = convert("destructuredParamRenames");

        const params = (name: string) => querySig(project, name).parameters?.map((p) => p.name);

        assert.deepEqual(params("singleParam"), ["params"]);

        assert.deepEqual(params("extraParam"), ["params", "extraParameter"]);

        assert.deepEqual(params("extraParamComment"), ["params"]);

        assert.deepEqual(params("multiParam"), ["params", "params2", "__namedParameters"]);

        logger.expectMessage(
            'warn: The signature extraParamComment has an @param with name "fakeParameter", which was not used',
        );
        logger.expectNoOtherMessages();
    });

    test("Should not warn about recursive types", () => {
        const project = convert("refusingToRecurse");
        const schemaTypeBased = query(project, "schemaTypeBased");
        assert.deepEqual(
            schemaTypeBased.type?.toString(),
            "{} & { x: ({ y?: string } & { z: string })[] }",
        );
        assert.deepEqual(
            querySig(project, "Map.getFilter").type?.toString(),
            "void | ExpressionSpecification",
        );

        logger.expectNoMessage("debug: Refusing to recurse*");
    });

    test("Handles NoInfer intrinsic type", () => {
        const project = convert("noInfer");
        const sig = querySig(project, "createStreetLight");
        assert.deepEqual(sig.parameters?.length, 2);
        assert.deepEqual(sig.parameters![0].type?.toString(), "C[]");
        assert.deepEqual(sig.parameters![1].type?.toString(), "NoInfer<C>");
    });

    test("Handles inferred predicate functions from TS 5.5", () => {
        const project = convert("inferredPredicates");
        const sig = querySig(project, "isNumber");
        assert.deepEqual(sig.type?.toString(), "x is number");
        const sig2 = querySig(project, "isNonNullish");
        assert.deepEqual(sig2.type?.toString(), "x is NonNullable<T>");
    });

    test("Cascades specified modifier tags to child reflections, #2056", () => {
        const project = convert("cascadedModifiers");

        const mods = (s: string) => query(project, s).comment?.modifierTags;
        const sigMods = (s: string) => querySig(project, s).comment?.modifierTags;

        assert.deepEqual(mods("BetaStuff"), new Set(["@beta"]));
        assert.deepEqual(mods("BetaStuff.AlsoBeta"), new Set(["@beta"]));
        assert.deepEqual(mods("BetaStuff.AlsoBeta.betaFish"), new Set());
        assert.deepEqual(mods("BetaStuff.AlsoBeta.alphaFish"), new Set());

        assert.deepEqual(sigMods("BetaStuff.AlsoBeta.betaFish"), new Set(["@beta"]));
        assert.deepEqual(sigMods("BetaStuff.AlsoBeta.alphaFish"), new Set(["@alpha"]));

        logger.expectMessage(
            "warn: The modifier tag @alpha is mutually exclusive with @beta in the comment for mutuallyExclusive",
        );
    });

    test("Handles the @inline tag on type nodes", () => {
        const project = convert("inlineTag");

        const foo = querySig(project, "foo");
        assert.deepEqual(
            foo.parameters?.map((p) => p.type?.toString()),
            ["{ inlined: true }"],
        );
        assert.deepEqual(foo.type?.toString(), "{ imag: number; real: number }");

        const genericInline = querySig(project, "genericInline");
        assert.deepEqual(genericInline.type?.toString(), "{ imag: T; real: T }");

        const bar = querySig(project, "bar");
        assert.deepEqual(
            bar.parameters?.map((p) => p.type?.toString()),
            ["Record<string, { inlined: true }>"],
        );
    });

    test("Handles the @inline tag on types", () => {
        const project = convert("inlineTag");

        const foo = querySig(project, "Class.foo");
        assert.deepEqual(
            foo.parameters?.map((p) => p.type?.toString()),
            ["{ inlined: true }"],
        );
        assert.deepEqual(foo.type?.toString(), "{ imag: number; real: number }");

        const bar = querySig(project, "Class.bar");
        assert.deepEqual(
            bar.parameters?.map((p) => p.type?.toString()),
            ["Record<string, { inlined: true }>"],
        );
    });

    test("Handles the @preventInline tag preventing @inline from taking effect", () => {
        const project = convert("inlineTag");

        const bar2 = querySig(project, "bar2");
        assert.deepEqual(
            bar2.parameters?.map((p) => p.type?.toString()),
            ["Record<string, Foo>"],
        );

        const baz = querySig(project, "Class.baz");
        assert.deepEqual(
            baz.parameters?.map((p) => p.type?.toString()),
            ["Foo"],
        );
        assert.deepEqual(baz.type?.toString(), "Complex<number>");
    });

    test("Handles the @inlineType tag to inline a requested type", () => {
        const project = convert("inlineTag");

        const selectiveInline = querySig(project, "selectiveInline");
        assert.deepEqual(
            selectiveInline.parameters?.map((p) => p.type?.toString()),
            ["{ inlined: false }"],
        );
    });

    test("Handles the @useDeclaredType tag on types", () => {
        const project = convert("useDeclaredTypeTag");
        const data = query(project, "Data");
        assert.deepEqual(data.type?.toString(), "{ abc: number }[]");
    });

    test("Handles highlighted properties on parameter references - type alias", () => {
        const project = convert("highlightedProperties");

        // Exported case
        const fn1 = querySig(project, "fn1");
        assert.deepEqual(fn1.parameters?.length, 1);

        const param = fn1.parameters![0];
        assert(param.type?.type === "reference");
        assert.deepEqual(param.type.highlightedProperties?.size, 1);
        assert.deepEqual(
            Comment.combineDisplayParts(
                param.type.highlightedProperties!.get("a"),
            ),
            "Highlighted prop",
        );

        logger.expectMessage(
            'warn: The signature fn1 has an @param with name "options.c", which was not used',
        );

        // Not exported case
        const fn2 = querySig(project, "fn2");
        assert.deepEqual(fn2.parameters?.length, 1);

        const param2 = fn2.parameters![0];
        assert(param2.type?.type === "reference");
        assert.deepEqual(param2.type.highlightedProperties?.size, 2);
        assert.deepEqual(
            Comment.combineDisplayParts(
                param2.type.highlightedProperties!.get("a"),
            ),
            "Highlighted prop",
        );
        assert.deepEqual(
            Comment.combineDisplayParts(
                param2.type.highlightedProperties!.get("c"),
            ),
            "does not exist",
        );

        // Interface case
        const fn3 = querySig(project, "fn3");
        assert.deepEqual(fn3.parameters?.length, 1);

        const param3 = fn3.parameters![0];
        assert(param3.type?.type === "reference");
        assert.deepEqual(param3.type.highlightedProperties?.size, 1);
        assert.deepEqual(
            Comment.combineDisplayParts(
                param2.type.highlightedProperties!.get("a"),
            ),
            "Highlighted prop",
        );

        logger.expectMessage(
            'warn: The signature fn3 has an @param with name "options.c", which was not used',
        );
    });

    test("@includeCode handles regions", () => {
        const project = convert("includeTag/includeTag");
        const code = getComment(project, "region");
        assert.deepEqual(code, "\n\n```ts\nexport const a = 123;\n```");
    });

    test("@includeCode handles line numbers", () => {
        const project = convert("includeTag/includeTag");
        const code = getComment(project, "line");
        assert.deepEqual(code, "\n\n```ts\nexport const a = 123;\n```");
    });

    test("@includeCode strips indentation of included block", () => {
        const project = convert("includeTag/includeTagDedent");
        const comment = getSigComment(project, "buildString");
        assert.deepEqual(
            comment,
            '\n\n```ts\nequal(buildString(3), "123");\nequal(buildString(7), "1234567");\n```',
        );
    });

    test("@includeCode supports including multiple regions", () => {
        const project = convert("includeTag/includeTagMultipleRegions");
        const comment = getSigComment(project, "buildString");
        assert.deepEqual(
            comment,
            '\n\n```ts\nequal(buildString(3), "123");\nequal(buildString(7), "1234567");\n```',
        );
    });

    test("@include handles line numbers", () => {
        const project = convert("includeTag/includeTag");
        const code = getComment(project, "lineText");
        assert.deepEqual(code, "Line 3");
    });

    test("@include handles full files", () => {
        const project = convert("includeTag/includeTag");
        const code = getComment(project, "fullFile");
        assert.deepEqual(code, "Unknown extension doesn't support regions");
    });

    test("@include works within documents", () => {
        const project = convert("includeTag/includeTag");
        const doc = project.getChildByName(["includeInDoc"]);
        assert(doc?.isDocument());
        assert.deepEqual(
            Comment.combineDisplayParts(doc.content),
            "\n\n```md\n{@includeCode includeInDoc.md}\n```",
        );
    });

    test("@includeCode warns about missing regions", () => {
        convert("includeTag/missingRegion");

        logger.expectMessage(
            "error: @includeCode *noRegion* the region was not found in the file.",
        );

        logger.expectMessage(
            "error: @includeCode *missingStart* the region opening comment was not found in the file.",
        );

        logger.expectMessage(
            "error: @includeCode *missingEnd* the region closing comment was not found in the file.",
        );
    });

    test("@includeCode warns about duplicate regions", () => {
        convert("includeTag/duplicateRegion");

        logger.expectMessage(
            "error: @includeCode *dupStart* the region opening comment was found multiple times in the file.",
        );

        logger.expectMessage(
            "error: @includeCode *dupEnd* the region closing comment was found multiple times in the file.",
        );

        logger.expectMessage(
            "error: @includeCode *#dup* the region was found multiple times in the file.",
        );
    });

    test("@includeCode warns about invalid line ranges", () => {
        convert("includeTag/invalidLineRanges");

        logger.expectMessage(
            'error: @includeCode *:100-200" * the file only has*',
        );

        logger.expectMessage(
            'error: @includeCode *:200-100" * an invalid range was specified.',
        );

        logger.expectMessage('error: @includeCode *:300" * the file only has*');
    });

    test("@includeCode warns about empty region", () => {
        convert("includeTag/emptyRegion");

        logger.expectMessage("warn: @includeCode *found but it is empty*");
    });

    test("@includeCode warns about unsupported region", () => {
        convert("includeTag/unsupportedExtension");

        logger.expectMessage(
            "error: @includeCode * regions are not supported for this file extension.",
        );
    });

    test("@includeCode warns about invalid file references", () => {
        convert("includeTag/invalidInclude");

        logger.expectMessage(
            "error: @includeCode *doesNotExist.txt* does not exist or is not a file.",
        );
    });

    test("@include warns about circular references", () => {
        convert("includeTag/circularInclude");

        logger.expectMessage(
            "error: @include *#circular* resulted in a circular include:*",
        );
    });

    test("#2875 discovers readme files directly adjacent to the package.json file", () => {
        const project = convert("asConstEnum");
        // Previously, would find TypeDoc's root readme
        assert.deepEqual(project.readme, undefined);
    });

    test("Supports @document tags", () => {
        const project = convert("documents/docs");

        assert.deepEqual(reflToTree(project), {
            hasDocs: "Variable",
        });

        assert.deepEqual(project.documents?.length, 1);

        assert.deepEqual<unknown>(project.documents![0].content, [
            { kind: "text", text: "Link to [project](" },
            { kind: "relative-link", target: 1, targetAnchor: undefined, text: "./docs.ts" },
            { kind: "text", text: ")" },
        ]);

        assert.deepEqual<unknown>(project.readme, [
            { kind: "text", text: "Doc projects readme: [docs](" },
            { kind: "relative-link", target: 2, targetAnchor: undefined, text: "./doc.md" },
            { kind: "text", text: ")" },
        ]);
    });

    test("Supports the @sortStrategy tag #2965", () => {
        const project = convert("sortStrategyTag");

        const getOrder = (name: string) => query(project, name).children?.map(c => c.name);

        assert.deepEqual(getOrder("A"), ["b", "c", "a"]);
        assert.deepEqual(getOrder("B"), ["a", "b", "c"]);
        assert.deepEqual(getOrder("C"), ["b", "c", "a"]);

        const getGroupOrders = (name: string) =>
            query(project, name).groups?.map(g => [g.title, g.children.map(c => c.name)]);

        assert.deepEqual(getGroupOrders("A"), [
            ["Variables", ["b", "a"]],
            ["Functions", ["c"]],
        ]);

        assert.deepEqual(getGroupOrders("B"), [
            ["Variables", ["a", "b"]],
            ["Functions", ["c"]],
        ]);

        assert.deepEqual(getGroupOrders("C"), [
            ["Variables", ["b", "c"]],
            ["Functions", ["a"]],
        ]);

        const getCategoryOrders = (name: string) =>
            query(project, name).categories?.map(g => [g.title, g.children.map(c => c.name)]);

        assert.deepEqual(getCategoryOrders("D"), [
            ["Cat", ["b", "a", "c"]],
        ]);

        logger.expectMessage(
            `warn: Comment for E specifies @sortStrategy with "invalid", which is an invalid sort strategy*`,
        );
        logger.expectMessage(
            `warn: Comment for E specifies @sortStrategy with "invalid2", which is an invalid sort strategy*`,
        );
    });

    test("Sorts custom group and category titles with localeCompare", () => {
        app.options.setValue("categorizeByGroup", false);
        const project = convert("localeSortGroupCategory");

        // Custom @group/@category titles are user facing strings, so they are
        // ordered with localeCompare to stay consistent with the alphabetical
        // reflection sort in sort.ts (see #2684). A raw code point comparison
        // would place every uppercase letter before every lowercase one.
        assert.deepEqual(
            project.groups?.map((g) => g.title),
            ["components", "Helpers", "Utilities"],
        );
        assert.deepEqual(
            project.categories?.map((c) => c.title),
            ["Adapters", "sensors", "Tools"],
        );
    });

    test("Handles different type parameter comments on class/constructor", () => {
        const project = convert("ctorTypeParam");

        const ctor = query(project, "Generic.constructor");
        assert.deepEqual(ctor.signatures?.length, 2);

        // @template on the class gets saved to class type parameters
        assert.deepEqual(
            Comment.combineDisplayParts(query(project, "Generic").typeParameters?.[0].comment?.summary),
            "class docs",
        );
        // Custom @template tag for this constructor
        assert.deepEqual(
            Comment.combineDisplayParts(ctor.signatures![0].typeParameters?.[0].comment?.summary),
            "ctor docs",
        );
        // Inherits description from class's @template
        assert.deepEqual(
            Comment.combineDisplayParts(ctor.signatures![1].typeParameters?.[0].comment?.summary),
            "class docs",
        );
    });

    test("Supports the @reexport tag", () => {
        const project = convert("reexport");

        logger.expectMessage("warn: Failed to convert BadAlias as a re-export because it is not direct reference.");

        assert.deepEqual(reflToTree(project), {
            Math: {
                BadAlias: "TypeAlias",
                IsInt: "TypeAlias",
                Vec: {
                    "Constructor:constructor": "Constructor",
                    mag: "Method",
                },
                makeVec: "Function",
            },
        });

        const bad = query(project, "Math.BadAlias");
        assert.deepEqual(bad.comment?.modifierTags, new Set(["@reexport"]));
    });
});
