import Git from 'simple-git'
import { isDevelopment } from 'std-env'

export { version } from '../package.json'

/**
 * Whether the build was triggered by a pull request.
 *
 * Set `PULL_REQUEST=true` in the build environment (e.g. an AWS CodeBuild
 * project building a PR) to mark the build as a PR build.
 */
export const isPR = process.env.PULL_REQUEST === 'true'

/**
 * Git branch being built.
 *
 * Falls back to the branch resolved from the local git checkout when unset.
 */
export const gitBranch = process.env.BRANCH

/**
 * Build context: whether this is a preview build.
 *
 * Set `CONTEXT` to `deploy-preview` or `dev` in the build environment to build
 * Elk in preview mode.
 */
export const isPreview = isPR || process.env.CONTEXT === 'deploy-preview' || process.env.CONTEXT === 'dev'

const git = Git()
export async function getGitInfo() {
  let branch
  try {
    branch = gitBranch || await git.revparse(['--abbrev-ref', 'HEAD'])
  }
  catch {
    branch = 'unknown'
  }

  let commit
  try {
    commit = await git.revparse(['HEAD'])
  }
  catch {
    commit = 'unknown'
  }

  let shortCommit
  try {
    shortCommit = await git.revparse(['--short=7', 'HEAD'])
  }
  catch {
    shortCommit = 'unknown'
  }

  return { branch, commit, shortCommit }
}

export async function getEnv() {
  const { commit, shortCommit, branch } = await getGitInfo()
  const env = isDevelopment
    ? 'dev'
    : isPreview
      ? 'preview'
      : branch === 'main'
        ? 'canary'
        : 'release'
  return { commit, shortCommit, branch, env } as const
}
