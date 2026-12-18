import { afterEach, assert, describe, test } from "ubqtest";
import "./setup.js";
import { ts } from "#node-utils";
import type { CommentParserConfig } from "../lib/converter/comments/index.js";

import { lexBlockComment } from "../lib/converter/comments/blockLexer.js";
import { lexLineComments } from "../lib/converter/comments/lineLexer.js";
import { type Token, TokenSyntaxKind } from "../lib/converter/comments/lexer.js";
import { parseComment, parseCommentString } from "../lib/converter/comments/parser.js";
import { lexCommentString } from "../lib/converter/comments/rawLexer.js";
import { Comment, type CommentDisplayPart, CommentTag } from "../lib/models/index.js";
import { TestLogger } from "./TestLogger.js";
import { extractTagName } from "../lib/converter/comments/tagName.js";
import { type FileId, FileRegistry } from "../lib/models/FileRegistry.js";
import { dedent, MinimalSourceFile, type NormalizedPath } from "#utils";

const neverCalled = () => {
    throw new Error("Should not be called");
};

describe("Block Comment Lexer", () => {
    function lex(text: string): Token[] {
        return Array.from(lexBlockComment(text));
    }
    function lexNoPos(text: string): Omit<Token, "pos">[] {
        return Array.from(lexBlockComment(text), (t) => {
            const { pos: _, ...noPos } = t;
            return noPos;
        });
    }

    test("Should handle an empty comment", () => {
        const tokens = lex("/**/");
        assert.deepEqual(tokens, []);

        const tokens2 = lex("/***/");
        assert.deepEqual(tokens2, []);

        const tokens3 = lex("/**  */");
        assert.deepEqual(tokens3, []);
    });

    test("Should handle a trivial comment", () => {
        const tokens = lex("/** Comment */");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Comment", pos: 4 },
        ]);
    });

    test("Should handle a multiline comment without stars", () => {
        const tokens = lex("/* Comment\nNext line */");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Comment", pos: 3 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 10 },
            { kind: TokenSyntaxKind.Text, text: "Next line", pos: 11 },
        ]);
    });

    test("Should handle a multiline comment with stars", () => {
        const tokens = lex("/*\n * Comment\n * Next line */");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Comment", pos: 6 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 13 },
            { kind: TokenSyntaxKind.Text, text: "Next line", pos: 17 },
        ]);
    });

    test("Should handle an indented comment with stars", () => {
        const tokens = lex(`/**
            * Text
            */`);

        assert.deepEqual(tokens, [{ kind: TokenSyntaxKind.Text, text: "Text", pos: 18 }]);
    });

    test("Should handle an indented comment without stars", () => {
        const tokens = lex(`/*
            Text
            */`);

        assert.deepEqual(tokens, [{ kind: TokenSyntaxKind.Text, text: "Text", pos: 15 }]);
    });

    test("Should handle a list within a comment without stars", () => {
        const tokens = lex(
            dedent(`
            /*
             Comment start
              * This is a list item
            */
        `),
        );

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Comment start", pos: 4 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 17 },
            {
                kind: TokenSyntaxKind.Text,
                text: " * This is a list item",
                pos: 19,
            },
        ]);
    });

    test("Should handle higher detected indentation than the rest of the comment", () => {
        const tokens = lex(
            dedent(`
        /*
             A
        B
            */
        `),
        );

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "A", pos: 8 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 9 },
            { kind: TokenSyntaxKind.Text, text: "B", pos: 10 },
        ]);
    });

    test("Should handle a comment with stars missing a space", () => {
        const tokens = lex(
            dedent(`
            /*
             * A
             *B
             */
            `),
        );

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "A", pos: 6 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 7 },
            { kind: TokenSyntaxKind.Text, text: "B", pos: 10 },
        ]);
    });

    test("Should handle braces", () => {
        const tokens = lex("/* {} */");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.OpenBrace, text: "{", pos: 3 },
            { kind: TokenSyntaxKind.CloseBrace, text: "}", pos: 4 },
        ]);
    });

    test("Should handle escaping braces", () => {
        const tokens = lex("/* \\{\\} */");

        assert.deepEqual(tokens, [{ kind: TokenSyntaxKind.Text, text: "{}", pos: 3 }]);
    });

    test("Should allow escaping slashes", () => {
        const tokens = lex("/* Text *\\/ */");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Text */", pos: 3 },
        ]);
    });

    test("Should allow escaping slashes in code blocks", () => {
        const tokens = lex(
            dedent(`
            /**
             * \`\`\`ts
             * /* inner block comment *\\/
             * \`\`\`
             */
            `),
        );

        assert.deepEqual(tokens, [
            {
                kind: TokenSyntaxKind.Code,
                text: "```ts\n/* inner block comment */\n```",
                pos: 7,
            },
        ]);
    });

    test("Should pass through unknown escapes", () => {
        const tokens = lex("/* \\\\ \\n */");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "\\\\ \\n", pos: 3 },
        ]);
    });

    test("Should recognize tags", () => {
        const tokens = lex("/* @tag @a @abc234 @abc-234 */");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Tag, text: "@tag", pos: 3 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 7 },
            { kind: TokenSyntaxKind.Tag, text: "@a", pos: 8 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 10 },
            { kind: TokenSyntaxKind.Tag, text: "@abc234", pos: 11 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 18 },
            { kind: TokenSyntaxKind.Tag, text: "@abc-234", pos: 19 },
        ]);
    });

    test("Should not indiscriminately create tags", () => {
        const tokens = lex("/* @123 @@ @ */");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "@123 @@ @", pos: 3 },
        ]);
    });

    test("Should allow escaping @ to prevent a tag creation", () => {
        const tokens = lex("/* not a \\@tag */");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "not a @tag", pos: 3 },
        ]);
    });

    test("Should not mistake an email for a modifier tag", () => {
        const tokens = lex("/* test@example.com */");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test@example.com", pos: 3 },
        ]);
    });

    test("Should not mistake a scoped package for a tag", () => {
        const tokens = lex("/* @typescript-eslint/parser @jest/globals */");
        assert.deepEqual(tokens, [
            {
                kind: TokenSyntaxKind.Text,
                text: "@typescript-eslint/parser @jest/globals",
                pos: 3,
            },
        ]);
    });

    test("Should allow escaping @ in an email", () => {
        const tokens = lex("/* test\\@example.com */");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test@example.com", pos: 3 },
        ]);
    });

    test("Should allow inline code", () => {
        const tokens = lex("/* test `code` after */");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test ", pos: 3 },
            { kind: TokenSyntaxKind.Code, text: "`code`", pos: 8 },
            { kind: TokenSyntaxKind.Text, text: " after", pos: 14 },
        ]);
    });

    test("Should allow inline code with multiple ticks", () => {
        const tokens = lex("/* test ```not ```` closed``` after */");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test ", pos: 3 },
            {
                kind: TokenSyntaxKind.Code,
                text: "```not ```` closed```",
                pos: 8,
            },
            { kind: TokenSyntaxKind.Text, text: " after", pos: 29 },
        ]);
    });

    test("Should allow escaping ticks", () => {
        const tokens = lex("/* test `\\`` after */");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test ", pos: 3 },
            { kind: TokenSyntaxKind.Code, text: "`\\``", pos: 8 },
            { kind: TokenSyntaxKind.Text, text: " after", pos: 12 },
        ]);
    });

    test("Should handle stars within code", () => {
        const tokens = lex(
            dedent(`
            /**
             * \`\`\`ts
             *   test()
             * \`\`\`
             */`),
        );

        assert.deepEqual(tokens, [
            {
                kind: TokenSyntaxKind.Code,
                text: "```ts\n  test()\n```",
                pos: 7,
            },
        ]);
    });

    test("Should indent code without stars", () => {
        const tokens = lex(
            dedent(`
            /**
            \`\`\`ts
              test()
            \`\`\`
            */`),
        );

        assert.deepEqual(tokens, [
            {
                kind: TokenSyntaxKind.Code,
                text: "```ts\n  test()\n```",
                pos: 4,
            },
        ]);
    });

    test("Should treat unclosed inline code as text", () => {
        const tokens = lex("/* text ` still text */");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "text ` still text", pos: 3 },
        ]);
    });

    test("Should treat unclosed code blocks as code", () => {
        const tokens = lex(
            dedent(`
                /*
                 * Text
                 * \`\`\`ts
                 * foo();
                 */`),
        );
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Text", pos: 6 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 10 },
            { kind: TokenSyntaxKind.Code, text: "```ts\nfoo();", pos: 14 },
        ]);
    });

    test("Should handle tags after unclosed code", () => {
        const tokens = lex(
            dedent(`
                /*
                 * Text
                 * code? \`\` fake
                 * @blockTag text
                 */`),
        );
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Text", pos: 6 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 10 },
            { kind: TokenSyntaxKind.Text, text: "code? `` fake", pos: 14 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 27 },
            { kind: TokenSyntaxKind.Tag, text: "@blockTag", pos: 31 },
            { kind: TokenSyntaxKind.Text, text: " text", pos: 40 },
        ]);
    });

    test("Should handle text on the first line of a comment", () => {
        let tokens = lex(
            dedent(`
                /* Text
                 * Text2
                 */`),
        );
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Text", pos: 3 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 7 },
            { kind: TokenSyntaxKind.Text, text: "Text2", pos: 11 },
        ]);

        tokens = lex(
            dedent(`
                /** Text
                 * Text2
                 */`),
        );
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Text", pos: 4 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 8 },
            { kind: TokenSyntaxKind.Text, text: "Text2", pos: 12 },
        ]);
    });

    test("Should handle a full comment", () => {
        const tokens = lex(
            dedent(`
            /**
             * This is a summary.
             *
             * @remarks
             * Detailed text here with a {@link Inline | inline link}
             *
             * @alpha @beta
             */`),
        );

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "This is a summary.", pos: 7 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 25 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 28 },
            { kind: TokenSyntaxKind.Tag, text: "@remarks", pos: 32 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 40 },
            {
                kind: TokenSyntaxKind.Text,
                text: "Detailed text here with a ",
                pos: 44,
            },
            { kind: TokenSyntaxKind.OpenBrace, text: "{", pos: 70 },
            { kind: TokenSyntaxKind.Tag, text: "@link", pos: 71 },
            {
                kind: TokenSyntaxKind.Text,
                text: " Inline | inline link",
                pos: 76,
            },
            { kind: TokenSyntaxKind.CloseBrace, text: "}", pos: 97 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 98 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 101 },
            { kind: TokenSyntaxKind.Tag, text: "@alpha", pos: 105 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 111 },
            { kind: TokenSyntaxKind.Tag, text: "@beta", pos: 112 },
        ]);
    });

    test("Should handle starred comments without an end tag in code", () => {
        const tokens = lex(
            dedent(`
            /**
             *Text
             *\`\`\`
             *Text
             */`),
        );

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Text", pos: 6 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 10 },
            { kind: TokenSyntaxKind.Code, text: "```\nText", pos: 13 },
        ]);
    });

    test("Should handle type annotations after tags at the start of a line", () => {
        const tokens = lex(
            dedent(`
            /**
             * @param {string} foo
             */`),
        );

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Tag, text: "@param", pos: 7 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 13 },
            { kind: TokenSyntaxKind.TypeAnnotation, text: "{string}", pos: 14 },
            { kind: TokenSyntaxKind.Text, text: " foo", pos: 22 },
        ]);
    });

    test("Should handle type annotations containing string literals", () => {
        const tokens = lex(
            dedent(`
            /**
             * @param {"{{}}"}
             * @param {\`\${"{}"}\`}
             * @param {"text\\"more {}"}
             * @param {'{'}
             * EOF
             */`),
        );

        const expectedAnnotations = [
            '{"{{}}"}',
            '{`${"{}"}`}',
            '{"text\\"more {}"}',
            "{'{'}",
        ];

        const expectedTokens = expectedAnnotations.flatMap((text) => [
            { kind: TokenSyntaxKind.Tag, text: "@param" },
            { kind: TokenSyntaxKind.Text, text: " " },
            { kind: TokenSyntaxKind.TypeAnnotation, text },
            { kind: TokenSyntaxKind.NewLine, text: "\n" },
        ]);
        expectedTokens.push({ kind: TokenSyntaxKind.Text, text: "EOF" });

        assert.deepEqual(
            tokens.map((tok) => ({ kind: tok.kind, text: tok.text })),
            expectedTokens,
        );
    });

    test("Should handle type annotations with object literals", () => {
        const tokens = lex(
            dedent(`
            /**
             * @param {{ a: string }}
             * @param {{ a: string; b: { c: { d: string }} }}
             * EOF
             */`),
        );

        const expectedAnnotations = [
            "{{ a: string }}",
            "{{ a: string; b: { c: { d: string }} }}",
        ];

        const expectedTokens = expectedAnnotations.flatMap((text) => [
            { kind: TokenSyntaxKind.Tag, text: "@param" },
            { kind: TokenSyntaxKind.Text, text: " " },
            { kind: TokenSyntaxKind.TypeAnnotation, text },
            { kind: TokenSyntaxKind.NewLine, text: "\n" },
        ]);
        expectedTokens.push({ kind: TokenSyntaxKind.Text, text: "EOF" });

        assert.deepEqual(
            tokens.map((tok) => ({ kind: tok.kind, text: tok.text })),
            expectedTokens,
        );
    });

    test("Should handle unclosed type annotations", () => {
        const tokens = lex("/** @type {oops */");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Tag, text: "@type", pos: 4 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 9 },
            { kind: TokenSyntaxKind.TypeAnnotation, text: "{oops", pos: 10 },
        ]);
    });

    test("Should not parse inline tags as types", () => {
        const tokens = lex("/** @param {@link foo} */");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Tag, text: "@param", pos: 4 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 10 },
            { kind: TokenSyntaxKind.OpenBrace, text: "{", pos: 11 },
            { kind: TokenSyntaxKind.Tag, text: "@link", pos: 12 },
            { kind: TokenSyntaxKind.Text, text: " foo", pos: 17 },
            { kind: TokenSyntaxKind.CloseBrace, text: "}", pos: 21 },
        ]);
    });

    test("Should allow inline tags directly next to braces", () => {
        const tokens = lex("/** {@inline} */");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.OpenBrace, text: "{", pos: 4 },
            { kind: TokenSyntaxKind.Tag, text: "@inline", pos: 5 },
            { kind: TokenSyntaxKind.CloseBrace, text: "}", pos: 12 },
        ]);
    });

    test("Should detect unmatched code ticks within a line", () => {
        const tokens = lexNoPos(
            "/** non-code `tick\n\nstill non-code, `code` */",
        );

        assert.deepEqual(tokens, [
            {
                kind: TokenSyntaxKind.Text,
                text: "non-code `tick",
            },
            {
                kind: TokenSyntaxKind.NewLine,
                text: "\n",
            },
            {
                kind: TokenSyntaxKind.NewLine,
                text: "\n",
            },
            {
                kind: TokenSyntaxKind.Text,
                text: "still non-code, ",
            },
            {
                kind: TokenSyntaxKind.Code,
                text: "`code`",
            },
        ]);
    });
});

