/* ==========================================================================
   TCG Hitz — shared behaviour (Shopify port of tcg-hitz-store/assets/app.js)

   Identical UX to the reference site, but the cart is the real Shopify cart:
   `Cart.add()` → POST /cart/add.js, quantity/remove → POST /cart/change.js,
   and the drawer (sections/tcg-cart-drawer.liquid) is re-rendered through the
   Section Rendering API after every change.
   ========================================================================== */

/* ---------- 3D holographic tilt ---------- */
(function initTilt() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-tilt]').forEach((el) => {
    if (reduce) return;
    const max = parseFloat(el.dataset.tilt) || 16; // max degrees
    const card = el.querySelector('.holo__card');
    let raf = null;

    const move = (e) => {
      const r = el.getBoundingClientRect();
      const px = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
      const py = Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1);
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--ry', ((px - 0.5) * max * 2).toFixed(2) + 'deg');
        el.style.setProperty('--rx', ((0.5 - py) * max * 2).toFixed(2) + 'deg');
        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
      });
    };
    const enter = () => { el.classList.add('is-active', 'was-active'); };
    const leave = () => {
      el.classList.remove('is-active');
      el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg');
      el.style.setProperty('--mx', '50%');  el.style.setProperty('--my', '50%');
    };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('touchstart', enter, { passive: true });
    el.addEventListener('touchend', leave);
    if (card) card.setAttribute('aria-hidden', 'false');
  });
})();

