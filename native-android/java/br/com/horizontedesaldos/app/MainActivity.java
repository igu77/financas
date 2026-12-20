package br.com.horizontedesaldos.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

/**
 * Custom BridgeActivity registering WidgetBridgePlugin and forwarding
 * Android AppWidget / App Shortcut intents (cold start and onNewIntent) to the WebView.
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
        if (action == null || action.trim().isEmpty()) {
            Uri data = intent.getData();
            if (data != null) {
                String actionParam = data.getQueryParameter("action");
                String tabParam = data.getQueryParameter("tab");
                if (actionParam != null && !actionParam.isEmpty()) {
                    action = actionParam;
                } else if ("totais".equalsIgnoreCase(tabParam)) {
                    action = "totais";
                } else if (data.getHost() != null && !data.getHost().isEmpty()) {
                    action = data.getHost();
                } else if (data.getPath() != null && !data.getPath().isEmpty()) {
                    action = data.getPath().replace("/", "");
                }
            }
        }

        if (action != null && !action.trim().isEmpty()) {
            WidgetBridgePlugin.dispatchShortcutAction(action.trim().toLowerCase());
            // Prevent re-dispatching the same extra on configuration changes
            intent.removeExtra(WidgetBridgePlugin.EXTRA_SHORTCUT_ACTION);
        }
    }
}
