import { GitRepository, guessSourceUrlTemplate, RepositoryManager } from "../lib/converter/utilities/repository.js";
import { afterAll, afterEach, assert, beforeAll, beforeEach, describe, test } from "ubqtest";
import "./setup.js";
import { type Project, tempdirProject } from "./fs-fixture-builder.js";
import { spawn } from "child_process";
import { TestLogger } from "./TestLogger.js";
import { dirname, join } from "path";
import { normalizePath } from "../lib/utils/paths.js";
import { unique } from "#utils";

async function git(cwd: string, ...args: string[]) {
    const env = {
        GIT_AUTHOR_NAME: "test",
        GIT_AUTHOR_EMAIL: "test@example.com",
        GIT_AUTHOR_DATE: "2024-03-31T22:04:50.119Z",
        GIT_COMMITTER_NAME: "test",
        GIT_COMMITTER_EMAIL: "test@example.com",
        GIT_COMMITTER_DATE: "2024-03-31T22:04:50.119Z",
    };

    await new Promise(resolve => {
        const child = spawn("git", ["-C", cwd, ...args], {
            windowsHide: true,
            env,
        });
        child.once("error", resolve);
        child.once("close", resolve);
    });
}

describe("Repository", function () {
    describe("guessSourceUrlTemplate helper", () => {
        test("handles a personal GitHub HTTPS URL", () => {
            const mockRemotes = ["https://github.com/joebloggs/foobar.git"];

            assert.deepEqual(
                guessSourceUrlTemplate(mockRemotes),
                "https://github.com/joebloggs/foobar/blob/{gitRevision}/{path}#L{line}",
            );
        });

        test("handles a personal GitHub SSH URL", () => {
            const mockRemotes = ["git@github.com:TypeStrong/typedoc.git"];

            assert.deepEqual(
                guessSourceUrlTemplate(mockRemotes),
                "https://github.com/TypeStrong/typedoc/blob/{gitRevision}/{path}#L{line}",
            );
        });

        test("handles an enterprise GitHub URL", () => {
            const mockRemotes = ["git@github.acme.com:joebloggs/foobar.git"];
            assert.deepEqual(
                guessSourceUrlTemplate(mockRemotes),
                "https://github.acme.com/joebloggs/foobar/blob/{gitRevision}/{path}#L{line}",
            );
        });

        test("handles an enterprise GitHub URL with ssh://", () => {
            const mockRemotes = [
                "ssh://org@bigcompany.githubprivate.com/joebloggs/foobar.git",
            ];
            assert.deepEqual(
                guessSourceUrlTemplate(mockRemotes),
                "https://bigcompany.githubprivate.com/joebloggs/foobar/blob/{gitRevision}/{path}#L{line}",
            );
        });

        test("handles a ghe.com URL", () => {
            const mockRemotes = [
                "ssh://org@bigcompany.ghe.com/joebloggs/foobar.git",
            ];
            assert.deepEqual(
                guessSourceUrlTemplate(mockRemotes),
                "https://bigcompany.ghe.com/joebloggs/foobar/blob/{gitRevision}/{path}#L{line}",
            );
        });

        test("handles a github.us URL", () => {
            const mockRemotes = [
                "ssh://org@bigcompany.github.us/joebloggs/foobar.git",
            ];

            assert.deepEqual(
                guessSourceUrlTemplate(mockRemotes),
                "https://bigcompany.github.us/joebloggs/foobar/blob/{gitRevision}/{path}#L{line}",
            );
        });

        test("handles a bitbucket URL", () => {
            const mockRemotes = [
                "https://joebloggs@bitbucket.org/joebloggs/foobar.git",
            ];
            assert.deepEqual(
                guessSourceUrlTemplate(mockRemotes),
                "https://bitbucket.org/joebloggs/foobar/src/{gitRevision}/{path}#lines-{line}",
            );
        });

        test("handles a bitbucket SSH URL", () => {
            const mockRemotes = ["git@bitbucket.org:joebloggs/foobar.git"];
            assert.deepEqual(
                guessSourceUrlTemplate(mockRemotes),
                "https://bitbucket.org/joebloggs/foobar/src/{gitRevision}/{path}#lines-{line}",
            );
        });

        test("handles a GitLab URL", () => {
            const mockRemotes = ["https://gitlab.com/joebloggs/foobar.git"];
            assert.deepEqual(
                guessSourceUrlTemplate(mockRemotes),
                "https://gitlab.com/joebloggs/foobar/-/blob/{gitRevision}/{path}#L{line}",
            );
        });

        test("handles a GitLab SSH URL", () => {
            const mockRemotes = ["git@gitlab.com:joebloggs/foobar.git"];
            assert.deepEqual(
                guessSourceUrlTemplate(mockRemotes),
                "https://gitlab.com/joebloggs/foobar/-/blob/{gitRevision}/{path}#L{line}",
            );
        });

        test("Gracefully handles unknown urls", () => {
            const mockRemotes = ["git@example.com"];
            assert.deepEqual(guessSourceUrlTemplate(mockRemotes), undefined);
        });
    });

    describe("getURL", () => {
        using project = tempdirProject();
        afterEach(() => {
            project.rm();
        });

        test("Handles replacements", async function () {
            project.addFile("test.js", "console.log('hi!')");
            project.write();

            await git(project.cwd, "init", "-b", "test");
            await git(project.cwd, "add", ".");
            await git(project.cwd, "commit", "-m", "Test commit", "--no-gpg-sign");
            await git(
                project.cwd,
                "remote",
                "add",
                "origin",
                "git@github.com:TypeStrong/typedoc.git",
            );

            const repo = await GitRepository.tryCreateRepository(
                project.cwd,
                "{gitRevision}/{gitRevision:short}/{path}/{line}",
                "", // revision, empty to get from repo
                "origin", // remote
                new TestLogger(),
            );

            assert(repo);
            assert.deepEqual(
                repo.getURL(normalizePath(join(project.cwd, "test.js")), 1),
                "b53cc55bcdd9bc5920787a1d4a4a15fa24123b04/b53cc55b/test.js/1",
            );

            const repo2 = await GitRepository.tryCreateRepository(
                project.cwd,
                "{gitRevision}/{gitRevision:short}/{path}/{line}",
                "{branch}", // revision
                "origin", // remote
                new TestLogger(),
            );

            assert.deepEqual(repo2?.gitRevision, "test");
        });
    });
});

