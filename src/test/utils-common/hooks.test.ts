import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { EventHooks } from "#utils";

describe("EventHooks", () => {
    test("Works in simple cases", () => {
        const emitter = new EventHooks<{ a: [] }, void>();

        let calls = 0;
        emitter.on("a", () => {
            calls++;
        });
        assert.deepEqual(calls, 0);

        emitter.emit("a");
        assert.deepEqual(calls, 1);
        emitter.emit("a");
        assert.deepEqual(calls, 2);
    });

    test("Works with once", () => {
        const emitter = new EventHooks<{ a: [] }, void>();

        let calls = 0;
        emitter.once("a", () => {
            calls++;
        });
        assert.deepEqual(calls, 0);

        emitter.emit("a");
        assert.deepEqual(calls, 1);
        emitter.emit("a");
        assert.deepEqual(calls, 1);
    });

    test("Allows removing listeners", () => {
        const emitter = new EventHooks<{ a: [] }, void>();

        let calls = 0;
        const listener = () => {
            calls++;
        };
        emitter.once("a", listener);
        emitter.off("a", listener);
        assert.deepEqual(calls, 0);

        emitter.emit("a");
        assert.deepEqual(calls, 0);
    });

    test("Works correctly with missing listeners", () => {
        const emitter = new EventHooks<{ a: [] }, void>();

        let calls = 0;
        const listener = () => {
            calls++;
        };
        emitter.on("a", () => {
            calls++;
        });
        emitter.off("a", listener);

        emitter.emit("a");
        assert.deepEqual(calls, 1);
    });

    test("Works if a listener is removed while emitting", () => {
        const emitter = new EventHooks<{ a: [] }, void>();

        let calls = 0;
        emitter.on("a", function rem() {
            calls++;
            emitter.off("a", rem);
        });
        emitter.on("a", () => {
            calls++;
        });
        assert.deepEqual(calls, 0);

        emitter.emit("a");
        assert.deepEqual(calls, 2);
        emitter.emit("a");
        assert.deepEqual(calls, 3);
    });

    test("Collects the results of listeners", () => {
        const emitter = new EventHooks<{ a: [] }, number>();

        emitter.on("a", () => 1);
        emitter.on("a", () => 2);

        assert.deepEqual(emitter.emit("a"), [1, 2]);
    });

    test("Calls listeners according to their order", () => {
        const emitter = new EventHooks<{ a: [] }, number>();

        emitter.on("a", () => 1, 100);
        emitter.on("a", () => 2);

        assert.deepEqual(emitter.emit("a"), [2, 1]);
    });

    test("Has a working momento mechanism", () => {
        const emitter = new EventHooks<{ a: [] }, number>();

        emitter.on("a", () => 1);
        const momento = emitter.saveMomento();
        emitter.on("a", () => 2);

        assert.deepEqual(emitter.emit("a"), [1, 2]);

        emitter.restoreMomento(momento);
        assert.deepEqual(emitter.emit("a"), [1]);
    });
});
