package com.eyadzein.airdrums;

import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Serves the game's own files to the game on 127.0.0.1, which nothing outside the phone can reach. */
public class Server implements Runnable {
  public interface Files { InputStream open(String path) throws IOException; }

  private final Files files;
  private final ServerSocket socket;
  private final ExecutorService pool = Executors.newCachedThreadPool();

  /** The port stays the same between runs, because saved scores belong to the address. */
  public Server(Files files, int port) throws IOException {
    this.files = files;
    ServerSocket s = null;
    InetAddress me = InetAddress.getByName("127.0.0.1");
    for (int i = 0; s == null; i++) {
      try { s = new ServerSocket(port + i, 50, me); } catch (IOException e) { if (i > 20) throw e; }
    }
    socket = s;
    Thread t = new Thread(this, "files");
    t.setDaemon(true);
    t.start();
  }

  public String origin() { return "http://127.0.0.1:" + socket.getLocalPort(); }

  public void run() {
    while (!socket.isClosed()) {
      try {
        final Socket c = socket.accept();
        pool.execute(new Runnable() { public void run() { serve(c); } });
      } catch (IOException e) { return; }
    }
  }

  private void serve(Socket c) {
    try {
      c.setSoTimeout(10000);
      InputStream in = c.getInputStream();
      ByteArrayOutputStream head = new ByteArrayOutputStream();
      int b, tail = 0;
      while (tail < 4 && head.size() < 16384 && (b = in.read()) >= 0) { head.write(b); tail = b == '\r' || b == '\n' ? tail + 1 : 0; }
      String[] first = head.toString("ISO-8859-1").split("\r\n", 2)[0].split(" ");
      OutputStream out = new BufferedOutputStream(c.getOutputStream(), 65536);
      String path = first.length > 1 ? first[1].split("[?#]", 2)[0] : "";
      if (path.equals("/")) path = "/index.html";
      if (!first[0].equals("GET") || path.contains("..")) { reply(out, "403 Forbidden", "text/plain", null); return; }
      InputStream f;
      try { f = files.open(path.substring(1)); } catch (IOException e) { reply(out, "404 Not Found", "text/plain", null); return; }
      try { reply(out, "200 OK", type(path), f); } finally { f.close(); }
    } catch (IOException e) {
      // the page went away
    } finally {
      try { c.close(); } catch (IOException e) { }
    }
  }

  private static void reply(OutputStream out, String status, String type, InputStream body) throws IOException {
    out.write(("HTTP/1.1 " + status + "\r\nContent-Type: " + type + "\r\nCache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n").getBytes("ISO-8859-1"));
    if (body != null) { byte[] buf = new byte[65536]; int n; while ((n = body.read(buf)) > 0) out.write(buf, 0, n); }
    out.flush();
  }

  private static String type(String p) {
    String[][] t = {{".html", "text/html; charset=utf-8"}, {".js", "text/javascript; charset=utf-8"}, {".wasm", "application/wasm"}, {".mp3", "audio/mpeg"}, {".webp", "image/webp"}, {".woff2", "font/woff2"}, {".txt", "text/plain; charset=utf-8"}};
    for (String[] x : t) if (p.endsWith(x[0])) return x[1];
    return "application/octet-stream";
  }
}
