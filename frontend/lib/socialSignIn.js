import { Platform } from 'react-native'
import Constants, { ExecutionEnvironment } from 'expo-constants'
import * as AppleAuthentication from 'expo-apple-authentication'

/*
 * Talks to the Google and Apple sign-in SDKs on the phone.
 *
 * Google's SDK is native code that Expo Go doesn't include, so it is only
 * loaded in real builds (EAS / development builds) once a Google client ID is
 * configured. Everywhere else the Google button is simply hidden.
 * Apple's SDK is built into Expo, but Sign in with Apple only exists on iOS.
 */
const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
const isExpoGo =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient

let google = null
if (webClientId && !isExpoGo && Platform.OS !== 'web') {
  try {
    google = require('@react-native-google-signin/google-signin')
    google.GoogleSignin.configure({
      // The Web client ID is what makes Google return an ID token for our API.
      webClientId,
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    })
  } catch (error) {
    console.log('Google sign-in is not available in this build', error)
    google = null
  }
}

export const isGoogleSignInAvailable = () => google !== null

/** Opens Google's account picker. Returns the ID token, or null if cancelled. */
export const getGoogleIdToken = async () => {
  await google.GoogleSignin.hasPlayServices()
  const response = await google.GoogleSignin.signIn()

  if (!google.isSuccessResponse(response)) {
    return null // the user closed the picker
  }
  return response.data.idToken
}

/** Forget the Google account, so the picker shows again next time. */
export const signOutOfGoogle = async () => {
  if (!google) {
    return
  }
  try {
    await google.GoogleSignin.signOut()
  } catch (error) {
    console.log('Google sign-out failed', error)
  }
}

export const isAppleSignInAvailable = async () => {
  try {
    return await AppleAuthentication.isAvailableAsync()
  } catch {
    return false
  }
}

/** Shows Apple's sign-in sheet. Returns the credential, or null if cancelled. */
export const getAppleCredential = async () => {
  try {
    return await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    })
  } catch (error) {
    if (error.code === 'ERR_REQUEST_CANCELED') {
      return null
    }
    throw error
  }
}
