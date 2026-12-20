package br.com.horizontedesaldos.app;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;

/**
 * Resolves One UI 8.5+ colors, concentric radii, glass borders, opacity,
 * and automatic WCAG luminance-based text contrast for all 4 widgets.
 */
public final class WidgetThemeHelper {
    private WidgetThemeHelper() {}

    // One UI 8.5 reference palette
    public static final int COLOR_ONEUI_DARK_BG = Color.parseColor("#25282E");
    public static final int COLOR_ONEUI_DARK_BTN = Color.parseColor("#181A1F");
    public static final int COLOR_ONEUI_LIGHT_BG = Color.parseColor("#F4F5F8");
    public static final int COLOR_ONEUI_LIGHT_BTN = Color.parseColor("#FFFFFF");
    public static final int COLOR_VIBRANT_PINK = Color.parseColor("#F04D9D");
    public static final int COLOR_BRAND_ORANGE = Color.parseColor("#FF5F1F");
    public static final int COLOR_ACCENT_GREEN = Color.parseColor("#2D9B4E");
    public static final int COLOR_ACCENT_PURPLE = Color.parseColor("#7C3AED");
    public static final int COLOR_ACCENT_BLUE = Color.parseColor("#2563EB");
    public static final int COLOR_ACCENT_NEUTRAL = Color.parseColor("#374151");

    public static final int COLOR_GLASS_BORDER_DARK = Color.parseColor("#29FFFFFF");
    public static final int COLOR_GLASS_BORDER_LIGHT = Color.parseColor("#1F000000");

    public static final class ResolvedPalette {
        public final int cardBg;
        public final int innerBg;
        public final int border;
        public final int textPrimary;
        public final int textSecondary;
        public final int accent;
        public final int progressTrack;
        public final int progressFill;
        public final boolean isLightSurface;
        public final float outerRadiusDp;
        public final float innerRadiusDp;

        public ResolvedPalette(
            int cardBg,
            int innerBg,
            int border,
            int textPrimary,
            int textSecondary,
            int accent,
            int progressTrack,
            int progressFill,
            boolean isLightSurface,
            float outerRadiusDp,
            float innerRadiusDp
        ) {
            this.cardBg = cardBg;
            this.innerBg = innerBg;
            this.border = border;
            this.textPrimary = textPrimary;
            this.textSecondary = textSecondary;
            this.accent = accent;
            this.progressTrack = progressTrack;
            this.progressFill = progressFill;
            this.isLightSurface = isLightSurface;
            this.outerRadiusDp = outerRadiusDp;
            this.innerRadiusDp = innerRadiusDp;
        }
    }

