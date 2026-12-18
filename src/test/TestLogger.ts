import { Logger, LogLevel } from "#utils";
import { assert } from "ubqtest";
import "./setup.js";

const levelMap: Record<LogLevel, string> = {
    [LogLevel.None]: "none: ",
    [LogLevel.Error]: "error: ",
    [LogLevel.Warn]: "warn: ",
    [LogLevel.Info]: "info: ",
    [LogLevel.Verbose]: "debug: ",
};

export class TestLogger extends Logger {
    messages: string[] = [];

    reset() {
        this.resetErrors();
        this.resetWarnings();
        this.messages = [];
    }

    expectMessage(message: string) {
        const regex = createRegex(message);
        const index = this.messages.findIndex((m) => regex.test(m));
        assert(
            index !== -1,
            `Expected "${message}" to be logged. The logged messages were:\n\t${
                this.messages.join("\n\t") || "(none logged)"
            }`,
        );
        this.messages.splice(index, 1);
    }

    expectNoMessage(message: string) {
        const regex = createRegex(message);
        const index = this.messages.findIndex((m) => regex.test(m));
        assert(
            index === -1,
            `Expected "${message}" to not be logged. The logged messages were:\n\t${this.messages.join("\n\t")}`,
        );
    }

    expectNoOtherMessages() {
        const messages = this.messages.filter((msg) => !msg.startsWith("debug"));

        assert(
            messages.length === 0,
            `Expected no other messages to be logged. The logged messages were:\n\t${
                this.messages.join(
                    "\n\t",
                )
            }`,
        );
    }

    override log(message: string, level: LogLevel): void {
        super.log(message, level);
        this.messages.push(levelMap[level] + message);
    }
}

function createRegex(s: string) {
    return new RegExp(
        [
            "^",
            s.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[\\s\\S]*"),
            "$",
        ].join(""),
    );
}
