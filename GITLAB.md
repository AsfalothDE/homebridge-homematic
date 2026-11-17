# GitLab releases and Docker installation

## Create the GitLab project

Push the committed fork to GitLab. GitLab can create a private project on the first push if your account can create projects in the namespace. Alternatively, create an empty private project in the GitLab UI and use the same push commands. Keep the Package Registry enabled and make a runner with a Docker executor available to the project.

```sh
git remote add gitlab https://gitlab.silviaulenberg.de/s.ulenberg/homebridge-homematic.git
git push gitlab master
```

## Publish a release

Each branch pipeline runs the test suite on Node.js 22, 24 and 26, audits the locked npm dependencies, and builds an installable `.tgz` with `npm pack`. The audit report includes all reported severities. High and critical findings block the build.

When the branch pipeline passes, push a tag that matches the version in `package.json`. The tag pipeline repeats the checks and publishes its tarball to the GitLab project's npm registry using `CI_JOB_TOKEN`. After publication, the release job creates a GitLab release for that tag and links to the exact version in the Package Registry.

```sh
version="$(node -p "require('./package.json').version")"
git tag -a "v$version" -m "Release $version"
git push gitlab "refs/tags/v$version"
```

For later releases, update the version in both manifests with `npm version patch --no-git-tag-version`, commit and push the version change, then tag that commit.

## Install on the Synology

Use an official Homebridge Docker image with Homebridge 2 and a compatible Node.js version. Check the mounted Homebridge storage and versions from the Synology terminal.

```sh
docker inspect homebridge --format '{{range .Mounts}}{{println .Destination}}{{end}}'
docker exec homebridge node --version
docker exec homebridge homebridge --version
```

The commands below assume that `/homebridge` is the persistent directory and contains the installation's `package.json`. Create a backup in the Homebridge UI before updating the plugin. Download the versioned `.tgz` under **Deploy → Package Registry** in the GitLab project and transfer it to the Synology. Run these commands from the directory containing the downloaded file.

```sh
set -e
version=0.2.227
tarball="homebridge-homematic-$version.tgz"
docker exec -w /homebridge homebridge test -f package.json
docker exec -w /homebridge homebridge mkdir -p .local-packages
docker cp "$tarball" "homebridge:/homebridge/.local-packages/$tarball"
docker exec -w /homebridge homebridge npm install --save "./.local-packages/$tarball"
docker exec -w /homebridge homebridge npm ls homebridge-homematic --depth=0
docker restart homebridge
docker logs --since 2m homebridge
```

Keep the tarball in the mounted directory so Homebridge can reinstall the file dependency after a container update. For a later release, download the new tarball and update the version in the commands. When replacing an existing installation of this plugin, reuse its `HomeMatic` platform entry in the Homebridge configuration. For a fresh installation, add the platform and set the CCU address and subsection as described in the README.

## Update the private fork

Homebridge Config UI X checks plugin versions at the public npm registry. Its built-in update button has no per-plugin registry setting, and npm configuration does not change the URL used by that check. Use the npm package link on the GitLab release to download the new tarball and repeat the installation from the container terminal. You can also run the commands in the Homebridge UI terminal if it is enabled and has access to the mounted directory. For this plugin, set **Update Preferences → Ignore Updates** in the Plugins screen if you want to hide notifications about the public package.
