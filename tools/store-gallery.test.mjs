// Website-store picture galleries: three distinct pictures per product, wired into the cards.
// Run: node --test tools/store-gallery.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { PRODUCT_IMAGES, galleryArt } from '../void-live-deploy/lib/store-art.js';

const products = JSON.parse(readFileSync(new URL('../domains/store.products.json', import.meta.url), 'utf8')).products;
const shown = products.filter((p) => p.status !== 'unpublished');

test('every shown product has exactly three gallery pictures on disk', () => {
  assert.equal(shown.length, 13);
  for (const p of shown) {
    const imgs = PRODUCT_IMAGES[p.id];
    assert.ok(imgs, p.id + ' has a gallery');
    assert.equal(imgs.length, 3, p.id);
    assert.equal(new Set(imgs).size, 3, p.id + ' pictures differ');
    for (const src of imgs) {
      const file = new URL('../void-live-deploy' + src, import.meta.url);
      assert.ok(existsSync(file), src + ' exists');
      const head = readFileSync(file).subarray(0, 12);
      assert.equal(head.toString('ascii', 0, 4), 'RIFF', src);
      assert.equal(head.toString('ascii', 8, 12), 'WEBP', src);
    }
  }
  const all = Object.values(PRODUCT_IMAGES).flat();
  assert.equal(new Set(all).size, 39, 'no picture is reused across products');
});

test('gallery card shows the first picture big with lazy thumbnails and alt text', () => {
  const gal = galleryArt({ id: 'big-board', name: 'The Big Board' });
  assert.match(gal.main, /src="\/store\/img\/big-board-1\.webp"/);
  assert.match(gal.main, /alt="The Big Board — picture 1 of 3"/);
  assert.match(gal.main, /loading="lazy"/);
  assert.equal((gal.thumbs.match(/data-gal=/g) || []).length, 3);
  assert.match(gal.thumbs, /aria-pressed="true"/);
  assert.equal(galleryArt({ id: 'no-such-product' }), '', 'unknown product falls back to drawn art');
  assert.equal(galleryArt(null), '');
});

test('a 3D preview product keeps its preview first, pictures one tap away', () => {
  const gal = galleryArt({ id: 'chess-set-glb', name: 'Verse Wooden Chess Set (GLB)', preview: '/models/chess-set-wood-v1-1k.glb' });
  assert.match(gal.thumbs, /data-gal3d="chess-set-glb" aria-pressed="true"/);
  assert.equal((gal.thumbs.match(/data-gal=/g) || []).length, 3);
});

test('the store page wires galleries in and the receipt page stays its twin', () => {
  const page = readFileSync(new URL('../void-live-deploy/store/index.html', import.meta.url), 'utf8');
  const receipt = readFileSync(new URL('../void-live-deploy/store/receipt/index.html', import.meta.url), 'utf8');
  assert.equal(receipt, page);
  assert.match(page, /galleryArt\(p\)/);
  assert.match(page, /data-galmain/);
  assert.match(page, /cardArt\(p, ICON\)/, 'drawn art stays as the fallback');
});
