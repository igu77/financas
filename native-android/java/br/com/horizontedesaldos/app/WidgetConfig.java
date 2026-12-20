package br.com.horizontedesaldos.app;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Per-appWidgetId customization settings stored in SharedPreferences("HorizonteWidgetConfig").
 * Pure Java, zero external dependencies.
 */
public class WidgetConfig {
    public static final String PREFS_NAME = "HorizonteWidgetConfig";

    // Widget kind identifiers
    public static final String KIND_DIARIO = "diario";
    public static final String KIND_ATALHOS = "atalhos";
    public static final String KIND_SALDOS = "saldos";
    public static final String KIND_RESUMO = "resumo";

    // Theme modes
    public static final String THEME_DEFAULT = "default";
    public static final String THEME_DARK = "dark";
    public static final String THEME_GLASS = "glass";
    public static final String THEME_VIBRANT = "vibrant";
    public static final String THEME_LIGHT = "light";
    public static final String THEME_SYSTEM = "system";

    // Accent options
    public static final String ACCENT_DEFAULT = "default";
    public static final String ACCENT_PINK = "pink";
    public static final String ACCENT_ORANGE = "orange";
    public static final String ACCENT_GREEN = "green";
    public static final String ACCENT_PURPLE = "purple";
    public static final String ACCENT_BLUE = "blue";
    public static final String ACCENT_NEUTRAL = "neutral";
    public static final String ACCENT_TIER = "tier";

    // Corner styles (dp)
    public static final String CORNER_ONEUI = "oneui26";
    public static final String CORNER_SOFT = "soft18";
    public static final String CORNER_COMPACT = "compact12";

    // Text sizes
    public static final String TEXT_COMPACT = "compact";
    public static final String TEXT_NORMAL = "normal";
    public static final String TEXT_LARGE = "large";

    // Saldos date styles & row styles
    public static final String DATE_STYLE_SMART = "smart";
    public static final String DATE_STYLE_DM = "dm";
    public static final String ROW_STYLE_FILLED = "filled";
    public static final String ROW_STYLE_ACCENT_BAR = "accent_bar";

    // Atalhos button keys (exact order matching reference 3x2 grid)
    public static final String BTN_ENTRADA = "entrada";
    public static final String BTN_SAIDA = "saida";
    public static final String BTN_DIARIO = "diario";
    public static final String BTN_EXTRA = "extra";
    public static final String BTN_PRINCIPAL = "principal";
    public static final String BTN_CARTAO = "cartao";
    public static final String DEFAULT_BUTTONS_CSV = "entrada,saida,diario,extra,principal,cartao";

    // Common fields
    public String themeMode = THEME_DEFAULT;
    public String accent = ACCENT_DEFAULT;
    public int opacityPct = 100; // 0..100
    public String cornerStyle = CORNER_ONEUI;
    public boolean glassBorder = true;
    public String textScale = TEXT_NORMAL;
    public boolean privacyMode = false;

    // Diário specific
    public boolean diarioShowCurrency = false;
    public boolean diarioShowForecast = true;
    public boolean diarioShowProgress = true;
    public boolean diarioShowExpandedStats = true;
    public boolean diarioUseTierColor = false;
    public boolean diarioShowPrivacyBtn = false;

    // Atalhos specific
    public boolean atalhosShowLabels = false;
    public boolean atalhosOrangeCenter = true;
    public String atalhosEnabledCsv = DEFAULT_BUTTONS_CSV;

    // Saldos specific
    public int saldosDaysCount = 0; // 0 = auto, or 1, 2, 3, 5, 7
    public String saldosDateStyle = DATE_STYLE_SMART;
    public String saldosRowStyle = ROW_STYLE_FILLED;
    public boolean saldosShowCurrency = true;
    public boolean saldosShowPrivacyBtn = false;

    // Resumo rápido specific
    public boolean resumoShowDailyLine = true;
    public boolean resumoShowStatusText = true;
    public boolean resumoShowAddButton = true;
    public boolean resumoShowPrivacyBtn = false;

