/**
 * Automatic versioning on `main`.
 *
 * Squash-merge PRs into `main` with a conventional commit subject:
 *   feat: …  → minor (0.2.0)
 *   fix: …   → patch (0.1.1)
 *   feat!: … → major (1.0.0)
 *
 * CI tags vX.Y.Z, builds the Windows installer, and publishes a GitHub Release.
 */
module.exports = {
  branches: ['main'],
  preset: 'conventionalcommits',
  plugins: [
    [
      '@semantic-release/commit-analyzer',
      {
        preset: 'conventionalcommits',
        releaseRules: [
          { type: 'feat', release: 'minor' },
          { type: 'fix', release: 'patch' },
          { type: 'perf', release: 'patch' },
          { type: 'revert', release: 'patch' },
          { type: 'docs', release: false },
          { type: 'style', release: false },
          { type: 'chore', release: false },
          { type: 'refactor', release: 'patch' },
          { type: 'test', release: false },
          { type: 'build', release: false },
          { type: 'ci', release: false }
        ]
      }
    ],
    [
      '@semantic-release/release-notes-generator',
      {
        preset: 'conventionalcommits'
      }
    ],
    [
      '@semantic-release/changelog',
      {
        changelogFile: 'CHANGELOG.md',
        changelogTitle: '# Changelog'
      }
    ],
    [
      '@semantic-release/npm',
      {
        npmPublish: false
      }
    ],
    [
      '@semantic-release/exec',
      {
        prepareCmd: 'npm run package'
      }
    ],
    [
      '@semantic-release/github',
      {
        assets: [
          {
            path: 'artifacts/Shuddho-Setup-*.exe',
            label: 'Windows installer (NSIS)'
          }
        ],
        successComment: false,
        failTitle: false
      }
    ],
    [
      '@semantic-release/git',
      {
        assets: ['package.json', 'package-lock.json', 'CHANGELOG.md'],
        message: 'chore(release): ${nextRelease.version} [skip ci]\n\n${nextRelease.notes}'
      }
    ]
  ]
}
