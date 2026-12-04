'use strict'

const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const { mock } = require('node:test')
const { format } = require('node:util')
const { HomeMaticRegaRequest } = require('../../HomeMaticRegaRequest')
const log = require('./logger')._system
const homebridge = require('./homebridge-mock')()
require('../../index')(homebridge)

describe('CCU device discovery at startup', function () {
  const cached = { devices: [{ address: 'CACHED', channels: [] }], subsection: [1] }
  let directory, platform, request

  beforeEach(function () {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'homematic-discovery-'))
    platform = Object.create(homebridge.PlatformType.prototype)
    platform.config = {}
    platform.subsection = 'HomeKit'
    platform.localCache = path.join(directory, 'ccu.json')
    platform.log = log
    request = { script: (script, callback) => callback() }
    platform.createRegaRequest = () => request
  })

  afterEach(function () {
    fs.rmSync(directory, { recursive: true, force: true })
  })

  it('uses the existing device list after a shorter wait for an unresponsive CCU', async function () {
    fs.writeFileSync(platform.localCache, JSON.stringify(cached))

    assert.deepEqual(await new Promise(resolve => platform.fetchDeviceData(resolve)), cached)
    assert.equal(request.timeout, 15)
  })

  it('keeps the first-start timeout when the cache is invalid', async function () {
    fs.writeFileSync(platform.localCache, '{"devices":null}')

    assert.equal(await new Promise(resolve => platform.fetchDeviceData(resolve)), undefined)
    assert.equal(request.timeout, 120)
  })

  it('honors an explicit timeout and refreshes the cache with live data', async function () {
    fs.writeFileSync(platform.localCache, JSON.stringify(cached))
    platform.config.ccufetchtimeout = 45
    const live = { devices: [{ address: 'LIVE', channels: [] }], subsection: [2] }
    request.script = (script, callback) => callback(JSON.stringify(live))
    let written
    platform.cacheDeviceData = data => {
      written = homebridge.PlatformType.prototype.cacheDeviceData.call(platform, data)
    }

    assert.deepEqual(await new Promise(resolve => platform.fetchDeviceData(resolve)), live)
    assert.equal(request.timeout, 45)
    await written
    assert.deepEqual(JSON.parse(fs.readFileSync(platform.localCache, 'utf8')), live)
  })

  it('falls back to the cache when the live response has the wrong shape', async function () {
    fs.writeFileSync(platform.localCache, JSON.stringify(cached))
    request.script = (script, onResponse) => onResponse('{"status":"ok"}')

    assert.deepEqual(await new Promise(resolve => platform.fetchDeviceData(resolve)), cached)
    assert.deepEqual(JSON.parse(fs.readFileSync(platform.localCache, 'utf8')), cached)
  })
})

describe('ReGa HTTP timeout', function () {
  it('reports the request deadline once even when aborting the socket emits an error', async function () {
    const request = new EventEmitter()
    request.end = () => {}
    request.destroy = () => queueMicrotask(() => request.emit('error', new Error('socket hang up')))
    const stub = mock.method(http, 'request', () => request)
    const errors = []
    let callbacks = 0
    const rega = new HomeMaticRegaRequest({ error: (...args) => errors.push(format(...args)) }, 'ccu')
    rega.timeout = 0.01

    try {
      const data = await new Promise(resolve => rega.script('Write("test");', data => {
        callbacks++
        resolve(data)
      }))
      assert.equal(data, undefined)
      assert.equal(callbacks, 1)
      assert.deepEqual(errors, ['[ReGa] Request to ccu failed: timeout after 0.01 seconds'])
    } finally {
      stub.mock.restore()
    }
  })
})
