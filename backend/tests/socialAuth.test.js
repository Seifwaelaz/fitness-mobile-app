const { describe, test, before, after, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('crypto')
const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')

process.env.SECRET = 'test-secret'
process.env.GOOGLE_CLIENT_IDS = 'google-web-client-id,google-ios-client-id'
process.env.APPLE_CLIENT_IDS = 'com.seifwael.fitnessmobileapp'

const socialAuth = require('../utils/socialAuth')
const User = require('../models/userModel')
const {
  googleLogin,
  appleLogin,
  loginUser,
} = require('../controllers/userController')

// A fake provider: our own RSA key pair stands in for Google's and Apple's
// signing keys, so tests run offline but go through the real verification code.
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
})
const getKey = async (_provider, kid) =>
  kid === 'test-key' ? publicKey : undefined

const sign = (claims, key = privateKey) =>
  jwt.sign(claims, key, {
    algorithm: 'RS256',
    keyid: 'test-key',
    ...(claims.exp ? {} : { expiresIn: '5m' }),
  })

const googleToken = (claims = {}) =>
  sign({
    iss: 'https://accounts.google.com',
    aud: 'google-web-client-id',
    sub: 'google-123',
    email: 'alex@example.com',
    email_verified: true,
    name: 'Alex Doe',
    ...claims,
  })

const appleToken = (claims = {}) =>
  sign({
    iss: 'https://appleid.apple.com',
    aud: 'com.seifwael.fitnessmobileapp',
    sub: 'apple-456',
    email: 'jamie@privaterelay.appleid.com',
    email_verified: 'true',
    ...claims,
  })

// Minimal stand-in for Express's req/res, enough to call a controller.
const call = async (handler, body) => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(payload) {
      this.body = payload
      return this
    },
  }
  await handler({ body }, res)
  return res
}

describe('verifyIdToken', () => {
  const verify = (token) =>
    socialAuth.verifyIdToken('google', token, { getKey })

  test('accepts a genuine token and returns its claims', async () => {
    const claims = await verify(googleToken())
    assert.equal(claims.sub, 'google-123')
    assert.equal(claims.email, 'alex@example.com')
  })

  test('accepts any of the configured client ids', async () => {
    const claims = await verify(googleToken({ aud: 'google-ios-client-id' }))
    assert.equal(claims.sub, 'google-123')
  })

  const rejects = async (token, status = 401) => {
    await assert.rejects(verify(token), (error) => {
      assert.ok(error instanceof socialAuth.SocialAuthError)
      assert.equal(error.status, status)
      return true
    })
  }

  test('rejects a token issued for a different app', () =>
    rejects(googleToken({ aud: 'someone-elses-app' })))

  test('rejects a token from a different issuer', () =>
    rejects(googleToken({ iss: 'https://evil.example' })))

  test('rejects an expired token', () =>
    rejects(googleToken({ exp: Math.floor(Date.now() / 1000) - 60 })))

  test('rejects a token signed with someone else’s key', () => {
    const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
    return rejects(
      sign(
        {
          iss: 'https://accounts.google.com',
          aud: 'google-web-client-id',
          sub: 'x',
        },
        other.privateKey,
      ),
    )
  })

  test('rejects tokens using a weaker algorithm', () =>
    rejects(
      jwt.sign(
        { iss: 'https://accounts.google.com', aud: 'google-web-client-id' },
        'guessable-secret',
        { algorithm: 'HS256', keyid: 'test-key' },
      ),
    ))

  test('rejects a missing token with 400', () => rejects(undefined, 400))

  test('reports 503 when the provider is not set up', async () => {
    const saved = process.env.GOOGLE_CLIENT_IDS
    delete process.env.GOOGLE_CLIENT_IDS
    try {
      await rejects(googleToken(), 503)
    } finally {
      process.env.GOOGLE_CLIENT_IDS = saved
    }
  })
})

describe('Google and Apple sign-in', () => {
  let mongod
  const realVerify = socialAuth.verifyIdToken

  before(async () => {
    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
    await User.init() // build the unique indexes before the tests rely on them
    // Controllers call socialAuth.verifyIdToken; point it at the fake keys.
    socialAuth.verifyIdToken = (provider, token) =>
      realVerify(provider, token, { getKey })
  })

  after(async () => {
    socialAuth.verifyIdToken = realVerify
    await mongoose.disconnect()
    await mongod.stop()
  })

  beforeEach(() => User.deleteMany({}))

  test('creates a new user without a password and returns our own JWT', async () => {
    const res = await call(googleLogin, { idToken: googleToken() })

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.email, 'alex@example.com')
    assert.equal(res.body.name, 'Alex Doe')

    const user = await User.findOne({ googleId: 'google-123' })
    assert.equal(user.password, undefined)
    const { _id } = jwt.verify(res.body.token, process.env.SECRET)
    assert.equal(_id, String(user._id))
  })

  test('recognizes a returning user by Google id, even after an email change', async () => {
    await call(googleLogin, { idToken: googleToken() })
    const res = await call(googleLogin, {
      idToken: googleToken({ email: 'alex.new@example.com' }),
    })

    assert.equal(res.statusCode, 200)
    assert.equal(await User.countDocuments(), 1)
  })

  test('links to an existing email/password account when Google verified the email', async () => {
    await User.signup('Alex', 'Alex@Example.com', 'Str0ng!Passw0rd')

    const res = await call(googleLogin, { idToken: googleToken() })

    assert.equal(res.statusCode, 200)
    assert.equal(await User.countDocuments(), 1)
    const user = await User.findOne({ googleId: 'google-123' })
    assert.ok(user.password, 'the password still works after linking')
  })

  test('refuses to link when the email is not verified', async () => {
    await User.signup('Alex', 'alex@example.com', 'Str0ng!Passw0rd')

    const res = await call(googleLogin, {
      idToken: googleToken({ email_verified: false }),
    })

    assert.equal(res.statusCode, 400)
    assert.match(res.body.error, /already in use/)
    assert.equal(await User.countDocuments({ googleId: 'google-123' }), 0)
  })

  test('password login on a Google-only account explains what to do', async () => {
    await call(googleLogin, { idToken: googleToken() })

    const res = await call(loginUser, {
      email: 'alex@example.com',
      password: 'anything',
    })

    assert.equal(res.statusCode, 400)
    assert.match(res.body.error, /Google or Apple/)
  })

  test('rejects a forged token with 401 and creates no user', async () => {
    const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
    const forged = sign(
      {
        iss: 'https://accounts.google.com',
        aud: 'google-web-client-id',
        sub: 'attacker',
        email: 'victim@example.com',
        email_verified: true,
      },
      other.privateKey,
    )

    const res = await call(googleLogin, { idToken: forged })

    assert.equal(res.statusCode, 401)
    assert.equal(await User.countDocuments(), 0)
  })

  test('Apple: keeps the name from the first sign-in, when later ones send none', async () => {
    const first = await call(appleLogin, {
      identityToken: appleToken(),
      fullName: { givenName: 'Jamie', familyName: 'Lee' },
    })
    const second = await call(appleLogin, {
      identityToken: appleToken(),
      fullName: null,
    })

    assert.equal(first.statusCode, 200)
    assert.equal(first.body.name, 'Jamie Lee')
    assert.equal(second.statusCode, 200)
    assert.equal(second.body.name, 'Jamie Lee')
    assert.equal(await User.countDocuments(), 1)
  })

  test('Apple: falls back to the email name when no name is shared', async () => {
    const res = await call(appleLogin, { identityToken: appleToken() })

    assert.equal(res.statusCode, 200)
    assert.equal(res.body.name, 'jamie')
  })
})