    public static WidgetConfig load(Context context, int appWidgetId, String kind) {
        WidgetConfig cfg = createDefaultsForKind(kind);
        if (context == null || appWidgetId <= 0) return cfg;

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String p = prefix(appWidgetId);

        cfg.themeMode = prefs.getString(p + "themeMode", cfg.themeMode);
        cfg.accent = prefs.getString(p + "accent", cfg.accent);
        cfg.opacityPct = clampInt(prefs.getInt(p + "opacityPct", cfg.opacityPct), 0, 100);
        cfg.cornerStyle = prefs.getString(p + "cornerStyle", cfg.cornerStyle);
        cfg.glassBorder = prefs.getBoolean(p + "glassBorder", cfg.glassBorder);
        cfg.textScale = prefs.getString(p + "textScale", cfg.textScale);
        cfg.privacyMode = prefs.getBoolean(p + "privacyMode", cfg.privacyMode);

        cfg.diarioShowCurrency = prefs.getBoolean(p + "diarioShowCurrency", cfg.diarioShowCurrency);
        cfg.diarioShowForecast = prefs.getBoolean(p + "diarioShowForecast", cfg.diarioShowForecast);
        cfg.diarioShowProgress = prefs.getBoolean(p + "diarioShowProgress", cfg.diarioShowProgress);
        cfg.diarioShowExpandedStats = prefs.getBoolean(p + "diarioShowExpandedStats", cfg.diarioShowExpandedStats);
        cfg.diarioUseTierColor = prefs.getBoolean(p + "diarioUseTierColor", cfg.diarioUseTierColor);
        cfg.diarioShowPrivacyBtn = prefs.getBoolean(p + "diarioShowPrivacyBtn", cfg.diarioShowPrivacyBtn);

        cfg.atalhosShowLabels = prefs.getBoolean(p + "atalhosShowLabels", cfg.atalhosShowLabels);
        cfg.atalhosOrangeCenter = prefs.getBoolean(p + "atalhosOrangeCenter", cfg.atalhosOrangeCenter);
        cfg.atalhosEnabledCsv = prefs.getString(p + "atalhosEnabledCsv", cfg.atalhosEnabledCsv);

        cfg.saldosDaysCount = prefs.getInt(p + "saldosDaysCount", cfg.saldosDaysCount);
        cfg.saldosDateStyle = prefs.getString(p + "saldosDateStyle", cfg.saldosDateStyle);
        cfg.saldosRowStyle = prefs.getString(p + "saldosRowStyle", cfg.saldosRowStyle);
        cfg.saldosShowCurrency = prefs.getBoolean(p + "saldosShowCurrency", cfg.saldosShowCurrency);
        cfg.saldosShowPrivacyBtn = prefs.getBoolean(p + "saldosShowPrivacyBtn", cfg.saldosShowPrivacyBtn);

        cfg.resumoShowDailyLine = prefs.getBoolean(p + "resumoShowDailyLine", cfg.resumoShowDailyLine);
        cfg.resumoShowStatusText = prefs.getBoolean(p + "resumoShowStatusText", cfg.resumoShowStatusText);
        cfg.resumoShowAddButton = prefs.getBoolean(p + "resumoShowAddButton", cfg.resumoShowAddButton);
        cfg.resumoShowPrivacyBtn = prefs.getBoolean(p + "resumoShowPrivacyBtn", cfg.resumoShowPrivacyBtn);

        return cfg;
    }

    public static WidgetConfig createDefaultsForKind(String kind) {
        WidgetConfig cfg = new WidgetConfig();
        if (KIND_DIARIO.equals(kind)) {
            cfg.themeMode = THEME_VIBRANT;
            cfg.accent = ACCENT_PINK;
            cfg.glassBorder = false;
            cfg.opacityPct = 100;
        } else if (KIND_ATALHOS.equals(kind)) {
            cfg.themeMode = THEME_DARK;
            cfg.accent = ACCENT_ORANGE;
            cfg.glassBorder = true;
            cfg.opacityPct = 96;
        } else if (KIND_SALDOS.equals(kind)) {
            cfg.themeMode = THEME_DARK;
            cfg.accent = ACCENT_TIER;
            cfg.glassBorder = true;
            cfg.opacityPct = 96;
        } else {
            cfg.themeMode = THEME_DEFAULT;
            cfg.accent = ACCENT_TIER;
            cfg.glassBorder = true;
            cfg.opacityPct = 98;
        }
        return cfg;
    }

