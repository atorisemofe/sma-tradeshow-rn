import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { PosStationStatus } from '../components/PosStationStatus';
import { reconnectPosStationIfActive, usePosStation } from '../hooks/usePos';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { usePosStore } from '../store/posStore';
import { appStyles } from '../theme/appStyles';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import type { DrawerChannel, PrinterDescriptor } from '../types/printer';
import { showInfoAlert } from '../utils/alerts';
import {
  posDrawerChannels,
  posDrawerOptions,
  posPrinterScannerSupported,
} from '../utils/posStation';
import { getInterfaceLabel, getModelDisplayName } from '../utils/printerModels';

type Props = RootStackScreenProps<'PosSettings'>;

function deviceLabel(device: PrinterDescriptor): string {
  const parts = [getModelDisplayName(device.model), getInterfaceLabel(device.interfaceType)];
  if (device.macAddress) {
    parts.push(strings.tradeShow.mac(device.macAddress));
  } else {
    parts.push(device.identifier);
  }
  return parts.join(' · ');
}

/**
 * POS Settings (v2.5): shop details (name, receipt header, tax, currency) and the POS station —
 * receipt printer, cash drawer (on the printer's DK port, the mPOP's built-in drawer, or an
 * mC-Connect Drawer) and scanner (via printer or direct) — with Connect, Test Print and Open Drawer.
 * Devices are found with the same printer search and scanner pairing as Trade Show.
 */
