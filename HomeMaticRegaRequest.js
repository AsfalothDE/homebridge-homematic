'use strict'

var http = require('http')

function HomeMaticRegaRequest (log, ccuip) {
  this.log = log
  this.ccuIP = ccuip
  this.timeout = 120
}

HomeMaticRegaRequest.prototype = {

  script: function (script, callback) {
    const postOptions = {
      host: this.ccuIP,
      port: '8181',
      path: '/tclrega.exe',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(script)
      }
    }

    let completed = false
    const complete = (data, error) => {
      if (completed) return
      completed = true
      clearTimeout(timer)
      if (error) {
        this.log.error('[ReGa] Request to %s failed: %s', this.ccuIP, error.message)
      }
      callback(data)
    }

    const postReq = http.request(postOptions, res => {
      let data = ''
      res.setEncoding('binary')

      res.on('data', chunk => {
        data += chunk
      })

      res.on('error', error => complete(undefined, error))
      res.on('end', () => {
        const pos = data.lastIndexOf('<xml><exec>')
        complete(data.substring(0, pos))
      })
    })

    postReq.on('error', error => complete(undefined, error))
    const timer = setTimeout(() => {
      postReq.destroy()
      complete(undefined, new Error('timeout after ' + this.timeout + ' seconds'))
    }, this.timeout * 1000)

    postReq.end(script)
  },

  getValue: function (channel, datapoint, callback) {
    var script = 'var d = dom.GetObject("' + channel + '.' + datapoint + '");if (d){Write(d.Value());}'
    this.script(script, function (data) {
      if (data !== undefined) {
        callback(data)
      }
    })
  },

  setValue: function (channel, datapoint, value) {
    // check explicitDouble
    if (typeof value === 'object') {
      let v = value['explicitDouble']
      if (v !== undefined) {
        value = v
      }
    }
    this.log.debug('Rega SetValue %s of %s.%s', value, channel, datapoint)
    var script = 'var d = dom.GetObject("' + channel + '.' + datapoint + '");if (d){d.State("' + value + '");}'
    this.script(script, function (data) {

    })
  },

  setVariable: function (channel, value) {
    var script = 'var d = dom.GetObject("' + channel + '");if (d){d.State("' + value + '");}'
    this.script(script, function (data) {

    })
  },

  getVariable: function (channel, callback) {
    var script = 'var d = dom.GetObject("' + channel + '");if (d){Write(d.State());}'
    this.script(script, function (data) {
      if (data !== undefined) {
        callback(data)
      }
    })
  },

  isInt: function (n) {
    return Number(n) === n && n % 1 === 0
  },

  isFloat: function (n) {
    return n === Number(n) && n % 1 !== 0
  }

}

module.exports = {
  HomeMaticRegaRequest: HomeMaticRegaRequest
}
