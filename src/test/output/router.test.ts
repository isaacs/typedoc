import { assert, describe, test } from "ubqtest";
import "../setup.js";
import {
    CategoryRouter,
    GroupRouter,
    KindDirRouter,
    KindRouter,
    type PageDefinition,
    StructureDirRouter,
    StructureRouter,
} from "../../lib/output/index.js";
import { getConverter2App, getConverter2Project } from "../programs.js";
import { query } from "../utils.js";
import { DeclarationReflection, type Reflection, ReflectionKind } from "../../lib/models/index.js";

const app = getConverter2App();

const getProject = () => getConverter2Project(["router"], "behavior");

describe("KindRouter", () => {
    test("Creates index page if project has a readme", () => {
        const project = getProject();
        project.readme = [{ kind: "text", text: "text" }];
        const router = new KindRouter(app);

        const pages = router.buildPages(project) as PageDefinition<Reflection>[];
        assert.deepEqual(pages.map((p) => [p.model.getFullName(), p.url]).slice(0, 3), [
            ["typedoc", "index.html"],
            ["typedoc", "modules.html"],
            ["typedoc", "hierarchy.html"],
        ]);
    });

    test("Defines URLs for expected reflections", () => {
        const project = getProject();
        delete project.readme;
        const router = new KindRouter(app);

        const pages = router.buildPages(project) as PageDefinition<Reflection>[];
        assert.deepEqual(
            pages.map((p) => [p.model.getFullName(), p.url]),
            [
                ["typedoc", "index.html"],
                ["typedoc", "hierarchy.html"],
                ["Nested", "modules/Nested.html"],
                ["Nested.refl", "variables/Nested.refl.html"],
                ["Foo", "interfaces/Foo.html"],
                ["Obj", "types/Obj.html"],
                ["ObjArray", "types/ObjArray.html"],
                ["abc", "variables/abc.html"],
                ["func", "functions/func.html"],
                ["Func", "functions/Func-1.html"],
            ],
        );

        const linkable = router.getLinkTargets() as Reflection[];
        assert.deepEqual(
            linkable.map((refl) => [
                refl.getFullName(),
                router.getFullUrl(refl),
            ]),
            [
                ["typedoc", "index.html"],
                ["Nested", "modules/Nested.html"],
                ["Nested.refl", "variables/Nested.refl.html"],
                ["Foo", "interfaces/Foo.html"],
                ["Foo.codeGeneration", "interfaces/Foo.html#codegeneration"],
                ["Foo.iterator", "interfaces/Foo.html#iterator"],
                ["Foo.iterator.iterator", "interfaces/Foo.html#iterator-1"],
                ["Obj", "types/Obj.html"],
                ["Obj.a", "types/Obj.html#a"],
                ["ObjArray", "types/ObjArray.html"],
                ["abc", "variables/abc.html"],
                ["abc.__type.abcProp", "variables/abc.html#abcprop"],
                ["func", "functions/func.html"],
                ["func.func", "functions/func.html#func"],
                ["Func", "functions/Func-1.html"],
                ["Func.Func", "functions/Func-1.html#func"],
            ],
        );
    });

    test("Can retrieve the anchor for a reflection", () => {
        const project = getProject();
        const router = new KindRouter(app);
        router.buildPages(project);

        assert.deepEqual(router.getAnchor(query(project, "Obj")), undefined);
        assert.deepEqual(
            router.getAnchor(query(project, "Foo.codeGeneration")),
            "codegeneration",
        );
    });

    test("Can check if a reflection has its own page", () => {
        const project = getProject();
        const router = new KindRouter(app);
        router.buildPages(project);

        assert.deepEqual(router.hasOwnDocument(query(project, "Obj")), true);
        assert.deepEqual(
            router.hasOwnDocument(query(project, "Foo.codeGeneration")),
            false,
        );

        assert.deepEqual(
            router.hasOwnDocument(
                new DeclarationReflection("dummy", ReflectionKind.Variable),
            ),
            false,
        );
    });

    test("Can get relative URLs between pages", () => {
        const project = getProject();
        const router = new KindRouter(app);
        router.buildPages(project);

        const Foo = query(project, "Foo");
        const codeGen = query(project, "Foo.codeGeneration");
        const iterator = query(project, "Foo.iterator");
        const abc = query(project, "abc");
        const Obj = query(project, "Obj");
        const ObjArray = query(project, "ObjArray");

        assert.deepEqual(router.relativeUrl(Foo, abc), "../variables/abc.html");
        assert.deepEqual(router.relativeUrl(abc, Foo), "../interfaces/Foo.html");
        assert.deepEqual(
            router.relativeUrl(abc, codeGen),
            "../interfaces/Foo.html#codegeneration",
        );

        assert.deepEqual(router.relativeUrl(Obj, ObjArray), "ObjArray.html");
        assert.deepEqual(router.relativeUrl(Foo, codeGen), "#codegeneration");
        assert.deepEqual(router.relativeUrl(iterator, codeGen), "#codegeneration");
        assert.deepEqual(router.relativeUrl(Foo, Foo), "");
    });

    test("Can get a URL to an asset relative to the base", () => {
        const project = getProject();
        const router = new KindRouter(app);
        router.buildPages(project);

        const Foo = query(project, "Foo");

        assert.deepEqual(
            router.baseRelativeUrl(Foo, "assets/search.js"),
            "../assets/search.js",
        );
        assert.deepEqual(
            router.baseRelativeUrl(project, "assets/search.js"),
            "assets/search.js",
        );

        assert.deepEqual(
            router.baseRelativeUrl(Foo, "./"),
            "../",
        );
        assert.deepEqual(
            router.baseRelativeUrl(project, "./"),
            "./",
        );
    });

    test("Can get a full URL to a reflection", () => {
        const project = getProject();
        const router = new KindRouter(app);
        router.buildPages(project);

        const Foo = query(project, "Foo");

        assert.deepEqual(router.getFullUrl(Foo), "interfaces/Foo.html");

        const ObjArray = query(project, "ObjArray");
        assert(ObjArray.type?.type === "array");
        assert(ObjArray.type.elementType.type === "reflection");
        const b = ObjArray.type.elementType.declaration.getChildByName(["b"])!;
        assert.throws(() => router.getFullUrl(b), Error);
    });

    test("Can get the slugger for the appropriate page", () => {
        const project = getProject();
        const router = new KindRouter(app);
        router.buildPages(project);

        const Foo = query(project, "Foo");
        const codeGen = query(project, "Foo.codeGeneration");
        assert(router.getSlugger(Foo) === router.getSlugger(codeGen));
    });

    test("Can link to the modules page", () => {
        const project = getProject();
        project.readme = [{ kind: "text", text: "Needed so we create a modules page" }];
        const router = new KindRouter(app);
        router.buildPages(project);

        const Foo = query(project, "Foo");
        assert.deepEqual(router.relativeUrl(project, project), "modules.html");
        assert.deepEqual(router.relativeUrl(Foo, project), "../modules.html");
    });
});

