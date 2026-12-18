// Converter functions for types which JSDoc comments define
// @typedef
// @callback
// TypeScript makes a JSTypeAliasDeclaration node from each of these tags.

import { ok } from "assert";
import { ts } from "#node-utils";
import { DeclarationReflection, IntrinsicType, ReflectionKind, ReflectionType, SignatureReflection } from "#models";
import type { Context } from "./context.js";
import { ConverterEvents } from "./converter-events.js";
import {
    convertConstructSignatures,
    convertParameterNodes,
    convertTypeParameterNodes,
    createSignature,
} from "./factories/signature.js";
import { i18n } from "#utils";
import { convertIndexSignatures } from "./factories/index-signature.js";

// This is almost convertTypeAliasAsInterface, but unfortunately needs to be separate
// due to comments being different in JSDoc comments
function convertJsDocAliasAsInterface(
    context: Context,
    symbol: ts.Symbol,
    exportSymbol: ts.Symbol | undefined,
    declaration: ts.JSTypeAliasDeclaration,
): undefined {
    const reflection = context.createDeclarationReflection(
        ReflectionKind.Interface,
        symbol,
        exportSymbol,
    );
    context.finalizeDeclarationReflection(reflection);
    const rc = context.withScope(reflection);

    const type = context.checker.getDeclaredTypeOfSymbol(symbol);

    if (type.flags & ts.TypeFlags.Union) {
        context.logger.warn(
            i18n.converting_union_as_interface(),
            declaration,
        );
    }

    // Interfaces have properties
    for (const prop of type.getProperties()) {
        context.converter.convertSymbol(rc, prop);
    }

    // And type parameters
    convertTemplateParameters(rc, declaration);

    // And maybe call signatures
    context.checker
        .getSignaturesOfType(type, ts.SignatureKind.Call)
        .forEach((sig) => createSignature(rc, ReflectionKind.CallSignature, sig, symbol));

    // And maybe constructor signatures
    convertConstructSignatures(rc, symbol);

    // And finally, index signatures
    convertIndexSignatures(rc, type);
}

export function convertJsDocAlias(
    context: Context,
    symbol: ts.Symbol,
    declaration: ts.JSTypeAliasDeclaration,
    exportSymbol?: ts.Symbol,
) {
    const tag = ts.getReparsedJSDocTag(declaration);
    ok(tag && (ts.isJSDocTypedefTag(tag) || ts.isJSDocCallbackTag(tag)));

    if (ts.isJSDocCallbackTag(tag)) {
        convertJsDocCallback(context, symbol, declaration, tag, exportSymbol);
        return;
    }

    if (
        tag.typeExpression &&
        ts.isJSDocTypeLiteral(tag.typeExpression)
    ) {
        convertJsDocInterface(context, declaration, tag, symbol, exportSymbol);
        return;
    }

    const comment = context.getJsDocComment(tag);
    if (comment?.hasModifier("@interface")) {
        return convertJsDocAliasAsInterface(
            context,
            symbol,
            exportSymbol,
            declaration,
        );
    }

    // If the typedef tag is just referring to another type-space symbol, with no type parameters
    // or appropriate forwarding type parameters, then we treat it as a re-export instead of creating
    // a type alias with an import type.
    const aliasedSymbol = getTypedefReExportTarget(context, declaration);
    if (aliasedSymbol) {
        context.converter.convertSymbol(
            context,
            aliasedSymbol,
            exportSymbol ?? symbol,
        );
        return;
    }

    const reflection = context.createDeclarationReflection(
        ReflectionKind.TypeAlias,
        symbol,
        exportSymbol,
    );
    reflection.comment = comment;

    reflection.type = context.converter.convertType(
        context.withScope(reflection),
        declaration.type,
    );

    convertTemplateParameters(
        context.withScope(reflection),
        declaration,
    );

    context.finalizeDeclarationReflection(reflection);
}

