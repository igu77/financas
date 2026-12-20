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
 * Capacitor plugin bridging the web app's localStorage["horizonte_widget_snapshot"]
 * to Android SharedPreferences and immediately refreshing HorizonteWidgetProvider.
 * Also delivers cold-start and warm shortcut/widget commands back to the WebView.
 */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {
    public static final String PREFS_NAME = "HorizonteWidgetPrefs";
    public static final String KEY_SNAPSHOT_JSON = "snapshot_json";
    public static final String EXTRA_SHORTCUT_ACTION = "shortcut_action";

    private static WeakReference<WidgetBridgePlugin> activeInstance = new WeakReference<>(null);
    private static String pendingAction = null;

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

        HorizonteWidgetProvider.updateAllWidgets(context);
        call.resolve();
    }

    @PluginMethod
    public void consumePendingAction(PluginCall call) {
        JSObject result = new JSObject();
        synchronized (WidgetBridgePlugin.class) {
            if (pendingAction != null) {
                result.put("action", pendingAction);
                pendingAction = null;
            }
        }
        call.resolve(result);
    }

    /**
     * Dispatches a widget/shortcut action to the WebView if already loaded,
     * otherwise queues it until the web app calls consumePendingAction().
     */
    public static void dispatchShortcutAction(String action) {
        if (action == null || action.trim().isEmpty()) {
            return;
        }

        WidgetBridgePlugin instance = activeInstance.get();
        if (instance != null && instance.hasListeners("shortcutAction")) {
            JSObject payload = new JSObject();
            payload.put("action", action);
            instance.notifyListeners("shortcutAction", payload, true);
        } else {
            synchronized (WidgetBridgePlugin.class) {
                pendingAction = action;
            }
        }
    }
}
