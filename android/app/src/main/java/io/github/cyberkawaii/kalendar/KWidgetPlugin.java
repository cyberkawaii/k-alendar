package io.github.cyberkawaii.kalendar;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Ponte tra l'app (JavaScript) e il widget: l'app manda i prossimi eventi dei tuoi artisti,
 * qui si salvano sul telefono e il widget si ridisegna. Niente esce dal telefono.
 */
@CapacitorPlugin(name = "KWidget")
public class KWidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        try {
            String items = call.getString("items", "[]");
            String lang = call.getString("lang", "en");
            String style = call.getString("style", "{}"); // aspetto scelto in Impostazioni → Widget
            Context ctx = getContext();
            ctx.getSharedPreferences(KWidgetProvider.PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KWidgetProvider.KEY_ITEMS, items)
                .putString(KWidgetProvider.KEY_LANG, lang)
                .putString(KWidgetProvider.KEY_STYLE, style)
                .apply();
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, KWidgetProvider.class));
            if (ids.length > 0) KWidgetProvider.render(ctx, mgr, ids);
            call.resolve();
        } catch (Exception e) {
            call.reject("Widget update failed", e);
        }
    }
}
