import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Linking, StyleSheet, Text, View } from 'react-native';
import { scannerImages } from '../assets/images';
import { AppButton } from '../components/AppButton';
import { HeaderButton } from '../components/HeaderButton';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { ScannerDeviceListItem } from '../components/ScannerDeviceListItem';
import { ScannerNotice } from '../components/ScannerNotice';
import { usePairedScanners, useScannerPairing, useScannerPairingFlow } from '../hooks/useScanner';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { appStyles } from '../theme/appStyles';
import { ScannerService } from '../services/scanners/ScannerService';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import type { ScannerDevice, ScannerError } from '../types/scanner';
import { showInfoAlert } from '../utils/alerts';
import { getScannerErrorMessage } from '../utils/scanner';

type Props = RootStackScreenProps<'ScannerPair'>;

/** iOS pairing steps: an already-paired scanner, then (first time) BLE mode, then the pairing code. */
type BarcodeStage = 'checking' | 'paired' | 'bleMode' | 'pair';

/**
 * Pairs a barcode scanner with a trade-show scanner product.
 * - iOS (BSH-32B, BLE):
 *   1. If the SDK already has a scanner paired with this iPad, offer it (one tap, no codes).
 *   2. Step 1 of 2: Star's BLE-mode setup code (first time only; switches the scanner out of keyboard mode).
 *   3. Step 2 of 2: the SDK's iPad pairing code; the scanner connects when it reads it.
 * - Android (any Star USB scanner) and the mock: lists plugged-in scanners to tap.
 * On success the scanner is saved on the row and Scanner Output opens (POS: saved on the POS station,
 * back to POS Settings).
 */
