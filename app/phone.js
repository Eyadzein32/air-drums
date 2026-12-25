// True inside the Android app. Sets a wide sideways layout and swaps desktop-only wording.
const PHONE = /AirDrumsAndroid/.test(navigator.userAgent);
if (PHONE) {
  const a = Math.max(screen.width, screen.height) / Math.min(screen.width, screen.height), m = document.createElement('meta');
  m.name = 'viewport'; m.content = `width=${Math.round(520 * Math.min(2.4, Math.max(1.3, a)))}, user-scalable=no`; document.head.append(m); document.documentElement.classList.add('phone');
}
// Called by the app: Back button, leaving the app and coming back to it.
function appBack() { if (screen_() === 'title') return 'exit'; dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); return ''; }
function appHide() { if (screen_() === 'play') pause(); Track.stop(); if (AudioKit.ac) AudioKit.ac.suspend(); }
function appShow() { if (AudioKit.ac) AudioKit.ac.resume(); if (Track.st.state !== 'ok') Track.start(P.cam); }
const screen_ = () => ['title', 'songs', 'learn', 'brief', 'pause', 'end', 'sett', 'edit', 'calib', 'hud'].filter(i => !document.getElementById(i).hidden).map(i => i === 'hud' ? 'play' : i)[0];
