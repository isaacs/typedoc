import * as ts from "./ts.js";
import { isDir, isFile, readFile } from "./fs.js";
import { dirname, join } from "path";
import { createRequire } from "module";
import type { Logger } from "#utils";
import { diagnostic, diagnostics } from "./loggers.js";

export function findTsConfigFile(
    path: string,
    usedFile?: (path: string) => void,
): string | undefined {
    let fileToRead: string | undefined = path;
    if (isDir(fileToRead)) {
        fileToRead = findConfigFile(
            path,
            (file) => (usedFile?.(file), isFile(file)),
        );
    }

    if (!fileToRead || !isFile(fileToRead)) {
        return;
    }

    return fileToRead;
}

function findConfigFile(dir: string, fileExists: (file: string) => boolean): string | undefined {
    for (;;) {
        const file = join(dir, "tsconfig.json");
        if (fileExists(file)) {
            return file;
        }
        const parent = dirname(dir);
        if (parent === dir) {
            return;
        }
        dir = parent;
    }
}

/**
 * Reads a JSON file which may contain comments and trailing commas.
 */
export function readJsonConfigFile(file: string, read: (file: string) => string = readFile): ts.ReadConfigFileResponse {
    let text: string;
    try {
        text = read(file);
    } catch {
        return ts.getApi().readConfigFile(file);
    }
    return ts.getApi().parseConfigFileTextToJson(file, text);
}

// We don't need recursive read checks because that would cause a diagnostic
// when reading the tsconfig for compiler options, which happens first, and we bail before
// doing this in that case.
export function getTypeDocOptionsFromTsConfig(file: string): any {
    const { config, error }: { config: any; error?: ts.Diagnostic } = readJsonConfigFile(file);

    const result = {};

    if (error) {
        return result;
    }

    if ("extends" in config) {
        const resolver = createRequire(file);
        const extended = Array.isArray(config.extends)
            ? config.extends.map(String)
            : [String(config.extends)];

        for (const extendedFile of extended) {
            let resolvedParent: string;
            try {
                resolvedParent = resolver.resolve(extendedFile);
            } catch {
                continue;
            }
            Object.assign(
                result,
                getTypeDocOptionsFromTsConfig(resolvedParent),
            );
        }
    }

    if ("typedocOptions" in config) {
        Object.assign(result, config.typedocOptions);
    }

    return result;
}

const tsConfigCache: Record<string, ts.ParsedCommandLine | undefined> = {};

export function readTsConfig(
    path: string,
    logger: Logger,
): ts.ParsedCommandLine | undefined {
    if (tsConfigCache[path]) {
        return tsConfigCache[path];
    }

    const { error } = ts.getApi().readConfigFile(path);
    if (error) {
        diagnostic(logger, error);
        return;
    }

    const parsed = ts.getApi().parseConfigFile(path);

    diagnostics(logger, parsed.errors);

    tsConfigCache[path] = parsed;
    return parsed;
}
