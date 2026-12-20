package br.com.horizontedesaldos.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * One UI 8.5+ "Atalhos" AppWidgetProvider.
 * Displays 6 quick-launch movement buttons matching the real app's entry types.
 * Adapts cleanly from 1x1/2x1 up to 4x1 row, 2x3, 3x2 grid, and 4x3+ labeled grid.
 */
public class AtalhosWidgetProvider extends AppWidgetProvider {
    private static final class ShortcutSpec {
        final String key;
        final String action;
        final int slot;
        final int cellId;
        final int bgId;
        final int iconId;
        final int labelId;
        final int iconRes;
        final boolean isCenterAccent;

        ShortcutSpec(
            String key,
            String action,
            int slot,
            int cellId,
            int bgId,
            int iconId,
            int labelId,
            int iconRes,
            boolean isCenterAccent
        ) {
            this.key = key;
            this.action = action;
            this.slot = slot;
            this.cellId = cellId;
            this.bgId = bgId;
            this.iconId = iconId;
            this.labelId = labelId;
            this.iconRes = iconRes;
            this.isCenterAccent = isCenterAccent;
        }
    }

    private static final ShortcutSpec[] SPECS = new ShortcutSpec[] {
        new ShortcutSpec(WidgetConfig.BTN_ENTRADA, "lancar_entrada", 11, R.id.atalho_cell_entrada, R.id.atalho_bg_entrada, R.id.atalho_icon_entrada, R.id.atalho_label_entrada, R.drawable.ic_badge_entrada, false),
        new ShortcutSpec(WidgetConfig.BTN_SAIDA, "lancar_saida", 12, R.id.atalho_cell_saida, R.id.atalho_bg_saida, R.id.atalho_icon_saida, R.id.atalho_label_saida, R.drawable.ic_badge_saida, false),
        new ShortcutSpec(WidgetConfig.BTN_DIARIO, "lancar_diario", 13, R.id.atalho_cell_diario, R.id.atalho_bg_diario, R.id.atalho_icon_diario, R.id.atalho_label_diario, R.drawable.ic_badge_diario, false),
        new ShortcutSpec(WidgetConfig.BTN_EXTRA, "lancar_extra", 14, R.id.atalho_cell_extra, R.id.atalho_bg_extra, R.id.atalho_icon_extra, R.id.atalho_label_extra, R.drawable.ic_badge_extra, false),
        new ShortcutSpec(WidgetConfig.BTN_PRINCIPAL, "lancar_principal", 15, R.id.atalho_cell_principal, R.id.atalho_bg_principal, R.id.atalho_icon_principal, R.id.atalho_label_principal, R.drawable.ic_badge_wallet_dark, true),
        new ShortcutSpec(WidgetConfig.BTN_CARTAO, "lancar_cartao", 16, R.id.atalho_cell_cartao, R.id.atalho_bg_cartao, R.id.atalho_icon_cartao, R.id.atalho_label_cartao, R.drawable.ic_badge_cartao, false),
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

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, AtalhosWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(provider);
        if (ids != null) {
            for (int id : ids) {
                updateSingleWidget(context, manager, id);
            }
        }
    }

