// ======================== NATIVE BRIDGE ========================
export const Bridge = {
  vibrate(ms) { try { if (window.AndroidBridge) window.AndroidBridge.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms) } catch(e) {} },
  save(d) { try { if (window.AndroidBridge) window.AndroidBridge.saveGame(JSON.stringify(d)); else localStorage.setItem('hive_queen_save', JSON.stringify(d)) } catch(e) {} },
  load() { try { if (window.AndroidBridge) { const d = window.AndroidBridge.loadGame(); return d ? JSON.parse(d) : null } return JSON.parse(localStorage.getItem('hive_queen_save')) } catch(e) { return null } },
  clear() { try { if (window.AndroidBridge) window.AndroidBridge.saveGame(''); localStorage.removeItem('hive_queen_save') } catch(e) {} }
};
