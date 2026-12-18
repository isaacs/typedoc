/**
 * The TypeScript 7 API, in one namespace. TypeScript 7 splits its API
 * into `typescript/ast` (syntax) and `typescript/sync` (the client of
 * the compiler process).
 */
import {
    type Declaration,
    getLeadingCommentRanges,
    isBinaryExpression,
    isIdentifier,
    isPropertyAccessExpression,
    type JSDoc,
    type JSDocTag,
    type Node,
    NodeFlags,
    SyntaxKind,
    type TypeAliasDeclaration,
} from "typescript/ast";
import { API, type Diagnostic, type Program, type Symbol } from "typescript/sync";

export { version, versionMajorMinor } from "typescript";
export * from "typescript/ast";
export * from "typescript/sync";

let api: API | undefined;

/**
 * The connection to the TypeScript compiler process. The first call
 * starts the process.
 */
export function getApi(): API {
    return api ??= new API();
}

/**
 * Gets the diagnostics which stop a program from being correct.
 */
export function getPreEmitDiagnostics(program: Program): Diagnostic[] {
    return [
        ...program.getConfigFileParsingDiagnostics(),
        ...program.getProgramDiagnostics(),
        ...program.getSyntacticDiagnostics(),
        ...program.getGlobalDiagnostics(),
        ...program.getSemanticDiagnostics(),
    ];
}

/**
 * Gets the declarations of a symbol as nodes. The API gives handles,
 * and each handle loads the source file of its node.
 */
export function getDeclarations(symbol: Symbol | undefined): Declaration[] {
    return symbol?.declarations
        .map((d) => d.resolve())
        .filter((d) => d !== undefined)
        .map(getAssignmentTarget) ?? [];
}

export function getValueDeclaration(symbol: Symbol | undefined): Declaration | undefined {
    const declaration = symbol?.valueDeclaration?.resolve();
    return declaration && getAssignmentTarget(declaration);
}

/**
 * The declaration of a property which an assignment makes, for example
 * `fn.prop = 1`, is the assignment. TypeDoc uses the property access
 * (`fn.prop`) as the declaration, because it has the name. The
 * declaration of `module.exports = x` stays as the assignment.
 */
function getAssignmentTarget(declaration: Declaration): Declaration {
    if (
        isBinaryExpression(declaration) &&
        isPropertyAccessExpression(declaration.left) &&
        !(isIdentifier(declaration.left.expression) &&
            declaration.left.expression.text === "module" &&
            declaration.left.name.text === "exports")
    ) {
        return declaration.left as Node as Declaration;
    }
    return declaration;
}

/**
 * Gets the symbol that the binder made for a declaration node.
 * Returns undefined for nodes which are not from a source file.
 */
export function getSymbolOfNode(node: Node): Symbol | undefined {
    if (node.pos < 0) return;
    return getApi().getSymbol(node);
}

/**
 * Gets the text of a node. Nodes which the checker makes have no source
 * text, so the printer makes it.
 */
export function getNodeText(node: Node): string {
    return node.pos < 0 ? getApi().printer.printNode(node) : node.getText();
}

/**
 * In a JavaScript file, the parser makes declaration nodes from JSDoc
 * tags. Gets the JSDoc comment that such a node came from.
 */
/**
 * Gets the position where the text of a JSDoc comment starts.
 * `pos` can be before that position. The result is undefined if
 * the node is not a comment in the source text. The parser makes
 * nodes of that type for reparsed declarations.
 */
export function getJSDocStart(doc: JSDoc): number | undefined {
    const text = doc.getSourceFile().text;
    return getLeadingCommentRanges(text, doc.pos)?.find((range) => range.end === doc.end)?.pos;
}

export function getReparsedJSDoc(node: Node): JSDoc | undefined {
    if (!(node.flags & NodeFlags.Reparsed)) return;
    const find = (host: Node) =>
        host.jsDoc?.find((doc) => doc.pos <= node.pos && node.pos < doc.end && getJSDocStart(doc) !== undefined);

    for (let host: Node | undefined = node; host; host = host.parent as Node | undefined) {
        let result = find(host);
        if (!result && host.flags & NodeFlags.Reparsed) {
            // The parser puts the node before the node which has the comment.
            (host.parent as Node | undefined)?.forEachChild((sibling) => {
                result ||= find(sibling);
            });
        }
        if (result) return result;
    }
}

const reparsedTagKinds: Partial<Record<SyntaxKind, SyntaxKind[]>> = {
    [SyntaxKind.JSTypeAliasDeclaration]: [SyntaxKind.JSDocTypedefTag, SyntaxKind.JSDocCallbackTag],
    [SyntaxKind.PropertySignature]: [SyntaxKind.JSDocPropertyTag],
    [SyntaxKind.Parameter]: [SyntaxKind.JSDocParameterTag],
    [SyntaxKind.TypeParameter]: [SyntaxKind.JSDocTemplateTag],
};

/**
 * Gets the JSDoc tag that the parser made a declaration node from.
 */
export function getReparsedJSDocTag(node: Node): JSDocTag | undefined {
    const kinds = reparsedTagKinds[node.kind];
    const jsDoc = kinds && getReparsedJSDoc(node);
    if (!jsDoc) return;

    let result: JSDocTag | undefined;
    const visit = (child: Node) => {
        if (result) return;
        if (
            kinds.includes(child.kind) &&
            // A template tag can declare more than one type parameter.
            (child.kind === SyntaxKind.JSDocTemplateTag
                ? child.pos <= node.pos && node.pos < child.end
                : child.pos === node.pos)
        ) {
            result = child as JSDocTag;
            return;
        }
        child.forEachChild(visit);
    };
    jsDoc.forEachChild(visit);
    return result;
}

/**
 * The declaration which the parser makes from a `@typedef` or
 * `@callback` tag in a JavaScript file.
 */
export interface JSTypeAliasDeclaration extends Omit<TypeAliasDeclaration, "kind"> {
    readonly kind: SyntaxKind.JSTypeAliasDeclaration;
}

/**
 * `isTypeAliasDeclaration` is also true for this kind of node.
 */
export function isJSTypeAliasDeclaration(node: Node): node is JSTypeAliasDeclaration {
    return node.kind === SyntaxKind.JSTypeAliasDeclaration;
}
