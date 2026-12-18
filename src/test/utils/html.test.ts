import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { createNormalizedUrl, HtmlAttributeParser, ParserState } from "#node-utils";

describe("HtmlAttributeParser", () => {
    enum State {
        BeforeAttributeName = "BeforeAttributeName",
        AfterAttributeName = "AfterAttributeName",
        BeforeAttributeValue = "BeforeAttributeValue",
    }

    function stateStr(state: ParserState) {
        return {
            [ParserState.BeforeAttributeName]: State.BeforeAttributeName,
            [ParserState.AfterAttributeName]: State.AfterAttributeName,
            [ParserState.BeforeAttributeValue]: State.BeforeAttributeValue,
            [ParserState.END]: "<END>",
        }[state];
    }

    function parseWithEnd(text: string) {
        const parser = new HtmlAttributeParser(text);
        const data = [];
        do {
            parser.step();
            data.push([
                stateStr(parser.state),
                parser.currentAttributeName,
                parser.currentAttributeValue,
            ]);
        } while (parser.state != ParserState.END);
        return data;
    }

    function parse(text: string) {
        const data = parseWithEnd(text);
        data.pop();
        return data;
    }

    function parseAttrsToObject(text: string) {
        const result: Record<string, string> = {};
        for (const elem of parseWithEnd(text)) {
            result[elem[1]] = elem[2];
        }
        delete result[""];
        return result;
    }

    test("Handles self closing tag", () => {
        assert.deepEqual(parse("  >"), []);

        assert.deepEqual(parse("  />"), []);
    });

    test("Handles EOF before end of tag", () => {
        assert.deepEqual(parse(" \t\f"), []);
    });

    test("Handles names without values", () => {
        assert.deepEqual(parse("a b c />"), [
            [State.AfterAttributeName, "a", ""],
            [State.AfterAttributeName, "b", ""],
            [State.AfterAttributeName, "c", ""],
        ]);
    });

    test("Handles unquoted value", () => {
        assert.deepEqual(parse("a=1 b=bbb />"), [
            [State.BeforeAttributeValue, "a", ""],
            [State.BeforeAttributeName, "a", "1"],
            [State.BeforeAttributeValue, "b", ""],
            [State.BeforeAttributeName, "b", "bbb"],
        ]);
    });

    test("Handles single quoted value", () => {
        assert.deepEqual(parse("a='1' b='b b' />"), [
            [State.BeforeAttributeValue, "a", ""],
            [State.BeforeAttributeName, "a", "1"],
            [State.BeforeAttributeValue, "b", ""],
            [State.BeforeAttributeName, "b", "b b"],
        ]);
    });

    test("Handles double quoted value", () => {
        assert.deepEqual(parse('a="1" b="b b" />'), [
            [State.BeforeAttributeValue, "a", ""],
            [State.BeforeAttributeName, "a", "1"],
            [State.BeforeAttributeValue, "b", ""],
            [State.BeforeAttributeName, "b", "b b"],
        ]);
    });

    test("Handles named escapes", () => {
        assert.deepEqual(parse('a="&amp;" b="&amp" />'), [
            [State.BeforeAttributeValue, "a", ""],
            [State.BeforeAttributeName, "a", "&"],
            [State.BeforeAttributeValue, "b", ""],
            [State.BeforeAttributeName, "b", "&"],
        ]);
    });

    test("Handles invalid named escape", () => {
        assert.deepEqual(parse('a="&ZZBADESCAPE;" />'), [
            [State.BeforeAttributeValue, "a", ""],
            [State.BeforeAttributeName, "a", "&ZZBADESCAPE;"],
        ]);
    });

    test("Handles an attribute without a name", () => {
        assert.deepEqual(parse(" =oops >"), [
            [State.BeforeAttributeValue, "", ""],
            [State.BeforeAttributeName, "", "oops"],
        ]);
    });

    test("Handles invalid characters in attribute names", () => {
        assert.deepEqual(parse(" a\" a' a< >"), [
            [State.AfterAttributeName, 'a"', ""],
            [State.AfterAttributeName, "a'", ""],
            [State.AfterAttributeName, "a<", ""],
        ]);
    });

    test("Handles missing attribute value", () => {
        assert.deepEqual(parse(" a= \t\n\f>"), [[State.BeforeAttributeValue, "a", ""]]);
    });

    test("Handles a null character in a double quoted attribute value", () => {
        assert.deepEqual(parse(' a="\0" >'), [
            [State.BeforeAttributeValue, "a", ""],
            [State.BeforeAttributeName, "a", "\ufffd"],
        ]);
    });

    test("Handles an unterminated double quoted attribute value", () => {
        assert.deepEqual(parse(' a="x'), [[State.BeforeAttributeValue, "a", ""]]);
    });

    test("Handles missing attribute name after an attribute ", () => {
        assert.deepEqual(parse(" a \t\n\f =>"), [
            [State.AfterAttributeName, "a", ""],
            [State.BeforeAttributeValue, "a", ""],
        ]);
    });

    test("Handles named escapes in single quoted value", () => {
        assert.deepEqual(parse("a='&amp;' b='&amp' c='&ampoops' />"), [
            [State.BeforeAttributeValue, "a", ""],
            [State.BeforeAttributeName, "a", "&"],
            [State.BeforeAttributeValue, "b", ""],
            [State.BeforeAttributeName, "b", "&"],
            [State.BeforeAttributeValue, "c", ""],
            [State.BeforeAttributeName, "c", "&ampoops"],
        ]);
    });

    test("Handles a null character in a single quoted attribute value", () => {
        assert.deepEqual(parse(" a='\0' >"), [
            [State.BeforeAttributeValue, "a", ""],
            [State.BeforeAttributeName, "a", "\ufffd"],
        ]);
    });

    test("Handles an unterminated single quoted attribute value", () => {
        assert.deepEqual(parse(" a='x"), [[State.BeforeAttributeValue, "a", ""]]);
    });

    test("Properly terminates unquoted attributes", () => {
        assert.deepEqual(parseAttrsToObject(" a=a\t b=b\n c=c\f"), {
            a: "a",
            b: "b",
            c: "c",
        });
    });

    test("Handles character references in unquoted attributes", () => {
        assert.deepEqual(parseAttrsToObject(" a=&amp;a b=&amp c=&ampoops >"), {
            a: "&a",
            b: "&",
            c: "&ampoops",
        });
    });

    test("Handles more unquoted attribute cases", () => {
        assert.deepEqual(parseAttrsToObject(" a=a>"), {
            a: "a",
        });

        assert.deepEqual(parseAttrsToObject(" a=\0x>"), {
            a: "\ufffdx",
        });

        assert.deepEqual(parseAttrsToObject(" a=a\"'<=`>"), {
            a: "a\"'<=`",
        });

        assert.deepEqual(parseAttrsToObject(" a=a"), {
            a: "a",
        });
    });

    test("Handles characters after a quoted attribute", () => {
        assert.deepEqual(parseAttrsToObject(" a='a'\tb='b'\nc='c'\fd='d'>"), {
            a: "a",
            b: "b",
            c: "c",
            d: "d",
        });

        assert.deepEqual(parseAttrsToObject(" a='a'/"), {
            a: "a",
        });

        assert.deepEqual(parseAttrsToObject(" a='a'"), {
            a: "a",
        });

        assert.deepEqual(parseAttrsToObject(" a='a'b='b' "), {
            a: "a",
            b: "b",
        });
    });

    test("Handles simple numeric character references", () => {
        assert.deepEqual(parseAttrsToObject("a=&#97; b=&#x5A; c=&#X5a;"), {
            a: "a",
            b: "Z",
            c: "Z",
        });
    });

    test("Handles an invalid character reference", () => {
        assert.deepEqual(parseAttrsToObject("a=&&#97;"), {
            a: "&a",
        });
    });

    test("Handles an invalid decimal character reference start", () => {
        assert.deepEqual(parseAttrsToObject("a=&#;"), {
            a: "&#;",
        });
    });

    test("Handles an invalid hex character reference", () => {
        assert.deepEqual(parseAttrsToObject("a=&#x;"), {
            a: "&#x;",
        });

        assert.deepEqual(parseAttrsToObject("a=&#x5A>"), {
            a: "Z",
        });
    });

    test("Handles an ambiguous ampersand without a trailing alphanumeric", () => {
        assert.deepEqual(parseAttrsToObject("a=&a"), {
            a: "&a",
        });
    });

    test("Handles an invalid decimal character reference end", () => {
        assert.deepEqual(parseAttrsToObject("a=&#97>"), {
            a: "a",
        });
    });

    test("Handles invalid characters in numeric character references", () => {
        assert.deepEqual(parseAttrsToObject("a='nul:&#0;x'>"), {
            a: "nul:\ufffdx",
        });
        assert.deepEqual(parseAttrsToObject("a='rng:&#x11ffff;x'>"), {
            a: "rng:\ufffdx",
        });
        assert.deepEqual(parseAttrsToObject("a='leading surrogate:&#xd801;x'>"), {
            a: "leading surrogate:\ufffdx",
        });
        assert.deepEqual(parseAttrsToObject("a='trailing surrogate:&#xdc01;x'>"), {
            a: "trailing surrogate:\ufffdx",
        });
    });
});

describe("createNormalizedUrl", () => {
    test("Permits simple names", () => {
        assert.deepEqual(createNormalizedUrl("Aa.1.test"), "Aa.1.test");
    });

    test("Permits Chinese characters", () => {
        assert.deepEqual(createNormalizedUrl("文档"), "文档");
    });

    test("Permits Emoji characters", () => {
        assert.deepEqual(createNormalizedUrl("🐌 Foo 🪐.md"), "🐌_Foo_🪐.md");
    });

    test("Permits UTF8 characters", () => {
        assert.deepEqual(createNormalizedUrl("◉ bar⚐.md"), "◉_bar⚐.md");
    });
});
