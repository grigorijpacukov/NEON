package app.neon.messenger;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class NeonFirebaseMessagingService extends FirebaseMessagingService {
    private static final String CHANNEL_ID="neon_messages";
    @Override public void onNewToken(String token){super.onNewToken(token);getSharedPreferences("neon_push", Context.MODE_PRIVATE).edit().putString("fcm_token",token).apply();}
    @Override public void onMessageReceived(RemoteMessage message){
        super.onMessageReceived(message);
        String title=message.getNotification()!=null&&message.getNotification().getTitle()!=null?message.getNotification().getTitle():"NEON";
        String body=message.getNotification()!=null&&message.getNotification().getBody()!=null?message.getNotification().getBody():"Вам пришло новое сообщение.";
        NotificationManager manager=(NotificationManager)getSystemService(Context.NOTIFICATION_SERVICE);
        if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.O)manager.createNotificationChannel(new NotificationChannel(CHANNEL_ID,"Сообщения NEON",NotificationManager.IMPORTANCE_HIGH));
        Intent open=new Intent(this,MainActivity.class);open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending=PendingIntent.getActivity(this,0,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder n=new NotificationCompat.Builder(this,CHANNEL_ID).setSmallIcon(getApplicationInfo().icon).setContentTitle(title).setContentText(body).setStyle(new NotificationCompat.BigTextStyle().bigText(body)).setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(pending);
        NotificationManagerCompat.from(this).notify((int)System.currentTimeMillis(),n.build());
    }
}
