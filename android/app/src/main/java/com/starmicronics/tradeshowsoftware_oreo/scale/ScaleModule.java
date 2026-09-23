package com.starmicronics.tradeshowsoftware_oreo.scale;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import com.starmicronics.starmgsio.ConnectionInfo;
import com.starmicronics.starmgsio.Scale;
import com.starmicronics.starmgsio.ScaleCallback;
import com.starmicronics.starmgsio.ScaleData;
import com.starmicronics.starmgsio.ScaleSetting;
import com.starmicronics.starmgsio.ScaleType;
import com.starmicronics.starmgsio.StarDeviceManager;
import com.starmicronics.starmgsio.StarDeviceManagerCallback;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * React Native native module wrapping the StarMgsIO Android SDK (Ver 1.5.1) for MG-S / MG-T scales.
 *
 * <p>Contract (identical on iOS, see src/native/ScaleNativeModule.ts):
 * <ul>
 *   <li>Events are named after the SDK callbacks: StarMgsIO.onDiscoverScale, .onConnectScale,
 *       .onDisconnectScale, .onReadScaleData, .onUpdateSetting, plus .onBluetoothStateChange and .onError.</li>
 *   <li>Enums are sent as the SDK's UPPER_SNAKE names ({@code Enum.name()}).</li>
 *   <li>StarMgsIO Android has no error callback for discovery or reads (errors arrive as result codes or
 *       {@code Status.ERROR}), so {@code StarMgsIO.onError} is part of the contract but only iOS emits it.</li>
 *   <li>Errors: { code, message, recoverable, nativeCode?, operation, id? }. Promise rejections carry the
 *       same code; the full object travels in {@code userInfo}.</li>
 * </ul>
 *
 * <p>All state is touched on the main thread; SDK callbacks are re-posted to it because the SDK does not
 * document its callback thread.
 */
public class ScaleModule extends ReactContextBaseJavaModule implements LifecycleEventListener {

    static final String NAME = "StarMgsIOModule";

    private static final String EVENT_DISCOVER_SCALE = "StarMgsIO.onDiscoverScale";
    private static final String EVENT_CONNECT_SCALE = "StarMgsIO.onConnectScale";
    private static final String EVENT_DISCONNECT_SCALE = "StarMgsIO.onDisconnectScale";
    private static final String EVENT_READ_SCALE_DATA = "StarMgsIO.onReadScaleData";
    private static final String EVENT_UPDATE_SETTING = "StarMgsIO.onUpdateSetting";
    private static final String EVENT_BLUETOOTH_STATE = "StarMgsIO.onBluetoothStateChange";
    private static final String EVENT_ERROR = "StarMgsIO.onError";

    /** Default USB baud rate (Star's sample value) when discovery didn't report one. */
    private static final int USB_BAUD_RATE = 1200;
    /** Safety nets in case the SDK never calls back. */
    private static final long CONNECT_TIMEOUT_MS = 20_000;
    private static final long DISCONNECT_TIMEOUT_MS = 5_000;

    /** SDK result codes (same numbers as iOS STARErrorCode for 100–106 and 200). */
    private static final Map<Integer, String> ERROR_CODES = new HashMap<>();
    private static final Set<String> RECOVERABLE = new HashSet<>(Arrays.asList(
            "ALREADY_CONNECTED", "REQUEST_REJECTED", "UNEXPECTED_DISCONNECTION", "TIMEOUT",
            "NOW_CONNECTING", "READ_WRITE_ERROR", "ALREADY_EXECUTING", "BLUETOOTH_OFF"));

