/* ==========================================================================
   goz PRO — Realtime Asset Management (Binance Live) + 60 FPS Odometer
   ========================================================================== */
(() => {
  'use strict';

  const STORAGE_KEY = 'goz_assets_v1';
  const CURRENCY_KEY = 'goz_display_currency';

  const CATEGORY_META = {
    cash:   { label: 'Tiền mặt',     short: 'Tiền mặt',  color: '#4f86f7', badge: 'An toàn & Sẵn sàng' },
    crypto: { label: 'Crypto Coin',  short: 'Crypto',    color: '#f59e0b', badge: 'Binance Live' },
    stock:  { label: 'Cổ phiếu VN',  short: 'Cổ phiếu VN', color: '#10b981', badge: 'HOSE / HNX' },
    gold:   { label: 'Vàng (Gold)',  short: 'Vàng',      color: '#eab308', badge: 'SJC / 9999' },
    debt:   { label: 'Vay & Nợ',     short: 'Vay & Nợ',  color: '#ef4444', badge: 'Nghĩa vụ nợ' },
  };

  const DEFAULT_ASSETS = [
    { id: 'ast-btc',  type: 'crypto', symbol: 'BTC',  name: 'Bitcoin',        qty: 0.085,     buyPrice: 62500,    priceCurrency: 'USD', livePrice: 89420 },
    { id: 'ast-eth',  type: 'crypto', symbol: 'ETH',  name: 'Ethereum',       qty: 1.2,       buyPrice: 2950,     priceCurrency: 'USD', livePrice: 3085 },
    { id: 'ast-sol',  type: 'crypto', symbol: 'SOL',  name: 'Solana',         qty: 14,        buyPrice: 145,      priceCurrency: 'USD', livePrice: 192.4 },
    { id: 'ast-bnb',  type: 'crypto', symbol: 'BNB',  name: 'BNB',            qty: 2.5,       buyPrice: 540,      priceCurrency: 'USD', livePrice: 642.8 },
    { id: 'ast-fpt',  type: 'stock',  symbol: 'FPT',  name: 'FPT Corp',       qty: 400,       buyPrice: 118000,   priceCurrency: 'VND', livePrice: 148500 },
    { id: 'ast-vcb',  type: 'stock',  symbol: 'VCB',  name: 'Vietcombank',    qty: 300,       buyPrice: 89000,    priceCurrency: 'VND', livePrice: 93200 },
    { id: 'ast-hpg',  type: 'stock',  symbol: 'HPG',  name: 'Hòa Phát',       qty: 1000,      buyPrice: 28500,    priceCurrency: 'VND', livePrice: 27400 },
    { id: 'ast-sjc',  type: 'gold',   symbol: 'SJC',  name: 'Vàng SJC 9999 (Chỉ)', qty: 8,    buyPrice: 8200000,  priceCurrency: 'VND', livePrice: 8900000 },
    { id: 'ast-vnd',  type: 'cash',   symbol: 'VND',  name: 'Tiền mặt ngân hàng VN', qty: 1,  buyPrice: 68500000, priceCurrency: 'VND', livePrice: 68500000 },
    { id: 'ast-krw',  type: 'cash',   symbol: 'KRW',  name: 'Tài khoản Hàn Quốc (KRW)', qty: 2200000, buyPrice: 1, priceCurrency: 'KRW', livePrice: 1 },
  ];

  // =========================================================================
  // 1. 60 FPS GPU Odometer & Live Price Flash Engine
  // =========================================================================
  const reducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.dataset.motion === 'reduced';

  const activeOdometerTimers = new WeakMap();

  function rollText(el, finalText, { duration = 420, stagger = 15 } = {}) {
    if (!el) return;
    // Never clobber elements that contain child HTML elements (e.g. .sub-currency lines in Budget KPIs)
    if (el.children.length > 0 && !el.classList.contains('is-odometer')) {
      return;
    }
    const prevRaw = el.dataset.odoRaw;
    el.dataset.odoRaw = finalText;

    if (reducedMotion() || typeof el.animate !== 'function' || !/\d/.test(finalText)) {
      el.textContent = finalText;
      return;
    }

    // Cancel any previous settle timer on this element
    const oldTimer = activeOdometerTimers.get(el);
    if (oldTimer) clearTimeout(oldTimer);

    const frag = document.createDocumentFragment();
    const reels = [];
    let digitIdx = 0;

    for (const ch of String(finalText)) {
      if (/\d/.test(ch)) {
        const digit = Number(ch);
        const slot = document.createElement('span');
        slot.className = 'goz-odo-slot';
        const strip = document.createElement('span');
        strip.className = 'goz-odo-strip';

        // Build compact 5-step reel ending on target digit for buttery GPU scroll
        const steps = 4;
        const startDigit = (digit + 10 - steps) % 10;
        for (let s = 0; s <= steps; s++) {
          const row = document.createElement('span');
          row.textContent = String((startDigit + s) % 10);
          strip.appendChild(row);
        }
        slot.appendChild(strip);
        frag.appendChild(slot);
        reels.push({ strip, steps, idx: digitIdx++ });
      } else {
        const sep = document.createElement('span');
        sep.className = 'goz-odo-sep';
        sep.textContent = ch;
        frag.appendChild(sep);
      }
    }

    el.textContent = '';
    el.appendChild(frag);
    el.classList.add('is-odometer');

    const maxDelay = Math.min(reels.length, 10) * stagger;
    reels.forEach(({ strip, steps, idx }) => {
      const delay = Math.min(idx, 10) * stagger;
      strip.animate(
        [
          { transform: 'translate3d(0, 0%, 0)' },
          { transform: `translate3d(0, -${(steps / (steps + 1)) * 100}%, 0)` }
        ],
        {
          duration: Math.max(260, duration - delay * 0.35),
          delay,
          easing: 'cubic-bezier(0.22, 0.85, 0.28, 1)',
          fill: 'forwards',
        }
      );
    });

    // Restore plain crisp text after animation finishes (keeps DOM super light for 60 FPS)
    const timer = setTimeout(() => {
      if (el.dataset.odoRaw === finalText) {
        el.textContent = finalText;
        el.classList.remove('is-odometer');
      }
      activeOdometerTimers.delete(el);
    }, duration + maxDelay + 40);
    activeOdometerTimers.set(el, timer);
  }

  function flashTick(el, direction) {
    if (!el || !direction || reducedMotion()) return;
    el.classList.remove('goz-tick-up', 'goz-tick-down');
    void el.offsetWidth;
    el.classList.add(direction > 0 ? 'goz-tick-up' : 'goz-tick-down');
    clearTimeout(el._flashTimer);
    el._flashTimer = setTimeout(() => {
      el.classList.remove('goz-tick-up', 'goz-tick-down');
    }, 420);
  }

  function rollOverviewKPIs() {
    const ids = ['totalBalance', 'totalIncome', 'totalExpense', 'totalNetWorth', 'exchangeRateValue', 'usdRateValue'];
    ids.forEach((id, i) => {
      const el = document.getElementById(id);
      if (!el) return;
      const txt = el.classList.contains('is-odometer') ? (el.dataset.odoRaw || '') : el.textContent.trim();
      if (txt && /\d/.test(txt) && txt !== 'Đang tải...') {
        rollText(el, txt, { duration: 420 + i * 20, stagger: 14 });
      }
    });
  }

  function rollTabCounters(pane) {
    if (!pane) return;
    if (pane.id === 'tab-overview') rollOverviewKPIs();
    else if (pane.id === 'tab-assets') rollAssetKPIs();
    else if (pane.id === 'tab-budget') {
      const rateEl = document.getElementById('dashSavingsRate');
      if (rateEl && rateEl.children.length === 0 && /\d/.test(rateEl.textContent)) {
        rollText(rateEl, rateEl.textContent.trim(), { duration: 380, stagger: 14 });
      }
    }
  }

  window.GozOdometer = { rollText, flashTick, rollOverviewKPIs, rollTabCounters };

  // =========================================================================
  // 2. State, Currency Conversion & Persistence
  // =========================================================================
  let activeUserId = null;
  let assets = loadAssets();
  let displayCurrency = loadCurrency();
  let activeCategory = 'all';
  let searchQuery = '';
  let sortMode = 'value-desc';
  let editingId = null;

  let binanceWs = null;
  let liveConnected = false;
  let lastUpdatedAt = null;
  let pendingTicks = new Map();
  let tickFlushTimer = null;

  function isDemoMode() {
    return Boolean(window.__GOZ_DEMO__) || new URLSearchParams(window.location.search).get('demo') === '1';
  }

  function userStorageKey(uid = activeUserId) {
    return uid ? `goz_assets_user_${uid}` : STORAGE_KEY;
  }

  function loadAssets() {
    if (isDemoMode()) {
      return DEFAULT_ASSETS.map(a => ({ ...a }));
    }
    try {
      const uid = window.currentUser?.id || activeUserId;
      if (uid) {
        const raw = localStorage.getItem(userStorageKey(uid));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch {}
    return [];
  }

  function saveAssets() {
    if (isDemoMode()) return;
    try {
      const uid = window.currentUser?.id || activeUserId;
      if (uid) localStorage.setItem(userStorageKey(uid), JSON.stringify(assets));
    } catch {}
  }

  let netWorthSnapshots = [];
  let lastSavedSnapshotHash = '';
  let snapshotSaveTimer = null;

  async function fetchVNStockPrices() {
    const stockSymbols = [...new Set(
      assets.filter(a => a.type === 'stock' && a.symbol).map(a => a.symbol.toUpperCase())
    )];
    if (!stockSymbols.length) return 0;
    let updated = 0;
    try {
      const res = await fetch(`https://bgapidatafeed.vps.com.vn/getliststockdata/${encodeURIComponent(stockSymbols.join(','))}`);
      if (!res.ok) return 0;
      const list = await res.json();
      if (!Array.isArray(list)) return 0;
      const map = new Map();
      list.forEach(item => {
        const sym = String(item?.sym || '').toUpperCase();
        const px = Number(item?.lastPrice) || Number(item?.r) || 0;
        if (sym && px > 0) map.set(sym, Math.round(px * 1000));
      });
      assets.forEach(a => {
        if (a.type === 'stock') {
          const vnd = map.get(a.symbol.toUpperCase());
          if (vnd && vnd !== a.livePrice) {
            a.livePrice = vnd;
            updated++;
          }
        }
      });
    } catch {}
    return updated;
  }

  async function fetchGoldPrice() {
    const goldAssets = assets.filter(a => a.type === 'gold');
    if (!goldAssets.length) return 0;
    let xauUsd = 0;
    try {
      const res = await fetch('https://api.gold-api.com/price/XAU');
      if (res.ok) {
        const data = await res.json();
        xauUsd = Number(data?.price || 0);
      }
    } catch {}
    if (!xauUsd) {
      try {
        const res = await fetch('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.min.json');
        if (res.ok) {
          const data = await res.json();
          xauUsd = Number(data?.xau?.usd || 0);
        }
      } catch {}
    }
    if (!xauUsd || xauUsd < 500) return 0;
    const { usdToVnd } = getRates();
    const vndPerChi = Math.round((xauUsd * usdToVnd) / 8.29426);
    let updated = 0;
    goldAssets.forEach(a => {
      const nextPx = a.priceCurrency === 'USD' ? Number(xauUsd.toFixed(2)) : vndPerChi;
      if (nextPx > 0 && nextPx !== a.livePrice) {
        a.livePrice = nextPx;
        updated++;
      }
    });
    return updated;
  }

  async function fetchAllMarketPrices(manual = false) {
    const btn = document.getElementById('btnRefreshAssetsPrice');
    if (manual && btn) btn.classList.add('is-spinning');
    try {
      const [, stockUpd, goldUpd] = await Promise.all([
        fetchBinanceSnapshot(false),
        fetchVNStockPrices(),
        fetchGoldPrice(),
      ]);
      if (stockUpd > 0 || goldUpd > 0) {
        saveAssets();
        renderAllAssets({ animateOdometer: manual });
      }
      if (manual) {
        const parts = ['Crypto (Binance)'];
        if (stockUpd > 0) parts.push(`${stockUpd} CP VN`);
        if (goldUpd > 0) parts.push('Vàng live');
        window.showToast?.(`Đã cập nhật giá: ${parts.join(' · ')}`, 'success');
      }
    } finally {
      if (manual && btn) setTimeout(() => btn.classList.remove('is-spinning'), 450);
    }
  }

  function renderAssetDonutChart(portfolio) {
    const chartEl = document.getElementById('assetDonutChart');
    const legendEl = document.getElementById('assetDonutLegend');
    if (!chartEl || !legendEl) return;

    const cats = ['crypto', 'stock', 'gold', 'cash'];
    const totalPos = cats.reduce((s, c) => s + Math.max(0, portfolio.byType[c] || 0), 0);

    if (totalPos <= 0) {
      chartEl.innerHTML = `<div class="donut-empty">Chưa có tài sản</div>`;
      legendEl.innerHTML = '';
      return;
    }

    const size = 164;
    const stroke = 20;
    const r = (size - stroke) / 2;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    const segments = cats
      .map(c => ({ key: c, val: Math.max(0, portfolio.byType[c] || 0), meta: CATEGORY_META[c] }))
      .filter(s => s.val > 0);

    const segSvg = segments.map(seg => {
      const frac = seg.val / totalPos;
      const dash = Math.max(2, frac * circ - (segments.length > 1 ? 3 : 0));
      const html = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${seg.meta.color}" stroke-width="${stroke}" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="butt" style="cursor:pointer; transition: stroke-dashoffset 0.35s ease;" onclick="window.GozAssets?.setFilter('${seg.key}')"/>`;
      offset += frac * circ;
      return html;
    }).join('');

    chartEl.innerHTML = `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="asset-donut-svg" role="img" aria-label="Biểu đồ cơ cấu tài sản">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="${stroke}" opacity="0.28"/>
        <g transform="rotate(-90 ${size / 2} ${size / 2})">${segSvg}</g>
      </svg>
      <div class="asset-donut-center">
        <span class="donut-center-lbl">Tổng tài sản</span>
        <strong class="donut-center-val">${formatMoney(totalPos)}</strong>
      </div>
    `;

    legendEl.innerHTML = segments.map(seg => {
      const pct = ((seg.val / totalPos) * 100).toFixed(1);
      return `<button type="button" class="donut-leg-row" onclick="window.GozAssets?.setFilter('${seg.key}')">
        <span class="donut-leg-left"><i class="asset-dot" style="background:${seg.meta.color}"></i><span>${seg.meta.short}</span></span>
        <span class="donut-leg-right"><strong class="donut-leg-val">${formatMoney(seg.val)}</strong><span class="donut-leg-pct">${pct}%</span></span>
      </button>`;
    }).join('');
  }

  function getNetWorthSeries(currentCombinedVND) {
    const now = new Date();
    const curKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    if (isDemoMode()) {
      const ratios = [0.76, 0.81, 0.85, 0.89, 0.94, 1.0];
      return ratios.map((mult, idx) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (5 - idx), 1);
        const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return { monthKey: mk, netWorthVND: Math.round(currentCombinedVND * mult) };
      });
    }

    const map = new Map();
    netWorthSnapshots.forEach(s => map.set(s.monthKey, s.netWorthVND));
    map.set(curKey, Math.round(currentCombinedVND));

    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-12)
      .map(([monthKey, netWorthVND]) => ({ monthKey, netWorthVND }));
  }

  let netWorthResizeObs = null;
  let lastNetWorthCombinedVND = 0;

  function renderNetWorthHistoryChart(currentCombinedVND) {
    const host = document.getElementById('netWorthHistoryChart');
    const badge = document.getElementById('netWorthGrowthBadge');
    if (!host) return;
    lastNetWorthCombinedVND = currentCombinedVND;

    if (!netWorthResizeObs && typeof ResizeObserver !== 'undefined') {
      let nwRaf = 0;
      netWorthResizeObs = new ResizeObserver(() => {
        const w = host.clientWidth;
        if (!w || Math.abs(w - (host._lastRenderW || 0)) < 4) return;
        cancelAnimationFrame(nwRaf);
        nwRaf = requestAnimationFrame(() => renderNetWorthHistoryChart(lastNetWorthCombinedVND));
      });
      netWorthResizeObs.observe(host);
    }

    const series = getNetWorthSeries(currentCombinedVND);
    if (!series.length) {
      host.innerHTML = `<div class="donut-empty">Chưa có dữ liệu lịch sử</div>`;
      return;
    }

    const firstVal = series[0].netWorthVND;
    const lastVal = series[series.length - 1].netWorthVND;
    const diff = lastVal - firstVal;
    const pct = firstVal > 0 ? ((diff / firstVal) * 100) : 0;

    if (badge) {
      if (series.length < 2) {
        badge.textContent = 'Tháng đầu tiên';
        badge.className = 'analytics-growth-pill';
      } else {
        const sign = pct >= 0 ? '+' : '';
        badge.textContent = `${sign}${pct.toFixed(1)}% (${series.length}T)`;
        badge.className = `analytics-growth-pill ${pct >= 0 ? 'is-up' : 'is-down'}`;
      }
    }

    const isDark = document.documentElement.dataset.theme === 'dark';
    const lineColor = isDark ? '#34d399' : '#0d9488';
    const labelColor = isDark ? '#94a3b8' : '#52605a';
    const gridColor = isDark ? 'rgba(148,163,184,0.14)' : 'rgba(56,88,107,0.12)';
    const cardBg = isDark ? '#1e2124' : '#eef1ee';

    const hostW = host.clientWidth;
    if (hostW > 0) host._lastRenderW = hostW;
    const W = hostW > 0 ? Math.max(hostW - 12, 260) : 520;
    const H = 172;
    const pad = { top: 20, right: 20, bottom: 26, left: 52 };
    const cW = Math.max(120, W - pad.left - pad.right);
    const cH = Math.max(80, H - pad.top - pad.bottom);

    const vals = series.map(s => s.netWorthVND);
    let minV = Math.min(...vals);
    let maxV = Math.max(...vals);
    if (minV === maxV) {
      minV = Math.max(0, minV * 0.85);
      maxV = Math.max(1000, maxV * 1.15);
    } else {
      const span = maxV - minV;
      minV = Math.max(0, minV - span * 0.22);
      maxV = maxV + span * 0.18;
    }

    const getX = i => series.length === 1 ? pad.left + cW / 2 : pad.left + (i / (series.length - 1)) * cW;
    const getY = v => pad.top + cH - ((v - minV) / Math.max(1, maxV - minV)) * cH;

    let gridSvg = '';
    for (let i = 0; i <= 3; i++) {
      const v = minV + ((maxV - minV) / 3) * i;
      const y = getY(v);
      const compact = typeof window.fmtCompact === 'function' ? window.fmtCompact(Math.round(fromVND(v))) : Math.round(fromVND(v));
      gridSvg += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-dasharray="3 4"/>`;
      gridSvg += `<text x="${pad.left - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${labelColor}" font-size="10" font-weight="600">${compact}</text>`;
    }

    const pts = series.map((s, i) => ({ x: getX(i), y: getY(s.netWorthVND), mk: s.monthKey, val: s.netWorthVND }));
    const pathD = pts.length > 1
      ? (typeof window.buildMonotonePath === 'function'
          ? window.buildMonotonePath(pts)
          : pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '))
      : '';
    const areaD = pts.length > 1
      ? `${pathD} L ${pts[pts.length - 1].x.toFixed(1)} ${(pad.top + cH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(pad.top + cH).toFixed(1)} Z`
      : '';

    const xLabels = pts.map(p => {
      const [yy, mm] = p.mk.split('-');
      return `<text x="${p.x.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="${labelColor}" font-size="10" font-weight="600">T${Number(mm)}/${yy.slice(2)}</text>`;
    }).join('');

    const dots = pts.map((p, i) => {
      const isLast = i === pts.length - 1;
      return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isLast ? 4.8 : 3.4}" fill="${lineColor}" stroke="${cardBg}" stroke-width="2"><title>${p.mk}: ${formatMoney(p.val)}</title></circle>`;
    }).join('');

    host.innerHTML = `
      <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="networth-svg" role="img" aria-label="Lịch sử tăng trưởng tài sản ròng">
        <defs>
          <linearGradient id="nw-area-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${lineColor}" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="${lineColor}" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${gridSvg}
        ${areaD ? `<path d="${areaD}" fill="url(#nw-area-grad)"/>` : ''}
        ${pathD ? `<path d="${pathD}" fill="none" stroke="${lineColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
        ${dots}
        ${xLabels}
      </svg>
      ${series.length < 2 ? '<div class="networth-hint">Hệ thống tự động lưu mốc Tài sản ròng cuối mỗi tháng vào Supabase.</div>' : ''}
    `;
  }

  function scheduleNetWorthSnapshot(cashBalanceVND, portfolioVND, combinedVND) {
    if (isDemoMode() || !window.currentUser || typeof window.upsertNetWorthSnapshot !== 'function') return;
    if (combinedVND === 0 && portfolioVND === 0 && cashBalanceVND === 0) return;
    const now = new Date();
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const hash = `${monthKey}:${Math.round(cashBalanceVND)}:${Math.round(portfolioVND)}:${Math.round(combinedVND)}`;
    if (hash === lastSavedSnapshotHash) return;

    clearTimeout(snapshotSaveTimer);
    snapshotSaveTimer = setTimeout(async () => {
      try {
        await window.upsertNetWorthSnapshot(monthKey, cashBalanceVND, portfolioVND, combinedVND);
        lastSavedSnapshotHash = hash;
        const idx = netWorthSnapshots.findIndex(s => s.monthKey === monthKey);
        const entry = { monthKey, cashBalanceVND, portfolioVND, netWorthVND: combinedVND };
        if (idx >= 0) netWorthSnapshots[idx] = entry;
        else netWorthSnapshots.push(entry);
      } catch (err) {
        console.warn('Net worth snapshot save skipped:', err.message || err);
      }
    }, 1800);
  }

  async function loadFromSupabase() {
    if (isDemoMode()) {
      assets = DEFAULT_ASSETS.map(a => ({ ...a }));
      renderAllAssets({ animateOdometer: false });
      fetchAllMarketPrices(false);
      connectBinanceStream();
      return assets;
    }
    activeUserId = window.currentUser?.id || null;
    if (!activeUserId || typeof window.loadPortfolioAssets !== 'function') {
      assets = [];
      netWorthSnapshots = [];
      renderAllAssets({ animateOdometer: false });
      return assets;
    }
    try {
      const [rows, snaps] = await Promise.all([
        window.loadPortfolioAssets(),
        typeof window.loadNetWorthSnapshots === 'function' ? window.loadNetWorthSnapshots().catch(() => []) : Promise.resolve([]),
      ]);
      assets = Array.isArray(rows) ? rows : [];
      netWorthSnapshots = Array.isArray(snaps) ? snaps : [];
      saveAssets();
    } catch (err) {
      console.error('Load portfolio_assets error:', err);
      assets = loadAssets();
    }
    renderAllAssets({ animateOdometer: false });
    if (typeof window.renderSummary === 'function') window.renderSummary();
    fetchAllMarketPrices(false);
    connectBinanceStream();
    return assets;
  }

  function resetForLogout() {
    activeUserId = null;
    assets = [];
    netWorthSnapshots = [];
    lastSavedSnapshotHash = '';
    disconnectBinanceStream();
    renderAllAssets({ animateOdometer: false });
  }

  function loadCurrency() {
    try {
      const saved = localStorage.getItem(CURRENCY_KEY);
      if (['VND', 'KRW', 'USD'].includes(saved)) return saved;
    } catch {}
    return 'VND';
  }

  function getRates() {
    const krwToVnd = (typeof window.exchangeRate === 'number' && window.exchangeRate > 0) ? window.exchangeRate : 19.52;
    const usdToVnd = (typeof window.usdRate === 'number' && window.usdRate > 0) ? window.usdRate : 25960;
    return { krwToVnd, usdToVnd, usdToKrw: usdToVnd / krwToVnd };
  }

  function toVND(amount, cur) {
    const { krwToVnd, usdToVnd } = getRates();
    if (cur === 'USD') return amount * usdToVnd;
    if (cur === 'KRW') return amount * krwToVnd;
    return amount;
  }

  function fromVND(vnd, targetCur = displayCurrency) {
    const { krwToVnd, usdToVnd } = getRates();
    if (targetCur === 'KRW') return vnd / krwToVnd;
    if (targetCur === 'USD') return vnd / usdToVnd;
    return vnd;
  }

  function formatMoney(vnd, targetCur = displayCurrency) {
    const val = fromVND(vnd, targetCur);
    if (targetCur === 'USD') {
      const abs = Math.abs(val);
      const formatted = abs.toLocaleString('en-US', { maximumFractionDigits: abs < 100 ? 2 : 0 });
      return `${val < 0 ? '-' : ''}$${formatted}`;
    }
    if (targetCur === 'KRW') {
      return `${Math.round(val).toLocaleString('vi-VN')} ₩`;
    }
    return `${Math.round(val).toLocaleString('vi-VN')} ₫`;
  }

  function formatUnitPrice(price, cur) {
    if (cur === 'USD') {
      const digits = price < 1 ? 4 : price < 100 ? 2 : 2;
      return `$${Number(price).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
    }
    if (cur === 'KRW') return `${Math.round(price).toLocaleString('vi-VN')} ₩`;
    return `${Math.round(price).toLocaleString('vi-VN')} ₫`;
  }

  function computeAsset(asset) {
    const valueVND = toVND(asset.qty * asset.livePrice, asset.priceCurrency);
    const costVND = toVND(asset.qty * asset.buyPrice, asset.priceCurrency);
    const signedValueVND = asset.type === 'debt' ? -valueVND : valueVND;
    const pnlVND = asset.type === 'cash' || asset.type === 'debt' ? 0 : (valueVND - costVND);
    const pnlPct = costVND > 0 && asset.type !== 'cash' && asset.type !== 'debt'
      ? (pnlVND / costVND) * 100
      : 0;
    return { valueVND, costVND, signedValueVND, pnlVND, pnlPct };
  }

  function computePortfolio() {
    const byType = { cash: 0, crypto: 0, stock: 0, gold: 0, debt: 0 };
    const pnlByType = { cash: 0, crypto: 0, stock: 0, gold: 0, debt: 0 };
    const costByType = { cash: 0, crypto: 0, stock: 0, gold: 0, debt: 0 };
    let totalNetVND = 0;
    let totalPositiveVND = 0;
    let totalInvestCostVND = 0;
    let totalInvestPnlVND = 0;

    for (const a of assets) {
      const m = computeAsset(a);
      byType[a.type] = (byType[a.type] || 0) + m.valueVND;
      pnlByType[a.type] = (pnlByType[a.type] || 0) + m.pnlVND;
      costByType[a.type] = (costByType[a.type] || 0) + m.costVND;
      totalNetVND += m.signedValueVND;
      if (a.type !== 'debt') totalPositiveVND += m.valueVND;
      if (['crypto', 'stock', 'gold'].includes(a.type)) {
        totalInvestCostVND += m.costVND;
        totalInvestPnlVND += m.pnlVND;
      }
    }

    const totalInvestPnlPct = totalInvestCostVND > 0 ? (totalInvestPnlVND / totalInvestCostVND) * 100 : 0;
    return {
      byType, pnlByType, costByType,
      totalNetVND, totalPositiveVND,
      totalInvestPnlVND, totalInvestPnlPct,
    };
  }

  // =========================================================================
  // 3. Binance Live Prices (REST Snapshot + WebSocket Stream)
  // =========================================================================
  function getCryptoSymbols() {
    const syms = new Set();
    for (const a of assets) {
      if (a.type === 'crypto' && a.symbol) {
        const clean = a.symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (clean && clean !== 'USDT' && clean !== 'USDC') syms.add(clean);
      }
    }
    return [...syms];
  }

  async function fetchBinanceSnapshot(showFeedback = false) {
    const syms = getCryptoSymbols();
    const btn = document.getElementById('btnRefreshAssetsPrice');
    if (btn) btn.classList.add('is-spinning');

    if (!syms.length) {
      if (btn) btn.classList.remove('is-spinning');
      return;
    }

    try {
      const pairs = syms.map(s => `${s}USDT`);
      const url = `https://api.binance.com/api/v3/ticker/price?symbols=${encodeURIComponent(JSON.stringify(pairs))}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      let updated = 0;
      for (const row of data) {
        const sym = String(row.symbol || '').replace(/USDT$/, '');
        const nextPrice = parseFloat(row.price);
        if (!Number.isFinite(nextPrice) || nextPrice <= 0) continue;
        for (const a of assets) {
          if (a.type === 'crypto' && a.symbol.toUpperCase() === sym) {
            const dir = nextPrice > a.livePrice ? 1 : nextPrice < a.livePrice ? -1 : 0;
            a.livePrice = nextPrice;
            if (dir) pendingTicks.set(a.id, dir);
            updated++;
          }
        }
      }
      if (updated > 0) {
        lastUpdatedAt = new Date();
        saveAssets();
        patchLivePricesUI();
      }
      setLiveBadge(true, 'Binance Live');
      if (showFeedback && typeof window.showToast === 'function') {
        window.showToast(`Đã cập nhật giá live cho ${updated} tài sản Crypto từ Binance`, 'success');
      }
    } catch (err) {
      console.warn('Binance REST snapshot failed:', err.message);
      setLiveBadge(false, 'Giá tham chiếu');
      if (showFeedback && typeof window.showToast === 'function') {
        window.showToast('Không kết nối được Binance API, đang dùng giá gần nhất.', 'info');
      }
    } finally {
      if (btn) btn.classList.remove('is-spinning');
    }
  }

  function connectBinanceStream() {
    disconnectBinanceStream();
    const syms = getCryptoSymbols();
    if (!syms.length || typeof WebSocket === 'undefined') return;

    const streams = syms.map(s => `${s.toLowerCase()}usdt@miniTicker`).join('/');
    try {
      const ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);
      binanceWs = ws;

      ws.onopen = () => {
        liveConnected = true;
        setLiveBadge(true, 'Binance Live');
      };

      ws.onmessage = event => {
        try {
          const msg = JSON.parse(event.data);
          const payload = msg?.data;
          if (!payload || !payload.s || !payload.c) return;
          const sym = String(payload.s).replace(/USDT$/, '');
          const nextPrice = parseFloat(payload.c);
          if (!Number.isFinite(nextPrice) || nextPrice <= 0) return;

          for (const a of assets) {
            if (a.type === 'crypto' && a.symbol.toUpperCase() === sym) {
              if (Math.abs(nextPrice - a.livePrice) / Math.max(a.livePrice, 1e-8) < 0.00002) continue;
              const dir = nextPrice > a.livePrice ? 1 : -1;
              a.livePrice = nextPrice;
              pendingTicks.set(a.id, dir);
            }
          }
          lastUpdatedAt = new Date();
          scheduleTickFlush();
        } catch {}
      };

      ws.onerror = () => {
        liveConnected = false;
      };

      ws.onclose = () => {
        liveConnected = false;
        if (binanceWs === ws) {
          setTimeout(() => {
            if (document.visibilityState === 'visible') connectBinanceStream();
          }, 8000);
        }
      };
    } catch {
      liveConnected = false;
    }
  }

  function disconnectBinanceStream() {
    if (binanceWs) {
      const old = binanceWs;
      binanceWs = null;
      try { old.close(); } catch {}
    }
  }

  // Throttle DOM updates to once per 1.4s via rAF so we stay locked at 60-90+ FPS
  function scheduleTickFlush() {
    if (tickFlushTimer) return;
    tickFlushTimer = setTimeout(() => {
      tickFlushTimer = null;
      requestAnimationFrame(patchLivePricesUI);
    }, 1400);
  }

  function setLiveBadge(isLive, text) {
    const el = document.getElementById('assetsLiveBadge');
    if (!el) return;
    el.classList.toggle('live', isLive);
    el.innerHTML = `<span class="pulse-dot"></span> ${text}`;
  }

  // Surgical DOM patch (no full list re-render!) + Live Tick Flash
  function patchLivePricesUI() {
    if (!pendingTicks.size && !document.getElementById('assetsGrandTotal')) return;

    const portfolio = computePortfolio();
    const grandEl = document.getElementById('assetsGrandTotal');
    const prevGrand = Number(grandEl?.dataset.rawVnd || portfolio.totalNetVND);
    const grandDir = portfolio.totalNetVND > prevGrand ? 1 : portfolio.totalNetVND < prevGrand ? -1 : 0;

    updateSummaryDOM(portfolio, { animateOdometer: false, grandDir });

    for (const [assetId, dir] of pendingTicks.entries()) {
      const asset = assets.find(a => a.id === assetId);
      if (!asset) continue;
      const m = computeAsset(asset);
      const priceEl = document.querySelector(`[data-asset-price="${assetId}"]`);
      const valEl = document.querySelector(`[data-asset-value="${assetId}"]`);
      const pnlEl = document.querySelector(`[data-asset-pnl="${assetId}"]`);

      if (priceEl) {
        priceEl.textContent = formatUnitPrice(asset.livePrice, asset.priceCurrency);
        flashTick(priceEl, dir);
      }
      if (valEl) {
        valEl.textContent = formatMoney(m.valueVND);
        flashTick(valEl, dir);
      }
      if (pnlEl) {
        const sign = m.pnlVND >= 0 ? '+' : '';
        pnlEl.textContent = `${sign}${m.pnlPct.toFixed(2)}% (${sign}${formatMoney(m.pnlVND)})`;
        pnlEl.className = `asset-pnl-pill ${m.pnlVND >= 0 ? 'pos' : 'neg'}`;
      }
    }
    pendingTicks.clear();

    // Also update group subtotal headers in place
    for (const type of ['crypto', 'stock', 'gold', 'cash', 'debt']) {
      const grpTotalEl = document.querySelector(`[data-group-total="${type}"]`);
      if (grpTotalEl) grpTotalEl.textContent = formatMoney(portfolio.byType[type] || 0);
      const grpPnlEl = document.querySelector(`[data-group-pnl="${type}"]`);
      if (grpPnlEl && ['crypto', 'stock', 'gold'].includes(type)) {
        const p = portfolio.pnlByType[type] || 0;
        const c = portfolio.costByType[type] || 0;
        const pct = c > 0 ? (p / c) * 100 : 0;
        const sign = p >= 0 ? '+' : '';
        grpPnlEl.textContent = `${sign}${pct.toFixed(2)}% (${sign}${formatMoney(p)})`;
        grpPnlEl.className = `asset-pnl-pill ${p >= 0 ? 'pos' : 'neg'}`;
      }
    }

    syncOverviewNetWorth();
  }

  // =========================================================================
  // 4. Rendering Portfolio UI
  // =========================================================================
  function updateSummaryDOM(portfolio, { animateOdometer = false, grandDir = 0 } = {}) {
    const countEl = document.getElementById('assetsCountBadge');
    if (countEl) countEl.textContent = `${assets.length} Mục tài sản`;

    const grandEl = document.getElementById('assetsGrandTotal');
    if (grandEl) {
      const nextText = formatMoney(portfolio.totalNetVND);
      grandEl.dataset.rawVnd = String(portfolio.totalNetVND);
      if (animateOdometer) rollText(grandEl, nextText, { duration: 480, stagger: 16 });
      else {
        grandEl.textContent = nextText;
        if (grandDir) flashTick(grandEl, grandDir);
      }
    }

    const subEl = document.getElementById('assetsGrandSub');
    if (subEl) {
      const others = ['VND', 'KRW', 'USD'].filter(c => c !== displayCurrency);
      subEl.textContent = others.map(c => `≈ ${formatMoney(portfolio.totalNetVND, c)}`).join('  ·  ');
    }

    const pnlBadge = document.getElementById('assetsTotalPnl');
    if (pnlBadge) {
      const sign = portfolio.totalInvestPnlVND >= 0 ? '+' : '';
      pnlBadge.className = `assets-hero-pnl ${portfolio.totalInvestPnlVND >= 0 ? 'pos' : 'neg'}`;
      pnlBadge.innerHTML = `${portfolio.totalInvestPnlVND >= 0 ? '↗' : '↘'} Lợi nhuận đầu tư: <strong>${sign}${portfolio.totalInvestPnlPct.toFixed(2)}% (${sign}${formatMoney(portfolio.totalInvestPnlVND)})</strong>`;
    }

    // 4-segment stacked bar & breakdown cards
    const cats = ['cash', 'crypto', 'stock', 'gold'];
    const barEl = document.getElementById('assetsAllocationBar');
    if (barEl) {
      barEl.innerHTML = cats.map(type => {
        const pct = portfolio.totalPositiveVND > 0 ? (portfolio.byType[type] / portfolio.totalPositiveVND) * 100 : 0;
        if (pct <= 0) return '';
        return `<span class="alloc-seg alloc-${type}" style="width:${pct.toFixed(2)}%" title="${CATEGORY_META[type].short}: ${pct.toFixed(1)}%"></span>`;
      }).join('');
    }

    for (const type of cats) {
      const val = portfolio.byType[type] || 0;
      const pct = portfolio.totalPositiveVND > 0 ? (val / portfolio.totalPositiveVND) * 100 : 0;
      const valEl = document.getElementById(`assetCatVal-${type}`);
      const pctEl = document.getElementById(`assetCatPct-${type}`);
      const subCatEl = document.getElementById(`assetCatSub-${type}`);
      const barMini = document.getElementById(`assetCatBar-${type}`);

      if (valEl) {
        const txt = formatMoney(val);
        if (animateOdometer) rollText(valEl, txt, { duration: 420, stagger: 14 });
        else valEl.textContent = txt;
      }
      if (pctEl) pctEl.textContent = `${Math.round(pct)}%`;
      if (barMini) barMini.style.width = `${Math.min(100, pct).toFixed(1)}%`;
      if (subCatEl) {
        if (type === 'cash') {
          subCatEl.textContent = 'An toàn & Sẵn sàng';
          subCatEl.className = 'asset-cat-sub';
        } else {
          const p = portfolio.pnlByType[type] || 0;
          const c = portfolio.costByType[type] || 0;
          const pPct = c > 0 ? (p / c) * 100 : 0;
          const sign = p >= 0 ? '+' : '';
          subCatEl.textContent = `${sign}${pPct.toFixed(1)}% (${sign}${formatMoney(p)})`;
          subCatEl.className = `asset-cat-sub ${p >= 0 ? 'pos' : 'neg'}`;
        }
      }
    }

    // Update filter chip counts
    const counts = { all: assets.length, crypto: 0, stock: 0, gold: 0, cash: 0, debt: 0 };
    for (const a of assets) counts[a.type] = (counts[a.type] || 0) + 1;
    for (const [k, n] of Object.entries(counts)) {
      const chipCount = document.getElementById(`assetChipCount-${k}`);
      if (chipCount) chipCount.textContent = String(n);
    }
  }

  function rollAssetKPIs() {
    const portfolio = computePortfolio();
    updateSummaryDOM(portfolio, { animateOdometer: true });
  }

  function escHtml(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const COIN_BRAND_COLORS = {
    BTC: '#f7931a', ETH: '#627eea', BNB: '#f3ba2f', SOL: '#9945ff',
    USDT: '#26a17b', USDC: '#2775ca', XRP: '#23292f', ADA: '#0033ad',
    DOGE: '#c2a633', TON: '#0098ea', AVAX: '#e84142', LINK: '#2a5ada',
    DOT: '#e6007a', MATIC: '#8247e5', ARB: '#28a0f0', OP: '#ff0420',
  };

  function assetAvatarMarkup(asset) {
    const sym = String(asset.symbol || '?').toUpperCase();
    const shortSym = escHtml(sym.slice(0, 4));
    if (asset.type === 'crypto') {
      const slug = sym.toLowerCase().replace(/[^a-z0-9]/g, '');
      const bg = COIN_BRAND_COLORS[sym] || '#d97706';
      const iconUrl = `https://assets.coincap.io/assets/icons/${slug}@2x.png`;
      return `<span class="asset-avatar asset-avatar-crypto has-coin-logo" style="--coin-bg:${bg}">
        <img class="coin-logo-img" src="${iconUrl}" alt="${shortSym}" width="32" height="32" loading="lazy" decoding="async"
             onerror="this.style.display='none';this.nextElementSibling.style.display='grid';">
        <span class="coin-logo-fallback" style="display:none">${shortSym}</span>
      </span>`;
    }
    return `<span class="asset-avatar asset-avatar-${asset.type}">${shortSym}</span>`;
  }

  function renderAssetsList() {
    const container = document.getElementById('assetsGroupsList');
    if (!container) return;

    const q = searchQuery.trim().toLowerCase();
    const filtered = assets.filter(a => {
      if (activeCategory !== 'all' && a.type !== activeCategory) return false;
      if (!q) return true;
      return (a.symbol || '').toLowerCase().includes(q) || (a.name || '').toLowerCase().includes(q);
    });

    const enriched = filtered.map(a => ({ asset: a, metrics: computeAsset(a) }));
    enriched.sort((x, y) => {
      if (sortMode === 'value-asc') return x.metrics.valueVND - y.metrics.valueVND;
      if (sortMode === 'pnl-desc') return y.metrics.pnlPct - x.metrics.pnlPct;
      if (sortMode === 'name-asc') return x.asset.name.localeCompare(y.asset.name);
      return y.metrics.valueVND - x.metrics.valueVND;
    });

    if (!enriched.length) {
      container.innerHTML = `<div class="assets-empty-state">
        <p>Không tìm thấy tài sản phù hợp.</p>
        <button type="button" class="action-btn" onclick="window.GozAssets.openModal()">+ Thêm tài sản mới</button>
      </div>`;
      return;
    }

    const order = ['crypto', 'stock', 'gold', 'cash', 'debt'];
    const portfolio = computePortfolio();
    const htmlParts = [];

    for (const type of order) {
      const items = enriched.filter(e => e.asset.type === type);
      if (!items.length) continue;
      const meta = CATEGORY_META[type];
      const grpTotal = portfolio.byType[type] || 0;
      const grpPnl = portfolio.pnlByType[type] || 0;
      const grpCost = portfolio.costByType[type] || 0;
      const grpPct = grpCost > 0 ? (grpPnl / grpCost) * 100 : 0;
      const sign = grpPnl >= 0 ? '+' : '';
      const showPnl = ['crypto', 'stock', 'gold'].includes(type);

      const rowsHtml = items.map(({ asset, metrics }) => {
        const s = metrics.pnlVND >= 0 ? '+' : '';
        const isCashLike = asset.type === 'cash' || asset.type === 'debt';
        const priceTag = isCashLike
          ? `<span class="asset-price-chip">${escHtml(asset.priceCurrency)}</span>`
          : `<span class="asset-price-chip" data-asset-price="${escHtml(asset.id)}">${formatUnitPrice(asset.livePrice, asset.priceCurrency)}</span>`;
        const metaLine = isCashLike
          ? `Số lượng: ${Number(asset.qty).toLocaleString('vi-VN')} ${escHtml(asset.priceCurrency)}`
          : `Nắm giữ: ${Number(asset.qty).toLocaleString('vi-VN', { maximumFractionDigits: 6 })} ${escHtml(asset.symbol)} · Giá mua: ${formatUnitPrice(asset.buyPrice, asset.priceCurrency)}`;
        const pnlTag = isCashLike
          ? `<span class="asset-pnl-pill neutral">${asset.type === 'debt' ? 'Khoản nợ' : 'Thanh khoản cao'}</span>`
          : `<span class="asset-pnl-pill ${metrics.pnlVND >= 0 ? 'pos' : 'neg'}" data-asset-pnl="${escHtml(asset.id)}">${s}${metrics.pnlPct.toFixed(2)}% (${s}${formatMoney(metrics.pnlVND)})</span>`;

        return `<div class="asset-row">
          <div class="asset-row-left">
            ${assetAvatarMarkup(asset)}
            <div class="asset-row-info">
              <div class="asset-row-title">
                <strong>${escHtml(asset.symbol)}</strong>
                <span class="asset-row-name">${escHtml(asset.name)}</span>
                ${priceTag}
              </div>
              <div class="asset-row-meta">${metaLine}</div>
            </div>
          </div>
          <div class="asset-row-right">
            <div class="asset-row-numbers">
              <strong class="asset-row-total" data-asset-value="${escHtml(asset.id)}">${asset.type === 'debt' ? '-' : ''}${formatMoney(metrics.valueVND)}</strong>
              ${pnlTag}
            </div>
            <div class="asset-row-actions">
              <button type="button" class="asset-icon-btn" onclick="window.GozAssets.openModal('${escHtml(asset.id)}')" title="Sửa tài sản" aria-label="Sửa ${escHtml(asset.name)}">✎</button>
              <button type="button" class="asset-icon-btn danger" onclick="window.GozAssets.remove('${escHtml(asset.id)}')" title="Xóa tài sản" aria-label="Xóa ${escHtml(asset.name)}">🗑</button>
            </div>
          </div>
        </div>`;
      }).join('');

      htmlParts.push(`<section class="panel asset-group-card">
        <header class="asset-group-head">
          <div class="asset-group-title">
            <span class="asset-group-dot" style="background:${meta.color}"></span>
            <div>
              <h3>Danh mục ${meta.label}</h3>
              <div class="asset-group-sub">
                <span>Tổng: <strong data-group-total="${type}">${formatMoney(grpTotal)}</strong></span>
                ${showPnl ? `<span class="asset-pnl-pill ${grpPnl >= 0 ? 'pos' : 'neg'}" data-group-pnl="${type}">${sign}${grpPct.toFixed(2)}% (${sign}${formatMoney(grpPnl)})</span>` : ''}
              </div>
            </div>
          </div>
          <button type="button" class="goal-add-btn asset-add-small" onclick="window.GozAssets.openModal(null, '${type}')">+ Thêm ${meta.short}</button>
        </header>
        <div class="asset-rows-list">${rowsHtml}</div>
      </section>`);
    }

    container.innerHTML = htmlParts.join('');
  }

  function renderAllAssets({ animateOdometer = false } = {}) {
    const portfolio = computePortfolio();
    updateSummaryDOM(portfolio, { animateOdometer });
    renderAssetDonutChart(portfolio);
    renderAssetsList();
    syncCurrencyButtons();
    syncFilterChips();
    syncOverviewNetWorth();
  }

  // Sync currency pills & Overview KPIs across the whole app
  function syncCurrencyButtons() {
    document.querySelectorAll('[data-currency-choice]').forEach(btn => {
      const active = btn.dataset.currencyChoice === displayCurrency;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function syncFilterChips() {
    document.querySelectorAll('[data-asset-filter]').forEach(btn => {
      const active = btn.dataset.assetFilter === activeCategory;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function syncOverviewNetWorth() {
    const portfolio = computePortfolio();
    const netEl = document.getElementById('totalNetWorth');
    const netSub = document.getElementById('netWorthKRW');
    if (!netEl) return;

    const { krwToVnd } = getRates();
    let cashBalanceVND = 0;
    if (typeof window.getAllTimeTotals === 'function') {
      const totals = window.getAllTimeTotals();
      cashBalanceVND = Math.round((totals?.balanceKRW || 0) * krwToVnd);
    }
    const combinedVND = Math.round((portfolio.totalNetVND || 0) + cashBalanceVND);
    renderNetWorthHistoryChart(combinedVND);
    scheduleNetWorthSnapshot(cashBalanceVND, portfolio.totalNetVND || 0, combinedVND);
    const nextText = formatMoney(combinedVND);
    if (netEl.dataset.odoRaw !== nextText) {
      netEl.dataset.odoRaw = nextText;
      netEl.textContent = nextText;
    }
    if (netSub) {
      const others = ['VND', 'KRW', 'USD'].filter(c => c !== displayCurrency);
      netSub.innerHTML = `≈ ${formatMoney(combinedVND, others[0])}<br><span class="sub-currency">≈ ${formatMoney(combinedVND, others[1])}</span>`;
    }
  }

  // =========================================================================
  // 5. CRUD Modal with Quick Chips, Autocomplete, Binance Auto-Price & Live Preview
  // =========================================================================
  const SUGGEST_CATALOG = {
    crypto: [
      { symbol: 'BTC',   name: 'Bitcoin',           rank: 1,  currency: 'USD' },
      { symbol: 'ETH',   name: 'Ethereum',          rank: 2,  currency: 'USD' },
      { symbol: 'USDT',  name: 'Tether USD',        rank: 3,  currency: 'USD', refPrice: 1 },
      { symbol: 'BNB',   name: 'Binance Coin',      rank: 4,  currency: 'USD' },
      { symbol: 'SOL',   name: 'Solana',            rank: 5,  currency: 'USD' },
      { symbol: 'XRP',   name: 'Ripple',            rank: 6,  currency: 'USD' },
      { symbol: 'USDC',  name: 'USD Coin',          rank: 7,  currency: 'USD', refPrice: 1 },
      { symbol: 'DOGE',  name: 'Dogecoin',          rank: 8,  currency: 'USD' },
      { symbol: 'ADA',   name: 'Cardano',           rank: 9,  currency: 'USD' },
      { symbol: 'TRX',   name: 'TRON',              rank: 10, currency: 'USD' },
      { symbol: 'TON',   name: 'Toncoin',           rank: 11, currency: 'USD' },
      { symbol: 'AVAX',  name: 'Avalanche',         rank: 12, currency: 'USD' },
      { symbol: 'LINK',  name: 'Chainlink',         rank: 13, currency: 'USD' },
      { symbol: 'SHIB',  name: 'Shiba Inu',         rank: 14, currency: 'USD' },
      { symbol: 'SUI',   name: 'Sui',               rank: 15, currency: 'USD' },
      { symbol: 'DOT',   name: 'Polkadot',          rank: 16, currency: 'USD' },
      { symbol: 'BCH',   name: 'Bitcoin Cash',      rank: 17, currency: 'USD' },
      { symbol: 'LTC',   name: 'Litecoin',          rank: 18, currency: 'USD' },
      { symbol: 'UNI',   name: 'Uniswap',           rank: 19, currency: 'USD' },
      { symbol: 'NEAR',  name: 'NEAR Protocol',     rank: 20, currency: 'USD' },
      { symbol: 'PEPE',  name: 'Pepe',              rank: 21, currency: 'USD' },
      { symbol: 'APT',   name: 'Aptos',             rank: 22, currency: 'USD' },
      { symbol: 'AAVE',  name: 'Aave',              rank: 23, currency: 'USD' },
      { symbol: 'ICP',   name: 'Internet Computer', rank: 24, currency: 'USD' },
      { symbol: 'XLM',   name: 'Stellar',           rank: 25, currency: 'USD' },
      { symbol: 'HBAR',  name: 'Hedera',            rank: 26, currency: 'USD' },
      { symbol: 'POL',   name: 'Polygon (POL)',     rank: 27, currency: 'USD' },
      { symbol: 'MATIC', name: 'Polygon (MATIC)',   rank: 28, currency: 'USD' },
      { symbol: 'ARB',   name: 'Arbitrum',          rank: 29, currency: 'USD' },
      { symbol: 'OP',    name: 'Optimism',          rank: 30, currency: 'USD' },
      { symbol: 'ENA',   name: 'Ethena',            rank: 31, currency: 'USD' },
      { symbol: 'ATOM',  name: 'Cosmos',            rank: 32, currency: 'USD' },
      { symbol: 'FIL',   name: 'Filecoin',          rank: 33, currency: 'USD' },
      { symbol: 'INJ',   name: 'Injective',         rank: 34, currency: 'USD' },
      { symbol: 'FET',   name: 'Fetch.ai (ASI)',    rank: 35, currency: 'USD' },
      { symbol: 'RENDER',name: 'Render',            rank: 36, currency: 'USD' },
      { symbol: 'TAO',   name: 'Bittensor',         rank: 37, currency: 'USD' },
      { symbol: 'WIF',   name: 'dogwifhat',         rank: 38, currency: 'USD' },
      { symbol: 'BONK',  name: 'Bonk',              rank: 39, currency: 'USD' },
      { symbol: 'FLOKI', name: 'Floki',             rank: 40, currency: 'USD' },
      { symbol: 'LDO',   name: 'Lido DAO',          rank: 41, currency: 'USD' },
      { symbol: 'MKR',   name: 'Maker',             rank: 42, currency: 'USD' },
      { symbol: 'CRV',   name: 'Curve DAO',         rank: 43, currency: 'USD' },
      { symbol: 'GRT',   name: 'The Graph',         rank: 44, currency: 'USD' },
      { symbol: 'SEI',   name: 'Sei',               rank: 45, currency: 'USD' },
      { symbol: 'TIA',   name: 'Celestia',          rank: 46, currency: 'USD' },
      { symbol: 'JUP',   name: 'Jupiter',           rank: 47, currency: 'USD' },
      { symbol: 'PYTH',  name: 'Pyth Network',      rank: 48, currency: 'USD' },
      { symbol: 'WLD',   name: 'Worldcoin',         rank: 49, currency: 'USD' },
      { symbol: 'STX',   name: 'Stacks',            rank: 50, currency: 'USD' },
      { symbol: 'RUNE',  name: 'THORChain',         rank: 51, currency: 'USD' },
      { symbol: 'IMX',   name: 'Immutable',         rank: 52, currency: 'USD' },
      { symbol: 'STRK',  name: 'Starknet',          rank: 53, currency: 'USD' },
      { symbol: 'ZK',    name: 'ZKsync',            rank: 54, currency: 'USD' },
      { symbol: 'NOT',   name: 'Notcoin',           rank: 55, currency: 'USD' },
      { symbol: 'VET',   name: 'VeChain',           rank: 56, currency: 'USD' },
      { symbol: 'ALGO',  name: 'Algorand',          rank: 57, currency: 'USD' },
      { symbol: 'CAKE',  name: 'PancakeSwap',       rank: 58, currency: 'USD' },
      { symbol: 'SAND',  name: 'The Sandbox',       rank: 59, currency: 'USD' },
      { symbol: 'MANA',  name: 'Decentraland',      rank: 60, currency: 'USD' },
    ],
    stock: [
      { symbol: 'FPT', name: 'FPT Corporation',      rank: 1, currency: 'VND', refPrice: 148500 },
      { symbol: 'VCB', name: 'Vietcombank',          rank: 2, currency: 'VND', refPrice: 93200 },
      { symbol: 'HPG', name: 'Tập đoàn Hòa Phát',    rank: 3, currency: 'VND', refPrice: 27400 },
      { symbol: 'MWG', name: 'Thế Giới Di Động',     rank: 4, currency: 'VND', refPrice: 61500 },
      { symbol: 'TCB', name: 'Techcombank',          rank: 5, currency: 'VND', refPrice: 24200 },
      { symbol: 'MBB', name: 'Ngân hàng Quân Đội',   rank: 6, currency: 'VND', refPrice: 25100 },
      { symbol: 'SSI', name: 'Chứng khoán SSI',      rank: 7, currency: 'VND', refPrice: 26300 },
      { symbol: 'VHM', name: 'Vinhomes',             rank: 8, currency: 'VND', refPrice: 41800 },
    ],
    gold: [
      { symbol: 'SJC',      name: 'Vàng miếng SJC 9999 (Chỉ)', rank: 1, currency: 'VND', refPrice: 8900000 },
      { symbol: 'NHAN9999', name: 'Vàng nhẫn 9999 (Chỉ)',      rank: 2, currency: 'VND', refPrice: 8750000 },
      { symbol: 'PNJ',      name: 'Vàng PNJ 24K (Chỉ)',        rank: 3, currency: 'VND', refPrice: 8720000 },
      { symbol: 'DOJI',     name: 'Vàng DOJI 9999 (Chỉ)',      rank: 4, currency: 'VND', refPrice: 8820000 },
    ],
    cash: [
      { symbol: 'VND', name: 'Tiền mặt ngân hàng VN', rank: 1, currency: 'VND', refPrice: 1 },
      { symbol: 'KRW', name: 'Tài khoản Hàn Quốc',    rank: 2, currency: 'KRW', refPrice: 1 },
      { symbol: 'USD', name: 'Tiền mặt USD',          rank: 3, currency: 'USD', refPrice: 1 },
    ],
    debt: [
      { symbol: 'THE_TD', name: 'Dư nợ thẻ tín dụng', rank: 1, currency: 'VND', refPrice: 1 },
      { symbol: 'VAY_NH', name: 'Vay ngân hàng',      rank: 2, currency: 'VND', refPrice: 1 },
      { symbol: 'VAY_BB', name: 'Vay cá nhân / Bạn bè', rank: 3, currency: 'VND', refPrice: 1 },
    ],
  };

  let modalPriceTimer = null;
  let remoteSearchTimer = null;
  const remoteCoinCache = new Map();

  function renderQuickChips(type) {
    const host = document.getElementById('assetQuickChips');
    if (!host) return;
    const list = (SUGGEST_CATALOG[type] || []).slice(0, 6);
    host.innerHTML = list.map(item =>
      `<button type="button" class="asset-quick-chip" onclick="window.GozAssets.pickSuggestion('${escHtml(item.symbol)}')">${escHtml(item.symbol)}</button>`
    ).join('');
  }

  function renderSuggestList(box, type, matches) {
    if (!matches.length) {
      box.hidden = true;
      return;
    }

    const headLabel = type === 'crypto' ? 'GỢI Ý ĐỒNG COIN (NHẤP ĐỂ CHỌN)'
      : type === 'stock' ? 'GỢI Ý CỔ PHIẾU VN (NHẤP ĐỂ CHỌN)'
      : 'GỢI Ý DANH MỤC (NHẤP ĐỂ CHỌN)';

    box.innerHTML = `<div class="asset-suggest-head">${headLabel}</div>` + matches.slice(0, 12).map(item => {
      const slug = item.symbol.toLowerCase().replace(/[^a-z0-9]/g, '');
      const bg = COIN_BRAND_COLORS[item.symbol] || '#38586b';
      const imgSrc = item.thumb || `https://assets.coincap.io/assets/icons/${slug}@2x.png`;
      const iconHtml = type === 'crypto'
        ? `<span class="asset-suggest-icon" style="--coin-bg:${bg}"><img src="${escHtml(imgSrc)}" alt="" width="24" height="24" onerror="this.style.display='none';this.nextElementSibling.style.display='grid';"><span style="display:none">${escHtml(item.symbol.slice(0, 3))}</span></span>`
        : `<span class="asset-suggest-icon text-only" style="--coin-bg:${bg}">${escHtml(item.symbol.slice(0, 3))}</span>`;
      const rankBadge = item.rank ? `<span class="asset-suggest-rank">#${item.rank}</span>` : '';
      return `<button type="button" class="asset-suggest-item" onmousedown="event.preventDefault(); window.GozAssets.pickSuggestion('${escHtml(item.symbol)}', '${escHtml(item.name)}')">
        ${iconHtml}
        <span class="asset-suggest-copy"><strong>${escHtml(item.symbol)}</strong><small>${escHtml(item.name)}</small></span>
        ${rankBadge}
      </button>`;
    }).join('');
    box.hidden = false;
  }

  async function searchCoinGeckoRemote(query) {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return;
    const typeEl = document.getElementById('assetTypeInput');
    const box = document.getElementById('assetSuggestDropdown');
    if (!typeEl || typeEl.value !== 'crypto' || !box) return;

    try {
      let coins = remoteCoinCache.get(q);
      if (!coins) {
        const res = await fetch(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(q)}`);
        if (!res.ok) return;
        const data = await res.json();
        coins = (data.coins || []).slice(0, 10).map(c => ({
          symbol: String(c.symbol || '').toUpperCase(),
          name: String(c.name || c.symbol || ''),
          rank: c.market_cap_rank || null,
          thumb: c.thumb || '',
          currency: 'USD',
        })).filter(c => c.symbol);
        remoteCoinCache.set(q, coins);
      }
      const currentVal = (document.getElementById('assetSymbolInput')?.value || '').trim().toLowerCase();
      if (currentVal !== q) return;
      if (coins.length) {
        renderSuggestList(box, 'crypto', coins);
        // Auto-fill display name if exact symbol match and name input is still empty
        const exact = coins.find(c => c.symbol.toLowerCase() === q);
        const nameEl = document.getElementById('assetNameInput');
        if (exact && nameEl && !nameEl.value.trim()) {
          nameEl.value = exact.name;
        }
      }
    } catch {}
  }

  function renderSuggestDropdown(query = '') {
    const box = document.getElementById('assetSuggestDropdown');
    const typeEl = document.getElementById('assetTypeInput');
    if (!box || !typeEl) return;
    const type = typeEl.value;
    const catalog = SUGGEST_CATALOG[type] || [];
    const q = query.trim().toLowerCase();
    const matches = catalog.filter(item =>
      !q || item.symbol.toLowerCase().includes(q) || item.name.toLowerCase().includes(q)
    );

    if (matches.length) {
      renderSuggestList(box, type, matches);
    } else if (type === 'crypto' && q.length >= 2) {
      box.innerHTML = `<div class="asset-suggest-head">Đang tìm "${escHtml(query.toUpperCase())}"...</div>`;
      box.hidden = false;
      clearTimeout(remoteSearchTimer);
      remoteSearchTimer = setTimeout(() => searchCoinGeckoRemote(q), 320);
    } else {
      box.hidden = true;
    }
  }

  function closeSuggest() {
    const box = document.getElementById('assetSuggestDropdown');
    if (box) box.hidden = true;
  }

  function parseGroupedNumber(val) {
    const clean = String(val ?? '').replace(/,/g, '').trim();
    if (!clean) return NaN;
    return parseFloat(clean);
  }

  function formatGroupedValue(raw) {
    if (raw === null || raw === undefined || raw === '') return '';
    const str = String(raw).replace(/,/g, '').replace(/[^0-9.]/g, '');
    if (!str) return '';
    const dotIdx = str.indexOf('.');
    const intRaw = dotIdx >= 0 ? str.slice(0, dotIdx) : str;
    const decRaw = dotIdx >= 0 ? str.slice(dotIdx + 1).replace(/\./g, '') : null;
    const intClean = intRaw.replace(/^0+(?=\d)/, '') || (decRaw !== null ? '0' : '');
    const intFormatted = intClean.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return decRaw !== null ? `${intFormatted}.${decRaw}` : intFormatted;
  }

  function formatNumericInput(input) {
    if (!input) return;
    const start = input.selectionStart ?? input.value.length;
    const beforeCursor = input.value.slice(0, start);
    const digitsBefore = beforeCursor.replace(/[^0-9.]/g, '').length;
    const formatted = formatGroupedValue(input.value);
    if (input.value !== formatted) {
      input.value = formatted;
      let pos = 0, seen = 0;
      while (pos < formatted.length && seen < digitsBefore) {
        if (/[0-9.]/.test(formatted[pos])) seen++;
        pos++;
      }
      try { input.setSelectionRange(pos, pos); } catch {}
    }
    updateModalPreview();
  }

  function setLiveHint(text, tone = '') {
    const hint = document.getElementById('assetLiveFetchHint');
    if (!hint) return;
    hint.textContent = text;
    hint.className = `asset-live-status-hint ${tone}`;
  }

  async function fetchModalLivePrice(manual = false) {
    const type = document.getElementById('assetTypeInput')?.value;
    const sym = (document.getElementById('assetSymbolInput')?.value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const liveInput = document.getElementById('assetLiveInput');
    const btn = document.getElementById('btnFetchSinglePrice');
    if (!sym || !liveInput) return;

    // Non-crypto: use catalog reference price if available
    if (type !== 'crypto') {
      const found = (SUGGEST_CATALOG[type] || []).find(i => i.symbol === sym);
      if (found?.refPrice !== undefined) {
        liveInput.value = formatGroupedValue(found.refPrice);
        setLiveHint('· Giá tham chiếu', 'ok');
        updateModalPreview();
      }
      return;
    }

    if (sym === 'USDT' || sym === 'USDC') {
      liveInput.value = '1';
      setLiveHint('· Stablecoin ($1.00)', 'ok');
      updateModalPreview();
      return;
    }

    if (btn) btn.classList.add('is-spinning');
    setLiveHint('· Đang lấy giá Binance...', '');
    try {
      const res = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(sym + 'USDT')}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Không tìm thấy cặp trên Binance');
      const data = await res.json();
      const price = parseFloat(data.price);
      if (Number.isFinite(price) && price > 0) {
        const formatted = price < 0.01 ? Number(price.toFixed(6)) : price < 1 ? Number(price.toFixed(4)) : Number(price.toFixed(2));
        liveInput.value = formatGroupedValue(formatted);
        setLiveHint('· Đã cập nhật từ Binance Live', 'ok');
        updateModalPreview();
      }
    } catch {
      setLiveHint(manual ? '· Không tìm thấy trên Binance, hãy nhập tay' : '· Nhập giá thủ công nếu coin chưa lên Binance', 'warn');
    } finally {
      if (btn) btn.classList.remove('is-spinning');
    }
  }

  function pickSuggestion(symbol, explicitName = '') {
    const type = document.getElementById('assetTypeInput')?.value || 'crypto';
    const item = (SUGGEST_CATALOG[type] || []).find(x => x.symbol === symbol);
    const symEl = document.getElementById('assetSymbolInput');
    const nameEl = document.getElementById('assetNameInput');
    const curEl = document.getElementById('assetCurInput');
    if (symEl) symEl.value = symbol;
    if (nameEl) nameEl.value = explicitName || item?.name || symbol;
    if (curEl && item?.currency) {
      curEl.value = item.currency;
      window.GlassSelect?.refresh?.(curEl);
    }
    closeSuggest();
    fetchModalLivePrice(false);
    document.getElementById('assetQtyInput')?.focus();
  }

  function onTypeChange(type) {
    const curEl = document.getElementById('assetCurInput');
    if (curEl) {
      curEl.value = type === 'crypto' ? 'USD' : 'VND';
      window.GlassSelect?.refresh?.(curEl);
    }
    const titleEl = document.getElementById('assetModalTitle');
    if (titleEl && !editingId) {
      const titles = {
        crypto: 'Thêm Đồng Coin (Crypto)',
        stock: 'Thêm Cổ Phiếu VN',
        gold: 'Thêm Vàng (Gold)',
        cash: 'Thêm Tiền Mặt',
        debt: 'Thêm Khoản Vay & Nợ',
      };
      titleEl.textContent = titles[type] || 'Thêm tài sản mới';
    }
    renderQuickChips(type);
    setLiveHint('');
    updateModalPreview();
  }

  function onSymbolInput(value) {
    renderSuggestDropdown(value);
    const type = document.getElementById('assetTypeInput')?.value;
    const sym = value.trim().toUpperCase();
    const match = (SUGGEST_CATALOG[type] || []).find(i => i.symbol === sym);
    const nameEl = document.getElementById('assetNameInput');
    if (match && nameEl) {
      nameEl.value = match.name;
    }
    clearTimeout(modalPriceTimer);
    if (sym.length >= 2) {
      modalPriceTimer = setTimeout(() => fetchModalLivePrice(false), 420);
    }
  }

  function updateModalPreview() {
    const qty = parseGroupedNumber(document.getElementById('assetQtyInput')?.value) || 0;
    const cur = document.getElementById('assetCurInput')?.value || 'USD';
    const liveVal = parseGroupedNumber(document.getElementById('assetLiveInput')?.value);
    const buyVal = parseGroupedNumber(document.getElementById('assetBuyInput')?.value);
    const live = Number.isFinite(liveVal) && liveVal > 0 ? liveVal : (Number.isFinite(buyVal) && buyVal > 0 ? buyVal : 0);
    const buy = Number.isFinite(buyVal) && buyVal > 0 ? buyVal : live;

    const totalUnit = qty * live;
    const totalVND = toVND(totalUnit, cur);
    const costVND = toVND(qty * buy, cur);
    const pnlVND = totalVND - costVND;
    const pnlPct = costVND > 0 ? (pnlVND / costVND) * 100 : 0;

    const totalEl = document.getElementById('assetPreviewTotal');
    const pnlEl = document.getElementById('assetPreviewPnl');
    if (totalEl) {
      totalEl.textContent = cur === 'VND'
        ? `${formatMoney(totalVND, 'VND')}  ≈  ${formatMoney(totalVND, 'USD')}`
        : `${formatUnitPrice(totalUnit, cur)}  ≈  ${formatMoney(totalVND, 'VND')}`;
    }
    if (pnlEl) {
      const sign = pnlVND >= 0 ? '+' : '';
      const pnlInCur = cur === 'VND' ? formatMoney(pnlVND, 'VND') : formatUnitPrice(qty * (live - buy), cur);
      pnlEl.textContent = `${sign}${pnlPct.toFixed(2)}% (${sign}${pnlInCur})`;
      pnlEl.className = pnlVND >= 0 ? 'pos' : 'neg';
    }
  }

  function openModal(id = null, presetType = 'crypto') {
    editingId = id;
    const modal = document.getElementById('assetFormModal');
    if (!modal) return;
    const existing = id ? assets.find(a => a.id === id) : null;
    const type = existing?.type || presetType;

    const typeEl = document.getElementById('assetTypeInput');
    const curEl = document.getElementById('assetCurInput');
    typeEl.value = type;
    curEl.value = existing?.priceCurrency || (type === 'crypto' ? 'USD' : 'VND');
    window.GlassSelect?.refresh?.(typeEl);
    window.GlassSelect?.refresh?.(curEl);

    document.getElementById('assetSymbolInput').value = existing?.symbol || '';
    document.getElementById('assetNameInput').value = existing?.name || '';
    document.getElementById('assetQtyInput').value = existing ? formatGroupedValue(existing.qty) : '';
    document.getElementById('assetBuyInput').value = existing ? formatGroupedValue(existing.buyPrice) : '';
    document.getElementById('assetLiveInput').value = existing ? formatGroupedValue(existing.livePrice) : '';
    document.getElementById('assetModalTitle').textContent = existing ? 'Chỉnh sửa tài sản' : (type === 'crypto' ? 'Thêm Đồng Coin (Crypto)' : 'Thêm tài sản mới');

    renderQuickChips(type);
    closeSuggest();
    setLiveHint(existing ? '' : (type === 'crypto' ? '· Tự động lấy từ Binance khi nhập mã' : ''));
    updateModalPreview();

    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    setTimeout(() => document.getElementById('assetSymbolInput')?.focus(), 60);
  }

  function closeModal() {
    const modal = document.getElementById('assetFormModal');
    if (!modal) return;
    closeSuggest();
    clearTimeout(modalPriceTimer);
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
    editingId = null;
  }

  async function saveFromModal(e) {
    if (e) e.preventDefault();
    const type = document.getElementById('assetTypeInput').value;
    const symbol = document.getElementById('assetSymbolInput').value.trim().toUpperCase();
    const name = document.getElementById('assetNameInput').value.trim() || symbol;
    const qty = parseGroupedNumber(document.getElementById('assetQtyInput').value);
    const liveInput = parseGroupedNumber(document.getElementById('assetLiveInput').value);
    const buyInput = parseGroupedNumber(document.getElementById('assetBuyInput').value);
    const livePrice = Number.isFinite(liveInput) && liveInput > 0 ? liveInput : (Number.isFinite(buyInput) && buyInput >= 0 ? buyInput : 0);
    const buyPrice = Number.isFinite(buyInput) && buyInput >= 0 ? buyInput : livePrice;
    const priceCurrency = document.getElementById('assetCurInput').value;

    if (!symbol || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(livePrice) || livePrice < 0) {
      window.showToast?.('Vui lòng nhập mã tài sản, số lượng và giá hợp lệ!', 'error');
      return;
    }

    const wasEditing = Boolean(editingId);
    const targetId = editingId;
    const draft = { type, symbol, name, qty, buyPrice, livePrice, priceCurrency };

    if (!isDemoMode() && window.currentUser && typeof window.savePortfolioAsset === 'function') {
      try {
        if (wasEditing) {
          const updated = await window.updatePortfolioAsset(targetId, draft);
          const idx = assets.findIndex(a => a.id === targetId);
          if (idx >= 0) assets[idx] = updated;
          else assets.unshift(updated);
        } else {
          const created = await window.savePortfolioAsset(draft);
          assets.unshift(created);
        }
      } catch (err) {
        console.error('Save portfolio asset error:', err);
        window.showToast?.('Lỗi lưu tài sản lên Supabase: ' + (err.message || err), 'error');
        return;
      }
    } else {
      if (wasEditing) {
        const idx = assets.findIndex(a => a.id === targetId);
        if (idx >= 0) assets[idx] = { ...assets[idx], ...draft };
      } else {
        assets.unshift({ id: 'ast-' + Date.now(), ...draft });
      }
    }

    saveAssets();
    closeModal();
    renderAllAssets({ animateOdometer: true });
    if (typeof window.renderSummary === 'function') window.renderSummary();
    if (type === 'crypto') {
      fetchBinanceSnapshot(false);
      connectBinanceStream();
    }
    window.showToast?.(wasEditing ? `Đã cập nhật ${symbol}` : `Đã thêm ${symbol} vào danh mục`, 'success');
  }

  async function removeAsset(id) {
    const item = assets.find(a => a.id === id);
    if (!item) return;
    if (!isDemoMode() && window.currentUser && typeof window.deletePortfolioAsset === 'function') {
      try {
        await window.deletePortfolioAsset(id);
      } catch (err) {
        console.error('Delete portfolio asset error:', err);
        window.showToast?.('Lỗi xóa tài sản: ' + (err.message || err), 'error');
        return;
      }
    }
    assets = assets.filter(a => a.id !== id);
    saveAssets();
    renderAllAssets({ animateOdometer: true });
    if (typeof window.renderSummary === 'function') window.renderSummary();
    window.showToast?.(`Đã xóa ${item.symbol} khỏi danh mục`, 'info');
  }

  document.addEventListener('pointerdown', e => {
    const wrap = document.querySelector('.asset-symbol-wrap');
    if (wrap && !wrap.contains(e.target)) closeSuggest();
  });

  // =========================================================================
  // 6. Public API & Initialization
  // =========================================================================
  window.GozAssets = {
    getCurrency: () => displayCurrency,
    setCurrency(nextCur) {
      if (!['VND', 'KRW', 'USD'].includes(nextCur) || nextCur === displayCurrency) return;
      displayCurrency = nextCur;
      try { localStorage.setItem(CURRENCY_KEY, nextCur); } catch {}
      renderAllAssets({ animateOdometer: true });
      // Update ALL Overview KPI cards (Balance, Income, Expense, Reserve) and roll them smoothly
      if (typeof window.renderSummary === 'function') window.renderSummary();
      rollOverviewKPIs();
      if (typeof window.showToast === 'function') {
        window.showToast(`Đã chuyển đơn vị hiển thị sang ${nextCur}`, 'info');
      }
    },
    setFilter(cat) {
      activeCategory = cat || 'all';
      syncFilterChips();
      renderAssetsList();
    },
    setSearch(q) {
      searchQuery = q || '';
      renderAssetsList();
    },
    setSort(mode) {
      sortMode = mode || 'value-desc';
      renderAssetsList();
    },
    refreshPrices: () => fetchAllMarketPrices(true),
    render: opts => renderAllAssets(opts),
    loadFromSupabase,
    resetForLogout,
    openModal,
    closeModal,
    saveFromModal,
    remove: removeAsset,
    getPortfolio: computePortfolio,
    onTypeChange,
    onSymbolInput,
    openSuggest: () => renderSuggestDropdown(document.getElementById('assetSymbolInput')?.value || ''),
    pickSuggestion,
    fetchModalLivePrice,
    updateModalPreview,
    formatNumericInput,
  };

  document.addEventListener('DOMContentLoaded', () => {
    renderAllAssets({ animateOdometer: false });
    if (typeof window.renderSummary === 'function') window.renderSummary();
    fetchAllMarketPrices(false);
    connectBinanceStream();
    setInterval(() => {
      if (navigator.onLine && !document.hidden) {
        fetchVNStockPrices().then(u => { if (u > 0) renderAllAssets({ animateOdometer: false }); });
        fetchGoldPrice().then(u => { if (u > 0) renderAllAssets({ animateOdometer: false }); });
      }
    }, 120000);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) disconnectBinanceStream();
    else {
      fetchBinanceSnapshot(false);
      connectBinanceStream();
    }
  });
})();
