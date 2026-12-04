'use strict'

const lowBatteryNames = ['LOWBAT', 'LOW_BAT']
const percentageNames = ['BATTERY_LEVEL', 'BATTERY_STATE', 'BATTERY_PERCENTAGE', 'BATTERY_PERCENT', 'STATE_OF_CHARGE']

// Runs inside the device query, with oChannel pointing to each channel, including
// maintenance channels. Value() reads the CCU state without waking the device.
const discoveryScript = [
  'Write(\',"battery":[\');',
  'boolean batteryFirst = true;',
  'object oBatteryDP;',
  ...lowBatteryNames.concat(percentageNames).map(name => {
    const unit = percentageNames.includes(name) ? '%' : ''
    const writeDatapoint = `
      if (batteryFirst) { batteryFirst = false; } else { Write(','); }
      Write('{"datapoint":"${name}","unit":"${unit}","value":"' # oBatteryDP.Value() # '"}');`
    const writeIfSupported = unit ? `if (oBatteryDP.ValueUnit() == "%") { ${writeDatapoint} }` : writeDatapoint
    return `oBatteryDP = oChannel.DPByHssDP("${name}"); if (oBatteryDP) { ${writeIfSupported} }`
  }),
  'Write(\']\');'
].join('\n')

function lowBatteryValue (value) {
  if (value === true || value === 1 || value === 'true' || value === '1') return 1
  if (value === false || value === 0 || value === 'false' || value === '0') return 0
}

function percentageValue (value) {
  if (typeof value !== 'number' && typeof value !== 'string') return
  if (typeof value === 'string' && value.trim() === '') return
  const number = Number(value)
  if (Number.isFinite(number) && number >= 0 && number <= 100) return Math.round(number)
}

function initialize (accessory, datapoints, Service, Characteristic) {
  // Prefer this channel's percentage if the device has more than one source.
  const low = datapoints.filter(dp => lowBatteryNames.indexOf(dp.datapoint) !== -1)
  const percentages = datapoints.filter(dp => percentageNames.indexOf(dp.datapoint) !== -1 && dp.unit === '%')
  const percentage = percentages.find(dp => dp.channel === accessory.adress) || percentages[0]
  if (!low.length && !percentage) return
  const root = accessory.services.find(service => service.UUID !== Service.AccessoryInformation.UUID && service !== accessory.loggingService)
  if (!root) return

  const lowCharacteristics = []
  accessory.addLowBatCharacteristic(root, Characteristic)
  lowCharacteristics.push(accessory.lowBatCharacteristic)
  let levelCharacteristic
  let level
  if (percentage) {
    const BatteryService = Service.Battery || Service.BatteryService
    const battery = accessory.services.find(service => service.UUID === BatteryService.UUID) || new BatteryService(accessory.name + ' Battery')
    if (accessory.services.indexOf(battery) === -1) accessory.services.push(battery)
    levelCharacteristic = battery.getCharacteristic(Characteristic.BatteryLevel)
    lowCharacteristics.push(battery.getCharacteristic(Characteristic.StatusLowBattery))
    battery.getCharacteristic(Characteristic.ChargingState).updateValue(2) // Not chargeable
  }

  const states = new Map()
  function status () {
    if (low.length) {
      const values = low.map(dp => states.get(dp.channel + '.' + dp.datapoint))
      if (values.indexOf(1) !== -1) return 1
      if (values.every(value => value === 0)) return 0
    } else if (level !== undefined) {
      return level <= 20 ? 1 : 0
    }
  }
  function publish () {
    const value = status()
    if (value !== undefined) {
      accessory.lowBat = value === 1
      lowCharacteristics.forEach(characteristic => characteristic.updateValue(value))
    }
  }
  function update (dp, value) {
    if (dp === percentage) {
      const parsed = percentageValue(value)
      if (parsed === undefined) return
      level = parsed
      levelCharacteristic.updateValue(level)
    } else {
      const parsed = lowBatteryValue(value)
      if (parsed === undefined) return
      states.set(dp.channel + '.' + dp.datapoint, parsed)
    }
    publish()
  }
  const sources = low.concat(percentage ? [percentage] : [])
  accessory.batteryEvent = function (channel, datapoint, value) {
    const source = sources.find(dp => dp.channel === channel && dp.datapoint === datapoint)
    if (!source) return false
    update(source, value)
    return true
  }
  sources.forEach(dp => {
    accessory.platform.registerAdressForEventProcessingAtAccessory(dp.channel + '.' + dp.datapoint, accessory)
    update(dp, dp.value)
  })

  function read (dp, callback) {
    const intf = dp.channel.split('.')[0]
    accessory.platform.getValue(intf, dp.channel, dp.datapoint, value => {
      update(dp, value)
      callback(value)
    })
  }
  lowCharacteristics.forEach(characteristic => {
    characteristic.on('get', callback => {
      const refresh = low.length ? low : [percentage]
      let pending = refresh.length
      refresh.forEach(dp => read(dp, () => {
        if (--pending === 0) {
          const value = status()
          callback(value === undefined ? new Error('Battery status unavailable') : null, value)
        }
      }))
    })
  })
  if (percentage) {
    levelCharacteristic.on('get', callback => read(percentage, value => {
      const parsed = percentageValue(value)
      callback(parsed === undefined ? new Error('Battery level unavailable') : null, parsed)
    }))
  }
}

module.exports = { discoveryScript, initialize }
