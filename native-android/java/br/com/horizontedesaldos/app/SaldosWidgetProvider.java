package br.com.horizontedesaldos.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * One UI 8.5+ "Saldos" AppWidgetProvider.
 * Displays stacked pill strips for today + upcoming days with traffic-light colors,
 * tabular numerals, automatic luminance contrast, and per-row ISO date navigation.
 */
public class SaldosWidgetProvider extends AppWidgetProvider {
    private static final int[] ROW_IDS = {
        R.id.saldo_row_0, R.id.saldo_row_1, R.id.saldo_row_2, R.id.saldo_row_3,
        R.id.saldo_row_4, R.id.saldo_row_5, R.id.saldo_row_6
    };
    private static final int[] BG_IDS = {
        R.id.saldo_bg_0, R.id.saldo_bg_1, R.id.saldo_bg_2, R.id.saldo_bg_3,
        R.id.saldo_bg_4, R.id.saldo_bg_5, R.id.saldo_bg_6
    };
    private static final int[] DATE_IDS = {
        R.id.saldo_date_0, R.id.saldo_date_1, R.id.saldo_date_2, R.id.saldo_date_3,
        R.id.saldo_date_4, R.id.saldo_date_5, R.id.saldo_date_6
    };
    private static final int[] VAL_IDS = {
        R.id.saldo_val_0, R.id.saldo_val_1, R.id.saldo_val_2, R.id.saldo_val_3,
        R.id.saldo_val_4, R.id.saldo_val_5, R.id.saldo_val_6
    };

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
    public void onReceive(Context context, android.content.Intent intent) {
        super.onReceive(context, intent);
        WidgetSizeHelper.handlePrivacyBroadcast(
            context,
            intent,
            WidgetConfig.KIND_SALDOS,
            () -> updateAllWidgets(context)
        );
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, SaldosWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(provider);
        if (ids != null) {
            for (int id : ids) {
                updateSingleWidget(context, manager, id);
            }
        }
    }

