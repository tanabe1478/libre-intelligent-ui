package org.libreui.smoke;

import android.app.Activity;
import android.os.Bundle;
import android.widget.ScrollView;
import org.libreui.LibreView;
import java.io.*;
import java.net.Socket;
import java.util.concurrent.*;
import org.json.JSONObject;

// Emulator-only test transport. The library itself needs no network permission.
public final class Main extends Activity {
    private final ExecutorService writer = Executors.newSingleThreadExecutor();
    private Socket socket;
    public void onCreate(Bundle saved) {
        super.onCreate(saved);
        ScrollView scroll = new ScrollView(this);
        scroll.setPadding(10,100,10,100);
        setContentView(scroll);
        new Thread(() -> {
            try {
                socket = new Socket("127.0.0.1",23891);
                BufferedReader in = new BufferedReader(new InputStreamReader(socket.getInputStream(),"UTF-8"));
                PrintWriter out = new PrintWriter(new OutputStreamWriter(socket.getOutputStream(),"UTF-8"),true);
                runOnUiThread(() -> scroll.addView(new LibreView(this,event -> writer.execute(() -> out.println(event.toString())))));
                String line;
                while ((line=in.readLine())!=null) {
                    JSONObject frame = new JSONObject(line);
                    runOnUiThread(() -> {
                        try {
                            LibreView ui = (LibreView)scroll.getChildAt(0);
                            ui.render(frame);
                            writer.execute(() -> out.println("ready"));
                        } catch(Exception e) { throw new IllegalStateException(e); }
                    });
                }
            } catch(IOException | org.json.JSONException e) { android.util.Log.e("LibreTest","Disconnected",e); }
        }).start();
    }
    protected void onDestroy() {
        super.onDestroy(); writer.shutdownNow();
        try { if(socket!=null)socket.close(); } catch(IOException ignored) {}
    }
}