describe("GitRepository.tryCreateRepositoryAsync", () => {
    let fix: Project;

    beforeEach(async () => {
        fix = tempdirProject();
        fix.addFile("file.ts", "export const x = 1;\n");
        fix.write();
        await git(fix.cwd, "init");
        await git(fix.cwd, "remote", "add", "origin", "https://github.com/TypeStrong/typedoc.git");
        await git(fix.cwd, "add", ".");
        await git(fix.cwd, "commit", "-m", "init");
    });

    afterEach(() => fix.rm());

    test("returns a GitRepository with revision, url template, and files set", async () => {
        const repo = await GitRepository.tryCreateRepository(
            normalizePath(fix.cwd),
            "",
            "",
            "origin",
            new TestLogger(),
        );
        assert(repo);
        assert.deepEqual(repo.urlTemplate.startsWith("https://github.com/TypeStrong/typedoc/blob/"), true);
        assert(repo.gitRevision.length === 40);
        assert.deepEqual(repo.files.has(normalizePath(fix.cwd + "/file.ts")), true);
    });

    test("uses an explicit sourceLinkTemplate when one is provided", async () => {
        const repo = await GitRepository.tryCreateRepository(
            normalizePath(fix.cwd),
            "https://example.com/{path}#L{line}",
            "",
            "origin",
            new TestLogger(),
        );
        assert(repo);
        assert.deepEqual(repo.urlTemplate, "https://example.com/{path}#L{line}");
    });

    test("passes through a literal gitRevision without invoking rev-parse", async () => {
        const literalSha = "0".repeat(40);
        const repo = await GitRepository.tryCreateRepository(
            normalizePath(fix.cwd),
            "",
            literalSha,
            "origin",
            new TestLogger(),
        );
        assert(repo);
        assert.deepEqual(repo.gitRevision, literalSha);
    });

    test("returns undefined for a repo with no commits", async () => {
        const empty = tempdirProject();
        empty.write();
        await git(empty.cwd, "init");
        // Intentionally no commit — HEAD will resolve to "HEAD" literal.
        const repo = await GitRepository.tryCreateRepository(
            normalizePath(empty.cwd),
            "https://example.com/{path}#L{line}",
            "",
            "origin",
            new TestLogger(),
        );
        assert.deepEqual(repo, undefined);
        empty.rm();
    });
});

