package com.leandrostanger.universidadelivre;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.util.Arrays;
import java.util.List;

public class MainActivity extends BridgeActivity {
    private static final String SHORTCUT_SCHEME = "universidadelivre";
    private static final String SHORTCUT_HOST = "shortcut";
    private static final List<String> SHORTCUT_ROUTES =
        Arrays.asList("library", "auditorium", "notes", "community", "profile");
    private static final String TAG = "MainActivity";
    private static final long EXIT_CONFIRMATION_WINDOW_MS = 2000;
    private boolean backPressInProgress;
    private long lastBackPressTime;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppInfoPlugin.class);
        registerPlugin(OfflineMediaPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        installWebViewInsets();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() == null ? null : getBridge().getWebView();
                if (webView == null) {
                    finish();
                    return;
                }
                if (backPressInProgress) return;

                backPressInProgress = true;
                webView.evaluateJavascript(
                    "window.__handleUniversidadeLivreAndroidBack"
                        + " ? window.__handleUniversidadeLivreAndroidBack() : false",
                    handled -> {
                        backPressInProgress = false;
                        if (isFinishing()) return;
                        if ("true".equals(handled)) {
                            lastBackPressTime = 0;
                            return;
                        }
                        if (webView.canGoBack()) {
                            webView.goBack();
                            lastBackPressTime = 0;
                            return;
                        }

                        if (!isHomePage(webView.getUrl())) {
                            webView.loadUrl(getBridge().getLocalUrl());
                            lastBackPressTime = 0;
                            return;
                        }

                        long now = System.currentTimeMillis();
                        if (now - lastBackPressTime <= EXIT_CONFIRMATION_WINDOW_MS) {
                            finish();
                        } else {
                            lastBackPressTime = now;
                            Toast.makeText(
                                MainActivity.this,
                                "Pressione voltar novamente para sair",
                                Toast.LENGTH_SHORT
                            ).show();
                        }
                    }
                );
            }
        });
        dispatchShortcutIntent(getIntent());
    }

    private boolean isHomePage(String url) {
        if (url == null || getBridge() == null) return false;
        Uri current = Uri.parse(url);
        Uri home = Uri.parse(getBridge().getLocalUrl());
        if (!java.util.Objects.equals(current.getScheme(), home.getScheme())
            || !java.util.Objects.equals(current.getAuthority(), home.getAuthority())) {
            return false;
        }

        String path = current.getPath();
        return path == null || path.isEmpty() || "/".equals(path) || "/index.html".equals(path);
    }

    private void installWebViewInsets() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        WebView webView = getBridge().getWebView();
        webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        ViewCompat.setOnApplyWindowInsetsListener(webView, (view, windowInsets) -> {
            Insets systemBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
            view.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom);
            return windowInsets;
        });
        ViewCompat.requestApplyInsets(webView);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        dispatchShortcutIntent(intent);
    }

    private void dispatchShortcutIntent(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null
            || !SHORTCUT_SCHEME.equalsIgnoreCase(data.getScheme())
            || !SHORTCUT_HOST.equalsIgnoreCase(data.getHost())) return;

        String route = data.getLastPathSegment();
        if (!SHORTCUT_ROUTES.contains(route)) return;
        if (getBridge() == null || getBridge().getWebView() == null) {
            Log.e(TAG, "Android shortcut was received before the Capacitor WebView was ready.");
            return;
        }

        WebView webView = getBridge().getWebView();
        String quotedRoute = JSONObject.quote(route);
        String script = "window.__UNIVERSIDADE_LIVRE_SHORTCUT__=" + quotedRoute
            + ";window.dispatchEvent(new CustomEvent('universidadeLivreShortcut',{detail:{route:"
            + quotedRoute + "}}));";
        Runnable dispatch = new Runnable() {
            private int attempts = 0;

            @Override
            public void run() {
                if (webView.getProgress() < 100 && attempts++ < 100) {
                    webView.postDelayed(this, 100);
                    return;
                }
                webView.evaluateJavascript(script, null);
            }
        };
        webView.post(dispatch);
    }
}