    public static boolean isSystemDark(Context context) {
        if (context == null) return true;
        int mode = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    public static ResolvedPalette resolve(
        Context context,
        WidgetConfig cfg,
        WidgetData data,
        String kind,
        float paddingDp
    ) {
        String mode = cfg.themeMode != null ? cfg.themeMode : WidgetConfig.THEME_DEFAULT;
        boolean sysDark = isSystemDark(context);

        int baseCardBg;
        int baseInnerBg;
        boolean lightSurface;
        int effectiveOpacity = cfg.opacityPct;

        int accentColor = resolveAccentColor(cfg, data, kind);

        switch (mode) {
            case WidgetConfig.THEME_VIBRANT:
                baseCardBg = accentColor;
                baseInnerBg = blendWithBlack(accentColor, 0.20f);
                lightSurface = luminance(baseCardBg) > 0.56;
                break;
            case WidgetConfig.THEME_GLASS:
                if (sysDark || !WidgetConfig.KIND_DIARIO.equals(kind)) {
                    baseCardBg = Color.parseColor("#1E2128");
                    baseInnerBg = Color.parseColor("#33FFFFFF");
                    lightSurface = false;
                } else {
                    baseCardBg = Color.parseColor("#F5F6FA");
                    baseInnerBg = Color.parseColor("#24000000");
                    lightSurface = true;
                }
                effectiveOpacity = Math.min(effectiveOpacity, 74);
                break;
            case WidgetConfig.THEME_LIGHT:
                baseCardBg = COLOR_ONEUI_LIGHT_BG;
                baseInnerBg = COLOR_ONEUI_LIGHT_BTN;
                lightSurface = true;
                break;
            case WidgetConfig.THEME_SYSTEM:
                if (sysDark) {
                    baseCardBg = COLOR_ONEUI_DARK_BG;
                    baseInnerBg = COLOR_ONEUI_DARK_BTN;
                    lightSurface = false;
                } else {
                    baseCardBg = COLOR_ONEUI_LIGHT_BG;
                    baseInnerBg = COLOR_ONEUI_LIGHT_BTN;
                    lightSurface = true;
                }
                break;
            case WidgetConfig.THEME_DARK:
                baseCardBg = COLOR_ONEUI_DARK_BG;
                baseInnerBg = COLOR_ONEUI_DARK_BTN;
                lightSurface = false;
                break;
            default:
                // Per-widget defaults matching the reference One UI 8.5 screenshot
                if (WidgetConfig.KIND_DIARIO.equals(kind)) {
                    baseCardBg = cfg.diarioUseTierColor
                        ? resolveTierBg(data.tierHoje, true)
                        : accentColor;
                    baseInnerBg = blendWithBlack(baseCardBg, 0.24f);
                    lightSurface = luminance(baseCardBg) > 0.56;
                } else if (WidgetConfig.KIND_RESUMO.equals(kind)) {
                    baseCardBg = resolveTierBg(data.tierHoje, true);
                    baseInnerBg = blendWithBlack(baseCardBg, 0.20f);
                    lightSurface = luminance(baseCardBg) > 0.56;
                } else {
                    baseCardBg = COLOR_ONEUI_DARK_BG;
                    baseInnerBg = COLOR_ONEUI_DARK_BTN;
                    lightSurface = false;
                }
                break;
        }

        // If Diário explicitly chose dynamic tier color, override vibrant/default bg
        if (WidgetConfig.KIND_DIARIO.equals(kind) && cfg.diarioUseTierColor
            && (WidgetConfig.THEME_VIBRANT.equals(mode) || WidgetConfig.THEME_DEFAULT.equals(mode))) {
            baseCardBg = resolveTierBg(data.tierHoje, true);
            baseInnerBg = blendWithBlack(baseCardBg, 0.22f);
            lightSurface = luminance(baseCardBg) > 0.56;
        }

        int cardBg = applyOpacity(baseCardBg, effectiveOpacity);
        int innerBg = WidgetConfig.THEME_GLASS.equals(mode)
            ? applyOpacity(baseInnerBg, Math.max(25, Math.min(85, effectiveOpacity)))
            : baseInnerBg;

        int border = cfg.glassBorder
            ? (lightSurface ? COLOR_GLASS_BORDER_LIGHT : COLOR_GLASS_BORDER_DARK)
            : Color.TRANSPARENT;

        int textPrimary;
        int textSecondary;
        int progressTrack;
        int progressFill;

        if (WidgetConfig.KIND_DIARIO.equals(kind)
            && (WidgetConfig.THEME_VIBRANT.equals(mode) || WidgetConfig.THEME_DEFAULT.equals(mode))
            && !cfg.diarioUseTierColor
            && isCloseToPink(baseCardBg)) {
            // Exact high-contrast reference look on vibrant pink Diário card
            textPrimary = Color.parseColor("#18131A");
            textSecondary = Color.parseColor("#3B1C2D");
            progressTrack = applyOpacity(Color.parseColor("#1A131A"), 20);
            progressFill = Color.parseColor("#1A181D");
        } else if (lightSurface) {
            textPrimary = Color.parseColor("#16181D");
            textSecondary = Color.parseColor("#4B515C");
            progressTrack = applyOpacity(Color.parseColor("#000000"), 14);
            progressFill = accentColor;
        } else {
            textPrimary = bestTextColor(baseCardBg);
            textSecondary = applyOpacity(textPrimary, 76);
            progressTrack = applyOpacity(Color.parseColor("#FFFFFF"), 18);
            progressFill = (luminance(accentColor) < 0.20)
                ? Color.parseColor("#FF7A45")
                : accentColor;
        }

        float outerRadiusDp = cfg.getCornerRadiusDp();
        float innerRadiusDp = Math.max(8f, outerRadiusDp - paddingDp);

        return new ResolvedPalette(
            cardBg,
            innerBg,
            border,
            textPrimary,
            textSecondary,
            accentColor,
            progressTrack,
            progressFill,
            lightSurface,
            outerRadiusDp,
            innerRadiusDp
        );
    }

    public static int resolveAccentColor(WidgetConfig cfg, WidgetData data, String kind) {
        String accent = cfg.accent != null ? cfg.accent : WidgetConfig.ACCENT_DEFAULT;
        if (WidgetConfig.ACCENT_PINK.equals(accent)) return COLOR_VIBRANT_PINK;
        if (WidgetConfig.ACCENT_ORANGE.equals(accent)) return parseHex(data.accentOrangeHex, COLOR_BRAND_ORANGE);
        if (WidgetConfig.ACCENT_GREEN.equals(accent)) return COLOR_ACCENT_GREEN;
        if (WidgetConfig.ACCENT_PURPLE.equals(accent)) return COLOR_ACCENT_PURPLE;
        if (WidgetConfig.ACCENT_BLUE.equals(accent)) return COLOR_ACCENT_BLUE;
        if (WidgetConfig.ACCENT_NEUTRAL.equals(accent)) return COLOR_ACCENT_NEUTRAL;
        if (WidgetConfig.ACCENT_TIER.equals(accent)) return resolveTierBg(data.tierHoje, true);

        if (WidgetConfig.KIND_DIARIO.equals(kind)) {
            return COLOR_VIBRANT_PINK;
        }
        return parseHex(data.accentOrangeHex, COLOR_BRAND_ORANGE);
    }

    /** Vivid One UI 8.5 traffic-light strip colors matching the reference screenshot */
    public static int resolveTierBg(String statusKeyOrTier, boolean vividOneUi) {
        String key = WidgetData.mapTierToStatusKey(statusKeyOrTier);
        if (vividOneUi) {
            switch (key) {
                case "vermelho_forte":
                    return Color.parseColor("#8D1E1D");
                case "vermelho":
                    return Color.parseColor("#9C5057");
                case "verde":
                    return Color.parseColor("#3B7F27");
                case "verde_forte":
                    return Color.parseColor("#236B2C");
                default:
                    return Color.parseColor("#8F691A");
            }
        }
        switch (key) {
            case "vermelho_forte":
                return Color.parseColor("#7F292F");
            case "vermelho":
                return Color.parseColor("#542327");
            case "verde":
                return Color.parseColor("#184E34");
            case "verde_forte":
                return Color.parseColor("#23531D");
            default:
                return Color.parseColor("#524118");
        }
    }

    /** Automatic luminance-based text color ensuring crisp legibility */
    public static int bestTextColor(int backgroundColor) {
        return luminance(backgroundColor) > 0.56
            ? Color.parseColor("#16181D")
            : Color.parseColor("#FFFFFF");
    }

    public static double luminance(int color) {
        double r = linearize(Color.red(color) / 255.0);
        double g = linearize(Color.green(color) / 255.0);
        double b = linearize(Color.blue(color) / 255.0);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    private static double linearize(double channel) {
        return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
    }

    public static int applyOpacity(int color, int opacityPct) {
        int clamped = Math.max(0, Math.min(100, opacityPct));
        int alpha = Math.round((clamped / 100f) * 255f);
        return Color.argb(alpha, Color.red(color), Color.green(color), Color.blue(color));
    }

    public static int blendWithBlack(int color, float amount) {
        float inv = Math.max(0f, Math.min(1f, 1f - amount));
        int r = Math.round(Color.red(color) * inv);
        int g = Math.round(Color.green(color) * inv);
        int b = Math.round(Color.blue(color) * inv);
        return Color.argb(Color.alpha(color), r, g, b);
    }

    public static int parseHex(String hex, int fallback) {
        if (hex == null || hex.trim().isEmpty()) return fallback;
        try {
            return Color.parseColor(hex.trim());
        } catch (Exception ignored) {
            return fallback;
        }
    }

    private static boolean isCloseToPink(int color) {
        return Color.red(color) > 200 && Color.green(color) < 120 && Color.blue(color) > 120;
    }
}
