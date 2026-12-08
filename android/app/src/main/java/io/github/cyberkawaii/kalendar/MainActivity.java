package io.github.cyberkawaii.kalendar;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(KWidgetPlugin.class); // ponte per il widget "Prossimo evento"
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // tasto Indietro del telefono: prima si chiude la scheda aperta (artista, evento...),
        // l'app si chiude solo se non c'è niente da chiudere
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    finish();
                    return;
                }
                getBridge().getWebView().evaluateJavascript("window.kBack ? window.kBack() : false", (res) -> {
                    if (!"true".equals(res)) finish();
                });
            }
        });
    }
}
