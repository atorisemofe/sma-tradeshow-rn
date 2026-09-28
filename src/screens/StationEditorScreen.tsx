import React, { useLayoutEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { HeaderButton } from '../components/HeaderButton';
import { ProductImage } from '../components/ProductImage';
import { StationSlotPicker } from '../components/StationSlotPicker';
import { getProductsByCategory } from '../data/catalog';
import { strings } from '../i18n/strings';
import type { RootStackScreenProps } from '../navigation/types';
import { ScannerService } from '../services/scanners/ScannerService';
import { stationConnections } from '../services/stations/StationConnectionManager';
import { createTradeShowItem, useTradeShowStore } from '../store/tradeShowStore';
import { appStyles } from '../theme/appStyles';
import { colors, fontSize, fontWeight, radius, sizes, spacing } from '../theme/theme';
import type { CatalogEntry, CategoryKey } from '../types/catalog';
import type { Station, StationScannerMode } from '../types/station';
import type { TradeShowItem } from '../types/tradeShow';
import { confirmAlert, showInfoAlert } from '../utils/alerts';
import {
  findStationForItem,
  hasBuiltInStationDrawer,
  isStationPrinterCandidate,
  nextStationName,
  normaliseStation,
  stationMemberIds,
  supportsDkDrawer,
  supportsPrinterScanner,
} from '../utils/stations';

type Props = RootStackScreenProps<'StationEditor'>;

type Slot = 'printer' | 'drawer' | 'drawer2' | 'scanner';

const SLOT_CATEGORY: Record<Slot, CategoryKey> = {
  printer: 'printers',
  drawer: 'cashdrawers',
  drawer2: 'cashdrawers',
  scanner: 'scanners',
};

const isMpop = (name: string): boolean => name.toLowerCase().includes('mpop');

/** A standalone row that can move into this slot. */
function isSlotCandidate(slot: Slot, item: TradeShowItem): boolean {
  switch (slot) {
    case 'printer':
      return isStationPrinterCandidate(item);
    case 'drawer':
    case 'drawer2':
      // A drawer paired over its own USB connection (CD5 on Android) keeps its own row.
      return item.kind === 'cashDrawer' && item.printer === null && !isMpop(item.name);
    case 'scanner':
      return item.kind === 'scanner';
  }
}

/** Catalog products offered for a slot (kiosks and the mPOP-as-drawer entry are left out). */
function slotProducts(slot: Slot): CatalogEntry[] {
  return getProductsByCategory(SLOT_CATEGORY[slot]).filter(product => {
    switch (slot) {
      case 'printer':
        return product.kind === 'printer';
      case 'drawer':
      case 'drawer2':
        return product.kind === 'cashDrawer' && !isMpop(product.item);
      case 'scanner':
        return product.kind === 'scanner';
    }
  });
}

/**
 * Creates or edits a station: name, printer (required), up to two cash drawers on the printer's DK
 * port (drawer channels 1 and 2, each slot optional and labelled by channel), and a scanner that is either plugged into the printer or uses its own connection.
 * A slot is filled in one step: a product from the catalog (a new one that belongs to this station,
 * created on Save) or a standalone row already in the list (moved into the station, keeping its
 * pairing). Products a station stops using are removed with it.
 */
export function StationEditorScreen({ navigation, route }: Props): React.JSX.Element {
  const items = useTradeShowStore(state => state.items);
  const stations = useTradeShowStore(state => state.stations);
  const saveStation = useTradeShowStore(state => state.saveStation);
  const deleteStation = useTradeShowStore(state => state.deleteStation);
  const disconnectPrinter = useTradeShowStore(state => state.disconnectPrinter);
  const existing = stations.find(station => station.id === route.params.stationId);

  const [draft, setDraft] = useState<Station>(
    () =>
      existing ?? {
        id: `station-${Date.now()}`,
        name: nextStationName(stations, strings.stations.defaultName),
        printerItemId: '',
        drawerItemId: null,
        drawer2ItemId: null,
        scannerItemId: null,
        scannerMode: 'printer',
        // New stations connect as soon as their printer is paired (now, or after the printer search).
        autoConnect: true,
      },
  );
  const [pickerSlot, setPickerSlot] = useState<Slot | null>(null);
  /** Products picked from the catalog; added to the list only when the station is saved. */
  const [pending, setPending] = useState<Record<string, TradeShowItem>>({});

  const byId = useMemo(
    () => new Map([...items, ...Object.values(pending)].map(item => [item.id, item])),
    [items, pending],
  );
  const printerItem = byId.get(draft.printerItemId);
  const drawerItem = draft.drawerItemId ? byId.get(draft.drawerItemId) : undefined;
  const drawer2Item = draft.drawer2ItemId ? byId.get(draft.drawer2ItemId) : undefined;
  const scannerItem = draft.scannerItemId ? byId.get(draft.scannerItemId) : undefined;
  const builtInDrawer = printerItem ? hasBuiltInStationDrawer(printerItem) : false;
  const dkDrawer = printerItem ? supportsDkDrawer(printerItem) : false;
  const viaPrinterSupported = printerItem ? supportsPrinterScanner(printerItem) : false;
  const drawerDisabledNote = !printerItem
    ? strings.stations.choosePrinterFirst
    : !dkDrawer
    ? strings.stations.noDkPort
    : null;
  const scannerMode: StationScannerMode =
    draft.scannerMode === 'printer' && printerItem && !viaPrinterSupported
      ? 'direct'
      : draft.scannerMode;

  useLayoutEffect(() => {
    const save = (): void => {
      const name = draft.name.trim();
      if (!name) {
        showInfoAlert(strings.stations.missingNameTitle, strings.stations.missingNameMessage);
        return;
      }
      if (!printerItem) {
        showInfoAlert(strings.stations.missingPrinterTitle, strings.stations.missingPrinterMessage);
        return;
      }
      const station = normaliseStation({ ...draft, name, scannerMode }, printerItem);
      const members = stationMemberIds(station);
      const removeItemIds = existing
        ? stationMemberIds(existing).filter(id => !members.includes(id))
        : [];
      removeItemIds.forEach(id => {
        const scanner = byId.get(id)?.scanner;
        if (scanner && ScannerService.getState().device?.id === scanner.id) {
          ScannerService.disconnect().catch(() => undefined);
        }
      });
      saveStation(station, {
        newItems: Object.values(pending).filter(item => members.includes(item.id)),
        removeItemIds,
      });
      // A new station with a paired printer connects right away (its direct scanner too); a connected
      // station picks up the new printer / scanner right away.
      const state = stationConnections.getLink(station.id).status;
      const isNewWithPrinter = !existing && printerItem.printer !== null;
      if (
        isNewWithPrinter ||
        state === 'connected' ||
        state === 'connecting' ||
        state === 'reconnecting'
      ) {
        if (printerItem.printer) {
          stationConnections
            .connect(station.id, printerItem.printer, {
              inputDevice: station.scannerMode === 'printer' && station.scannerItemId !== null,
            })
            .catch(() => undefined);
        } else {
          stationConnections.disconnect(station.id).catch(() => undefined);
        }
        const scanner = station.scannerItemId ? byId.get(station.scannerItemId)?.scanner : null;
        if (scanner && station.scannerMode === 'direct') {
          ScannerService.connect(scanner).catch(() => undefined);
        } else if (scanner && ScannerService.getState().device?.id === scanner.id) {
          ScannerService.disconnect().catch(() => undefined);
        }
      }
      navigation.goBack();
    };
    navigation.setOptions({
      title: existing ? strings.stations.editTitle : strings.stations.newTitle,
      headerRight: () => <HeaderButton label={strings.stations.save} prominent onPress={save} />,
    });
  }, [byId, draft, existing, navigation, pending, printerItem, saveStation, scannerMode]);

  // Standalone rows that can move into the open slot (rows of other stations stay where they are).
  const listCandidates = useMemo(
    () =>
      pickerSlot
        ? items.filter(
            item =>
              isSlotCandidate(pickerSlot, item) &&
              !findStationForItem(stations, item.id) &&
              !stationMemberIds(draft).includes(item.id),
          )
        : [],
    [draft, items, pickerSlot, stations],
  );

  const assign = (slot: Slot, id: string | null): void => {
    setPickerSlot(null);
    setDraft(current => {
      switch (slot) {
        case 'printer': {
          const next = { ...current, printerItemId: id ?? '' };
          const nextPrinter = id ? byId.get(id) : undefined;
          return nextPrinter
            ? {
                ...next,
                scannerMode: supportsPrinterScanner(nextPrinter) ? next.scannerMode : 'direct',
              }
            : next;
        }
        case 'drawer':
          return { ...current, drawerItemId: id };
        case 'drawer2':
          return { ...current, drawer2ItemId: id };
        case 'scanner':
          return { ...current, scannerItemId: id };
      }
    });
  };

  const pickProduct = (slot: Slot, product: CatalogEntry): void => {
    const taken = new Set([...items.map(item => item.id), ...Object.keys(pending)]);
    const item = createTradeShowItem(product, taken);
    setPending(current => ({ ...current, [item.id]: item }));
    // `byId` doesn't know the new item until the next render: resolve the printer from it directly.
    if (slot === 'printer') {
      setPickerSlot(null);
      setDraft(current => ({
        ...current,
        printerItemId: item.id,
        scannerMode: supportsPrinterScanner(item) ? current.scannerMode : 'direct',
      }));
      return;
    }
    assign(slot, item.id);
  };

  const remove = async (): Promise<void> => {
    if (!existing) {
      return;
    }
    const confirmed = await confirmAlert({
      title: strings.stations.deleteTitle,
      message: strings.stations.deleteMessage(existing.name),
      confirmLabel: strings.common.remove,
      destructive: true,
    });
    if (confirmed) {
      stationConnections.forget(existing.id).catch(() => undefined);
      const scanner = existing.scannerItemId ? byId.get(existing.scannerItemId)?.scanner : null;
      if (scanner && ScannerService.getState().device?.id === scanner.id) {
        ScannerService.disconnect().catch(() => undefined);
      }
      deleteStation(existing.id);
      navigation.goBack();
    }
  };

  return (
    <ScrollView style={appStyles.whiteScreen} contentContainerStyle={styles.content}>
      <Text style={styles.label}>{strings.stations.nameLabel}</Text>
      <TextInput
        value={draft.name}
        onChangeText={name => setDraft(current => ({ ...current, name }))}
        style={styles.nameInput}
        accessibilityLabel={strings.stations.nameLabel}
        autoCorrect={false}
        maxLength={40}
      />

      <SlotSection
        title={strings.stations.printerSlot}
        hint={strings.stations.required}
        item={printerItem}
        onChoose={() => setPickerSlot('printer')}
      >
        {printerItem?.printer ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              // The held connection belongs to the old pairing: release it first.
              if (existing) {
                stationConnections.disconnect(existing.id).catch(() => undefined);
              }
              disconnectPrinter(printerItem.id);
            }}
            hitSlop={spacing.xs}
          >
            <Text style={styles.link}>{strings.stations.forgetPrinter}</Text>
          </Pressable>
        ) : null}
      </SlotSection>

      {builtInDrawer ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{strings.stations.drawerSlot}</Text>
          <Text style={styles.note}>{strings.stations.builtInNote}</Text>
        </View>
      ) : (
        <>
          <SlotSection
            title={strings.stations.drawerChannelSlot(1)}
            hint={strings.stations.optional}
            item={drawerItem}
            disabledNote={drawerDisabledNote}
            onChoose={() => setPickerSlot('drawer')}
          >
            {drawerItem ? <Text style={styles.note}>{strings.stations.dkPortNote}</Text> : null}
          </SlotSection>
          <SlotSection
            title={strings.stations.drawerChannelSlot(2)}
            hint={strings.stations.optional}
            item={drawer2Item}
            disabledNote={drawerDisabledNote}
            onChoose={() => setPickerSlot('drawer2')}
          >
            {drawer2Item ? <Text style={styles.note}>{strings.stations.dkPort2Note}</Text> : null}
          </SlotSection>
        </>
      )}

      <SlotSection
        title={strings.stations.scannerSlot}
        hint={strings.stations.optional}
        item={scannerItem}
        onChoose={() => setPickerSlot('scanner')}
      >
        {scannerItem ? (
          <View style={styles.modeBlock}>
            <Text style={styles.label}>{strings.stations.scannerMode}</Text>
            <View style={styles.modeRow}>
              <ModeOption
                label={strings.stations.modeViaPrinter}
                selected={scannerMode === 'printer'}
                disabled={!viaPrinterSupported}
                onPress={() => setDraft(current => ({ ...current, scannerMode: 'printer' }))}
              />
              <ModeOption
                label={strings.stations.modeDirect}
                selected={scannerMode === 'direct'}
                onPress={() => setDraft(current => ({ ...current, scannerMode: 'direct' }))}
              />
            </View>
            <Text style={styles.note}>
              {printerItem && !viaPrinterSupported
                ? strings.stations.viaPrinterUnsupported
                : scannerMode === 'printer'
                ? strings.stations.viaPrinterNote
                : strings.stations.directNote}
            </Text>
          </View>
        ) : null}
      </SlotSection>

      {existing ? (
        <View style={styles.deleteRow}>
          <AppButton
            label={strings.stations.deleteStation}
            variant="danger"
            onPress={() => {
              remove().catch(() => undefined);
            }}
          />
        </View>
      ) : null}

      <StationSlotPicker
        visible={pickerSlot !== null}
        title={pickerSlot ? strings.stations.chooseTitle[pickerSlot] : ''}
        listItems={listCandidates}
        products={pickerSlot ? slotProducts(pickerSlot) : []}
        allowNone={pickerSlot !== null && pickerSlot !== 'printer'}
        onPickItem={item => pickerSlot && assign(pickerSlot, item.id)}
        onPickProduct={product => pickerSlot && pickProduct(pickerSlot, product)}
        onPickNone={() => pickerSlot && assign(pickerSlot, null)}
        onCancel={() => setPickerSlot(null)}
      />
    </ScrollView>
  );
}

