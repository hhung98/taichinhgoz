(() => {
  'use strict';

  const root = document.documentElement;
  const browserTint = document.getElementById('metaThemeColor');
  const themeColor = theme => (theme === 'dark' ? '#111110' : '#e1e5e2');

  // Restore saved accent & theme immediately to avoid flash
  try {
    const savedAccent = localStorage.getItem('goz_accent');
    if (savedAccent && ['Iridescent', 'Cyan', 'Violet'].includes(savedAccent)) {
      root.dataset.accent = savedAccent;
    }
    const savedTheme = localStorage.getItem('theme') === 'light' ? 'light' : 'dark';
    root.dataset.theme = savedTheme;
    if (browserTint) browserTint.content = themeColor(savedTheme);
    if (localStorage.getItem('goz_privacy_mode') === '1') {
      root.dataset.privacy = 'on';
    }
  } catch {
    // ignore storage errors
  }

  window.setSoftUIAccent = function (accent) {
    if (!['Iridescent', 'Cyan', 'Violet'].includes(accent)) return;
    if (accent === 'Iridescent') delete root.dataset.accent;
    else root.dataset.accent = accent;
    try { localStorage.setItem('goz_accent', accent); } catch {}
    document.querySelectorAll('[data-accent-choice]').forEach(btn => {
      const active = btn.dataset.accentChoice === accent;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('active', active);
    });
    const labels = { Iridescent: 'Xanh Slate', Cyan: 'Ngọc Cyan', Violet: 'Tím Violet' };
    if (typeof window.showToast === 'function') {
      window.showToast(`Đã đổi màu nhấn sang ${labels[accent] || accent}`, 'success');
    }
  };

  function setupThemeToggles() {
    const toggles = document.querySelectorAll('.softui-theme-toggle');
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduceMotion = () => motionPreference.matches || root.dataset.motion === 'reduced';
    let cancelMotion = null;

    function getTheme() {
      return root.dataset.theme === 'dark' ? 'dark' : 'light';
    }

    function updateButtons() {
      const dark = getTheme() === 'dark';
      for (const toggle of toggles) {
        toggle.setAttribute('aria-pressed', String(dark));
        toggle.title = dark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối';
      }
    }

    function applyNext(nextTheme) {
      root.dataset.theme = nextTheme;
      if (browserTint) browserTint.content = themeColor(nextTheme);
      try { localStorage.setItem('theme', nextTheme); } catch {}
      if (typeof window.isDark !== 'undefined') window.isDark = nextTheme === 'dark';
      updateButtons();
      // Invalidate cached charts & re-render active tab charts so colors match theme
      window.invalidateTabCache?.();
      requestAnimationFrame(() => {
        if (typeof window.renderBudgetOverviewChart === 'function') window.renderBudgetOverviewChart();
        if (typeof window.renderPieCharts === 'function') window.renderPieCharts();
        if (typeof window.renderExchangeRateChart === 'function') window.renderExchangeRateChart();
      });
    }

    function settleTheme() {
      if (!cancelMotion) return false;
      cancelMotion();
      cancelMotion = null;
      updateButtons();
      return true;
    }

    function crossfade(toggle, nextTheme) {
      root.setAttribute('data-theme-transition', '');
      toggle.dataset.iconMotion = 'crossfade';
      const clearStyle = () => {
        root.removeAttribute('data-theme-transition');
        delete toggle.dataset.iconMotion;
      };
      const transition = document.startViewTransition(() => {
        if (cancelMotion === cancel) applyNext(nextTheme);
      });
      const cancel = () => {
        transition.skipTransition();
        clearStyle();
      };
      cancelMotion = cancel;
      const clear = () => {
        if (cancelMotion !== cancel) return;
        cancelMotion = null;
        clearStyle();
      };
      transition.ready.catch(() => {});
      transition.finished.then(clear, clear);
    }

    function switchTheme(event) {
      const toggle = event.currentTarget;
      const nextTheme = getTheme() === 'dark' ? 'light' : 'dark';
      if (settleTheme()) {
        applyNext(nextTheme);
        return;
      }
      if (reduceMotion() || document.hidden) applyNext(nextTheme);
      else if (typeof document.startViewTransition === 'function') crossfade(toggle, nextTheme);
      else applyNext(nextTheme);
    }

    updateButtons();
    for (const toggle of toggles) toggle.addEventListener('click', switchTheme);
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupThemeToggles();

    const tabs = [...document.querySelectorAll('.dock-tabs [data-view][role="tab"]')];
    const workspace = document.getElementById('workspace');
    const pageContent = document.getElementById('page-content');
    const status = document.getElementById('navigation-status');
    const dock = document.querySelector('.dock');
    const dockTabs = document.querySelector('.dock-tabs');
    const dockOutline = document.querySelector('.dock-outline');
    if (!workspace || !dock || !dockOutline || !tabs.length) return;

    const desktopDockViewBox = dockOutline.getAttribute('viewBox');
    const contour = document.getElementById('dock-contour');
    const indicator = document.querySelector('.active-indicator');
    const mobileDock = window.matchMedia('(max-width: 650px)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const motionReduced = () => reducedMotion.matches || root.dataset.motion === 'reduced';
    const pageTitle = document.getElementById('page-title');
    const pageTitleText = document.getElementById('page-title-text');
    const pageTitleIcon = document.getElementById('page-title-icon');
    const submenu = document.getElementById('sub-menu');
    const submenuContent = document.querySelector('.sub-menu-content');
    const submenuItems = document.getElementById('sub-menu-items');
    const submenuToggle = document.getElementById('mobile-submenu-toggle');
    const submenuStaticEdge = document.getElementById('sub-menu-static-edge');
    const submenuLiquidEdge = document.getElementById('sub-menu-liquid-edge');
    const submenuEdge = document.getElementById('sub-menu-edge');
    const shell = document.querySelector('.dashboard-shell');
    const baseContour = document.getElementById('panel-base-contour');
    const liquidEdge = document.getElementById('panel-liquid-edge');
    const panelContour = document.getElementById('panel-contour');
    const panelEdge = document.getElementById('panel-edge');
    const accountMenu = document.getElementById('account-menu');
    const accountToggle = document.getElementById('account-toggle');
    const accountDropdown = document.getElementById('account-dropdown');

    const panelInset = 1.5;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const smoothstep = (min, max, value) => {
      const t = clamp((value - min) / (max - min), 0, 1);
      return t * t * (3 - 2 * t);
    };

    let selectedTab = tabs.find(tab => tab.getAttribute('aria-selected') === 'true') || tabs[0];
    let frame = 0;
    let lastTime = 0;
    let velocity = 0;
    let layout;
    let pullY = null;
    let pullStrength = 1;
    let notchProgress = 1;
    let hoverTab = null, hoverTarget = 0, hoverStrength = 0, hoverY = null, hoverTargetY = null;

    function centerOf(tab) {
      const horizontal = mobileDock.matches;
      let center = (horizontal ? tab.offsetWidth : tab.offsetHeight) / 2;
      for (let element = tab; element && element !== dock; element = element.offsetParent) {
        center += horizontal ? element.offsetLeft : element.offsetTop;
      }
      return center;
    }

    let position = centerOf(selectedTab);
    let target = position;
    let originPosition = position;
    let motionStart = null;
    let motionDuration = 0;

    function panelY(localY) {
      return clamp(
        layout.dockTop + localY * layout.scale,
        layout.radius + layout.notchDepth + layout.span + 4,
        layout.height - layout.radius - layout.span - 4
      );
    }

    function circleY() { return panelY(position); }

    function measureLayout() {
      if (document.getElementById('appWrapper')?.dataset.navMode === 'top' && !mobileDock.matches) return;
      const width = workspace.clientWidth;
      const height = workspace.clientHeight;
      if (width < 40 || height < 40) return;

      const mobile = mobileDock.matches;
      const dockModeChanged = layout?.mobile !== mobile;
      const radius = parseFloat(getComputedStyle(workspace).borderTopLeftRadius) || 28;
      const panelRect = workspace.getBoundingClientRect();
      const dockRect = mobile ? panelRect : dock.getBoundingClientRect();
      const scale = !mobile && dock.offsetWidth ? dockRect.width / dock.offsetWidth : 0;
      const notchDepth = width < 300 ? 44 : 52;
      workspace.style.setProperty('--panel-step-depth', `${notchDepth}px`);

      const subRect = submenu.getBoundingClientRect();
      const subRadius = parseFloat(getComputedStyle(submenu).borderTopLeftRadius) || 12;
      const accountLeft = accountMenu.getBoundingClientRect().left - panelRect.left;
      const shoulder = mobile ? 20 : Math.min(28, Math.max(12, submenu.clientWidth * 0.14));
      const ledge = mobile
        ? Math.max(radius + shoulder * 2, accountLeft - 10)
        : subRect.right - panelRect.left + shoulder;
      const end = Math.min(ledge, width - radius - 12);

      layout = {
        width, height, radius, scale, end, mobile,
        bottomCap: mobile ? 0 : (dock.offsetHeight || 720) - 50.5,
        subTop: subRect.top - panelRect.top,
        subWidth: submenu.clientWidth,
        subHeight: submenu.clientHeight,
        subRadius,
        notchDepth,
        shoulder,
        dockTop: dockRect.top - panelRect.top,
        span: Math.min(64, Math.max(30, 36 * scale * 2.25), Math.max(12, (height - radius * 2 - notchDepth) / 2 - 6)),
        pullDepth: scale ? clamp(panelRect.left - (dockRect.left + 124 * scale) - 3, 0, 18) : 0,
      };

      if (!mobile) workspace.style.setProperty('--content-left', `${subRect.right - panelRect.left + 28}px`);
      const titleLeft = mobile ? 18 : subRect.left - panelRect.left + parseFloat(getComputedStyle(submenuContent).paddingLeft) + 13;
      const titleRight = mobile ? accountLeft - 10 : end - shoulder * 2 - 8;
      workspace.style.setProperty('--title-left', `${titleLeft}px`);
      workspace.style.setProperty('--title-width', `${Math.max(44, titleRight - titleLeft)}px`);

      drawFrame();

      if (mobile || dockModeChanged) {
        if (dockModeChanged) dockTabs.setAttribute('aria-orientation', mobile ? 'horizontal' : 'vertical');
        if (mobile) {
          layout.dockWidth = dock.clientWidth;
          layout.dockHeight = dock.clientHeight;
          layout.indicatorSize = indicator.offsetWidth;
          layout.indicatorY = parseFloat(getComputedStyle(dock).getPropertyValue('--mobile-dock-circle-y')) || 29;
          dockOutline.setAttribute('viewBox', `0 0 ${layout.dockWidth} ${layout.dockHeight}`);
        } else {
          dockOutline.setAttribute('viewBox', desktopDockViewBox);
        }
        target = centerOf(selectedTab);
        hoverTab = null;
        hoverTarget = 0;
        hoverTargetY = null;
        hoverY = panelY(target);
        settle();
        if (mobile) drawPanel();
        return;
      }

      if (pullY === null || motionReduced()) pullY = circleY();
      if (hoverTab) hoverTargetY = panelY(centerOf(hoverTab));
      if (hoverY === null) hoverY = circleY();
      paint();
      if (!motionReduced() && Math.abs(pullY - circleY()) > 0.15) startMotion();
    }

    function drawFrame() {
      const { width, height, radius, end, notchDepth, shoulder, span } = layout;
      function outline(inset) {
        const r = Math.max(8, radius - inset);
        const right = width - inset;
        const bottom = height - inset;
        const x2 = end + inset * 0.4;
        const floor = notchDepth + inset;
        const first = `M${inset + r} ${floor} H${x2 - shoulder * 2}
          C${x2 - shoulder} ${floor} ${x2 - shoulder} ${inset} ${x2} ${inset}`;
        const last = `H${right - r} Q${right} ${inset} ${right} ${inset + r}
          V${bottom - r} Q${right} ${bottom} ${right - r} ${bottom}
          H${inset + r} Q${inset} ${bottom} ${inset} ${bottom - r}`;
        const corner = `Q${inset} ${floor} ${inset + r} ${floor}`;
        return {
          base: `${first} ${last} V${floor + r} ${corner} Z`,
          rim: `${first} ${last} M${inset} ${floor + r} ${corner}`,
        };
      }
      const outer = outline(panelInset);
      baseContour.setAttribute('d', outer.base);
      panelContour.setAttribute('d', outer.rim);
      panelEdge.setAttribute('gradientTransform', `scale(${width} ${height})`);

      if (layout.mobile) return;
      const { subWidth: sw, subHeight: sh, subRadius: sr } = layout;
      if (sw < 20 || sh < 20) return;
      layout.subSpan = Math.min(span, Math.max(8, (sh - sr * 2) / 2 - 4));
      submenuStaticEdge.setAttribute('d', `M1.5 ${sr} Q1.5 1.5 ${sr} 1.5
        H${sw - sr} Q${sw - 1.5} 1.5 ${sw - 1.5} ${sr}
        V${sh - sr} Q${sw - 1.5} ${sh - 1.5} ${sw - sr} ${sh - 1.5}
        H${sr} Q1.5 ${sh - 1.5} 1.5 ${sh - sr}`);
      submenuEdge.setAttribute('gradientTransform', `scale(${sw} ${sh})`);
    }

    function bendPath(x, y, above, below, depth) {
      const round = value => Math.round(value * 100) / 100;
      const tip = round(x - depth);
      return `V${round(y - above)}
        C${x} ${round(y - above * 0.58)} ${tip} ${round(y - above * 0.5)} ${tip} ${round(y)}
        C${tip} ${round(y + below * 0.5)} ${x} ${round(y + below * 0.58)} ${x} ${round(y + below)}`;
    }

    function edgePath(x, start, end, cy, span, depth, hy, hoverSpan, hoverDepth) {
      const selected = bendPath(x, cy, span, span, depth);
      const previewAbove = hy < cy;
      const above = Math.min(hoverSpan, hy - (previewAbove ? start : cy + span));
      const below = Math.min(hoverSpan, (previewAbove ? cy - span : end) - hy);
      const previewDepth = hoverDepth * smoothstep(0, hoverSpan / 2, Math.min(above, below));
      const preview = previewDepth >= 0.005 ? bendPath(x, hy, above, below, previewDepth) : '';
      return `M${x} ${start} ${previewAbove ? preview + selected : selected + preview} V${end}`;
    }

    function updatePath(element, path) {
      if (element.getAttribute('d') !== path) element.setAttribute('d', path);
    }

    function drawPanel() {
      if (!layout) return;
      const { height, radius, notchDepth, span } = layout;
      const minY = radius + notchDepth + span + 4;
      const maxY = height - radius - span - 4;
      if (!Number.isFinite(minY) || !Number.isFinite(maxY) || maxY <= minY) return;
      const fallbackY = clamp(circleY(), minY, maxY);
      const cy = Number.isFinite(pullY) ? clamp(pullY, minY, maxY) : fallbackY;
      const hy = Number.isFinite(hoverY) ? clamp(hoverY, minY, maxY) : cy;
      const depth = Number.isFinite(layout.pullDepth * pullStrength) ? layout.pullDepth * pullStrength : 0;
      const hoverDepth = Number.isFinite(layout.pullDepth * 0.38 * hoverStrength) ? layout.pullDepth * 0.38 * hoverStrength : 0;
      updatePath(liquidEdge, edgePath(panelInset, radius + notchDepth, height - radius, cy, span, depth, hy, span * 0.85, hoverDepth));
      if (layout.mobile) return;
      const { subSpan: ss, subRadius: sr, subHeight: sh, subTop } = layout;
      if (!ss || sh < 20 || !Number.isFinite(subTop)) return;
      const subMin = sr + ss + 4;
      const subMax = sh - sr - ss - 4;
      if (subMax <= subMin) return;
      const sy = clamp(cy - subTop, subMin, subMax);
      const shy = clamp(hy - subTop, subMin, subMax);
      updatePath(submenuLiquidEdge, edgePath(panelInset, sr, sh - sr, sy, ss, depth * 0.85, shy, ss * 0.85, hoverDepth * 0.85));
    }

    function makeContour(center) {
      const edge = 94;
      const notchRadius = 52;
      const circleX = edge + notchRadius - (edge + notchRadius - 88) * notchProgress;
      const filletRadius = 32;
      const filletX = edge - filletRadius;
      const distance = notchRadius + filletRadius;
      const shoulder = Math.sqrt(distance ** 2 - (filletX - circleX) ** 2);
      const tangentX = circleX + (filletX - circleX) * notchRadius / distance;
      const tangentY = shoulder * notchRadius / distance;
      const largeArc = tangentX >= circleX ? 1 : 0;
      const bottomCap = layout.bottomCap;
      return `M48.5 5 A45.5 45.5 0 0 1 94 50.5
        V${center - shoulder}
        A${filletRadius} ${filletRadius} 0 0 1 ${tangentX} ${center - tangentY}
        A${notchRadius} ${notchRadius} 0 ${largeArc} 0 ${tangentX} ${center + tangentY}
        A${filletRadius} ${filletRadius} 0 0 1 ${edge} ${center + shoulder}
        V${bottomCap} A45.5 45.5 0 0 1 3 ${bottomCap}
        V50.5 A45.5 45.5 0 0 1 48.5 5 Z`;
    }

    function makeMobileContour(center) {
      const { dockWidth, dockHeight, indicatorSize, indicatorY } = layout;
      const left = 1, top = 1, right = dockWidth - 1, bottom = dockHeight - 1;
      const cap = Math.min((bottom - top) / 2, (right - left) / 2);
      const leftCap = left + cap, rightCap = right - cap, capY = top + cap;
      const capArc = (x, y) => `A${cap} ${cap} 0 0 1 ${x} ${y}`;
      const capsule = `M${leftCap} ${top} H${rightCap} ${capArc(rightCap, bottom)} H${leftCap} ${capArc(leftCap, top)} Z`;
      if (notchProgress === 0) return capsule;

      const notchRadius = indicatorSize / 2 + 4;
      const circleY = top - notchRadius + (indicatorY - top + notchRadius) * notchProgress;
      const fillet = Math.min(13, cap / 2);
      const reach = notchRadius + fillet;
      const flatY = top + fillet;
      const span = Math.sqrt(Math.max(0, reach ** 2 - (flatY - circleY) ** 2));

      function shoulder(side) {
        const flatX = center + side * span;
        let x = flatX, y = top, filletX = flatX, filletY = flatY, edge = 'top';
        if (flatX < leftCap || flatX > rightCap) {
          edge = flatX < leftCap ? 'left' : 'right';
          const capX = edge === 'left' ? leftCap : rightCap;
          const innerRadius = cap - fillet;
          const dx = center - capX, dy = circleY - capY;
          const distance = Math.hypot(dx, dy);
          if (distance >= cap + notchRadius || distance <= Math.abs(reach - innerRadius)) return null;
          const along = (innerRadius ** 2 - reach ** 2 + distance ** 2) / (2 * distance);
          const across = Math.sqrt(Math.max(0, innerRadius ** 2 - along ** 2)) * side;
          filletX = capX + (dx * along - dy * across) / distance;
          filletY = capY + (dy * along + dx * across) / distance;
          x = capX + (filletX - capX) * cap / innerRadius;
          y = capY + (filletY - capY) * cap / innerRadius;
        }
        return {
          edge, x, y,
          notchX: center + (filletX - center) * notchRadius / reach,
          notchY: circleY + (filletY - circleY) * notchRadius / reach,
        };
      }

      const start = shoulder(-1), end = shoulder(1);
      if (!start || !end) return capsule;
      let lead = capArc(start.x, start.y);
      if (start.edge === 'top') lead = `${capArc(leftCap, top)} H${start.x}`;
      if (start.edge === 'right') lead = `${capArc(leftCap, top)} H${rightCap} ${lead}`;
      let tail = capArc(rightCap, bottom);
      if (end.edge === 'top') tail = `H${rightCap} ${tail}`;
      if (end.edge === 'left') tail = `${capArc(leftCap, top)} H${rightCap} ${tail}`;
      return `M${leftCap} ${bottom} ${lead}
        A${fillet} ${fillet} 0 0 1 ${start.notchX} ${start.notchY}
        A${notchRadius} ${notchRadius} 0 0 0 ${end.notchX} ${end.notchY}
        A${fillet} ${fillet} 0 0 1 ${end.x} ${end.y}
        ${tail} H${leftCap} Z`;
    }

    function drawDock() {
      if (!layout) return;
      updatePath(contour, layout.mobile ? makeMobileContour(position) : makeContour(position));
    }

    function paint() {
      if (!layout) return;
      const { mobile, indicatorSize } = layout;
      drawDock();
      const stretch = !mobile && !motionReduced() ? Math.min(0.16, Math.abs(velocity) / 9000) : 0;
      const transform = mobile
        ? `translate3d(${position - indicatorSize / 2}px, 0, 0)`
        : `translate3d(0, ${position - 36}px, 0) scale(${1 - stretch * 0.28}, ${1 + stretch})`;
      if (indicator.style.transform !== transform) indicator.style.transform = transform;
      if (!mobile) drawPanel();
    }

    function settle() {
      cancelAnimationFrame(frame);
      frame = 0;
      shell.classList.remove('is-animating');
      lastTime = 0;
      velocity = 0;
      pullStrength = 1;
      hoverStrength = hoverTarget;
      if (hoverTargetY !== null) hoverY = hoverTargetY;
      position = target;
      if (layout) pullY = circleY();
      paint();
    }

    function animate(now) {
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 1 / 60;
      lastTime = now;
      if (motionStart === null) motionStart = now;
      const elapsed = now - motionStart;
      const progress = motionDuration ? clamp(elapsed / motionDuration, 0, 1) : 1;
      const previous = position;
      position = originPosition + (target - originPosition) * (1 - (1 - progress) ** 3);
      velocity = (position - previous) / dt;

      if (layout.mobile) {
        if (progress === 1) settle();
        else {
          paint();
          frame = requestAnimationFrame(animate);
        }
        return;
      }

      const arrival = 1 - smoothstep(18, 110, Math.abs(target - position));
      const calm = 1 - smoothstep(80, 900, Math.abs(velocity));
      const attraction = arrival * calm;
      pullStrength += (attraction - pullStrength) * (1 - Math.exp(-dt * (attraction < pullStrength ? 30 : 24)));
      pullY += (circleY() - pullY) * (1 - Math.exp(-dt * 30));
      hoverStrength += (hoverTarget - hoverStrength) * (1 - Math.exp(-dt * 20));
      if (hoverTargetY !== null) hoverY += (hoverTargetY - hoverY) * (1 - Math.exp(-dt * 24));
      const hoverDone = Math.abs(hoverStrength - hoverTarget) < 0.003 && (!hoverTarget || Math.abs(hoverY - hoverTargetY) < 0.2);

      if (progress === 1 && hoverDone && ((Math.abs(circleY() - pullY) < 0.2 && pullStrength > 0.995) || elapsed >= motionDuration + 180)) {
        settle();
        return;
      }
      paint();
      frame = requestAnimationFrame(animate);
    }

    function startMotion() {
      if (!frame) {
        originPosition = position;
        motionStart = null;
        motionDuration = Math.min(360, 240 + Math.abs(target - position) * 0.25);
        lastTime = 0;
        shell.classList.add('is-animating');
        frame = requestAnimationFrame(animate);
      }
    }

    function moveTo(tab) {
      selectedTab = tab;
      target = centerOf(tab);
      originPosition = position;
      motionStart = null;
      motionDuration = Math.min(360, 240 + Math.abs(target - position) * 0.25);
      if (!layout || motionReduced()) settle();
      else if (Math.abs(target - position) > 0.01 || (!layout.mobile && (Math.abs(circleY() - pullY) > 0.2 || pullStrength < 0.995))) startMotion();
    }

    const iconPath = name => `softui/images/icons/${name}.svg`;
    const icon = name => `<img class="ui-icon" src="${iconPath(name)}" alt="">`;

    function setPageHeading(title, imageSource) {
      pageTitleText.textContent = title;
      pageTitle.title = title;
      if (pageTitleIcon && imageSource) pageTitleIcon.setAttribute('src', imageSource);
    }

    function scrollToSection(selector) {
      if (!pageContent) return;
      if (!selector || selector === '#tab-overview' || selector === '#budgetSection') {
        pageContent.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const el = document.querySelector(selector);
      if (el) {
        const containerRect = pageContent.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const targetTop = Math.max(0, pageContent.scrollTop + (elRect.top - containerRect.top) - 12);
        pageContent.scrollTo({ top: targetTop, behavior: 'smooth' });
      }
    }

    // Submenu items mapped to real taichinhgoz sections & actions
    const groups = {
      overview: [
        { label: 'Tổng quan', icon: 'grid', run: () => scrollToSection('#tab-overview') },
        { label: 'Tỷ giá & Quy đổi', icon: 'refresh', run: () => scrollToSection('.exchange-shell') },
        { label: 'Mục tiêu tiết kiệm', icon: 'star', run: () => scrollToSection('#savingsGoalPanel') },
        { label: 'Biểu đồ phân tích', icon: 'chart', run: () => scrollToSection('.overview-charts-grid') },
      ],
      assets: [
        { label: 'Tất cả tài sản', icon: 'wallet', run: () => window.GozAssets?.setFilter('all') },
        { label: 'Crypto Coin', icon: 'star', run: () => window.GozAssets?.setFilter('crypto') },
        { label: 'Cổ phiếu VN', icon: 'chart', run: () => window.GozAssets?.setFilter('stock') },
        { label: 'Vàng (Gold)', icon: 'shield', run: () => window.GozAssets?.setFilter('gold') },
        { label: 'Tiền mặt', icon: 'receipt', run: () => window.GozAssets?.setFilter('cash') },
        { label: 'Vay & Nợ', icon: 'ban', run: () => window.GozAssets?.setFilter('debt') },
      ],
      budget: [
        { label: 'Bảng 12 tháng', icon: 'layers', run: () => scrollToSection('#budgetSection') },
        { label: 'Tùy chỉnh tỷ lệ %', icon: 'edit', run: () => window.openRatioConfigModal?.() },
        { label: 'Xuất báo cáo CSV', icon: 'download', run: () => window.exportToCSV?.() },
      ],
      exchange: [
        { label: 'Tất cả tỷ giá', icon: 'chart', run: () => window.setExchangeRateMode?.('both') },
        { label: 'KRW / VND', icon: 'wallet', run: () => window.setExchangeRateMode?.('krw') },
        { label: 'USD / VND', icon: 'receipt', run: () => window.setExchangeRateMode?.('usd') },
        { label: 'USD / KRW', icon: 'refresh', run: () => window.setExchangeRateMode?.('usdKrw') },
      ],
      settings: [
        { label: 'Bảo mật & PIN', icon: 'shield', run: () => scrollToSection('.security-card') },
        { label: 'Giao diện & Màu', icon: 'sun', run: () => scrollToSection('.appearance-card') },
        { label: 'Cập nhật PWA', icon: 'refresh', run: () => scrollToSection('.update-card') },
        { label: 'Tài khoản', icon: 'user', run: () => scrollToSection('.account-card') },
      ],
    };

    const selectedChildren = new Map();
    let submenuPill = null, pillAnimation = null, pillY = 0, pillHeight = 46;

    function placeSubmenuPill(button, animated = false) {
      if (!button || !submenuPill) return;
      const current = pillAnimation?.playState === 'running' ? getComputedStyle(submenuPill) : null;
      const currentY = current ? parseFloat(current.top) : pillY;
      const currentHeight = current ? parseFloat(current.height) : pillHeight;
      const y = button.offsetTop || 0;
      const height = button.offsetHeight || 46;
      const from = Number.isFinite(currentY) ? currentY : pillY;
      const fromHeight = Number.isFinite(currentHeight) ? currentHeight : pillHeight;
      pillAnimation?.cancel();
      pillAnimation = null;
      submenuPill.style.top = `${y}px`;
      submenuPill.style.height = `${height}px`;
      pillY = y;
      pillHeight = height;
      if (!animated || motionReduced() || !submenuPill.animate || (Math.abs(y - from) < 0.5 && Math.abs(height - fromHeight) < 0.5)) return;

      const expandedTop = Math.min(from, y);
      const expandedBottom = Math.max(from + fromHeight, y + height);
      const expandedHeight = expandedBottom - expandedTop;
      const needsExpansion = expandedTop < from - 0.5 || expandedHeight > fromHeight + 0.5;
      const frames = needsExpansion
        ? [
            { top: `${from}px`, height: `${fromHeight}px`, easing: 'cubic-bezier(.22,.8,.2,1)' },
            { offset: 0.46, top: `${expandedTop}px`, height: `${expandedHeight}px` },
            { offset: 0.54, top: `${expandedTop}px`, height: `${expandedHeight}px`, easing: 'cubic-bezier(.22,.8,.2,1)' },
            { top: `${y}px`, height: `${height}px` },
          ]
        : [{ top: `${from}px`, height: `${fromHeight}px` }, { top: `${y}px`, height: `${height}px` }];
      pillAnimation = submenuPill.animate(frames, {
        duration: needsExpansion ? 440 : 220,
        easing: needsExpansion ? 'linear' : 'cubic-bezier(.22,.8,.2,1)',
      });
    }

    function renderSubmenu(tab) {
      const view = tab.dataset.view;
      const entries = groups[view] || [];
      const activeLabel = selectedChildren.get(view) || entries[0]?.label;
      workspace.dataset.subview = activeLabel || '';
      submenu.setAttribute('aria-label', `${tab.dataset.pageTitle} submenu`);
      pillAnimation?.cancel();

      const buttons = entries.map(entry => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'sub-menu-button';
        button.innerHTML = `${icon(entry.icon)}<span></span>`;
        button.querySelector('span:last-child').textContent = entry.label;
        if (entry.label === activeLabel) button.setAttribute('aria-current', 'page');
        button.addEventListener('click', () => {
          selectedChildren.set(view, entry.label);
          for (const sibling of submenuItems.children) sibling.removeAttribute('aria-current');
          button.setAttribute('aria-current', 'page');
          workspace.dataset.subview = entry.label;
          placeSubmenuPill(button, !mobileDock.matches);
          setMobileSubmenuOpen(false, true);
          setPageHeading(entry.label, iconPath(entry.icon));
          entry.run?.();
        });
        return button;
      });

      submenuPill = document.createElement('span');
      submenuPill.className = 'submenu-active-pill';
      submenuPill.setAttribute('aria-hidden', 'true');
      submenuItems.classList.add('has-moving-pill');
      submenuItems.replaceChildren(submenuPill, ...buttons);
      placeSubmenuPill(buttons.find(b => b.getAttribute('aria-current') === 'page') || buttons[0]);

      // Also sync horizontal sub-chips for Topbar mode
      const dualSubChips = document.getElementById('dualSubChips');
      if (dualSubChips) {
        const chips = entries.map(entry => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'subchip-btn';
          if (entry.label === activeLabel) {
            chip.classList.add('is-active');
            chip.setAttribute('aria-current', 'page');
          }
          chip.innerHTML = `<img class="ui-icon" src="${iconPath(entry.icon)}" alt=""><span>${entry.label}</span>`;
          chip.addEventListener('click', () => {
            selectedChildren.set(view, entry.label);
            dualSubChips.querySelectorAll('.subchip-btn').forEach(b => {
              b.classList.remove('is-active');
              b.removeAttribute('aria-current');
            });
            chip.classList.add('is-active');
            chip.setAttribute('aria-current', 'page');
            workspace.dataset.subview = entry.label;
            setPageHeading(entry.label, iconPath(entry.icon));
            entry.run?.();
          });
          return chip;
        });
        dualSubChips.replaceChildren(...chips);
      }
    }

    function selectTab(tab, { moveFocus = false, triggerApp = true } = {}) {
      setMobileSubmenuOpen(false, submenu.contains(document.activeElement));
      hoverTab = null;
      hoverTarget = 0;
      for (const item of tabs) {
        const selected = item === tab;
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = selected ? 0 : -1;
      }
      renderSubmenu(tab);
      const entries = groups[tab.dataset.view] || [];
      const activeEntry = entries.find(e => e.label === workspace.dataset.subview) || entries[0];
      if (activeEntry) setPageHeading(activeEntry.label, iconPath(activeEntry.icon));
      workspace.dataset.view = tab.dataset.view;
      if (status) status.textContent = `Đang xem ${tab.getAttribute('aria-label')}`;
      moveTo(tab);
      if (moveFocus) tab.focus();
      if (pageContent) pageContent.scrollTop = 0;

      if (triggerApp && typeof window.switchTab === 'function') {
        window.switchTab(tab.dataset.view);
      }
      if (typeof syncDualTopbar === 'function') {
        syncDualTopbar(tab.dataset.view, true);
      }
    }

    const mobileSubmenuOpen = () => submenu.hasAttribute('data-mobile-open');

    function setMobileSubmenuOpen(open, restoreFocus = false) {
      if (open === mobileSubmenuOpen()) return;
      submenuToggle?.setAttribute('aria-expanded', String(open));
      if (restoreFocus) submenuToggle?.focus({ preventScroll: true });
      submenu.toggleAttribute('data-mobile-open', open);
      submenu.inert = mobileDock.matches && !open;
    }

    function syncSubmenuMode() {
      setMobileSubmenuOpen(false);
      submenu.inert = mobileDock.matches;
    }

    function dismissMobileSubmenu(event) {
      if (!submenu.contains(event.target) && !submenuToggle?.contains(event.target)) setMobileSubmenuOpen(false);
    }

    submenuToggle?.addEventListener('click', () => {
      const open = !mobileSubmenuOpen();
      if (open) {
        setAccountOpen(false);
        const currentPage = submenuItems.querySelector('[aria-current="page"]');
        if (currentPage) {
          placeSubmenuPill(currentPage);
          submenuContent.scrollTop = currentPage.offsetTop;
        }
      }
      setMobileSubmenuOpen(open);
    });

    workspace.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !mobileSubmenuOpen()) return;
      event.preventDefault();
      setMobileSubmenuOpen(false, true);
    });
    document.addEventListener('focusin', dismissMobileSubmenu);
    mobileDock.addEventListener('change', syncSubmenuMode);

    function setAccountOpen(open, restoreFocus = false) {
      if (!accountDropdown || !accountToggle) return;
      accountDropdown.hidden = !open;
      accountToggle.setAttribute('aria-expanded', String(open));
      if (restoreFocus) accountToggle.focus();
    }

    accountToggle?.addEventListener('click', () => setAccountOpen(accountDropdown.hidden));
    document.addEventListener('pointerdown', event => {
      if (accountMenu && !accountMenu.contains(event.target)) setAccountOpen(false);
      dismissMobileSubmenu(event);
    });
    accountMenu?.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setAccountOpen(false, true);
      }
    });

    document.getElementById('softui-open-settings')?.addEventListener('click', () => {
      setAccountOpen(false, true);
      const settingsTab = tabs.find(t => t.dataset.view === 'settings');
      if (settingsTab) selectTab(settingsTab);
    });
    document.getElementById('softui-logout-btn')?.addEventListener('click', () => {
      setAccountOpen(false);
      settle();
      if (typeof window.handleLogout === 'function') window.handleLogout();
    });

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('pointerenter', event => {
        if (!layout || layout.mobile || event.pointerType === 'touch' || tab === selectedTab) return;
        hoverTab = tab;
        hoverTarget = 1;
        hoverTargetY = panelY(centerOf(tab));
        const immediate = motionReduced();
        if (immediate || hoverStrength < 0.02) hoverY = hoverTargetY;
        if (immediate) { hoverStrength = 1; paint(); }
        else startMotion();
      });
      tab.addEventListener('pointerleave', () => {
        if (hoverTab !== tab) return;
        hoverTab = null;
        hoverTarget = 0;
        if (motionReduced()) { hoverStrength = 0; paint(); }
        else startMotion();
      });
      tab.addEventListener('keydown', event => {
        let next = index;
        if (event.key === 'ArrowRight' || (!layout?.mobile && event.key === 'ArrowDown')) next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft' || (!layout?.mobile && event.key === 'ArrowUp')) next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        selectTab(tabs[next], { moveFocus: true });
      });
    });

    reducedMotion.addEventListener('change', () => {
      if (motionReduced()) { settle(); pillAnimation?.cancel(); }
    });

    const layoutObserver = new ResizeObserver(measureLayout);
    layoutObserver.observe(workspace);
    if (accountMenu) layoutObserver.observe(accountMenu);
    let resizeRaf = 0;
    window.addEventListener('resize', () => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        if (dualNavMode === 'side' || mobileDock.matches) {
          measureLayout();
          moveTo(selectedTab);
        } else {
          syncDualTopbar(selectedTab.dataset.view, false);
        }
      });
    }, { passive: true });

    window.SoftUINav = {
      syncTab(tabId) {
        const tab = tabs.find(t => t.dataset.view === tabId);
        if (!tab || tab === selectedTab) return;
        selectTab(tab, { triggerApp: false });
      },
      setNavMode(mode) {
        applyDualNavMode(mode, { persist: true });
      },
      refreshLayout() {
        requestAnimationFrame(() => {
          measureLayout();
          target = centerOf(selectedTab);
          settle();
          const currentBtn = submenuItems.querySelector('[aria-current="page"]');
          if (currentBtn) placeSubmenuPill(currentBtn, false);
          syncDualTopbar(selectedTab.dataset.view, false);
        });
      },
    };

    // ===== Dual Nav Mode Bridge (Original Liquid Left Dock <-> Clean Horizontal Topbar) =====
    const appWrapperEl = document.getElementById('appWrapper');
    const dualTopTabs = [...document.querySelectorAll('#dualTopTabs .dual-top-tab')];
    const dualActivePill = document.getElementById('dualActivePill');
    const dualTitleText = document.getElementById('dualPageTitleText');
    const dualTitleIcon = document.getElementById('dualPageTitleIcon');
    const toggleTopBtn = document.getElementById('navLayoutToggleTop');
    const toggleSideBtn = document.getElementById('navLayoutToggleSide');
    const dualAccMenu = document.getElementById('dualAccountMenu');
    const dualAccToggle = document.getElementById('dualAccountToggle');
    const dualAccDrop = document.getElementById('dualAccountDropdown');

    let dualNavMode = 'top';
    try {
      const savedMode = localStorage.getItem('goz_nav_mode');
      if (savedMode === 'side' || savedMode === 'top') dualNavMode = savedMode;
    } catch {}

    function placeDualPill(btn, animate = true) {
      if (!dualActivePill || !btn) return;
      const x = btn.offsetLeft;
      const w = btn.offsetWidth;
      if (!w) return;
      if (!animate || motionReduced()) {
        dualActivePill.style.transition = 'none';
        dualActivePill.style.width = `${w}px`;
        dualActivePill.style.transform = `translate3d(${x}px, 0, 0)`;
        dualActivePill.style.opacity = '1';
        void dualActivePill.offsetWidth;
        dualActivePill.style.transition = '';
      } else {
        dualActivePill.style.width = `${w}px`;
        dualActivePill.style.transform = `translate3d(${x}px, 0, 0)`;
        dualActivePill.style.opacity = '1';
      }
    }

    function syncDualTopbar(view, animate = true) {
      const activeBtn = dualTopTabs.find(b => b.dataset.view === view) || dualTopTabs[0];
      dualTopTabs.forEach(b => b.setAttribute('aria-selected', String(b === activeBtn)));
      if (activeBtn) placeDualPill(activeBtn, animate);
      if (dualTitleText && pageTitleText) dualTitleText.textContent = pageTitleText.textContent;
      if (dualTitleIcon && pageTitleIcon) dualTitleIcon.src = pageTitleIcon.src;
    }

    function applyDualNavMode(mode, { persist = true, notify = false } = {}) {
      dualNavMode = mode === 'side' ? 'side' : 'top';
      if (appWrapperEl) appWrapperEl.dataset.navMode = dualNavMode;
      if (persist) {
        try { localStorage.setItem('goz_nav_mode', dualNavMode); } catch {}
      }
      if (notify && typeof window.showToast === 'function') {
        window.showToast(dualNavMode === 'side' ? 'Đã chuyển sang Dock trái nguyên bản' : 'Đã chuyển sang Thanh ngang', 'success');
      }
      requestAnimationFrame(() => {
        if (dualNavMode === 'side') {
          measureLayout();
          target = centerOf(selectedTab);
          settle();
          const currentBtn = submenuItems.querySelector('[aria-current="page"]');
          if (currentBtn) placeSubmenuPill(currentBtn, false);
        } else {
          syncDualTopbar(selectedTab.dataset.view, false);
        }
        window.renderExchangeRateChart?.();
        window.renderBudgetOverviewChart?.();
      });
    }

    dualTopTabs.forEach(btn => {
      btn.addEventListener('click', () => {
        const match = tabs.find(t => t.dataset.view === btn.dataset.view);
        if (match) selectTab(match);
      });
    });

    toggleTopBtn?.addEventListener('click', () => applyDualNavMode('side', { persist: true, notify: true }));
    toggleSideBtn?.addEventListener('click', () => applyDualNavMode('top', { persist: true, notify: true }));

    // 1-Tap Privacy Mode (Hide / Show all monetary amounts)
    const privacyBtns = document.querySelectorAll('.privacy-toggle-btn');
    function syncPrivacyButtons() {
      const on = root.dataset.privacy === 'on';
      privacyBtns.forEach(btn => {
        btn.setAttribute('aria-pressed', String(on));
        btn.classList.toggle('is-active', on);
        btn.title = on ? 'Hiện lại số tiền' : 'Ẩn số tiền (Chế độ Riêng tư)';
      });
    }
    window.togglePrivacyMode = function () {
      const next = root.dataset.privacy !== 'on';
      if (next) root.dataset.privacy = 'on';
      else delete root.dataset.privacy;
      try { localStorage.setItem('goz_privacy_mode', next ? '1' : '0'); } catch {}
      syncPrivacyButtons();
      if (typeof window.showToast === 'function') {
        window.showToast(next ? 'Đã bật Chế độ Riêng tư (ẩn số tiền)' : 'Đã tắt Chế độ Riêng tư', 'info');
      }
    };
    privacyBtns.forEach(btn => btn.addEventListener('click', window.togglePrivacyMode));
    syncPrivacyButtons();

    // Dual topbar account dropdown
    dualAccToggle?.addEventListener('click', () => {
      if (!dualAccDrop) return;
      const open = dualAccDrop.hidden;
      dualAccDrop.hidden = !open;
      dualAccToggle.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('pointerdown', e => {
      if (dualAccMenu && !dualAccMenu.contains(e.target) && dualAccDrop) {
        dualAccDrop.hidden = true;
        dualAccToggle?.setAttribute('aria-expanded', 'false');
      }
    });
    document.getElementById('dual-open-settings')?.addEventListener('click', () => {
      if (dualAccDrop) dualAccDrop.hidden = true;
      const settingsTab = tabs.find(t => t.dataset.view === 'settings');
      if (settingsTab) selectTab(settingsTab);
    });
    document.getElementById('dual-logout-btn')?.addEventListener('click', () => {
      if (dualAccDrop) dualAccDrop.hidden = true;
      if (typeof window.handleLogout === 'function') window.handleLogout();
    });

    // Mirror date & userName text into dual topbar
    const mirrorText = (srcId, dstId) => {
      const src = document.getElementById(srcId);
      const dst = document.getElementById(dstId);
      if (!src || !dst) return;
      const sync = () => { dst.textContent = src.textContent; };
      sync();
      new MutationObserver(sync).observe(src, { childList: true, characterData: true, subtree: true });
    };
    mirrorText('currentDateDesktop', 'topDateText');
    mirrorText('userName', 'topUserName');

    const dualTabsEl = document.getElementById('dualTopTabs');
    if (dualTabsEl) {
      new ResizeObserver(() => {
        if (dualNavMode === 'top' && !mobileDock.matches) {
          syncDualTopbar(selectedTab.dataset.view, false);
        }
      }).observe(dualTabsEl);
    }

    syncSubmenuMode();
    renderSubmenu(selectedTab);
    applyDualNavMode(dualNavMode, { persist: false });
    measureLayout();

    // Sync accent buttons state
    const currentAccent = root.dataset.accent || 'Iridescent';
    document.querySelectorAll('[data-accent-choice]').forEach(btn => {
      const active = btn.dataset.accentChoice === currentAccent;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('active', active);
    });
  }, { once: true });
})();
