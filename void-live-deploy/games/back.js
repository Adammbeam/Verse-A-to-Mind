// A way back to the arcade from every full-screen game, and tap targets a thumb can hit.
const css = document.createElement('style');
css.textContent = 'button,select,a.g-back{min-height:44px;min-width:44px}';
document.head.append(css);
const a = document.createElement('a');
a.className = 'g-back';
a.href = '/arcade/';
a.textContent = '← Arcade';
a.style.cssText = 'position:fixed;z-index:8;left:max(8px,env(safe-area-inset-left));bottom:max(8px,env(safe-area-inset-bottom));min-height:44px;display:inline-flex;align-items:center;padding:0 14px;border-radius:999px;background:#141028ee;color:#f4f1ea;border:1px solid #7aa7ff;text-decoration:none;font:600 15px system-ui,sans-serif';
document.body.append(a);
