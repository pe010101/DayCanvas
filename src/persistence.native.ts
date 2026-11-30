import AsyncStorage from "@react-native-async-storage/async-storage";
import * as AuthApi from "firebase/auth";
import type { Persistence } from "firebase/auth";
// Firebase 12 exports this function in its React Native entry, but the shared .d.ts file does not list it.
// Reading it through the namespace keeps the real SDK; the runtime check catches a wrong entry.
const nativeApi = AuthApi as typeof AuthApi & {
  getReactNativePersistence(storage: typeof AsyncStorage): Persistence;
};
export function authPersistence(): Persistence {
  if (typeof nativeApi.getReactNativePersistence !== "function")
    throw new Error(
      "Firebase React Native persistence is not available: check the Firebase/Expo versions.",
    );
  return nativeApi.getReactNativePersistence(AsyncStorage);
}
