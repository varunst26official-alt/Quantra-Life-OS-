package app.lifeos.commandcentre;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PersistentTimerPlugin.class);
        registerPlugin(GoogleDriveAuthPlugin.class);
        registerPlugin(LocalVaultPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