/* ---------- Cart (real Shopify cart, same drawer UX as the reference) ---------- */
const Cart = {
  root: (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/',
  busy: false,
  lastCount: null,

  /* Replay the badge pop animation (CSS: [data-cart-count].is-bumping) */
  bump(el) {
    el.classList.remove('is-bumping');
    void el.offsetWidth; // restart the animation
    el.classList.add('is-bumping');
    el.addEventListener('animationend', () => el.classList.remove('is-bumping'), { once: true });
  },

  async request(path, body) {
    const res = await fetch(this.root + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      let msg = 'Something went wrong.';
      try { const j = await res.json(); msg = j.description || j.message || msg; } catch (e) {}
      throw new Error(msg);
    }
    return res.json();
  },

  // extraIds: optional add-on variant ids (vending machines) added in the same request
  async add(variantId, qty, extraIds) {
    if (!variantId) return;
    const quantity = Math.max(1, qty || 1);
    const items = [{ id: Number(variantId), quantity }];
    (extraIds || []).forEach((id) => { if (id) items.push({ id: Number(id), quantity }); });
    await this.request('cart/add.js', { items });
    await this.refresh();
    this.open();
  },

  async change(line, qty) {
    await this.request('cart/change.js', { line: Number(line), quantity: Math.max(0, qty) });
    await this.refresh();
  },

  async clear() {
    await this.request('cart/clear.js', {});
    await this.refresh();
  },

  /* Re-render the drawer via the Section Rendering API and sync the count badge.
     The cart page renders server-side, so it simply reloads after a change. */
  async refresh() {
    const wrap = document.getElementById('shopify-section-tcg-cart-drawer');
    if (wrap) {
      const res = await fetch(this.root + '?section_id=tcg-cart-drawer');
      if (res.ok) {
        const html = await res.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const fresh = doc.getElementById('shopify-section-tcg-cart-drawer');
        if (fresh) {
          const wasOpen = wrap.querySelector('[data-drawer]')?.classList.contains('is-open');
          wrap.innerHTML = fresh.innerHTML;
          if (wasOpen) this.open(false);
        }
      }
    }
    const src = document.querySelector('[data-cart-count-src]');
    const count = src ? parseInt(src.dataset.cartCountSrc, 10) || 0 : null;
    if (count !== null) {
      const changed = this.lastCount !== null && count !== this.lastCount;
      this.lastCount = count;
      document.querySelectorAll('[data-cart-count]').forEach((b) => {
        b.textContent = count;
        b.classList.toggle('hidden', count === 0);
        if (changed && count > 0) this.bump(b);
      });
    }
    if (document.querySelector('[data-cart-page]')) window.location.reload();
  },

  open(lockScroll = true) {
    document.querySelector('[data-drawer]')?.classList.add('is-open');
    document.querySelector('[data-scrim]')?.classList.add('is-open');
    if (lockScroll) document.body.style.overflow = 'hidden';
  },
  close() {
    document.querySelector('[data-drawer]')?.classList.remove('is-open');
    document.querySelector('[data-scrim]')?.classList.remove('is-open');
    document.body.style.overflow = '';
  },
};

document.addEventListener('click', async (e) => {
  const add = e.target.closest('[data-add]');
  if (add) {
    e.preventDefault();
    if (add.disabled || Cart.busy) return;
    const qtyEl = add.hasAttribute('data-add-main') ? document.querySelector('[data-qty-value]') : null;
    const qty = parseInt(add.dataset.qty || (qtyEl && qtyEl.textContent) || '1', 10);
    // Save the full markup so icon-only buttons (homepage cards) get their icon back.
    const label = add.innerHTML;
    const done = add.hasAttribute('data-add-icon') ? '✓' : 'ADDED ✓';
    const failed = add.hasAttribute('data-add-icon') ? '!' : 'TRY AGAIN';
    Cart.busy = true;
    try {
      const addons = add.hasAttribute('data-add-main')
        ? Array.from(document.querySelectorAll('[data-addon]:checked')).map((el) => el.dataset.variantId)
        : [];
      await Cart.add(add.dataset.variantId, qty, addons);
      add.textContent = done;
      setTimeout(() => { add.innerHTML = label; }, 1200);
    } catch (err) {
      add.textContent = failed;
      setTimeout(() => { add.innerHTML = label; }, 1600);
      console.error(err);
    } finally { Cart.busy = false; }
    return;
  }

  const lineBtn = e.target.closest('[data-line-qty]');
  if (lineBtn) {
    e.preventDefault();
    if (Cart.busy) return;
    Cart.busy = true;
    try { await Cart.change(lineBtn.dataset.line, parseInt(lineBtn.dataset.qty, 10)); }
    catch (err) { console.error(err); }
    finally { Cart.busy = false; }
    return;
  }

  if (e.target.closest('[data-cart-open]'))  { e.preventDefault(); Cart.open(); }
  if (e.target.closest('[data-cart-close]')) { e.preventDefault(); Cart.close(); }
  if (e.target.closest('[data-cart-clear]')) {
    e.preventDefault();
    if (Cart.busy) return;
    Cart.busy = true;
    try { await Cart.clear(); } catch (err) { console.error(err); } finally { Cart.busy = false; }
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { Cart.close(); closeNav(); } });

/* Seed the badge count from the server-rendered drawer so the first cart
   change animates rather than silently jumping. */
(function seedCartCount() {
  const src = document.querySelector('[data-cart-count-src]');
  if (src) Cart.lastCount = parseInt(src.dataset.cartCountSrc, 10) || 0;
})();

/* ---------- Mobile nav ---------- */
function closeNav() {
  document.querySelector('[data-nav]')?.classList.add('hidden');
  document.querySelector('[data-nav-toggle]')?.setAttribute('aria-expanded', 'false');
}
document.querySelector('[data-nav-toggle]')?.addEventListener('click', (e) => {
  const nav = document.querySelector('[data-nav]'); const open = nav.classList.toggle('hidden');
  e.currentTarget.setAttribute('aria-expanded', String(!open));
});

/* ---------- Product page: printing/condition + quantity ---------- */
(function initProduct() {
  const opts = document.querySelectorAll('[data-variant]');
  const price = document.querySelector('[data-price]');
  const stock = document.querySelector('[data-stock]');
  const label = document.querySelector('[data-selected]');
  const addBtn = document.querySelector('[data-add-main]');
  const input = document.querySelector('[data-variant-input]');
  const gallery = document.querySelector('[data-main-img]');
  const stageMedia = document.querySelector('[data-stage-media]');

  // Gallery: show a picture in the main frame (stops any playing video), or play a product video there.
  const showImage = (src) => {
    if (stageMedia && !stageMedia.hidden) { stageMedia.innerHTML = ''; stageMedia.hidden = true; }
    if (!gallery) return;
    gallery.hidden = false;
    if (src && gallery.getAttribute('src') !== src) gallery.src = src;
    gallery.classList.remove('hz-swap'); void gallery.offsetWidth; gallery.classList.add('hz-swap');
  };
  const showVideo = (thumb) => {
    const tpl = document.querySelector('template[data-media-tpl="' + thumb.dataset.mediaId + '"]');
    if (!tpl || !stageMedia) { showImage(thumb.dataset.thumb); return; }
    stageMedia.innerHTML = '';
    stageMedia.appendChild(tpl.content.cloneNode(true));
    stageMedia.hidden = false;
    if (gallery) gallery.hidden = true;
    const video = stageMedia.querySelector('video');
    if (video) { const p = video.play(); if (p && p.catch) p.catch(() => {}); }
  };

  const select = (el, updateUrl) => {
    opts.forEach((o) => { o.classList.remove('ring-2', 'ring-volt', 'bg-felt-3', 'is-selected'); o.setAttribute('aria-checked', 'false'); });
    if (el.hasAttribute('data-hz-opt')) el.classList.add('is-selected'); else el.classList.add('ring-2', 'ring-volt', 'bg-felt-3');
    el.setAttribute('aria-checked', 'true');
    const d = el.dataset;
    if (price) price.textContent = d.price;
    if (stock) {
      stock.textContent = d.stock;
      if (stock.hasAttribute('data-hz-stock')) stock.className = d.available === 'true' ? 'hz-stock hz-stock--ok' : 'hz-stock hz-stock--out';
      else stock.className = d.available === 'true'
        ? 'rounded-full bg-mint/15 text-mint px-3 py-1 text-sm font-bold'
        : 'rounded-full bg-chase/15 text-chase px-3 py-1 text-sm font-bold';
    }
    if (label) label.textContent = d.label;
    if (input) input.value = d.id;
    if (addBtn) {
      addBtn.dataset.variantId = d.id;
      addBtn.disabled = d.available !== 'true';
      addBtn.textContent = d.available === 'true' ? 'ADD TO CART' : 'SOLD OUT';
      addBtn.classList.toggle('opacity-60', d.available !== 'true');
    }
    if (d.image && gallery) showImage(d.image);
    document.dispatchEvent(new CustomEvent('tcg:variant-change', { detail: d }));
    if (updateUrl && window.history && d.id) {
      const url = new URL(window.location.href); url.searchParams.set('variant', d.id);
      window.history.replaceState({}, '', url);
    }
  };
  // Variant rows only exist when a product has more than one variant; quantity and
  // thumbnails below must still work for single-variant products.
  if (opts.length) {
    opts.forEach((o) => o.addEventListener('click', () => select(o, true)));
    select(document.querySelector('[data-variant][aria-checked="true"]') || opts[0], false);
  }

  // quantity
  const q = document.querySelector('[data-qty-value]');
  if (q) {
    document.querySelector('[data-qty-dec]')?.addEventListener('click', () => { q.textContent = Math.max(1, parseInt(q.textContent, 10) - 1); });
    document.querySelector('[data-qty-inc]')?.addEventListener('click', () => { q.textContent = parseInt(q.textContent, 10) + 1; });
  }

  // thumbnails swap the main (tilting) image
  document.querySelectorAll('[data-thumb]').forEach((t) => t.addEventListener('click', () => {
    if (t.dataset.mediaType === 'video') showVideo(t);
    else showImage(t.dataset.thumb);
    document.querySelectorAll('[data-thumb]').forEach((x) => x.classList.remove('is-active', 'ring-2', 'ring-volt'));
    t.classList.add('is-active');
  }));

  // Product page gallery: prev/next arrows, keyboard arrows and swipe step through the thumbnails
  const thumbs = Array.from(document.querySelectorAll('[data-thumb]'));
  if (thumbs.length > 1) {
    const step = (dir) => {
      const now = Math.max(0, thumbs.findIndex((x) => x.classList.contains('is-active')));
      const next = thumbs[(now + dir + thumbs.length) % thumbs.length];
      next.click();
      next.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    };
    document.querySelectorAll('[data-gallery-nav]').forEach((b) => b.addEventListener('click', () => step(parseInt(b.dataset.galleryNav, 10))));
    const stage = document.querySelector('[data-hz-stage]');
    if (stage) {
      stage.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      });
      let startX = null;
      stage.addEventListener('pointerdown', (e) => { startX = e.clientX; });
      stage.addEventListener('pointerup', (e) => {
        if (startX === null) return;
        const dx = e.clientX - startX; startX = null;
        if (Math.abs(dx) > 50 && e.pointerType !== 'mouse') step(dx < 0 ? 1 : -1);
      });
    }
  }
})();

