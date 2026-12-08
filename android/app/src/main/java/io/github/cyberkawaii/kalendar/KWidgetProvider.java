package io.github.cyberkawaii.kalendar;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Widget "Prossimo evento": il conto alla rovescia per il prossimo evento dei tuoi artisti
 * (con tutti gli eventi di quel giorno) e, se il widget è alto abbastanza, i giorni con eventi
 * della settimana. Gli eventi li prepara l'app (KWidgetPlugin); qui si sceglie cosa mostrare.
 * Si ridisegna quando l'app manda dati nuovi, quando lo si ridimensiona e da solo ogni 30 minuti.
 */
public class KWidgetProvider extends AppWidgetProvider {

    static final String PREFS = "kalendar_widget";
    static final String KEY_ITEMS = "items";
    static final String KEY_LANG = "lang";
    static final int[] DAY_ROWS = { R.id.w_d0, R.id.w_d1, R.id.w_d2, R.id.w_d3, R.id.w_d4, R.id.w_d5, R.id.w_d6 };

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        render(ctx, mgr, ids);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, Bundle opts) {
        render(ctx, mgr, new int[] { id });
    }

    static String label(JSONObject o) {
        String time = o.optString("h", "");
        return time.isEmpty() ? o.optString("t", "") : o.optString("t", "") + " " + time;
    }

    static void render(Context ctx, AppWidgetManager mgr, int[] ids) {
        boolean it = "it".equals(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_LANG, "en"));
        Locale locale = it ? Locale.ITALIAN : Locale.ENGLISH;
        LocalDate today = LocalDate.now();
        LocalDate weekEnd = today.plusDays(6);
        // eventi da oggi in poi, raggruppati per giorno (in ordine)
        TreeMap<LocalDate, List<JSONObject>> byDay = new TreeMap<>();
        try {
            JSONArray list = new JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_ITEMS, "[]"));
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.getJSONObject(i);
                LocalDate d = LocalDate.parse(o.getString("d"));
                if (d.isBefore(today)) continue;
                byDay.computeIfAbsent(d, k -> new ArrayList<>()).add(o);
            }
        } catch (Exception e) {
            byDay.clear();
        }

        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_kalendar);
            // quante righe della settimana entrano: dipende dall'altezza del widget
            Bundle opts = mgr.getAppWidgetOptions(id);
            int h = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            int w = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            int rows = Math.max(0, (h - 150) / 18); // righe di testo disponibili per la settimana
            int perLine = Math.max(20, (w - 28) / 7); // caratteri che stanno in una riga (circa)
            for (int r : DAY_ROWS) v.setViewVisibility(r, View.GONE);
            v.setViewVisibility(R.id.w_week, View.GONE);
            v.setViewVisibility(R.id.w_next, View.GONE);

            if (byDay.isEmpty()) {
                v.setTextViewText(R.id.w_count, "\u266a");
                v.setTextViewText(R.id.w_unit, "");
                v.setTextViewText(R.id.w_title, it ? "Nessun evento in arrivo" : "No upcoming events");
                v.setTextViewText(R.id.w_date, it ? "Apri l'app per scegliere i tuoi artisti" : "Open the app to choose your artists");
            } else {
                try {
                    LocalDate d = byDay.firstKey();
                    List<JSONObject> first = byDay.get(d);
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
                    // tutti gli eventi di quel giorno, uno per riga (al massimo 2 righe, poi "+N")
                    StringBuilder title = new StringBuilder(label(first.get(0)));
                    if (first.size() == 2) title.append("\n").append(label(first.get(1)));
                    else if (first.size() > 2) title.append("\n").append(it ? "+" + (first.size() - 1) + " altri" : "+" + (first.size() - 1) + " more");
                    v.setTextViewText(R.id.w_title, title.toString());
                    v.setTextViewText(R.id.w_date, d.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.FULL).withLocale(locale)));

                    if (first.size() > 1) rows -= 1; // in alto il titolo occupa due righe
                    if (rows > 0) {
                        // la settimana: i giorni con eventi da oggi a 6 giorni da oggi, escluso quello già in alto
                        DateTimeFormatter dayFmt = DateTimeFormatter.ofPattern("EEE d", locale);
                        int n = 0;
                        for (Map.Entry<LocalDate, List<JSONObject>> e : byDay.entrySet()) {
                            if (e.getKey().isAfter(weekEnd) || n >= DAY_ROWS.length || rows <= 0) break;
                            if (e.getKey().equals(d)) continue;
                            StringBuilder line = new StringBuilder();
                            for (JSONObject o : e.getValue()) {
                                if (line.length() > 0) line.append(" \u00b7 ");
                                line.append(o.optString("t", ""));
                            }
                            String day = e.getKey().format(dayFmt);
                            day = day.substring(0, 1).toUpperCase(locale) + day.substring(1);
                            String text = day + "  " + line;
                            // il giorno va a capo se non ci sta: si usano le righe che restano
                            int need = (text.length() + perLine - 1) / perLine;
                            int use = Math.min(need, rows);
                            rows -= use;
                            v.setTextViewText(DAY_ROWS[n], text);
                            v.setInt(DAY_ROWS[n], "setMaxLines", Math.max(1, use));
                            v.setViewVisibility(DAY_ROWS[n], View.VISIBLE);
                            n++;
                        }
                        v.setTextViewText(R.id.w_week, n > 0 ? (it ? "QUESTA SETTIMANA" : "THIS WEEK") : (it ? "Nient'altro questa settimana" : "Nothing else this week"));
                        v.setViewVisibility(R.id.w_week, View.VISIBLE);
                    } else {
                        // widget piccolo: solo il giorno con eventi successivo
                        Map.Entry<LocalDate, List<JSONObject>> after = byDay.higherEntry(d);
                        if (after != null) {
                            String w2 = after.getKey().format(DateTimeFormatter.ofPattern("d MMM", locale));
                            int more = after.getValue().size() - 1;
                            String extra = more > 0 ? " +" + more : "";
                            v.setTextViewText(R.id.w_next, (it ? "Poi: " : "Then: ") + after.getValue().get(0).optString("t", "") + extra + " \u00b7 " + w2);
                            v.setViewVisibility(R.id.w_next, View.VISIBLE);
                        }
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
            mgr.updateAppWidget(id, v);
        }
    }
}
