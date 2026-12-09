import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import { useUserContext } from './useUserContext'
import {
  getAppleCredential,
  getGoogleIdToken,
  isAppleSignInAvailable,
  isGoogleSignInAvailable,
} from '../lib/socialSignIn'

/*
 * "Continue with Google / Apple". The phone gets a signed token from Google or
 * Apple, our API verifies it and answers with the same user object as
 * /user/login, so from there on it works exactly like useLogin.
 */
export const useSocialLogin = () => {
  const [error, setError] = useState(null)
  const [loadingProvider, setLoadingProvider] = useState(null) // 'Google' | 'Apple' | null
  const [appleAvailable, setAppleAvailable] = useState(false)
  const { dispatch } = useUserContext()

  useEffect(() => {
    isAppleSignInAvailable().then(setAppleAvailable)
  }, [])

  // Same as the end of useLogin.
  const finishLogin = async (path, body) => {
    const response = await fetch(
      `${process.env.EXPO_PUBLIC_API_URL}/user/${path}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    )

    const json = await response.json()

    if (!response.ok) {
      setError(json.error)
      return
    }

    await AsyncStorage.setItem('user', JSON.stringify(json))
    dispatch({ type: 'LOGIN', payload: json })
  }

  const run = async (provider, signIn) => {
    setError(null)
    setLoadingProvider(provider)
    try {
      await signIn()
    } catch (err) {
      console.log(`${provider} sign-in failed`, err)
      setError(
        err instanceof TypeError
          ? 'Could not connect to the server. Please try again.'
          : `${provider} sign-in failed. Please try again.`,
      )
    } finally {
      setLoadingProvider(null)
    }
  }

  const loginWithGoogle = () =>
    run('Google', async () => {
      const idToken = await getGoogleIdToken()
      if (idToken) {
        await finishLogin('google', { idToken })
      }
    })

  const loginWithApple = () =>
    run('Apple', async () => {
      const credential = await getAppleCredential()
      if (credential) {
        // Apple only shares the name on the first sign-in, so send it along.
        await finishLogin('apple', {
          identityToken: credential.identityToken,
          fullName: credential.fullName,
        })
      }
    })

  return {
    loginWithGoogle,
    loginWithApple,
    googleAvailable: isGoogleSignInAvailable(),
    appleAvailable,
    loadingProvider,
    error,
  }
}