/* ---------- Collection page: filter panel toggle + server-side sort ---------- */
(function initCollection() {
  document.querySelector('[data-filters-toggle]')?.addEventListener('click', () => {
    document.querySelector('[data-filters]')?.classList.toggle('hidden');
  });
  const sort = document.querySelector('[data-sort]');
  sort?.addEventListener('change', () => {
    const url = new URL(window.location.href);
    url.searchParams.set('sort_by', sort.value);
    url.searchParams.delete('page');
    window.location.href = url.toString();
  });
  // Filter checkboxes / price inputs submit their form (Shopify filters are server-side)
  document.querySelectorAll('[data-filter-form] input').forEach((inp) => {
    inp.addEventListener('change', () => inp.form.submit());
  });
})();

/* ---------- Carousel arrows ---------- */
document.querySelectorAll('.carousel').forEach((c) => {
  const rail = c.querySelector('.rail');
  if (!rail) return;
  const step = () => Math.max(rail.clientWidth * 0.8, 200);
  c.querySelector('.prev')?.addEventListener('click', () => rail.scrollBy({ left: -step(), behavior: 'smooth' }));
  c.querySelector('.next')?.addEventListener('click', () => rail.scrollBy({ left:  step(), behavior: 'smooth' }));
});

/* ---------- Money helper (shop currency, from data-currency) ---------- */
function tcgMoney(amount, currency, digits) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency', currency: currency || 'USD',
      minimumFractionDigits: digits, maximumFractionDigits: digits,
    }).format(amount);
  } catch (e) {
    return '$' + Number(amount).toFixed(digits);
  }
}

