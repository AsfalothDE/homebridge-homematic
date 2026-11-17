'use strict'

const assert = require('assert')
const Characteristic = require('./characteristic-mock').Characteristic
const Service = require('./service-mock').Service
require('./mock-types')
const ThermalControl = require('../../ChannelServices/HomeMaticHomeKitThermalControlService')
const Thermostat = require('../../ChannelServices/HomeMaticHomeKitThermostatService')
const MotionDetector = require('../../ChannelServices/HomeMaticHomeKitMotionDetectorService')

// Exercise the real characteristic handlers without RPC, timers or disk storage.
function createService (Type, savedActivation, initialTime) {
  const events = {}
  const device = Object.create(Type.prototype)
  Object.assign(device, {
    name: 'Test',
    adress: 'BidCos-RF.ABC123:1',
    channelnumber: '1',
    services: [],
    currentStateCharacteristic: {},
    log: { debug: function () {} },
    platform: {
      registerAdressForEventProcessingAtAccessory: function (address, accessory, callback) {
        events[address.split('.').pop()] = callback
      }
    },
    enableLoggingService: function () {},
    addLowBatCharacteristic: function () {},
    addTamperedCharacteristic: function () {},
    addLogEntry: function (entry) { this.lastEntry = entry },
    remoteGetValue: function () {},
    cleanVirtualDevice: function () {},
    queryData: function () {},
    query: function (dp, callback) { if (callback) callback(this.setpoint) },
    command: function () { throw new Error('Reading a state must not write to Homematic') },
    getPersistentState: function () { return savedActivation },
    setPersistentState: function (key, value) { this.savedActivation = value },
    loggingService: initialTime === null ? undefined : { getInitialTime: function () { return initialTime } }
  })
  device.createDeviceService(Service, Characteristic)
  device.events = events
  return device
}

function read (characteristic, expected) {
  let called = false
  characteristic.emit('get', function (error, value) {
    assert.ifError(error)
    assert.strictEqual(value, expected)
    called = true
  })
  assert.ok(called)
}

describe('Regression tests for commit 4e7f049', function () {
  describe('Thermal control', function () {
    ;[4.5, '4.5', 5, 8, 10, 20].forEach(function (setpoint) {
      it('keeps reads and events consistent for ' + JSON.stringify(setpoint), function () {
        const device = createService(ThermalControl)
        device.setpoint = setpoint
        const mode = Number(setpoint) === 4.5 ? 0 : 1
        device.processChange('SET_TEMPERATURE', setpoint)
        assert.strictEqual(device.targetMode.value, mode)
        assert.strictEqual(device.currentmode.value, mode)
        const temperature = Math.max(5, Number(setpoint))
        assert.strictEqual(device.targetTemperatureCharacteristic.value, temperature)
        read(device.currentmode, mode)
        read(device.targetMode, mode)
        read(device.targetTemperatureCharacteristic, temperature)
        assert.strictEqual(device.targetTemperatureCharacteristic.props.minValue, 5)
      })
    })
    it('writes the Homematic OFF sentinel when switched off', function () {
      const device = createService(ThermalControl)
      device.command = function (method, dp, value) {
        assert.strictEqual(method, 'setrega')
        assert.strictEqual(dp, 'SET_TEMPERATURE')
        assert.strictEqual(value, 4.5)
      }
      device.targetMode.emit('set', 0, function () {})
    })
  })

  describe('Legacy thermostat', function () {
    ;[0, 5.5, 6, 8, 10, 20, 30.5, 100].forEach(function (setpoint) {
      it('keeps reads and events consistent for ' + setpoint, function () {
        const device = createService(Thermostat)
        device.setpoint = setpoint
        device.datapointEvent('2.SETPOINT', String(setpoint))
        const temperature = setpoint < 6 ? 6 : (setpoint > 30 ? 30.5 : setpoint)
        assert.strictEqual(device.TargetTemperatureCharacteristic.value, temperature)
        read(device.TargetTemperatureCharacteristic, temperature)
        const mode = setpoint < 6 ? 0 : 1
        const current = device.getCurrentStateCharacteristic('MODE')
        const target = device.getCurrentStateCharacteristic('TMODE')
        assert.strictEqual(current.value, mode)
        assert.strictEqual(target.value, mode)
        read(current, mode)
        read(target, mode)
      })
    })
    it('records humidity as humidity in the history', function () {
      const device = createService(Thermostat)
      device.datapointEvent('1.HUMIDITY', 45)
      assert.deepStrictEqual(device.lastEntry, { humidity: 45 })
    })
  })

  describe('Motion detector LastActivation', function () {
    before(function () {
      MotionDetector.prototype.propagateServices({ homebridge: require('./homebridge-mock')() })
    })
    ;[undefined, NaN, Infinity, -1, null, 'invalid', 42, 1.5, 0x100000000].forEach(function (saved) {
      it('normalizes persisted value ' + String(saved) + ' before publishing and reading', function () {
        const device = createService(MotionDetector, saved)
        const expected = Number.isFinite(saved) ? Math.min(0xFFFFFFFF, Math.max(0, Math.floor(saved))) : 0
        assert.strictEqual(device.CharacteristicLastActivation.value, expected)
        assert.strictEqual(device.savedActivation, expected)
        read(device.CharacteristicLastActivation, expected)
        device.events.MOTION(true)
        assert.strictEqual(device.savedActivation, 0)
        read(device.CharacteristicLastActivation, 0)
      })
    })
    it('works without a history service', function () {
      const device = createService(MotionDetector, undefined, null)
      read(device.CharacteristicLastActivation, 0)
      device.events.MOTION(true)
      read(device.CharacteristicLastActivation, 0)
    })
  })
})