describe("Line Comment Lexer", () => {
    function lex(text: string): Token[] {
        return Array.from(
            lexLineComments(text, [
                {
                    kind: ts.SyntaxKind.SingleLineCommentTrivia,
                    pos: 0,
                    end: text.length,
                },
            ]),
        );
    }

    function lexNoPos(text: string): Omit<Token, "pos">[] {
        return lex(text).map((t) => {
            const { pos: _, ...noPos } = t;
            return noPos;
        });
    }

    test("Should handle an empty string", () => {
        assert.deepEqual(lex("//"), []);

        assert.deepEqual(lex("//   "), []);
    });

    test("Should handle a trivial comment", () => {
        const tokens = lex("// Comment ");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Comment", pos: 3 },
        ]);
    });

    test("Should handle a multiline comment", () => {
        const tokens = lex("// Comment\n  // Next line ");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Comment", pos: 3 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 10 },
            { kind: TokenSyntaxKind.Text, text: "Next line", pos: 16 },
        ]);
    });

    test("Should handle braces", () => {
        const tokens = lex("// {}");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.OpenBrace, text: "{", pos: 3 },
            { kind: TokenSyntaxKind.CloseBrace, text: "}", pos: 4 },
        ]);
    });

    test("Should handle escaping braces", () => {
        const tokens = lex("// \\{\\}");

        assert.deepEqual(tokens, [{ kind: TokenSyntaxKind.Text, text: "{}", pos: 3 }]);
    });

    test("Should pass through unknown escapes", () => {
        const tokens = lex("// \\\\ \\n");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "\\\\ \\n", pos: 3 },
        ]);
        assert.deepEqual(lex("// *\\/"), [
            { kind: TokenSyntaxKind.Text, text: "*\\/", pos: 3 },
        ]);
    });

    test("Should recognize tags", () => {
        const tokens = lex("// @tag @a @abc234 @abc-234");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Tag, text: "@tag", pos: 3 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 7 },
            { kind: TokenSyntaxKind.Tag, text: "@a", pos: 8 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 10 },
            { kind: TokenSyntaxKind.Tag, text: "@abc234", pos: 11 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 18 },
            { kind: TokenSyntaxKind.Tag, text: "@abc-234", pos: 19 },
        ]);
    });

    test("Should not indiscriminately create tags", () => {
        const tokens = lex("// @123 @@ @");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "@123 @@ @", pos: 3 },
        ]);
    });

    test("Should allow escaping @ to prevent a tag creation", () => {
        const tokens = lex("// not a \\@tag");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "not a @tag", pos: 3 },
        ]);
    });

    test("Should not mistake an email for a modifier tag", () => {
        const tokens = lex("// test@example.com");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test@example.com", pos: 3 },
        ]);
    });

    test("Should not mistake a scoped package for a tag", () => {
        const tokens = lex("// @typescript-eslint/parser @jest/globals");
        assert.deepEqual(tokens, [
            {
                kind: TokenSyntaxKind.Text,
                text: "@typescript-eslint/parser @jest/globals",
                pos: 3,
            },
        ]);
    });

    test("Should allow escaping @ in an email", () => {
        const tokens = lex("// test\\@example.com");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test@example.com", pos: 3 },
        ]);
    });

    test("Should allow inline code", () => {
        const tokens = lex("// test `code` after");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test ", pos: 3 },
            { kind: TokenSyntaxKind.Code, text: "`code`", pos: 8 },
            { kind: TokenSyntaxKind.Text, text: " after", pos: 14 },
        ]);
    });

    test("Should allow inline code with multiple ticks", () => {
        const tokens = lex("// test ```not ```` closed``` after");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test ", pos: 3 },
            {
                kind: TokenSyntaxKind.Code,
                text: "```not ```` closed```",
                pos: 8,
            },
            { kind: TokenSyntaxKind.Text, text: " after", pos: 29 },
        ]);
    });

    test("Should allow escaping ticks", () => {
        const tokens = lex("// test `\\`` after");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test ", pos: 3 },
            { kind: TokenSyntaxKind.Code, text: "`\\``", pos: 8 },
            { kind: TokenSyntaxKind.Text, text: " after", pos: 12 },
        ]);
    });

    test("Should treat unclosed inline code as text", () => {
        const tokens = lex("// text ` still text");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "text ` still text", pos: 3 },
        ]);
    });

    test("Should handle tags after unclosed code", () => {
        const tokens = lex(
            dedent(`
            // Text
            // code? \`\` fake
            // @blockTag text
        `),
        );
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Text", pos: 3 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 7 },
            { kind: TokenSyntaxKind.Text, text: "code? `` fake", pos: 11 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 24 },
            { kind: TokenSyntaxKind.Tag, text: "@blockTag", pos: 28 },
            { kind: TokenSyntaxKind.Text, text: " text", pos: 37 },
        ]);
    });

    test("Should handle a full comment", () => {
        const tokens = lex(
            dedent(`
            // This is a summary.
            //
            // @remarks
            // Detailed text here with a {@link Inline | inline link}
            //
            // @alpha @beta
            `),
        );

        assert.deepEqual(
            tokens.map((tok) => ({ kind: tok.kind, text: tok.text })),
            [
                { kind: TokenSyntaxKind.Text, text: "This is a summary." },
                { kind: TokenSyntaxKind.NewLine, text: "\n" },
                { kind: TokenSyntaxKind.NewLine, text: "\n" },
                { kind: TokenSyntaxKind.Tag, text: "@remarks" },
                { kind: TokenSyntaxKind.NewLine, text: "\n" },
                {
                    kind: TokenSyntaxKind.Text,
                    text: "Detailed text here with a ",
                },
                { kind: TokenSyntaxKind.OpenBrace, text: "{" },
                { kind: TokenSyntaxKind.Tag, text: "@link" },
                { kind: TokenSyntaxKind.Text, text: " Inline | inline link" },
                { kind: TokenSyntaxKind.CloseBrace, text: "}" },
                { kind: TokenSyntaxKind.NewLine, text: "\n" },
                { kind: TokenSyntaxKind.NewLine, text: "\n" },
                { kind: TokenSyntaxKind.Tag, text: "@alpha" },
                { kind: TokenSyntaxKind.Text, text: " " },
                { kind: TokenSyntaxKind.Tag, text: "@beta" },
            ],
        );
    });

    test("Should handle unclosed code blocks", () => {
        const tokens = lex(
            dedent(`
            // Text
            // \`\`\`
            // Text`),
        );

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Text", pos: 3 },
            { kind: TokenSyntaxKind.NewLine, text: "\n", pos: 7 },
            { kind: TokenSyntaxKind.Code, text: "```\nText", pos: 11 },
        ]);
    });

    test("Should handle type annotations after tags at the start of a line", () => {
        const tokens = lex(`// @param {string} foo`);

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Tag, text: "@param", pos: 3 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 9 },
            { kind: TokenSyntaxKind.TypeAnnotation, text: "{string}", pos: 10 },
            { kind: TokenSyntaxKind.Text, text: " foo", pos: 18 },
        ]);
    });

    test("Should handle type annotations containing string literals", () => {
        const tokens = lex(
            dedent(`
            // @param {"{{}}"}
            // @param {\`\${"{}"}\`}
            // @param {"text\\"more {}"}
            // @param {'{'}
            // EOF
            `),
        );

        const expectedAnnotations = [
            '{"{{}}"}',
            '{`${"{}"}`}',
            '{"text\\"more {}"}',
            "{'{'}",
        ];

        const expectedTokens = expectedAnnotations.flatMap((text) => [
            { kind: TokenSyntaxKind.Tag, text: "@param" },
            { kind: TokenSyntaxKind.Text, text: " " },
            { kind: TokenSyntaxKind.TypeAnnotation, text },
            { kind: TokenSyntaxKind.NewLine, text: "\n" },
        ]);
        expectedTokens.push({ kind: TokenSyntaxKind.Text, text: "EOF" });

        assert.deepEqual(
            tokens.map((tok) => ({ kind: tok.kind, text: tok.text })),
            expectedTokens,
        );
    });

    test("Should handle type annotations with object literals", () => {
        const tokens = lex(
            dedent(`
            // @param {{ a: string }}
            // @param {{ a: string; b: { c: { d: string }} }}
            // EOF
            `),
        );

        const expectedAnnotations = [
            "{{ a: string }}",
            "{{ a: string; b: { c: { d: string }} }}",
        ];

        const expectedTokens = expectedAnnotations.flatMap((text) => [
            { kind: TokenSyntaxKind.Tag, text: "@param" },
            { kind: TokenSyntaxKind.Text, text: " " },
            { kind: TokenSyntaxKind.TypeAnnotation, text },
            { kind: TokenSyntaxKind.NewLine, text: "\n" },
        ]);
        expectedTokens.push({ kind: TokenSyntaxKind.Text, text: "EOF" });

        assert.deepEqual(
            tokens.map((tok) => ({ kind: tok.kind, text: tok.text })),
            expectedTokens,
        );
    });

    test("Should handle unclosed type annotations", () => {
        const tokens = lex("// @type {oops");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Tag, text: "@type", pos: 3 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 8 },
            { kind: TokenSyntaxKind.TypeAnnotation, text: "{oops", pos: 9 },
        ]);
    });

    test("Should not parse inline tags as types", () => {
        const tokens = lex("// @param { @link foo}");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Tag, text: "@param", pos: 3 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 9 },
            { kind: TokenSyntaxKind.OpenBrace, text: "{", pos: 10 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 11 },
            { kind: TokenSyntaxKind.Tag, text: "@link", pos: 12 },
            { kind: TokenSyntaxKind.Text, text: " foo", pos: 17 },
            { kind: TokenSyntaxKind.CloseBrace, text: "}", pos: 21 },
        ]);
    });

    test("Should allow inline tags directly next to braces", () => {
        const tokens = lex("// {@inline}");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.OpenBrace, text: "{", pos: 3 },
            { kind: TokenSyntaxKind.Tag, text: "@inline", pos: 4 },
            { kind: TokenSyntaxKind.CloseBrace, text: "}", pos: 11 },
        ]);
    });

    test("Should detect unmatched code ticks within a line", () => {
        const tokens = lexNoPos(
            "// non-code `tick\n//\n//still non-code, `code`",
        );

        assert.deepEqual(tokens, [
            {
                kind: TokenSyntaxKind.Text,
                text: "non-code `tick",
            },
            {
                kind: TokenSyntaxKind.NewLine,
                text: "\n",
            },
            {
                kind: TokenSyntaxKind.NewLine,
                text: "\n",
            },
            {
                kind: TokenSyntaxKind.Text,
                text: "still non-code, ",
            },
            {
                kind: TokenSyntaxKind.Code,
                text: "`code`",
            },
        ]);
    });
});

