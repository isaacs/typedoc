import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { Comment, type CommentDisplayPart, CommentTag } from "../../lib/index.js";

describe("Comment.similarTo", () => {
    test("Checks for similar summaries", () => {
        const a = new Comment([{ kind: "text", text: "a" }]);
        const b = new Comment([{ kind: "text", text: "a" }]);
        const c = new Comment([{ kind: "text", text: "c" }]);

        assert.deepEqual(a.similarTo(b), true);
        assert.deepEqual(a.similarTo(c), false);
    });

    test("Ignores modifier tags", () => {
        const a = new Comment([{ kind: "text", text: "a" }]);
        a.modifierTags.add("@test");
        const b = new Comment([{ kind: "text", text: "a" }]);

        assert.deepEqual(a.similarTo(b), true);
    });

    test("Checks block tags", () => {
        const a = new Comment([], [new CommentTag("@test", [{ kind: "text", text: "a" }])]);
        const b = new Comment([], [new CommentTag("@test", [{ kind: "text", text: "a" }])]);
        const c = new Comment([], [new CommentTag("@test", [{ kind: "text", text: "c" }])]);
        const d = new Comment([], [new CommentTag("@test2", [{ kind: "text", text: "c" }])]);
        const e = new Comment();

        assert.deepEqual(a.similarTo(b), true);
        assert.deepEqual(a.similarTo(c), false);
        assert.deepEqual(a.similarTo(d), false);
        assert.deepEqual(a.similarTo(e), false);
    });
});

describe("Comment.combineDisplayParts", () => {
    test("Handles text and code", () => {
        const parts: CommentDisplayPart[] = [
            { kind: "text", text: "a" },
            { kind: "code", text: "`b`" },
        ];
        assert.deepEqual(Comment.combineDisplayParts(parts), "a`b`");
    });

    test("Handles inline tags", () => {
        const parts: CommentDisplayPart[] = [
            { kind: "inline-tag", text: "`b`", tag: "@test" },
        ];
        assert.deepEqual(Comment.combineDisplayParts(parts), "{@test `b`}");
    });
});

describe("Comment.splitPartsToHeaderAndBody", () => {
    test("Handles a simple case", () => {
        const parts: CommentDisplayPart[] = [{ kind: "text", text: "a\nb" }];

        assert.deepEqual(Comment.splitPartsToHeaderAndBody(parts), {
            header: "a",
            body: [{ kind: "text", text: "b" }],
        });
    });

    test("Refuses to split a code block", () => {
        const parts: CommentDisplayPart[] = [{ kind: "code", text: "`a\nb`" }];

        assert.deepEqual(Comment.splitPartsToHeaderAndBody(parts), {
            header: "",
            body: [{ kind: "code", text: "`a\nb`" }],
        });
    });

    test("Handles a newline in a code block after text", () => {
        const parts: CommentDisplayPart[] = [
            { kind: "text", text: "Header" },
            { kind: "code", text: "`a\nb`" },
        ];

        assert.deepEqual(Comment.splitPartsToHeaderAndBody(parts), {
            header: "Header",
            body: [{ kind: "code", text: "`a\nb`" }],
        });
    });

    test("Handles header consisting of multiple display parts", () => {
        const parts: CommentDisplayPart[] = [
            { kind: "text", text: "Header" },
            { kind: "text", text: " more " },
            { kind: "text", text: "text\nbody" },
        ];

        assert.deepEqual(Comment.splitPartsToHeaderAndBody(parts), {
            header: "Header more text",
            body: [{ kind: "text", text: "body" }],
        });
    });

    test("Handles empty body", () => {
        const parts: CommentDisplayPart[] = [
            { kind: "text", text: "Header\n" },
        ];

        assert.deepEqual(Comment.splitPartsToHeaderAndBody(parts), {
            header: "Header",
            body: [],
        });
    });

    test("Trims the header text", () => {
        const parts: CommentDisplayPart[] = [
            { kind: "text", text: "Header  \n" },
        ];

        assert.deepEqual(Comment.splitPartsToHeaderAndBody(parts), {
            header: "Header",
            body: [],
        });
    });
});

describe("Comment.getShortSummary", () => {
    test("Gets the @summary tag if present", () => {
        const comment = new Comment(
            [{ kind: "text", text: "Summary" }],
            [new CommentTag("@summary", [{ kind: "text", text: "Tag" }])],
        );

        assert.deepEqual(comment.getShortSummary(true), [{ kind: "text", text: "Tag" }]);
    });

    test("Ignores the body if instructed", () => {
        const comment = new Comment([{ kind: "text", text: "Hi" }]);
        assert.deepEqual(comment.getShortSummary(false), []);
    });

    test("Handles an empty comment", () => {
        const comment = new Comment([]);
        assert.deepEqual(comment.getShortSummary(true), []);
    });

    test("Handles a one line comment", () => {
        const comment = new Comment([{ kind: "text", text: "Hi" }]);
        assert.deepEqual(comment.getShortSummary(true), [{ kind: "text", text: "Hi" }]);
    });

    test("Handles a multi-paragraph comment", () => {
        const comment = new Comment([
            {
                kind: "text",
                text: "Paragraph one\n\nParagraph two",
            },
        ]);

        assert.deepEqual(comment.getShortSummary(true), [
            { kind: "text", text: "Paragraph one" },
        ]);
    });

    test("Gets the first paragraph of a comment", () => {
        const comment = new Comment([
            {
                kind: "text",
                text: "Stuff\nwith\nnewlines ",
            },
            {
                kind: "inline-tag",
                tag: "@link",
                text: "Element",
            },
            {
                kind: "text",
                text: "\nmore text\n",
            },
            {
                kind: "code",
                text: "```json\n{}\n```",
            },
        ]);

        assert.deepEqual(comment.getShortSummary(true), [
            {
                kind: "text",
                text: "Stuff\nwith\nnewlines ",
            },
            {
                kind: "inline-tag",
                tag: "@link",
                text: "Element",
            },
            {
                kind: "text",
                text: "\nmore text\n",
            },
        ]);
    });

    test("Handles a multi-paragraph comment with Windows line endings, #3093", () => {
        const comment = new Comment([
            {
                kind: "text",
                text: "Paragraph one\r\n\r\nParagraph two",
            },
        ]);

        assert.deepEqual(comment.getShortSummary(true), [
            { kind: "text", text: "Paragraph one" },
        ]);
    });
});
