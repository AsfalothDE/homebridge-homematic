const { readFileSync } = require('node:fs')
const { name, version } = require('../package.json')

const {
  CI_API_V4_URL: apiUrl,
  CI_PROJECT_ID: projectId,
  CI_PROJECT_URL: projectUrl,
  CI_COMMIT_TAG: tag,
  CI_JOB_TOKEN: token
} = process.env

function request (path, options = {}) {
  return fetch(`${apiUrl}/projects/${projectId}${path}`, {
    ...options,
    headers: { 'JOB-TOKEN': token, 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(60_000)
  })
}

async function createRelease () {
  const query = new URLSearchParams({
    package_type: 'npm',
    package_name: name,
    package_version: version,
    order_by: 'created_at',
    sort: 'desc',
    status: 'default'
  })
  const packages = await request(`/packages?${query}`)
  if (!packages.ok) {
    throw new Error(`Package Registry lookup failed (HTTP ${packages.status})`)
  }

  const published = (await packages.json()).find(pkg => pkg.name === name && pkg.version === version)
  if (!published) {
    throw new Error(`Package Registry does not contain ${name}@${version}`)
  }

  const changelog = readFileSync('CHANGELOG.md', 'utf8')
  const section = changelog.split('\n## ').find(section => section.startsWith(`[${version}] - `))
  const notes = section?.slice(section.indexOf('\n')).trim()
  const installation = `See the [Docker installation guide](${projectUrl}/-/blob/${tag}/GITLAB.md).`

  const release = await request('/releases', {
    method: 'POST',
    body: JSON.stringify({
      tag_name: tag,
      name: `${name} ${version}`,
      description: [notes, installation].filter(Boolean).join('\n\n'),
      assets: {
        links: [{
          name: `npm package ${name}@${version}`,
          url: `${projectUrl}/-/packages/${published.id}`,
          link_type: 'package'
        }]
      }
    })
  })

  if (release.status === 409) {
    console.log(`GitLab release ${tag} already exists.`)
    return
  }
  if (!release.ok) {
    throw new Error(`GitLab release creation failed (HTTP ${release.status}): ${await release.text()}`)
  }
  console.log(`Created GitLab release ${tag}.`)
}

createRelease().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
