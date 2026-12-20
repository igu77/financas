package br.com.horizontedesaldos.app;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;

/**
 * Generates lightweight anti-aliased rounded-corner Bitmaps and full-pill progress bars
 * for RemoteViews, strictly capped in pixel size to prevent TransactionTooLargeException
 * (Android Binder 1MB limit) on Samsung One UI Home.
 */
public final class WidgetDrawables {
    private static final int MAX_CARD_EDGE_PX = 180;
    private static final int MAX_STRIP_WIDTH_PX = 176;
    private static final int MAX_BAR_WIDTH_PX = 200;

    private WidgetDrawables() {}

    public static Bitmap roundedCard(
        float widthDp,
        float heightDp,
        float radiusDp,
        int fillColor,
        int borderColor,
        float borderDp
    ) {
        float safeW = Math.max(24f, widthDp);
        float safeH = Math.max(16f, heightDp);
        float scale = MAX_CARD_EDGE_PX / Math.max(safeW, safeH);
        int wPx = Math.max(16, Math.round(safeW * scale));
        int hPx = Math.max(12, Math.round(safeH * scale));
        float rPx = Math.min(Math.min(wPx, hPx) / 2f, Math.max(0f, radiusDp * scale));
        float strokePx = Color.alpha(borderColor) > 0 && borderDp > 0f
            ? Math.max(1f, borderDp * scale)
            : 0f;

        return drawRoundedRectBitmap(wPx, hPx, rPx, fillColor, borderColor, strokePx);
    }

    public static Bitmap pillStrip(
        float widthDp,
        float heightDp,
        float radiusDp,
        int fillColor,
        int accentBarColor,
        boolean showLeftAccentBar
    ) {
        float safeW = Math.max(60f, widthDp);
        float safeH = Math.max(20f, heightDp);
        float scale = MAX_STRIP_WIDTH_PX / safeW;
        int wPx = Math.max(48, Math.round(safeW * scale));
        int hPx = Math.max(16, Math.round(safeH * scale));
        float rPx = Math.min(hPx / 2f, Math.max(4f, radiusDp * scale));

        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        RectF full = new RectF(0f, 0f, wPx, hPx);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(fillColor);
        canvas.drawRoundRect(full, rPx, rPx, paint);

        if (showLeftAccentBar) {
            float barW = Math.max(4f, 5f * scale);
            float barMargin = Math.max(2f, 4f * scale);
            paint.setColor(accentBarColor);
            RectF bar = new RectF(barMargin, barMargin, barMargin + barW, hPx - barMargin);
            canvas.drawRoundRect(bar, barW / 2f, barW / 2f, paint);
        }

        return bmp;
    }

    public static Bitmap pillProgress(
        float widthDp,
        float heightDp,
        float progress01,
        int trackColor,
        int fillColor
    ) {
        float safeW = Math.max(48f, widthDp);
        float safeH = Math.max(6f, heightDp);
        float scale = MAX_BAR_WIDTH_PX / safeW;
        int wPx = Math.max(40, Math.round(safeW * scale));
        int hPx = Math.max(8, Math.round(safeH * scale));
        float rPx = hPx / 2f;

        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setStyle(Paint.Style.FILL);

        // Full pill track
        paint.setColor(trackColor);
        canvas.drawRoundRect(new RectF(0f, 0f, wPx, hPx), rPx, rPx, paint);

        // Fill pill clamped [0..1]
        float clamped = Math.max(0f, Math.min(1f, progress01));
        if (clamped > 0.01f) {
            float fillW = Math.max(hPx, wPx * clamped);
            paint.setColor(fillColor);
            canvas.drawRoundRect(new RectF(0f, 0f, Math.min(wPx, fillW), hPx), rPx, rPx, paint);
        }

        return bmp;
    }

    private static Bitmap drawRoundedRectBitmap(
        int wPx,
        int hPx,
        float rPx,
        int fillColor,
        int borderColor,
        float strokePx
    ) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        float inset = strokePx > 0f ? strokePx / 2f : 0f;
        RectF rect = new RectF(inset, inset, wPx - inset, hPx - inset);

        if (Color.alpha(fillColor) > 0) {
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(fillColor);
            canvas.drawRoundRect(rect, rPx, rPx, paint);
        }

        if (strokePx > 0f && Color.alpha(borderColor) > 0) {
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(strokePx);
            paint.setColor(borderColor);
            canvas.drawRoundRect(rect, rPx, rPx, paint);
        }

        return bmp;
    }
}
