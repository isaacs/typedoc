// Tests the `toString` functionality of the type models

import * as T from "../../lib/models/types.js";
import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { ProjectReflection } from "../../lib/models/index.js";
import { FileRegistry } from "../../lib/models/FileRegistry.js";

describe("Type.toString", () => {
    describe("Union types", () => {
        test("Does not wrap simple types", () => {
            const type = new T.UnionType([
                new T.LiteralType(1),
                new T.LiteralType(BigInt("1")),
            ]);

            assert.equal(type.toString(), "1 | 1n");
        });

        test("Does not wrap intersection types", () => {
            const type = new T.UnionType([
                new T.IntersectionType([
                    new T.LiteralType(1),
                    new T.LiteralType(2),
                ]),
                new T.LiteralType(3),
            ]);

            assert.equal(type.toString(), "1 & 2 | 3");
        });

        test("Wraps conditional types", () => {
            const type = new T.UnionType([
                new T.ConditionalType(
                    new T.LiteralType(1),
                    new T.LiteralType(2),
                    new T.LiteralType(3),
                    new T.LiteralType(4),
                ),
                new T.LiteralType(5),
            ]);
            assert.equal(type.toString(), "(1 extends 2 ? 3 : 4) | 5");
        });
    });

    describe("Intersection types", () => {
        test("Does not wrap simple types", () => {
            const type = new T.IntersectionType([
                new T.LiteralType(1),
                new T.LiteralType(BigInt("1")),
            ]);

            assert.equal(type.toString(), "1 & 1n");
        });

        test("Wraps union types", () => {
            const type = new T.IntersectionType([
                new T.UnionType([new T.LiteralType(1), new T.LiteralType(2)]),
                new T.LiteralType(3),
            ]);

            assert.equal(type.toString(), "(1 | 2) & 3");
        });

        test("Wraps conditional types", () => {
            const type = new T.IntersectionType([
                new T.ConditionalType(
                    new T.LiteralType(1),
                    new T.LiteralType(2),
                    new T.LiteralType(3),
                    new T.LiteralType(4),
                ),
                new T.LiteralType(5),
            ]);

            assert.equal(type.toString(), "(1 extends 2 ? 3 : 4) & 5");
        });
    });

    describe("Conditional types", () => {
        test("Wraps union types", () => {
            const type = new T.ConditionalType(
                new T.UnionType([new T.LiteralType(1), new T.LiteralType(2)]),
                new T.LiteralType("ext"),
                new T.LiteralType("true"),
                new T.LiteralType("false"),
            );
            assert.equal(type.toString(), '(1 | 2) extends "ext" ? "true" : "false"');
        });

        test("Wraps intersection types", () => {
            const type = new T.ConditionalType(
                new T.IntersectionType([
                    new T.LiteralType(1),
                    new T.LiteralType(2),
                ]),
                new T.LiteralType("ext"),
                new T.LiteralType("true"),
                new T.LiteralType("false"),
            );
            assert.equal(type.toString(), '(1 & 2) extends "ext" ? "true" : "false"');
        });
    });

    describe("Array types", () => {
        test("Does not wrap other array types", () => {
            const type = new T.ArrayType(
                new T.ArrayType(new T.IntrinsicType("string")),
            );
            assert.equal(type.toString(), "string[][]");
        });

        test("Wraps union types", () => {
            const type = new T.ArrayType(
                new T.UnionType([new T.LiteralType(1), new T.LiteralType(2)]),
            );
            assert.equal(type.toString(), "(1 | 2)[]");
        });

        test("Wraps intersection types", () => {
            const type = new T.ArrayType(
                new T.IntersectionType([
                    new T.LiteralType(1),
                    new T.LiteralType(2),
                ]),
            );
            assert.equal(type.toString(), "(1 & 2)[]");
        });
    });

    describe("Unknown types", () => {
        const type = new T.UnknownType("foo");

        test("Should not be wrapped when root level", () => {
            assert.equal(type.toString(), "foo");
        });

        test("Should be wrapped everywhere", () => {
            const arr = new T.ArrayType(type);
            assert.equal(arr.toString(), "(foo)[]");

            const union = new T.UnionType([type, type]);
            assert.equal(union.toString(), "(foo) | (foo)");

            const intersection = new T.IntersectionType([type, type]);
            assert.equal(intersection.toString(), "(foo) & (foo)");
        });
    });

    describe("Indexed access types", () => {
        test("Renders", () => {
            const type = new T.IndexedAccessType(
                new T.IntrinsicType("string"),
                new T.LiteralType("length"),
            );

            assert.equal(type.toString(), 'string["length"]');
        });
    });

    describe("Inferred types", () => {
        test("Renders", () => {
            const type = new T.InferredType("TFoo");
            assert.equal(type.toString(), "infer TFoo");
        });

        test("Renders with a constraint", () => {
            const type = new T.InferredType("TFoo", new T.LiteralType(123));
            assert.equal(type.toString(), "infer TFoo extends 123");
        });
    });

    describe("Mapped types", () => {
        test("Renders a simple case", () => {
            const type = new T.MappedType(
                "K",
                new T.LiteralType(1),
                new T.LiteralType(2),
                undefined,
                undefined,
                undefined,
            );
            assert.equal(type.toString(), "{ [K in 1]: 2 }");
        });

        test("Renders with readonly modifiers", () => {
            const type = new T.MappedType(
                "K",
                new T.LiteralType(1),
                new T.LiteralType(2),
                "+",
                undefined,
                undefined,
            );
            assert.equal(type.toString(), "{ readonly [K in 1]: 2 }");

            const type2 = new T.MappedType(
                "K",
                new T.LiteralType(1),
                new T.LiteralType(2),
                "-",
                undefined,
                undefined,
            );
            assert.equal(type2.toString(), "{ -readonly [K in 1]: 2 }");
        });

        test("Renders with optional modifiers", () => {
            const type = new T.MappedType(
                "K",
                new T.LiteralType(1),
                new T.LiteralType(2),
                undefined,
                "+",
                undefined,
            );
            assert.equal(type.toString(), "{ [K in 1]?: 2 }");

            const type2 = new T.MappedType(
                "K",
                new T.LiteralType(1),
                new T.LiteralType(2),
                undefined,
                "-",
                undefined,
            );
            assert.equal(type2.toString(), "{ [K in 1]-?: 2 }");
        });

        test("Renders with name modifiers", () => {
            const type = new T.MappedType(
                "K",
                new T.LiteralType(1),
                new T.LiteralType(2),
                undefined,
                undefined,
                new T.LiteralType(3),
            );
            assert.equal(type.toString(), "{ [K in 1 as 3]: 2 }");
        });
    });

    describe("Optional type", () => {
        test("Renders a simple case", () => {
            const type = new T.OptionalType(new T.LiteralType(1));
            assert.equal(type.toString(), "1?");
        });

        test("Wraps intersections", () => {
            const type = new T.OptionalType(
                new T.IntersectionType([
                    new T.LiteralType(1),
                    new T.LiteralType(2),
                ]),
            );
            assert.equal(type.toString(), "(1 & 2)?");
        });

        test("Wraps type operators", () => {
            const type = new T.OptionalType(
                new T.TypeOperatorType(new T.LiteralType(1), "keyof"),
            );
            assert.equal(type.toString(), "(keyof 1)?");
        });

        test("Does not wrap type query", () => {
            const project = new ProjectReflection("test", new FileRegistry());
            const type = new T.OptionalType(
                new T.QueryType(
                    T.ReferenceType.createBrokenReference("X", project, undefined),
                ),
            );
            assert.equal(type.toString(), "typeof X?");
        });
    });

    describe("Tuple", () => {
        test("Works with members", () => {
            const type = new T.TupleType([
                new T.OptionalType(new T.LiteralType(123)),
            ]);
            assert.equal(type.toString(), "[123?]");
        });
    });

    describe("Type operator", () => {
        test("Does not wrap type query", () => {
            const project = new ProjectReflection("test", new FileRegistry());
            const type = new T.TypeOperatorType(
                new T.QueryType(
                    T.ReferenceType.createBrokenReference("X", project, undefined),
                ),
                "keyof",
            );
            assert.equal(type.toString(), "keyof typeof X");
        });
    });

    describe("Predicate type", () => {
        test("Works without a type", () => {
            const type = new T.PredicateType("X", true, undefined);
            assert.equal(type.toString(), "asserts X");
        });

        test("Works with a type", () => {
            const type = new T.PredicateType("X", false, new T.LiteralType(1));
            assert.equal(type.toString(), "X is 1");
        });

        test("Works with asserts", () => {
            const type = new T.PredicateType("X", true, new T.LiteralType(1));
            assert.equal(type.toString(), "asserts X is 1");
        });
    });

    describe("Rest type", () => {
        test("Does not wrap simple types", () => {
            const type = new T.RestType(new T.ArrayType(new T.LiteralType(1)));
            assert.equal(type.toString(), "...1[]");
        });
    });

    describe("Template literal type", () => {
        test("Renders", () => {
            const type = new T.TemplateLiteralType("a", [
                [new T.IntrinsicType("string"), "b"],
            ]);
            assert.equal(type.toString(), "`a${string}b`");
        });
    });
});
