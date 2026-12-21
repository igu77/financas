package br.com.horizontedesaldos.app;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.RemoteViews;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.Switch;
import android.widget.TextView;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * Pure Android SDK (no AppCompat) per-widget configuration screen.
 * Shared across all 4 Horizonte widgets via android:configure and APPWIDGET_CONFIGURE.
 * Features a live RemoteViews preview and Android 15/16 edge-to-edge inset handling.
 */
public class WidgetConfigActivity extends Activity {
    private int appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private String widgetKind = WidgetConfig.KIND_RESUMO;
    private WidgetConfig config;
    private WidgetData data;

    private FrameLayout previewContainer;
    private LinearLayout rootLayout;
    private int bgColor;
    private int cardColor;
    private int textPrimary;
    private int textSecondary;
    private int chipIdleBg;
    private int chipActiveBg;
    private int chipActiveText;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setResult(RESULT_CANCELED);

        Intent intent = getIntent();
        if (intent != null) {
            appWidgetId = intent.getIntExtra(
                AppWidgetManager.EXTRA_APPWIDGET_ID,
                AppWidgetManager.INVALID_APPWIDGET_ID
            );
        }
        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish();
            return;
        }

        widgetKind = detectWidgetKind(appWidgetId);
        config = WidgetConfig.load(this, appWidgetId, widgetKind);
        data = WidgetData.load(this);

        resolveUiColors();
        buildContentView();
        refreshLivePreview();
    }

    private String detectWidgetKind(int id) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(this);
        AppWidgetProviderInfo info = mgr.getAppWidgetInfo(id);
        if (info != null && info.provider != null) {
            String cls = info.provider.getClassName();
            if (cls.endsWith("DiarioWidgetProvider")) return WidgetConfig.KIND_DIARIO;
            if (cls.endsWith("AtalhosWidgetProvider")) return WidgetConfig.KIND_ATALHOS;
            if (cls.endsWith("SaldosWidgetProvider")) return WidgetConfig.KIND_SALDOS;
        }
        return WidgetConfig.KIND_RESUMO;
    }

    private void resolveUiColors() {
        boolean dark = WidgetThemeHelper.isSystemDark(this);
        if (dark) {
            bgColor = Color.parseColor("#111315");
            cardColor = Color.parseColor("#1D2026");
            textPrimary = Color.parseColor("#F1F3F5");
            textSecondary = Color.parseColor("#A1A7B3");
            chipIdleBg = Color.parseColor("#2A2E37");
        } else {
            bgColor = Color.parseColor("#F2F4F8");
            cardColor = Color.parseColor("#FFFFFF");
            textPrimary = Color.parseColor("#16181D");
            textSecondary = Color.parseColor("#5B616D");
            chipIdleBg = Color.parseColor("#E6E9F0");
        }
        chipActiveBg = Color.parseColor("#FF6B35");
        chipActiveText = Color.parseColor("#FFFFFF");
    }

    private void buildContentView() {
        rootLayout = new LinearLayout(this);
        rootLayout.setOrientation(LinearLayout.VERTICAL);
        rootLayout.setBackgroundColor(bgColor);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
        }

        // Edge-to-edge safe insets for Android 15/16 & Samsung One UI gesture bar
        rootLayout.setOnApplyWindowInsetsListener((v, insets) -> {
            int top;
            int bottom;
            int left;
            int right;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars());
                top = bars.top;
                bottom = bars.bottom;
                left = bars.left;
                right = bars.right;
            } else {
                top = insets.getSystemWindowInsetTop();
                bottom = insets.getSystemWindowInsetBottom();
                left = insets.getSystemWindowInsetLeft();
                right = insets.getSystemWindowInsetRight();
            }
            v.setPadding(left, top, right, bottom);
            return insets;
        });

        // Header
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.VERTICAL);
        header.setPadding(dp(20), dp(14), dp(20), dp(10));

        TextView title = new TextView(this);
        title.setText("Personalizar " + friendlyWidgetTitle());
        title.setTextColor(textPrimary);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21f);
        title.setTypeface(null, Typeface.BOLD);

        TextView subtitle = new TextView(this);
        subtitle.setText("Alterações aplicadas apenas a este widget");
        subtitle.setTextColor(textSecondary);
        subtitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        subtitle.setPadding(0, dp(2), 0, 0);

        header.addView(title);
        header.addView(subtitle);
        rootLayout.addView(header);

        // Live preview area
        FrameLayout previewShell = new FrameLayout(this);
        previewShell.setBackground(roundBox(Color.parseColor("#2E3138"), dp(22), Color.parseColor("#22FFFFFF"), dp(1)));
        previewShell.setPadding(dp(16), dp(16), dp(16), dp(16));
        LinearLayout.LayoutParams shellLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        shellLp.setMargins(dp(16), dp(2), dp(16), dp(10));

        previewContainer = new FrameLayout(this);
        FrameLayout.LayoutParams innerPreviewLp = new FrameLayout.LayoutParams(
            dp(previewWidthDp()),
            dp(previewHeightDp()),
            Gravity.CENTER
        );
        previewShell.addView(previewContainer, innerPreviewLp);
        rootLayout.addView(previewShell, shellLp);

        // Scrollable options list
        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setPadding(dp(16), dp(4), dp(16), dp(18));

        // Common section: Tema
        LinearLayout appearanceCard = createSectionCard("Aparência One UI 8.5");
        appearanceCard.addView(createOptionLabel("Estilo / Tema"));
        appearanceCard.addView(createChipRow(
            new String[] {"Padrão", "Escuro", "Translúcido", "Vibrante", "Claro", "Sistema"},
            new String[] {
                WidgetConfig.THEME_DEFAULT,
                WidgetConfig.THEME_DARK,
                WidgetConfig.THEME_GLASS,
                WidgetConfig.THEME_VIBRANT,
                WidgetConfig.THEME_LIGHT,
                WidgetConfig.THEME_SYSTEM
            },
            () -> config.themeMode,
            val -> { config.themeMode = val; refreshLivePreview(); }
        ));

        appearanceCard.addView(createOptionLabel("Cor de destaque"));
        appearanceCard.addView(createChipRow(
            new String[] {"Padrão", "Rosa", "Laranja", "Verde", "Roxo", "Azul", "Neutro", "Semáforo"},
            new String[] {
                WidgetConfig.ACCENT_DEFAULT,
                WidgetConfig.ACCENT_PINK,
                WidgetConfig.ACCENT_ORANGE,
                WidgetConfig.ACCENT_GREEN,
                WidgetConfig.ACCENT_PURPLE,
                WidgetConfig.ACCENT_BLUE,
                WidgetConfig.ACCENT_NEUTRAL,
                WidgetConfig.ACCENT_TIER
            },
            () -> config.accent,
            val -> { config.accent = val; refreshLivePreview(); }
        ));

        appearanceCard.addView(createOpacitySlider());

        appearanceCard.addView(createOptionLabel("Cantos"));
        appearanceCard.addView(createChipRow(
            new String[] {"One UI 26dp", "Suave 18dp", "Compacto 12dp"},
            new String[] {WidgetConfig.CORNER_ONEUI, WidgetConfig.CORNER_SOFT, WidgetConfig.CORNER_COMPACT},
            () -> config.cornerStyle,
            val -> { config.cornerStyle = val; refreshLivePreview(); }
        ));

        appearanceCard.addView(createSwitchRow("Borda fina de vidro", config.glassBorder, checked -> {
            config.glassBorder = checked;
            refreshLivePreview();
        }));

        appearanceCard.addView(createOptionLabel("Tamanho do texto"));
        appearanceCard.addView(createChipRow(
            new String[] {"Compacto", "Normal", "Grande"},
            new String[] {WidgetConfig.TEXT_COMPACT, WidgetConfig.TEXT_NORMAL, WidgetConfig.TEXT_LARGE},
            () -> config.textScale,
            val -> { config.textScale = val; refreshLivePreview(); }
        ));

        appearanceCard.addView(createSwitchRow("Modo privacidade (R$ ••••)", config.privacyMode, checked -> {
            config.privacyMode = checked;
            refreshLivePreview();
        }));

        list.addView(appearanceCard);

        // Specific options section per widget kind
        if (WidgetConfig.KIND_DIARIO.equals(widgetKind)) {
            list.addView(buildDiarioSection());
        } else if (WidgetConfig.KIND_ATALHOS.equals(widgetKind)) {
            list.addView(buildAtalhosSection());
        } else if (WidgetConfig.KIND_SALDOS.equals(widgetKind)) {
            list.addView(buildSaldosSection());
        } else {
            list.addView(buildResumoSection());
        }

        scroll.addView(list);
        LinearLayout.LayoutParams scrollLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            0,
            1f
        );
        rootLayout.addView(scroll, scrollLp);

        // Bottom action bar
        LinearLayout footer = new LinearLayout(this);
        footer.setOrientation(LinearLayout.HORIZONTAL);
        footer.setPadding(dp(16), dp(10), dp(16), dp(14));

        Button saveBtn = new Button(this);
        saveBtn.setText("Salvar e aplicar");
        saveBtn.setAllCaps(false);
        saveBtn.setTextColor(Color.WHITE);
        saveBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f);
        saveBtn.setTypeface(null, Typeface.BOLD);
        saveBtn.setBackground(roundBox(Color.parseColor("#FF6B35"), dp(16), Color.TRANSPARENT, 0));
        saveBtn.setOnClickListener(v -> saveAndFinish());
        LinearLayout.LayoutParams saveLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            dp(52)
        );
        footer.addView(saveBtn, saveLp);
        rootLayout.addView(footer);

        setContentView(rootLayout);
    }

    private View buildDiarioSection() {
        LinearLayout card = createSectionCard("Opções do Diário");
        card.addView(createSwitchRow("Mostrar símbolo R$ no número", config.diarioShowCurrency, v -> {
            config.diarioShowCurrency = v; refreshLivePreview();
        }));
        card.addView(createSwitchRow("Mostrar linha de previsão", config.diarioShowForecast, v -> {
            config.diarioShowForecast = v; refreshLivePreview();
        }));
        card.addView(createSwitchRow("Mostrar barra de progresso", config.diarioShowProgress, v -> {
            config.diarioShowProgress = v; refreshLivePreview();
        }));
        card.addView(createSwitchRow("Mostrar % e restante (expandido)", config.diarioShowExpandedStats, v -> {
            config.diarioShowExpandedStats = v; refreshLivePreview();
        }));
        card.addView(createSwitchRow("Usar cor dinâmica do semáforo", config.diarioUseTierColor, v -> {
            config.diarioUseTierColor = v; refreshLivePreview();
        }));
        card.addView(createSwitchRow("Botão de olho (privacidade) no widget", config.diarioShowPrivacyBtn, v -> {
            config.diarioShowPrivacyBtn = v; refreshLivePreview();
        }));
        return card;
    }

    private View buildAtalhosSection() {
        LinearLayout card = createSectionCard("Opções de Atalhos");
        card.addView(createSwitchRow("Mostrar rótulos abaixo dos ícones", config.atalhosShowLabels, v -> {
            config.atalhosShowLabels = v; refreshLivePreview();
        }));
        card.addView(createSwitchRow("Destaque laranja no botão central", config.atalhosOrangeCenter, v -> {
            config.atalhosOrangeCenter = v; refreshLivePreview();
        }));
        card.addView(createOptionLabel("Botões visíveis"));

        String[][] buttons = new String[][] {
            {WidgetConfig.BTN_ENTRADA, "Entrada"},
            {WidgetConfig.BTN_SAIDA, "Saída"},
            {WidgetConfig.BTN_DIARIO, "Diário"},
            {WidgetConfig.BTN_EXTRA, "Extra / Economia"},
            {WidgetConfig.BTN_PRINCIPAL, "Lançar principal"},
            {WidgetConfig.BTN_CARTAO, "Cartão"},
        };

        for (String[] pair : buttons) {
            final String key = pair[0];
            card.addView(createSwitchRow(pair[1], config.isButtonEnabled(key), checked -> {
                Set<String> set = new LinkedHashSet<>();
                if (config.atalhosEnabledCsv != null) {
                    for (String part : config.atalhosEnabledCsv.split(",")) {
                        String trimmed = part.trim();
                        if (!trimmed.isEmpty()) set.add(trimmed);
                    }
                }
                if (checked) {
                    set.add(key);
                } else if (set.size() > 1) {
                    set.remove(key);
                }
                StringBuilder sb = new StringBuilder();
                for (String s : set) {
                    if (sb.length() > 0) sb.append(",");
                    sb.append(s);
                }
                config.atalhosEnabledCsv = sb.toString();
                refreshLivePreview();
            }));
        }
        return card;
    }

    private View buildSaldosSection() {
        LinearLayout card = createSectionCard("Opções de Saldos");
        card.addView(createOptionLabel("Quantidade de dias"));
        card.addView(createChipRow(
            new String[] {"Auto", "1", "2", "3", "5", "7"},
            new String[] {"0", "1", "2", "3", "5", "7"},
            () -> String.valueOf(config.saldosDaysCount),
            val -> { config.saldosDaysCount = Integer.parseInt(val); refreshLivePreview(); }
        ));
        card.addView(createOptionLabel("Estilo da data"));
        card.addView(createChipRow(
            new String[] {"hoje / amanhã + DD/MM", "Somente DD/MM"},
            new String[] {WidgetConfig.DATE_STYLE_SMART, WidgetConfig.DATE_STYLE_DM},
            () -> config.saldosDateStyle,
            val -> { config.saldosDateStyle = val; refreshLivePreview(); }
        ));
        card.addView(createOptionLabel("Estilo das linhas"));
        card.addView(createChipRow(
            new String[] {"Faixa colorida", "Barra lateral"},
            new String[] {WidgetConfig.ROW_STYLE_FILLED, WidgetConfig.ROW_STYLE_ACCENT_BAR},
            () -> config.saldosRowStyle,
            val -> { config.saldosRowStyle = val; refreshLivePreview(); }
        ));
        card.addView(createSwitchRow("Mostrar símbolo R$", config.saldosShowCurrency, v -> {
            config.saldosShowCurrency = v; refreshLivePreview();
        }));
        card.addView(createSwitchRow("Botão de olho (privacidade) no widget", config.saldosShowPrivacyBtn, v -> {
            config.saldosShowPrivacyBtn = v; refreshLivePreview();
        }));
        return card;
    }

    private View buildResumoSection() {
        LinearLayout card = createSectionCard("Opções de Resumo rápido");
        card.addView(createSwitchRow("Mostrar linha diária", config.resumoShowDailyLine, v -> {
            config.resumoShowDailyLine = v; refreshLivePreview();
        }));
        card.addView(createSwitchRow("Mostrar status textual", config.resumoShowStatusText, v -> {
            config.resumoShowStatusText = v; refreshLivePreview();
        }));
        card.addView(createSwitchRow("Mostrar botão +", config.resumoShowAddButton, v -> {
            config.resumoShowAddButton = v; refreshLivePreview();
        }));
        card.addView(createSwitchRow("Botão de olho (privacidade) no widget", config.resumoShowPrivacyBtn, v -> {
            config.resumoShowPrivacyBtn = v; refreshLivePreview();
        }));
        return card;
    }

    private void refreshLivePreview() {
        if (previewContainer == null) return;
        previewContainer.removeAllViews();
        try {
            RemoteViews rv;
            int targetH;
            if (WidgetConfig.KIND_DIARIO.equals(widgetKind)) {
                targetH = 160;
                rv = DiarioWidgetProvider.buildViews(this, appWidgetId, config, data, 168f, targetH, R.layout.widget_diario_square);
            } else if (WidgetConfig.KIND_ATALHOS.equals(widgetKind)) {
                targetH = config.atalhosShowLabels ? 176 : 150;
                int lay = config.atalhosShowLabels ? R.layout.widget_atalhos_expanded : R.layout.widget_atalhos_grid;
                rv = AtalhosWidgetProvider.buildViews(this, appWidgetId, config, data, 290f, targetH, lay);
            } else if (WidgetConfig.KIND_SALDOS.equals(widgetKind)) {
                int rows = config.saldosDaysCount > 3 ? Math.min(5, config.saldosDaysCount) : 3;
                targetH = rows > 3 ? 210 : 154;
                int lay = rows > 3 ? R.layout.widget_saldos_tall : R.layout.widget_saldos_medium;
                rv = SaldosWidgetProvider.buildViews(this, appWidgetId, config, data, 290f, targetH, lay, rows);
            } else {
                targetH = 128;
                rv = HorizonteWidgetProvider.buildViews(this, appWidgetId, config, data, 290f, targetH, R.layout.widget_horizonte_resumo);
            }

            ViewGroup.LayoutParams lp = previewContainer.getLayoutParams();
            if (lp != null) {
                lp.width = dp(previewWidthDp());
                lp.height = dp(targetH);
                previewContainer.setLayoutParams(lp);
            }

            View applied = rv.apply(this, previewContainer);
            applyLiveVectorPreviewFallback(applied);
            previewContainer.addView(applied, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ));
        } catch (Exception ignored) {
            // Keep screen interactive even if preview fails on unusual devices
        }
    }

    /**
     * Ensures real-time vector preview of corners, opacity, border, and ProgressBar tints
     * works seamlessly on API < 31 where RemoteViews.setColorStateList is unavailable.
     */
    private void applyLiveVectorPreviewFallback(View applied) {
        if (applied == null || Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return;

        float padDp = WidgetConfig.KIND_RESUMO.equals(widgetKind) ? 14f : 12f;
        WidgetThemeHelper.ResolvedPalette palette =
            WidgetThemeHelper.resolve(this, config, data, widgetKind, padDp);

        int cardId;
        int borderId;
        if (WidgetConfig.KIND_DIARIO.equals(widgetKind)) {
            cardId = R.id.diario_card;
            borderId = R.id.diario_border;
        } else if (WidgetConfig.KIND_ATALHOS.equals(widgetKind)) {
            cardId = R.id.atalhos_card;
            borderId = R.id.atalhos_border;
        } else if (WidgetConfig.KIND_SALDOS.equals(widgetKind)) {
            cardId = R.id.saldos_card;
            borderId = R.id.saldos_border;
        } else {
            cardId = R.id.widget_card;
            borderId = R.id.widget_border;
        }

        View cardView = applied.findViewById(cardId);
        if (cardView != null) {
            cardView.setBackground(roundBox(palette.cardBg, dp(palette.outerRadiusDp), Color.TRANSPARENT, 0));
        }

        View borderView = applied.findViewById(borderId);
        if (borderView != null) {
            if (config.glassBorder && Color.alpha(palette.border) > 0) {
                borderView.setVisibility(View.VISIBLE);
                borderView.setBackground(roundBox(Color.TRANSPARENT, dp(palette.outerRadiusDp), palette.border, dp(1)));
            } else {
                borderView.setVisibility(View.GONE);
            }
        }

        ProgressBar pb = applied.findViewById(R.id.progress_diario);
        if (pb != null) {
            pb.setProgressBackgroundTintList(ColorStateList.valueOf(palette.progressTrack));
            pb.setProgressTintList(ColorStateList.valueOf(palette.progressFill));
        }
    }

    private void saveAndFinish() {
        config.save(this, appWidgetId);
        AppWidgetManager mgr = AppWidgetManager.getInstance(this);
        if (WidgetConfig.KIND_DIARIO.equals(widgetKind)) {
            DiarioWidgetProvider.updateSingleWidget(this, mgr, appWidgetId);
        } else if (WidgetConfig.KIND_ATALHOS.equals(widgetKind)) {
            AtalhosWidgetProvider.updateSingleWidget(this, mgr, appWidgetId);
        } else if (WidgetConfig.KIND_SALDOS.equals(widgetKind)) {
            SaldosWidgetProvider.updateSingleWidget(this, mgr, appWidgetId);
        } else {
            HorizonteWidgetProvider.updateSingleWidget(this, mgr, appWidgetId);
        }

        Intent result = new Intent();
        result.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        setResult(RESULT_OK, result);
        finish();
    }

    private String friendlyWidgetTitle() {
        if (WidgetConfig.KIND_DIARIO.equals(widgetKind)) return "Diário";
        if (WidgetConfig.KIND_ATALHOS.equals(widgetKind)) return "Atalhos";
        if (WidgetConfig.KIND_SALDOS.equals(widgetKind)) return "Saldos";
        return "Resumo rápido";
    }

    private int previewWidthDp() {
        return WidgetConfig.KIND_DIARIO.equals(widgetKind) ? 168 : 290;
    }

    private int previewHeightDp() {
        if (WidgetConfig.KIND_DIARIO.equals(widgetKind)) return 160;
        if (WidgetConfig.KIND_RESUMO.equals(widgetKind)) return 126;
        return 154;
    }

    private LinearLayout createSectionCard(String titleText) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(roundBox(cardColor, dp(22), Color.TRANSPARENT, 0));
        card.setPadding(dp(16), dp(14), dp(16), dp(14));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        lp.setMargins(0, 0, 0, dp(12));
        card.setLayoutParams(lp);

        TextView heading = new TextView(this);
        heading.setText(titleText);
        heading.setTextColor(textPrimary);
        heading.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f);
        heading.setTypeface(null, Typeface.BOLD);
        heading.setPadding(0, 0, 0, dp(8));
        card.addView(heading);
        return card;
    }

    private TextView createOptionLabel(String text) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(textSecondary);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        tv.setPadding(0, dp(8), 0, dp(6));
        return tv;
    }

    private View createOpacitySlider() {
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setPadding(0, dp(6), 0, dp(4));

        final TextView lbl = new TextView(this);
        lbl.setText("Opacidade do fundo: " + config.opacityPct + "%");
        lbl.setTextColor(textSecondary);
        lbl.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);

        SeekBar sb = new SeekBar(this);
        sb.setMax(100);
        sb.setProgress(config.opacityPct);
        sb.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                config.opacityPct = progress;
                lbl.setText("Opacidade do fundo: " + progress + "%");
                if (fromUser) refreshLivePreview();
            }

            @Override
            public void onStartTrackingTouch(SeekBar seekBar) {}

            @Override
            public void onStopTrackingTouch(SeekBar seekBar) {
                refreshLivePreview();
            }
        });

        wrap.addView(lbl);
        wrap.addView(sb);
        return wrap;
    }

    private View createSwitchRow(String label, boolean initial, OnSwitchListener listener) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(0, dp(7), 0, dp(7));

        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextColor(textPrimary);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
        LinearLayout.LayoutParams tvLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);

        Switch sw = new Switch(this);
        sw.setChecked(initial);
        sw.setOnCheckedChangeListener((btn, isChecked) -> listener.onChanged(isChecked));

        row.addView(tv, tvLp);
        row.addView(sw);
        return row;
    }

    private View createChipRow(
        String[] labels,
        String[] values,
        StringGetter currentGetter,
        StringSetter onSelect
    ) {
        HorizontalScrollView hsv = new HorizontalScrollView(this);
        hsv.setHorizontalScrollBarEnabled(false);
        final LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, 0, 0, dp(4));

        final TextView[] chips = new TextView[labels.length];
        Runnable paintChips = () -> {
            String active = currentGetter.get();
            for (int i = 0; i < chips.length; i++) {
                boolean sel = values[i].equals(active);
                chips[i].setBackground(roundBox(sel ? chipActiveBg : chipIdleBg, dp(12), Color.TRANSPARENT, 0));
                chips[i].setTextColor(sel ? chipActiveText : textPrimary);
            }
        };

        for (int i = 0; i < labels.length; i++) {
            final int idx = i;
            TextView chip = new TextView(this);
            chip.setText(labels[i]);
            chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
            chip.setTypeface(null, Typeface.BOLD);
            chip.setPadding(dp(12), dp(8), dp(12), dp(8));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            );
            lp.setMargins(0, 0, dp(7), 0);
            chip.setOnClickListener(v -> {
                onSelect.set(values[idx]);
                paintChips.run();
            });
            chips[i] = chip;
            row.addView(chip, lp);
        }

        paintChips.run();
        hsv.addView(row);
        return hsv;
    }

    private GradientDrawable roundBox(int fill, int radiusPx, int strokeColor, int strokePx) {
        GradientDrawable gd = new GradientDrawable();
        gd.setShape(GradientDrawable.RECTANGLE);
        gd.setColor(fill);
        gd.setCornerRadius(radiusPx);
        if (strokePx > 0 && Color.alpha(strokeColor) > 0) {
            gd.setStroke(strokePx, strokeColor);
        }
        return gd;
    }

    private int dp(float value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        ));
    }

    private interface OnSwitchListener {
        void onChanged(boolean checked);
    }

    private interface StringGetter {
        String get();
    }

    private interface StringSetter {
        void set(String value);
    }
}