describe("KindDirRouter", () => {
    test("Defines URLs for expected reflections", () => {
        const project = getProject();
        delete project.readme;
        const router = new KindDirRouter(app);

        const pages = router.buildPages(project) as PageDefinition<Reflection>[];
        assert.deepEqual(
            pages.map((p) => [p.model.getFullName(), p.url]),
            [
                ["typedoc", "index.html"],
                ["typedoc", "hierarchy.html"],
                ["Nested", "modules/Nested/index.html"],
                ["Nested.refl", "variables/Nested.refl/index.html"],
                ["Foo", "interfaces/Foo/index.html"],
                ["Obj", "types/Obj/index.html"],
                ["ObjArray", "types/ObjArray/index.html"],
                ["abc", "variables/abc/index.html"],
                ["func", "functions/func/index.html"],
                ["Func", "functions/Func-1/index.html"],
            ],
        );
    });

    test("Does not include trailing /index.html in full URLs", () => {
        const project = getProject();
        delete project.readme;
        const router = new KindDirRouter(app);
        router.buildPages(project);

        assert.deepEqual(
            router.getFullUrl(query(project, "Nested.refl")),
            "variables/Nested.refl/",
        );
        assert.deepEqual(
            router.getFullUrl(query(project, "Foo.codeGeneration")),
            "interfaces/Foo/#codegeneration",
        );
    });

    test("Does not include trailing /index.html in relative URLs", () => {
        const project = getProject();
        delete project.readme;
        const router = new KindDirRouter(app);
        router.buildPages(project);

        assert.deepEqual(
            router.relativeUrl(
                query(project, "Nested.refl"),
                query(project, "Foo.codeGeneration"),
            ),
            "../../interfaces/Foo/#codegeneration",
        );
    });
});