describe("Raw Lexer", () => {
    function lex(text: string): Token[] {
        return Array.from(lexCommentString(text));
    }
    function lexNoPos(text: string): Omit<Token, "pos">[] {
        return Array.from(lexCommentString(text), (t) => {
            const { pos: _, ...noPos } = t;
            return noPos;
        });
    }

    test("Should handle an empty string", () => {
        assert.deepEqual(lex(""), []);

        assert.deepEqual(lex("   \n   "), []);
    });

    test("Should handle a trivial comment", () => {
        const tokens = lex(" Comment ");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Comment", pos: 1 },
        ]);
    });

    test("Should handle a multiline comment", () => {
        const tokens = lex(" Comment\nNext line ");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Comment\nNext line", pos: 1 },
        ]);
    });

    test("Should handle braces", () => {
        const tokens = lex("{}");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.OpenBrace, text: "{", pos: 0 },
            { kind: TokenSyntaxKind.CloseBrace, text: "}", pos: 1 },
        ]);
    });

    test("Should handle escaping braces", () => {
        const tokens = lex("\\{\\}");

        assert.deepEqual(tokens, [{ kind: TokenSyntaxKind.Text, text: "{}", pos: 0 }]);
    });

    test("Should pass through unknown escapes", () => {
        const tokens = lex("\\\\ \\n");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "\\\\ \\n", pos: 0 },
        ]);
        assert.deepEqual(lex("*\\/"), [
            { kind: TokenSyntaxKind.Text, text: "*\\/", pos: 0 },
        ]);
    });

    test("Should not recognize tags", () => {
        const tokens = lex("@123 @@ @ @tag @a @abc234 @abc-234");

        assert.deepEqual(tokens, [
            {
                kind: TokenSyntaxKind.Text,
                text: "@123 @@ @ @tag @a @abc234 @abc-234",
                pos: 0,
            },
        ]);
    });

    test("Should allow escaping @ to prevent a tag creation", () => {
        const tokens = lex("not a \\@tag");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "not a @tag", pos: 0 },
        ]);
    });

    test("Should allow inline code", () => {
        const tokens = lex("test `code` after");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test ", pos: 0 },
            { kind: TokenSyntaxKind.Code, text: "`code`", pos: 5 },
            { kind: TokenSyntaxKind.Text, text: " after", pos: 11 },
        ]);
    });

    // https://github.com/TypeStrong/typedoc/issues/1922#issuecomment-1166278275
    test("Should handle code blocks ending a string", () => {
        const tokens = lex("`code`");

        assert.deepEqual<unknown>(tokens, [
            {
                kind: "code",
                text: "`code`",
                pos: 0,
            },
        ]);
    });

    test("Should allow inline code with multiple ticks", () => {
        const tokens = lex("test ```not ```` closed``` after");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test ", pos: 0 },
            {
                kind: TokenSyntaxKind.Code,
                text: "```not ```` closed```",
                pos: 5,
            },
            { kind: TokenSyntaxKind.Text, text: " after", pos: 26 },
        ]);
    });

    test("Should allow escaping ticks", () => {
        const tokens = lex("test `\\`` after");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "test ", pos: 0 },
            { kind: TokenSyntaxKind.Code, text: "`\\``", pos: 5 },
            { kind: TokenSyntaxKind.Text, text: " after", pos: 9 },
        ]);
    });

    test("Should treat unclosed inline code as text", () => {
        const tokens = lex("text ` still text");
        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "text ` still text", pos: 0 },
        ]);
    });

    test("Should handle unclosed code blocks", () => {
        const tokens = lex(
            dedent(`
            Text
            \`\`\`
            Text`),
        );

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.Text, text: "Text\n", pos: 0 },
            { kind: TokenSyntaxKind.Code, text: "```\nText", pos: 5 },
        ]);
    });

    test("Should allow inline tags directly next to braces", () => {
        const tokens = lex("{@inline}");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.OpenBrace, text: "{", pos: 0 },
            { kind: TokenSyntaxKind.Tag, text: "@inline", pos: 1 },
            { kind: TokenSyntaxKind.CloseBrace, text: "}", pos: 8 },
        ]);
    });

    test("Should allow inline tags with spaces surrounding the braces", () => {
        const tokens = lex("{ @link https://example.com example }");

        assert.deepEqual(tokens, [
            { kind: TokenSyntaxKind.OpenBrace, text: "{", pos: 0 },
            { kind: TokenSyntaxKind.Text, text: " ", pos: 1 },
            { kind: TokenSyntaxKind.Tag, text: "@link", pos: 2 },
            {
                kind: TokenSyntaxKind.Text,
                text: " https://example.com example ",
                pos: 7,
            },
            { kind: TokenSyntaxKind.CloseBrace, text: "}", pos: 36 },
        ]);
    });

    test("Should detect unmatched code ticks within a line", () => {
        const tokens = lexNoPos("non-code `tick\n\nstill non-code, `code`");

        assert.deepEqual(tokens, [
            {
                kind: TokenSyntaxKind.Text,
                text: "non-code `tick\n\nstill non-code, ",
            },
            {
                kind: TokenSyntaxKind.Code,
                text: "`code`",
            },
        ]);
    });
});

