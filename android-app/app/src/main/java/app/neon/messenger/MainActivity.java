package app.neon.messenger;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.ContactsContract;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int CONTACTS_PERMISSION_REQUEST = 41;
    private static final int NOTIFICATIONS_PERMISSION_REQUEST = 42;
    private static final String APP_URL = "https://neon-red-kappa.vercel.app/";
    private static final String CHANNEL_ID = "neon_messages";
    private WebView webView;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(0xFF090910);
        getWindow().setNavigationBarColor(0xFF090910);
        createNotificationChannel();
        webView = new WebView(this);
        webView.setBackgroundColor(0xFF090910);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(true);
        webView.addJavascriptInterface(new NeonBridge(), "NeonAndroid");
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("neon-red-kappa.vercel.app".equals(uri.getHost())) return false;
                if ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    return true;
                }
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        setContentView(webView);
        if (state == null) webView.loadUrl(APP_URL); else webView.restoreState(state);
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "Сообщения NEON", NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Уведомления о новых сообщениях NEON");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    private void requestPushPermission() {
        runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATIONS_PERMISSION_REQUEST);
                return;
            }
            sendFcmTokenToWeb();
        });
    }

    private void sendFcmTokenToWeb() {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (!task.isSuccessful() || task.getResult() == null) {
                runOnUiThread(() -> webView.evaluateJavascript(
                    "window.onNativeFcmError && window.onNativeFcmError('token_unavailable')", null
                ));
                return;
            }
            String token = JSONObject.quote(task.getResult());
            runOnUiThread(() -> webView.evaluateJavascript(
                "window.onNativeFcmToken && window.onNativeFcmToken(" + token + ")", null
            ));
        });
    }

    private class NeonBridge {
        @JavascriptInterface public void requestPushPermission() {
            MainActivity.this.requestPushPermission();
        }

        @JavascriptInterface public void refreshPushToken() {
            sendFcmTokenToWeb();
        }

        @JavascriptInterface public void requestContacts() {
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.READ_CONTACTS}, CONTACTS_PERMISSION_REQUEST);
                } else sendPhoneContacts();
            });
        }

        @JavascriptInterface public void inviteContact(String phone, String message) {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(phone)));
                intent.putExtra("sms_body", message);
                try { startActivity(intent); }
                catch (Exception ignored) {
                    Intent share = new Intent(Intent.ACTION_SEND);
                    share.setType("text/plain");
                    share.putExtra(Intent.EXTRA_TEXT, message + " " + phone);
                    startActivity(Intent.createChooser(share, "Пригласить в NEON"));
                }
            });
        }
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == CONTACTS_PERMISSION_REQUEST) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) sendPhoneContacts();
            else runOnUiThread(() -> webView.evaluateJavascript("window.onNeonContactsDenied && window.onNeonContactsDenied()", null));
        } else if (requestCode == NOTIFICATIONS_PERMISSION_REQUEST) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) sendFcmTokenToWeb();
            else runOnUiThread(() -> webView.evaluateJavascript("window.onNativeFcmPermissionDenied && window.onNativeFcmPermissionDenied()", null));
        }
    }

    private void sendPhoneContacts() {
        new Thread(() -> {
            JSONArray contacts = new JSONArray();
            Cursor cursor = null;
            try {
                cursor = getContentResolver().query(
                    ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    new String[]{ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER},
                    null, null, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " COLLATE NOCASE ASC"
                );
                if (cursor != null) {
                    int nameColumn = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                    int phoneColumn = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER);
                    while (cursor.moveToNext()) {
                        JSONObject item = new JSONObject();
                        item.put("name", nameColumn >= 0 ? cursor.getString(nameColumn) : "Контакт");
                        item.put("phone", phoneColumn >= 0 ? cursor.getString(phoneColumn) : "");
                        contacts.put(item);
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (cursor != null) cursor.close();
            }
            final String payload = contacts.toString();
            runOnUiThread(() -> webView.evaluateJavascript(
                "window.onNeonContacts && window.onNeonContacts(" + JSONObject.quote(payload) + ")", null
            ));
        }).start();
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (webView != null) webView.saveState(out);
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack(); else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}