function convertJsDocCallback(
    context: Context,
    symbol: ts.Symbol,
    declaration: ts.JSTypeAliasDeclaration,
    tag: ts.JSDocCallbackTag,
    exportSymbol?: ts.Symbol,
) {
    const alias = context.createDeclarationReflection(
        ReflectionKind.TypeAlias,
        symbol,
        exportSymbol,
    );
    alias.comment = context.getJsDocComment(tag);
    context.finalizeDeclarationReflection(alias);

    const ac = context.withScope(alias);

    ok(ts.isFunctionTypeNode(declaration.type));
    alias.type = convertJsDocSignature(ac, declaration.type);
    convertTemplateParameters(ac, declaration);
}

function convertJsDocInterface(
    context: Context,
    declaration: ts.JSTypeAliasDeclaration,
    tag: ts.JSDocTypedefTag,
    symbol: ts.Symbol,
    exportSymbol?: ts.Symbol,
) {
    const reflection = context.createDeclarationReflection(
        ReflectionKind.Interface,
        symbol,
        exportSymbol,
    );
    reflection.comment = context.getJsDocComment(tag);
    context.finalizeDeclarationReflection(reflection);

    const rc = context.withScope(reflection);

    const type = context.checker.getDeclaredTypeOfSymbol(symbol);
    for (const s of type.getProperties()) {
        context.converter.convertSymbol(rc, s);
    }

    convertTemplateParameters(rc, declaration);
}

function convertJsDocSignature(context: Context, node: ts.FunctionTypeNode) {
    const symbol = context.getSymbolAtLocation(node) ?? ts.getSymbolOfNode(node);
    const type = context.getTypeAtLocation(node);
    if (!symbol || !type) {
        return new IntrinsicType("Function");
    }

    const reflection = new DeclarationReflection(
        "__type",
        ReflectionKind.TypeLiteral,
        context.scope,
    );
    const rc = context.withScope(reflection);
    context.registerReflection(reflection, symbol);
    context.converter.trigger(
        ConverterEvents.CREATE_DECLARATION,
        context,
        reflection,
    );

    const signature = new SignatureReflection(
        "__type",
        ReflectionKind.CallSignature,
        reflection,
    );
    context.project.registerSymbolId(
        signature,
        context.createSymbolId(symbol, node),
    );
    context.registerReflection(signature, void 0);
    const signatureCtx = rc.withScope(signature);

    reflection.signatures = [signature];
    signature.type = context.converter.convertType(
        signatureCtx,
        node.type,
    );
    signature.parameters = convertParameterNodes(
        signatureCtx,
        signature,
        node.parameters,
    );
    signature.typeParameters = convertTypeParameterNodes(
        context.withScope(reflection),
        node.typeParameters,
    );

    return new ReflectionType(reflection);
}

function convertTemplateParameters(context: Context, node: ts.JSTypeAliasDeclaration) {
    ok(context.scope instanceof DeclarationReflection);
    context.scope.typeParameters = convertTypeParameterNodes(
        context,
        node.typeParameters,
    );
}

function getTypedefReExportTarget(
    context: Context,
    declaration: ts.JSTypeAliasDeclaration,
): ts.Symbol | undefined {
    const type = declaration.type;
    if (
        !ts.isImportTypeNode(type) ||
        !type.qualifier ||
        !ts.isIdentifier(type.qualifier)
    ) {
        return;
    }

    const targetSymbol = context.expectSymbolAtLocation(type.qualifier);
    const decl = ts.getDeclarations(targetSymbol)[0] as ts.Declaration | undefined;

    if (
        !decl ||
        !(
            ts.isTypeAliasDeclaration(decl) ||
            ts.isInterfaceDeclaration(decl) ||
            ts.isJSTypeAliasDeclaration(decl)
        )
    ) {
        return;
    }

    const targetParams = decl.typeParameters ?? [];
    const localParams = declaration.typeParameters ?? [];
    const localArgs = type.typeArguments ?? [];

    // If we have type parameters, ensure they are forwarding parameters with no transformations.
    // This doesn't check constraints since they aren't checked in JSDoc types.
    if (
        targetParams.length !== localParams.length ||
        localArgs.some(
            (arg, i) =>
                !ts.isTypeReferenceNode(arg) ||
                !ts.isIdentifier(arg.typeName) ||
                arg.typeArguments ||
                localParams[i]?.name.text !== arg.typeName.text,
        )
    ) {
        return;
    }

    return targetSymbol;
}