export function ScannerPairScreen({ navigation, route }: Props): React.JSX.Element {
  // A Trade Show scanner row, or the POS station's direct scanner (`forPos`, v2.5).
  const { itemId } = route.params;
  const { isConnecting, pair } = useScannerPairingFlow(itemId);
  const [connectError, setConnectError] = useState<ScannerError | null>(null);

  const finish = useCallback(
    async (device: ScannerDevice) => {
      setConnectError(null);
      const error = await pair(device);
      if (error === 'cancelled') {
        return;
      }
      if (!error) {
        if (itemId) {
          navigation.replace('ScannerOutput', { itemId });
        } else {
          navigation.goBack();
        }
      } else if (error.code === 'USB_PERMISSION_DENIED') {
        setConnectError(error);
      } else {
        showInfoAlert(strings.alerts.connectionFailedTitle, getScannerErrorMessage(error));
      }
    },
    [itemId, navigation, pair],
  );

  const paired = usePairedScanners();
  const [stage, setStage] = useState<BarcodeStage>('checking');
  useEffect(() => {
    if (stage === 'checking' && (paired.scanners.length > 0 || !paired.isChecking)) {
      setStage(paired.scanners.length > 0 ? 'paired' : 'bleMode');
    }
  }, [paired.isChecking, paired.scanners.length, stage]);

  const isListMode = ScannerService.pairingMode !== 'barcode';
  const pairing = useScannerPairing(device => {
    finish(device).catch(() => undefined);
  }, isListMode || stage === 'pair');
  const { discover, isDiscovering, mode } = pairing;
  const showRetry = mode !== 'barcode' || stage === 'pair';

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: showRetry
        ? () => (
            <HeaderButton
              label={strings.common.retry}
              disabled={isDiscovering}
              onPress={() => discover()}
            />
          )
        : undefined,
    });
  }, [navigation, discover, isDiscovering, showRetry]);

  const error = connectError ?? pairing.error;
  const retry = (): void => {
    setConnectError(null);
    discover().catch(() => undefined);
  };

  return (
    <View style={[appStyles.whiteScreen, styles.container]}>
      {pairing.isMock ? <Text style={styles.mock}>{strings.scannerPair.mockBadge}</Text> : null}

      {error?.code === 'BLUETOOTH_UNAUTHORIZED' || error?.code === 'BLUETOOTH_OFF' ? (
        <ScannerNotice
          title={strings.scannerPair.bluetoothTitle}
          message={
            error.code === 'BLUETOOTH_OFF'
              ? strings.scannerPair.bluetoothOff
              : strings.scannerPair.bluetoothUnauthorized
          }
          actions={[
            {
              label: strings.scannerPair.openSettings,
              onPress: () => {
                Linking.openSettings().catch(() => undefined);
              },
            },
            { label: strings.scannerPair.tryAgain, onPress: retry },
          ]}
        />
      ) : error?.code === 'USB_PERMISSION_DENIED' ? (
        <ScannerNotice
          title={strings.scannerPair.usbDeniedTitle}
          message={strings.scannerPair.usbDeniedSteps}
          actions={[{ label: strings.scannerPair.tryAgain, onPress: retry }]}
        />
      ) : error ? (
        <ScannerNotice
          title={strings.alerts.connectionFailedTitle}
          message={getScannerErrorMessage(error)}
          actions={[{ label: strings.scannerPair.tryAgain, onPress: retry }]}
        />
      ) : null}

      {mode === 'barcode' && stage === 'checking' ? (
        <View style={styles.checking} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.starBlue} />
          <Text style={styles.waitingLabel}>{strings.scannerPair.checkingPaired}</Text>
        </View>
      ) : mode === 'barcode' && stage === 'paired' ? (
        <View style={appStyles.fill}>
          <Text style={styles.title} accessibilityRole="header">
            {strings.scannerPair.pairedTitle}
          </Text>
          <Text style={styles.steps}>{strings.scannerPair.pairedSteps}</Text>
          {paired.scanners.map(device => (
            <ScannerDeviceListItem
              key={device.id}
              device={device}
              onPress={chosen => {
                finish(chosen).catch(() => undefined);
              }}
            />
          ))}
          <View style={styles.stepButtons}>
            <AppButton
              label={strings.scannerPair.pairDifferent}
              variant="neutral"
              onPress={() => setStage('bleMode')}
            />
          </View>
        </View>
      ) : mode === 'barcode' ? (
        <View style={styles.barcodeSection}>
          {paired.scanners[0] ? (
            <View style={styles.pairedBanner}>
              <Text style={styles.pairedBannerText}>
                {strings.scannerPair.alreadyPaired(paired.scanners[0].name)}
              </Text>
              <AppButton
                label={strings.scannerPair.useIt}
                onPress={() => {
                  const device = paired.scanners[0];
                  if (device) {
                    finish(device).catch(() => undefined);
                  }
                }}
              />
            </View>
          ) : null}
          {stage === 'bleMode' ? (
            <>
              <Text style={styles.title} accessibilityRole="header">
                {strings.scannerPair.bleModeTitle}
              </Text>
              <Text style={styles.steps}>{strings.scannerPair.bleModeSteps}</Text>
              <View style={styles.codeBox}>
                <Image
                  accessibilityLabel={strings.scannerPair.bleModeTitle}
                  source={scannerImages.bleMode}
                  style={styles.bleModeCode}
                  resizeMode="contain"
                />
              </View>
              <AppButton label={strings.scannerPair.next} onPress={() => setStage('pair')} />
            </>
          ) : (
            <>
              <Text style={styles.title} accessibilityRole="header">
                {strings.scannerPair.barcodeTitle}
              </Text>
              <Text style={styles.steps}>{strings.scannerPair.barcodeSteps}</Text>
              <View style={styles.codeBox}>
                {pairing.pairingImage ? (
                  <Image
                    accessibilityLabel={strings.scannerPair.barcodeTitle}
                    source={{ uri: `data:image/png;base64,${pairing.pairingImage}` }}
                    style={pairingCodeStyles[pairing.codeType]}
                    resizeMode="contain"
                  />
                ) : (
                  <ActivityIndicator color={colors.starBlue} />
                )}
              </View>
              <View style={styles.stepButtons}>
                <AppButton
                  label={strings.scannerPair.back}
                  variant="neutral"
                  onPress={() => setStage('bleMode')}
                />
                <AppButton
                  label={
                    pairing.codeType === 'dataMatrix'
                      ? strings.scannerPair.showCode128
                      : strings.scannerPair.showDataMatrix
                  }
                  variant="neutral"
                  onPress={pairing.toggleCodeType}
                />
              </View>
              {isDiscovering ? (
                <View style={styles.waiting} accessibilityLiveRegion="polite">
                  <ActivityIndicator color={colors.starBlue} />
                  <Text style={styles.waitingLabel}>{strings.scannerPair.waiting}</Text>
                </View>
              ) : null}
            </>
          )}
        </View>
      ) : (
        <View style={appStyles.fill}>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {strings.scannerPair.listTitle}
            </Text>
            {isDiscovering ? (
              <View style={styles.waiting}>
                <ActivityIndicator color={colors.starBlue} />
                <Text style={styles.waitingLabel}>{strings.scannerPair.searching}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.steps}>{strings.scannerPair.listSteps}</Text>
          <FlatList
            data={pairing.devices}
            keyExtractor={device => device.id}
            renderItem={({ item }) => (
              <ScannerDeviceListItem
                device={item}
                onPress={device => {
                  finish(device).catch(() => undefined);
                }}
              />
            )}
            ListEmptyComponent={
              !isDiscovering && !error ? (
                <ScannerNotice
                  title={strings.scannerPair.noScannersTitle}
                  message={strings.scannerPair.noScannersMessage}
                  actions={[{ label: strings.common.retry, onPress: retry }]}
                />
              ) : undefined
            }
          />
        </View>
      )}
      <LoadingOverlay visible={isConnecting} label={strings.scannerPair.connecting} />
    </View>
  );
}

const pairingCodeStyles = StyleSheet.create({
  dataMatrix: { width: sizes.pairingDataMatrix, height: sizes.pairingDataMatrix },
  code128: { width: sizes.pairingCode128.width, height: sizes.pairingCode128.height },
});

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.xxl, paddingTop: spacing.lg },
  mock: { color: colors.textSecondary, fontSize: fontSize.sm, fontStyle: 'italic' },
  barcodeSection: { alignItems: 'center', gap: spacing.md },
  checking: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xxl,
  },
  stepButtons: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  bleModeCode: { width: sizes.bleModeCode, height: sizes.bleModeCode },
  pairedBanner: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.backgroundGrouped,
  },
  pairedBannerText: { flex: 1, color: colors.textPrimary, fontSize: fontSize.lg },
  header: { flexDirection: 'row', alignItems: 'center' },
  title: { color: colors.textTertiary, fontSize: fontSize.title3, fontWeight: fontWeight.bold },
  steps: { color: colors.textSecondary, fontSize: fontSize.lg, marginVertical: spacing.xs },
  codeBox: {
    minHeight: sizes.pairingDataMatrix + spacing.md * 2,
    minWidth: sizes.pairingDataMatrix + spacing.md * 2,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    backgroundColor: colors.white,
  },
  waiting: { flexDirection: 'row', alignItems: 'center', marginLeft: spacing.lg },
  waitingLabel: { color: colors.textSecondary, fontSize: fontSize.lg, marginLeft: spacing.xs },
});
