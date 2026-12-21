package br.com.horizontedesaldos.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure Java + AndroidX Core local notification scheduler for Horizonte de Saldos.
 * Uses AlarmManager.setAndAllowWhileIdle (no restricted SCHEDULE_EXACT_ALARM needed),
 * persists schedule JSON in SharedPreferences for reboot resilience, and builds
 * deep-link PendingIntents directly into MainActivity.
 */
public final class NotificationScheduler {
    public static final String PREFS_NAME = "HorizonteNotificationPrefs";
    public static final String KEY_SCHEDULE_JSON = "schedule_json";
    public static final String KEY_SCHEDULED_IDS = "scheduled_ids";

    public static final String ACTION_SHOW_NOTIFICATION =
        "br.com.horizontedesaldos.app.ACTION_SHOW_NOTIFICATION";

    public static final String EXTRA_ID = "notif_id";
    public static final String EXTRA_CHANNEL_ID = "notif_channel_id";
    public static final String EXTRA_TITLE = "notif_title";
    public static final String EXTRA_BODY = "notif_body";
    public static final String EXTRA_ACTION = "notif_action";
    public static final String EXTRA_TARGET_DATE = "notif_target_date";

    public static final String CHANNEL_CONTAS = "horizonte_contas";
    public static final String CHANNEL_DIARIO = "horizonte_diario";
    public static final String CHANNEL_SEMAFORO = "horizonte_semaforo";

    private static final int ACCENT_COLOR = 0xFFFF6B35;
    private static final int TEST_NOTIFICATION_ID = 990001;

    private NotificationScheduler() {}