export function PosSettingsScreen({ navigation }: Props): React.JSX.Element {
  const settings = usePosStore(state => state.settings);
  const station = usePosStore(state => state.station);
  const updateSettings = usePosStore(state => state.updateSettings);
  const setPrinter = usePosStore(state => state.setPrinter);
  const setDrawer = usePosStore(state => state.setDrawer);
  const setDrawerChannel = usePosStore(state => state.setDrawerChannel);
  const setScanner = usePosStore(state => state.setScanner);
  const controls = usePosStation();
  const [taxText, setTaxText] = useState(String(settings.taxRatePercent));

  // Apply station changes to a connected station right away.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    reconnectPosStationIfActive();
  }, [station]);

  const commitTax = (): void => {
    const value = Number(taxText.replace(',', '.'));
    if (!Number.isFinite(value) || value < 0 || value > 100 || taxText.trim() === '') {
      showInfoAlert(strings.pos.invalidTaxTitle, strings.pos.invalidTaxMessage);
      setTaxText(String(settings.taxRatePercent));
      return;
    }
    updateSettings({ taxRatePercent: value });
  };

  const drawerOptions = posDrawerOptions(station.printer);
  const drawer = station.drawer;
  const scanner = station.scanner;
  const viaPrinterSupported = posPrinterScannerSupported(station.printer);

  return (
    <ScrollView style={appStyles.whiteScreen} contentContainerStyle={styles.content}>
      <Section title={strings.pos.shopSection}>
        <Field
          label={strings.pos.storeName}
          value={settings.storeName}
          onChangeText={storeName => updateSettings({ storeName })}
        />
        <Field
          label={strings.pos.receiptHeader}
          value={settings.receiptHeader}
          onChangeText={receiptHeader => updateSettings({ receiptHeader })}
        />
        <View style={styles.fieldRow}>
          <Field
            label={strings.pos.taxRate}
            value={taxText}
            onChangeText={setTaxText}
            onBlur={commitTax}
            keyboardType="decimal-pad"
            narrow
          />
          <Field
            label={strings.pos.currency}
            value={settings.currencySymbol}
            onChangeText={currencySymbol => updateSettings({ currencySymbol })}
            maxLength={3}
            narrow
          />
        </View>
      </Section>

      <Section title={strings.pos.printerSection}>
        <View style={styles.deviceRow}>
          <Text style={[styles.deviceName, !station.printer && styles.muted]} numberOfLines={1}>
            {station.printer ? deviceLabel(station.printer) : strings.pos.noPrinter}
          </Text>
          <AppButton
            label={station.printer ? strings.pos.change : strings.pos.choosePrinter}
            variant="neutral"
            onPress={() => navigation.navigate('PrinterSearch', { posSlot: 'printer' })}
          />
          {station.printer ? (
            <AppButton
              label={strings.pos.forget}
              variant="neutral"
              onPress={() => setPrinter(null)}
            />
          ) : null}
        </View>
      </Section>

      <Section title={strings.pos.drawerSection}>
        <Segmented
          options={[
            { value: 'none', label: strings.pos.drawerNone },
            { value: 'printer', label: strings.pos.drawerOnPrinter },
            { value: 'controller', label: strings.pos.drawerController },
          ]}
          selected={drawer.kind}
          onSelect={kind => {
            if (kind === 'none') {
              setDrawer({ kind: 'none' });
            } else if (kind === 'printer') {
              setDrawer({ kind: 'printer', channel: 1 });
            } else {
              setDrawer({
                kind: 'controller',
                device: drawer.kind === 'controller' ? drawer.device : null,
                channel: 1,
              });
            }
          }}
        />
        {drawer.kind === 'printer' ? (
          !station.printer ? (
            <Text style={styles.note}>{strings.pos.choosePrinterFirst}</Text>
          ) : drawerOptions.builtIn ? (
            <Text style={styles.note}>{strings.pos.builtInNote}</Text>
          ) : !drawerOptions.dkPort ? (
            <Text style={styles.note}>{strings.stations.noDkPort}</Text>
          ) : (
            <ChannelPicker
              channels={posDrawerChannels(drawer)}
              selected={drawer.channel}
              onSelect={setDrawerChannel}
            />
          )
        ) : null}
        {drawer.kind === 'controller' ? (
          <>
            <View style={styles.deviceRow}>
              <Text style={[styles.deviceName, !drawer.device && styles.muted]} numberOfLines={1}>
                {drawer.device ? deviceLabel(drawer.device) : strings.pos.noDrawer}
              </Text>
              <AppButton
                label={drawer.device ? strings.pos.change : strings.pos.chooseController}
                variant="neutral"
                onPress={() =>
                  navigation.navigate('PrinterSearch', { posSlot: 'drawerController' })
                }
              />
            </View>
            <ChannelPicker
              channels={posDrawerChannels(drawer)}
              selected={drawer.channel}
              onSelect={setDrawerChannel}
            />
          </>
        ) : null}
      </Section>

      <Section title={strings.pos.scannerSection}>
        <Segmented
          options={[
            { value: 'none', label: strings.pos.scannerNone },
            {
              value: 'printer',
              label: strings.pos.scannerViaPrinterOption,
              disabled: !viaPrinterSupported,
            },
            { value: 'direct', label: strings.pos.scannerDirectOption },
          ]}
          selected={scanner.mode}
          onSelect={mode => {
            if (mode === 'none' || mode === 'printer') {
              setScanner({ mode });
            } else {
              setScanner({
                mode: 'direct',
                device: scanner.mode === 'direct' ? scanner.device : null,
              });
            }
          }}
        />
        {scanner.mode === 'printer' || (!viaPrinterSupported && station.printer) ? (
          <Text style={styles.note}>
            {viaPrinterSupported ? strings.pos.viaPrinterNote : strings.pos.viaPrinterUnsupported}
          </Text>
        ) : null}
        {scanner.mode === 'direct' ? (
          <>
            <View style={styles.deviceRow}>
              <Text style={[styles.deviceName, !scanner.device && styles.muted]} numberOfLines={1}>
                {scanner.device?.name ?? strings.pos.noScanner}
              </Text>
              <AppButton
                label={scanner.device ? strings.pos.change : strings.pos.pairScanner}
                variant="neutral"
                onPress={() => navigation.navigate('ScannerPair', { forPos: true })}
              />
            </View>
            <Text style={styles.note}>{strings.pos.directNote}</Text>
          </>
        ) : null}
      </Section>

      <Section title={strings.pos.stationSection}>
        <PosStationStatus
          lines={controls.lines}
          isActive={controls.isActive}
          hasPrinter={controls.hasPrinter}
          onConnectToggle={() => {
            (controls.isActive ? controls.disconnect() : controls.connect()).catch(() => undefined);
          }}
          onSetUp={() => navigation.navigate('PrinterSearch', { posSlot: 'printer' })}
        />
        <View style={styles.buttons}>
          <AppButton
            label={strings.pos.testPrint}
            disabled={!controls.hasPrinter || controls.isPrinting}
            onPress={() => {
              controls.testPrint().catch(() => undefined);
            }}
          />
          <AppButton
            label={strings.pos.testDrawer}
            disabled={!controls.hasDrawer}
            onPress={() => {
              controls.openDrawer().catch(() => undefined);
            }}
          />
          <AppButton
            label={strings.pos.printBarcodes}
            disabled={!controls.hasPrinter || controls.isPrinting}
            onPress={() => {
              controls.printBarcodeSheet().catch(() => undefined);
            }}
          />
        </View>
      </Section>
    </ScrollView>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  keyboardType?: 'default' | 'decimal-pad';
  maxLength?: number;
  narrow?: boolean;
}

