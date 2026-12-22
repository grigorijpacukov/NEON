package app.neon.messenger;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends Activity {
    private static final int REQUEST_NOTIFICATIONS = 7412;
    private WebView webView;
    public final class NeonAndroidBridge {
        @JavascriptInterface public void requestPushPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    ActivityCompat.requestPermissions(MainActivity.this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQUEST_NOTIFICATIONS);
                } else sendFcmTokenToPage();
            });
        }
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(0xFF090910);
        getWindow().setNavigationBarColor(0xFF090910);
        webView = new WebView(this);
        webView.setBackgroundColor(0xFF090910);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(true);
        webView.addJavascriptInterface(new NeonAndroidBridge(), "NeonAndroid");
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri=request.getUrl();
                if ("grigorijpacukov.github.io".equals(uri.getHost()) && uri.getPath()!=null && uri.getPath().startsWith("/NEON/")) return false;
                if ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) { startActivity(new Intent(Intent.ACTION_VIEW,uri)); return true; }
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        setContentView(webView);
        if (state == null) webView.loadUrl("https://grigorijpacukov.github.io/NEON/");
        else webView.restoreState(state);
    }
    private void sendFcmTokenToPage() {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (!task.isSuccessful() || webView == null) return;
            String safe=org.json.JSONObject.quote(task.getResult());
            runOnUiThread(() -> webView.evaluateJavascript("window.onNativeFcmToken && window.onNativeFcmToken("+safe+");",null));
        });
    }
    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] grantResults) {
        super.onRequestPermissionsResult(requestCode,permissions,grantResults);
        if(requestCode==REQUEST_NOTIFICATIONS && grantResults.length>0 && grantResults[0]==PackageManager.PERMISSION_GRANTED) sendFcmTokenToPage();
    }
    @Override protected void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);if(webView!=null)webView.saveState(out);}
    @Override public void onBackPressed(){if(webView!=null&&webView.canGoBack())webView.goBack();else super.onBackPressed();}
    @Override protected void onDestroy(){if(webView!=null)webView.destroy();super.onDestroy();}
}
