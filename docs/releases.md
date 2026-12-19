# Package and release guide

The single ESM package is `libre-intelligent-ui`. There is no separate install for its worker, styles or declarations. Use the **prebuilt .tgz** from [GitHub Releases](https://github.com/tanabe1478/libre-intelligent-ui/releases) until an npm registry release is available. GitHub's automatically generated source archives are not built packages. Commit your application's lockfile to pin the downloaded archive and its integrity hash.

| Import | Use |
| --- | --- |
| `libre-intelligent-ui` | Prompt helpers, Markdown fences and view schema |
| `libre-intelligent-ui/react` | `LibreUI`, `Renderer` and React types. Requires React 19. |
| `libre-intelligent-ui/style.css` | Default styles, import once |
| `libre-intelligent-ui/compiler` | Incremental and legacy compilers |
| `libre-intelligent-ui/runtime` | QuickJS runtime for an isolated host |
| `libre-intelligent-ui/protocol` | Frames, patches, addresses and event validation |
| `libre-intelligent-ui/session` | Host session scheduler and snapshot types |
| `libre-intelligent-ui/worker.js` | Browser worker asset, not a main-thread module |

## Test before release

Use Node 24, npm and installed Chrome. Set `BROWSER_CHANNEL=msedge` to test with Edge. Run from a clean checkout:

```sh
npm ci
npm test
npm run e2e
npm run test:package
```

The last command builds a tarball, installs it outside the repository, runs a headless protocol example without React, installs React and TypeScript, type-checks the packaged example with strict side-effect imports, then clicks a button in Vite dev and production. To check an already-built archive, use `npm run test:package -- /path/to/archive.tgz`. `npm pack` alone builds without the browser tests. For an unpublished local build, use `npm install /absolute/path/to/archive.tgz` in the consuming project.

## Cut a stable release

1. Update the pinned quick-start URL in the README. Use `npm version minor --no-git-tag-version` (or `patch`) to update `package.json` and `package-lock.json` together. Skip this if the intended version is already set. During 0.x, use a minor version for breaking changes. Do not reuse released version numbers.
2. Commit the release changes and wait for **Verify** to pass on `main`. From that exact commit, push a matching tag, e.g. `git tag v0.2.0` then `git push origin v0.2.0`.
3. `verify.yml` runs the tests on the tag, packs once, tests the archive and runs `npm publish --dry-run`. Its release job has no npm credentials. It attaches that exact archive and `SHA256SUMS` to a GitHub Release only for a matching stable tag. A tag alone **never** publishes to the npm registry.
4. Install from the release URL in a clean app. To verify manually, download both assets to an empty directory, then use `sha256sum --check SHA256SUMS` (Git Bash/Linux), `shasum -a 256 -c SHA256SUMS` (macOS), or compare PowerShell `Get-FileHash -Algorithm SHA256 *.tgz` with the digest.

## One-time npm registry bootstrap (maintainer only)

Check that the intended package name is available and that the account has 2FA enabled. If someone else owns the name, **do not** install or publish under that name. Decide on a scope and update the package and workflow checks first.

Download and verify the release archive as above. Publish it from the empty download directory, not from the repository. Sign in and approve the operation in npm's own browser flow; never share a password, token or one-time code with a tool or in an issue.

```sh
npm login --registry=https://registry.npmjs.org/
npm whoami --registry=https://registry.npmjs.org/
npm publish ./libre-intelligent-ui-0.2.0.tgz --access public --ignore-scripts --registry=https://registry.npmjs.org/
npm view libre-intelligent-ui@0.2.0 version dist.integrity --registry=https://registry.npmjs.org/
```

After confirming registry ownership and the published version, use `npm install libre-intelligent-ui` and put that command first in the README. The GitHub archive remains a pinned fallback. **Do not republish the initial version.**

## Subsequent npm releases (OIDC)

Configure [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) in the package settings on npmjs.com. Select **GitHub Actions**, owner `tanabe1478`, repository `libre-intelligent-ui`, workflow `publish.yml`, no environment. Allow direct `npm publish` for this manual workflow. Configure shortly before the next release: npm currently expires unvalidated configurations after two days. No `NPM_TOKEN` or `.npmrc` is needed in CI.

After checking the GitHub release, run **Actions → Publish to npm → Run workflow** on the matching **tag**, not a branch. Enter the SHA-256 of the archive you reviewed. The CLI equivalent is `gh workflow run publish.yml --ref vX.Y.Z -f sha256=HEX_DIGEST`. The job checks the tag, hash, package name and version, and publishes the same tarball with provenance and lifecycle scripts disabled. It does not check out or run package code. Confirm the version on npm before announcing availability.