function Field({
  label,
  value,
  onChangeText,
  onBlur,
  keyboardType = 'default',
  maxLength = 40,
  narrow = false,
}: FieldProps): React.JSX.Element {
  return (
    <View style={[styles.field, narrow && styles.fieldNarrow]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        keyboardType={keyboardType}
        maxLength={maxLength}
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel={label}
      />
    </View>
  );
}

interface SegmentOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

function Segmented<T extends string>({
  options,
  selected,
  onSelect,
}: {
  options: SegmentOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
}): React.JSX.Element {
  return (
    <View style={styles.segments} accessibilityRole="radiogroup">
      {options.map(option => {
        const isSelected = option.value === selected;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected, disabled: option.disabled }}
            disabled={option.disabled}
            onPress={() => onSelect(option.value)}
            style={[
              styles.segment,
              isSelected && styles.segmentSelected,
              option.disabled && styles.segmentDisabled,
            ]}
          >
            <Text style={[styles.segmentLabel, isSelected && styles.segmentLabelSelected]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ChannelPicker({
  channels,
  selected,
  onSelect,
}: {
  channels: DrawerChannel[];
  selected: DrawerChannel;
  onSelect: (channel: DrawerChannel) => void;
}): React.JSX.Element {
  return (
    <View style={styles.channelRow}>
      <Text style={styles.fieldLabel}>{strings.pos.channel}</Text>
      <Segmented
        options={channels.map(channel => ({ value: String(channel), label: String(channel) }))}
        selected={String(selected)}
        onSelect={value => onSelect(Number(value) as DrawerChannel)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.xxxl, paddingVertical: spacing.xl, gap: spacing.lg },
  section: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  sectionTitle: { color: colors.textTertiary, fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  fieldRow: { flexDirection: 'row', gap: spacing.md },
  field: { gap: spacing.xxs, maxWidth: sizes.scannerFieldWidth },
  fieldNarrow: { width: sizes.dropdownMinWidth },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: fontSize.base,
    fontWeight: fontWeight.semibold,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.separator,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSize.lg,
    color: colors.textPrimary,
  },
  deviceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  deviceName: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.medium,
  },
  muted: { color: colors.textSecondary, fontWeight: fontWeight.regular },
  note: { color: colors.textSecondary, fontSize: fontSize.base },
  segments: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  segment: {
    borderWidth: 1,
    borderColor: colors.separator,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  segmentSelected: { borderColor: colors.starBlue, backgroundColor: colors.starBlue },
  segmentDisabled: { opacity: 0.4 },
  segmentLabel: { color: colors.textPrimary, fontSize: fontSize.base },
  segmentLabelSelected: { color: colors.white, fontWeight: fontWeight.semibold },
  channelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
