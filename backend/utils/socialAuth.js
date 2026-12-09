const crypto = require('crypto')
const jwt = require('jsonwebtoken')

/*
 * Verifies the ID tokens that Google and Apple give the app after sign-in.
 *
 * The app must never just send us an email address: anyone could send any email.
 * Instead it sends the token Google or Apple signed, and we check:
 *   - the signature, using the provider's public keys (published as a "JWKS")
 *   - the issuer (it really came from Google / Apple)
 *   - the audience (it was issued for OUR app, not someone else's)
 *   - the expiry
 * Only then do we trust the email and user id inside it.
 */
const PROVIDERS = {
  google: {
    label: 'Google',
    jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs',
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
    audienceEnv: 'GOOGLE_CLIENT_IDS',
  },
  apple: {
    label: 'Apple',
    jwksUrl: 'https://appleid.apple.com/auth/keys',
    issuers: ['https://appleid.apple.com'],
    audienceEnv: 'APPLE_CLIENT_IDS',
  },
}

class SocialAuthError extends Error {
  constructor(message, status = 401) {
    super(message)
    this.status = status
  }
}

// Comma-separated list in the env, e.g. "web-client-id,ios-client-id"
const audiencesFor = (provider) =>
  (process.env[PROVIDERS[provider].audienceEnv] || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)

// Public keys rarely change: cache them for an hour, and refetch early when a
// token uses a key id we haven't seen (the provider rotated its keys).
const KEY_CACHE_MS = 60 * 60 * 1000
const keyCache = {}

const fetchKeys = async (provider) => {
  const response = await fetch(PROVIDERS[provider].jwksUrl)
  if (!response.ok) {
    throw new SocialAuthError(
      `Could not reach ${PROVIDERS[provider].label} to verify the sign-in. Please try again.`,
      503,
    )
  }
  const { keys } = await response.json()
  const byId = new Map(
    keys.map((jwk) => [
      jwk.kid,
      crypto.createPublicKey({ key: jwk, format: 'jwk' }),
    ]),
  )
  keyCache[provider] = { keys: byId, fetchedAt: Date.now() }
  return byId
}

const getPublicKey = async (provider, kid) => {
  const cached = keyCache[provider]
  const fresh = cached && Date.now() - cached.fetchedAt < KEY_CACHE_MS
  if (fresh && cached.keys.has(kid)) {
    return cached.keys.get(kid)
  }
  const keys = await fetchKeys(provider)
  return keys.get(kid)
}

/**
 * Returns the token's claims (sub, email, email_verified, name...) if it is
 * genuine, otherwise throws a SocialAuthError.
 * `getKey` can be swapped in tests, so they don't need the internet.
 */
const verifyIdToken = async (
  provider,
  idToken,
  { getKey = getPublicKey } = {},
) => {
  const config = PROVIDERS[provider]
  if (!config) {
    throw new SocialAuthError('Unknown sign-in provider', 400)
  }

  const audience = audiencesFor(provider)
  if (audience.length === 0) {
    throw new SocialAuthError(
      `${config.label} sign-in is not set up on the server yet`,
      503,
    )
  }

  if (typeof idToken !== 'string' || idToken.length === 0) {
    throw new SocialAuthError(`Missing ${config.label} sign-in token`, 400)
  }

  // Only accept RS256: never let the token choose a weaker algorithm (e.g. "none").
  const decoded = jwt.decode(idToken, { complete: true })
  if (!decoded || decoded.header.alg !== 'RS256' || !decoded.header.kid) {
    throw new SocialAuthError(`Invalid ${config.label} sign-in token`)
  }

  const key = await getKey(provider, decoded.header.kid)
  if (!key) {
    throw new SocialAuthError(`Invalid ${config.label} sign-in token`)
  }

  try {
    return jwt.verify(idToken, key, {
      algorithms: ['RS256'],
      issuer: config.issuers,
      audience,
    })
  } catch {
    throw new SocialAuthError(
      `${config.label} sign-in could not be verified. Please try again.`,
    )
  }
}

module.exports = { verifyIdToken, SocialAuthError, PROVIDERS }
