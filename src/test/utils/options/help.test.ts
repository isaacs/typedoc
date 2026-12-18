import { assert, describe, test } from "ubqtest";
import "../../setup.js";

import { Options, ParameterHint, ParameterType } from "../../../lib/utils/index.js";
import { getOptionsHelp } from "../../../lib/utils/options/help.js";

describe("Options - help", () => {
    const options = new Options();
    for (
        const decl of [
            { name: "td-option", help: "help", type: ParameterType.String },
            { name: "td-option2", help: "help" },
            { name: "not displayed", help: "" },
            {
                name: "td",
                help: "help",
                hint: ParameterHint.File,
            },
        ]
    ) {
        options.addDeclaration(decl as never);
    }

    test("Describes TypeDoc options", () => {
        const help = getOptionsHelp(options);
        assert(help.includes("td-option"));
    });

    test("Does not list options without help", () => {
        const help = getOptionsHelp(options);
        assert(!help.includes("not displayed"));
    });
});
