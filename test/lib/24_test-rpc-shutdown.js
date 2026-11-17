'use strict'

const assert = require('node:assert/strict')
const xmlrpc = require('homematic-xmlrpc')
const HomeMaticRPC = require('../../HomeMaticRPC').HomeMaticRPC

describe('RPC shutdown', function () {
  let server

  afterEach(function (done) {
    if (server) server.close(done)
    else done()
  })

  function createRPC (onError) {
    const log = { info: function () {}, debug: function () {}, error: onError }
    const rpc = new HomeMaticRPC(log, '127.0.0.1', 9090, 0, { config: {} })
    rpc.localIP = '127.0.0.1'
    rpc.ccuport = server.httpServer.address().port
    return rpc
  }

  it('unregisters the registered callback URL without logging an error on success', function (done) {
    const calls = []
    let rpc
    server = xmlrpc.createServer({ host: '127.0.0.1', port: 0 }, function () {
      rpc = createRPC(function () { done(new Error('Successful shutdown logged an error')) })
      rpc.connect()
    })
    server.on('init', function (err, params, callback) {
      assert.ifError(err)
      calls.push(params)
      callback(null, '')
      if (calls.length === 1) {
        // Inspect the shutdown result after the real XML-RPC response arrives.
        const client = rpc.client
        const methodCall = client.methodCall.bind(client)
        client.methodCall = function (method, args, onResponse) {
          methodCall(method, args, function (error, value) {
            onResponse(error, value)
            try {
              assert.ifError(error)
              assert.deepEqual(calls, [
                ['http://127.0.0.1:9090', 'homebridge_BidCos-RF.'],
                ['http://127.0.0.1:9090']
              ])
              done()
            } catch (error) { done(error) }
          })
        }
        rpc.stop()
      }
    })
    server.on('error', done)
  })

  it('still logs an actual XML-RPC fault during unregistration', function (done) {
    server = xmlrpc.createServer({ host: '127.0.0.1', port: 0 }, function () {
      const rpc = createRPC(function (message, error) {
        try {
          assert.match(message, /Error while removing eventserver/)
          assert.equal(error.faultCode, 42)
          assert.equal(error.faultString, 'Unregistration failed')
          done()
        } catch (error) { done(error) }
      })
      rpc.client = xmlrpc.createClient({ host: '127.0.0.1', port: rpc.ccuport })
      rpc.stop()
    })
    server.on('init', function (err, params, callback) {
      assert.ifError(err)
      const fault = new Error('Unregistration failed')
      fault.faultCode = 42
      fault.faultString = 'Unregistration failed'
      callback(fault)
    })
    server.on('error', done)
  })
})
