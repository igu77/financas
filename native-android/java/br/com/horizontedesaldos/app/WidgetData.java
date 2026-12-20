package br.com.horizontedesaldos.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Defensive parser for SharedPreferences("HorizonteWidgetPrefs")["snapshot_json"]
 * mirrored from localStorage["horizonte_widget_snapshot"].
 * Handles both legacy and enriched payloads safely with pt-BR fallbacks.
 */
public class WidgetData {
    private static final String FALLBACK_BRL = "R$ 0,00";
    private static final String FALLBACK_NUM = "0,00";
    private static final String MASK_BRL = "R$ ••••";
    private static final String MASK_NUM = "••••";

    public static final class SaldoDay {
        public final String isoDate;
        public final String labelCurta;
        public final String dataDM;
        public final double saldo;
        public final String saldoFormatado;
        public final String statusKey;
        public final String bgHex;
        public final String textHex;

        public SaldoDay(
            String isoDate,
            String labelCurta,
            String dataDM,
            double saldo,
            String saldoFormatado,
            String statusKey,
            String bgHex,
            String textHex
        ) {
            this.isoDate = isoDate;
            this.labelCurta = labelCurta;
            this.dataDM = dataDM;
            this.saldo = saldo;
            this.saldoFormatado = saldoFormatado;
            this.statusKey = statusKey;
            this.bgHex = bgHex;
            this.textHex = textHex;
        }
    }

    public boolean hasSnapshot = false;
    public String atualizadoEm = "--:--";
    public String referenceDate = "";

    // Legacy summary fields
    public double saldoHoje = 0.0;
    public String tierHoje = "yellow";
    public double saldoFimMes = 0.0;
    public String tierFimMes = "yellow";
    public double diarioHojeGasto = 0.0;
    public double diarioCotaDia = 0.0;
    public double diarioMedioMes = 0.0;
    public double performanceMes = 0.0;

    // Enriched diario fields
    public double diarioMedio = 0.0;
    public double diarioPrevisto = 0.0;
    public double diarioLimiteHoje = 0.0;
    public int diarioProgressoPct = 0;
    public double diarioRestanteMes = 0.0;
    public int diarioDiasRestantes = 0;

    // Enriched theme hexes (populated from active app theme)
    public boolean temaIsDark = true;
    public String accentOrangeHex = "#FF6B35";
    public String diarioPinkHex = "#F04D9D";
    public String entradaGreenHex = "#34D36E";
    public String saidaRedHex = "#F85763";
    public String economiaLimeHex = "#8FD942";
    public String cartaoPurpleHex = "#9D6AFF";

    // Enriched upcoming days (at least 7 when populated from JS)
    public final List<SaldoDay> saldosProximos = new ArrayList<>();