describe("RepositoryManager - no git", () => {});

describe("RepositoryManager - git enabled", () => {
    let fix: Project;
    let skipReason: string | undefined;
    const logger = new TestLogger();
    const manager = new RepositoryManager(
        "",
        "revision",
        "remote",
        "link:{path}",
        false, // disable git
        logger,
    );

    beforeAll(async function () {
        async function createRepo(path: string) {
            await git(path, "init", "-b", "test");
            await git(path, "add", ".");
            await git(path, "commit", "-m", "Test commit", "--no-gpg-sign");
        }

        fix = tempdirProject();
        fix.addFile("root.txt");
        fix.addFile(".gitignore", "/ignored");
        fix.addSymlink("self", ".");
        fix.addSymlink("sub", "subfolder");
        fix.dir("subfolder", (dir) => {
            dir.addFile("sub.txt");
        });
        fix.dir("ignored", (dir) => {
            dir.addFile("ignored.txt");
        });
        fix.dir("sub_repo", (dir) => {
            dir.addFile("repo.txt");
        });

        try {
            fix.write();
        } catch (error) {
            if (process.platform === "win32") {
                // Don't have permission to create symlinks
                skipReason = "no permission to create symlinks";
                return;
            }
            throw error;
        }
        await createRepo(join(fix.cwd, "sub_repo"));
        await createRepo(fix.cwd);
        await manager.initializeRepositoriesForDirs([
            fix.cwd,
            join(fix.cwd, "subfolder"),
            join(fix.cwd, "ignored"),
            join(fix.cwd, "sub_repo"),
        ]);
    });
    beforeEach(({ skip }) => {
        if (skipReason) skip(skipReason);
    });
    afterAll(() => {
        fix.rm();
    });

    afterEach(() => {
        logger.expectNoOtherMessages();
        logger.reset();
    });

    test("Handles the simplest case", () => {
        const root = normalizePath(join(fix.cwd, "root.txt"));
        const repo = manager.getRepository(root);
        assert(repo instanceof GitRepository);
        assert.deepEqual(repo.getURL(root, 1), "link:root.txt");
        assert.deepEqual(
            repo.files,
            new Set(
                [
                    ".gitignore",
                    "root.txt",
                    "self",
                    "sub",
                    "sub_repo",
                    "subfolder/sub.txt",
                ].map((f) => normalizePath(join(fix.cwd, f))),
            ),
        );
    });

    test("Handles a recursive self-symlink", () => {
        const root = normalizePath(join(fix.cwd, "self/self/self/root.txt"));
        const repo = manager.getRepository(root);
        assert(repo instanceof GitRepository);
        // Ideally, this would probably be link:root.txt, but I'll
        // settle for not crashing right now.
        assert.deepEqual(repo.getURL(root, 1), undefined);
        assert.deepEqual(
            repo.files,
            new Set(
                [
                    ".gitignore",
                    "root.txt",
                    "self",
                    "sub",
                    "sub_repo",
                    "subfolder/sub.txt",
                ].map((f) => normalizePath(join(fix.cwd, f))),
            ),
        );
    });

    test("Handles a nested repository", () => {
        const sub = normalizePath(join(fix.cwd, "sub_repo/repo.txt"));
        const repo = manager.getRepository(sub);
        assert(repo instanceof GitRepository);
        assert.deepEqual(repo.path, normalizePath(join(fix.cwd, "sub_repo")));
        assert.deepEqual(repo.getURL(sub, 1), "link:repo.txt");
        assert.deepEqual(repo.files.size, 1);
    });

    test("Caches repositories", async () => {
        // Load cache
        const manager = new RepositoryManager(
            "",
            "revision",
            "remote",
            "link:{path}",
            false, // disable git
            logger,
        );
        const dirs = unique(fix.files.map(file => dirname(file.path)));
        await manager.initializeRepositoriesForDirs(dirs);

        const root = normalizePath(join(fix.cwd, "root.txt"));
        const rootIndirect = normalizePath(join(fix.cwd, "self/self/self/root.txt"));
        const subfolder = normalizePath(join(fix.cwd, "subfolder/sub.txt"));
        const repo = manager.getRepository(root) as GitRepository;
        const repo2 = manager.getRepository(rootIndirect) as GitRepository;
        const repo3 = manager.getRepository(subfolder) as GitRepository;
        assert(repo === repo2);
        assert(repo === repo3);

        const sub = normalizePath(join(fix.cwd, "sub_repo/repo.txt"));
        const subRepo = manager.getRepository(sub) as GitRepository;
        const subRepo2 = manager.getRepository(sub) as GitRepository;
        assert(subRepo === subRepo2);

        assert.deepEqual(
            manager["repositories"],
            new Map([
                [normalizePath(fix.cwd), repo],
                [normalizePath(join(fix.cwd, "sub_repo")), subRepo],
                [normalizePath(join(fix.cwd, "self/self/self")), repo],
                [normalizePath(join(fix.cwd, "subfolder")), repo],
            ]),
        );
    });

    test("Handles .gitignored paths", () => {
        const ign = normalizePath(join(fix.cwd, "ignored/ignored.txt"));
        const repo = manager.getRepository(ign);
        assert.deepEqual(repo?.path, normalizePath(fix.cwd));
        assert.deepEqual(repo!.getURL(ign, 1), undefined);
    });
});

