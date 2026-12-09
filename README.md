# Fitness Mobile App

A full-stack fitness tracking mobile application built with React Native and Expo, backed by a Node.js and Express REST API.

## Features

- **User authentication** — Register, log in, and log out.
- **Continue with Google / Apple** — One-tap sign-in. The API checks Google's and Apple's signed tokens before trusting them, and links to an existing account with the same verified email.
- **Workout management** — Create workouts, view workout details, edit workouts, and delete workouts.
- **User profiles** — View account information and upload, change, or remove profile pictures.
- **Secure authentication** — Password hashing and JWT-based authentication.
- **Cloud image storage** — Profile pictures stored using Cloudinary.
- **Persistent sessions** — User information stored locally using AsyncStorage.
- **Light and dark themes** — Automatically adapts to the device's system appearance.
- **Responsive mobile UI** — Reusable themed components, loading indicators, and error feedback.

## Screenshots

### Landing Page

<p align="center">
  <img src="screenshots/landing-dark.png" width="300" />
  <img src="screenshots/landing-light.png" width="300" />
</p>

### Authentication

<p align="center">
  <img src="screenshots/login.png" width="300" />
</p>

### Workouts

<p align="center">
  <img src="screenshots/workouts.png" width="300" />
  <img src="screenshots/workout-details.png" width="300" />
</p>

### Workout Management

<p align="center">
  <img src="screenshots/edit-workout.png" width="300" />
  <img src="screenshots/delete-confirmation.png" width="300" />
</p>

### Profile

<p align="center">
  <img src="screenshots/profile.png" width="300" />
</p>

### Android Screenshots

<p align="center">
  <img src="screenshots/android-landing.png" width="250" />
  <img src="screenshots/android-workouts.png" width="250" />
  <img src="screenshots/android-profile.png" width="250" />
</p>

## Supported Platforms

- Android — Built and tested on a physical Android device.
- iOS — Tested on a physical iPhone using Expo Go.

## Tech Stack

### Mobile App

- React Native
- Expo
- Expo Router
- JavaScript
- AsyncStorage
- Google Sign-In (`@react-native-google-signin/google-signin`)
- Sign in with Apple (`expo-apple-authentication`)

### Backend

- Node.js
- Express.js
- MongoDB
- Mongoose
- JSON Web Tokens (JWT)
- bcrypt
- Cloudinary
- Multer
- Node's built-in test runner + mongodb-memory-server (`npm test`)

## Project Structure

```text
fitness-mobile-app/
├── frontend/    # React Native and Expo application
└── backend/     # Express REST API
```

## Getting Started

### Prerequisites

- Node.js and npm
- MongoDB database
- Expo Go for development, or an appropriate native development setup
- Cloudinary account for profile picture uploads

### 1. Clone the repository

```bash
git clone https://github.com/Seifwaelaz/fitness-mobile-app.git
cd fitness-mobile-app
```

### 2. Configure the backend

Navigate to the backend directory and install dependencies:

```bash
cd backend
npm install
```

Create a `.env` file in `backend/` with the environment variables required by the application, including your MongoDB connection string, JWT secret, and Cloudinary credentials.

Start the backend:

```bash
npm run dev
```

### 3. Configure the frontend

In a separate terminal:

```bash
cd frontend
npm install
```

Configure `EXPO_PUBLIC_API_URL` in the frontend environment file to point to your backend API.

Start Expo:

```bash
npx expo start
```

Open the application using Expo Go or an appropriate development build.

### 4. (Optional) Google and Apple sign-in

The buttons only appear once they are set up, so the app works without this step.

**Google** (needs a development or EAS build; Google's SDK doesn't run in Expo Go):

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project and configure the OAuth consent screen.
2. Create OAuth client IDs: **Web application** (this is what makes Google return a token for the API), **Android** (package `com.seifwael.fitness_mobileapp` plus your signing key's SHA-1, from `eas credentials`) and **iOS** (bundle ID `com.seifwael.fitnessmobileapp`).
3. Frontend: set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` (the iOS client ID reversed: `com.googleusercontent.apps.…`). For EAS builds, add them as EAS environment variables.
4. Backend: set `GOOGLE_CLIENT_IDS` to your client IDs, comma-separated.

**Apple** (iOS only; the button hides on Android):

1. Real builds need a paid Apple Developer Program membership with Sign in with Apple enabled for `com.seifwael.fitnessmobileapp`. You can test for free in Expo Go on an iPhone.
2. Backend: set `APPLE_CLIENT_IDS=com.seifwael.fitnessmobileapp` (add `host.exp.Exponent` while testing in Expo Go).

See `backend/.env.example` and `frontend/.env.example` for every setting.

## Tests

```bash
cd backend
npm test
```

The tests sign fake Google and Apple tokens with a local key pair and check that genuine tokens are accepted and forged, expired or wrong-app tokens are rejected, using a real in-memory MongoDB.

## Deployment

The backend REST API is deployed on Vercel:

https://fitness-mobile-app.vercel.app

The Android application was built and tested as an APK using Expo EAS.

The iOS application was tested using Expo Go.

## Future Improvements

- Automated testing
- TypeScript support
- Additional workout tracking capabilities

## Author

**Seif Wael**

[GitHub Profile](https://github.com/Seifwaelaz)
