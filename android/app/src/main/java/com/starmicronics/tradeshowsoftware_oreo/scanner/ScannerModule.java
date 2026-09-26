package com.starmicronics.tradeshowsoftware_oreo.scanner;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbManager;
import android.os.Build;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import com.starmicronics.smsdk.SMDevice;
import com.starmicronics.smsdk.SMDeviceStream;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * React Native native module wrapping the StarSCAN Android SDK (smsdk V1.0.3) for Star USB barcode
 * scanners (BSH-20U, BSD-40U). JS name: NativeModules.StarScannerModule.
 *
 * <p>Contract (identical on iOS, see src/native/ScannerNativeModule.ts):
 * <ul>
 *   <li>Events: ScannerBarcodeReceived {data, symbology, timestamp}, ScannerConnectionChange
 *       {status, device?}, ScannerError {code, message, recoverable}, ScannerDeviceFound
 *       {id, name, connectionType}.</li>
 *   <li>Symbology is always "UNKNOWN" (the SDK doesn't report one).</li>
 *   <li>Promise rejections carry a ScannerErrorCode; {@code recoverable} travels in {@code userInfo}.</li>
 * </ul>
 *
 * <p>SDK behaviour this module works around (see docs/phase3c0-scanner-sdk-analysis.md and
 * android/starscan/README.md for the small "[SMA patch]" changes made to the vendored SDK):
 * <ul>
 *   <li>The SDK builds a mutable PendingIntent around an implicit Intent on every open, which throws on
 *       Android 14+ for apps targeting 34+ (patched in the SDK to an explicit intent). This module also
 *       requests USB permission itself before opening, so the SDK never shows its own dialog.</li>
 *   <li>The SDK registers a broadcast receiver before opening and only unregisters it when the open
 *       succeeded. A leaked receiver would crash on the next unplug (its listener is null), so the SDK
 *       gets a {@link TrackingContext} and any receivers left after a failed open are removed.</li>
 *   <li>{@code actionUsbRecv} passes an internal buffer the SDK reuses; it is copied immediately.</li>
 *   <li>The SDK opens the FIRST Star USB device whose PID class matches; the patched
 *       {@code sm_OpenDevice(context, usbDevice, listener)} opens only the chosen device. Printers /
 *       drawers / scales whose PID low byte collides with a scanner class are excluded from enumeration
 *       ({@link #NON_SCANNER_PIDS}). Two identical scanners share an id, so plug in one at a time.</li>
 * </ul>
 *
 * <p>Connection lifetime: {@code connect} remembers the scanner JS wants ({@code target}). Unplugging
 * reports CONNECTING; plugging it back in reopens it automatically and reports CONNECTED.
 * {@code disconnect} closes the device and forgets the target.
 *
 * <p>All state and every SDK call live on one background thread ({@link #worker}).
 */
public class ScannerModule extends ReactContextBaseJavaModule implements LifecycleEventListener {

    static final String NAME = "StarScannerModule";
    private static final String TAG = "StarScannerModule";

    private static final String EVENT_BARCODE = "ScannerBarcodeReceived";
    private static final String EVENT_CONNECTION = "ScannerConnectionChange";
    private static final String EVENT_ERROR = "ScannerError";
    private static final String EVENT_DEVICE_FOUND = "ScannerDeviceFound";

    private static final String STATUS_DISCONNECTED = "DISCONNECTED";
    private static final String STATUS_CONNECTING = "CONNECTING";
    private static final String STATUS_CONNECTED = "CONNECTED";

    private static final int STAR_VENDOR_ID = 0x0519;

    /** PID low bytes per SDK class (SMUsbCdc / SMUsbPos / SMUsbComposite). */
    private static final Set<Integer> CDC_CLASSES = setOf(0x06, 0x18, 0x1E, 0x21, 0x24, 0x27);
    private static final Set<Integer> HID_CLASSES =
            setOf(0x19, 0x1C, 0x1F, 0x22, 0x10, 0x1A, 0x1D, 0x20, 0x23, 0x25, 0x26);

    /** Star non-scanner PIDs (from res/xml/device_filter.xml) whose low byte collides with a scanner class. */
    private static final Set<Integer> NON_SCANNER_PIDS = setOf(
            0x0023, // mPOP
            0x0025, // mC-Label3
            0x0027, // BSC10II
            0x1006, // MG-S scale
            0x1018  // CD5
    );

    /** Mirrors RECOVERABLE in src/services/scanners/scannerErrors.ts. */
    private static final Set<String> RECOVERABLE = new HashSet<>(Arrays.asList(
            "BLUETOOTH_OFF", "USB_PERMISSION_DENIED", "USB_DEVICE_NOT_FOUND", "OPEN_FAILED",
            "CONNECTION_LOST", "PAIRING_TIMEOUT"));

    /** How long to wait for the user to answer the USB permission dialog. */
    private static final long PERMISSION_TIMEOUT_MS = 60_000;

    private final String permissionAction;
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread thread = new Thread(r, "StarScannerWorker");
        thread.setDaemon(true);
        return thread;
    });

    // ---- State (worker thread only) ----
    @Nullable private UsbManager usbManager;
    private boolean receiverRegistered = false;
    /** Scanner JS wants ("usb:vid:pid"); reopened automatically on re-attach. */
    @Nullable private String target;
    @Nullable private SMDevice device;
    @Nullable private TrackingContext deviceContext;
    @Nullable private String openId;
    @Nullable private Promise pendingConnect;
    @Nullable private String pendingPermissionId;
    @Nullable private ScheduledFuture<?> permissionTimeout;

    public ScannerModule(ReactApplicationContext context) {
        super(context);
        permissionAction = context.getPackageName() + ".STARSCAN_USB_PERMISSION";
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
        run(this::registerUsbReceiver);
    }

    // ---------------------------------------------------------------------------------------------
    // Exported methods
    // ---------------------------------------------------------------------------------------------

    /** Resolves with the Star USB scanners plugged in now (USB has nothing to wait for). */
    @ReactMethod
    public void startDiscovery(double timeoutMs, Promise promise) {
        run(() -> {
            WritableArray result = Arguments.createArray();
            for (UsbDevice usb : scanners()) {
                result.pushMap(deviceInfo(usb));
                emit(EVENT_DEVICE_FOUND, deviceInfo(usb));
            }
            promise.resolve(result);
        });
    }

    @ReactMethod
    public void stopDiscovery(Promise promise) {
        promise.resolve(null);
    }

    @ReactMethod
    public void connect(String deviceId, Promise promise) {
        run(() -> {
            if (!deviceId.startsWith("usb:")) {
                reject(promise, "USB_DEVICE_NOT_FOUND", "Not a StarSCAN USB scanner: " + deviceId);
                return;
            }
            cancelPendingConnect("UNEXPECTED", "Superseded by a new connect");
            if (openId != null && !openId.equals(deviceId)) {
                closeDevice();
            }
            target = deviceId;
            if (deviceId.equals(openId) && device != null && device.sm_DeviceIsOpen()) {
                promise.resolve(null);
                return;
            }
            UsbDevice usb = findScanner(deviceId);
            if (usb == null) {
                // target stays set: plugging the scanner in later opens it and reports CONNECTED.
                reject(promise, "USB_DEVICE_NOT_FOUND", "Scanner is not plugged in");
                return;
            }
            pendingConnect = promise;
            openOrRequestPermission(usb);
        });
    }

    @ReactMethod
    public void disconnect(Promise promise) {
        run(() -> {
            cancelPendingConnect("UNEXPECTED", "Disconnected");
            target = null;
            closeDevice();
            emitStatus(STATUS_DISCONNECTED, null);
            promise.resolve(null);
        });
    }

    /** Bluetooth pairing is iOS-only; USB scanners are listed by startDiscovery. */
    @ReactMethod
    public void getPairedScanners(Promise promise) {
        promise.resolve(Arguments.createArray());
    }

    @ReactMethod
    public void getPairingImage(String type, Promise promise) {
        reject(promise, "NOT_AVAILABLE", "USB scanners don't use a pairing barcode");
    }

    @ReactMethod
    public void getBluetoothState(Promise promise) {
        promise.resolve("notRequired");
    }

    @ReactMethod
    public void getSdkVersion(Promise promise) {
        promise.resolve("smsdk V1.0.3");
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
        getReactApplicationContext().removeLifecycleEventListener(this);
        run(() -> {
            tearDown();
            unregisterUsbReceiver();
        });
        worker.shutdown();
        super.invalidate();
    }

    @Override
    public void onHostResume() {
        // Nothing: the connection is app-wide and managed by JS (ScannerProvider).
    }

    @Override
    public void onHostPause() {
        // Keep the USB connection; JS only stops discovery in the background.
    }

    @Override
    public void onHostDestroy() {
        // Nothing: the USB connection is app-wide and JS state can outlive the activity (bridgeless).
        // invalidate() closes the device when React Native itself goes away.
    }

    private void tearDown() {
        cancelPendingConnect("UNEXPECTED", "Module destroyed");
        target = null;
        closeDevice();
    }

    // ---------------------------------------------------------------------------------------------
    // USB enumeration / permission
    // ---------------------------------------------------------------------------------------------

    private UsbManager usb() {
        if (usbManager == null) {
            usbManager = (UsbManager) getReactApplicationContext().getSystemService(Context.USB_SERVICE);
        }
        return usbManager;
    }

    private static boolean isScanner(UsbDevice usb) {
        int pid = usb.getProductId();
        int low = pid & 0xFF;
        return usb.getVendorId() == STAR_VENDOR_ID
                && !NON_SCANNER_PIDS.contains(pid)
                && (CDC_CLASSES.contains(low) || HID_CLASSES.contains(low));
    }

    private List<UsbDevice> scanners() {
        List<UsbDevice> found = new ArrayList<>();
        UsbManager manager = usb();
        if (manager == null) {
            return found;
        }
        for (UsbDevice usb : manager.getDeviceList().values()) {
            if (isScanner(usb)) {
                found.add(usb);
            }
        }
        return found;
    }

    @Nullable
    private UsbDevice findScanner(String id) {
        for (UsbDevice usb : scanners()) {
            if (idOf(usb).equals(id)) {
                return usb;
            }
        }
        return null;
    }

    private static String idOf(UsbDevice usb) {
        return "usb:" + usb.getVendorId() + ":" + usb.getProductId();
    }

    private static WritableMap deviceInfo(UsbDevice usb) {
        WritableMap map = Arguments.createMap();
        map.putString("id", idOf(usb));
        String name = usb.getProductName();
        map.putString("name", name != null && !name.trim().isEmpty()
                ? name.trim()
                : String.format(Locale.US, "Star USB Scanner (%04X)", usb.getProductId()));
        map.putString("connectionType", "USB");
        return map;
    }

    private void openOrRequestPermission(UsbDevice usb) {
        UsbManager manager = usb();
        if (manager.hasPermission(usb)) {
            open(usb);
            return;
        }
        String id = idOf(usb);
        pendingPermissionId = id;
        emitStatus(STATUS_CONNECTING, deviceInfo(usb));
        Context context = getReactApplicationContext();
        // Explicit (package-scoped) intent; mutable because the system adds EXTRA_PERMISSION_GRANTED.
        Intent intent = new Intent(permissionAction).setPackage(context.getPackageName());
        int flags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0);
        PendingIntent permissionIntent = PendingIntent.getBroadcast(context, 0, intent, flags);
        cancelPermissionTimeout();
        permissionTimeout = worker.schedule(() -> {
            if (id.equals(pendingPermissionId)) {
                permissionResult(id, false);
            }
        }, PERMISSION_TIMEOUT_MS, TimeUnit.MILLISECONDS);
        try {
            manager.requestPermission(usb, permissionIntent);
        } catch (RuntimeException e) {
            Log.w(TAG, "requestPermission failed", e);
            permissionResult(id, false);
        }
    }

    private void permissionResult(String id, boolean granted) {
        if (!id.equals(pendingPermissionId)) {
            return;
        }
        pendingPermissionId = null;
        cancelPermissionTimeout();
        if (!id.equals(target)) {
            return;
        }
        UsbDevice usb = findScanner(id);
        if (granted && usb != null) {
            open(usb);
            return;
        }
        String message = usb == null ? "Scanner was unplugged" : "USB permission denied";
        String code = usb == null ? "USB_DEVICE_NOT_FOUND" : "USB_PERMISSION_DENIED";
        failOpen(code, message);
    }

    private void cancelPermissionTimeout() {
        if (permissionTimeout != null) {
            permissionTimeout.cancel(false);
            permissionTimeout = null;
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Open / close
    // ---------------------------------------------------------------------------------------------

    /** PID class → SDK classes to try, in order. */
    private static List<SMDeviceStream.DevClass> classesFor(int pid) {
        int low = pid & 0xFF;
        List<SMDeviceStream.DevClass> classes = new ArrayList<>();
        if (CDC_CLASSES.contains(low)) {
            classes.add(SMDeviceStream.DevClass.DEV_CDC);
        } else if (low == 0x25) {
            classes.add(SMDeviceStream.DevClass.DEV_COMPOSITE);
        } else if (low == 0x26) {
            classes.add(SMDeviceStream.DevClass.DEV_POS);
        } else {
            classes.add(SMDeviceStream.DevClass.DEV_COMPOSITE);
            classes.add(SMDeviceStream.DevClass.DEV_POS);
        }
        return classes;
    }

    private void open(UsbDevice usb) {
        closeDevice();
        String id = idOf(usb);
        emitStatus(STATUS_CONNECTING, deviceInfo(usb));
        for (SMDeviceStream.DevClass devClass : classesFor(usb.getProductId())) {
            TrackingContext context = new TrackingContext(getReactApplicationContext());
            SMDevice candidate = new SMDevice(devClass);
            boolean opened;
            try {
                opened = candidate.sm_OpenDevice(context, usb, new Listener(candidate));
            } catch (RuntimeException e) {
                Log.w(TAG, "sm_OpenDevice(" + devClass + ") threw", e);
                opened = false;
            }
            if (opened) {
                device = candidate;
                deviceContext = context;
                openId = id;
                emitStatus(STATUS_CONNECTED, deviceInfo(usb));
                Promise promise = pendingConnect;
                pendingConnect = null;
                if (promise != null) {
                    promise.resolve(null);
                }
                return;
            }
            context.releaseAll(); // The SDK leaks its receiver when the open fails.
        }
        failOpen("OPEN_FAILED", "Could not open the scanner (check it is in USB COM or USB POS mode)");
    }

    private void failOpen(String code, String message) {
        emitStatus(STATUS_DISCONNECTED, null);
        Promise promise = pendingConnect;
        pendingConnect = null;
        if (promise != null) {
            reject(promise, code, message);
        } else {
            emitError(code, message);
        }
    }

    private void closeDevice() {
        SMDevice current = device;
        TrackingContext context = deviceContext;
        device = null;
        deviceContext = null;
        openId = null;
        if (current != null) {
            try {
                current.sm_CloseDevice();
            } catch (RuntimeException e) {
                Log.w(TAG, "sm_CloseDevice threw", e);
            }
        }
        if (context != null) {
            context.releaseAll();
        }
    }

    private void cancelPendingConnect(String code, String message) {
        pendingPermissionId = null;
        cancelPermissionTimeout();
        Promise promise = pendingConnect;
        pendingConnect = null;
        if (promise != null) {
            reject(promise, code, message);
        }
    }

    /** SDK callbacks for one opened device (called on SDK threads). */
    private final class Listener implements SMDeviceStream.SMUsbListener {
        private final SMDevice owner;

        Listener(SMDevice owner) {
            this.owner = owner;
        }

        @Override
        public void actionUsbPlug(int event) {
            // Attach / detach is handled by this module's own receiver (it also sees scanners the
            // SDK has not opened). Nothing to do here.
        }

        @Override
        public void actionUsbRecv(byte[] buffer, int length) {
            if (buffer == null || length <= 0) {
                return;
            }
            // The SDK reuses `buffer`: copy before leaving this callback.
            byte[] copy = Arrays.copyOf(buffer, Math.min(length, buffer.length));
            long timestamp = System.currentTimeMillis();
            run(() -> {
                if (owner != device) {
                    return;
                }
                String text = decode(copy);
                if (text.isEmpty()) {
                    return;
                }
                WritableMap body = Arguments.createMap();
                body.putString("data", text);
                body.putString("symbology", "UNKNOWN");
                body.putDouble("timestamp", timestamp);
                emit(EVENT_BARCODE, body);
            });
        }
    }

    /** UTF-8 (fallback ISO-8859-1), without trailing CR / LF / NUL suffixes. */
    static String decode(byte[] bytes) {
        String text;
        try {
            text = StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes))
                    .toString();
        } catch (CharacterCodingException e) {
            text = new String(bytes, StandardCharsets.ISO_8859_1);
        }
        int end = text.length();
        while (end > 0) {
            char c = text.charAt(end - 1);
            if (c != '\r' && c != '\n' && c != '\0') {
                break;
            }
            end--;
        }
        int start = 0;
        while (start < end && (text.charAt(start) == '\r' || text.charAt(start) == '\n'
                || text.charAt(start) == '\0')) {
            start++;
        }
        return text.substring(start, end);
    }

    // ---------------------------------------------------------------------------------------------
    // Attach / detach / permission receiver
    // ---------------------------------------------------------------------------------------------

    private final BroadcastReceiver usbReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String action = intent.getAction();
            UsbDevice usb = usbDeviceExtra(intent);
            if (action == null || usb == null || !isScanner(usb)) {
                return;
            }
            boolean granted = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false);
            run(() -> {
                String id = idOf(usb);
                if (permissionAction.equals(action)) {
                    permissionResult(id, granted);
                } else if (UsbManager.ACTION_USB_DEVICE_ATTACHED.equals(action)) {
                    emit(EVENT_DEVICE_FOUND, deviceInfo(usb));
                    if (id.equals(target) && device == null && pendingPermissionId == null) {
                        openOrRequestPermission(usb); // Re-plugged: reopen automatically.
                    }
                } else if (UsbManager.ACTION_USB_DEVICE_DETACHED.equals(action)) {
                    if (id.equals(pendingPermissionId)) {
                        permissionResult(id, false);
                    }
                    if (id.equals(openId)) {
                        closeDevice();
                        if (id.equals(target)) {
                            emitStatus(STATUS_CONNECTING, deviceInfo(usb));
                            emitError("CONNECTION_LOST", "Scanner unplugged; plug it back in to reconnect");
                        } else {
                            emitStatus(STATUS_DISCONNECTED, null);
                        }
                    }
                }
            });
        }
    };

    @Nullable
    @SuppressWarnings("deprecation")
    private static UsbDevice usbDeviceExtra(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice.class);
        }
        return intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);
    }

    private void registerUsbReceiver() {
        if (receiverRegistered) {
            return;
        }
        IntentFilter filter = new IntentFilter(permissionAction);
        filter.addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED);
        filter.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        registerNotExported(getReactApplicationContext(), usbReceiver, filter);
        receiverRegistered = true;
    }

    private void unregisterUsbReceiver() {
        if (!receiverRegistered) {
            return;
        }
        try {
            getReactApplicationContext().unregisterReceiver(usbReceiver);
        } catch (IllegalArgumentException ignored) {
            // Already gone.
        }
        receiverRegistered = false;
    }

    /**
     * USB broadcasts come from the system and the permission result is sent through our own
     * PendingIntent, so a non-exported receiver gets all of them.
     */
    @SuppressWarnings("UnspecifiedRegisterReceiverFlag")
    private static void registerNotExported(Context context, BroadcastReceiver receiver, IntentFilter filter) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            context.registerReceiver(receiver, filter);
        }
    }

    /**
     * Context handed to the SDK: records the receivers it registers so they can be removed when an
     * open fails (the SDK leaks them), and registers them non-exported on Android 13+.
     */
    private static final class TrackingContext extends ContextWrapper {
        private final List<BroadcastReceiver> receivers = new ArrayList<>();

        TrackingContext(Context base) {
            super(base.getApplicationContext());
        }

        @Override
        public Intent registerReceiver(@Nullable BroadcastReceiver receiver, IntentFilter filter) {
            return track(receiver, filter);
        }

        @Override
        public Intent registerReceiver(@Nullable BroadcastReceiver receiver, IntentFilter filter, int flags) {
            return track(receiver, filter);
        }

        @Nullable
        private synchronized Intent track(@Nullable BroadcastReceiver receiver, IntentFilter filter) {
            if (receiver == null) {
                return null;
            }
            registerNotExported(getBaseContext(), receiver, filter);
            receivers.add(receiver);
            return null;
        }

        @Override
        public synchronized void unregisterReceiver(BroadcastReceiver receiver) {
            if (receivers.remove(receiver)) {
                safeUnregister(receiver);
            }
        }

        synchronized void releaseAll() {
            for (BroadcastReceiver receiver : receivers) {
                safeUnregister(receiver);
            }
            receivers.clear();
        }

        private void safeUnregister(BroadcastReceiver receiver) {
            try {
                getBaseContext().unregisterReceiver(receiver);
            } catch (IllegalArgumentException ignored) {
                // Already gone.
            }
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------------------------------

    private void run(Runnable task) {
        try {
            worker.execute(() -> {
                try {
                    task.run();
                } catch (RuntimeException e) {
                    Log.e(TAG, "Scanner task failed", e);
                }
            });
        } catch (RejectedExecutionException ignored) {
            // Module invalidated.
        }
    }

    private void emitStatus(String status, @Nullable WritableMap deviceInfo) {
        WritableMap body = Arguments.createMap();
        body.putString("status", status);
        if (deviceInfo != null) {
            body.putMap("device", deviceInfo);
        }
        emit(EVENT_CONNECTION, body);
    }

    private void emitError(String code, String message) {
        WritableMap body = Arguments.createMap();
        body.putString("code", code);
        body.putString("message", message);
        body.putBoolean("recoverable", RECOVERABLE.contains(code));
        emit(EVENT_ERROR, body);
    }

    private void emit(String event, WritableMap body) {
        ReactApplicationContext context = getReactApplicationContext();
        if (!context.hasActiveReactInstance()) {
            return;
        }
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class).emit(event, body);
    }

    private static void reject(Promise promise, String code, String message) {
        WritableMap userInfo = Arguments.createMap();
        userInfo.putString("code", code);
        userInfo.putBoolean("recoverable", RECOVERABLE.contains(code));
        promise.reject(code, message, userInfo);
    }

    private static Set<Integer> setOf(Integer... values) {
        return new HashSet<>(Arrays.asList(values));
    }
}