/* ---------- Vending product: add-on picker + running total ---------- */
(function initAddons() {
  const totalEl = document.querySelector('[data-addon-total]');
  const boxes = document.querySelectorAll('[data-addon]');
  if (!totalEl || !boxes.length) return;
  const currency = totalEl.dataset.currency;
  const countEl = document.querySelector('[data-addon-count]');
  let base = Number(
    (document.querySelector('[data-variant][aria-checked="true"]') || {}).dataset?.priceCents
    || totalEl.dataset.baseCents || 0
  );
  const render = () => {
    let extra = 0; let n = 0;
    boxes.forEach((b) => { if (b.checked) { extra += Number(b.dataset.priceCents || 0); n += 1; } });
    totalEl.textContent = tcgMoney((base + extra) / 100, currency, 2);
    if (countEl) countEl.textContent = n ? `Machine + ${n} add-on${n > 1 ? 's' : ''}` : 'Machine only';
  };
  boxes.forEach((b) => b.addEventListener('change', render));
  document.addEventListener('tcg:variant-change', (e) => {
    if (e.detail && e.detail.priceCents) { base = Number(e.detail.priceCents); render(); }
  });
  render();
})();

/* ---------- Vending profit calculator ([data-calc]) ---------- */
function tcgCalcProfit(v) {
  const perSale = v.price - v.cost;
  const daily = v.machines * v.vends * perSale;
  const monthly = daily * 30;
  const revenue = v.machines * v.vends * v.price * 30;
  const yearly = daily * 365;
  const outlay = v.machines * (v.machinePrice || 0);
  const payback = outlay > 0 && monthly > 0 ? outlay / monthly : null;
  return { perSale, daily, monthly, revenue, yearly, payback };
}
window.tcgCalcProfit = tcgCalcProfit;

