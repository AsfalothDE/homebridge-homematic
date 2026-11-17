# Docker Homebridge Test Setup

This setup builds a disposable Homebridge image from `homebridge/homebridge` and registers this checkout of `homebridge-homematic` as a local file dependency in the mounted Homebridge package file.

## First Run

```sh
cp .env.example .env
```

Edit `.env` and set at least:

```sh
HOMEMATIC_CCU_IP=192.168.x.x
HOMEMATIC_SUBSECTION=Homekit
```

When using the default bridge networking, set `HOMEMATIC_LOCAL_IP` to the host machine's LAN IP if CCU XML-RPC events cannot reach Homebridge:

```sh
HOMEMATIC_LOCAL_IP=192.168.x.y
```

Then build and start Homebridge:

```sh
docker compose build
docker compose up
```

The generated Homebridge data lives in `.docker/homebridge`, mounted into the container as `/var/lib/homebridge`. Delete that directory to reset the test bridge.

## Network Mode

The default `docker-compose.yml` uses bridge networking and publishes the Homebridge UI on `http://localhost:8581`.
It also publishes TCP ports `9090-9199` for Homematic XML-RPC callback servers, so custom `HOMEMATIC_LOCAL_PORT` values such as `9191` work without changing the compose file.

For HomeKit/mDNS or Homematic XML-RPC callback testing, host networking can be more reliable on Linux. Use the host override:

```sh
docker compose -f docker-compose.yml -f docker-compose.host.yml up
```

On Docker Desktop for macOS/Windows, host networking may not expose the UI on `localhost`; use the default compose file there.

## Rebuild After Code Changes

The plugin is installed during image build. Rebuild after changing plugin code:

```sh
docker compose build --no-cache homebridge
docker compose up --force-recreate
```

To regenerate `config.json` from `.env`, either delete `.docker/homebridge/config.json` or run once with:

```sh
REGENERATE_HOMEBRIDGE_CONFIG=1 docker compose up
```
