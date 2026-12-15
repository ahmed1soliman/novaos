/* ============ NovaOS settings ============ */
const WALLPAPERS = {
  aurora:  'radial-gradient(ellipse at 20% 80%, #1e3a8a 0%, transparent 55%), radial-gradient(ellipse at 80% 20%, #0ea5e9 0%, transparent 50%), radial-gradient(ellipse at 60% 70%, #7c3aed 0%, transparent 55%), linear-gradient(135deg, #0b1023, #111a3a)',
  bloom:   'radial-gradient(circle at 50% 60%, #93c5fd 0%, #3b82f6 18%, #1d4ed8 34%, #172554 60%, #0a0f24 100%)',
  sunset:  'linear-gradient(160deg, #ff9a8b 0%, #ff6a88 40%, #a14fd4 75%, #2d1b69 100%)',
  forest:  'radial-gradient(ellipse at 30% 30%, #4ade80 0%, transparent 50%), linear-gradient(170deg, #14532d, #052e16)',
  desert:  'linear-gradient(180deg, #fde68a 0%, #f59e0b 45%, #b45309 75%, #451a03 100%)',
  nile:    'linear-gradient(180deg, #0c4a6e 0%, #0369a1 35%, #38bdf8 55%, #fbbf24 56%, #d97706 100%)',
  mono:    'linear-gradient(135deg, #3f3f46, #18181b)',
  light:   'radial-gradient(ellipse at 70% 30%, #ffffff 0%, transparent 60%), linear-gradient(135deg, #dbeafe, #e0e7ff 50%, #fce7f3)'
};
const ACCENTS = ['#3b82f6', '#0ea5e9', '#10b981', '#22c55e', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#6366f1', '#64748b'];

const Settings = {
  data: Object.assign({
    user: 'User', pin: '', theme: 'dark', accent: '#3b82f6', wallpaper: 'aurora',
    lockWallpaper: 'bloom', showIcons: true, iconSize: 'medium', use24h: true, animations: true
  }, Store.get('settings', {})),

  set(key, val) { this.data[key] = val; Store.set('settings', this.data); this.apply(); },

  apply() {
    const d = this.data;
    document.body.className = d.theme + (d.animations ? '' : ' noanim');
    const r = document.documentElement.style;
    r.setProperty('--accent', d.accent);
    r.setProperty('--accent-soft', hexA(d.accent, .25));
    $('#desktop').style.backgroundImage = WALLPAPERS[d.wallpaper] || d.wallpaper;
    $('#lock').style.backgroundImage = WALLPAPERS[d.lockWallpaper] || WALLPAPERS.bloom;
    $('#desktop-icons').style.display = d.showIcons ? '' : 'none';
    const letter = (d.user || 'U')[0].toUpperCase();
    for (const id of ['#lock-avatar', '#start-avatar']) $(id).textContent = letter;
    $('#lock-user').textContent = d.user;
    $('#start-username').textContent = d.user;
  }
};
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}