document.querySelectorAll('[data-calc]').forEach((root) => {
  const currency = root.dataset.currency;
  const machinePrice = Number(root.dataset.machinePrice || 0);
  const keys = ['machines', 'cost', 'price', 'vends'];
  const read = (k) => Number(root.querySelector(`[data-calc-num="${k}"]`)?.value || 0);
  const out = (k, text) => { const el = root.querySelector(`[data-calc-out="${k}"]`); if (el) el.textContent = text; };
  const update = () => {
    const r = tcgCalcProfit({
      machines: Math.max(0, read('machines')), cost: read('cost'), price: read('price'),
      vends: Math.max(0, read('vends')), machinePrice,
    });
    out('monthly', tcgMoney(r.monthly, currency, 0));
    out('per_sale', tcgMoney(r.perSale, currency, 2));
    out('daily', tcgMoney(r.daily, currency, 0));
    out('revenue', tcgMoney(r.revenue, currency, 0));
    out('yearly', tcgMoney(r.yearly, currency, 0));
    if (r.payback === null) out('payback', '—');
    else out('payback', r.payback < 1 ? 'under a month' : `${r.payback.toFixed(1)} months`);
  };
  keys.forEach((k) => {
    const num = root.querySelector(`[data-calc-num="${k}"]`);
    const range = root.querySelector(`[data-calc-range="${k}"]`);
    range?.addEventListener('input', () => { if (num) num.value = range.value; update(); });
    num?.addEventListener('input', () => { if (range) range.value = num.value; update(); });
  });
  update();
});

/* ---------- Tabs ([data-tabs] > [data-tab="id"] + [data-panel="id"]) ---------- */
document.querySelectorAll('[data-tabs]').forEach((wrap) => {
  const tabs = wrap.querySelectorAll('[data-tab]');
  const show = (id) => {
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === id)));
    wrap.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== id; });
  };
  tabs.forEach((t) => t.addEventListener('click', () => show(t.dataset.tab)));
  if (tabs[0]) show(tabs[0].dataset.tab);
});

/* ------------------------------------------------------------------------
   Homepage v2 (sections/tcg-home-*.liquid)
   - Favourite hearts on product cards (saved in this browser only)
   - Vending video pop-up
   ------------------------------------------------------------------------ */
(function initHomeV2() {
  const KEY = 'tcg-favs';
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  const write = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* storage blocked */ } };
  const paint = () => {
    const favs = read();
    document.querySelectorAll('[data-hz-fav]').forEach((btn) => {
      btn.setAttribute('aria-pressed', favs.includes(btn.dataset.hzFav) ? 'true' : 'false');
    });
  };
  document.addEventListener('click', (e) => {
    const fav = e.target.closest('[data-hz-fav]');
    if (fav) {
      e.preventDefault();
      const id = fav.dataset.hzFav;
      const favs = read();
      const at = favs.indexOf(id);
      if (at === -1) favs.push(id); else favs.splice(at, 1);
      write(favs);
      paint();
      return;
    }
    const open = e.target.closest('[data-hz-video-open]');
    if (open) {
      const dialog = open.closest('section')?.querySelector('[data-hz-video-dialog]');
      const video = dialog?.querySelector('[data-hz-video]');
      if (!dialog || !video) return;
      if (video.getAttribute('src') !== open.dataset.hzVideoOpen) video.setAttribute('src', open.dataset.hzVideoOpen);
      if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
      video.play().catch(() => {});
      return;
    }
    const dlg = e.target.closest('[data-hz-video-dialog]');
    if (dlg && (e.target.closest('[data-hz-video-close]') || e.target === dlg)) {
      dlg.querySelector('[data-hz-video]')?.pause();
      if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open');
    }
  });
  document.addEventListener('close', (e) => {
    if (e.target.matches && e.target.matches('[data-hz-video-dialog]')) e.target.querySelector('[data-hz-video]')?.pause();
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
  document.addEventListener('shopify:section:load', paint);
})();

