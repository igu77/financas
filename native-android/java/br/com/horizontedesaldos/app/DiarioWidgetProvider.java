package br.com.horizontedesaldos.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * One UI 8.5+ "Diário" AppWidgetProvider.
 * Displays monthly daily average, forecast, and pill progress bar.
 * Adapts cleanly from 1x1/2x1 up to 4x3+ expanded stats.
 */
public class DiarioWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateSingleWidget(context, manager, id);
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(
        Context context,
        AppWidgetManager manager,
        int appWidgetId,
        Bundle newOptions
    ) {
        updateSingleWidget(context, manager, appWidgetId);
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        WidgetConfig.delete(context, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        WidgetSizeHelper.handlePrivacyBroadcast(
            context,
            intent,
            WidgetConfig.KIND_DIARIO,
            () -> updateAllWidgets(context)
        );
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, DiarioWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(provider);
        if (ids != null) {
            for (int id : ids) {
                updateSingleWidget(context, manager, id);
            }
        }
    }

    public static void updateSingleWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        WidgetConfig cfg = WidgetConfig.load(context, appWidgetId, WidgetConfig.KIND_DIARIO);
        WidgetData data = WidgetData.load(context);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Map<SizeF, RemoteViews> viewsMap = new LinkedHashMap<>();
            viewsMap.put(new SizeF(110f, 56f), buildViews(context, appWidgetId, cfg, data, 130f, 70f, R.layout.widget_diario_compact));
            viewsMap.put(new SizeF(140f, 110f), buildViews(context, appWidgetId, cfg, data, 160f, 150f, R.layout.widget_diario_square));
            viewsMap.put(new SizeF(230f, 56f), buildViews(context, appWidgetId, cfg, data, 280f, 76f, R.layout.widget_diario_wide));
            viewsMap.put(new SizeF(230f, 120f), buildViews(context, appWidgetId, cfg, data, 300f, 160f, R.layout.widget_diario_expanded));
            manager.updateAppWidget(appWidgetId, new RemoteViews(viewsMap));
        } else {
            Bundle opts = manager.getAppWidgetOptions(appWidgetId);
            float wDp = WidgetSizeHelper.getMinWidthDp(opts, 160f);
            float hDp = WidgetSizeHelper.getMinHeightDp(opts, 150f);
            int layoutId = pickLayout(wDp, hDp);
            manager.updateAppWidget(appWidgetId, buildViews(context, appWidgetId, cfg, data, wDp, hDp, layoutId));
        }
    }

    private static int pickLayout(float wDp, float hDp) {
        if (hDp < 95f) {
            return wDp >= 210f ? R.layout.widget_diario_wide : R.layout.widget_diario_compact;
        }
        return wDp >= 220f ? R.layout.widget_diario_expanded : R.layout.widget_diario_square;
    }

    public static RemoteViews buildViews(
        Context context,
        int appWidgetId,
        WidgetConfig cfg,
        WidgetData data,
        float wDp,
        float hDp,
        int layoutId
    ) {
        WidgetThemeHelper.ResolvedPalette palette =
            WidgetThemeHelper.resolve(context, cfg, data, WidgetConfig.KIND_DIARIO, 12f);
        float textScale = cfg.getTextScaleMultiplier();

        RemoteViews views = new RemoteViews(context.getPackageName(), layoutId);

        // Rounded card background with optional glass border and exact opacity
        Bitmap cardBmp = WidgetDrawables.roundedCard(
            wDp,
            hDp,
            palette.outerRadiusDp,
            palette.cardBg,
            palette.border,
            1f
        );
        views.setImageViewBitmap(R.id.diario_bg, cardBmp);

        // Texts
        String heroText = WidgetData.formatMoney(data.diarioMedio, cfg.diarioShowCurrency, cfg.privacyMode);
        String forecastText = WidgetData.formatMoney(data.diarioPrevisto, true, cfg.privacyMode);

        views.setTextViewText(R.id.diario_label, "diário médio");
        views.setTextColor(R.id.diario_label, palette.textSecondary);
        WidgetSizeHelper.applySafeTextSize(views, R.id.diario_label, Math.max(10f, 12f * textScale));

        views.setTextViewText(R.id.diario_value, heroText);
        views.setTextColor(R.id.diario_value, palette.textPrimary);

        float baseHeroSp = layoutId == R.layout.widget_diario_compact ? 22f
            : (layoutId == R.layout.widget_diario_wide ? 26f : 31f);
        float availW = layoutId == R.layout.widget_diario_wide ? (wDp * 0.48f) : (wDp - 32f);
        WidgetSizeHelper.applySafeTextSize(
            views,
            R.id.diario_value,
            WidgetSizeHelper.fitCurrencySp(baseHeroSp, heroText, availW, textScale)
        );

        // Forecast line ("D R$ 150,00")
        if (layoutId != R.layout.widget_diario_compact) {
            views.setViewVisibility(R.id.diario_forecast_row, cfg.diarioShowForecast ? View.VISIBLE : View.GONE);
            views.setTextViewText(R.id.diario_forecast_text, forecastText);
            views.setTextColor(R.id.diario_forecast_text, palette.textSecondary);
            views.setInt(R.id.diario_forecast_icon, "setColorFilter", palette.textSecondary);
            WidgetSizeHelper.applySafeTextSize(views, R.id.diario_forecast_text, Math.max(11f, 14f * textScale));
        }

        // Full-pill progress bar
        if (cfg.diarioShowProgress) {
            views.setViewVisibility(R.id.diario_progress_img, View.VISIBLE);
            float ratio = data.diarioPrevisto > 0
                ? (float) (data.diarioMedio / data.diarioPrevisto)
                : (data.diarioMedio > 0 ? 1f : 0f);
            float barW = layoutId == R.layout.widget_diario_wide ? (wDp * 0.42f) : (wDp - 32f);
            float barH = layoutId == R.layout.widget_diario_compact ? 8f : 12f;
            Bitmap barBmp = WidgetDrawables.pillProgress(
                barW,
                barH,
                ratio,
                palette.progressTrack,
                palette.progressFill
            );
            views.setImageViewBitmap(R.id.diario_progress_img, barBmp);
        } else {
            views.setViewVisibility(R.id.diario_progress_img, View.GONE);
        }

        // Expanded stats (3x2 / 4x2 / 4x3+)
        if (layoutId == R.layout.widget_diario_expanded) {
            if (cfg.diarioShowExpandedStats) {
                views.setViewVisibility(R.id.diario_stats_row, View.VISIBLE);
                String pctStr = cfg.privacyMode ? "••%" : (data.diarioProgressoPct + "% do previsto");
                String restStr = "Resta " + WidgetData.formatMoney(data.diarioRestanteMes, true, cfg.privacyMode);
                String diasStr = data.diarioDiasRestantes + (data.diarioDiasRestantes == 1 ? " dia rest." : " dias rest.");

                views.setTextViewText(R.id.diario_chip_pct, pctStr);
                views.setTextColor(R.id.diario_chip_pct, palette.textPrimary);
                views.setTextViewText(R.id.diario_chip_restante, restStr);
                views.setTextColor(R.id.diario_chip_restante, palette.textSecondary);
                views.setTextViewText(R.id.diario_chip_dias, diasStr);
                views.setTextColor(R.id.diario_chip_dias, palette.textSecondary);
            } else {
                views.setViewVisibility(R.id.diario_stats_row, View.GONE);
            }
        }

        // Optional privacy eye toggle button
        if (layoutId == R.layout.widget_diario_square || layoutId == R.layout.widget_diario_expanded) {
            if (cfg.diarioShowPrivacyBtn) {
                views.setViewVisibility(R.id.diario_privacy_btn, View.VISIBLE);
                views.setImageViewResource(
                    R.id.diario_privacy_btn,
                    cfg.privacyMode ? R.drawable.ic_widget_eye_off : R.drawable.ic_widget_eye
                );
                views.setInt(R.id.diario_privacy_btn, "setColorFilter", palette.textSecondary);
                views.setOnClickPendingIntent(
                    R.id.diario_privacy_btn,
                    WidgetSizeHelper.createPrivacyToggleIntent(
                        context,
                        DiarioWidgetProvider.class,
                        appWidgetId,
                        WidgetConfig.KIND_DIARIO
                    )
                );
            } else {
                views.setViewVisibility(R.id.diario_privacy_btn, View.GONE);
            }
        }

        // Tap anywhere on widget body opens app directly on "diario"
        views.setOnClickPendingIntent(
            R.id.diario_root,
            WidgetSizeHelper.createAppActionIntent(context, appWidgetId, 1, "diario", null)
        );

        return views;
    }
}