    static {
        ERROR_CODES.put(100, "NOT_AVAILABLE");
        ERROR_CODES.put(101, "ALREADY_CONNECTED");
        ERROR_CODES.put(102, "NOT_CONNECTED");
        ERROR_CODES.put(103, "REQUEST_REJECTED");
        ERROR_CODES.put(104, "UNEXPECTED_DISCONNECTION");
        ERROR_CODES.put(105, "TIMEOUT");
        ERROR_CODES.put(106, "NOT_SUPPORTED");
        ERROR_CODES.put(107, "PERMISSION_DENIED");
        ERROR_CODES.put(108, "NOW_CONNECTING");
        ERROR_CODES.put(109, "READ_WRITE_ERROR");
        ERROR_CODES.put(110, "ALREADY_EXECUTING");
        ERROR_CODES.put(200, "UNEXPECTED");
    }

    private final Handler main = new Handler(Looper.getMainLooper());

    // State (main thread only)
    private final Map<String, ConnectionInfo> discovered = new HashMap<>();
    private final Map<String, Scale> connected = new HashMap<>();
    private final Map<String, Scale> connecting = new HashMap<>();
    private final Map<String, Promise> pendingConnect = new HashMap<>();
    private final Map<String, List<Promise>> pendingDisconnect = new HashMap<>();
    private final Map<String, Promise> pendingZero = new HashMap<>();

    @Nullable private StarDeviceManager scanManager;
    @Nullable private Promise discoveryPromise;
    private final List<WritableMap> discoveryFound = new ArrayList<>();
    private final Set<String> discoveryIds = new HashSet<>();
    @Nullable private Runnable discoveryTimeout;
    @Nullable private BroadcastReceiver bluetoothReceiver;
    private String bluetoothState = "unknown";

    public ScaleModule(ReactApplicationContext reactContext) {
        super(reactContext);
    }

    @NonNull
    @Override
    public String getName() {
        return NAME;
    }

    @Override
    public void initialize() {
        super.initialize();
        getReactApplicationContext().addLifecycleEventListener(this);
        registerBluetoothReceiver();
    }

    // ---------------------------------------------------------------------------------------------
    // Exported methods
    // ---------------------------------------------------------------------------------------------

    /** Scans for {@code timeoutMs}; resolves with every scale found. USB-only when Bluetooth is off. */
    @ReactMethod
    public void startDiscovery(double timeoutMs, Promise promise) {
        main.post(() -> {
            finishDiscovery(); // A new search supersedes a running one.
            boolean useBle = "poweredOn".equals(readBluetoothState()) && hasBlePermission();
            try {
                scanManager = new StarDeviceManager(getReactApplicationContext(),
                        useBle ? StarDeviceManager.InterfaceType.All : StarDeviceManager.InterfaceType.USB);
                discoveryPromise = promise;
                discoveryFound.clear();
                discoveryIds.clear();
                scanManager.scanForScales(new StarDeviceManagerCallback() {
                    @Override
                    public void onDiscoverScale(@NonNull ConnectionInfo info) {
                        main.post(() -> handleDiscovered(info));
                    }
                });
                discoveryTimeout = this::finishDiscovery;
                main.postDelayed(discoveryTimeout, (long) timeoutMs);
            } catch (RuntimeException e) {
                discoveryPromise = null;
                reject(promise, "UNEXPECTED", String.valueOf(e.getMessage()), "discover", null, null);
            }
        });
    }

    @ReactMethod
    public void stopDiscovery(Promise promise) {
        main.post(() -> {
            finishDiscovery();
            promise.resolve(null);
        });
    }

