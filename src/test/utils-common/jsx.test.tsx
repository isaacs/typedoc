import { assert, beforeAll, describe, test } from "ubqtest";
import "../setup.js";
import { JSX } from "#utils";
import { renderElement, renderElementToText } from "../../lib/utils-common/jsx.js";

describe("JSX", () => {
    beforeAll(() => {
        JSX.setRenderSettings({ pretty: false });
    });

    test("Handles null/undefined", () => {
        assert.deepEqual(renderElement(null), ``);
        assert.deepEqual(renderElement(undefined), ``);
    });

    test("Works with basic case", () => {
        const element = (
            <details data-a="foo" open>
                Text
            </details>
        );
        assert.deepEqual(renderElement(element), '<details data-a="foo" open>Text</details>');
    });

    test("Escapes string content", () => {
        assert.deepEqual(renderElement(<div>&lt;&gt;</div>), "<div>&lt;&gt;</div>");
    });

    test("Renders to the empty string if no component is provided", () => {
        assert.deepEqual(renderElement(null), "");
        assert.deepEqual(renderElement(void 0), "");
    });

    test("Supports component functions", () => {
        const Component = (props: { text: string }) => <span>{props.text}</span>;

        assert.deepEqual(renderElement(<Component text="hi!" />), "<span>hi!</span>");
    });

    test("Recognizes void elements", () => {
        assert.deepEqual(renderElement(<div id="main" />), '<div id="main"></div>');
    });

    test("Does not render null or undefined attributes", () => {
        assert.deepEqual(renderElement(<div data-foo={null} />), "<div></div>");
        assert.deepEqual(renderElement(<div data-foo={void 0} />), "<div></div>");
    });

    test("Handles false boolean attributes", () => {
        assert.deepEqual(renderElement(<details open={false} />), "<details></details>");
    });

    test("Supports children", () => {
        const Component = (props: { text: string }) => <span>{props.text}</span>;

        const element = (
            <div>
                {null}
                {undefined}
                {["a", "b"]}
                <Component text="hi" />
            </div>
        );

        assert.deepEqual(renderElement(element), "<div>ab<span>hi</span></div>");
    });

    test("Supports fragments", () => {
        assert.deepEqual(
            renderElement(
                <>
                    <div>A</div>
                    <div>B</div>
                </>,
            ),
            "<div>A</div><div>B</div>",
        );
    });

    test("Supports <Raw /> for injecting HTML", () => {
        assert.deepEqual(renderElement(<JSX.Raw html="<strong>foo</strong>" />), "<strong>foo</strong>");

        // This should never be used in common usage, but it shouldn't break
        assert.deepEqual(JSX.Raw({ html: "" }), null);
    });

    test("Supports SVG elements", () => {
        assert.deepEqual(
            renderElement(
                <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
                    <path d="M 10,30" />
                </svg>,
            ),
            `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
                <path d="M 10,30"></path>
            </svg>`.replace(/^\s*|\r?\n/gm, ""),
        );
    });

    test("Properly escapes quotes in html attributes", () => {
        const quot = `test"quote`;
        assert.deepEqual(renderElement(<div data-foo={quot} />), `<div data-foo="test&quot;quote"></div>`);
    });

    test("Handles non-string attributes", () => {
        assert.deepEqual(renderElement(<div data-foo={123} />), `<div data-foo="123"></div>`);
    });

    test("Handles void elements", () => {
        assert.deepEqual(renderElement(<br />), `<br/>`);
    });

    test("Handles boolean children", () => {
        assert.deepEqual(renderElement(<span>{true}{false}</span>), `<span></span>`);
    });

    test("Handles zero", () => {
        assert.deepEqual(renderElement(<span>{0}</span>), `<span>0</span>`);
    });
});

describe("JSX.renderElementToText", () => {
    test("Handles null/undefined", () => {
        assert.deepEqual(renderElementToText(null), ``);
        assert.deepEqual(renderElementToText(undefined), ``);
    });

    test("Handles zero", () => {
        assert.deepEqual(renderElementToText(<span>{0}</span>), `0`);
    });

    test("Handles boolean children", () => {
        assert.deepEqual(renderElementToText(<span>{true}{false}</span>), ``);
    });

    test("Handles Raw elements", () => {
        assert.deepEqual(renderElementToText(<JSX.Raw html="<span>" />), `<span>`);
    });

    test("Handles components", () => {
        function Component() {
            return <span>hi</span>;
        }
        assert.deepEqual(renderElementToText(<Component />), `hi`);
    });
});