/* Homepage scroll-snap rows (sections/tcg-home-categories.liquid): arrows + end-of-row state */
(function initHzRail() {
  function setup(root) {
    if (root.dataset.hzRailReady) return;
    const track = root.querySelector('[data-hz-rail]') || root.parentElement.querySelector('[data-hz-rail]');
    if (!track) return;
    root.dataset.hzRailReady = '1';
    const prev = root.querySelector('[data-hz-rail-prev]');
    const next = root.querySelector('[data-hz-rail-next]');
    const nav = root.querySelector('[data-hz-rail-nav]');
    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      const overflowing = max > 4;
      if (nav) { if (overflowing) nav.style.removeProperty('display'); else nav.style.setProperty('display', 'none', 'important'); } // utilities are !important
      if (prev) prev.disabled = track.scrollLeft <= 2;
      if (next) next.disabled = track.scrollLeft >= max - 2;
    };
    const page = (dir) => {
      const item = track.querySelector('.hz-rail__item');
      const step = item ? item.getBoundingClientRect().width + 16 : track.clientWidth;
      const visible = Math.max(1, Math.round((track.clientWidth + 16) / step));
      track.scrollBy({ left: dir * step * visible, behavior: 'smooth' });
    };
    prev && prev.addEventListener('click', () => page(-1));
    next && next.addEventListener('click', () => page(1));
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }
  const run = () => document.querySelectorAll('[data-hz-rail-root]').forEach(setup);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  document.addEventListener('shopify:section:load', run);
})();

/* "See all cards" button (sections/tcg-set-rows.liquid, [data-hz-jump]): scroll to the card grid
   below the sticky header. Done in JS because the theme's smooth-scroll setup makes plain
   #anchor jumps unreliable. */
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-hz-jump] a[href^="#"]');
  if (!a) return;
  const target = document.getElementById(a.getAttribute('href').slice(1));
  if (!target) return;
  e.preventDefault();
  const header = document.querySelector('header.sticky, header');
  const offset = (header ? header.getBoundingClientRect().height : 0) + 16;
  const top = target.getBoundingClientRect().top + window.scrollY - offset;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
});

/* Homepage fade-in on scroll: [data-hz-reveal] elements fade/slide up once as they enter
   the viewport. Skipped (content shown at once) for reduced motion, the theme editor,
   and browsers without IntersectionObserver. Styles: assets/tailwind-input.css (hz-reveal). */