    @ReactMethod
    public void connect(String identifier, String interfaceType, Promise promise) {
        main.post(() -> {
            if (connected.containsKey(identifier)) {
                reject(promise, "ALREADY_CONNECTED", "Scale already connected", "connect", identifier, null);
                return;
            }
            if (pendingConnect.containsKey(identifier)) {
                reject(promise, "NOW_CONNECTING", "Scale is connecting", "connect", identifier, null);
                return;
            }
            finishDiscovery();
            boolean usb = "usb".equals(interfaceType);
            if (!usb && "poweredOff".equals(readBluetoothState())) {
                reject(promise, "BLUETOOTH_OFF", "Bluetooth is off", "connect", identifier, null);
                return;
            }
            try {
                // Built like Star's sample: BLE by identifier (MAC), USB by identifier + baud rate.
                ConnectionInfo seen = discovered.get(identifier);
                int baudRate = seen != null && seen.getBaudRate() > 0 ? seen.getBaudRate() : USB_BAUD_RATE;
                ConnectionInfo info = usb
                        ? new ConnectionInfo.Builder().setUsbInfo(identifier).setBaudRate(baudRate).build()
                        : new ConnectionInfo.Builder().setBleInfo(identifier).build();
                Scale scale = new StarDeviceManager(getReactApplicationContext()).createScale(info);
                pendingConnect.put(identifier, promise);
                connecting.put(identifier, scale);
                scale.connect(new ModuleScaleCallback(identifier, scale));
                main.postDelayed(() -> {
                    // Only time out THIS attempt (a newer connect to the same scale has its own promise).
                    if (pendingConnect.get(identifier) != promise) {
                        return;
                    }
                    pendingConnect.remove(identifier);
                    if (connecting.get(identifier) == scale) {
                        connecting.remove(identifier);
                    }
                    safeDisconnect(scale);
                    reject(promise, "TIMEOUT", "Scale did not respond", "connect", identifier, null);
                }, CONNECT_TIMEOUT_MS);
            } catch (RuntimeException e) {
                pendingConnect.remove(identifier);
                connecting.remove(identifier);
                reject(promise, "UNEXPECTED", String.valueOf(e.getMessage()), "connect", identifier, null);
            }
        });
    }

    @ReactMethod
    public void disconnect(String identifier, Promise promise) {
        main.post(() -> {
            Promise pending = pendingConnect.remove(identifier);
            if (pending != null) {
                // Closing the screen while connecting.
                safeDisconnect(connecting.remove(identifier));
                reject(pending, "NOT_CONNECTED", "Connection cancelled", "connect", identifier, null);
            }
            Scale scale = connected.get(identifier);
            if (scale == null) {
                promise.resolve(null);
                return;
            }
            List<Promise> waiting = pendingDisconnect.get(identifier);
            if (waiting != null) {
                waiting.add(promise); // Already disconnecting: settle together.
                return;
            }
            waiting = new ArrayList<>();
            waiting.add(promise);
            pendingDisconnect.put(identifier, waiting);
            safeDisconnect(scale);
            final List<Promise> thisRequest = waiting;
            main.postDelayed(() -> {
                // The SDK didn't confirm: forget the scale so the screen can close cleanly.
                if (pendingDisconnect.get(identifier) != thisRequest) {
                    return;
                }
                if (connected.get(identifier) == scale) {
                    releaseScale(identifier);
                }
                settleDisconnects(identifier);
            }, DISCONNECT_TIMEOUT_MS);
        });
    }

    @ReactMethod
    public void zero(String identifier, Promise promise) {
        main.post(() -> {
            Scale scale = connected.get(identifier);
            if (scale == null) {
                reject(promise, "NOT_CONNECTED", "Scale not connected", "zero", identifier, null);
                return;
            }
            if (pendingZero.containsKey(identifier)) {
                reject(promise, "ALREADY_EXECUTING", "Zero already in progress", "zero", identifier, null);
                return;
            }
            pendingZero.put(identifier, promise);
            try {
                scale.updateSetting(ScaleSetting.ZeroPointAdjustment);
            } catch (RuntimeException e) {
                pendingZero.remove(identifier);
                reject(promise, "UNEXPECTED", String.valueOf(e.getMessage()), "zero", identifier, null);
            }
        });
    }

    @ReactMethod
    public void getBluetoothState(Promise promise) {
        main.post(() -> promise.resolve(readBluetoothState()));
    }

    @ReactMethod
    public void getSdkVersion(Promise promise) {
        promise.resolve(StarDeviceManager.getVersionName());
    }

    /** Required by NativeEventEmitter on Android. */
    @ReactMethod
    public void addListener(String eventName) {
        // No-op: events are always emitted.
    }

