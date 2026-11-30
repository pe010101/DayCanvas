import { browserLocalPersistence, type Persistence } from "firebase/auth";
// Web entry; Metro picks persistence.native.ts on Android/iOS.
export function authPersistence(): Persistence {
  return browserLocalPersistence;
}
