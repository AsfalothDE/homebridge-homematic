'use strict'
var ServiceMock = require('./service-mock').Service
var CharacteristicMock = require('./characteristic-mock').Characteristic
require('./mock-types')
var AccessoryMock = require('./accessory-mock').Accessory
var uuidMock = require('./uuid-mock')
var User = require('./user-mock').User

function DoorbellControllerMock (options) {
  this.options = options
  this.ringCount = 0
}

DoorbellControllerMock.prototype.ringDoorbell = function () {
  this.ringCount++
}

module.exports = function (context) {
  return new HombridgeMock(context)
}

function HombridgeMock (context) {
  this.context = context
  this.hap = {
    Service: ServiceMock,
    Characteristic: CharacteristicMock,
    Accessory: AccessoryMock,
    DoorbellController: DoorbellControllerMock,
    uuid: uuidMock
  }
  this.user = User
  this.platformAccessory = AccessoryMock
  this.values = {}
  this.listeners = {}
}

HombridgeMock.prototype.registerPlatform = function (name, title, Platform) {
  this.pluginName = name
  this.configName = title
  this.PlatformType = Platform
}

HombridgeMock.prototype.publishExternalAccessories = function (pluginName, accessories) {
  this.publishedPluginName = pluginName
  this.publishedExternalAccessories = accessories
}

HombridgeMock.prototype.on = function (event, listener) {
  this.listeners[event] = listener
}
