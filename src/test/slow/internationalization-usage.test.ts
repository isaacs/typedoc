import ts from "typescript";
import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { Logger, Options, TSConfigReader } from "../../lib/index.js";
import { join } from "path";
import { existsSync, readFileSync } from "fs";
import { fileURLToPath } from "url";

describe("Internationalization", () => {
    test("Does not include strings in translatable object which are unused", () => {
        const options = new Options();
        options.setValue("tsconfig", "src/lib");
        const tsconfigReader = new TSConfigReader();
        const logger = new Logger();
        tsconfigReader.read(options, logger, process.cwd());

        const defaultLocaleTs = join(
            fileURLToPath(import.meta.url),
            "../../../lib/internationalization/locales/en.ts",
        );

        const host: ts.LanguageServiceHost = {
            getScriptFileNames: () => options.getFileNames().slice(),
            getScriptVersion: () => "unused",
            getScriptSnapshot: (fileName) => {
                if (!existsSync(fileName)) return undefined;
                return ts.ScriptSnapshot.fromString(
                    readFileSync(fileName, "utf-8"),
                );
            },
            getCurrentDirectory: () => process.cwd(),
            getCompilationSettings: () => options.getCompilerOptions(logger),
            getDefaultLibFileName: (opts) => ts.getDefaultLibFilePath(opts),
            fileExists: ts.sys.fileExists,
            readFile: ts.sys.readFile,
            readDirectory: ts.sys.readDirectory,
            directoryExists: ts.sys.directoryExists,
            getDirectories: ts.sys.getDirectories,
        };

        const service = ts.createLanguageService(
            host,
            ts.createDocumentRegistry(),
        );

        const program = service.getProgram();
        assert(program, "Failed to get program for i18n analysis");

        const sf = program.getSourceFile(defaultLocaleTs);
        assert(sf, "Failed to get source file");

        const moduleSymbol = program.getTypeChecker().getSymbolAtLocation(sf)!;
        const translatable = moduleSymbol.exports?.get(
            "default" as ts.__String,
        );
        assert(translatable, "Failed to get translatable symbol");

        assert(ts.isExportAssignment(translatable.valueDeclaration!));
        assert(ts.isAsExpression(translatable.valueDeclaration.expression));
        assert(
            ts.isObjectLiteralExpression(
                translatable.valueDeclaration.expression.expression,
            ),
        );
        const translatableObj = translatable.valueDeclaration.expression.expression;

        translatableObj.forEachChild((child) => {
            assert(ts.isPropertyAssignment(child));
            const refs = service.getReferencesAtPosition(
                sf.fileName,
                child.getStart(),
            );
            const refCount = refs?.filter(
                (ref) =>
                    !/locales\/.*\.cts$/.test(ref.fileName) &&
                    !ref.fileName.endsWith("translatable.ts"),
            ).length ?? 0;
            assert(
                refCount,
                `Translatable key ${child.name.getText()} is not referenced.`,
            );
        });

        service.dispose();
    });
});
