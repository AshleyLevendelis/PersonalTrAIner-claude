package uk.co.personaltrainerapp;

import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugin (live steps during a recorded workout), registered before the bridge starts.
        registerPlugin(StepCounterPlugin.class);
        // The watch app's link (27 Nov 2026, docs/plans/watch-app.md).
        registerPlugin(WatchBridgePlugin.class);
        // The coach's listen button with the phone's own voice (his device test, 29 Nov 2026, W4).
        registerPlugin(SpeechPlugin.class);
        super.onCreate(savedInstanceState);
        fitBetweenTheSystemBars();
        backGoesBackInTheApp();
    }

    /**
     * THE PHONE'S BACK CLOSES WHAT IS OPEN, NOT THE APP (his device test, 29 Nov 2026, B4; his 18 Nov ruling,
     * src/lib/back-closes.ts). Every sheet and screen drawn over the app takes one step in the web view's history, and
     * the web side closes the top one when that step is taken back (popstate). Without this the activity simply
     * finished on Back, so the history never moved. Back now takes the web view's step while it has one, and only at
     * the first page leaves the app as any app does.
     */
    private void backGoesBackInTheApp() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = bridge == null ? null : bridge.getWebView();
                if (web != null && web.canGoBack()) {
                    web.goBack();
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    /**
     * THE APP SITS BETWEEN THE STATUS BAR AND THE NAVIGATION BAR (his device test, 29 Nov 2026, B5: the tour's Next
     * under the phone's Back, Profile's "Make the report" half covered, the page showing through the clock). Android 15
     * draws every app edge to edge, and the web side's safe-area padding did not reach every screen, so the shell keeps
     * the page clear of both bars itself: the web view is padded by the bars (and by the keyboard while it is up), and
     * is told there is nothing to avoid, so no screen pads twice. The bars show the window colour behind them
     * (styles.xml) with light icons (capacitor.config.ts, SystemBars). Set after the bridge starts, so this listener
     * replaces Capacitor's own (which injected the CSS that failed at start).
     */
    private void fitBetweenTheSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        View decor = getWindow().getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(decor, (v, insets) -> {
            int barsAndCutout = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
            Insets bars = insets.getInsets(barsAndCutout);
            Insets keyboard = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
            return new WindowInsetsCompat.Builder(insets)
                .setInsets(barsAndCutout, Insets.NONE)
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                .build();
        });
        ViewCompat.requestApplyInsets(decor);
    }
}
