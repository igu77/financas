package br.com.horizontedesaldos.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.View;
import androidx.activity.result.ActivityResult;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;

/**
 * Capacitor plugin bridging localStorage["horizonte_widget_snapshot"]
 * to Android SharedPreferences and immediately refreshing ALL 4 AppWidgetProviders.
 * Also delivers cold-start and warm shortcut/widget/notification commands (with optional date),
 * exposes native SAF file saving (ACTION_CREATE_DOCUMENT) and sharing (FileProvider),
 * and manages smart local Android notifications without external dependencies.
 */
@CapacitorPlugin(
    name = "WidgetBridge",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { "android.permission.POST_NOTIFICATIONS" }
        )
    }
)
public class WidgetBridgePlugin extends Plugin {
    public static final String PREFS_NAME = "HorizonteWidgetPrefs";
    public static final String KEY_SNAPSHOT_JSON = "snapshot_json";
    public static final String EXTRA_SHORTCUT_ACTION = "shortcut_action";
    public static final String EXTRA_SHORTCUT_DATE = "shortcut_date";

    private static WeakReference<WidgetBridgePlugin> activeInstance = new WeakReference<>(null);
    private static String pendingAction = null;
    private static String pendingDate = null;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    @Override
    protected void handleOnDestroy() {
        WidgetBridgePlugin current = activeInstance.get();
        if (current == this) {
            activeInstance.clear();
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void updateSnapshot(PluginCall call) {
        String snapshotJson = call.getString("snapshotJson");
        if (snapshotJson == null || snapshotJson.trim().isEmpty()) {
            call.reject("snapshotJson is required");
            return;
        }

        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_SNAPSHOT_JSON, snapshotJson).apply();

        // Update ALL 4 independent Home Screen Widget providers
        HorizonteWidgetProvider.updateAllWidgets(context);
        DiarioWidgetProvider.updateAllWidgets(context);
        AtalhosWidgetProvider.updateAllWidgets(context);
        SaldosWidgetProvider.updateAllWidgets(context);

        call.resolve();
    }

    @PluginMethod
    public void consumePendingAction(PluginCall call) {
        JSObject result = new JSObject();
        synchronized (WidgetBridgePlugin.class) {
            if (pendingAction != null) {
                result.put("action", pendingAction);
                if (pendingDate != null && !pendingDate.isEmpty()) {
                    result.put("date", pendingDate);
                }
                pendingAction = null;
                pendingDate = null;
            }
        }
        call.resolve(result);
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        String fileName = sanitizeFileName(call.getString("fileName", "horizonte-backup.json"));
        String mimeType = call.getString("mimeType", "application/json");
        if (mimeType == null || mimeType.trim().isEmpty()) {
            mimeType = "application/json";
        }
        String contentText = call.getString("contentText");
        String contentBase64 = call.getString("contentBase64");

        if (contentText == null && contentBase64 == null) {
            call.reject("contentText or contentBase64 is required");
            return;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(mimeType);
            intent.putExtra(Intent.EXTRA_TITLE, fileName);
            startActivityForResult(call, intent, "handleSaveFileResult");
        } catch (Exception e) {
            call.reject("Falha ao abrir seletor de arquivos: " + e.getMessage(), e);
        }
    }

    @ActivityCallback
    private void handleSaveFileResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        if (result == null
                || result.getResultCode() != Activity.RESULT_OK
                || result.getData() == null
                || result.getData().getData() == null) {
            JSObject cancelled = new JSObject();
            cancelled.put("saved", false);
            cancelled.put("cancelled", true);
            call.resolve(cancelled);
            return;
        }

        Uri uri = result.getData().getData();
        String fileName = sanitizeFileName(call.getString("fileName", "horizonte-backup.json"));
        String contentText = call.getString("contentText");
        String contentBase64 = call.getString("contentBase64");

        try {
            byte[] bytes = decodePayloadBytes(contentText, contentBase64);
            try (OutputStream os = getContext().getContentResolver().openOutputStream(uri)) {
                if (os == null) {
                    call.reject("Não foi possível abrir o destino para gravação.");
                    return;
                }
                os.write(bytes);
                os.flush();
            }

            JSObject ok = new JSObject();
            ok.put("saved", true);
            ok.put("cancelled", false);
            ok.put("fileName", fileName);
            call.resolve(ok);
        } catch (Exception e) {
            call.reject("Erro ao salvar arquivo: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        String safeFileName = sanitizeFileName(call.getString("fileName", "horizonte-backup.json"));
        String mimeType = call.getString("mimeType", "application/json");
        if (mimeType == null || mimeType.trim().isEmpty()) {
            mimeType = "application/json";
        }
        String title = call.getString("title");
        if (title == null || title.trim().isEmpty()) {
            title = "Compartilhar arquivo";
        }
        String contentText = call.getString("contentText");
        String contentBase64 = call.getString("contentBase64");

        if (contentText == null && contentBase64 == null) {
            call.reject("contentText or contentBase64 is required");
            return;
        }

        Context context = getContext();
        Activity activity = getActivity();

        try {
            byte[] bytes = decodePayloadBytes(contentText, contentBase64);
            File tempFile = new File(context.getCacheDir(), safeFileName);
            try (FileOutputStream fos = new FileOutputStream(tempFile)) {
                fos.write(bytes);
                fos.flush();
            }

            Uri contentUri = FileProvider.getUriForFile(
                context,
                context.getPackageName() + ".fileprovider",
                tempFile
            );

            Intent sendIntent = new Intent(Intent.ACTION_SEND);
            sendIntent.setType(mimeType);
            sendIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
            sendIntent.putExtra(Intent.EXTRA_SUBJECT, safeFileName);
            sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooser = Intent.createChooser(sendIntent, title);
            if (activity != null) {
                activity.startActivity(chooser);
            } else {
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(chooser);
            }

            JSObject res = new JSObject();
            res.put("shared", true);
            res.put("fallbackText", false);
            res.put("fileName", safeFileName);
            call.resolve(res);
        } catch (Exception fpError) {
            if (contentText != null) {
                try {
                    Intent textIntent = new Intent(Intent.ACTION_SEND);
                    textIntent.setType("text/plain");
                    textIntent.putExtra(Intent.EXTRA_SUBJECT, safeFileName);
                    textIntent.putExtra(Intent.EXTRA_TEXT, contentText);
                    Intent chooser = Intent.createChooser(textIntent, title);
                    if (activity != null) {
                        activity.startActivity(chooser);
                    } else {
                        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        context.startActivity(chooser);
                    }

                    JSObject fallbackRes = new JSObject();
                    fallbackRes.put("shared", true);
                    fallbackRes.put("fallbackText", true);
                    fallbackRes.put("fileName", safeFileName);
                    call.resolve(fallbackRes);
                    return;
                } catch (Exception fallbackError) {
                    call.reject("Erro ao compartilhar conteúdo: " + fallbackError.getMessage(), fallbackError);
                    return;
                }
            }
            call.reject("Erro ao compartilhar arquivo: " + fpError.getMessage(), fpError);
        }
    }

    @PluginMethod
    public void checkNotificationPermission(PluginCall call) {
        NotificationScheduler.ensureChannels(getContext());
        call.resolve(buildNotificationPermissionResult());
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        NotificationScheduler.ensureChannels(getContext());
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
            call.resolve(buildNotificationPermissionResult());
            return;
        }
        requestPermissionForAlias("notifications", call, "handleNotificationPermissionResult");
    }

    @PermissionCallback
    private void handleNotificationPermissionResult(PluginCall call) {
        NotificationScheduler.ensureChannels(getContext());
        call.resolve(buildNotificationPermissionResult());
    }

    @PluginMethod
    public void scheduleNotifications(PluginCall call) {
        String itemsJson = call.getString("itemsJson", "[]");
        int scheduled = NotificationScheduler.scheduleAll(getContext(), itemsJson);
        JSObject res = new JSObject();
        res.put("scheduled", scheduled);
        call.resolve(res);
    }

    @PluginMethod
    public void cancelAllNotifications(PluginCall call) {
        NotificationScheduler.cancelAll(getContext());
        JSObject res = new JSObject();
        res.put("cancelled", true);
        call.resolve(res);
    }

    @PluginMethod
    public void sendTestNotification(PluginCall call) {
        boolean sent = NotificationScheduler.showTestNotification(getContext());
        JSObject res = new JSObject();
        res.put("sent", sent);
        call.resolve(res);
    }

    @PluginMethod
    public void triggerHaptic(PluginCall call) {
        String rawStyle = call.getString("style", "light");
        final String style = rawStyle != null ? rawStyle.trim().toLowerCase() : "light";

        final int feedbackConstant;
        switch (style) {
            case "medium":
                feedbackConstant = HapticFeedbackConstants.KEYBOARD_TAP;
                break;
            case "success":
                feedbackConstant = Build.VERSION.SDK_INT >= 30
                    ? HapticFeedbackConstants.CONFIRM
                    : HapticFeedbackConstants.VIRTUAL_KEY;
                break;
            case "warning":
                feedbackConstant = Build.VERSION.SDK_INT >= 30
                    ? HapticFeedbackConstants.REJECT
                    : HapticFeedbackConstants.LONG_PRESS;
                break;
            case "light":
            default:
                feedbackConstant = HapticFeedbackConstants.CLOCK_TICK;
                break;
        }

        try {
            if (getBridge() != null) {
                getBridge().executeOnMainThread(() -> {
                    try {
                        View webView = getBridge() != null ? getBridge().getWebView() : null;
                        if (webView != null) {
                            webView.performHapticFeedback(feedbackConstant);
                        }
                    } catch (Exception ignored) {
                        // Never crash if haptic hardware is unavailable
                    }
                });
            }
        } catch (Exception ignored) {
            // Never fail the plugin call
        }

        call.resolve();
    }

    private JSObject buildNotificationPermissionResult() {
        Context context = getContext();
        boolean systemEnabled = NotificationManagerCompat.from(context).areNotificationsEnabled();
        JSObject res = new JSObject();
        if (Build.VERSION.SDK_INT >= 33) {
            boolean runtimeGranted =
                ContextCompat.checkSelfPermission(context, "android.permission.POST_NOTIFICATIONS")
                    == PackageManager.PERMISSION_GRANTED;
            boolean granted = runtimeGranted && systemEnabled;
            res.put("granted", granted);
            res.put("systemEnabled", systemEnabled);
            res.put("status", granted ? "granted" : (runtimeGranted ? "denied" : "prompt"));
        } else {
            res.put("granted", systemEnabled);
            res.put("systemEnabled", systemEnabled);
            res.put("status", systemEnabled ? "granted" : "denied");
        }
        return res;
    }

    private static byte[] decodePayloadBytes(String contentText, String contentBase64) {
        if (contentBase64 != null && !contentBase64.isEmpty()) {
            return Base64.decode(contentBase64, Base64.DEFAULT);
        }
        return (contentText != null ? contentText : "").getBytes(StandardCharsets.UTF_8);
    }

    private static String sanitizeFileName(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return "horizonte-arquivo";
        }
        String base = raw.trim().replace('\\', '/');
        int slash = base.lastIndexOf('/');
        if (slash >= 0) {
            base = base.substring(slash + 1);
        }
        String cleaned = base.replaceAll("[^a-zA-Z0-9._-]", "_");
        while (cleaned.startsWith(".")) {
            cleaned = cleaned.substring(1);
        }
        return cleaned.isEmpty() ? "horizonte-arquivo" : cleaned;
    }

    public static void dispatchShortcutAction(String action) {
        dispatchShortcutAction(action, null);
    }

    /**
     * Dispatches a widget/shortcut action (+ optional YYYY-MM-DD date) to the WebView
     * if already loaded, otherwise queues it until the web app calls consumePendingAction().
     */
    public static void dispatchShortcutAction(String action, String isoDate) {
        if (action == null || action.trim().isEmpty()) {
            return;
        }
        String safeDate = (isoDate != null && !isoDate.trim().isEmpty()) ? isoDate.trim() : null;

        WidgetBridgePlugin instance = activeInstance.get();
        if (instance != null && instance.hasListeners("shortcutAction")) {
            JSObject payload = new JSObject();
            payload.put("action", action);
            if (safeDate != null) {
                payload.put("date", safeDate);
            }
            instance.notifyListeners("shortcutAction", payload, true);
        } else {
            synchronized (WidgetBridgePlugin.class) {
                pendingAction = action;
                pendingDate = safeDate;
            }
        }
    }
}
