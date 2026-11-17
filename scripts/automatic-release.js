const { execFileSync } = require('node:child_process')
const { readFileSync, writeFileSync } = require('node:fs')

const {
  CI_COMMIT_SHA: source,
  CI_DEFAULT_BRANCH: branch,
  CI_PROJECT_URL: projectUrl,
  CI_SERVER_HOST: serverHost
} = process.env

const releaseGroups = ['Other changes', 'Fixes', 'Features', 'Breaking changes']
const bumps = [null, 'patch', 'minor', 'major']
const stableTag = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/

function git (...args) {
  return execFileSync('git', args, { encoding: 'utf8' })
}

function run (command, args, env = process.env) {
  execFileSync(command, args, { stdio: 'inherit', env })
}

function latestReleaseTag (ref) {
  return git('tag', '--merged', ref, '--sort=-version:refname').split('\n').find(tag => stableTag.test(tag))
}

function changesSince (tag) {
  const fields = git('log', '-z', '--format=%H%x00%P%x00%s%x00%b', `${tag}..HEAD`).split('\0')
  const changes = []
  for (let index = 0; index + 3 < fields.length; index += 4) {
    const [hash, parents, subject, body] = fields.slice(index, index + 4)
    const header = /^([a-z][a-z0-9-]*)(?:\(([^()]+)\))?(!)?:\s+(.+)$/i.exec(subject)
    if (!header && parents.includes(' ')) continue

    const type = header?.[1].toLowerCase()
    const scope = header?.[2]
    const breaking = header && /^BREAKING(?: |-)CHANGE:[ \t]+(.+)$/m.exec(body)?.[1]
    let priority = 0
    if (header?.[3] || breaking) priority = 3
    else if (type === 'feat') priority = 2
    else if (type === 'fix') priority = 1
    changes.push({ hash, priority, scope, title: header?.[4] || subject, breaking })
  }
  return changes
}

function writeChangelog (version, changes) {
  const changelog = readFileSync('CHANGELOG.md', 'utf8')
  const firstSection = changelog.indexOf('\n## ')
  if (firstSection === -1) throw new Error('CHANGELOG.md has no release sections')

  const date = new Date().toISOString().slice(0, 10)
  const sections = [`## [${version}] - ${date}`]
  for (let priority = releaseGroups.length - 1; priority >= 0; priority--) {
    const group = changes.filter(change => change.priority === priority)
    if (group.length === 0) continue
    const bullets = group.map(({ hash, scope, title, breaking }) => {
      const link = `[\`${hash.slice(0, 7)}\`](${projectUrl}/-/commit/${hash})`
      const detail = breaking ? `\n  - ${breaking}` : ''
      return `- ${scope ? `**${scope}:** ` : ''}${title} (${link})${detail}`
    })
    sections.push(`### ${releaseGroups[priority]}\n\n${bullets.join('\n')}`)
  }
  const updated = `${changelog.slice(0, firstSection).trimEnd()}\n\n${sections.join('\n\n')}\n${changelog.slice(firstSection)}`
  writeFileSync('CHANGELOG.md', updated)
}

function prepareRelease (previousTag) {
  const changes = changesSince(previousTag)
  const priority = Math.max(0, ...changes.map(change => change.priority))
  if (priority === 0) {
    console.log(`No version bump required since ${previousTag}.`)
    return
  }
  if (!process.env.GITLAB_RELEASE_TOKEN) {
    throw new Error('Set the protected GitLab CI/CD variable GITLAB_RELEASE_TOKEN to a project access token with write_repository.')
  }

  const tag = execFileSync('npm', ['version', bumps[priority], '--no-git-tag-version', '--ignore-scripts'], { encoding: 'utf8' }).trim()
  if (!stableTag.test(tag)) throw new Error(`npm version returned an invalid tag: ${tag}`)
  writeChangelog(tag.slice(1), changes)

  run('git', ['add', '--', 'package.json', 'package-lock.json', 'CHANGELOG.md'])
  run('git', [
    '-c', 'user.name=GitLab Release Bot',
    '-c', `user.email=gitlab-ci@users.noreply.${serverHost}`,
    'commit', '-m', `chore(release): ${tag.slice(1)}`
  ])
  run('git', [
    '-c', 'user.name=GitLab Release Bot',
    '-c', `user.email=gitlab-ci@users.noreply.${serverHost}`,
    'tag', '-a', tag, '-m', `Release ${tag.slice(1)}`
  ])
  return tag
}

function main () {
  const branchRef = `refs/heads/${branch}`
  const trackedRef = `refs/remotes/origin/${branch}`
  if (git('rev-parse', 'HEAD').trim() !== source) throw new Error('The checkout differs from CI_COMMIT_SHA')
  run('git', ['fetch', '--tags', 'origin', `${branchRef}:${trackedRef}`])
  const tip = git('rev-parse', trackedRef).trim()
  if (tip !== source) {
    console.log(`Skipping the release for ${source}: ${branch} has moved to ${tip}.`)
    return
  }

  const { version } = require('../package.json')
  const previousTag = latestReleaseTag(tip)
  if (previousTag !== `v${version}`) {
    throw new Error(`Expected the latest release tag to match package.json (v${version}), found ${previousTag || 'none'}`)
  }
  const tag = prepareRelease(previousTag)
  if (!tag) return

  const tagRef = `refs/tags/${tag}`
  // This GitLab rejects anonymous push discovery without a credential challenge.
  const authorization = Buffer.from(`oauth2:${process.env.GITLAB_RELEASE_TOKEN}`).toString('base64')
  run('git', [
    '-c', 'http.extraHeader=',
    '--config-env=http.extraHeader=GITLAB_RELEASE_AUTHORIZATION',
    '-c', 'http.followRedirects=false',
    'push', '--atomic', `${projectUrl}.git`, `HEAD:${branchRef}`, `${tagRef}:${tagRef}`
  ], {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GITLAB_RELEASE_AUTHORIZATION: `Authorization: Basic ${authorization}`
  })
}

try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
