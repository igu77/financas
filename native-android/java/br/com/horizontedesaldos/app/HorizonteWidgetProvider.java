package br.com.horizontedesaldos.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Native Android Home Screen Widget for Horizonte de Saldos.
 * Reads localStorage["horizonte_widget_snapshot"] synced via WidgetBridgePlugin
 * into SharedPreferences("HorizonteWidgetPrefs") under key "snapshot_json".
 */
public class HorizonteWidgetProvider extends AppWidgetProvider {
    private static final int REQUEST_CODE_TODAY = 1001;
    private static final int REQUEST_CODE_ADD = 1002;
    private static final String FALLBACK_BRL = "R$ 0,00";

    private static final class TierStyle {
        final String label;
        final int backgroundColor;
        final int primaryTextColor;
        final int secondaryTextColor;

        TierStyle(String label, String bgHex, String textHex, String subtextHex) {
            this.label = label;
            this.backgroundColor = Color.parseColor(bgHex);
            this.primaryTextColor = Color.parseColor(textHex);
            this.secondaryTextColor = Color.parseColor(subtextHex);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, HorizonteWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(provider);
        if (ids != null && ids.length > 0) {
            for (int id : ids) {
                updateSingleWidget(context, manager, id);
            }
        }
    }

    private static void updateSingleWidget(
        Context context,
        AppWidgetManager appWidgetManager,
        int appWidgetId
    ) {
        SharedPreferences prefs =
            context.getSharedPreferences(WidgetBridgePlugin.PREFS_NAME, Context.MODE_PRIVATE);
        String rawJson = prefs.getString(WidgetBridgePlugin.KEY_SNAPSHOT_JSON, null);

        double saldoHoje = 0.0;
        double diarioHojeGasto = 0.0;
        double diarioCotaDia = 0.0;
        String tierHoje = "";
        boolean hasSnapshot = false;

        if (rawJson != null && !rawJson.trim().isEmpty()) {
            try {
                JSONObject json = new JSONObject(rawJson);
                saldoHoje = json.optDouble("saldoHoje", 0.0);
                diarioHojeGasto = json.optDouble("diarioHojeGasto", 0.0);
                diarioCotaDia = json.optDouble("diarioCotaDia", 0.0);
                tierHoje = json.optString("tierHoje", "yellow");
                hasSnapshot = true;
            } catch (Exception ignored) {
                hasSnapshot = false;
            }
        }

        TierStyle style = resolveTierStyle(hasSnapshot ? tierHoje : "empty");

        String balanceText = hasSnapshot ? formatBRL(saldoHoje) : FALLBACK_BRL;
        String gastoText = hasSnapshot ? formatBRL(diarioHojeGasto) : FALLBACK_BRL;
        String cotaText = hasSnapshot ? formatBRL(diarioCotaDia) : FALLBACK_BRL;
        String statusLine = "Status: " + style.label + " · Diário hoje " + gastoText + " / " + cotaText;

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_horizonte_resumo);

        // Apply dynamic rounded background color without losing shape corners
        views.setInt(R.id.widget_bg_shape, "setColorFilter", style.backgroundColor);

        views.setTextViewText(R.id.widget_header_label, "Resumo rápido · Widget de hoje");
        views.setTextColor(R.id.widget_header_label, style.secondaryTextColor);

        views.setTextViewText(R.id.widget_balance_value, balanceText);
        views.setTextColor(R.id.widget_balance_value, style.primaryTextColor);

        views.setTextViewText(R.id.widget_status_line, statusLine);
        views.setTextColor(R.id.widget_status_line, style.secondaryTextColor);

        // Tapping widget body opens app directly on "Hoje" (Saldos)
        PendingIntent openTodayIntent = createShortcutPendingIntent(
            context,
            "today",
            REQUEST_CODE_TODAY
        );
        views.setOnClickPendingIntent(R.id.widget_root, openTodayIntent);

        // Tapping "+" button opens app directly on "Lançar"
        PendingIntent openAddIntent = createShortcutPendingIntent(
            context,
            "add",
            REQUEST_CODE_ADD
        );
        views.setOnClickPendingIntent(R.id.widget_add_button, openAddIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    private static PendingIntent createShortcutPendingIntent(
        Context context,
        String action,
        int requestCode
    ) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse("horizonte://" + action));
        intent.putExtra(WidgetBridgePlugin.EXTRA_SHORTCUT_ACTION, action);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);

        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    private static TierStyle resolveTierStyle(String tier) {
        // Exact dark-theme status tokens aligned with src/index.css and tierLabel() in src/utils/engine.ts
        switch (tier) {
            case "danger_deep":
                return new TierStyle("Crítico", "#7F292F", "#FFE5E6", "#F4C2C5");
            case "danger":
                return new TierStyle("Negativo", "#542327", "#FFD6D8", "#E6B6BA");
            case "yellow":
                return new TierStyle("Atenção", "#524118", "#FEF0C3", "#E3D29D");
            case "green":
                return new TierStyle("Confortável", "#184E34", "#CCFAE0", "#A3E0BF");
            case "green_deep":
                return new TierStyle("Excelente", "#23531D", "#D7F8CF", "#B2E0A8");
            default:
                return new TierStyle("Atenção", "#1A1D21", "#F1F3F5", "#A1A7B3");
        }
    }

    private static String formatBRL(double value) {
        try {
            if (Double.isNaN(value) || Double.isInfinite(value)) {
                return FALLBACK_BRL;
            }
            NumberFormat nf = NumberFormat.getCurrencyInstance(new Locale("pt", "BR"));
            String formatted = nf.format(value);
            return formatted != null ? formatted : FALLBACK_BRL;
        } catch (Exception ignored) {
            return FALLBACK_BRL;
        }
    }
}
