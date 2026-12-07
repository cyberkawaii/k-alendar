package io.github.cyberkawaii.kalendar;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Widget "Prossimo evento": il conto alla rovescia per il prossimo evento dei tuoi artisti.
 * Gli eventi li prepara l'app (KWidgetPlugin); qui si sceglie il primo da oggi in poi e si contano i giorni.
 * Si ridisegna quando l'app manda dati nuovi e da solo ogni 30 minuti (così a mezzanotte il conto scende).
 */
public class KWidgetProvider extends AppWidgetProvider {

    static final String PREFS = "kalendar_widget";
    static final String KEY_ITEMS = "items";
    static final String KEY_LANG = "lang";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        render(ctx, mgr, ids);
    }

    static void render(Context ctx, AppWidgetManager mgr, int[] ids) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_kalendar);
        boolean it = "it".equals(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_LANG, "en"));
        Locale locale = it ? Locale.ITALIAN : Locale.ENGLISH;
        LocalDate today = LocalDate.now();
        JSONObject next = null;
        JSONObject after = null;
        try {
            JSONArray list = new JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_ITEMS, "[]"));
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.getJSONObject(i);
                if (LocalDate.parse(o.getString("d")).isBefore(today)) continue;
                if (next == null) next = o;
                else {
                    after = o;
                    break;
                }
            }
        } catch (Exception e) {
            next = null;
        }

        if (next == null) {
            v.setTextViewText(R.id.w_count, "♪");
            v.setTextViewText(R.id.w_unit, "");
            v.setTextViewText(R.id.w_title, it ? "Nessun evento in arrivo" : "No upcoming events");
            v.setTextViewText(R.id.w_date, it ? "Apri l'app per scegliere i tuoi artisti" : "Open the app to choose your artists");
            v.setViewVisibility(R.id.w_next, View.GONE);
        } else {
            try {
                LocalDate d = LocalDate.parse(next.getString("d"));
                long days = ChronoUnit.DAYS.between(today, d);
                if (days == 0) {
                    v.setTextViewText(R.id.w_count, it ? "Oggi" : "Today");
                    v.setTextViewText(R.id.w_unit, "");
                } else if (days == 1) {
                    v.setTextViewText(R.id.w_count, it ? "Domani" : "Tomorrow");
                    v.setTextViewText(R.id.w_unit, "");
                } else {
                    v.setTextViewText(R.id.w_count, String.valueOf(days));
                    v.setTextViewText(R.id.w_unit, it ? "giorni" : "days");
                }
                v.setTextViewText(R.id.w_title, next.optString("t", ""));
                String when = d.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG).withLocale(locale));
                String time = next.optString("h", "");
                v.setTextViewText(R.id.w_date, time.isEmpty() ? when : when + " · " + time);
                if (after != null) {
                    LocalDate d2 = LocalDate.parse(after.getString("d"));
                    String w2 = d2.format(DateTimeFormatter.ofPattern("d MMM", locale));
                    v.setTextViewText(R.id.w_next, (it ? "Poi: " : "Then: ") + after.optString("t", "") + " · " + w2);
                    v.setViewVisibility(R.id.w_next, View.VISIBLE);
                } else {
                    v.setViewVisibility(R.id.w_next, View.GONE);
                }
            } catch (Exception e) {
                v.setTextViewText(R.id.w_title, "K-alendar");
            }
        }

        // tocco sul widget: si apre l'app
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);

        for (int id : ids) mgr.updateAppWidget(id, v);
    }
}
