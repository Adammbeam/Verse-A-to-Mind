// Dedicated inline SVG product artwork for store cards that do not use a 3D GLB preview.
// Keep 100% pure SVG (zero Unicode emojis: enforced by tools/card-pictures.test.mjs).

export const PRODUCT_ART = {
  'v01d-forge-printables': `<svg class="art-svg" viewBox="0 0 320 180" fill="none" aria-hidden="true">
    <defs><linearGradient id="fgBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#19163a"/><stop offset="100%" stop-color="#090a12"/></linearGradient></defs>
    <rect width="320" height="180" fill="url(#fgBg)"/>
    <g stroke="#343064" stroke-width="1" opacity=".65"><path d="M24 142L160 172L296 142"/><path d="M64 128L160 150L256 128"/><path d="M98 116L160 132L222 116"/></g>
    <g stroke="#5ad1ff" stroke-width="2" stroke-linejoin="round" fill="#131830">
      <path d="M84 128L92 78L102 52L112 78L120 128Z"/>
      <path d="M84 114L72 132L86 126M120 114L132 132L118 126" fill="none"/>
      <circle cx="102" cy="88" r="6" fill="#8b7bff"/>
    </g>
    <g stroke="#a99bff" stroke-width="2" stroke-linejoin="round" fill="#171432">
      <path d="M148 134L154 64H170L176 134Z"/><rect x="152" y="50" width="20" height="14" rx="2"/><path d="M150 50L162 36L174 50Z" fill="#5ad1ff" stroke="none"/>
      <circle cx="162" cy="57" r="4" fill="#fff" stroke="none"/>
    </g>
    <g stroke="#7be0ff" stroke-width="2" stroke-linejoin="round" fill="#14182b">
      <ellipse cx="222" cy="116" rx="22" ry="16"/>
      <path d="M200 112C186 108 184 96 196 96" fill="none"/><path d="M244 106C256 100 258 118 244 120" fill="none"/>
      <ellipse cx="222" cy="100" rx="11" ry="4"/>
    </g>
    <rect x="78" y="148" width="164" height="20" rx="10" fill="#121526" stroke="#454080"/>
    <text x="160" y="162" text-anchor="middle" fill="#d8ddff" font-family="system-ui,sans-serif" font-size="10.5" font-weight="700" letter-spacing="1.2">10 STL MODELS · 180MM BED</text>
  </svg>`,

  'site-tester': `<svg class="art-svg" viewBox="0 0 320 180" fill="none" aria-hidden="true">
    <defs><linearGradient id="stBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#141f35"/><stop offset="100%" stop-color="#080910"/></linearGradient></defs>
    <rect width="320" height="180" fill="url(#stBg)"/>
    <rect x="42" y="24" width="186" height="114" rx="10" fill="#0d111d" stroke="#39446e" stroke-width="2"/>
    <path d="M42 46H228" stroke="#2c3556" stroke-width="1.5"/>
    <circle cx="56" cy="35" r="3.5" fill="#ff6b7a"/><circle cx="68" cy="35" r="3.5" fill="#ffd166"/><circle cx="80" cy="35" r="3.5" fill="#56d364"/>
    <rect x="58" y="60" width="96" height="10" rx="5" fill="#2a3354"/><rect x="58" y="78" width="140" height="8" rx="4" fill="#1e253e"/><rect x="58" y="94" width="118" height="8" rx="4" fill="#1e253e"/>
    <circle cx="196" cy="108" r="14" fill="#163526" stroke="#56d364" stroke-width="2"/><path d="M189 108l5 5 10-10" stroke="#56d364" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="216" y="48" width="60" height="96" rx="10" fill="#101524" stroke="#5ad1ff" stroke-width="2"/>
    <rect x="226" y="64" width="40" height="8" rx="4" fill="#8b7bff"/><rect x="226" y="80" width="40" height="24" rx="5" fill="#1a2238"/><circle cx="246" cy="126" r="8" fill="#163526" stroke="#56d364" stroke-width="1.8"/><path d="M242 126l3 3 6-6" stroke="#56d364" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="76" y="148" width="168" height="20" rx="10" fill="#111626" stroke="#385678"/>
    <text x="160" y="162" text-anchor="middle" fill="#b7ebff" font-family="system-ui,sans-serif" font-size="10.5" font-weight="700" letter-spacing="1.2">HEADLESS CHROME QA</text>
  </svg>`,

  'remix-kit': `<svg class="art-svg" viewBox="0 0 320 180" fill="none" aria-hidden="true">
    <rect width="320" height="180" fill="#0d0d18"/>
    <g stroke="#8b7bff" stroke-width="4" stroke-linecap="round">
      <line x1="60" y1="88" x2="60" y2="96"/><line x1="74" y1="74" x2="74" y2="110"/><line x1="88" y1="54" x2="88" y2="130"/><line x1="102" y1="68" x2="102" y2="116"/><line x1="116" y1="44" x2="116" y2="136"/><line x1="130" y1="62" x2="130" y2="122"/>
    </g>
    <g stroke="#5ad1ff" stroke-width="4" stroke-linecap="round">
      <line x1="146" y1="48" x2="146" y2="134"/><line x1="160" y1="36" x2="160" y2="140"/><line x1="174" y1="58" x2="174" y2="124"/><line x1="188" y1="46" x2="188" y2="134"/><line x1="202" y1="70" x2="202" y2="112"/><line x1="216" y1="56" x2="216" y2="128"/>
    </g>
    <g stroke="#a99bff" stroke-width="4" stroke-linecap="round">
      <line x1="232" y1="68" x2="232" y2="116"/><line x1="246" y1="54" x2="246" y2="128"/><line x1="260" y1="78" x2="260" y2="104"/>
    </g>
    <rect x="82" y="148" width="156" height="20" rx="10" fill="#151428" stroke="#4c4386"/>
    <text x="160" y="162" text-anchor="middle" fill="#e0dcff" font-family="system-ui,sans-serif" font-size="10.5" font-weight="700" letter-spacing="1.2">90 BPM · A MINOR STEMS</text>
  </svg>`,

  'join-the-team': `<svg class="art-svg" viewBox="0 0 320 180" fill="none" aria-hidden="true">
    <rect width="320" height="180" fill="#0d0b1a"/>
    <circle cx="160" cy="76" r="46" fill="#211848" stroke="#53429a" stroke-width="1.5"/>
    <path d="M160 101s-21-13.2-21-30a12 12 0 0 1 21-7.8A12 12 0 0 1 181 71c0 16.8-21 30-21 30z" fill="#8b7bff" fill-opacity=".22" stroke="#a99bff" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="74" y="136" width="172" height="22" rx="11" fill="#191634" stroke="#6251b0"/>
    <text x="160" y="151" text-anchor="middle" fill="#ece8ff" font-family="system-ui,sans-serif" font-size="10.5" font-weight="700" letter-spacing="1">SUPPORT THE CREW · $1 TIP</text>
  </svg>`,
};

