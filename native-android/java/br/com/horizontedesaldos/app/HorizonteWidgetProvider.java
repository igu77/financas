package br.com.horizontedesaldos.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Upgraded "Resumo rápido" AppWidgetProvider with One UI 8.5+ native vector rendering,
 * full resize responsiveness, privacy mode, and per-widget customization.
 * Zero rasterized Bitmaps.
 */
public class HorizonteWidgetProvider extends AppWidgetProvider {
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
            WidgetConfig.KIND_RESUMO,
            () -> updateAllWidgets(context)
        );
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, HorizonteWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(provider);
        if (ids != null) {
            for (int id : ids) {
                updateSingleWidget(context, manager, id);
            }
        }
    }

    public static void updateSingleWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        WidgetConfig cfg = WidgetConfig.load(context, appWidgetId, WidgetConfig.KIND_RESUMO);
        WidgetData data = WidgetData.load(context);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Map<SizeF, RemoteViews> viewsMap = new LinkedHashMap<>();
            viewsMap.put(new SizeF(140f, 56f), buildViews(context, appWidgetId, cfg, data, 210f, 70f, R.layout.widget_horizonte_compact));
            viewsMap.put(new SizeF(210f, 96f), buildViews(context, appWidgetId, cfg, data, 300f, 128f, R.layout.widget_horizonte_resumo));
            viewsMap.put(new SizeF(230f, 160f), buildViews(context, appWidgetId, cfg, data, 310f, 186f, R.layout.widget_horizonte_expanded));
            manager.updateAppWidget(appWidgetId, new RemoteViews(viewsMap));
        } else {
            Bundle opts = manager.getAppWidgetOptions(appWidgetId);
            float wDp = WidgetSizeHelper.getMinWidthDp(opts, 280f);
            float hDp = WidgetSizeHelper.getMinHeightDp(opts, 120f);
            int layoutId = hDp < 88f
                ? R.layout.widget_horizonte_compact
                : (hDp >= 164f ? R.layout.widget_horizonte_expanded : R.layout.widget_horizonte_resumo);
            manager.updateAppWidget(appWidgetId, buildViews(context, appWidgetId, cfg, data, wDp, hDp, layoutId));
        }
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
            WidgetThemeHelper.resolve(context, cfg, data, WidgetConfig.KIND_RESUMO, 14f);
        float textScale = cfg.getTextScaleMultiplier();

        RemoteViews views = new RemoteViews(context.getPackageName(), layoutId);

        // Native GPU vector card background + separate glass border overlay
        WidgetDrawables.applyCardBackground(
            views,
            R.id.widget_card,
            R.id.widget_border,
            cfg,
            palette,
            WidgetConfig.KIND_RESUMO,
            data.tierHoje
        );

        String balanceText = WidgetData.formatMoney(data.saldoHoje, true, cfg.privacyMode);
        String gastoText = WidgetData.formatMoney(data.diarioHojeGasto, true, cfg.privacyMode);
        String cotaText = WidgetData.formatMoney(data.diarioCotaDia, true, cfg.privacyMode);
        String fimMesText = WidgetData.formatMoney(data.saldoFimMes, true, cfg.privacyMode);
        String statusLabel = WidgetData.statusLabel(data.tierHoje);

        views.setTextViewText(R.id.widget_header_label, "Resumo rápido · Hoje");
        views.setTextColor(R.id.widget_header_label, palette.textSecondary);
        WidgetSizeHelper.applySafeTextSize(views, R.id.widget_header_label, Math.max(10f, 11.5f * textScale));

        views.setTextViewText(R.id.widget_balance_value, balanceText);
        views.setTextColor(R.id.widget_balance_value, palette.textPrimary);
        float baseHero = layoutId == R.layout.widget_horizonte_compact ? 21f : 27f;
        WidgetSizeHelper.applySafeTextSize(
            views,
            R.id.widget_balance_value,
            WidgetSizeHelper.fitCurrencySp(baseHero, balanceText, wDp - 80f, textScale)
        );

        if (layoutId != R.layout.widget_horizonte_compact) {
            StringBuilder line = new StringBuilder();
            if (cfg.resumoShowStatusText) {
                line.append("Status: ").append(statusLabel);
            }
            if (cfg.resumoShowDailyLine) {
                if (line.length() > 0) line.append(" · ");
                line.append("Diário ").append(gastoText).append(" / ").append(cotaText);
            }
            if (line.length() > 0) {
                views.setViewVisibility(R.id.widget_status_line, View.VISIBLE);
                views.setTextViewText(R.id.widget_status_line, line.toString());
                views.setTextColor(R.id.widget_status_line, palette.textSecondary);
            } else {
                views.setViewVisibility(R.id.widget_status_line, View.GONE);
            }
        }

        if (layoutId == R.layout.widget_horizonte_expanded) {
            String meta = "Fim do mês: " + fimMesText + "  ·  Atualizado às " + data.atualizadoEm;
            views.setTextViewText(R.id.widget_footer_meta, meta);
            views.setTextColor(R.id.widget_footer_meta, palette.textSecondary);
        }

        // Native oval circle quick-add "+" button
        if (cfg.resumoShowAddButton) {
            views.setViewVisibility(R.id.widget_add_button, View.VISIBLE);
            int orange = WidgetThemeHelper.parseHex(data.accentOrangeHex, WidgetThemeHelper.COLOR_BRAND_ORANGE);
            WidgetDrawables.applyCircleBackground(
                views,
                R.id.widget_add_button,
                orange,
                R.drawable.widget_add_btn_bg
            );
            views.setOnClickPendingIntent(
                R.id.widget_add_button,
                WidgetSizeHelper.createAppActionIntent(context, appWidgetId, 42, "lancar_principal", null)
            );
        } else {
            views.setViewVisibility(R.id.widget_add_button, View.GONE);
        }

        // Optional privacy eye button
        if (layoutId != R.layout.widget_horizonte_compact) {
            if (cfg.resumoShowPrivacyBtn) {
                views.setViewVisibility(R.id.widget_privacy_btn, View.VISIBLE);
                views.setImageViewResource(
                    R.id.widget_privacy_btn,
                    cfg.privacyMode ? R.drawable.ic_widget_eye_off : R.drawable.ic_widget_eye
                );
                WidgetDrawables.tintVectorIcon(views, R.id.widget_privacy_btn, palette.textSecondary);
                views.setOnClickPendingIntent(
                    R.id.widget_privacy_btn,
                    WidgetSizeHelper.createPrivacyToggleIntent(
                        context,
                        HorizonteWidgetProvider.class,
                        appWidgetId,
                        WidgetConfig.KIND_RESUMO
                    )
                );
            } else {
                views.setViewVisibility(R.id.widget_privacy_btn, View.GONE);
            }
        }

        // Body tap opens "hoje"
        views.setOnClickPendingIntent(
            R.id.widget_root,
            WidgetSizeHelper.createAppActionIntent(context, appWidgetId, 41, "hoje", null)
        );

        return views;
    }
}
