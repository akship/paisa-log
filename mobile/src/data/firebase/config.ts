import AsyncStorage from "@react-native-async-storage/async-storage";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { getApp, getApps, initializeApp } from "firebase/app";
import * as firebaseAuth from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { Platform } from "react-native";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

function createAuth() {
  if (Platform.OS === "web") {
    return firebaseAuth.getAuth(app);
  }

  // Metro resolves firebase/auth to index.rn.js which exports getReactNativePersistence
  const getRnPersistence = (
    firebaseAuth as unknown as {
      getReactNativePersistence?: (storage: typeof AsyncStorage) => firebaseAuth.Persistence;
    }
  ).getReactNativePersistence;

  if (getRnPersistence) {
    try {
      return firebaseAuth.initializeAuth(app, {
        persistence: getRnPersistence(AsyncStorage),
      });
    } catch {
      // Already initialized during fast refresh
      return firebaseAuth.getAuth(app);
    }
  }

  return firebaseAuth.getAuth(app);
}

export const auth = createAuth();
export const db = getFirestore(app);

export function configureGoogleSignIn(): void {
  if (Platform.OS === "web") return;
  GoogleSignin.configure({
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  });
}
