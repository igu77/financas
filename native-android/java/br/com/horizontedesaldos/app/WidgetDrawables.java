package br.com.horizontedesaldos.app;

import android.content.res.ColorStateList;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;

/**
 * Lightweight native XML drawable and tint helper for all 4 Horizonte widgets.
 * Renders 100% vector shapes, borders, icons, and progress bars via GPU with zero Bitmaps.
 */
public final class WidgetDrawables {
    private WidgetDrawables() {}

    public static int cardBgDrawableForCorner(String cornerStyle) {
        if (WidgetConfig.CORNER_COMPACT.equals(cornerStyle)) return R.drawable.bg_card_r12;
        if (WidgetConfig.CORNER_SOFT.equals(cornerStyle)) return R.drawable.bg_card_r18;
        return R.drawable.bg_card_r26;
    }

    public static int innerBgDrawableForCorner(String cornerStyle) {
        if (WidgetConfig.CORNER_COMPACT.equals(cornerStyle)) return R.drawable.bg_inner_r8;
        if (WidgetConfig.CORNER_SOFT.equals(cornerStyle)) return R.drawable.bg_inner_r12;
        return R.drawable.bg_inner_r16;
    }

    public static int borderDrawableForCorner(String cornerStyle) {
        if (WidgetConfig.CORNER_COMPACT.equals(cornerStyle)) return R.drawable.border_card_r12;
        if (WidgetConfig.CORNER_SOFT.equals(cornerStyle)) return R.drawable.border_card_r18;
        return R.drawable.border_card_r26;
    }

    /**
     * Applies native rounded card background (preserving exact RGB + alpha via src_in on API 31+)
     * and separate glass border overlay so background tint never washes out the stroke.
     */
    public static void applyCardBackground(
        RemoteViews views,
        int cardViewId,
        int borderViewId,
        WidgetConfig cfg,
        WidgetThemeHelper.ResolvedPalette palette,
        String kind,
        String tierKey
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setInt(cardViewId, "setBackgroundResource", cardBgDrawableForCorner(cfg.cornerStyle));
            views.setColorStateList(
                cardViewId,
                "setBackgroundTintList",
                ColorStateList.valueOf(palette.cardBg)
            );
            if (cfg.glassBorder && Color.alpha(palette.border) > 0) {
                views.setViewVisibility(borderViewId, View.VISIBLE);
                views.setInt(borderViewId, "setBackgroundResource", borderDrawableForCorner(cfg.cornerStyle));
                views.setColorStateList(
                    borderViewId,
                    "setBackgroundTintList",
                    ColorStateList.valueOf(palette.border)
                );
            } else {
                views.setViewVisibility(borderViewId, View.GONE);
            }
        } else {
            views.setInt(
                cardViewId,
                "setBackgroundResource",
                fallbackCardDrawable(cfg, palette, kind, tierKey)
            );
            if (cfg.glassBorder) {
                views.setViewVisibility(borderViewId, View.VISIBLE);
                views.setInt(borderViewId, "setBackgroundResource", R.drawable.border_fallback_glass_r26);
            } else {
                views.setViewVisibility(borderViewId, View.GONE);
            }
        }
    }

    /**
     * Applies concentric inner rounded rectangle background (buttons, Saldos strips).
     */
    public static void applyInnerBackground(
        RemoteViews views,
        int viewId,
        String cornerStyle,
        int colorWithAlpha,
        int fallbackResId
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setInt(viewId, "setBackgroundResource", innerBgDrawableForCorner(cornerStyle));
            views.setColorStateList(
                viewId,
                "setBackgroundTintList",
                ColorStateList.valueOf(colorWithAlpha)
            );
        } else {
            views.setInt(viewId, "setBackgroundResource", fallbackResId);
        }
    }

    /**
     * Applies full-pill rounded background (e.g., Saldos left accent bar).
     */
    public static void applyPillBackground(
        RemoteViews views,
        int viewId,
        int colorWithAlpha,
        int fallbackResId
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setInt(viewId, "setBackgroundResource", R.drawable.bg_pill);
            views.setColorStateList(
                viewId,
                "setBackgroundTintList",
                ColorStateList.valueOf(colorWithAlpha)
            );
        } else {
            views.setInt(viewId, "setBackgroundResource", fallbackResId);
        }
    }

    /**
     * Applies native oval circle background (e.g., Resumo rápido quick-add "+" button).
     */
    public static void applyCircleBackground(
        RemoteViews views,
        int viewId,
        int colorWithAlpha,
        int fallbackResId
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setInt(viewId, "setBackgroundResource", R.drawable.bg_circle);
            views.setColorStateList(
                viewId,
                "setBackgroundTintList",
                ColorStateList.valueOf(colorWithAlpha)
            );
        } else {
            views.setInt(viewId, "setBackgroundResource", fallbackResId);
        }
    }

    /**
     * Tints a vector ImageView preserving alpha channel via setImageTintList (src_in) on API 31+.
     */
    public static void tintVectorIcon(RemoteViews views, int imageViewId, int colorWithAlpha) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setColorStateList(
                imageViewId,
                "setImageTintList",
                ColorStateList.valueOf(colorWithAlpha)
            );
        } else {
            int opaque = Color.rgb(
                Color.red(colorWithAlpha),
                Color.green(colorWithAlpha),
                Color.blue(colorWithAlpha)
            );
            views.setInt(imageViewId, "setColorFilter", opaque);
        }
    }

    /**
     * Updates native vector ProgressBar value and track/fill tints on API 31+.
     */
    public static void applyProgressBar(
        RemoteViews views,
        int progressBarId,
        int progressPct,
        int trackColor,
        int fillColor
    ) {
        int clamped = Math.max(0, Math.min(100, progressPct));
        views.setProgressBar(progressBarId, 100, clamped, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setColorStateList(
                progressBarId,
                "setProgressBackgroundTintList",
                ColorStateList.valueOf(trackColor)
            );
            views.setColorStateList(
                progressBarId,
                "setProgressTintList",
                ColorStateList.valueOf(fillColor)
            );
        }
    }

    public static int fallbackTierDrawable(String statusKeyOrTier) {
        String key = WidgetData.mapTierToStatusKey(statusKeyOrTier);
        switch (key) {
            case "vermelho_forte":
                return R.drawable.bg_fallback_tier_danger_deep;
            case "vermelho":
                return R.drawable.bg_fallback_tier_danger;
            case "verde":
                return R.drawable.bg_fallback_tier_green;
            case "verde_forte":
                return R.drawable.bg_fallback_tier_green_deep;
            default:
                return R.drawable.bg_fallback_tier_amber;
        }
    }

    private static int fallbackCardDrawable(
        WidgetConfig cfg,
        WidgetThemeHelper.ResolvedPalette palette,
        String kind,
        String tierKey
    ) {
        if (palette.isLightSurface) {
            return R.drawable.bg_fallback_light_r26;
        }
        if (WidgetConfig.KIND_DIARIO.equals(kind)
            && (WidgetConfig.THEME_VIBRANT.equals(cfg.themeMode) || WidgetConfig.THEME_DEFAULT.equals(cfg.themeMode))) {
            return cfg.diarioUseTierColor ? fallbackTierDrawable(tierKey) : R.drawable.bg_fallback_pink_r26;
        }
        if (WidgetConfig.KIND_RESUMO.equals(kind) && WidgetConfig.THEME_DEFAULT.equals(cfg.themeMode)) {
            return fallbackTierDrawable(tierKey);
        }
        return R.drawable.bg_fallback_dark_r26;
    }
}
