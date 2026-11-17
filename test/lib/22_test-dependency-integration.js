'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const xmlrpc = require('homematic-xmlrpc')
const GenericService = require('../../ChannelServices/HomeKitGenericService').HomeKitGenericService

describe('Updated dependency integration', function () {
  describe('XML-RPC transport', function () {
    let server

    afterEach(function (done) {
      if (server) server.close(done)
      else done()
    })

    it('round-trips Homematic events and values over HTTP', function (done) {
      const params = ['HmIP-RF.', 'ABC123:1', 'ACTUAL_TEMPERATURE', 21.5, true, { text: 'Küche & Wärme' }]
      server = xmlrpc.createServer({ host: '127.0.0.1', port: 0 }, function () {
        const client = xmlrpc.createClient({ host: '127.0.0.1', port: server.httpServer.address().port })
        client.methodCall('event', params, function (err, response) {
          if (err) return done(err)
          try {
            assert.deepEqual(response, params)
            done()
          } catch (error) { done(error) }
        })
      })
      server.on('error', done)
      server.on('event', function (err, received, callback) {
        callback(err, received)
      })
    })
  })

  describe('Eve history', function () {
    let directory
    let homebridge

    beforeEach(function () {
      directory = fs.mkdtempSync(path.join(os.tmpdir(), 'homematic-history-'))
      homebridge = require('./homebridge-mock')()
      homebridge.hap.Formats = homebridge.hap.Characteristic.Formats
      homebridge.hap.Perms = { PAIRED_READ: 'pr', PAIRED_WRITE: 'pw', NOTIFY: 'ev', HIDDEN: 'hd' }
    })

    afterEach(function () {
      fs.rmSync(directory, { recursive: true, force: true })
    })

    it('records and persists a temperature entry through the plugin logging service', async function () {
      this.timeout(10000)
      const device = {
        displayName: 'Weather',
        adress: 'BidCos-RF.TEST:1',
        services: [],
        log: { debug: function () {} },
        platform: { homebridge, localPath: directory }
      }
      GenericService.prototype.enableLoggingService.call(device, 'weather', true)
      const history = device.loggingService
      assert.ok(device.services.includes(history))
      const waitFor = async function (predicate) {
        const deadline = Date.now() + 1500
        while (!predicate()) {
          assert.ok(Date.now() < deadline, 'History operation timed out')
          await new Promise(resolve => setTimeout(resolve, 10))
        }
      }
      await waitFor(() => history.isHistoryLoaded())
      const entry = { time: Math.floor(Date.now() / 1000), temp: 21.5, humidity: 48, pressure: 1013 }
      history.addEntry(entry)
      assert.equal(history.getInitialTime(), entry.time)
      const filename = path.join(directory, os.hostname() + '_' + device.adress + '_persist.json')
      await waitFor(() => fs.existsSync(filename) && fs.statSync(filename).size > 0)
      const stored = JSON.parse(fs.readFileSync(filename, 'utf8'))
      assert.equal(stored.initialTime, entry.time)
      assert.ok(stored.history.some(value => value && value.temp === 21.5 && value.humidity === 48))
    })
  })
})
