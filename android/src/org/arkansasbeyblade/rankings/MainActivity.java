package org.arkansasbeyblade.rankings;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.TextView;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Shows the saved copy of the rankings website, with a Refresh button that pulls the newest one. */
public final class MainActivity extends Activity {
    private static final String TAG = "BeybladeRanks";
    private static final String ZIP_URL =
            "https://codeload.github.com/GaaraOfBenton10/Arkansas-State-Beyblade-Ranking/zip/refs/heads/main";

    /** Address the saved site is shown under. Google reserves this name for apps, so it is never a real site. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/" + SiteStore.INDEX;

    private static final long AUTO_REFRESH_MS = 10 * 60 * 1000;
    private static final String STATE_URL = "url";

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private SiteStore store;
    private WebView web;
    private TextView rankingsDate;
    private TextView status;
    private Button refresh;
    private boolean refreshing;
    private long lastSuccess = -1;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.main);
        web = findViewById(R.id.web);
        rankingsDate = findViewById(R.id.rankings_date);
        status = findViewById(R.id.status);
        refresh = findViewById(R.id.refresh);

        store = new SiteStore(new File(getFilesDir(), "site"),
                path -> getAssets().open("site/" + path), ZIP_URL);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.setBackgroundColor(getColor(R.color.background));
        web.setWebViewClient(new SiteClient());

        refresh.setOnClickListener(v -> startRefresh());
        status.setText(R.string.status_saved);
        showRankingsDate();
        String url = state == null ? null : state.getString(STATE_URL);
        web.loadUrl(url == null ? HOME : url);
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (lastSuccess < 0 || SystemClock.elapsedRealtime() - lastSuccess > AUTO_REFRESH_MS) startRefresh();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString(STATE_URL, web.getUrl());
    }

    @Override
    protected void onDestroy() {
        worker.shutdown();
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    private void startRefresh() {
        if (refreshing) return;
        refreshing = true;
        refresh.setEnabled(false);
        refresh.setText(R.string.refreshing);
        status.setText(R.string.status_checking);
        worker.execute(() -> {
            Boolean changed = null;
            try {
                changed = store.refresh();
            } catch (IOException e) {
                Log.w(TAG, "Refresh failed", e);
            }
            Boolean result = changed;
            runOnUiThread(() -> finishRefresh(result));
        });
    }

    /** @param changed whether there was anything new, or null if the refresh failed */
    private void finishRefresh(Boolean changed) {
        if (isDestroyed()) return;
        refreshing = false;
        refresh.setEnabled(true);
        refresh.setText(R.string.refresh);
        if (changed == null) {
            status.setText(R.string.status_failed);
            return;
        }
        lastSuccess = SystemClock.elapsedRealtime();
        String now = format(Instant.now(), "h:mm a");
        status.setText(getString(changed ? R.string.status_updated : R.string.status_current, now));
        if (changed) {
            showRankingsDate();
            web.reload();
        }
    }

    private void showRankingsDate() {
        String at = store.generatedAt();
        String text = "";
        if (at != null) {
            try {
                text = getString(R.string.rankings_date, format(Instant.parse(at), "MMM d, h:mm a"));
            } catch (DateTimeParseException e) {
                Log.w(TAG, "Unreadable date in rankings: " + at);
            }
        }
        rankingsDate.setText(text);
    }

    private static String format(Instant time, String pattern) {
        return DateTimeFormatter.ofPattern(pattern, Locale.US).withZone(ZoneId.systemDefault()).format(time);
    }

    private static String mimeType(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg":
            case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "ico": return "image/x-icon";
            case "woff2": return "font/woff2";
            default: return "application/octet-stream";
        }
    }

    /** Serves the saved site to the web view and sends outside links, such as brackets, to the browser. */
    private final class SiteClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!HOST.equals(url.getHost())) return null;
            String path = url.getPath() == null ? "" : url.getPath().replaceFirst("^/", "");
            if (path.isEmpty()) path = SiteStore.INDEX;
            Map<String, String> headers = Collections.singletonMap("Cache-Control", "no-store");
            try {
                return new WebResourceResponse(mimeType(path), "utf-8", 200, "OK", headers, store.open(path));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers,
                        new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (HOST.equals(url.getHost())) return false;
            if ("https".equals(url.getScheme())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (ActivityNotFoundException e) {
                    Log.w(TAG, "No app can open " + url);
                }
            }
            return true;
        }
    }
}