    /** Required by NativeEventEmitter on Android. */
    @ReactMethod
    public void removeListeners(double count) {
        // No-op.
    }

    // ---------------------------------------------------------------------------------------------
    // Lifecycle / cleanup
    // ---------------------------------------------------------------------------------------------

    @Override
    public void invalidate() {
        runOnMain(() -> {
            tearDownConnections();
            unregisterBluetoothReceiver();
        });
        getReactApplicationContext().removeLifecycleEventListener(this);
        super.invalidate();
    }

    @Override
    public void onHostResume() {
        // Nothing: connections are opened by JS (Scale Output screen).
    }

    @Override
    public void onHostPause() {
        // Keep the connection while the Scale Output screen is open (e.g. a system dialog on top).
    }

    @Override
    public void onHostDestroy() {
        main.post(this::tearDownConnections);
    }

    private void tearDownConnections() {
        finishDiscovery();
        for (Map.Entry<String, Promise> entry : pendingConnect.entrySet()) {
            reject(entry.getValue(), "NOT_CONNECTED", "Module destroyed", "connect", entry.getKey(), null);
        }
        pendingConnect.clear();
        for (Scale scale : connecting.values()) {
            safeDisconnect(scale);
        }
        connecting.clear();
        for (Scale scale : connected.values()) {
            safeDisconnect(scale);
        }
        connected.clear();
        for (List<Promise> waiting : pendingDisconnect.values()) {
            for (Promise promise : waiting) {
                promise.resolve(null);
            }
        }
        pendingDisconnect.clear();
        for (Map.Entry<String, Promise> entry : pendingZero.entrySet()) {
            reject(entry.getValue(), "NOT_CONNECTED", "Module destroyed", "zero", entry.getKey(), null);
        }
        pendingZero.clear();
    }

    /** Forgets a connected scale and fails a zero that can no longer complete. */
    private void releaseScale(String id) {
        connected.remove(id);
        Promise zero = pendingZero.remove(id);
        if (zero != null) {
            reject(zero, "NOT_CONNECTED", "Scale disconnected", "zero", id, null);
        }
    }

    /** Resolves every disconnect() waiting on {@code id}. Returns whether any was waiting. */
    private boolean settleDisconnects(String id) {
        List<Promise> waiting = pendingDisconnect.remove(id);
        if (waiting == null) {
            return false;
        }
        for (Promise promise : waiting) {
            promise.resolve(null);
        }
        return true;
    }