describe("Comment Parser", () => {
    const config: CommentParserConfig = {
        blockTags: new Set([
            "@param",
            "@remarks",
            "@module",
            "@inheritDoc",
            "@defaultValue",
        ]),
        inlineTags: new Set(["@link"]),
        modifierTags: new Set([
            "@public",
            "@private",
            "@protected",
            "@readonly",
            "@enum",
            "@event",
            "@packageDocumentation",
        ]),
        preservedTypeAnnotationTags: new Set(["@fires"]),
        jsDocCompatibility: {
            defaultTag: true,
            exampleTag: true,
            ignoreUnescapedBraces: false,
            inheritDocTag: false,
        },
        suppressCommentWarningsInDeclarationFiles: false,
        useTsLinkResolution: false,
        commentStyle: "jsdoc",
        validationOptions: {
            notExported: false,
            invalidLink: false,
            invalidPath: true,
            rewrittenLink: false,
            notDocumented: false,
            unusedMergeModuleWith: false,
        },
    };

    test("Should recognize @defaultValue as code", () => {
        const files = new FileRegistry();
        const logger = new TestLogger();
        const file = "/** @defaultValue code */";
        const content = lexBlockComment(file);
        const comment = parseComment(
            content,
            new MinimalSourceFile(file, "/dev/zero" as NormalizedPath),
            { logger, files, config, createSymbolId: neverCalled },
        );

        assert.deepEqual(
            comment,
            new Comment(
                [],
                [
                    new CommentTag("@defaultValue", [
                        { kind: "code", text: "```ts\ncode\n```" },
                    ]),
                ],
            ),
        );
        logger.expectNoOtherMessages();
    });

    test("Should recognize @defaultValue as not code if it contains an inline tag", () => {
        const files = new FileRegistry();
        const logger = new TestLogger();
        const file = "/** @defaultValue text {@link foo} */";
        const content = lexBlockComment(file);
        const comment = parseComment(
            content,
            new MinimalSourceFile(file, "/dev/zero" as NormalizedPath),
            { logger, files, config, createSymbolId: neverCalled },
        );

        assert.deepEqual(
            comment,
            new Comment(
                [],
                [
                    new CommentTag("@defaultValue", [
                        { kind: "text", text: "text " },
                        { kind: "inline-tag", tag: "@link", text: "foo" },
                    ]),
                ],
            ),
        );
        logger.expectNoOtherMessages();
    });

    test("Should recognize @defaultValue as not code if it contains code", () => {
        const files = new FileRegistry();
        const logger = new TestLogger();
        const file = "/** @defaultValue text `code` */";
        const content = lexBlockComment(file);
        const comment = parseComment(
            content,
            new MinimalSourceFile(file, "/dev/zero" as NormalizedPath),
            { logger, files, config, createSymbolId: neverCalled },
        );

        assert.deepEqual(
            comment,
            new Comment(
                [],
                [
                    new CommentTag("@defaultValue", [
                        { kind: "text", text: "text " },
                        { kind: "code", text: "`code`" },
                    ]),
                ],
            ),
        );
        logger.expectNoOtherMessages();
    });

    test("Should rewrite @inheritdoc to @inheritDoc", () => {
        const files = new FileRegistry();
        const logger = new TestLogger();
        const file = "/** @inheritdoc */";
        const content = lexBlockComment(file);
        const comment = parseComment(
            content,
            new MinimalSourceFile(file, "/dev/zero" as NormalizedPath),
            { logger, files, config, createSymbolId: neverCalled },
        );

        logger.expectMessage(
            "warn: The @inheritDoc tag should be properly capitalized",
        );
        logger.expectNoOtherMessages();
        assert.deepEqual(comment, new Comment([], [new CommentTag("@inheritDoc", [])]));
    });

    let files: FileRegistry;
    function getComment(text: string) {
        files = new FileRegistry();
        const logger = new TestLogger();
        const content = lexBlockComment(text);
        const comment = parseComment(
            content,
            new MinimalSourceFile(text, "/dev/zero" as NormalizedPath),
            { logger, files, config, createSymbolId: neverCalled },
        );
        logger.expectNoOtherMessages();
        return comment;
    }

    afterEach(() => {
        files = undefined!;
    });

    test("Simple summary", () => {
        const comment = getComment("/** Summary! */");
        assert.deepEqual(comment.summary, [{ kind: "text", text: "Summary!" }]);
        assert.deepEqual(comment.blockTags, []);
        assert.deepEqual(comment.modifierTags, new Set());
    });

    test("Summary with remarks", () => {
        const comment = getComment(`/**
            * Summary
            * @remarks Remarks
            */`);
        assert.deepEqual(comment.summary, [{ kind: "text", text: "Summary" }]);
        assert.deepEqual(comment.blockTags, [
            new CommentTag("@remarks", [{ kind: "text", text: "Remarks" }]),
        ]);
        assert.deepEqual(comment.modifierTags, new Set());
    });

    test("Parameter without content", () => {
        const comment = getComment(`/**
            * Summary
            * @param
            */`);

        assert.deepEqual(comment.summary, [{ kind: "text", text: "Summary" }]);
        const tag = new CommentTag("@param", []);

        assert.deepEqual(comment.blockTags, [tag]);
        assert.deepEqual(comment.modifierTags, new Set());
    });

    test("Parameter name", () => {
        const comment = getComment(`/**
            * Summary
            * @param T Param text
            */`);
        assert.deepEqual(comment.summary, [{ kind: "text", text: "Summary" }]);
        const tag = new CommentTag("@param", [
            { kind: "text", text: "Param text" },
        ]);
        tag.name = "T";

        assert.deepEqual(comment.blockTags, [tag]);
        assert.deepEqual(comment.modifierTags, new Set());
    });

    test("Parameter name with no content", () => {
        const comment = getComment(`/**
            * Summary
            * @param T
            */`);
        assert.deepEqual(comment.summary, [{ kind: "text", text: "Summary" }]);
        const tag = new CommentTag("@param", []);
        tag.name = "T";

        assert.deepEqual(comment.blockTags, [tag]);
        assert.deepEqual(comment.modifierTags, new Set());
    });

    test("Parameter name with dash", () => {
        const comment = getComment(`/**
            * Summary
            * @param T - Param text
            */`);

        assert.deepEqual(comment.summary, [{ kind: "text", text: "Summary" }]);
        const tag = new CommentTag("@param", [
            { kind: "text", text: "Param text" },
        ]);
        tag.name = "T";

        assert.deepEqual(comment.blockTags, [tag]);
        assert.deepEqual(comment.modifierTags, new Set());
    });

    test("Parameter name with type annotation", () => {
        const comment = getComment(`/**
            * Summary
            * @param {string} T - Param text
            */`);

        assert.deepEqual(comment.summary, [{ kind: "text", text: "Summary" }]);
        const tag = new CommentTag("@param", [
            { kind: "text", text: "Param text" },
        ]);
        tag.name = "T";

        assert.deepEqual(comment.blockTags, [tag]);
        assert.deepEqual(comment.modifierTags, new Set());
    });

    test("Optional parameter name", () => {
        const comment = getComment(`/**
            * @param {string} [T] Param text
            */`);

        const tag = new CommentTag("@param", [
            { kind: "text", text: "Param text" },
        ]);
        tag.name = "T";

        assert.deepEqual(comment.blockTags, [tag]);
        assert.deepEqual(comment.modifierTags, new Set());
    });

    test("Optional parameter name with default", () => {
        const comment = getComment(`/**
            * @param {string} [T = 123] Param text
            */`);

        const tag = new CommentTag("@param", [
            { kind: "text", text: "Param text" },
        ]);
        tag.name = "T";

        assert.deepEqual(comment.blockTags, [tag]);
        assert.deepEqual(comment.modifierTags, new Set());
    });

    test("Optional parameter name with default that contains brackets", () => {
        const comment = getComment(`/**
            * @param {string} [T = [1, ["st[r"]]] Param text
            */`);

        const tag = new CommentTag("@param", [
            { kind: "text", text: "Param text" },
        ]);
        tag.name = "T";

        assert.deepEqual(comment.blockTags, [tag]);
        assert.deepEqual(comment.modifierTags, new Set());
    });

    test("Recognizes markdown links", () => {
        const comment = getComment(`/**
            * [text](./relative.md) ![](image.png)
            * Not relative: [passwd](/etc/passwd) [Windows](C:\\\\\\\\Windows) [example.com](http://example.com) [hash](#hash)
            */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: "[text](" },
                {
                    kind: "relative-link",
                    text: "./relative.md",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                { kind: "text", text: ") ![](" },
                {
                    kind: "relative-link",
                    text: "image.png",
                    target: 2 as FileId,
                    targetAnchor: undefined,
                },
                {
                    kind: "text",
                    text:
                        ")\nNot relative: [passwd](/etc/passwd) [Windows](C:\\\\\\\\Windows) [example.com](http://example.com) [hash](#hash)",
                },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("#2606 Recognizes markdown links which contain inline code in the label", () => {
        const comment = getComment(`/**
            * [\`text\`](./relative.md)
            * [\`text\`
            * more](./relative.md)
            * [\`text\`
            *
            * more](./relative.md)
            */`);

        assert.deepEqual(
            comment.summary,
            [
                // Simple case with code
                { kind: "text", text: "[" },
                { kind: "code", text: "`text`" },
                { kind: "text", text: "](" },
                {
                    kind: "relative-link",
                    text: "./relative.md",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                // Labels can also include single newlines
                { kind: "text", text: ")\n[" },
                { kind: "code", text: "`text`" },
                { kind: "text", text: "\nmore](" },
                {
                    kind: "relative-link",
                    text: "./relative.md",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                // But not double!
                { kind: "text", text: ")\n[" },
                { kind: "code", text: "`text`" },
                { kind: "text", text: "\n\nmore](./relative.md)" },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Recognizes markdown links which contain inline code in the label", () => {
        const comment = getComment(`/**
            * [\`text\`](./relative.md)
            */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: "[" },
                { kind: "code", text: "`text`" },
                { kind: "text", text: "](" },
                {
                    kind: "relative-link",
                    text: "./relative.md",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                { kind: "text", text: ")" },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Recognizes markdown links which contain parentheses and escapes in the label", () => {
        const comment = getComment(String.raw`/**
            * [(parens) \[brackets\]](./relative.md)
            *
            * [
            *  multi-line
            *  \[brackets\]
            *  (parens)
            * ](
            *   ./relative.md
            *   )
            */`);

        const link = {
            kind: "relative-link",
            text: "./relative.md",
            target: 1 as FileId,
            targetAnchor: undefined,
        } as const;

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: String.raw`[(parens) \[brackets\]](` },
                link,
                { kind: "text", text: `)\n\n[\n multi-line\n ${String.raw`\[brackets\]`}\n (parens)\n](\n  ` },
                link,
                { kind: "text", text: "\n  )" },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Parses markdown link titles with arbitrarily-separated arbitrary combinations of text and code", () => {
        const comment = `/**
            [text](./1)
            [text \`code\`](  \t ./2   )
            [\ntext \`code\`\n](./3)
            [\ntext\n\`code\`\n]( ./4 )
            [ \t\`code\` text]( \t./5\t )

            [\n\n\`code\`](./no1)
            [text\n\n](./no2)
            [  text\n](\n  \n ./no3 \n)
            [  text\n\ntext](./no4)
            */`;

        const relativeParts = getComment(comment).summary.filter(p => p.kind === "relative-link");

        for (let i = 0; i < relativeParts.length; i++) {
            assert.deepEqual(relativeParts[i].text, `./${i + 1}`);
        }
        assert.deepEqual(relativeParts.length, 5);
    });

    test("Recognizes markdown reference definition blocks", () => {
        const comment = getComment(`/**
            * [1]: ./example.md
            * [2]:<./example with space>
            * [3]: https://example.com
            * [4]: #hash
            * [^footnote]: ./example.md
            */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: "[1]: " },
                {
                    kind: "relative-link",
                    text: "./example.md",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                { kind: "text", text: "\n[2]:" },
                {
                    kind: "relative-link",
                    text: "<./example with space>",
                    target: 2 as FileId,
                    targetAnchor: undefined,
                },
                {
                    kind: "text",
                    text: "\n[3]: https://example.com\n[4]: #hash\n[^footnote]: ./example.md",
                },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Does not mistake mailto: links as relative paths", () => {
        const comment = getComment(`/**
            * [1]: mailto:example@example.com
            */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: "[1]: mailto:example@example.com" },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Recognizes HTML image links", () => {
        const comment = getComment(`/**
        * <img width=100 height="200" src="./test.png" >
        * <img src="./test space.png"/>
        * <img src="https://example.com/favicon.ico">
        */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: '<img width=100 height="200" src="' },
                {
                    kind: "relative-link",
                    text: "./test.png",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                { kind: "text", text: '" >\n<img src="' },
                {
                    kind: "relative-link",
                    text: "./test space.png",
                    target: 2 as FileId,
                    targetAnchor: undefined,
                },
                {
                    kind: "text",
                    text: '"/>\n<img src="https://example.com/favicon.ico">',
                },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Recognizes HTML picture source srcset links", () => {
        const comment = getComment(`/**
        * <source media="(prefers-color-scheme: light)"  srcset="./test.png" >
        * <source srcset="./test2.png 100w, ./test3.png 2x" >
        * <source media="(prefers-color-scheme: dark)"  srcset="./test%20space.png, ./test5.png"/>
        * <source srcset="https://example.com/favicon.ico">
        */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: '<source media="(prefers-color-scheme: light)"  srcset="' },
                {
                    kind: "relative-link",
                    text: "./test.png",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                { kind: "text", text: '" >\n<source srcset="' },
                {
                    kind: "relative-link",
                    text: "./test2.png",
                    target: 2 as FileId,
                    targetAnchor: undefined,
                },
                { kind: "text", text: " 100w, " },
                {
                    kind: "relative-link",
                    text: "./test3.png",
                    target: 3 as FileId,
                    targetAnchor: undefined,
                },
                {
                    kind: "text",
                    text: ' 2x" >\n<source media="(prefers-color-scheme: dark)"  srcset="',
                },
                {
                    kind: "relative-link",
                    text: "./test%20space.png",
                    target: 4 as FileId,
                    targetAnchor: undefined,
                },
                {
                    kind: "text",
                    text: ", ",
                },
                {
                    kind: "relative-link",
                    text: "./test5.png",
                    target: 5 as FileId,
                    targetAnchor: undefined,
                },
                {
                    kind: "text",
                    text: '"/>\n<source srcset="https://example.com/favicon.ico">',
                },
            ] satisfies CommentDisplayPart[],
        );
    });

    // cspell:words imagesrcset
    test("Recognizes <link imagesrcset> links", () => {
        const comment = getComment(`/**
        * <link imagesrcset="./test.png 100w" >
        */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: '<link imagesrcset="' },
                {
                    kind: "relative-link",
                    text: "./test.png",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                { kind: "text", text: ' 100w" >' },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Recognizes HTML audio and video src links", () => {
        const comment = getComment(`/**
        * <source src="./test.wav" >
        * <source media="(prefers-color-scheme: dark)" src="./test_dark.mp4"/>
        * <source src="https://example.com/test.wav">
        */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: '<source src="' },
                {
                    kind: "relative-link",
                    text: "./test.wav",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                { kind: "text", text: '" >\n<source media="(prefers-color-scheme: dark)" src="' },
                {
                    kind: "relative-link",
                    text: "./test_dark.mp4",
                    target: 2 as FileId,
                    targetAnchor: undefined,
                },
                {
                    kind: "text",
                    text: '"/>\n<source src="https://example.com/test.wav">',
                },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Recognizes img tag with both src and srcset", () => {
        const comment = getComment(`/**
        * <img src="./test.png" srcset="./test2.png">
        */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: '<img src="' },
                {
                    kind: "relative-link",
                    text: "./test.png",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                { kind: "text", text: '" srcset="' },
                {
                    kind: "relative-link",
                    text: "./test2.png",
                    target: 2 as FileId,
                    targetAnchor: undefined,
                },
                {
                    kind: "text",
                    text: '">',
                },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Recognizes HTML anchor links", () => {
        const comment = getComment(`/**
        * <a data-foo="./path.txt" href="./test.png" >
        * <a href="./test space.png"/>
        * <a href="https://example.com/favicon.ico">
        * <a href="#hash">
        */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: '<a data-foo="./path.txt" href="' },
                {
                    kind: "relative-link",
                    text: "./test.png",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                { kind: "text", text: '" >\n<a href="' },
                {
                    kind: "relative-link",
                    text: "./test space.png",
                    target: 2 as FileId,
                    targetAnchor: undefined,
                },
                {
                    kind: "text",
                    text: '"/>\n<a href="https://example.com/favicon.ico">\n<a href="#hash">',
                },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Recognizes anchors within relative links", () => {
        const comment = getComment(`/**
            * <a href="./path.md#foo" >
            * [test](./test.txt#bar)
            */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: '<a href="' },
                {
                    kind: "relative-link",
                    text: "./path.md#foo",
                    target: 1 as FileId,
                    targetAnchor: "foo",
                },
                { kind: "text", text: '" >\n[test](' },
                {
                    kind: "relative-link",
                    text: "./test.txt#bar",
                    target: 2 as FileId,
                    targetAnchor: "bar",
                },
                { kind: "text", text: ")" },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Properly handles character escapes", () => {
        const comment = getComment(`/**
        * <a href="./&amp;&#97;.png" >
        */`);

        assert.deepEqual(
            comment.summary,
            [
                { kind: "text", text: '<a href="' },
                {
                    kind: "relative-link",
                    text: "./&amp;&#97;.png",
                    target: 1 as FileId,
                    targetAnchor: undefined,
                },
                { kind: "text", text: '" >' },
            ] satisfies CommentDisplayPart[],
        );

        assert.deepEqual(files.getName(1 as FileId), "&a.png");
        assert.deepEqual(files.getName(1 as FileId), "&a.png");
    });
});

describe("Raw Comment Parser", () => {
    const config: CommentParserConfig = {
        blockTags: new Set([
            "@param",
            "@remarks",
            "@module",
            "@inheritDoc",
            "@defaultValue",
        ]),
        inlineTags: new Set(["@link"]),
        modifierTags: new Set([
            "@public",
            "@private",
            "@protected",
            "@readonly",
            "@enum",
            "@event",
            "@packageDocumentation",
        ]),
        preservedTypeAnnotationTags: new Set(["@fires"]),
        jsDocCompatibility: {
            defaultTag: true,
            exampleTag: true,
            ignoreUnescapedBraces: false,
            inheritDocTag: false,
        },
        suppressCommentWarningsInDeclarationFiles: false,
        useTsLinkResolution: false,
        commentStyle: "jsdoc",
        validationOptions: {
            notExported: false,
            invalidLink: false,
            invalidPath: true,
            rewrittenLink: false,
            notDocumented: false,
            unusedMergeModuleWith: false,
        },
    };

    function getComment(text: string) {
        const files = new FileRegistry();
        const logger = new TestLogger();
        const content = lexCommentString(text);
        const comment = parseCommentString(
            content,
            config,
            new MinimalSourceFile(text, "/dev/zero" as NormalizedPath),
            logger,
            files,
        );
        logger.expectNoOtherMessages();
        return comment;
    }

    test("Recognizes markdown links which contain parentheses and escapes in the label", () => {
        const comment = getComment(dedent(String.raw`
            [(parens) \[brackets\]](./relative.md)

            [
             multi-line
             \[brackets\]
             (parens)
            ](
              ./relative.md
              )
            `));

        const link = {
            kind: "relative-link",
            text: "./relative.md",
            target: 1 as FileId,
            targetAnchor: undefined,
        } as const;

        assert.deepEqual(
            comment.content,
            [
                { kind: "text", text: String.raw`[(parens) \[brackets\]](` },
                link,
                { kind: "text", text: `)\n\n[\n multi-line\n ${String.raw`\[brackets\]`}\n (parens)\n](\n  ` },
                link,
                { kind: "text", text: "\n  )" },
            ] satisfies CommentDisplayPart[],
        );
    });

    test("Parses markdown link titles with arbitrarily-separated arbitrary combinations of text and code", () => {
        const comment = `/**
            [text](./1)
            [text \`code\`](  \t ./2   )
            [\ntext \`code\`\n](./3)
            [\ntext\n\`code\`\n]( ./4 )
            [ \t\`code\` text]( \t./5\t )

            [\n\n\`code\`](./no1)
            [text\n\n](./no2)
            [  text\n](\n  \n ./no3 \n)
            [  text\n\ntext](./no4)
            */`;

        const relativeParts = getComment(comment).content.filter(p => p.kind === "relative-link");

        for (let i = 0; i < relativeParts.length; i++) {
            assert.deepEqual(relativeParts[i].text, `./${i + 1}`);
        }
        assert.deepEqual(relativeParts.length, 5);
    });
});

describe("extractTagName", () => {
    test("Handles simple name", () => {
        assert.deepEqual(extractTagName("T - abc"), { name: "T", newText: "abc" });
        assert.deepEqual(extractTagName("Ta abc"), { name: "Ta", newText: "abc" });
    });

    test("Handles a bracketed name", () => {
        assert.deepEqual(extractTagName("[T] - abc"), { name: "T", newText: "abc" });
        assert.deepEqual(extractTagName("[  Ta ] - abc"), { name: "Ta", newText: "abc" });
        assert.deepEqual(extractTagName("[Tb] abc"), { name: "Tb", newText: "abc" });
    });

    test("Handles a bracketed name with simple defaults", () => {
        assert.deepEqual(extractTagName("[T = 1] - abc"), { name: "T", newText: "abc" });
        assert.deepEqual(extractTagName("[  Ta = 'x'] - abc"), {
            name: "Ta",
            newText: "abc",
        });
    });

    test("Handles a bracketed name with problematic defaults", () => {
        assert.deepEqual(extractTagName("[T = []] - abc"), { name: "T", newText: "abc" });
        assert.deepEqual(extractTagName("[Ta = '['] - abc"), {
            name: "Ta",
            newText: "abc",
        });
    });

    test("Handles an incomplete bracketed name without crashing", () => {
        // Not really ideal, but the comment is badly broken enough here that users
        // should get an error from TS when trying to use it, so this is probably fine.
        assert.deepEqual(extractTagName("[T - abc"), { name: "T", newText: "" });
        assert.deepEqual(extractTagName("[Ta"), { name: "Ta", newText: "" });
    });
});
