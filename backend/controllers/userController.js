const jwt = require('jsonwebtoken')
const User = require('../models/userModel')
const cloudinary = require('../config/cloudinary')
const socialAuth = require('../utils/socialAuth')

const createToken = (_id) => {
  return jwt.sign({ _id: _id }, process.env.SECRET)
}

const signupUser = async (req, res) => {
  const { email, password, name } = req.body
  try {
    const user = await User.signup(name, email, password)
    const token = createToken(user._id)
    res
      .status(200)
      .json({ name, email, token, profilePicture: user.profilePicture })
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
}

const loginUser = async (req, res) => {
  const { email, password } = req.body
  try {
    const user = await User.login(email, password)
    const token = createToken(user._id)
    res.status(200).json({
      name: user.name,
      email,
      token,
      profilePicture: user.profilePicture,
    })
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
}

// Google and Apple sign-in end exactly like loginUser: our own JWT plus the
// same user fields, so the app stores and uses all three logins the same way.
const sendSocialLogin = (res, user) => {
  const token = createToken(user._id)
  res.status(200).json({
    name: user.name,
    email: user.email,
    token,
    profilePicture: user.profilePicture,
  })
}

const sendSocialError = (res, error) => {
  const status =
    error instanceof socialAuth.SocialAuthError ? error.status : 400
  res.status(status).json({ error: error.message })
}

const googleLogin = async (req, res) => {
  try {
    const claims = await socialAuth.verifyIdToken('google', req.body.idToken)
    const user = await User.socialLogin('google', {
      providerId: claims.sub,
      email: claims.email,
      emailVerified: claims.email_verified === true,
      name: claims.name,
    })
    sendSocialLogin(res, user)
  } catch (error) {
    sendSocialError(res, error)
  }
}

const appleLogin = async (req, res) => {
  try {
    const claims = await socialAuth.verifyIdToken(
      'apple',
      req.body.identityToken,
    )
    // Apple puts no name in the token, and only gives the app the user's name
    // the very first time they sign in, so the app passes it along.
    const { givenName, familyName } = req.body.fullName || {}
    const name = [givenName, familyName]
      .filter((part) => typeof part === 'string' && part.trim())
      .join(' ')
      .slice(0, 60)
    const user = await User.socialLogin('apple', {
      providerId: claims.sub,
      email: claims.email,
      // Apple sends this as true or as the string "true"
      emailVerified:
        claims.email_verified === true || claims.email_verified === 'true',
      name,
    })
    sendSocialLogin(res, user)
  } catch (error) {
    sendSocialError(res, error)
  }
}

const uploadProfilePicture = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image was uploaded' })
  }

  try {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'fitness_app/profile_pictures',
        },
        (error, result) => {
          if (error) {
            reject(error)
          }

          resolve(result)
        },
      )

      stream.end(req.file.buffer)
    })

    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        profilePicture: result.secure_url,
        profilePicturePublicId: result.public_id,
      },
      { returnDocument: 'after' },
    )

    res.status(200).json({
      profilePicture: user.profilePicture,
    })
  } catch (error) {
    res.status(400).json({
      error: error.message,
    })
  }
}

const deleteProfilePicture = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)

    if (!user.profilePicturePublicId) {
      return res.status(400).json({
        error: 'No profile picture to delete',
      })
    }

    await cloudinary.uploader.destroy(user.profilePicturePublicId)

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        profilePicture: null,
        profilePicturePublicId: null,
      },
      { returnDocument: 'after' },
    )

    res.status(200).json({
      profilePicture: updatedUser.profilePicture,
    })
  } catch (error) {
    res.status(400).json({
      error: error.message,
    })
  }
}

module.exports = {
  signupUser,
  loginUser,
  googleLogin,
  appleLogin,
  uploadProfilePicture,
  deleteProfilePicture,
}