describe("StructureRouter", () => {
    test("Defines URLs for expected reflections", () => {
        const project = getProject();
        delete project.readme;
        const router = new StructureRouter(app);

        const pages = router.buildPages(project) as PageDefinition<Reflection>[];
        assert.deepEqual(
            pages.map((p) => [p.model.getFullName(), p.url]),
            [
                ["typedoc", "index.html"],
                ["typedoc", "hierarchy.html"],
                ["Nested", "Nested.html"],
                ["Nested.refl", "Nested/refl.html"],
                ["Foo", "Foo.html"],
                ["Obj", "Obj.html"],
                ["ObjArray", "ObjArray.html"],
                ["abc", "abc.html"],
                ["func", "func.html"],
                ["Func", "Func-1.html"],
            ],
        );
    });
});

describe("StructureDirRouter", () => {
    test("Defines URLs for expected reflections", () => {
        const project = getProject();
        delete project.readme;
        const router = new StructureDirRouter(app);

        const pages = router.buildPages(project) as PageDefinition<Reflection>[];
        assert.deepEqual(
            pages.map((p) => [p.model.getFullName(), p.url]),
            [
                ["typedoc", "index.html"],
                ["typedoc", "hierarchy.html"],
                ["Nested", "Nested/index.html"],
                ["Nested.refl", "Nested/refl/index.html"],
                ["Foo", "Foo/index.html"],
                ["Obj", "Obj/index.html"],
                ["ObjArray", "ObjArray/index.html"],
                ["abc", "abc/index.html"],
                ["func", "func/index.html"],
                ["Func", "Func-1/index.html"],
            ],
        );
    });

    test("Does not include trailing /index.html in full URLs", () => {
        const project = getProject();
        delete project.readme;
        const router = new StructureDirRouter(app);
        router.buildPages(project);

        assert.deepEqual(router.getFullUrl(query(project, "Nested.refl")), "Nested/refl/");
        assert.deepEqual(
            router.getFullUrl(query(project, "Foo.codeGeneration")),
            "Foo/#codegeneration",
        );
    });

    test("Does not include trailing /index.html in relative URLs", () => {
        const project = getProject();
        delete project.readme;
        const router = new StructureDirRouter(app);
        router.buildPages(project);

        assert.deepEqual(
            router.relativeUrl(
                query(project, "Nested.refl"),
                query(project, "Foo.codeGeneration"),
            ),
            "../../Foo/#codegeneration",
        );

        assert.deepEqual(
            router.relativeUrl(
                query(project, "Nested"),
                query(project, "Nested.refl"),
            ),
            "refl/",
        );

        assert.deepEqual(router.relativeUrl(query(project, "Nested.refl"), query(project, "Nested")), "../");
    });
});

describe("GroupRouter", () => {
    test("Defines URLs for expected reflections", () => {
        const project = getProject();
        delete project.readme;
        const router = new GroupRouter(app);

        const pages = router.buildPages(project) as PageDefinition<Reflection>[];
        assert.deepEqual(
            pages.map((p) => [p.model.getFullName(), p.url]),
            [
                ["typedoc", "index.html"],
                ["typedoc", "hierarchy.html"],
                ["Nested", "Namespaces/Nested.html"],
                ["Nested.refl", "Variables/Nested.refl.html"],
                ["Foo", "Interfaces/Foo.html"],
                ["Obj", "Type_Aliases/Obj.html"],
                ["ObjArray", "Type_Aliases/ObjArray.html"],
                ["abc", "Abc/Group/abc.html"],
                ["func", "Functions/func.html"],
                ["Func", "Functions/Func-1.html"],
            ],
        );
    });
});

describe("CategoryRouter", () => {
    test("Defines URLs for expected reflections", () => {
        const project = getProject();
        delete project.readme;
        const router = new CategoryRouter(app);

        const pages = router.buildPages(project) as PageDefinition<Reflection>[];
        assert.deepEqual(
            pages.map((p) => [p.model.getFullName(), p.url]),
            [
                ["typedoc", "index.html"],
                ["typedoc", "hierarchy.html"],
                ["Nested", "Other/Nested.html"],
                ["Nested.refl", "Other/Nested.refl.html"],
                ["Foo", "Other/Foo.html"],
                ["Obj", "CustomCat/Obj.html"],
                ["ObjArray", "Other/ObjArray.html"],
                ["abc", "Other/abc.html"],
                ["func", "Other/func.html"],
                ["Func", "Other/Func-1.html"],
            ],
        );
    });
});
