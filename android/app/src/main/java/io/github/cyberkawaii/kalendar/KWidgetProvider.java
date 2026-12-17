package io.github.cyberkawaii.kalendar;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.StyleSpan;
import android.util.TypedValue;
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
    static final String KEY_STYLE = "style";
    // colori di partenza (viola-rosa dell'app), se non è stato scelto niente
    static final String[] DEFAULT_BG = { "#7C3AED", "#C026D3", "#EC4899" };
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

    static int withAlpha(int color, float a) {
        return Color.argb(Math.round(Color.alpha(color) * a), Color.red(color), Color.green(color), Color.blue(color));
    }

    static int shade(int c, float f) {
        return Color.rgb(Math.round(Color.red(c) * f), Math.round(Color.green(c) * f), Math.round(Color.blue(c) * f));
    }

    static boolean isLight(int c) {
        return (0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)) / 255 > 0.55;
    }

    // sfondo disegnato a mano: sfumatura nei colori scelti, trasparenza e angoli come in Impostazioni
    static Bitmap background(Context ctx, int wDp, int hDp, int[] colors, float alpha, float radiusDp) {
        float dens = ctx.getResources().getDisplayMetrics().density;
        // limite sia in larghezza sia in altezza: evita di superare il limite di memoria di Android sui widget alti
        float maxPx = 480f;
        float scale = Math.min(dens, Math.min(maxPx / Math.max(1, wDp), maxPx / Math.max(1, hDp)));
        int bw = Math.max(1, Math.round(wDp * scale));
        int bh = Math.max(1, Math.round(hDp * scale));
        Bitmap bmp = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        int[] cols = new int[colors.length];
        for (int i = 0; i < colors.length; i++) cols[i] = withAlpha(colors[i], alpha);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setShader(new LinearGradient(0, 0, bw, bh, cols, null, Shader.TileMode.CLAMP));
        float r = radiusDp * scale;
        c.drawRoundRect(new RectF(0, 0, bw, bh), r, r, paint);
        return bmp;
    }

    static void render(Context ctx, AppWidgetManager mgr, int[] ids) {
        boolean it = "it".equals(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_LANG, "en"));
        JSONObject style;
        try {
            style = new JSONObject(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_STYLE, "{}"));
        } catch (Exception e) {
            style = new JSONObject();
        }
        float alpha = (float) Math.max(0.2, Math.min(1, style.optDouble("alpha", 100) / 100));
        float sc = (float) Math.max(0.7, Math.min(1.4, style.optDouble("scale", 1)));
        float radius = (float) Math.max(0, Math.min(48, style.optDouble("radius", 24)));
        boolean showHead = style.optBoolean("head", true);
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

        int[] bg = new int[3];
        int text;
        try {
            JSONArray arr = style.optJSONArray("bg");
            if (arr != null && arr.length() == 3) {
                for (int i = 0; i < 3; i++) bg[i] = Color.parseColor(arr.getString(i));
                text = Color.parseColor(style.optString("text", "#FFFFFF"));
            } else {
                // stile "artista": il colore dell'artista del prossimo evento, scurito verso il basso
                String ac = "";
                if (!byDay.isEmpty()) for (JSONObject o : byDay.firstEntry().getValue()) {
                    ac = o.optString("c", "");
                    if (!ac.isEmpty()) break;
                }
                if (style.isNull("bg") && style.has("bg") && ac.matches("#[0-9a-fA-F]{6}")) {
                    int base = Color.parseColor(ac);
                    bg = new int[] { base, shade(base, 0.85f), shade(base, 0.7f) };
                    text = isLight(bg[1]) ? Color.parseColor("#1F1B2E") : Color.WHITE;
                } else {
                    for (int i = 0; i < 3; i++) bg[i] = Color.parseColor(DEFAULT_BG[i]);
                    text = Color.WHITE;
                }
            }
        } catch (Exception e) {
            for (int i = 0; i < 3; i++) bg[i] = Color.parseColor(DEFAULT_BG[i]);
            text = Color.WHITE;
        }
        int sub = withAlpha(text, 0.85f);
        int soft = withAlpha(text, 0.75f);

        for (int id : ids) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_kalendar);
            // colori, grandezza del testo e scritta in alto, come scelti in Impostazioni → Widget
            int[][] texts = { { R.id.w_head, 12 }, { R.id.w_count, 32 }, { R.id.w_unit, 14 }, { R.id.w_title, 15 }, { R.id.w_date, 12 }, { R.id.w_next, 11 }, { R.id.w_week, 11 } };
            for (int[] tx : texts) v.setTextViewTextSize(tx[0], TypedValue.COMPLEX_UNIT_SP, tx[1] * sc);
            for (int r : DAY_ROWS) {
                v.setTextViewTextSize(r, TypedValue.COMPLEX_UNIT_SP, 12 * sc);
                v.setTextColor(r, text);
            }
            v.setTextColor(R.id.w_count, text);
            v.setTextColor(R.id.w_title, text);
            v.setTextColor(R.id.w_head, sub);
            v.setTextColor(R.id.w_unit, sub);
            v.setTextColor(R.id.w_date, sub);
            v.setTextColor(R.id.w_next, soft);
            v.setTextColor(R.id.w_week, soft);
            v.setViewVisibility(R.id.w_head, showHead ? View.VISIBLE : View.GONE);
            // quante righe della settimana entrano: dipende dall'altezza del widget
            Bundle opts = mgr.getAppWidgetOptions(id);
            int h = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            int w = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            // righe di testo disponibili per la settimana (la parte in alto è più bassa senza la scritta "K-alendar")
            int top = Math.round((showHead ? 150 : 132) * sc);
            int rows = Math.max(0, Math.round((h - top) / (17 * sc)));
            int perLine = Math.max(20, Math.round((w - 28) * 10 / (58 * sc))); // caratteri che stanno in una riga (circa 5,8dp l'uno)
            v.setImageViewBitmap(R.id.w_bg, background(ctx, w > 0 ? w : 250, h > 0 ? h : 180, bg, alpha, radius));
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

                    if (first.size() > 1 || label(first.get(0)).length() > perLine) rows -= 1; // in alto il titolo occupa due righe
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
                            // il giorno in grassetto e pieno, gli eventi un po' più leggeri: si distinguono a colpo d'occhio
                            SpannableStringBuilder row = new SpannableStringBuilder(day);
                            row.setSpan(new StyleSpan(Typeface.BOLD), 0, day.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                            row.append("  ");
                            int from = row.length();
                            row.append(line);
                            row.setSpan(new ForegroundColorSpan(sub), from, row.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                            // il giorno va a capo se non ci sta: usa solo le righe davvero rimaste (al massimo 3)
                            int need = (row.length() + perLine - 1) / perLine;
                            int maxLines = Math.min(3, rows);
                            rows -= Math.min(need, maxLines);
                            v.setTextViewText(DAY_ROWS[n], row);
                            v.setInt(DAY_ROWS[n], "setMaxLines", maxLines);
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