    public static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }

        NotificationChannel contas = new NotificationChannel(
            CHANNEL_CONTAS,
            "Contas e faturas",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        contas.setDescription("Lembretes de contas previstas e faturas de cartão próximas do vencimento.");

        NotificationChannel diario = new NotificationChannel(
            CHANNEL_DIARIO,
            "Check-in diário",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        diario.setDescription("Lembrete noturno para registrar os gastos do seu Diário.");

        NotificationChannel semaforo = new NotificationChannel(
            CHANNEL_SEMAFORO,
            "Alertas de saldo",
            NotificationManager.IMPORTANCE_HIGH
        );
        semaforo.setDescription("Avisos quando o semáforo de saldo entra em atenção ou negativo.");

        nm.createNotificationChannel(contas);
        nm.createNotificationChannel(diario);
        nm.createNotificationChannel(semaforo);
    }

    public static boolean canPostNotifications(Context context) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) {
            return false;
        }
        if (Build.VERSION.SDK_INT >= 33) {
            return ContextCompat.checkSelfPermission(context, "android.permission.POST_NOTIFICATIONS")
                == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    public static int scheduleAll(Context context, String scheduleJson) {
        ensureChannels(context);
        cancelScheduledAlarms(context);

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (scheduleJson == null || scheduleJson.trim().isEmpty()) {
            prefs.edit()
                .remove(KEY_SCHEDULE_JSON)
                .remove(KEY_SCHEDULED_IDS)
                .apply();
            return 0;
        }

        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return 0;
        }

        long now = System.currentTimeMillis();
        Set<String> scheduledIds = new HashSet<>();
        int scheduledCount = 0;

        try {
            JSONArray array = new JSONArray(scheduleJson);
            for (int i = 0; i < array.length(); i++) {
                JSONObject item = array.optJSONObject(i);
                if (item == null) continue;

                int id = item.optInt("id", 0);
                long triggerAtMs = item.optLong("triggerAtMs", 0L);
                String channelId = normalizeChannelId(item.optString("channelId", CHANNEL_CONTAS));
                String title = item.optString("title", "Horizonte de Saldos");
                String body = item.optString("body", "");
                String action = item.optString("action", "hoje");
                String targetDate = item.optString("targetDate", "");

                if (id == 0 || triggerAtMs <= now + 5_000L || body.trim().isEmpty()) {
                    continue;
                }

                Intent alarmIntent = new Intent(context, NotificationReceiver.class);
                alarmIntent.setAction(ACTION_SHOW_NOTIFICATION);
                alarmIntent.putExtra(EXTRA_ID, id);
                alarmIntent.putExtra(EXTRA_CHANNEL_ID, channelId);
                alarmIntent.putExtra(EXTRA_TITLE, title);
                alarmIntent.putExtra(EXTRA_BODY, body);
                alarmIntent.putExtra(EXTRA_ACTION, action);
                if (!targetDate.trim().isEmpty()) {
                    alarmIntent.putExtra(EXTRA_TARGET_DATE, targetDate.trim());
                }

                PendingIntent pi = PendingIntent.getBroadcast(
                    context,
                    id,
                    alarmIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );

                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                    } else {
                        alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                    }
                    scheduledIds.add(String.valueOf(id));
                    scheduledCount++;
                } catch (Exception ignored) {
                    // Never crash if device OEM limits background alarms
                }
            }

            prefs.edit()
                .putString(KEY_SCHEDULE_JSON, scheduleJson)
                .putStringSet(KEY_SCHEDULED_IDS, scheduledIds)
                .apply();
        } catch (Exception ignored) {
            // Invalid JSON payload; leave alarms cleared
        }

        return scheduledCount;
    }

    public static void rescheduleFromPrefs(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String savedJson = prefs.getString(KEY_SCHEDULE_JSON, null);
        if (savedJson != null && !savedJson.trim().isEmpty()) {
            scheduleAll(context, savedJson);
        }
    }

    public static void cancelAll(Context context) {
        cancelScheduledAlarms(context);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .remove(KEY_SCHEDULE_JSON)
            .remove(KEY_SCHEDULED_IDS)
            .apply();
        try {
            NotificationManagerCompat.from(context).cancelAll();
        } catch (Exception ignored) {
            // Ignore
        }
    }

    private static void cancelScheduledAlarms(Context context) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return;
        }
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Set<String> oldIds = prefs.getStringSet(KEY_SCHEDULED_IDS, null);
        if (oldIds == null || oldIds.isEmpty()) {
            return;
        }

        for (String idStr : oldIds) {
            try {
                int id = Integer.parseInt(idStr);
                Intent intent = new Intent(context, NotificationReceiver.class);
                intent.setAction(ACTION_SHOW_NOTIFICATION);
                PendingIntent pi = PendingIntent.getBroadcast(
                    context,
                    id,
                    intent,
                    PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
                );
                if (pi != null) {
                    alarmManager.cancel(pi);
                    pi.cancel();
                }
            } catch (Exception ignored) {
                // Ignore malformed IDs
            }
        }
    }

    public static boolean showNotification(
        Context context,
        int id,
        String channelId,
        String title,
        String body,
        String action,
        String targetDate
    ) {
        ensureChannels(context);
        if (!canPostNotifications(context)) {
            return false;
        }

        String resolvedChannel = normalizeChannelId(channelId);
        String safeTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "Horizonte de Saldos";
        String safeBody = (body != null) ? body.trim() : "";
        String safeAction = (action != null && !action.trim().isEmpty()) ? action.trim() : "hoje";

        Intent tapIntent = new Intent(context, MainActivity.class);
        tapIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        tapIntent.putExtra(WidgetBridgePlugin.EXTRA_SHORTCUT_ACTION, safeAction);
        if (targetDate != null && !targetDate.trim().isEmpty()) {
            tapIntent.putExtra(WidgetBridgePlugin.EXTRA_SHORTCUT_DATE, targetDate.trim());
        }

        PendingIntent contentIntent = PendingIntent.getActivity(
            context,
            id,
            tapIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        int priority = CHANNEL_SEMAFORO.equals(resolvedChannel)
            ? NotificationCompat.PRIORITY_HIGH
            : NotificationCompat.PRIORITY_DEFAULT;

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, resolvedChannel)
            .setSmallIcon(R.drawable.ic_stat_horizonte)
            .setColor(ACCENT_COLOR)
            .setContentTitle(safeTitle)
            .setContentText(safeBody)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(safeBody))
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(priority)
            .setContentIntent(contentIntent);

        try {
            NotificationManagerCompat.from(context).notify(id, builder.build());
            return true;
        } catch (SecurityException ignored) {
            return false;
        }
    }

    public static boolean showTestNotification(Context context) {
        return showNotification(
            context,
            TEST_NOTIFICATION_ID,
            CHANNEL_CONTAS,
            "Horizonte de Saldos",
            "Notificações inteligentes ativas! Toque para abrir seu saldo de hoje.",
            "hoje",
            null
        );
    }

    private static String normalizeChannelId(String channelId) {
        if (CHANNEL_DIARIO.equals(channelId)) {
            return CHANNEL_DIARIO;
        }
        if (CHANNEL_SEMAFORO.equals(channelId)) {
            return CHANNEL_SEMAFORO;
        }
        return CHANNEL_CONTAS;
    }
}
