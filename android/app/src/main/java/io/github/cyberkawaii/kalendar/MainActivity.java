package io.github.cyberkawaii.kalendar;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(KWidgetPlugin.class); // ponte per il widget "Prossimo evento"
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