    public static WidgetData load(Context context) {
        WidgetData data = new WidgetData();
        if (context == null) return data;

        SharedPreferences prefs =
            context.getSharedPreferences(WidgetBridgePlugin.PREFS_NAME, Context.MODE_PRIVATE);
        String rawJson = prefs.getString(WidgetBridgePlugin.KEY_SNAPSHOT_JSON, null);
        if (rawJson == null || rawJson.trim().isEmpty()) {
            data.ensureFallbackDays();
            return data;
        }

        try {
            JSONObject root = new JSONObject(rawJson);
            data.hasSnapshot = true;
            data.referenceDate = root.optString("referenceDate", "");
            data.atualizadoEm = root.optString("atualizadoEm", "--:--");

            data.saldoHoje = root.optDouble("saldoHoje", 0.0);
            data.tierHoje = root.optString("tierHoje", "yellow");
            data.saldoFimMes = root.optDouble("saldoFimMes", 0.0);
            data.tierFimMes = root.optString("tierFimMes", "yellow");
            data.diarioHojeGasto = root.optDouble("diarioHojeGasto", 0.0);
            data.diarioCotaDia = root.optDouble("diarioCotaDia", 0.0);
            data.diarioMedioMes = root.optDouble("diarioMedioMes", 0.0);
            data.performanceMes = root.optDouble("performanceMes", 0.0);

            // Default enriched diario values from legacy fields
            data.diarioMedio = data.diarioMedioMes;
            data.diarioPrevisto = data.diarioCotaDia;
            data.diarioLimiteHoje = data.diarioCotaDia;
            if (data.diarioPrevisto > 0) {
                data.diarioProgressoPct = (int) Math.round(Math.max(0, Math.min(999, (data.diarioMedio / data.diarioPrevisto) * 100.0)));
            }

            JSONObject dObj = root.optJSONObject("diario");
            if (dObj != null) {
                data.diarioMedio = dObj.optDouble("medio", data.diarioMedio);
                data.diarioPrevisto = dObj.optDouble("previsto", data.diarioPrevisto);
                data.diarioHojeGasto = dObj.optDouble("gastoHoje", data.diarioHojeGasto);
                data.diarioLimiteHoje = dObj.optDouble("limiteHoje", data.diarioLimiteHoje);
                data.diarioProgressoPct = dObj.optInt("progressoPct", data.diarioProgressoPct);
                data.diarioRestanteMes = dObj.optDouble("restanteMes", 0.0);
                data.diarioDiasRestantes = dObj.optInt("diasRestantes", 0);
            }

            JSONObject tObj = root.optJSONObject("tema");
            if (tObj != null) {
                data.temaIsDark = tObj.optBoolean("isDark", true);
                data.accentOrangeHex = tObj.optString("accentOrange", data.accentOrangeHex);
                data.diarioPinkHex = tObj.optString("diarioPink", data.diarioPinkHex);
                data.entradaGreenHex = tObj.optString("entradaGreen", data.entradaGreenHex);
                data.saidaRedHex = tObj.optString("saidaRed", data.saidaRedHex);
                data.economiaLimeHex = tObj.optString("economiaLime", data.economiaLimeHex);
                data.cartaoPurpleHex = tObj.optString("cartaoPurple", data.cartaoPurpleHex);
            }

            JSONArray daysArr = root.optJSONArray("saldosProximos");
            if (daysArr != null) {
                for (int i = 0; i < daysArr.length(); i++) {
                    JSONObject item = daysArr.optJSONObject(i);
                    if (item == null) continue;
                    double saldo = item.optDouble("saldo", 0.0);
                    String statusKey = item.optString("statusKey", "atencao");
                    data.saldosProximos.add(new SaldoDay(
                        item.optString("isoDate", ""),
                        item.optString("labelCurta", i == 0 ? "hoje" : ("D+" + i)),
                        item.optString("dataDM", "--/--"),
                        saldo,
                        item.optString("saldoFormatado", formatBRL(saldo, true)),
                        statusKey,
                        item.optString("bgHex", ""),
                        item.optString("textHex", "")
                    ));
                }
            }
        } catch (Exception ignored) {
            data.hasSnapshot = false;
        }

        data.ensureFallbackDays();
        return data;
    }

    private void ensureFallbackDays() {
        if (saldosProximos.isEmpty()) {
            String sk = mapTierToStatusKey(tierHoje);
            saldosProximos.add(new SaldoDay(
                referenceDate,
                "hoje",
                formatDMFallback(referenceDate),
                saldoHoje,
                formatBRL(saldoHoje, true),
                sk,
                "",
                ""
            ));
        }
    }

    private static String formatDMFallback(String iso) {
        if (iso != null && iso.length() >= 10 && iso.charAt(4) == '-' && iso.charAt(7) == '-') {
            return iso.substring(8, 10) + "/" + iso.substring(5, 7);
        }
        return "--/--";
    }

    public static String mapTierToStatusKey(String tier) {
        if ("danger_deep".equals(tier) || "vermelho_forte".equals(tier)) return "vermelho_forte";
        if ("danger".equals(tier) || "vermelho".equals(tier)) return "vermelho";
        if ("green".equals(tier) || "verde".equals(tier)) return "verde";
        if ("green_deep".equals(tier) || "verde_forte".equals(tier)) return "verde_forte";
        return "atencao";
    }

    public static String statusLabel(String statusKeyOrTier) {
        String key = mapTierToStatusKey(statusKeyOrTier);
        switch (key) {
            case "vermelho_forte":
                return "Crítico";
            case "vermelho":
                return "Negativo";
            case "verde":
                return "Confortável";
            case "verde_forte":
                return "Excelente";
            default:
                return "Atenção";
        }
    }

    public static String formatBRL(double value, boolean includeSymbol) {
        try {
            double safe = (Double.isNaN(value) || Double.isInfinite(value) || Math.abs(value) < 0.005) ? 0.0 : value;
            if (includeSymbol) {
                NumberFormat nf = NumberFormat.getCurrencyInstance(new Locale("pt", "BR"));
                String out = nf.format(safe);
                return out != null ? out.replace('\u00A0', ' ') : FALLBACK_BRL;
            } else {
                NumberFormat nf = NumberFormat.getNumberInstance(new Locale("pt", "BR"));
                nf.setMinimumFractionDigits(2);
                nf.setMaximumFractionDigits(2);
                String out = nf.format(safe);
                return out != null ? out : FALLBACK_NUM;
            }
        } catch (Exception ignored) {
            return includeSymbol ? FALLBACK_BRL : FALLBACK_NUM;
        }
    }

    public static String formatMoney(double value, boolean includeSymbol, boolean privacy) {
        if (privacy) {
            return includeSymbol ? MASK_BRL : MASK_NUM;
        }
        return formatBRL(value, includeSymbol);
    }
}