    private void runOnMain(Runnable task) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            task.run();
        } else {
            main.post(task);
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Discovery helpers
    // ---------------------------------------------------------------------------------------------

    private void handleDiscovered(ConnectionInfo info) {
        String id = info.getIdentifier();
        if (id == null) {
            return;
        }
        discovered.put(id, info);
        if (discoveryPromise == null || !discoveryIds.add(id)) {
            return;
        }
        String name = info.getDeviceName();
        WritableMap body = Arguments.createMap();
        body.putString("id", id);
        body.putString("name", name != null && !name.isEmpty() ? name : id);
        body.putString("interface",
                info.getInterfaceType() == ConnectionInfo.InterfaceType.USB ? "usb" : "bluetoothLE");
        body.putString("scaleType", scaleTypeName(info.getScaleType()));
        discoveryFound.add(body.copy());
        emit(EVENT_DISCOVER_SCALE, body);
    }

    private void finishDiscovery() {
        if (discoveryTimeout != null) {
            main.removeCallbacks(discoveryTimeout);
            discoveryTimeout = null;
        }
        if (scanManager != null) {
            try {
                scanManager.stopScan();
            } catch (RuntimeException ignored) {
                // Already stopped.
            }
            scanManager = null;
        }
        if (discoveryPromise != null) {
            WritableArray result = Arguments.createArray();
            for (WritableMap scale : discoveryFound) {
                result.pushMap(scale);
            }
            discoveryFound.clear();
            discoveryPromise.resolve(result);
            discoveryPromise = null;
        }
    }

    // ---------------------------------------------------------------------------------------------
    // SDK callback
    // ---------------------------------------------------------------------------------------------

    /**
     * Callback for ONE Scale object. Events from an older Scale for the same id (e.g. a connection
     * that timed out and was retried) are ignored by comparing the instance.
     */
    private final class ModuleScaleCallback extends ScaleCallback {
        private final String id;
        private final Scale owner;

        ModuleScaleCallback(String id, Scale owner) {
            this.id = id;
            this.owner = owner;
        }

        private boolean isCurrentConnection() {
            return connected.get(id) == owner;
        }

        @Override
        public void onConnect(Scale scale, int status) {
            main.post(() -> {
                boolean current = connecting.get(id) == owner;
                Promise pending = current ? pendingConnect.remove(id) : null;
                if (current) {
                    connecting.remove(id);
                }
                if (status == Scale.CONNECT_SUCCESS) {
                    if (pending == null) {
                        // Cancelled or timed out meanwhile: release the scale.
                        safeDisconnect(scale);
                        return;
                    }
                    connected.put(id, owner);
                    pending.resolve(null);
                    WritableMap body = Arguments.createMap();
                    body.putString("id", id);
                    emit(EVENT_CONNECT_SCALE, body);
                } else if (pending != null) {
                    reject(pending, codeFor(status), "Connect failed (" + status + ")", "connect", id, status);
                }
            });
        }

        @Override
        public void onDisconnect(Scale scale, int status) {
            main.post(() -> {
                if (!isCurrentConnection()) {
                    return; // Stale callback from an older Scale object.
                }
                releaseScale(id);
                boolean requested = settleDisconnects(id);
                WritableMap body = Arguments.createMap();
                body.putString("id", id);
                if (status == Scale.DISCONNECT_SUCCESS) {
                    body.putString("reason", requested ? "requested" : "lost");
                } else {
                    body.putString("reason",
                            status == Scale.DISCONNECT_UNEXPECTED_DISCONNECTION ? "lost" : "error");
                    body.putMap("error", errorMap(codeFor(status), "Disconnected (" + status + ")",
                            "disconnect", id, status));
                }
                emit(EVENT_DISCONNECT_SCALE, body);
            });
        }

        @Override
        public void onReadScaleData(Scale scale, ScaleData data) {
            // Build the payload on the callback thread (ScaleData may be reused by the SDK).
            WritableMap body = Arguments.createMap();
            body.putString("id", id);
            body.putDouble("value", data.getWeight());
            body.putInt("decimals", data.getNumberOfDecimalPlaces());
            body.putString("unit", enumName(data.getUnit(), "INVALID"));
            String status = enumName(data.getStatus(), "INVALID");
            body.putString("status", status);
            body.putBoolean("isStable", "STABLE".equals(status));
            body.putString("dataType", enumName(data.getDataType(), "INVALID"));
            ScaleData.ComparatorResult comparator = data.getComparatorResult();
            if (comparator == null || comparator == ScaleData.ComparatorResult.INVALID) {
                body.putNull("comparator"); // MG-T scales have no comparator.
            } else {
                body.putString("comparator", comparator.name());
            }
            String raw = data.getRawString();
            body.putString("raw", raw != null ? raw : "");
            body.putDouble("timestamp", (double) System.currentTimeMillis());
            main.post(() -> {
                if (isCurrentConnection()) {
                    emit(EVENT_READ_SCALE_DATA, body);
                }
            });
        }

        @Override
        public void onUpdateSetting(Scale scale, ScaleSetting setting, int status) {
            main.post(() -> {
                if (!isCurrentConnection()) {
                    return;
                }
                Promise pending = pendingZero.remove(id);
                WritableMap body = Arguments.createMap();
                body.putString("id", id);
                body.putString("setting", "ZERO_POINT_ADJUSTMENT");
                if (status == Scale.UPDATE_SETTING_SUCCESS) {
                    if (pending != null) {
                        pending.resolve(null);
                    }
                } else {
                    body.putMap("error", errorMap(codeFor(status), "Zero failed (" + status + ")", "zero", id, status));
                    if (pending != null) {
                        reject(pending, codeFor(status), "Zero failed (" + status + ")", "zero", id, status);
                    }
                }
                emit(EVENT_UPDATE_SETTING, body);
            });
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Bluetooth state
    // ---------------------------------------------------------------------------------------------

    private String readBluetoothState() {
        BluetoothManager manager = (BluetoothManager) getReactApplicationContext()
                .getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter adapter = manager != null ? manager.getAdapter() : null;
        if (adapter == null
                || !getReactApplicationContext().getPackageManager()
                .hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE)) {
            return "unsupported";
        }
        try {
            return adapter.isEnabled() ? "poweredOn" : "poweredOff";
        } catch (SecurityException e) {
            return "unauthorized";
        }
    }

    private boolean hasBlePermission() {
        Context context = getReactApplicationContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return granted(context, Manifest.permission.BLUETOOTH_SCAN)
                    && granted(context, Manifest.permission.BLUETOOTH_CONNECT);
        }
        return granted(context, Manifest.permission.ACCESS_FINE_LOCATION);
    }

    private static boolean granted(Context context, String permission) {
        return ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED;
    }

    private void registerBluetoothReceiver() {
        if (bluetoothReceiver != null) {
            return;
        }
        bluetoothState = readBluetoothState();
        bluetoothReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                main.post(() -> {
                    String state = readBluetoothState();
                    if (state.equals(bluetoothState)) {
                        return;
                    }
                    bluetoothState = state;
                    WritableMap body = Arguments.createMap();
                    body.putString("state", state);
                    emit(EVENT_BLUETOOTH_STATE, body);
                });
            }
        };
        ContextCompat.registerReceiver(getReactApplicationContext(), bluetoothReceiver,
                new IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    private void unregisterBluetoothReceiver() {
        if (bluetoothReceiver == null) {
            return;
        }
        try {
            getReactApplicationContext().unregisterReceiver(bluetoothReceiver);
        } catch (IllegalArgumentException ignored) {
            // Not registered.
        }
        bluetoothReceiver = null;
    }

    // ---------------------------------------------------------------------------------------------
    // Utilities
    // ---------------------------------------------------------------------------------------------

    private void emit(String event, WritableMap body) {
        ReactApplicationContext context = getReactApplicationContext();
        if (!context.hasActiveReactInstance()) {
            return;
        }
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class).emit(event, body);
    }

    private static void safeDisconnect(@Nullable Scale scale) {
        if (scale == null) {
            return;
        }
        try {
            scale.disconnect();
        } catch (RuntimeException ignored) {
            // Already disconnected.
        }
    }

    private static String codeFor(int status) {
        String code = ERROR_CODES.get(status);
        return code != null ? code : "UNEXPECTED";
    }

    private static String enumName(@Nullable Enum<?> value, String fallback) {
        return value != null ? value.name() : fallback;
    }

    private static String scaleTypeName(@Nullable ScaleType type) {
        if (type == ScaleType.MGS) {
            return "MGS";
        }
        if (type == ScaleType.MGTS) {
            return "MGTS";
        }
        return "UNKNOWN";
    }

    private static WritableMap errorMap(String code, String message, String operation,
                                        @Nullable String id, @Nullable Integer nativeCode) {
        WritableMap map = Arguments.createMap();
        map.putString("code", code);
        map.putString("message", message);
        map.putBoolean("recoverable", RECOVERABLE.contains(code));
        map.putString("operation", operation);
        if (id != null) {
            map.putString("id", id);
        }
        if (nativeCode != null) {
            map.putInt("nativeCode", nativeCode);
        }
        return map;
    }

    private static void reject(Promise promise, String code, String message, String operation,
                               @Nullable String id, @Nullable Integer nativeCode) {
        promise.reject(code, message, errorMap(code, message, operation, id, nativeCode));
    }
}
