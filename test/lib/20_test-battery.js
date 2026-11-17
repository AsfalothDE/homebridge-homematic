'use strict'

const assert = require('assert')
const log = require('./logger')._system
const homebridge = require('./homebridge-mock')()
require('../../index')(homebridge)
const Service = homebridge.hap.Service
const Characteristic = homebridge.hap.Characteristic
const Generic = require('../../ChannelServices/HomeKitGenericService').HomeKitGenericService
const initialize = require('../../ChannelServices/HomeMaticBattery').initialize

function makeAccessory (datapoints) {
  const readings = {}
  const root = new Service.Thermostat('Heating')
  const accessory = {
    name: 'Heating',
    log,
    adress: 'HmIP-RF.TEST:1',
    services: [new Service.AccessoryInformation(), root],
    platform: {
      registerAdressForEventProcessingAtAccessory: function () {},
      getValue: function (intf, channel, dp, callback) { callback(readings[channel + '.' + dp]) }
    },
    addLowBatCharacteristic: Generic.prototype.addLowBatCharacteristic
  }
  initialize(accessory, datapoints, Service, Characteristic)
  return { accessory, root, readings }
}

function source (datapoint, value, unit, channel) {
  return { channel: channel || 'HmIP-RF.TEST:0', datapoint, value, unit }
}

function lowValue (root) {
  return root.getCharacteristic(Characteristic.StatusLowBattery).value
}

