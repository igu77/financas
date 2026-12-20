package br.com.horizontedesaldos.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;

/**
 * Capacitor plugin bridging localStorage["horizonte_widget_snapshot"]
 * to Android SharedPreferences and immediately refreshing ALL 4 AppWidgetProviders.
 * Also delivers cold-start and warm shortcut/widget commands (with optional date) to the WebView.
 */
@CapacitorPlugin(name = "WidgetBridge")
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
