// typescript-eslint does not support TypeScript 7. This hook gives
// TypeScript 6 to the packages that lint uses, as a dependency.
const LINT_TYPESCRIPT = "6.0.3";
const LINT_PACKAGE = /^(@typescript-eslint\/.+|typescript-eslint|ts-api-utils)$/;

function readPackage(pkg) {
    if (LINT_PACKAGE.test(pkg.name) && pkg.peerDependencies?.typescript) {
        delete pkg.peerDependencies.typescript;
        delete pkg.peerDependenciesMeta?.typescript;
        pkg.dependencies = { ...pkg.dependencies, typescript: LINT_TYPESCRIPT };
    }
    return pkg;
}

module.exports = { hooks: { readPackage } };