describe('Automatic battery reporting', function () {
  it('initializes LOW_BAT and handles string and boolean events from maintenance channel', function () {
    const { accessory, root } = makeAccessory([source('LOW_BAT', 'true')])
    assert.strictEqual(lowValue(root), 1)
    assert.strictEqual(accessory.batteryEvent('HmIP-RF.OTHER:0', 'LOW_BAT', false), false)
    accessory.batteryEvent('HmIP-RF.TEST:0', 'LOW_BAT', 'false')
    assert.strictEqual(lowValue(root), 0)
    accessory.batteryEvent('HmIP-RF.TEST:0', 'LOW_BAT', true)
    assert.strictEqual(lowValue(root), 1)
  })

  it('reads the warning on request, including a cleared warning', function (done) {
    const { root, readings } = makeAccessory([source('LOWBAT', 'true')])
    readings['HmIP-RF.TEST:0.LOWBAT'] = false
    root.getCharacteristic(Characteristic.StatusLowBattery).emit('get', (error, value) => {
      assert.ifError(error)
      assert.strictEqual(value, 0)
      done()
    })
  })

  it('does not clear an active warning from another source', function () {
    const { accessory, root } = makeAccessory([source('LOWBAT', 1), source('LOW_BAT', 0)])
    assert.strictEqual(lowValue(root), 1)
    accessory.batteryEvent('HmIP-RF.TEST:0', 'LOWBAT', 0)
    assert.strictEqual(lowValue(root), 0)
  })

  it('does not expose voltages or invent percentage values for warning-only devices', function () {
    const { accessory } = makeAccessory([source('LOWBAT', 0), source('BATTERY_STATE', 2.9, 'V')])
    assert.strictEqual(accessory.services.length, 2)
    assert.strictEqual(accessory.batteryEvent('HmIP-RF.TEST:0', 'BATTERY_STATE', 2.5), false)
    const voltageOnly = makeAccessory([source('BATTERY_STATE', 2.9, 'V')]).accessory
    assert.strictEqual(voltageOnly.batteryEvent, undefined)
    const mains = makeAccessory([]).accessory
    assert.strictEqual(mains.services.length, 2)
    assert.strictEqual(mains.lowBatCharacteristic, undefined)
  })

  it('publishes actual percentage values and keeps the device warning authoritative', function (done) {
    const { accessory, root, readings } = makeAccessory([source('LOW_BAT', 0), source('BATTERY_STATE', '65.4', '%')])
    const battery = accessory.services.find(service => service.UUID === Service.BatteryService.UUID)
    const level = battery.getCharacteristic(Characteristic.BatteryLevel)
    assert.strictEqual(level.value, 65)
    assert.strictEqual(battery.getCharacteristic(Characteristic.ChargingState).value, 2)
    accessory.batteryEvent('HmIP-RF.TEST:0', 'BATTERY_STATE', 10)
    assert.strictEqual(level.value, 10)
    assert.strictEqual(lowValue(root), 0)
    assert.strictEqual(lowValue(battery), 0)
    readings['HmIP-RF.TEST:0.BATTERY_STATE'] = 0
    level.emit('get', (error, value) => {
      assert.ifError(error)
      assert.strictEqual(value, 0)
      done()
    })
  })

  it('derives a warning at 20 percent only when no warning datapoint exists', function () {
    const { accessory, root } = makeAccessory([source('BATTERY_LEVEL', 20, '%')])
    assert.strictEqual(lowValue(root), 1)
    accessory.batteryEvent('HmIP-RF.TEST:0', 'BATTERY_LEVEL', 21)
    assert.strictEqual(lowValue(root), 0)
  })

  it('ignores invalid percentages and reports unavailable reads as errors', function (done) {
    const { accessory } = makeAccessory([source('BATTERY_LEVEL', 67, '%')])
    const level = accessory.services[2].getCharacteristic(Characteristic.BatteryLevel)
    ;[null, undefined, true, '', ' ', 'garbage', NaN, Infinity, -1, 101].forEach(value => {
      accessory.batteryEvent('HmIP-RF.TEST:0', 'BATTERY_LEVEL', value)
      assert.strictEqual(level.value, 67)
    })
    level.emit('get', (error, value) => {
      assert.ok(error)
      assert.strictEqual(value, undefined)
      done()
    })
  })

  it('attaches the warning to the device service when a history service comes first', function () {
    const { accessory, root } = makeAccessory([])
    accessory.loggingService = new Service.LightSensor('History stand-in')
    accessory.services.splice(1, 0, accessory.loggingService)
    initialize(accessory, [source('LOWBAT', 1)], Service, Characteristic)
    assert.strictEqual(lowValue(root), 1)
    assert.strictEqual(accessory.loggingService.characteristics.some(c => c.UUID === Characteristic.StatusLowBattery.UUID), false)
  })

  ;[
    ['BidCos-RF', 'HM-CC-RT-DN', 'CLIMATECONTROL_RT_TRANSCEIVER', 'LOWBAT'],
    ['HmIP-RF', 'HmIP-eTRV-2', 'HEATING_CLIMATECONTROL_TRANSCEIVER', 'LOW_BAT'],
    ['BidCos-RF', 'HM-Sec-SC', 'SHUTTER_CONTACT', 'LOWBAT'],
    ['HmIP-RF', 'HmIP-SWDO', 'SHUTTER_CONTACT_TRANSCEIVER', 'LOW_BAT']
  ].forEach(([intf, deviceType, channelType, warning]) => {
    it('routes channel 0 warnings to ' + deviceType + ' with only the functional channel selected', function () {
      const channel = intf + '.BATTERYTEST:1'
      const maintenance = intf + '.BATTERYTEST:0'
      const data = {
        devices: [{
          type: deviceType,
          address: 'BATTERYTEST',
          channels: [
            { cId: 1, name: 'Maintenance', type: 'MAINTENANCE', intf, address: maintenance, access: '255', battery: [{ datapoint: warning, value: '1' }] },
            { cId: 2, name: 'Device', type: channelType, intf, address: channel, access: '255' }
          ]
        }],
        subsection: [2]
      }
      const platform = new homebridge.PlatformType(log, { ccu_ip: '127.0.0.1', subsection: 'HomeKit', testdata: JSON.stringify(data) })
      platform.accessories(accessories => {
        assert.strictEqual(accessories.length, 1)
        const accessory = accessories[0]
        assert.strictEqual(accessory.lowBatCharacteristic.value, 1)
        // Use the real RPC routing implementation (including isMultiChannel=false).
        const RPC = require('../../HomeMaticRPC').HomeMaticRPC
        const rpc = new RPC(log, '127.0.0.1', 0, intf === 'HmIP-RF' ? 2 : 0, platform)
        rpc.handleEvent('event', [intf, 'BATTERYTEST:0', warning, false])
        assert.strictEqual(accessory.lowBatCharacteristic.value, 0)
        rpc.handleEvent('event', [intf, 'BATTERYTEST:0', warning, true])
        assert.strictEqual(accessory.lowBatCharacteristic.value, 1)
        accessory.shutdown()
      })
    })
  })
})
