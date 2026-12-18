import { ts } from "#node-utils";
import { assert, describe, test } from "ubqtest";
import "../setup.js";
import { Logger, Options, TSConfigReader } from "../../lib/index.js";
import { join } from "path";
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

        const program = ts.getApi().createProgram(
            options.getFileNames(),
            options.getCompilerOptions(logger),
        );
        const project = program.getProject();

        const sf = program.getSourceFile(defaultLocaleTs);
        assert(sf, "Failed to get source file");

        const moduleSymbol = project.checker.getSymbolAtLocation(sf)!;
        const translatable = moduleSymbol.getExports().get(
            "default" as ts.__String,
        );
        assert(translatable, "Failed to get translatable symbol");

        const declaration = ts.getValueDeclaration(translatable);
        assert(declaration && ts.isExportAssignment(declaration));
        assert(ts.isAsExpression(declaration.expression));
        assert(
            ts.isObjectLiteralExpression(
                declaration.expression.expression,
            ),
        );
        const translatableObj = declaration.expression.expression;

        translatableObj.forEachChild((child) => {
            assert(ts.isPropertyAssignment(child));
            const refs = project.languageService
                .getReferencedSymbolsForNode(child.name, child.name.getStart())
                .flatMap((entry) => entry.references)
                .map((ref) => ref.resolve()?.getSourceFile().fileName ?? "");
            const refCount = refs.filter(
                (fileName) =>
                    !/locales\/.*\.cts$/.test(fileName) &&
                    !fileName.endsWith("translatable.ts"),
            ).length;
            assert(
                refCount,
                `Translatable key ${child.name.getText()} is not referenced.`,
            );
        });

        program.dispose();
    });
});
