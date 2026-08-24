# Contributing to Shuddho

## Branching

```text
feature/*  ── squash PR ──►  main  ── auto tag vX.Y.Z ──►  GitHub Release + .exe
```

| Branch | Role |
|--------|------|
| `main` | Only long-lived branch. Merged work is what can ship. |
| `feat/…`, `fix/…` | Short-lived. Open a PR into `main`. |

No separate `release` branch. **Tags** (`v0.1.1`, …) mark what users download.

## How a release happens

1. Open a PR into `main`.
2. **Squash and merge** with a [conventional commit](https://www.conventionalcommits.org/) subject:

| Squash commit subject | Version bump | Example |
|-----------------------|--------------|---------|
| `fix: …` | Patch `0.1.0` → `0.1.1` | `fix: keep panel open during replace` |
| `feat: …` | Minor `0.1.0` → `0.2.0` | `feat: configurable global hotkey` |
| `feat!: …` or `BREAKING CHANGE:` | Major → `1.0.0` | `feat!: new settings format` |
| `docs:` / `chore:` / `ci:` | **No release** | Docs and tooling only |

3. Push to `main` runs **semantic-release** when there is a releasable commit since the last tag:
   - Bumps `package.json`
   - Updates `CHANGELOG.md`
   - Runs `npm run package`
   - Creates tag `vX.Y.Z` and a **GitHub Release** with `Shuddho-Setup-X.Y.Z.exe`
4. The follow-up `chore(release): … [skip ci]` commit avoids a release loop.

## First publish (new GitHub repo)

```bash
# From main, after the project is pushed to GitHub:
git tag v0.1.0
git push origin v0.1.0
```

That pins the baseline. The next `fix:` / `feat:` merge to `main` builds and publishes `0.1.1` / `0.2.0` automatically.

Optional: create a GitHub Release for `v0.1.0` manually after running `npm run package` once locally, or wait for the next automated bump.

## Local packaging (no publish)

```bash
npm install
npm run package
```

Output: `artifacts/Shuddho-Setup-<version>.exe`

## Commit types

- `feat:` — new user-facing capability  
- `fix:` — bug fix  
- `refactor:` — internal change (patch release)  
- `docs:` / `chore:` / `ci:` — no installer release  

## CI

- **CI** — typecheck on PRs and pushes to `main`
- **Release** — version + Windows installer + GitHub Release on pushes to `main` (only if a bump is needed)
