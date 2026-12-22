package app.neon.messenger;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.ContactsContract;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int REQUEST_CONTACTS = 4102;
    private WebView webView;

    public final class NeonAndroidBridge {
        @JavascriptInterface
        public void requestPushPermission() {
            runOnUiThread(() -> Toast.makeText(MainActivity.this,
                "Push-уведомления появятся в следующем обновлении NEON.",
                Toast.LENGTH_LONG).show());
        }

        @JavascriptInterface
        public void inviteContact(String phone, String message) {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(phone)));
                    intent.putExtra("sms_body", message);
                    startActivity(intent);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Не удалось открыть SMS.", Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void requestContacts() {
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED) {
                    sendContactsToWeb();
                } else {
                    requestPermissions(new String[]{Manifest.permission.READ_CONTACTS}, REQUEST_CONTACTS);
                }
            });
        }
    }

    private void sendContactsToWeb() {
        JSONArray result = new JSONArray();
        Cursor cursor = null;
        try {
            cursor = getContentResolver().query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                new String[]{
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER
                },
                null, null,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC"
            );
            if (cursor != null) {
                int nameCol = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                int phoneCol = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER);
                while (cursor.moveToNext() && result.length() < 300) {
                    String name = nameCol >= 0 ? cursor.getString(nameCol) : "";
                    String phone = phoneCol >= 0 ? cursor.getString(phoneCol) : "";
                    if (phone == null || phone.trim().isEmpty()) continue;
                    JSONObject item = new JSONObject();
                    item.put("name", name == null ? "" : name);
                    item.put("phone", phone);
                    result.put(item);
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (cursor != null) cursor.close();
        }
        final String payload = JSONObject.quote(result.toString());
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(
                "window.onNeonContacts && window.onNeonContacts(" + payload + ")", null
            );
        });
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_CONTACTS) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                sendContactsToWeb();
            } else if (webView != null) {
                webView.evaluateJavascript("window.onNeonContactsDenied && window.onNeonContactsDenied()", null);
            }
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(0xFF070A12);
        getWindow().setNavigationBarColor(0xFF070A12);
        webView = new WebView(this);
        webView.setBackgroundColor(0xFF070A12);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(true);
        webView.addJavascriptInterface(new NeonAndroidBridge(), "NeonAndroid");
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("grigorijpacukov.github.io".equals(uri.getHost()) && uri.getPath() != null && uri.getPath().startsWith("/NEON/")) return false;
                if ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    return true;
                }
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        setContentView(webView);
        if (state == null) webView.loadUrl("https://grigorijpacukov.github.io/NEON/");
        else webView.restoreState(state);
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (webView != null) webView.saveState(out);
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
