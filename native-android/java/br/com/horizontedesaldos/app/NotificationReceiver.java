package br.com.horizontedesaldos.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Receives AlarmManager triggers to display local financial reminders
 * and reschedules persisted alerts after device reboot, app update, or clock changes.
 */
public class NotificationReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }

        String action = intent.getAction();
        if (action == null) {
            return;
        }

        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action)
            || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            NotificationScheduler.rescheduleFromPrefs(context);
            return;
        }

        if (NotificationScheduler.ACTION_SHOW_NOTIFICATION.equals(action)) {
            int id = intent.getIntExtra(NotificationScheduler.EXTRA_ID, 1001);
            String channelId = intent.getStringExtra(NotificationScheduler.EXTRA_CHANNEL_ID);
            String title = intent.getStringExtra(NotificationScheduler.EXTRA_TITLE);
            String body = intent.getStringExtra(NotificationScheduler.EXTRA_BODY);
            String shortcutAction = intent.getStringExtra(NotificationScheduler.EXTRA_ACTION);
            String targetDate = intent.getStringExtra(NotificationScheduler.EXTRA_TARGET_DATE);

            NotificationScheduler.showNotification(
                context,
                id,
                channelId,
                title,
                body,
                shortcutAction,
                targetDate
            );
        }
    }
}