interface SlotSectionProps {
  title: string;
  hint: string;
  item: TradeShowItem | undefined;
  /** When set, the slot can't be chosen and shows this note instead. */
  disabledNote?: string | null;
  onChoose: () => void;
  children?: React.ReactNode;
}

function SlotSection({
  title,
  hint,
  item,
  disabledNote = null,
  onChoose,
  children,
}: SlotSectionProps): React.JSX.Element {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>
        {title} <Text style={styles.hint}>({hint})</Text>
      </Text>
      {disabledNote ? (
        <Text style={styles.note}>{disabledNote}</Text>
      ) : (
        <View style={styles.slotRow}>
          {item ? (
            <ProductImage imageKey={item.image} productName={item.name} style={styles.slotImage} />
          ) : null}
          <Text style={[styles.slotName, !item && styles.slotEmpty]} numberOfLines={1}>
            {item?.name ?? strings.stations.none}
          </Text>
          <AppButton
            label={item ? strings.stations.change : strings.stations.choose}
            variant="neutral"
            onPress={onChoose}
          />
        </View>
      )}
      {disabledNote ? null : children}
    </View>
  );
}

interface ModeOptionProps {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}

function ModeOption({
  label,
  selected,
  disabled = false,
  onPress,
}: ModeOptionProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.mode, selected && styles.modeSelected, disabled && styles.modeDisabled]}
    >
      <Text style={[styles.modeLabel, selected && styles.modeLabelSelected]}>
        {selected ? '● ' : '○ '}
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.xxxl, paddingVertical: spacing.xl },
  label: { color: colors.textSecondary, fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  nameInput: {
    marginTop: spacing.xs,
    borderWidth: 1,
    borderColor: colors.separator,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSize.xl,
    color: colors.textPrimary,
    maxWidth: sizes.scannerFieldWidth,
  },
  section: {
    marginTop: spacing.xl,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
  },
  sectionTitle: { color: colors.textTertiary, fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  hint: { color: colors.textSecondary, fontSize: fontSize.md, fontWeight: fontWeight.regular },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  slotImage: { width: sizes.stationLineImage, height: sizes.stationLineImage },
  slotName: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: fontSize.xl,
    fontWeight: fontWeight.medium,
  },
  slotEmpty: { color: colors.textSecondary, fontWeight: fontWeight.regular },
  note: { color: colors.textSecondary, fontSize: fontSize.md, marginTop: spacing.xs },
  link: { color: colors.info, fontSize: fontSize.md, marginTop: spacing.sm },
  modeBlock: { marginTop: spacing.md },
  modeRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  mode: {
    borderWidth: 1,
    borderColor: colors.separator,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  modeSelected: { borderColor: colors.starBlue, backgroundColor: colors.backgroundGrouped },
  modeDisabled: { opacity: 0.4 },
  modeLabel: { color: colors.textPrimary, fontSize: fontSize.lg },
  modeLabelSelected: { color: colors.starBlue, fontWeight: fontWeight.semibold },
  deleteRow: { marginTop: spacing.xxxl, alignItems: 'flex-start' },
});
