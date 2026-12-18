import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { EventDispatcher } from "#utils";

describe("EventDispatcher", () => {
    test("Works in simple cases", () => {
        const emitter = new EventDispatcher<{ a: [] }>();

        let calls = 0;
        emitter.on("a", () => {
            calls++;
        });
        assert.deepEqual(calls, 0);

        emitter.trigger("a");
        assert.deepEqual(calls, 1);
        emitter.trigger("a");
        assert.deepEqual(calls, 2);
    });

    test("Allows removing listeners", () => {
        const emitter = new EventDispatcher<{ a: [] }>();

        let calls = 0;
        const listener = () => {
            calls++;
        };
        emitter.off("a", listener);
        assert.deepEqual(calls, 0);

        emitter.trigger("a");
        assert.deepEqual(calls, 0);
    });

    test("Works correctly with missing listeners", () => {
        const emitter = new EventDispatcher<{ a: [] }>();

        let calls = 0;
        const listener = () => {
            calls++;
        };
        emitter.on("a", () => {
            calls++;
        });
        emitter.off("a", listener);

        emitter.trigger("a");
        assert.deepEqual(calls, 1);
    });

    test("Works if a listener is removed while emitting", () => {
        const emitter = new EventDispatcher<{ a: [] }>();

        let calls = 0;
        emitter.on("a", function rem() {
            calls++;
            emitter.off("a", rem);
        });
        emitter.on("a", () => {
            calls++;
        });
        assert.deepEqual(calls, 0);

        emitter.trigger("a");
        assert.deepEqual(calls, 2);
        emitter.trigger("a");
        assert.deepEqual(calls, 3);
    });

    test("Calls listeners according to their priority", () => {
        const emitter = new EventDispatcher<{ a: [] }>();

        const calls: number[] = [];
        emitter.on("a", () => calls.push(3), 25);
        emitter.on("a", () => calls.push(1), 50);
        emitter.on("a", () => calls.push(2), 50);

        emitter.trigger("a");
        assert.deepEqual(calls, [1, 2, 3]);
    });
});
