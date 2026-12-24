const { app, BrowserWindow, protocol, session, net, Menu } = require('electron'), path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
const ROOT = path.join(__dirname, 'app');
if (!app.requestSingleInstanceLock()) app.quit();
else {
  let win; app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('app', async r => {
      if (r.method === 'POST' && new URL(r.url).pathname === '/report') {
        try { fs.writeFileSync(path.join(app.getPath('downloads'), 'AirDrums speed report.txt'), (await r.text()).slice(0, 600000)); return new Response('ok'); } catch (e) { return new Response(String(e.message), { status: 500 }); }
      }
      const f = path.normalize(path.join(ROOT, decodeURIComponent(new URL(r.url).pathname)));
      if (!f.startsWith(ROOT + path.sep)) return new Response('', { status: 404 });
      return net.fetch(pathToFileURL(f).href);
    });
    const mine = u => String(u || '').startsWith('app://');
    session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(mine(wc.getURL()) && ['media', 'fullscreen'].includes(p)));
    session.defaultSession.setPermissionCheckHandler((wc, p, origin) => mine(origin) && ['media', 'fullscreen'].includes(p));
    // The game is fully offline: nothing from the camera can leave this PC.
    session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: /^(https?|wss?):/.test(d.url) }));
    win = new BrowserWindow({ width: 1280, height: 720, minWidth: 900, minHeight: 560, fullscreen: !process.env.AIRDRUMS_TEST, show: false, backgroundColor: '#26060c', title: 'Air Drums', icon: path.join(__dirname, 'icon.png'), webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true } });
    const zoom = () => { if (!win.isDestroyed()) win.webContents.setZoomFactor(Math.max(.8, Math.min(3, win.getContentSize()[1] / 780))); };   // menus stay readable on big screens
    win.on('resize', zoom); win.webContents.on('did-finish-load', zoom);
    win.once('ready-to-show', () => win.show());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); } });
    // Hand the camera back in automatic mode before leaving.
    let leaving = false; win.on('close', e => { if (leaving) return; e.preventDefault(); leaving = true; const end = () => win && !win.isDestroyed() && win.destroy(); setTimeout(end, 1200); win.webContents.executeJavaScript('Track.release()').then(end, end); });
    win.loadURL('app://game/index.html');
  });
  app.on('window-all-closed', () => app.quit());
}