    public void save(Context context, int appWidgetId) {
        if (context == null || appWidgetId <= 0) return;
        SharedPreferences.Editor ed =
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit();
        String p = prefix(appWidgetId);

        ed.putString(p + "themeMode", themeMode);
        ed.putString(p + "accent", accent);
        ed.putInt(p + "opacityPct", clampInt(opacityPct, 0, 100));
        ed.putString(p + "cornerStyle", cornerStyle);
        ed.putBoolean(p + "glassBorder", glassBorder);
        ed.putString(p + "textScale", textScale);
        ed.putBoolean(p + "privacyMode", privacyMode);

        ed.putBoolean(p + "diarioShowCurrency", diarioShowCurrency);
        ed.putBoolean(p + "diarioShowForecast", diarioShowForecast);
        ed.putBoolean(p + "diarioShowProgress", diarioShowProgress);
        ed.putBoolean(p + "diarioShowExpandedStats", diarioShowExpandedStats);
        ed.putBoolean(p + "diarioUseTierColor", diarioUseTierColor);
        ed.putBoolean(p + "diarioShowPrivacyBtn", diarioShowPrivacyBtn);

        ed.putBoolean(p + "atalhosShowLabels", atalhosShowLabels);
        ed.putBoolean(p + "atalhosOrangeCenter", atalhosOrangeCenter);
        ed.putString(p + "atalhosEnabledCsv", atalhosEnabledCsv != null ? atalhosEnabledCsv : DEFAULT_BUTTONS_CSV);

        ed.putInt(p + "saldosDaysCount", saldosDaysCount);
        ed.putString(p + "saldosDateStyle", saldosDateStyle);
        ed.putString(p + "saldosRowStyle", saldosRowStyle);
        ed.putBoolean(p + "saldosShowCurrency", saldosShowCurrency);
        ed.putBoolean(p + "saldosShowPrivacyBtn", saldosShowPrivacyBtn);

        ed.putBoolean(p + "resumoShowDailyLine", resumoShowDailyLine);
        ed.putBoolean(p + "resumoShowStatusText", resumoShowStatusText);
        ed.putBoolean(p + "resumoShowAddButton", resumoShowAddButton);
        ed.putBoolean(p + "resumoShowPrivacyBtn", resumoShowPrivacyBtn);

        ed.apply();
    }

    public static void togglePrivacy(Context context, int appWidgetId, String kind) {
        WidgetConfig cfg = load(context, appWidgetId, kind);
        cfg.privacyMode = !cfg.privacyMode;
        cfg.save(context, appWidgetId);
    }

    public static void delete(Context context, int[] appWidgetIds) {
        if (context == null || appWidgetIds == null || appWidgetIds.length == 0) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = prefs.edit();
        for (int id : appWidgetIds) {
            String p = prefix(id);
            for (String key : prefs.getAll().keySet()) {
                if (key.startsWith(p)) {
                    ed.remove(key);
                }
            }
        }
        ed.apply();
    }

    public boolean isButtonEnabled(String key) {
        if (atalhosEnabledCsv == null || atalhosEnabledCsv.trim().isEmpty()) {
            return true;
        }
        String[] parts = atalhosEnabledCsv.split(",");
        for (String part : parts) {
            if (key.equals(part.trim())) {
                return true;
            }
        }
        return false;
    }

    public float getCornerRadiusDp() {
        if (CORNER_COMPACT.equals(cornerStyle)) return 12f;
        if (CORNER_SOFT.equals(cornerStyle)) return 18f;
        return 26f; // One UI 8.5 standard
    }

    public float getTextScaleMultiplier() {
        if (TEXT_COMPACT.equals(textScale)) return 0.88f;
        if (TEXT_LARGE.equals(textScale)) return 1.12f;
        return 1.0f;
    }

    private static String prefix(int appWidgetId) {
        return "w_" + appWidgetId + "_";
    }

    private static int clampInt(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
