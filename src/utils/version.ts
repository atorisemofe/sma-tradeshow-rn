import DeviceInfo from 'react-native-device-info';

/** App version string shown on Home, e.g. "Version: 1.0.1". Matches the Swift "<version>.<build>" format. */
export function getAppVersionLabel(): string {
  return `${DeviceInfo.getVersion()}.${DeviceInfo.getBuildNumber()}`;
}