    public static void updateSingleWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        WidgetConfig cfg = WidgetConfig.load(context, appWidgetId, WidgetConfig.KIND_SALDOS);
        WidgetData data = WidgetData.load(context);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Map<SizeF, RemoteViews> viewsMap = new LinkedHashMap<>();
            viewsMap.put(new SizeF(140f, 56f), buildViews(context, appWidgetId, cfg, data, 260f, 68f, R.layout.widget_saldos_compact, 1));
            viewsMap.put(new SizeF(210f, 110f), buildViews(context, appWidgetId, cfg, data, 300f, 152f, R.layout.widget_saldos_medium, 3));
            viewsMap.put(new SizeF(230f, 180f), buildViews(context, appWidgetId, cfg, data, 300f, 224f, R.layout.widget_saldos_tall, 5));
            viewsMap.put(new SizeF(250f, 240f), buildViews(context, appWidgetId, cfg, data, 300f, 300f, R.layout.widget_saldos_full, 7));
            manager.updateAppWidget(appWidgetId, new RemoteViews(viewsMap));
        } else {
            Bundle opts = manager.getAppWidgetOptions(appWidgetId);
            float wDp = WidgetSizeHelper.getMinWidthDp(opts, 300f);
            float hDp = WidgetSizeHelper.getMinHeightDp(opts, 152f);
            int maxRows = pickMaxRows(hDp);
            int layoutId = pickLayout(maxRows);
            manager.updateAppWidget(
                appWidgetId,
                buildViews(context, appWidgetId, cfg, data, wDp, hDp, layoutId, maxRows)
            );
        }
    }

    private static int pickMaxRows(float hDp) {
        if (hDp < 92f) return 1;
        if (hDp < 176f) return 3;
        if (hDp < 240f) return 5;
        return 7;
    }

    private static int pickLayout(int maxRows) {
        if (maxRows <= 1) return R.layout.widget_saldos_compact;
        if (maxRows <= 3) return R.layout.widget_saldos_medium;
        if (maxRows <= 5) return R.layout.widget_saldos_tall;
        return R.layout.widget_saldos_full;
    }

    public static RemoteViews buildViews(
        Context context,
        int appWidgetId,
        WidgetConfig cfg,
        WidgetData data,
        float wDp,
        float hDp,
        int layoutId,
        int capacityRows
    ) {
        float paddingDp = 12f;
        WidgetThemeHelper.ResolvedPalette palette =
            WidgetThemeHelper.resolve(context, cfg, data, WidgetConfig.KIND_SALDOS, paddingDp);
        float textScale = cfg.getTextScaleMultiplier();

        RemoteViews views = new RemoteViews(context.getPackageName(), layoutId);

        Bitmap cardBmp = WidgetDrawables.roundedCard(
            wDp,
            hDp,
            palette.outerRadiusDp,
            palette.cardBg,
            palette.border,
            1f
        );
        views.setImageViewBitmap(R.id.saldos_bg, cardBmp);

        int desiredRows = cfg.saldosDaysCount > 0
            ? Math.min(capacityRows, cfg.saldosDaysCount)
            : capacityRows;
        int actualRows = Math.min(desiredRows, data.saldosProximos.size());

        boolean accentBarMode = WidgetConfig.ROW_STYLE_ACCENT_BAR.equals(cfg.saldosRowStyle);
        float stripH = capacityRows <= 1 ? 42f : (capacityRows <= 3 ? 38f : 34f);
        float stripW = Math.max(120f, wDp - (paddingDp * 2f));
        float stripRadius = Math.max(8f, Math.min(14f, palette.innerRadiusDp));

        for (int i = 0; i < capacityRows; i++) {
            if (i >= actualRows) {
                views.setViewVisibility(ROW_IDS[i], View.GONE);
                continue;
            }

            WidgetData.SaldoDay day = data.saldosProximos.get(i);
            views.setViewVisibility(ROW_IDS[i], View.VISIBLE);

            int tierBg = WidgetThemeHelper.resolveTierBg(day.statusKey, true);
            int rowFill = accentBarMode ? palette.innerBg : tierBg;
            Bitmap stripBmp = WidgetDrawables.pillStrip(
                stripW,
                stripH,
                stripRadius,
                rowFill,
                tierBg,
                accentBarMode
            );
            views.setImageViewBitmap(BG_IDS[i], stripBmp);

            String dateLabel = WidgetConfig.DATE_STYLE_DM.equals(cfg.saldosDateStyle)
                ? day.dataDM
                : day.labelCurta;
            String valLabel = WidgetData.formatMoney(day.saldo, cfg.saldosShowCurrency, cfg.privacyMode);

            int textColor = accentBarMode ? palette.textPrimary : WidgetThemeHelper.bestTextColor(tierBg);
            int valueColor = accentBarMode ? tierBg : textColor;

            views.setTextViewText(DATE_IDS[i], dateLabel);
            views.setTextColor(DATE_IDS[i], textColor);
            views.setTextViewText(VAL_IDS[i], valLabel);
            views.setTextColor(VAL_IDS[i], valueColor);

            float dateSp = Math.max(12f, 15f * textScale);
            float valSp = WidgetSizeHelper.fitCurrencySp(
                capacityRows <= 3 ? 16f : 14.5f,
                valLabel,
                stripW * 0.62f,
                textScale
            );
            WidgetSizeHelper.applySafeTextSize(views, DATE_IDS[i], dateSp);
            WidgetSizeHelper.applySafeTextSize(views, VAL_IDS[i], valSp);

            views.setOnClickPendingIntent(
                ROW_IDS[i],
                WidgetSizeHelper.createAppActionIntent(
                    context,
                    appWidgetId,
                    20 + i,
                    "hoje",
                    day.isoDate
                )
            );
        }

        // Optional privacy eye button (available on medium/tall/full layouts)
        if (layoutId != R.layout.widget_saldos_compact) {
            if (cfg.saldosShowPrivacyBtn) {
                views.setViewVisibility(R.id.saldos_privacy_btn, View.VISIBLE);
                views.setImageViewResource(
                    R.id.saldos_privacy_btn,
                    cfg.privacyMode ? R.drawable.ic_widget_eye_off : R.drawable.ic_widget_eye
                );
                views.setInt(R.id.saldos_privacy_btn, "setColorFilter", palette.textSecondary);
                views.setOnClickPendingIntent(
                    R.id.saldos_privacy_btn,
                    WidgetSizeHelper.createPrivacyToggleIntent(
                        context,
                        SaldosWidgetProvider.class,
                        appWidgetId,
                        WidgetConfig.KIND_SALDOS
                    )
                );
            } else {
                views.setViewVisibility(R.id.saldos_privacy_btn, View.GONE);
            }
        }

        return views;
    }
}
