const mongoose = require('mongoose')
const validator = require('validator')
const bcrypt = require('bcrypt')

const Schema = mongoose.Schema

const userSchema = new Schema({
  email: {
    type: String,
    required: true,
    unique: true,
  },
  // Accounts created with Google or Apple have no password.
  password: {
    type: String,
    required: function () {
      return !this.googleId && !this.appleId
    },
  },
  name: {
    type: String,
    required: true,
  },
  profilePicture: {
    type: String,
    default: null,
  },
  profilePicturePublicId: {
    type: String,
    default: null,
  },
  // The provider's permanent user id ("sub" in the token). Sparse: only
  // users who signed in with that provider have one, and each is unique.
  googleId: {
    type: String,
    unique: true,
    sparse: true,
  },
  appleId: {
    type: String,
    unique: true,
    sparse: true,
  },
})

userSchema.statics.signup = async function (name, email, password) {
  if (!email || !password || !name.trim()) {
    throw Error('All fields must be filled')
  }
  if (!validator.isEmail(email)) {
    throw Error('Email is not a valid email')
  }

  if (!validator.isStrongPassword(password)) {
    throw Error('Password is not strong enough')
  }

  const exists = await this.findOne({ email })

  if (exists) {
    throw Error('Email already in use')
  }

  const salt = await bcrypt.genSalt(10)
  const hash = await bcrypt.hash(password, salt)

  const user = await this.create({ email, password: hash, name })

  return user
}

userSchema.statics.login = async function (email, password) {
  if (!email || !password) {
    throw Error('All fields must be filled')
  }

  if (!validator.isEmail(email)) {
    throw Error('Email is not a valid email')
  }

  const user = await this.findOne({ email })

  if (!user) {
    throw Error('User does not exist')
  }

  // Signed up with Google or Apple: there is no password to compare against.
  if (!user.password) {
    throw Error(
      'This account uses Google or Apple sign-in. Please continue with that button.',
    )
  }

  const match = await bcrypt.compare(password, user.password)

  if (!match) {
    throw Error('Incorrect Password')
  }

  return user
}

/**
 * Finds or creates the user for a verified Google or Apple sign-in.
 * `profile` comes from the provider's token, which the controller has already
 * verified, so it can be trusted.
 */
userSchema.statics.socialLogin = async function (provider, profile) {
  const { providerId, email, emailVerified, name } = profile
  const idField = provider === 'google' ? 'googleId' : 'appleId'

  // 1. Returning user: match on the provider's permanent id, not the email,
  //    because people can change the email on their Google or Apple account.
  const returning = await this.findOne({ [idField]: providerId })
  if (returning) {
    return returning
  }

  if (!email) {
    throw Error('Your account did not share an email address')
  }

  // 2. Someone already signed up with this email and a password: link the
  //    accounts, but only if the provider has verified they own that email.
  //    Otherwise anyone could take over an account by claiming its email.
  const existing = await this.findOne({ email }).collation({
    locale: 'en',
    strength: 2, // case-insensitive match
  })
  if (existing) {
    if (!emailVerified) {
      throw Error('Email already in use. Please log in with your password.')
    }
    existing[idField] = providerId
    await existing.save()
    return existing
  }

  // 3. Brand new user: no password, they always sign in with the provider.
  return this.create({
    email: email.toLowerCase(),
    name: name || email.split('@')[0],
    [idField]: providerId,
  })
}

module.exports = mongoose.model('User', userSchema)