    public static void updateSingleWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        WidgetConfig cfg = WidgetConfig.load(context, appWidgetId, WidgetConfig.KIND_ATALHOS);
        WidgetData data = WidgetData.load(context);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Map<SizeF, RemoteViews> viewsMap = new LinkedHashMap<>();
            viewsMap.put(new SizeF(110f, 56f), buildViews(context, appWidgetId, cfg, data, 130f, 68f, R.layout.widget_atalhos_compact));
            viewsMap.put(new SizeF(230f, 56f), buildViews(context, appWidgetId, cfg, data, 320f, 68f, R.layout.widget_atalhos_row));
            viewsMap.put(new SizeF(140f, 120f), buildViews(context, appWidgetId, cfg, data, 160f, 190f, R.layout.widget_atalhos_2col));
            viewsMap.put(new SizeF(220f, 110f), buildViews(context, appWidgetId, cfg, data, 300f, 148f, R.layout.widget_atalhos_grid));
            viewsMap.put(new SizeF(250f, 180f), buildViews(context, appWidgetId, cfg, data, 310f, 220f, R.layout.widget_atalhos_expanded));
            manager.updateAppWidget(appWidgetId, new RemoteViews(viewsMap));
        } else {
            Bundle opts = manager.getAppWidgetOptions(appWidgetId);
            float wDp = WidgetSizeHelper.getMinWidthDp(opts, 300f);
            float hDp = WidgetSizeHelper.getMinHeightDp(opts, 148f);
            int layoutId = pickLayout(wDp, hDp, cfg.atalhosShowLabels);
            manager.updateAppWidget(appWidgetId, buildViews(context, appWidgetId, cfg, data, wDp, hDp, layoutId));
        }
    }

    private static int pickLayout(float wDp, float hDp, boolean showLabels) {
        if (hDp < 92f) {
            return wDp >= 210f ? R.layout.widget_atalhos_row : R.layout.widget_atalhos_compact;
        }
        if (wDp < 200f) {
            return R.layout.widget_atalhos_2col;
        }
        if (showLabels || hDp >= 180f) {
            return R.layout.widget_atalhos_expanded;
        }
        return R.layout.widget_atalhos_grid;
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
        float paddingDp = 12f;
        WidgetThemeHelper.ResolvedPalette palette =
            WidgetThemeHelper.resolve(context, cfg, data, WidgetConfig.KIND_ATALHOS, paddingDp);

        RemoteViews views = new RemoteViews(context.getPackageName(), layoutId);

        // Outer One UI card
        Bitmap outerBmp = WidgetDrawables.roundedCard(
            wDp,
            hDp,
            palette.outerRadiusDp,
            palette.cardBg,
            palette.border,
            1f
        );
        views.setImageViewBitmap(R.id.atalhos_bg, outerBmp);

        // Shared bitmaps for minimal Binder memory usage (1 dark btn + 1 orange center btn)
        float btnW = layoutId == R.layout.widget_atalhos_row ? 48f : (layoutId == R.layout.widget_atalhos_2col ? 68f : 92f);
        float btnH = layoutId == R.layout.widget_atalhos_row ? 46f : (layoutId == R.layout.widget_atalhos_expanded ? 74f : 58f);
        int innerBorder = cfg.glassBorder
            ? (palette.isLightSurface ? Color.parseColor("#14000000") : Color.parseColor("#18FFFFFF"))
            : Color.TRANSPARENT;

        Bitmap normalBtnBmp = WidgetDrawables.roundedCard(
            btnW,
            btnH,
            palette.innerRadiusDp,
            palette.innerBg,
            innerBorder,
            0.75f
        );

        int orangeFill = WidgetThemeHelper.parseHex(data.accentOrangeHex, WidgetThemeHelper.COLOR_BRAND_ORANGE);
        Bitmap centerBtnBmp = cfg.atalhosOrangeCenter
            ? WidgetDrawables.roundedCard(btnW, btnH, palette.innerRadiusDp, orangeFill, Color.TRANSPARENT, 0f)
            : normalBtnBmp;

        boolean isCompact = layoutId == R.layout.widget_atalhos_compact;
        boolean hasLabels = layoutId == R.layout.widget_atalhos_expanded;

        for (ShortcutSpec spec : SPECS) {
            if (isCompact && !WidgetConfig.BTN_ENTRADA.equals(spec.key) && !WidgetConfig.BTN_PRINCIPAL.equals(spec.key)) {
                continue;
            }

            boolean enabled = cfg.isButtonEnabled(spec.key);
            if (!isCompact && !enabled) {
                views.setViewVisibility(spec.cellId, View.GONE);
                continue;
            }

            views.setViewVisibility(spec.cellId, View.VISIBLE);
            views.setImageViewBitmap(spec.bgId, spec.isCenterAccent ? centerBtnBmp : normalBtnBmp);

            if (spec.isCenterAccent) {
                views.setImageViewResource(
                    spec.iconId,
                    cfg.atalhosOrangeCenter ? R.drawable.ic_badge_wallet_dark : R.drawable.ic_badge_wallet_orange
                );
            } else {
                views.setImageViewResource(spec.iconId, spec.iconRes);
            }

            if (hasLabels) {
                if (cfg.atalhosShowLabels || hDp >= 180f) {
                    views.setViewVisibility(spec.labelId, View.VISIBLE);
                    int labelColor = (spec.isCenterAccent && cfg.atalhosOrangeCenter)
                        ? Color.parseColor("#18131A")
                        : palette.textSecondary;
                    views.setTextColor(spec.labelId, labelColor);
                } else {
                    views.setViewVisibility(spec.labelId, View.GONE);
                }
            }

            views.setOnClickPendingIntent(
                spec.cellId,
                WidgetSizeHelper.createAppActionIntent(context, appWidgetId, spec.slot, spec.action, null)
            );
        }

        return views;
    }
}