(function initHzReveal() {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const editor = window.Shopify && window.Shopify.designMode;
  if (reduce || editor || !('IntersectionObserver' in window)) return;
  document.documentElement.classList.add('hz-js');
  const io = new IntersectionObserver((entries) => {
    let i = 0;
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      el.style.setProperty('--hz-delay', Math.min(i, 6) * 90 + 'ms'); // cascade items revealed together
      el.classList.add('is-in');
      io.unobserve(el);
      i += 1;
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  const watch = (root) => root.querySelectorAll('[data-hz-reveal]:not(.is-in)').forEach((el) => io.observe(el));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => watch(document)); else watch(document);
  document.addEventListener('shopify:section:load', (e) => watch(e.target));
})();

/* Shop page filters (sections/tcg-shop-catalog.liquid): inline panel on desktop, bottom sheet on mobile */
(function initHzFilters() {
  const panel = document.querySelector('[data-hz-filters]');
  if (!panel) return;
  const openBtn = document.querySelector('[data-hz-filters-open]');
  const mobile = window.matchMedia('(max-width: 1023px)');
  const isOpen = () => !panel.classList.contains('hidden');
  const sync = () => {
    openBtn && openBtn.setAttribute('aria-expanded', String(isOpen()));
    document.documentElement.classList.toggle('hz-lock', isOpen() && mobile.matches);
  };
  const open = () => {
    panel.classList.remove('hidden');
    sync();
    if (mobile.matches) panel.querySelector('button[data-hz-filters-close]')?.focus({ preventScroll: true });
    else panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const close = () => { panel.classList.add('hidden'); sync(); openBtn?.focus({ preventScroll: true }); };
  openBtn?.addEventListener('click', () => (isOpen() ? close() : open()));
  panel.addEventListener('click', (e) => { if (e.target.closest('[data-hz-filters-close]')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) close(); });
  // Groups: all open on desktop; on mobile only the first and any with selections stay open
  const groups = () => [...panel.querySelectorAll('[data-hz-fgroup]')];
  const layout = () => {
    groups().forEach((g, i) => { g.open = !mobile.matches || i === 0 || g.hasAttribute('data-active'); });
    sync();
  };
  layout();
  (mobile.addEventListener ? mobile.addEventListener('change', layout) : mobile.addListener(layout));
})();

/* Sell page: "Upload Photos" box. Shows the chosen photos; Shopify's contact form can't carry
   attachments, so the file names are sent with the request and the visitor is asked to reply by email. */
(function initSellUpload() {
  const root = document.querySelector('[data-hz-upload]');
  if (!root) return;
  const input = root.querySelector('[data-hz-files]');
  const drop = root.querySelector('[data-hz-drop]');
  const list = root.querySelector('[data-hz-filelist]');
  const note = root.querySelector('[data-hz-filenote]');
  const names = root.querySelector('[data-hz-filenames]');
  let files = [];
  const render = () => {
    list.innerHTML = '';
    files.forEach((f, i) => {
      const li = document.createElement('li'); li.className = 'hz-filechip';
      const span = document.createElement('span'); span.textContent = f.name;
      const btn = document.createElement('button'); btn.type = 'button'; btn.setAttribute('aria-label', 'Remove ' + f.name); btn.textContent = '×';
      btn.addEventListener('click', () => { files.splice(i, 1); render(); });
      li.append(span, btn); list.appendChild(li);
    });
    if (names) names.value = files.length ? files.map((f) => f.name).join(', ') + ' (photos to follow by email)' : '';
    if (note) note.classList.toggle('hidden', files.length === 0);
  };
  const add = (picked) => {
    Array.from(picked).filter((f) => f.type.startsWith('image/')).forEach((f) => {
      if (!files.some((x) => x.name === f.name && x.size === f.size)) files.push(f);
    });
    files = files.slice(0, 20);
    render();
  };
  input.addEventListener('change', () => { add(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
  drop.addEventListener('drop', (e) => { if (e.dataTransfer) add(e.dataTransfer.files); });
})();

/* FAQ page: table of contents highlights the group in view and scrolls smoothly to a clicked one */
(function initFaqToc() {
  const toc = document.querySelector('[data-faq-toc]');
  if (!toc) return;
  const links = Array.from(toc.querySelectorAll('[data-faq-link]'));
  const groups = Array.from(document.querySelectorAll('[data-faq-group]'));
  if (!links.length || links.length !== groups.length) return;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const setActive = (i) => {
    links.forEach((l, k) => { l.classList.toggle('is-active', k === i); if (k === i) l.removeAttribute('aria-current'); });
    links[i].setAttribute('aria-current', 'true');
    // keep the active pill visible in the horizontal (mobile) list
    const list = links[i].closest('.hz-toc__list');
    if (list && list.scrollWidth > list.clientWidth) list.scrollTo({ left: links[i].offsetLeft - 16, behavior: reduce ? 'auto' : 'smooth' });
  };
  links.forEach((l, i) => l.addEventListener('click', (e) => {
    e.preventDefault();
    groups[i].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    setActive(i);
    if (history.replaceState) history.replaceState(null, '', '#' + groups[i].id);
  }));
  const pick = () => {
    const line = window.innerHeight * 0.3;
    let cur = 0;
    groups.forEach((g, i) => { if (g.getBoundingClientRect().top <= line) cur = i; });
    setActive(cur);
  };
  let ticking = false;
  const onScroll = () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; pick(); }); };
  window.addEventListener('scroll', onScroll, { passive: true });
  document.querySelector('.page-wrapper')?.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  pick();
})();

/* ---------- Vending page profit calculator ([data-vmcalc]) ----------
   monthly sales = machines × sales per machine per day × selling days
   monthly profit = monthly sales × profit margin (50% by default)  */
function tcgVmCalc(v) {
  const machines = Math.max(0, Number(v.machines) || 0);
  const sales = Math.max(0, Number(v.sales) || 0);
  const margin = Math.min(100, Math.max(0, Number(v.margin) || 0)) / 100;
  const days = Math.max(0, Number(v.days) || 0);
  const monthlySales = machines * sales * days;
  const monthlyProfit = monthlySales * margin;
  const perMachine = machines > 0 ? monthlyProfit / machines : 0;
  const outlay = machines * (Number(v.machinePrice) || 0);
  const payback = outlay > 0 && monthlyProfit > 0 ? outlay / monthlyProfit : null;
  return { monthlySales, monthlyProfit, perMachine, yearlyProfit: monthlyProfit * 12, payback };
}
window.tcgVmCalc = tcgVmCalc;

document.querySelectorAll('[data-vmcalc]').forEach((root) => {
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  let defaults = { machines: 1, sales: 150, margin: 50, days: 30 };
  try { defaults = Object.assign(defaults, JSON.parse(root.dataset.defaults || '{}')); } catch (e) { /* keep defaults */ }
  const machinePrice = Number(root.dataset.machinePrice) || 0;
  const num = (k) => root.querySelector(`[data-vmc-num="${k}"]`);
  const range = (k) => root.querySelector(`[data-vmc-range="${k}"]`);
  const out = (k, text) => { const el = root.querySelector(`[data-vmc-out="${k}"]`); if (el) el.textContent = text; };
  const read = (k) => Number(num(k)?.value || 0);

  const update = () => {
    const r = tcgVmCalc({ machines: read('machines'), sales: read('sales'), margin: read('margin'), days: read('days'), machinePrice });
    out('monthly_sales', money.format(r.monthlySales));
    out('monthly_profit', money.format(r.monthlyProfit));
    out('per_machine', money.format(r.perMachine));
    out('yearly_profit', money.format(r.yearlyProfit));
    if (r.payback != null) out('payback', r.payback < 1 ? 'Under 1 month' : `${r.payback.toFixed(1)} months`);
    else out('payback', '—');
  };

  ['machines', 'sales', 'margin', 'days'].forEach((k) => {
    num(k)?.addEventListener('input', () => { const rg = range(k); if (rg) rg.value = num(k).value; update(); });
    range(k)?.addEventListener('input', () => { num(k).value = range(k).value; update(); });
  });
  root.querySelectorAll('[data-vmc-step]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.vmcStep; const el = num(k); if (!el) return;
    const next = Math.min(Number(el.max) || 100, Math.max(Number(el.min) || 0, read(k) + Number(b.dataset.dir)));
    el.value = next; update();
  }));
  root.querySelector('[data-vmc-reset]')?.addEventListener('click', () => {
    Object.keys(defaults).forEach((k) => { if (num(k)) num(k).value = defaults[k]; if (range(k)) range(k).value = defaults[k]; });
    update();
  });
  update();
});
