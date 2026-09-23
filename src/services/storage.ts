import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { createJSONStorage, type StateStorage } from 'zustand/middleware';
import { appConfig } from '../config/appConfig';

/**
 * AsyncStorage database used for persisted app state (replaces UserDefaults).
 * A dedicated database keeps app data separate from any third-party library storage.
 */
const database = createAsyncStorage(appConfig.storage.databaseName);

const stateStorage: StateStorage = {
  getItem: name => database.getItem(name),
  setItem: (name, value) => database.setItem(name, value),
  removeItem: name => database.removeItem(name),
};

/** JSON storage adapter for zustand's `persist` middleware. */
export const persistStorage = createJSONStorage(() => stateStorage);
