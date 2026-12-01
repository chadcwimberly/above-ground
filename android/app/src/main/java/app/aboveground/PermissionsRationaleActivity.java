package app.aboveground;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/**
 * Shown when someone asks Health Connect why Above Ground wants its health permission: opens the privacy policy's
 * Health Connect section in the browser, then closes.
 */
public class PermissionsRationaleActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://aboveground.app/privacy/#health-connect")));
        } catch (Exception ignored) {
        }
        finish();
    }
}
