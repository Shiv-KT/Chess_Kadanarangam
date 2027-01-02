package app.kadanarangam.chess;

import android.annotation.TargetApi;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.AtomicFile;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.textclassifier.TextClassifier;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/** Shows the bundled game. It only ever loads files from inside the app. */
public class MainActivity extends Activity {
    private static final String HOME = "file:///android_asset/www/index.html";
    private static final String AUTHOR = "https://www.linkedin.com/in/shivtumma/";
    private static final String WEBSITE = "https://shiv-kt.github.io/Chess_Kadanarangam/";
    private static final int DAY = Color.rgb(0xBF, 0xE4, 0xFF);
    private static final int NIGHT = Color.rgb(0x1B, 0x18, 0x40);

    // Shared by every instance, so a restarted screen reads what the last one wrote.
    private static final ConcurrentHashMap<String, String> SAVED = new ConcurrentHashMap<>();
    private static final ExecutorService DISK = Executors.newSingleThreadExecutor();
    private static volatile Future<?> lastWrite;

    private FrameLayout frame;
    private WebView web;
    private boolean showing;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        frame = new FrameLayout(this);
        frame.setBackgroundColor(DAY);
        // Keep the game clear of the status bar, camera notch, gesture bar and keyboard.
        frame.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                if (Build.VERSION.SDK_INT >= 30) {
                    Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    v.setPadding(i.left, i.top, i.right, i.bottom);
                    return WindowInsets.CONSUMED;
                }
                v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
                return in.consumeSystemWindowInsets();
            }
        });
        setContentView(frame);
        openGame();
    }

    private void openGame() {
        try {
            web = new WebView(this);
        } catch (RuntimeException e) {
            // Android System WebView is switched off or being updated.
            web = null;
            TextView help = new TextView(this);
            help.setText(R.string.no_webview);
            help.setTextSize(20);
            int pad = (int) (24 * getResources().getDisplayMetrics().density);
            help.setPadding(pad, pad, pad, pad);
            frame.removeAllViews();
            frame.addView(help);
            return;
        }
        frame.removeAllViews();
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(true);
        web.setLongClickable(false);
        web.setOnLongClickListener(new View.OnLongClickListener() {
            @Override
            public boolean onLongClick(View v) {
                // Text boxes keep their paste menu; nothing else reacts to a long press.
                return web.getHitTestResult().getType() != WebView.HitTestResult.EDIT_TEXT_TYPE;
            }
        });
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setBlockNetworkLoads(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setSaveFormData(false);
        // The name boxes must not offer a way into other apps.
        s.setDisabledActionModeMenuItems(WebSettings.MENU_ITEM_SHARE | WebSettings.MENU_ITEM_WEB_SEARCH | WebSettings.MENU_ITEM_PROCESS_TEXT);
        if (Build.VERSION.SDK_INT >= 26) web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        if (Build.VERSION.SDK_INT >= 27) web.setTextClassifier(TextClassifier.NO_OP);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new GameClient());
        frame.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        web.loadUrl(HOME);
    }

    private final class GameClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return true; // The game never leaves its own page.
        }

        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView v, String url) {
            return true;
        }

        @Override
        @TargetApi(26)
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            // Low memory can kill the page. Open it again; the game was saved after each move.
            if (v != web) return true;
            frame.removeView(web);
            web.destroy();
            web = null;
            // In the background, wait until the child comes back.
            if (showing && !isFinishing()) openGame();
            return true;
        }
    }

    /** The few things the page asks the phone to do. */
    private final class Bridge {
        @JavascriptInterface
        public String load(String key) {
            String s = SAVED.get(key);
            if (s != null) return s;
            try {
                s = new String(fileFor(key).readFully(), StandardCharsets.UTF_8);
                SAVED.putIfAbsent(key, s);
                return s;
            } catch (IOException e) {
                return null; // First start: nothing saved yet.
            }
        }

        @JavascriptInterface
        public void save(final String key, String value) {
            if (value == null) return;
            SAVED.put(key, value);
            final AtomicFile f = fileFor(key);
            lastWrite = DISK.submit(new Runnable() {
                @Override
                public void run() {
                    FileOutputStream out = null;
                    try {
                        out = f.startWrite();
                        out.write(SAVED.get(key).getBytes(StandardCharsets.UTF_8));
                        f.finishWrite(out);
                    } catch (IOException e) {
                        if (out != null) f.failWrite(out); // Keeps the last good copy.
                    }
                }
            });
        }

        @JavascriptInterface
        public void buzz(final String kind) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (web != null) web.performHapticFeedback("strong".equals(kind) ? HapticFeedbackConstants.LONG_PRESS : HapticFeedbackConstants.VIRTUAL_KEY);
                }
            });
        }

        @JavascriptInterface
        public void awake(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        /** Opens the author's page in the phone's browser. The page asks a grown-up first. */
        @JavascriptInterface
        public void author() {
            browse(AUTHOR);
        }

        /** Opens the game's website, where a newer version may be. The page asks a grown-up first. */
        @JavascriptInterface
        public void website() {
            browse(WEBSITE);
        }

        @JavascriptInterface
        public void night(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    colourBars(on);
                }
            });
        }
    }

    /** Only for the two fixed addresses above. The page cannot call this or name an address. */
    private void browse(final String address) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(address)));
                } catch (ActivityNotFoundException e) {
                    // No browser on this phone.
                }
            }
        });
    }

    private AtomicFile fileFor(String key) {
        return new AtomicFile(new File(getFilesDir(), key.replaceAll("[^A-Za-z0-9._-]", "_") + ".json"));
    }

    @SuppressWarnings("deprecation")
    private void colourBars(boolean night) {
        int c = night ? NIGHT : DAY;
        Window w = getWindow();
        frame.setBackgroundColor(c);
        w.setStatusBarColor(c);
        // Android 11 mixes this older flag with the newer controller, so set both.
        View d = w.getDecorView();
        int f = d.getSystemUiVisibility();
        d.setSystemUiVisibility(night ? f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        if (Build.VERSION.SDK_INT >= 30) {
            w.setNavigationBarColor(c);
            WindowInsetsController k = w.getInsetsController();
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (k != null) k.setSystemBarsAppearance(night ? 0 : light, light);
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        web.evaluateJavascript("(function(){return !!(window.KR&&KR.back());})()", new android.webkit.ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        showing = false;
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        showing = true;
        if (web == null) openGame();
        else web.onResume();
    }

    @Override
    protected void onStop() {
        super.onStop();
        Future<?> f = lastWrite;
        if (f == null) return;
        try {
            f.get(1500, TimeUnit.MILLISECONDS);
        } catch (Exception e) {
            // The write carries on by itself; do not hold up the phone.
        }
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        frame.requestApplyInsets();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            frame.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
