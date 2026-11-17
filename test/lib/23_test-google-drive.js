'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { OAuth2Client } = require('google-auth-library')

// Keep OAuth construction real; replace disk, interactive input and the remote Drive API.
function createDrive (options = {}) {
  const calls = []
  const writes = []
  const token = { access_token: 'test-token', refresh_token: 'test-refresh-token' }
  const api = {
    files: {
      list: function (params, callback) {
        calls.push({ method: 'list', params })
        callback(options.error || null, { data: { files: options.files || [] } })
      },
      create: function (params, callback) {
        calls.push({ method: 'create', params })
        callback(null, { data: { id: params.media ? 'picture-id' : 'folder-id' } })
      }
    }
  }
  const sandbox = {
    module: { exports: {} },
    process: { env: { HOME: '/test' }, stdin: {}, stdout: {} },
    console: { log: function () {} },
    require: function (name) {
      if (name === 'googleapis') return { google: { drive: () => api } }
      if (name === 'fs') {
        return {
          readFile: function (filename, callback) {
            if (filename.endsWith('client_secret.json')) {
              callback(null, JSON.stringify({ installed: { client_id: 'test-id', client_secret: 'test-secret', redirect_uris: ['http://localhost'] } }))
            } else if (options.newToken) callback(new Error('No cached token'))
            else callback(null, JSON.stringify(token))
          },
          mkdirSync: function () {},
          writeFileSync: function (filename, data, flags) { writes.push({ filename, data, flags }) }
        }
      }
      if (name === 'readline') {
        return { createInterface: () => ({ question: (prompt, onAnswer) => onAnswer('test-code'), close: function () {} }) }
      }
      return require(name)
    }
  }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../ChannelServices/google_drive.js'), 'utf8'), sandbox)
  const Drive = sandbox.module.exports.drive
  return { drive: new Drive(), calls, writes, token }
}

describe('Google Drive API compatibility', function () {
  it('uses cached OAuth credentials and uploads into an existing folder', function () {
    const { drive, calls, token } = createDrive({ files: [{ id: 'existing-folder' }] })
    const picture = Buffer.from('test-image')
    drive.storePicture('Doorbell', picture)
    assert.equal(calls.length, 2)
    assert.ok(calls[0].params.auth instanceof OAuth2Client)
    assert.equal(calls[0].params.auth.credentials.access_token, token.access_token)
    assert.equal(calls[0].params.auth.credentials.refresh_token, token.refresh_token)
    assert.equal(calls[1].params.resource.parents[0], 'existing-folder')
    assert.equal(calls[1].params.media.body, picture)
  })

  it('creates a missing picture folder using the response data id', function () {
    const { drive, calls } = createDrive()
    drive.storePicture('Doorbell', Buffer.from('test-image'))
    assert.equal(calls.length, 3)
    assert.equal(calls[1].params.resource.mimeType, 'application/vnd.google-apps.folder')
    assert.equal(calls[2].params.resource.parents[0], 'folder-id')
  })

  it('does not upload when the folder lookup fails', function () {
    const { drive, calls } = createDrive({ error: new Error('Drive unavailable') })
    drive.storePicture('Doorbell', Buffer.from('test-image'))
    assert.equal(calls.length, 1)
  })

  it('saves newly issued tokens with the modern OAuth client', function () {
    const original = OAuth2Client.prototype.getToken
    try {
      OAuth2Client.prototype.getToken = function (code, callback) {
        assert.equal(code, 'test-code')
        callback(null, { access_token: 'new-token' })
      }
      const { drive, calls, writes } = createDrive({ newToken: true })
      drive.storePicture('Doorbell', Buffer.from('test-image'))
      assert.equal(writes.length, 1)
      assert.equal(JSON.parse(writes[0].data).access_token, 'new-token')
      assert.equal(writes[0].flags.mode, 0o600)
      assert.equal(calls[0].params.auth.credentials.access_token, 'new-token')
    } finally {
      OAuth2Client.prototype.getToken = original
    }
  })
})