export function cardArt(p, fallbackIcons) {
  return (p && PRODUCT_ART[p.id]) || (fallbackIcons && (fallbackIcons[p && p.kind] || fallbackIcons.membership)) || '';
}

// Fresh picture galleries for the website store: three distinct pictures per product,
// made for this storefront only (other storefronts carry their own sets).
const img3 = (slug) => [1, 2, 3].map((n) => `/store/img/${slug}-${n}.webp`);
export const PRODUCT_IMAGES = {
  'void-monthly': img3('multiverse'),
  'code-review-pro': img3('code-review-pro'),
  'one-time-fix': img3('automation-cleanup'),
  'first-automation-setup': img3('first-automation-setup'),
  'full-stack-audit': img3('full-stack-audit'),
  'keep-it-running': img3('keep-it-running'),
  'big-board': img3('big-board'),
  'join-the-team': img3('join-the-team'),
  'chess-set-glb': img3('wooden-chess-set'),
  'voidquest-minis': img3('voidquest-miniatures'),
  'v01d-forge-printables': img3('forge-printables'),
  'site-tester': img3('site-tester'),
  'remix-kit': img3('remix-kit'),
};

const escAttr = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// The card picture: first gallery image big, thumbnails under it to swap.
// Products with a 3D preview keep it: the canvas draws over the picture and a 3D
// thumbnail brings it back. Returns '' when a product has no gallery (cardArt fallback).
export function galleryArt(p) {
  const imgs = p && PRODUCT_IMAGES[p.id];
  if (!imgs || !imgs.length) return '';
  const name = escAttr(p.name || p.id);
  const thumbs = (p.preview ? `<button type="button" class="gal3d" data-gal3d="${escAttr(p.id)}" aria-pressed="true" aria-label="Show the 3D preview of ${name}">3D</button>` : '')
    + imgs.map((src, i) => `<button type="button" data-gal="${escAttr(p.id)}" data-src="${src}" data-n="${i + 1}" aria-pressed="${!p.preview && i === 0}" aria-label="Show picture ${i + 1} of ${imgs.length} of ${name}"><img src="${src}" alt="" loading="lazy" decoding="async" width="52" height="36"></button>`).join('');
  return { main: `<img class="gal-main" data-galmain="${escAttr(p.id)}" src="${imgs[0]}" alt="${name} — picture 1 of ${imgs.length}" loading="lazy" decoding="async">`, thumbs: `<div class="gal" role="group" aria-label="${name} pictures">${thumbs}</div>` };
}
