package br.com.horizontedesaldos.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.widget.RemoteViews;

/**
 * Shared helper for widget dimensions, dynamic text sizing against truncation,
 * PendingIntent creation with unique request codes, and broadcast privacy toggle.
 */
public final class WidgetSizeHelper {
    public static final String ACTION_TOGGLE_PRIVACY = "br.com.horizontedesaldos.app.ACTION_TOGGLE_PRIVACY";
    public static final String EXTRA_WIDGET_ID = "widget_id";
    public static final String EXTRA_WIDGET_KIND = "widget_kind";

    private WidgetSizeHelper() {}

    public static float getMinWidthDp(Bundle options, float fallbackDp) {
        if (options == null) return fallbackDp;
        int w = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        return w > 0 ? w : fallbackDp;
    }

    public static float getMinHeightDp(Bundle options, float fallbackDp) {
        if (options == null) return fallbackDp;
        int h = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
        return h > 0 ? h : fallbackDp;
    }

    /**
     * Dynamically fits monetary font size to prevent clipping across compact/wide cells.
     */
    public static float fitCurrencySp(
        float baseSp,
        String text,
        float availableWidthDp,
        float userScale
    ) {
        int len = text != null ? text.length() : 6;
        // Rough conservative width per character at 1sp (~0.62dp for bold tabular digits)
        float estWidthAtBase = len * baseSp * 0.62f;
        float size = baseSp * userScale;
        if (estWidthAtBase > 0 && availableWidthDp > 24f) {
            float maxFit = (availableWidthDp * 0.92f) / (Math.max(4, len) * 0.62f);
            size = Math.min(size, maxFit);
        }
        return Math.max(11f, Math.min(44f, size));
    }

    public static void applySafeTextSize(RemoteViews views, int viewId, float sizeSp) {
        views.setTextViewTextSize(viewId, TypedValue.COMPLEX_UNIT_SP, sizeSp);
    }

    public static PendingIntent createAppActionIntent(
        Context context,
        int appWidgetId,
        int actionSlot,
        String action,
        String optionalIsoDate
    ) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        StringBuilder uriBuilder = new StringBuilder("horizonte://").append(action);
        if (optionalIsoDate != null && !optionalIsoDate.isEmpty()) {
            uriBuilder.append("?date=").append(Uri.encode(optionalIsoDate));
            intent.putExtra(WidgetBridgePlugin.EXTRA_SHORTCUT_DATE, optionalIsoDate);
        }
        intent.setData(Uri.parse(uriBuilder.toString()));
        intent.putExtra(WidgetBridgePlugin.EXTRA_SHORTCUT_ACTION, action);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );

        int reqCode = (Math.max(1, appWidgetId) * 31) + actionSlot;
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        return PendingIntent.getActivity(context, reqCode, intent, flags);
    }

    public static PendingIntent createPrivacyToggleIntent(
        Context context,
        Class<?> providerClass,
        int appWidgetId,
        String kind
    ) {
        Intent intent = new Intent(context, providerClass);
        intent.setAction(ACTION_TOGGLE_PRIVACY);
        intent.putExtra(EXTRA_WIDGET_ID, appWidgetId);
        intent.putExtra(EXTRA_WIDGET_KIND, kind);
        int reqCode = (Math.max(1, appWidgetId) * 31) + 99;
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        return PendingIntent.getBroadcast(context, reqCode, intent, flags);
    }

    public static void handlePrivacyBroadcast(
        Context context,
        Intent intent,
        String expectedKind,
        Runnable onUpdated
    ) {
        if (intent == null || !ACTION_TOGGLE_PRIVACY.equals(intent.getAction())) return;
        int widgetId = intent.getIntExtra(EXTRA_WIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        String kind = intent.getStringExtra(EXTRA_WIDGET_KIND);
        if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID
            && (kind == null || expectedKind.equals(kind))) {
            WidgetConfig.togglePrivacy(context, widgetId, expectedKind);
            onUpdated.run();
        }
    }
}
