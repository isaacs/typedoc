import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { FileRegistry, ProjectReflection } from "../../lib/models/index.js";

describe("ProjectReflection", () => {
    test("getReflectionById works with the project ID", () => {
        const project = new ProjectReflection("", new FileRegistry());
        assert(project === project.getReflectionById(project.id));
    });
});
