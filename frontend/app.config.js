/*
 * Adds to app.json at build time.
 *
 * Google's config plugin refuses to build without the iOS URL scheme of your
 * Google iOS client ID, so it is only added once that is configured. Until
 * then the app builds normally and the Google button stays hidden.
 */
module.exports = ({ config }) => {
  const iosUrlScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME

  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      ...(iosUrlScheme
        ? [['@react-native-google-signin/google-signin', { iosUrlScheme }]]
        : []),
    ],
  }
}
