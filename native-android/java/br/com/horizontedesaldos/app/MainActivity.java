package br.com.horizontedesaldos.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

/**
 * Custom BridgeActivity registering WidgetBridgePlugin and forwarding
 * all 4 Android AppWidget & App Shortcut intents (cold start and onNewIntent)
 * including optional ISO date parameter to the WebView.
 */
public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridgePlugin.class);
        super.onCreate(savedInstanceState);
        handleShortcutIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShortcutIntent(intent);
    }

    private void handleShortcutIntent(Intent intent) {
        if (intent == null) return;

        String action = intent.getStringExtra(WidgetBridgePlugin.EXTRA_SHORTCUT_ACTION);
        String isoDate = intent.getStringExtra(WidgetBridgePlugin.EXTRA_SHORTCUT_DATE);

        Uri data = intent.getData();
        if (data != null) {
            if (isoDate == null || isoDate.trim().isEmpty()) {
                isoDate = data.getQueryParameter("date");
            }
            if (action == null || action.trim().isEmpty()) {
                String actionParam = data.getQueryParameter("action");
                String tabParam = data.getQueryParameter("tab");
                if (actionParam != null && !actionParam.isEmpty()) {
                    action = actionParam;
                } else if (tabParam != null && !tabParam.isEmpty()) {
                    action = tabParam;
                } else if (data.getHost() != null && !data.getHost().isEmpty()) {
                    action = data.getHost();
                } else if (data.getPath() != null && !data.getPath().isEmpty()) {
                    action = data.getPath().replace("/", "");
                }
            }
        }

        if (action != null && !action.trim().isEmpty()) {
            String normalized = action.trim().toLowerCase();
            WidgetBridgePlugin.dispatchShortcutAction(normalized, isoDate);
            // Prevent re-dispatching the same extras on configuration changes
            intent.removeExtra(WidgetBridgePlugin.EXTRA_SHORTCUT_ACTION);
            intent.removeExtra(WidgetBridgePlugin.EXTRA_SHORTCUT_DATE);
        }
    }
}