describe("RepositoryManager - edge cases", () => {
    let fix: Project;
    const logger = new TestLogger();
    const manager = new RepositoryManager(
        "",
        "",
        "remote",
        "",
        false, // disable git
        logger,
    );

    beforeEach(() => {
        fix = tempdirProject();
    });

    afterEach(() => {
        fix.rm();
        logger.expectNoOtherMessages();
    });

    test("Handles repositories without any commit", async () => {
        fix.write();
        await git(fix.cwd, "init", "-b", "test");
        await manager.initializeRepositoriesForDirs([fix.cwd]);
        assert.deepEqual(manager.getRepository(normalizePath(fix.cwd + "/test.txt")), undefined);
    });

    test("Handles a remote which does not exist", async () => {
        fix.addFile("test.txt");
        fix.write();
        await git(fix.cwd, "init", "-b", "test");
        await git(fix.cwd, "add", ".");
        await git(fix.cwd, "commit", "-m", "test", "--no-gpg-sign");
        await manager.initializeRepositoriesForDirs([fix.cwd]);
        assert.deepEqual(manager.getRepository(normalizePath(fix.cwd + "/test.txt")), undefined);
        logger.expectMessage('warn: The provided git remote "remote" was not valid. Source links will be broken');
    });

    test("Handles a remote which does not match a known domain", async () => {
        fix.addFile("test.txt");
        fix.write();
        await git(fix.cwd, "init", "-b", "test");
        await git(fix.cwd, "add", ".");
        await git(fix.cwd, "commit", "-m", "test", "--no-gpg-sign");
        await git(fix.cwd, "remote", "add", "remote", "https://example.com/fake.git");
        await manager.initializeRepositoriesForDirs([fix.cwd]);
        assert.deepEqual(manager.getRepository(normalizePath(fix.cwd + "/test.txt")), undefined);
    });
});
