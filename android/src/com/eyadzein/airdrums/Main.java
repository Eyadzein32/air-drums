package com.eyadzein.airdrums;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

public class Main extends Activity {
  private static final int CAMERA = 1, SONG = 2;
  private static Server server;
  private WebView web;
  private boolean loaded;
  private ValueCallback<Uri[]> picking;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) {
      try {   // draw beside the front camera cut-out too
        WindowManager.LayoutParams p = getWindow().getAttributes();
        p.getClass().getField("layoutInDisplayCutoutMode").setInt(p, 1);
        getWindow().setAttributes(p);
      } catch (Exception e) { }
    }
    try {
      if (server == null) {
        final AssetManager assets = getApplicationContext().getAssets();
        server = new Server(new Server.Files() { public InputStream open(String path) throws IOException { return assets.open("app/" + path); } }, 47123);
      }
    } catch (IOException e) {
      Toast.makeText(this, "Air Drums could not start: " + e.getMessage(), Toast.LENGTH_LONG).show();
      finish();
      return;
    }
    web = new WebView(this);
    web.setBackgroundColor(0xff26060c);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setUseWideViewPort(true);
    s.setLoadWithOverviewMode(true);
    s.setSupportZoom(false);
    s.setTextZoom(100);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(true);      // to read the song you pick
    s.setUserAgentString(s.getUserAgentString() + " AirDrumsAndroid/1.5");
    web.addJavascriptInterface(new Bridge(), "AndroidApp");
    web.setWebViewClient(new WebViewClient() {
      // No @Override: this one is newer than the library the build script compiles against, and Android still calls it.
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !mine(r.getUrl()); }
      // Nothing but the game's own files ever loads, so the camera picture cannot leave the phone.
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        String k = r.getUrl().getScheme();
        if (mine(r.getUrl()) || "blob".equals(k) || "data".equals(k)) return null;
        return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onPermissionRequest(PermissionRequest r) {
        boolean camera = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        if (camera && mine(r.getOrigin())) for (String x : r.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) { r.grant(new String[] {x}); return; }
        r.deny();
      }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
        if (picking != null) picking.onReceiveValue(null);
        picking = done;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*");
        try { startActivityForResult(i, SONG); } catch (Exception e) { picking = null; return false; }
        return true;
      }
    });
    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) open();
    else requestPermissions(new String[] {Manifest.permission.CAMERA}, CAMERA);
  }

  private static boolean mine(Uri u) { String o = server.origin(), s = String.valueOf(u); return s.equals(o) || s.startsWith(o + "/"); }

  private void open() { if (!loaded) { loaded = true; web.loadUrl(server.origin() + "/index.html"); } }

  // The game also works by tapping, so it opens whatever the answer is.
  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) { if (code == CAMERA) open(); }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    if (code == SONG && picking != null) { picking.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[] {data.getData()} : null); picking = null; }
  }

  private class Bridge {
    @JavascriptInterface public void exit() { runOnUiThread(new Runnable() { public void run() { finish(); } }); }
  }

  @Override public void onBackPressed() {
    if (web == null || !loaded) { super.onBackPressed(); return; }
    web.evaluateJavascript("typeof appBack === 'function' ? appBack() : 'exit'", new ValueCallback<String>() { public void onReceiveValue(String v) { if (v != null && v.contains("exit")) finish(); } });
  }

  private void tell(String f) { if (web != null && loaded) web.evaluateJavascript("typeof " + f + " === 'function' && typeof Track !== 'undefined' && " + f + "()", null); }

  @Override protected void onStop() { tell("appHide"); super.onStop(); }
  @Override protected void onStart() { super.onStart(); tell("appShow"); }

  @Override public void onWindowFocusChanged(boolean has) {
    super.onWindowFocusChanged(has);
    if (has) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }

  @Override protected void onDestroy() { if (web != null) { ((android.view.ViewGroup) web.getParent()).removeView(web); web.destroy(); web = null; } super.onDestroy(); }
}
