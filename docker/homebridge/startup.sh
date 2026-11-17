#!/bin/sh
set -eu

HOMEBRIDGE_DIR="${HOMEBRIDGE_DIR:-/var/lib/homebridge}"
CONFIG_PATH="${HOMEBRIDGE_DIR}/config.json"
PACKAGE_PATH="${HOMEBRIDGE_DIR}/package.json"
PLUGIN_STAGE_DIR="/opt/homebridge-plugin-stage"

mkdir -p "${HOMEBRIDGE_DIR}"

PLUGIN_TARBALL="$(find "${PLUGIN_STAGE_DIR}" -maxdepth 1 -name 'homebridge-homematic-*.tgz' | sort | tail -n 1)"

if [ -z "${PLUGIN_TARBALL}" ]; then
  echo "[homebridge-homematic] No staged plugin tarball found in ${PLUGIN_STAGE_DIR}" >&2
  exit 1
fi

echo "[homebridge-homematic] Registering local plugin dependency ${PLUGIN_TARBALL} in ${PACKAGE_PATH}"
export PLUGIN_TARBALL
node <<'NODE'
const fs = require('fs')
const path = require('path')

const homebridgeDir = process.env.HOMEBRIDGE_DIR || '/var/lib/homebridge'
const packagePath = path.join(homebridgeDir, 'package.json')
const pluginTarball = process.env.PLUGIN_TARBALL
let pkg = {}

try {
  pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'))
} catch (error) {
  pkg = {}
}

pkg.dependencies = pkg.dependencies || {}
pkg.dependencies.homebridge = pkg.dependencies.homebridge || '2.1.0'
pkg.dependencies['homebridge-homematic'] = 'file:' + pluginTarball

fs.writeFileSync(packagePath, JSON.stringify(pkg, null, 2) + '\n')
NODE

if [ ! -f "${CONFIG_PATH}" ] || [ "${REGENERATE_HOMEBRIDGE_CONFIG:-0}" = "1" ]; then
  echo "[homebridge-homematic] Writing ${CONFIG_PATH}"
  node <<'NODE'
const fs = require('fs')
const path = require('path')

function boolEnv (name, fallback) {
  const value = process.env[name]
  if (value === undefined || value === '') {
    return fallback
  }

  return /^(1|true|yes|on)$/i.test(value)
}

function intEnv (name, fallback) {
  const value = Number.parseInt(process.env[name] || '', 10)
  return Number.isFinite(value) ? value : fallback
}

const homebridgeDir = process.env.HOMEBRIDGE_DIR || '/var/lib/homebridge'
const platforms = []

if (boolEnv('HOMEBRIDGE_CONFIG_UI', true)) {
  platforms.push({
    name: 'Config',
    port: intEnv('HOMEBRIDGE_UI_PORT', 8581),
    platform: 'config'
  })
}

const homematicPlatform = {
  platform: 'HomeMatic',
  name: process.env.HOMEMATIC_NAME || 'HomeMatic CCU',
  ccu_ip: process.env.HOMEMATIC_CCU_IP || '192.168.0.100',
  subsection: process.env.HOMEMATIC_SUBSECTION || 'Homekit',
  local_port: intEnv('HOMEMATIC_LOCAL_PORT', 9090),
  enable_hmip: boolEnv('HOMEMATIC_ENABLE_HMIP', true),
  enable_wired: boolEnv('HOMEMATIC_ENABLE_WIRED', false)
}

if (process.env.HOMEMATIC_LOCAL_IP) {
  homematicPlatform.local_ip = process.env.HOMEMATIC_LOCAL_IP
}

platforms.push(homematicPlatform)

const config = {
  bridge: {
    name: process.env.HOMEBRIDGE_NAME || 'Homebridge Homematic Dev',
    username: process.env.HOMEBRIDGE_USERNAME || '0E:3D:4F:12:34:56',
    pin: process.env.HOMEBRIDGE_PIN || '031-45-154',
    port: intEnv('HOMEBRIDGE_PORT', 51826)
  },
  accessories: [],
  platforms
}

fs.writeFileSync(path.join(homebridgeDir, 'config.json'), JSON.stringify(config, null, 2) + '\n')
NODE
else
  echo "[homebridge-homematic] Keeping existing ${CONFIG_PATH}"
fi

echo "[homebridge-homematic] package.json:"
cat "${PACKAGE_PATH}"
