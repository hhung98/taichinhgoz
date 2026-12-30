// ===== State =====
let monthlyBudget = {};
let savingsGoals = [];
let budgetYear = new Date().getFullYear();
let exchangeRate = null;
let usdRate = null;
let exchangeStatus = 'loading';
let isDark = localStorage.getItem('theme') !== 'light';
let isSignUpMode = false;
let saveTimeout = null;

const DEMO_MONTHLY_BUDGET = [
    { month: 1, income: 2300000, expense: 2100000 },
    { month: 2, income: 2300000, expense: 1600000 },
    { month: 3, income: 2400000, expense: 1000000 },
    { month: 4, income: 2300000, expense: 1500000 },
    { month: 5, income: 232300, expense: 323 },
];

function getDemoBudgetData(year = budgetYear) {
    return DEMO_MONTHLY_BUDGET.reduce((acc, item) => {
        acc[getBudgetKey(year, item.month - 1)] = {
            income: item.income,
            expense: item.expense
        };
        return acc;
    }, {});
}

let budgetRatios = {
    livingPct: 40,
    reservePct: 40,
    investPct: 20
};

function loadBudgetRatios() {
    try {
        const stored = localStorage.getItem('goz_budget_ratios');
        if (stored) {
            const parsed = JSON.parse(stored);
            if (typeof parsed.livingPct === 'number' && typeof parsed.reservePct === 'number' && typeof parsed.investPct === 'number') {
                budgetRatios = parsed;
            }
        }
    } catch (e) {
        console.error('Error loading budget ratios:', e);
    }
}
loadBudgetRatios();

function getBudgetAllocation(inc) {
    const living = Math.round(inc * (budgetRatios.livingPct / 100));
    const reserve = Math.round(inc * (budgetRatios.reservePct / 100));
    const invest = Math.round(inc * (budgetRatios.investPct / 100));
    return { living, reserve, invest };
}

window.openRatioConfigModal = function () {
    loadBudgetRatios();
    const elL = document.getElementById('inputLivingPct');
    const elR = document.getElementById('inputReservePct');
    const elI = document.getElementById('inputInvestPct');
    if (elL) elL.value = budgetRatios.livingPct;
    if (elR) elR.value = budgetRatios.reservePct;
    if (elI) elI.value = budgetRatios.investPct;
    window.onRatioInputsChange();
    const modal = document.getElementById('ratioConfigModal');
    if (modal) {
        modal.classList.add('active');
        modal.setAttribute('aria-hidden', 'false');
    }
};

window.closeRatioConfigModal = function () {
    const modal = document.getElementById('ratioConfigModal');
    if (modal) {
        modal.classList.remove('active');
        modal.setAttribute('aria-hidden', 'true');
    }
};

window.onRatioInputsChange = function () {
    const l = parseInt(document.getElementById('inputLivingPct')?.value, 10) || 0;
    const r = parseInt(document.getElementById('inputReservePct')?.value, 10) || 0;
    const i = parseInt(document.getElementById('inputInvestPct')?.value, 10) || 0;
    const sum = l + r + i;
    const sumEl = document.getElementById('ratioSumValue');
    const alertEl = document.getElementById('ratioSumAlert');
    const btn = document.getElementById('btnSaveRatios');

    if (sumEl) sumEl.textContent = sum;
    if (alertEl) {
        if (sum === 100) {
            alertEl.className = 'ratio-sum-badge valid';
            alertEl.innerHTML = `Tổng: <strong>100%</strong> (Hợp lệ)`;
            if (btn) btn.disabled = false;
        } else {
            alertEl.className = 'ratio-sum-badge invalid';
            alertEl.innerHTML = `Tổng: <strong>${sum}%</strong> (Phải bằng 100%)`;
            if (btn) btn.disabled = true;
        }
    }
};

window.saveRatioConfig = function () {
    const l = parseInt(document.getElementById('inputLivingPct')?.value, 10) || 0;
    const r = parseInt(document.getElementById('inputReservePct')?.value, 10) || 0;
    const i = parseInt(document.getElementById('inputInvestPct')?.value, 10) || 0;
    if (l + r + i !== 100) {
        showToast('Tổng 3 mục phải bằng 100%', 'error');
        return;
    }
    budgetRatios = { livingPct: l, reservePct: r, investPct: i };
    localStorage.setItem('goz_budget_ratios', JSON.stringify(budgetRatios));
    closeRatioConfigModal();
    renderAll();
    showToast('Đã cập nhật tỷ lệ phân bổ ngân sách mới!', 'success');
};

function applyDemoBudgetIfEmpty(data) {
    if (data && Object.keys(data).length) return data;
    return localStorage.getItem('goz_demo_data') === 'true' ? getDemoBudgetData() : data;
}

function fmtCompact(val) {
    if (val === 0 || val === null || val === undefined) return '0';
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1000000) {
        return sign + (abs / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    }
    if (abs >= 1000) {
        return sign + (abs / 1000).toFixed(0) + 'K';
    }
    return sign + abs.toLocaleString('vi-VN');
}

function fmtFull(val) {
    if (!val && val !== 0) return '0';
    return Number(val).toLocaleString('vi-VN');
}

function iconMarkup(name, extraClass = '') {
    return `<i class="icon-svg ${extraClass}" data-lucide="${name}"></i>`;
}

let _refreshIconsTimer = null;
function refreshIcons() {
    if (_refreshIconsTimer) return;
    _refreshIconsTimer = requestAnimationFrame(() => {
        _refreshIconsTimer = null;
        if (window.lucide && typeof window.lucide.createIcons === 'function') {
            window.lucide.createIcons({ attrs: { 'stroke-width': 1.8 } });
        }
    });
}

let _scrollRevealDone = false;
function initScrollReveal() {
    if (_scrollRevealDone) return;
    _scrollRevealDone = true;
    const targets = document.querySelectorAll(
        '.exchange-shell, .summary-card, .panel, .budget-dash-item, .pie-card, .goal-item'
    );
    // Mark all visible immediately — no stagger delay on first load
    targets.forEach(el => {
        el.classList.add('reveal-box', 'premium-card-hover', 'is-visible');
    });
}

const MONTHS = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6',
    'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];

// ===== Init =====
// ===== PIN LOCK =====
let appPin = localStorage.getItem('app_pin');
let pinEnabled = localStorage.getItem('pin_enabled') !== 'false'; // default ON
let currentPinInput = '';
let pinSetupStep = 1; // 1: setting up, 2: confirming
let tempPin = '';

function checkPinState() {
    const overlay = document.getElementById('pinOverlay');
    const title = document.getElementById('pinTitle');
    const sub = document.getElementById('pinSubtitle');
    const btnFor = document.getElementById('pinForgotBtn');

    currentPinInput = '';
    updatePinDots();
    updatePinToggleUI();

    // If PIN is disabled, skip the lock screen
    if (!pinEnabled) {
        overlay.classList.add('hidden');
        return;
    }

    if (appPin) {
        overlay.classList.remove('hidden');
        title.textContent = 'Nhập mã PIN';
        sub.textContent = 'Bảo mật sổ cái tài chính của bạn';
        if (btnFor) btnFor.style.visibility = 'visible';
        pinSetupStep = 0;
    } else {
        overlay.classList.remove('hidden');
        title.textContent = 'Tạo mã PIN mới';
        sub.textContent = 'Dùng để khóa ứng dụng lần sau';
        if (btnFor) btnFor.style.visibility = 'hidden';
        pinSetupStep = 1;
    }
}

function updatePinDots() {
    const dots = document.querySelectorAll('.pin-dot');
    dots.forEach((dot, i) => {
        if (i < currentPinInput.length) {
            dot.classList.add('filled');
        } else {
            dot.classList.remove('filled');
        }
    });
}

function handlePinKey(key) {
    if (key === 'backspace') {
        currentPinInput = currentPinInput.slice(0, -1);
    } else {
        if (currentPinInput.length < 4) {
            currentPinInput += key;
        }
    }
    updatePinDots();

    if (currentPinInput.length === 4) {
        setTimeout(() => processPinBlock(), 50);
    }
}

function processPinBlock() {
    const dotsContainer = document.getElementById('pinDots');

    if (pinSetupStep === 1) {
        tempPin = currentPinInput;
        currentPinInput = '';
        pinSetupStep = 2;
        document.getElementById('pinTitle').textContent = 'Xác nhận mã PIN';
        document.getElementById('pinSubtitle').textContent = 'Nhập lại mã PIN vừa chọn';
        updatePinDots();
    } else if (pinSetupStep === 2) {
        if (currentPinInput === tempPin) {
            appPin = btoa(currentPinInput);
            localStorage.setItem('app_pin', appPin);
            currentPinInput = ''; // Clear immediately
            unlockApp();
            showToast('Đã thiết lập mã PIN!', 'success');
        } else {
            dotsContainer.classList.add('shake');
            document.getElementById('pinSubtitle').textContent = 'Mã PIN không khớp. Nhập lại từ đầu.';
            document.getElementById('pinSubtitle').style.color = 'var(--accent-red)';
            setTimeout(() => {
                dotsContainer.classList.remove('shake');
                currentPinInput = '';
                pinSetupStep = 1;
                document.getElementById('pinTitle').textContent = 'Tạo mã PIN mới';
                document.getElementById('pinSubtitle').textContent = 'Dùng để khóa ứng dụng lần sau';
                document.getElementById('pinSubtitle').style.color = 'var(--text-secondary)';
                updatePinDots();
            }, 600);
        }
    } else {
        // Unlock Mode - Compare simply using Base64
        const attempt = btoa(currentPinInput);
        if (attempt === appPin) {
            currentPinInput = ''; // Clear immediately
            unlockApp();
        } else {
            dotsContainer.classList.add('shake');
            setTimeout(() => {
                dotsContainer.classList.remove('shake');
                currentPinInput = '';
                updatePinDots();
            }, 600);
            if (navigator.vibrate) navigator.vibrate(200);
        }
    }
}

function unlockApp() {
    document.getElementById('pinOverlay').classList.add('hidden');
}

function gozConfirm({ title, message, okText = 'Đồng ý', cancelText = 'Hủy', danger = false }) {
    const modal = document.getElementById('gozConfirmModal');
    const titleEl = document.getElementById('gozConfirmTitle');
    const messageEl = document.getElementById('gozConfirmMessage');
    if (!modal || !titleEl || !messageEl) return Promise.resolve(false);

    const okBtn = modal.querySelector('[data-goz-confirm="ok"]');
    const cancelBtn = modal.querySelector('[data-goz-confirm="cancel"]');
    titleEl.textContent = title;
    messageEl.textContent = message;
    okBtn.textContent = okText;
    cancelBtn.textContent = cancelText;
    okBtn.classList.toggle('danger', danger);

    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    refreshIcons();

    return new Promise(resolve => {
        const finish = (value) => {
            modal.classList.remove('active');
            modal.setAttribute('aria-hidden', 'true');
            okBtn.removeEventListener('click', onOk);
            cancelBtn.removeEventListener('click', onCancel);
            modal.removeEventListener('click', onBackdrop);
            window.removeEventListener('keydown', onKey);
            resolve(value);
        };
        const onOk = () => finish(true);
        const onCancel = () => finish(false);
        const onBackdrop = (event) => {
            if (event.target === modal) finish(false);
        };
        const onKey = (event) => {
            if (event.key === 'Escape') finish(false);
        };
        okBtn.addEventListener('click', onOk);
        cancelBtn.addEventListener('click', onCancel);
        modal.addEventListener('click', onBackdrop);
        window.addEventListener('keydown', onKey);
        okBtn.focus();
    });
}

async function forgotPin() {
    const accepted = await gozConfirm({
        title: 'Quên mã PIN?',
        message: 'Ứng dụng sẽ xóa PIN cũ và đăng xuất tài khoản để bảo mật dữ liệu.',
        okText: 'Xóa PIN',
        cancelText: 'Hủy',
        danger: true
    });
    if (accepted) {
        localStorage.removeItem('app_pin');
        appPin = null;
        await handleLogout();
    }
}

async function showPinDisableConfirm() {
    return gozConfirm({
        title: 'Tắt khóa mã PIN?',
        message: 'Lần sau mở app sẽ không cần nhập PIN nữa.',
        okText: 'Tắt PIN',
        cancelText: 'Hủy'
    });
}

async function togglePinSetting() {
    if (pinEnabled) {
        if (await showPinDisableConfirm()) {
            pinEnabled = false;
            localStorage.setItem('pin_enabled', 'false');
            localStorage.removeItem('app_pin');
            appPin = null;
            updatePinToggleUI();
            showToast('Đã tắt khóa PIN', 'info');
        }
    } else {
        pinEnabled = true;
        localStorage.setItem('pin_enabled', 'true');
        // Clear old PIN just in case to force new creation
        appPin = null;
        localStorage.removeItem('app_pin');
        updatePinToggleUI();
        // Immediately show PIN creation screen
        checkPinState();
        showToast('Hãy tạo mã PIN mới', 'info');
    }
}

function updatePinToggleUI() {
    const sw = document.getElementById('pinToggleSwitch');
    if (!sw) return;
    // UI should reflect pinEnabled regardless of appPin existence
    if (pinEnabled) {
        sw.classList.add('active');
    } else {
        sw.classList.remove('active');
    }
}

function init() {
    applyTheme();
    initSupabase();
    onAuthStateChange(handleAuthChange);
    checkSession();
}

async function checkSession() {
    try {
        const session = await getSession();
        if (session) {
            currentUser = session.user;
            await showApp();
        } else {
            showAuth();
        }
    } catch (e) {
        console.error('Session check error:', e);
        showAuth();
    }
}

async function handleAuthChange(event, session) {
    if (event === 'SIGNED_IN' && session) {
        currentUser = session.user;
        await showApp();
    } else if (event === 'SIGNED_OUT') {
        currentUser = null;
        showAuth();
    }
}

async function showApp() {
    document.getElementById('authOverlay').style.display = 'none';
    checkPinState();
    document.getElementById('loadingOverlay').style.display = 'flex';
    document.getElementById('appWrapper').style.display = 'block';

    // Update user badge
    try {
        const profile = await getProfile();
        const name = profile?.full_name || currentUser.email?.split('@')[0] || 'User';
        document.getElementById('userName').textContent = name;
    } catch (e) {
        document.getElementById('userName').textContent = currentUser.email?.split('@')[0] || 'User';
    }

    // Load data from Supabase
    try {
        monthlyBudget = applyDemoBudgetIfEmpty(await loadBudgets());
        savingsGoals = enrichGoalsWithMeta(await loadGoals());
        await window.GozAssets?.loadFromSupabase?.();
    } catch (e) {
        console.error('Load data error:', e);
        showToast('Lỗi tải dữ liệu: ' + e.message, 'error');
        monthlyBudget = {};
        savingsGoals = [];
    }

    function setDefaultDate() {
        const now = new Date();
        const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
        const dayName = days[now.getDay()];
        const formatted = `${dayName}, ${now.getDate()} tháng ${now.getMonth() + 1}, ${now.getFullYear()}`;

        const dateMobile = document.getElementById('currentDate');
        const dateDesktop = document.getElementById('currentDateDesktop');
        if (dateMobile) dateMobile.textContent = formatted;
        if (dateDesktop) dateDesktop.textContent = formatted;
    }

    document.getElementById('loadingOverlay').style.display = 'none';
    setDefaultDate();
    renderAll();
    switchTab('overview');
    window.SoftUINav?.refreshLayout?.();
    fetchExchangeRate();
    setInterval(fetchExchangeRate, 1980000);
    registerSW();
}

function showAuth() {
    document.getElementById('authOverlay').style.display = 'flex';
    const pinOverlay = document.getElementById('pinOverlay');
    if (pinOverlay) pinOverlay.classList.add('hidden');
    document.getElementById('loadingOverlay').style.display = 'none';
    document.getElementById('appWrapper').style.display = 'none';
    document.getElementById('authError').textContent = '';
}

// ===== Auth Handlers =====
async function handleAuth(e) {
    e.preventDefault();
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;
    const btn = document.getElementById('authSubmitBtn');
    const errorEl = document.getElementById('authError');
    errorEl.textContent = '';
    btn.disabled = true;
    btn.textContent = '⏳ Đang xử lý...';

    try {
        if (isSignUpMode) {
            const fullName = document.getElementById('authName').value.trim();
            const data = await signUpWithEmail(email, password, fullName);
            if (data.user && !data.session) {
                errorEl.style.color = 'var(--accent-green)';
                errorEl.textContent = 'Đăng ký thành công! Kiểm tra email để xác nhận.';
            }
        } else {
            await signInWithEmail(email, password);
        }
    } catch (err) {
        errorEl.style.color = 'var(--accent-red)';
        if (err.message.includes('Invalid login credentials')) {
            errorEl.textContent = 'Email hoặc mật khẩu không đúng.';
        } else if (err.message.includes('User already registered')) {
            errorEl.textContent = 'Email đã được đăng ký. Hãy đăng nhập.';
        } else if (err.message.includes('Email not confirmed')) {
            errorEl.textContent = 'Vui lòng xác nhận email trước khi đăng nhập.';
        } else {
            errorEl.textContent = err.message;
        }
    } finally {
        btn.disabled = false;
        btn.innerHTML = `${iconMarkup(isSignUpMode ? 'user-plus' : 'key-round')} ${isSignUpMode ? 'Đăng ký' : 'Đăng nhập'}`;
        refreshIcons();
    }
}

async function handleGoogleLogin() {
    try {
        await signInWithGoogle();
    } catch (err) {
        document.getElementById('authError').textContent = err.message;
    }
}

async function handleLogout() {
    try {
        if (!window.__GOZ_DEMO__) {
            await signOut();
        }
        monthlyBudget = {};
        savingsGoals = [];
        window.GozAssets?.resetForLogout?.();
        showAuth();
        showToast('Đã đăng xuất', 'info');
    } catch (err) {
        showToast('Lỗi đăng xuất: ' + err.message, 'error');
    }
}

function toggleAuthMode() {
    isSignUpMode = !isSignUpMode;
    document.getElementById('nameField').style.display = isSignUpMode ? 'block' : 'none';
    document.getElementById('authSubmitBtn').innerHTML = `${iconMarkup(isSignUpMode ? 'user-plus' : 'key-round')} ${isSignUpMode ? 'Đăng ký' : 'Đăng nhập'}`;
    refreshIcons();
    const sub = document.querySelector('.auth-subtitle');
    if (sub) sub.textContent = isSignUpMode ? 'Tạo tài khoản để quản lý tài chính' : 'Đăng nhập để quản lý tài chính';
    document.getElementById('authToggleText').textContent = isSignUpMode ? 'Đã có tài khoản?' : 'Chưa có tài khoản?';
    document.getElementById('authToggleBtn').textContent = isSignUpMode ? 'Đăng nhập' : 'Đăng ký';
    document.getElementById('authError').textContent = '';
}

// ===== Theme =====
function applyTheme() {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    document.querySelectorAll('.theme-toggle:not(.softui-theme-toggle)').forEach(btn => {
        btn.innerHTML = iconMarkup(isDark ? 'moon' : 'sun');
    });
    document.querySelectorAll('.softui-theme-toggle').forEach(btn => {
        btn.setAttribute('aria-pressed', String(isDark));
    });
    refreshIcons();
    const meta = document.getElementById('metaThemeColor');
    if (meta) meta.content = isDark ? '#111110' : '#e1e5e2';
}

function toggleTheme() {
    isDark = !isDark;
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    applyTheme();
}

function setDefaultDate() {
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    document.getElementById('currentDate').textContent = new Date().toLocaleDateString('vi-VN', options);
}

// ===== Exchange Rate =====
const TWELVE_DATA_KEY = '56064eb9612446bcb827e837eb814e24';

function updateRateUI(widget, statusEl, usdWidget, usdSubtext, statusLabel) {
    widget.textContent = exchangeRate.toFixed(2) + ' ₫';
    statusEl.innerHTML = '<span class="pulse-dot"></span> ' + statusLabel;
    statusEl.className = 'exchange-status live';
    document.getElementById('exchangeSubtext').textContent = '1 KRW = ' + exchangeRate.toFixed(2) + ' VND';
    if (usdWidget) usdWidget.textContent = fmtFull(Math.round(usdRate)) + ' ₫';
    if (usdSubtext) usdSubtext.textContent = '1 USD = ' + fmtFull(Math.round(usdRate)) + ' VND';
    renderSummary();

    const usdKrwVal = (usdRate && exchangeRate) ? (usdRate / exchangeRate) : 1430;
    // Log and Render Exchange Rate History
    logAndRenderExchangeHistory(exchangeRate, usdRate, usdKrwVal);
}

async function fetchExchangeRate() {
    const widget = document.getElementById('exchangeRateValue');
    const statusEl = document.getElementById('exchangeStatus');
    const usdWidget = document.getElementById('usdRateValue');
    const usdSubtext = document.getElementById('usdSubtext');

    // Source 1: Twelve Data (realtime, limited credits)
    try {
        const [krwRes, usdRes] = await Promise.all([
            fetch(`https://api.twelvedata.com/exchange_rate?symbol=KRW/VND&apikey=${TWELVE_DATA_KEY}`),
            fetch(`https://api.twelvedata.com/exchange_rate?symbol=USD/VND&apikey=${TWELVE_DATA_KEY}`)
        ]);
        const krwData = await krwRes.json();
        const usdData = await usdRes.json();
        if (krwData.rate && usdData.rate && !krwData.code) {
            exchangeRate = parseFloat(krwData.rate);
            usdRate = parseFloat(usdData.rate);
            exchangeStatus = 'live';
            updateRateUI(widget, statusEl, usdWidget, usdSubtext, 'Realtime ~33p');
            return;
        }
        throw new Error(krwData.message || 'Twelve Data error');
    } catch (e) {
        console.log('Twelve Data failed:', e.message);
    }

    // Source 2: ExchangeRate-API (free, daily update)
    try {
        const [krwRes, usdRes] = await Promise.all([
            fetch('https://open.er-api.com/v6/latest/KRW'),
            fetch('https://open.er-api.com/v6/latest/USD')
        ]);
        if (!krwRes.ok || !usdRes.ok) throw new Error('API error');
        const krwData = await krwRes.json();
        const usdData = await usdRes.json();
        exchangeRate = krwData.rates.VND;
        usdRate = usdData.rates.VND;
        exchangeStatus = 'live';
        updateRateUI(widget, statusEl, usdWidget, usdSubtext, 'Live ~33p');
        return;
    } catch (e) {
        console.log('ExchangeRate-API failed:', e.message);
    }

    // Source 3: Fallback defaults
    if (!exchangeRate) { exchangeRate = 18.5; widget.textContent = '18.50 ₫'; document.getElementById('exchangeSubtext').textContent = '1 KRW ≈ 18.50 VND'; }
    if (!usdRate && usdWidget) { usdRate = 25500; usdWidget.textContent = '25.500 ₫'; if (usdSubtext) usdSubtext.textContent = '1 USD ≈ 25.500 VND'; }
    exchangeStatus = 'offline';
    statusEl.textContent = 'Offline'; statusEl.className = 'exchange-status offline';

    const fallbackUsdKrw = (usdRate && exchangeRate) ? (usdRate / exchangeRate) : 1430;
    // Log and Render Exchange Rate History Chart
    logAndRenderExchangeHistory(exchangeRate, usdRate, fallbackUsdKrw);
}

function convertFromKRW() {
    const r = exchangeRate || 18.5, u = usdRate || 25500;
    const krw = parseRawValue(document.getElementById('krwInput').value);
    document.getElementById('vndInput').value = '';
    document.getElementById('usdInput').value = '';
    if (!krw) { document.getElementById('converterResult').textContent = 'Nhập số tiền để quy đổi'; return; }
    const vnd = Math.round(krw * r);
    const usd = (krw * r / u).toFixed(2);
    document.getElementById('converterResult').innerHTML = 'VND ' + fmtVND(vnd) + '&nbsp;&nbsp;|&nbsp;&nbsp;USD $' + fmtFull(parseFloat(usd));
}
function convertFromVND() {
    const r = exchangeRate || 18.5, u = usdRate || 25500;
    const vnd = parseRawValue(document.getElementById('vndInput').value);
    document.getElementById('krwInput').value = '';
    document.getElementById('usdInput').value = '';
    if (!vnd) { document.getElementById('converterResult').textContent = 'Nhập số tiền để quy đổi'; return; }
    const krw = Math.round(vnd / r);
    const usd = (vnd / u).toFixed(2);
    document.getElementById('converterResult').innerHTML = 'KRW ' + fmtKRW(krw) + '&nbsp;&nbsp;|&nbsp;&nbsp;USD $' + fmtFull(parseFloat(usd));
}
function convertFromUSD() {
    const r = exchangeRate || 18.5, u = usdRate || 25500;
    const usd = parseRawValue(document.getElementById('usdInput').value);
    document.getElementById('krwInput').value = '';
    document.getElementById('vndInput').value = '';
    if (!usd) { document.getElementById('converterResult').textContent = 'Nhập số tiền để quy đổi'; return; }
    const vnd = Math.round(usd * u);
    const krw = Math.round(usd * u / r);
    document.getElementById('converterResult').innerHTML = 'KRW ' + fmtKRW(krw) + '&nbsp;&nbsp;|&nbsp;&nbsp;VND ' + fmtVND(vnd);
}

function renderAll() {
    renderSummary();
    renderBudgetHealth();
    renderSavingsGoals();
    renderMonthlyBudgetTable();
    renderBudgetDashboard();
    requestAnimationFrame(() => {
        renderBudgetOverviewChart();
        renderPieCharts();
        refreshIcons();
        initScrollReveal();
    });
}

function renderWithoutTable() {
    renderSummary();
    renderBudgetHealth();
    renderSavingsGoals();
    renderBudgetDashboard();
    requestAnimationFrame(() => {
        renderBudgetOverviewChart();
        renderPieCharts();
        refreshIcons();
        initScrollReveal();
    });
}

// ===== Formatters =====
function fmtVND(v) { return v.toLocaleString('vi-VN') + ' ₫'; }
function fmtKRW(v) { return v.toLocaleString('vi-VN') + ' ₩'; }
function fmtFull(v) { return v.toLocaleString('vi-VN'); }
function fmtFullRaw(v) { return v.toLocaleString('vi-VN'); }
function fmtCompact(v) {
    if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (Math.abs(v) >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
    return v.toLocaleString('vi-VN');
}

function makeSmoothPath(points) {
    if (!points.length) return '';
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    return points.reduce((path, point, index) => {
        if (index === 0) return `M ${point.x} ${point.y}`;
        const prev = points[index - 1];
        const controlX = prev.x + (point.x - prev.x) / 2;
        return `${path} C ${controlX} ${prev.y}, ${controlX} ${point.y}, ${point.x} ${point.y}`;
    }, '');
}

// Extract raw integer from formatted string
function parseRawValue(valStr) {
    return parseInt(String(valStr).replace(/\D/g, ''), 10) || 0;
}

// Live formatter for inputs
function formatInputLive(el) {
    let cursor = el.selectionStart;
    let oldLength = el.value.length;
    let rawStr = el.value.replace(/\D/g, '');
    if (rawStr === '') {
        el.value = '';
        return;
    }
    let formatted = parseInt(rawStr, 10).toLocaleString('vi-VN');
    el.value = formatted;
    let newLength = formatted.length;
    cursor += (newLength - oldLength);
    el.setSelectionRange(cursor, cursor);
}
function escapeHtml(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

// ===== Helper: get budget totals =====
function getBudgetTotals(year) {
    const y = year || budgetYear;
    let incKRW = 0, expKRW = 0;
    for (let m = 0; m < 12; m++) {
        const key = getBudgetKey(y, m);
        const b = monthlyBudget[key] || {};
        incKRW += Number(b.income || 0);
        expKRW += Number(b.expense || 0);
    }
    return { incKRW, expKRW, balanceKRW: incKRW - expKRW };
}

function getAllTimeTotals() {
    let incKRW = 0, expKRW = 0, count = 0, reserveSum = 0;
    for (const key in monthlyBudget) {
        const b = monthlyBudget[key];
        const income = Number(b.income || 0);
        const expense = Number(b.expense || 0);
        if (income > 0 || expense > 0) {
            incKRW += income;
            expKRW += expense;
            // Accumulate reserve from each month's surplus
            const balance = income - expense;
            if (balance > 0) {
                // Following the 2/3 of balance strategy for Emergency Fund
                reserveSum += Math.round(balance * (2 / 3));
            }
            count++;
        }
    }
    const balanceKRW = incKRW - expKRW;
    const avgExp = count > 0 ? expKRW / count : 0;
    return { incKRW, expKRW, balanceKRW, reserveSum, avgExp };
}

// ===== Summary (4-Card KPI Layout) =====
function renderSummary() {
    const r = exchangeRate || 19.52;
    const u = usdRate || 25960;
    const cur = window.GozAssets?.getCurrency?.() || 'VND';
    const { incKRW, expKRW, balanceKRW } = getAllTimeTotals();
    const incomeVND = Math.round(incKRW * r);
    const expenseVND = Math.round(expKRW * r);
    // Số dư hiện tại = Tổng số tiền còn lại của tất cả các năm cộng lại
    const balanceVND = Math.round(balanceKRW * r);
    // Tích lũy ròng = Tổng danh mục đầu tư & tiền mặt + Số dư hiện tại
    const portfolioNetVND = Number(window.GozAssets?.getPortfolio?.()?.totalNetVND || 0);
    const netWorthVND = Math.round(portfolioNetVND + balanceVND);

    const savingsRate = incomeVND > 0 ? Math.round(((incomeVND - expenseVND) / incomeVND) * 100) : 0;
    const expensePct = incomeVND > 0 ? ((expenseVND / incomeVND) * 100).toFixed(1) : '0.0';

    const fmtByCur = (vnd, target) => {
        if (target === 'KRW') return fmtKRW(Math.round(vnd / r));
        if (target === 'USD') {
            const usd = vnd / u;
            return (usd < 0 ? '-' : '') + '$' + fmtFull(Math.round(Math.abs(usd)));
        }
        return fmtVND(Math.round(vnd));
    };
    const subPairHTML = (vnd) => {
        const others = ['VND', 'KRW', 'USD'].filter(c => c !== cur);
        return `≈ ${fmtByCur(vnd, others[0])}<br><span class="sub-currency">≈ ${fmtByCur(vnd, others[1])}</span>`;
    };

    animateVal('totalBalance', fmtByCur(balanceVND, cur));
    animateVal('totalIncome', fmtByCur(incomeVND, cur));
    animateVal('totalExpense', fmtByCur(expenseVND, cur));
    animateVal('totalNetWorth', fmtByCur(netWorthVND, cur));
    animateVal('savingsRate', Math.max(0, savingsRate) + '%');

    const balKRW = document.getElementById('balanceKRW');
    const incKRWEl = document.getElementById('incomeKRW');
    const expKRWEl = document.getElementById('expenseKRW');
    const netKRWEl = document.getElementById('netWorthKRW');
    if (balKRW) balKRW.innerHTML = subPairHTML(balanceVND);
    if (incKRWEl) incKRWEl.innerHTML = subPairHTML(incomeVND);
    if (expKRWEl) expKRWEl.innerHTML = subPairHTML(expenseVND);
    if (netKRWEl) netKRWEl.innerHTML = subPairHTML(netWorthVND);

    const ruleEl = document.getElementById('incomeRuleText');
    if (ruleEl) {
        const l = budgetRatios?.livingPct ?? 40;
        const rv = budgetRatios?.reservePct ?? 40;
        const iv = budgetRatios?.investPct ?? 20;
        ruleEl.textContent = `Quy tắc ${l}-${rv}-${iv}`;
    }

    const expRatioEl = document.getElementById('expenseRatioText');
    if (expRatioEl) {
        expRatioEl.textContent = `Chiếm ${expensePct}% thu nhập`;
    }
}

function animateVal(id, val) {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.textContent === val) return;
    el.style.transform = 'scale(0.97)';
    el.textContent = val;
    requestAnimationFrame(() => {
        el.style.transform = 'scale(1)';
    });
}

function showBudgetTooltip(event, monthIndex, income, expense, balance) {
    const container = document.getElementById('budgetOverviewChart');
    const tooltip = document.getElementById('budgetChartTooltip');
    if (!tooltip || !container) return;

    const savingsRate = income > 0 ? Math.round((balance / income) * 100) : (expense > 0 ? -100 : 0);
    const balClass = balance >= 0 ? 'pos' : 'neg';
    tooltip.innerHTML = `
        <div class="bct-header">
            <span class="bct-title">Tháng ${monthIndex + 1} / ${budgetYear}</span>
            <span class="bct-rate ${balClass}">${savingsRate >= 0 ? '+' : ''}${savingsRate}%</span>
        </div>
        <div class="bct-rows">
            <div class="bct-row"><span class="bct-lbl"><i class="bct-dot income"></i>Thu nhập</span><strong>${fmtKRW(income)}</strong></div>
            <div class="bct-row"><span class="bct-lbl"><i class="bct-dot expense"></i>Chi tiêu</span><strong>${fmtKRW(expense)}</strong></div>
            <div class="bct-row"><span class="bct-lbl"><i class="bct-dot balance"></i>Còn lại</span><strong class="${balClass}">${balance >= 0 ? '+' : ''}${fmtKRW(balance)}</strong></div>
        </div>
    `;

    // Highlight active column band
    container.querySelectorAll('.bcombo-col-hl').forEach(el => {
        el.style.opacity = el.dataset.m === String(monthIndex) ? '1' : '0';
    });

    const stage = container.querySelector('.budget-combo-svg-wrap') || container;
    const rect = stage.getBoundingClientRect();
    const tipW = tooltip.offsetWidth || 215;
    const tipH = tooltip.offsetHeight || 112;
    let left = event.clientX - rect.left + 14;
    if (left + tipW > rect.width - 8) left = event.clientX - rect.left - tipW - 14;
    left = Math.max(8, Math.min(left, rect.width - tipW - 8));

    let top = event.clientY - rect.top - tipH / 2;
    top = Math.max(8, Math.min(top, rect.height - tipH - 8));

    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
    tooltip.classList.add('visible');
}

function hideBudgetTooltip() {
    const container = document.getElementById('budgetOverviewChart');
    if (container) {
        container.querySelectorAll('.bcombo-col-hl').forEach(el => { el.style.opacity = '0'; });
    }
    const tooltip = document.getElementById('budgetChartTooltip');
    if (tooltip) tooltip.classList.remove('visible');
}

// ===== Budget KRW Dashboard (above table) =====
function renderBudgetDashboard() {
    const { incKRW, expKRW, balanceKRW } = getBudgetTotals();
    const r = exchangeRate || 18.5;
    const u = usdRate || 25500;
    const rate = incKRW > 0 ? Math.round(((incKRW - expKRW) / incKRW) * 100) : 0;
    const di = document.getElementById('dashTotalIncome');
    const de = document.getElementById('dashTotalExpense');
    const db = document.getElementById('dashTotalBalance');
    const ds = document.getElementById('dashSavingsRate');
    if (di) di.innerHTML = fmtKRW(incKRW) + '<br><span class="sub-currency">≈ ' + fmtVND(Math.round(incKRW * r)) + '</span><br><span class="sub-currency">≈ $' + fmtFull(Math.round(incKRW * r / u)) + '</span>';
    if (de) de.innerHTML = fmtKRW(expKRW) + '<br><span class="sub-currency">≈ ' + fmtVND(Math.round(expKRW * r)) + '</span><br><span class="sub-currency">≈ $' + fmtFull(Math.round(expKRW * r / u)) + '</span>';
    if (db) { db.innerHTML = fmtKRW(balanceKRW) + '<br><span class="sub-currency">≈ ' + fmtVND(Math.round(balanceKRW * r)) + '</span><br><span class="sub-currency">≈ $' + fmtFull(Math.round(balanceKRW * r / u)) + '</span>'; db.style.color = balanceKRW >= 0 ? 'var(--accent-green)' : 'var(--accent-red)'; }
    if (ds) ds.textContent = Math.max(0, rate) + '%';
}

// ===== Budget Health =====
function renderBudgetHealth() {
    const scoreEl = document.getElementById('healthScore'), labelEl = document.getElementById('healthLabel'), iconEl = document.getElementById('healthIcon');
    if (!scoreEl) return;
    const r = exchangeRate || 18.5;
    const { incKRW, expKRW } = getBudgetTotals();
    const income = Math.round(incKRW * r);
    const expense = Math.round(expKRW * r);
    if (!income && !expense) {
        scoreEl.textContent = '--';
        if (labelEl) labelEl.textContent = 'Chưa có dữ liệu';
        if (iconEl?.parentElement) iconEl.parentElement.innerHTML = iconMarkup('activity', 'health-icon');
        return;
    }
    const sr = income > 0 ? (income - expense) / income : 0;
    const now = new Date(), ck = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const cb = monthlyBudget[ck] || {}, cl = Math.round(Number(cb.income || 0) * ((budgetRatios.livingPct || 40) / 100)), ce = Number(cb.expense || 0);
    const ba = cl > 0 ? Math.max(0, 1 - (ce / cl - 1)) : 1;
    let score = Math.max(0, Math.min(100, Math.round(sr * 60 + ba * 40)));
    let grade, label, icon, color;
    if (score >= 85) { grade = 'A+'; label = 'Xuất sắc'; icon = 'award'; color = '#2dd4bf'; }
    else if (score >= 70) { grade = 'A'; label = 'Rất tốt'; icon = 'sparkles'; color = '#5eead4'; }
    else if (score >= 55) { grade = 'B'; label = 'Khá tốt'; icon = 'thumbs-up'; color = '#facc15'; }
    else if (score >= 40) { grade = 'C'; label = 'Trung bình'; icon = 'zap'; color = '#fb923c'; }
    else if (score >= 25) { grade = 'D'; label = 'Cần cải thiện'; icon = 'triangle-alert'; color = '#fb7185'; }
    else { grade = 'F'; label = 'Rủi ro cao'; icon = 'siren'; color = '#ef4444'; }
    scoreEl.textContent = grade;
    scoreEl.style.setProperty('--grade-color', color);
    scoreEl.title = `Sức khỏe tài chính: ${label} (${score}/100)`;
    if (labelEl) labelEl.textContent = `${label} (${score}/100)`;
    if (iconEl?.parentElement) iconEl.parentElement.innerHTML = iconMarkup(icon, 'health-icon');
}

// ===== Savings Goals =====
const GOAL_META_STORAGE_KEY = 'goz_savings_goals_meta';

function getGoalsMetaMap() {
    try {
        return JSON.parse(localStorage.getItem(GOAL_META_STORAGE_KEY) || '{}');
    } catch (e) {
        return {};
    }
}

function saveGoalMeta(goalId, meta) {
    if (!goalId) return;
    try {
        const all = getGoalsMetaMap();
        all[goalId] = { ...(all[goalId] || {}), ...meta };
        localStorage.setItem(GOAL_META_STORAGE_KEY, JSON.stringify(all));
    } catch (e) {
        console.error('saveGoalMeta error:', e);
    }
}

function removeGoalMeta(goalId) {
    if (!goalId) return;
    try {
        const all = getGoalsMetaMap();
        delete all[goalId];
        localStorage.setItem(GOAL_META_STORAGE_KEY, JSON.stringify(all));
    } catch (e) {
        console.error('removeGoalMeta error:', e);
    }
}

function enrichGoalsWithMeta(goals) {
    if (!Array.isArray(goals)) return [];
    const metas = getGoalsMetaMap();
    return goals.map(g => {
        const meta = metas[g.id];
        // DB currency & locked amount take priority; only use localStorage meta for legacy rows missing DB amount_vnd
        if (g.hasDbCurrency && (g.currency === 'KRW' || (g.currency === 'VND' && g.amountVND !== undefined))) {
            return g;
        }
        if (meta) {
            return {
                ...g,
                currency: meta.currency || g.currency || 'KRW',
                amountVND: meta.amountVND !== undefined ? meta.amountVND : g.amountVND,
                amountKRW: meta.amountKRW !== undefined ? meta.amountKRW : g.amountKRW
            };
        }
        return g;
    });
}

function previewGoalVND() {
    const currency = document.getElementById('goalCurrency')?.value || 'KRW';
    const raw = parseRawValue(document.getElementById('goalAmount')?.value);
    const amount = raw || 0;
    const r = exchangeRate || 18.5;
    const previewEl = document.getElementById('goalVndPreview');
    if (!previewEl) return;

    if (!amount) {
        previewEl.textContent = '';
        return;
    }

    if (currency === 'KRW') {
        previewEl.textContent = `≈ ${fmtFull(Math.round(amount * r))} ₫`;
    } else {
        previewEl.textContent = `≈ ${fmtFull(Math.round(amount / r))} ₩`;
    }
}

async function addSavingsGoal() {
    const name = document.getElementById('goalName').value.trim();
    const currency = document.getElementById('goalCurrency')?.value || 'KRW';
    const rawAmount = parseRawValue(document.getElementById('goalAmount').value);
    const monthsInput = document.getElementById('goalMonths').value.trim();
    const months = monthsInput ? parseInt(monthsInput, 10) : 0;

    if (!name || !rawAmount) {
        showToast('Vui lòng nhập tên và số tiền mục tiêu!', 'error');
        return;
    }

    const r = exchangeRate || 18.5;
    let amountKRW, amountVND;
    if (currency === 'VND') {
        amountVND = rawAmount;
        amountKRW = Math.round(rawAmount / r);
    } else {
        amountKRW = rawAmount;
        amountVND = Math.round(rawAmount * r);
    }

    try {
        let goal;
        if (window.__GOZ_DEMO__) {
            goal = { id: 'demo-' + Date.now(), name, currency, amountKRW, amountVND, months };
        } else {
            goal = await saveGoal(name, amountKRW, months, currency, amountVND);
        }
        goal.currency = currency;
        goal.amountVND = amountVND;
        goal.amountKRW = amountKRW;
        saveGoalMeta(goal.id, { currency, amountVND, amountKRW });
        savingsGoals.push(goal);
        document.getElementById('goalName').value = '';
        document.getElementById('goalAmount').value = '';
        document.getElementById('goalMonths').value = '';
        const preview = document.getElementById('goalVndPreview');
        if (preview) preview.textContent = '';
        renderSavingsGoals();
        showToast(`Mục tiêu "${name}" đã được thêm!`, 'success');
    } catch (err) {
        showToast('Lỗi lưu mục tiêu: ' + err.message, 'error');
    }
}

async function deleteSavingsGoal(id) {
    try {
        if (!window.__GOZ_DEMO__) {
            await deleteGoalFromDB(id);
        }
        removeGoalMeta(id);
        savingsGoals = savingsGoals.filter(g => g.id !== id);
        renderSavingsGoals();
        showToast('Đã xóa mục tiêu', 'info');
    } catch (err) {
        showToast('Lỗi xóa: ' + err.message, 'error');
    }
}

async function toggleGoalCurrency(id) {
    const g = savingsGoals.find(item => item.id === id);
    if (!g) return;
    const r = exchangeRate || 18.5;
    const currentCurr = g.currency === 'VND' ? 'VND' : 'KRW';
    const newCurr = currentCurr === 'VND' ? 'KRW' : 'VND';
    g.currency = newCurr;
    if (newCurr === 'VND' && (!g.amountVND || g.amountVND <= 0) && g.amountKRW) {
        g.amountVND = Math.round(g.amountKRW * r);
    }
    if (newCurr === 'KRW' && (!g.amountKRW || g.amountKRW <= 0) && g.amountVND) {
        g.amountKRW = Math.round(g.amountVND / r);
    }
    saveGoalMeta(id, { currency: newCurr, amountVND: g.amountVND, amountKRW: g.amountKRW });
    renderSavingsGoals();
    if (!window.__GOZ_DEMO__ && typeof window.updateGoalCurrencyInDB === 'function') {
        try {
            await window.updateGoalCurrencyInDB(id, newCurr, g.amountKRW, g.amountVND);
        } catch (err) {
            console.error('updateGoalCurrencyInDB error:', err);
        }
    }
    showToast(`Đã đổi mục tiêu "${g.name}" sang gốc ${newCurr}`, 'info');
}
window.toggleGoalCurrency = toggleGoalCurrency;

function renderSavingsGoals() {
    const container = document.getElementById('goalsList');
    if (!container) return;
    if (!savingsGoals.length) { container.innerHTML = ''; return; }
    const { balanceKRW } = getAllTimeTotals();
    const r = exchangeRate || 18.5;
    const balanceVND = Math.round(balanceKRW * r);

    container.innerHTML = savingsGoals.map(g => {
        const isVND = g.currency === 'VND';
        const targetVND = isVND
            ? (Number(g.amountVND) || Math.round((g.amountKRW || 0) * r))
            : Math.round((Number(g.amountKRW) || 0) * r);
        const targetKRW = isVND
            ? Math.round(targetVND / r)
            : (Number(g.amountKRW) || Math.round((g.amountVND || 0) / r));
        const pct = isVND
            ? (targetVND > 0 ? Math.min(100, Math.max(0, Math.round((balanceVND / targetVND) * 100))) : 0)
            : (targetKRW > 0 ? Math.min(100, Math.max(0, Math.round((balanceKRW / targetKRW) * 100))) : 0);

        const amountDisplay = isVND
            ? `${fmtVND(targetVND)} (≈ ${fmtKRW(targetKRW)})`
            : `${fmtKRW(targetKRW)} (≈ ${fmtVND(targetVND)})`;

        const durationHtml = g.months && g.months > 0
            ? `<span class="goal-meta">${iconMarkup('calendar-clock')} ${g.months} tháng</span>`
            : `<span class="goal-meta">${iconMarkup('calendar-clock')} Tự do</span>`;

        const monthlyHtml = g.months && g.months > 0
            ? `<span class="goal-meta goal-monthly-tag">${iconMarkup('circle-dollar-sign')} ${isVND ? fmtVND(Math.round(targetVND / g.months)) : fmtKRW(Math.round(targetKRW / g.months))}/tháng</span>`
            : '';

        const remainingVND = Math.max(0, targetVND - balanceVND);
        const remainingKRW = Math.max(0, targetKRW - balanceKRW);

        let remainingText = '';
        if (pct >= 100 || (remainingVND <= 0 && remainingKRW <= 0)) {
            remainingText = `<span class="goal-done-badge">${iconMarkup('check-circle-2')} Hoàn thành</span>`;
        } else if (isVND) {
            remainingText = `(${fmtVND(remainingVND)} ≈ ${fmtKRW(remainingKRW)})`;
        } else {
            remainingText = `(${fmtKRW(remainingKRW)} ≈ ${fmtVND(remainingVND)})`;
        }

        return `<div class="goal-item">
            <div class="goal-info">
                <div class="goal-name">${iconMarkup('target')} ${escapeHtml(g.name)}</div>
                <div class="goal-details">
                    <span class="goal-meta goal-amount-tag" onclick="toggleGoalCurrency('${g.id}')" title="Bấm để chuyển đổi hiển thị gốc VND ↔ KRW" style="cursor:pointer; user-select:none;">
                        ${iconMarkup('banknote')} <strong>${amountDisplay}</strong> <span style="opacity:0.8; font-size:10px; margin-left:3px; text-decoration:underline;">⇄ Đổi gốc</span>
                    </span>
                    ${durationHtml}
                    ${monthlyHtml}
                </div>
                <div class="goal-progress-bar"><div class="goal-progress-fill" style="width:${pct}%;${pct >= 100 ? 'background:linear-gradient(90deg,#2dd4bf,#5eead4);' : ''}"></div></div>
            </div>
            <div class="goal-pct-box">
                <span class="goal-pct-val">${pct}%</span>
                <span class="goal-remaining-sub">${remainingText}</span>
            </div>
            <button class="goal-delete" onclick="deleteSavingsGoal('${g.id}')" title="Xóa">${iconMarkup('trash-2')}</button>
        </div>`;
    }).join('');
}

// ===== Budget Table =====
function getBudgetKey(y, m) { return `${y}-${String(m + 1).padStart(2, '0')}`; }

function changeYear(delta) { budgetYear += delta; document.getElementById('yearLabel').textContent = budgetYear; renderAll(); }

function onIncomeInput(month, value) {
    const key = getBudgetKey(budgetYear, month);
    if (!monthlyBudget[key]) monthlyBudget[key] = {};
    monthlyBudget[key].income = parseRawValue(value);
    updateRowInline(month);
    renderWithoutTable();
    updateTableFooter();
    debounceSaveBudget(budgetYear, month, monthlyBudget[key].income, monthlyBudget[key].expense || 0);
}

function onExpenseInput(month, value) {
    const key = getBudgetKey(budgetYear, month);
    if (!monthlyBudget[key]) monthlyBudget[key] = {};
    monthlyBudget[key].expense = parseRawValue(value);
    updateRowInline(month);
    renderWithoutTable();
    updateTableFooter();
    debounceSaveBudget(budgetYear, month, monthlyBudget[key].income || 0, monthlyBudget[key].expense);
}

function getExpensePctBadgeHtml(inc, exp) {
    if (!inc || !exp) {
        return `<span class="expense-pct-badge muted">${inc ? '0%' : '-'}</span>`;
    }
    const pct = (exp / inc) * 100;
    const pctStr = pct.toFixed(1) + '%';
    let cls = 'safe';
    if (pct > 90) cls = 'danger';
    else if (pct > 60) cls = 'warning';
    return `<span class="expense-pct-badge ${cls}">${pctStr}</span>`;
}

function updateRowInline(month) {
    const tbody = document.getElementById('budgetTableBody');
    if (!tbody) return;
    const row = tbody.rows[month];
    if (!row) return;
    const key = getBudgetKey(budgetYear, month);
    const data = monthlyBudget[key] || {};
    const inc = Number(data.income || 0), exp = Number(data.expense || 0);
    const { living, reserve, invest } = getBudgetAllocation(inc);
    const balance = inc - exp, surplus = living - exp;
    const reserveFromBalance = Math.round(balance * (2 / 3));
    const investFromBalance = balance - reserveFromBalance;
    const bC = balance >= 0 ? 'positive' : 'negative', sC = surplus >= 0 ? 'positive' : 'negative';
    const reserveDisplay = inc ? `${fmtFull(reserve)}<span class="cell-new-val">/ ${fmtFull(reserveFromBalance)}</span>` : '-';
    const investDisplay = inc ? `${fmtFull(invest)}<span class="cell-new-val">/ ${fmtFull(investFromBalance)}</span>` : '-';
    // Update cells (skip col 0=month, 1=income input)
    row.cells[2].innerHTML = inc ? fmtFull(living) : '-';
    row.cells[2].className = 'cell-living';
    row.cells[3].innerHTML = reserveDisplay;
    row.cells[3].className = 'cell-reserve';
    row.cells[4].innerHTML = investDisplay;
    row.cells[4].className = 'cell-invest';

    // Update Expense Pct Badge inline (col 5)
    const badgeEl = row.cells[5]?.querySelector('.expense-pct-badge');
    if (badgeEl) {
        if (!inc || !exp) {
            badgeEl.textContent = inc ? '0%' : '-';
            badgeEl.className = 'expense-pct-badge muted';
        } else {
            const pct = (exp / inc) * 100;
            badgeEl.textContent = pct.toFixed(1) + '%';
            let cls = 'safe';
            if (pct > 90) cls = 'danger';
            else if (pct > 60) cls = 'warning';
            badgeEl.className = `expense-pct-badge ${cls}`;
        }
    }

    row.cells[6].innerHTML = inc || exp ? fmtFull(balance) : '-';
    row.cells[6].className = `cell-balance ${bC}`;
    row.cells[7].innerHTML = inc || exp ? fmtFull(surplus) : '-';
    row.cells[7].className = `cell-surplus ${sC}`;
}

function updateTableFooter() {
    const tfoot = document.getElementById('budgetTableFoot');
    if (!tfoot) return;
    const rate = exchangeRate || 18.5;
    let tI = 0, tL = 0, tR = 0, tV = 0, tE = 0, tS = 0;
    let tRnew = 0, tVnew = 0;
    for (let m = 0; m < 12; m++) {
        const key = getBudgetKey(budgetYear, m), data = monthlyBudget[key] || {};
        const inc = Number(data.income || 0), exp = Number(data.expense || 0);
        const { living, reserve, invest } = getBudgetAllocation(inc);
        const balance = inc - exp, surplus = living - exp;
        const reserveFromBalance = Math.round(balance * (2 / 3));
        const investFromBalance = balance - reserveFromBalance;
        tI += inc; tL += living; tR += reserve; tV += invest; tE += exp; tS += surplus;
        tRnew += (inc || exp) ? reserveFromBalance : 0;
        tVnew += (inc || exp) ? investFromBalance : 0;
    }
    const tB = tI - tE, bC = tB >= 0 ? 'positive' : 'negative', sC = tS >= 0 ? 'positive' : 'negative';
    const totalExpPct = tI > 0 ? (tE / tI * 100) : 0;
    const totalExpPctStr = (tI > 0 && tE > 0) ? `<span style="font-size:0.75rem;opacity:0.9;margin-left:4px;font-weight:700;color:var(--accent-red);">(${totalExpPct.toFixed(1)}%)</span>` : '';

    tfoot.innerHTML = `<tr>
        <td><strong>Tổng ₩</strong></td>
        <td style="color:var(--accent-green);font-weight:700;text-align:center;">${fmtFull(tI)}</td>
        <td class="cell-living">${fmtFull(tL)}</td>
        <td class="cell-reserve">${fmtFull(tR)}<span class="cell-new-val">/ ${fmtFull(tRnew)}</span></td>
        <td class="cell-invest">${fmtFull(tV)}<span class="cell-new-val">/ ${fmtFull(tVnew)}</span></td>
        <td style="color:var(--accent-red);font-weight:700;text-align:center;">${fmtFull(tE)}${totalExpPctStr}</td>
        <td class="cell-balance ${bC}">${fmtFull(tB)}</td>
        <td class="cell-surplus ${sC}">${fmtFull(tS)}</td>
    </tr>
    <tr style="font-size:0.68rem;opacity:0.75;">
        <td><strong>Tổng ₫</strong></td>
        <td style="color:var(--accent-green);text-align:center;">${fmtFull(Math.round(tI * rate))}</td>
        <td class="cell-living">${fmtFull(Math.round(tL * rate))}</td>
        <td class="cell-reserve">${fmtFull(Math.round(tR * rate))}<span class="cell-new-val">/ ${fmtFull(Math.round(tRnew * rate))}</span></td>
        <td class="cell-invest">${fmtFull(Math.round(tV * rate))}<span class="cell-new-val">/ ${fmtFull(Math.round(tVnew * rate))}</span></td>
        <td style="color:var(--accent-red);text-align:center;">${fmtFull(Math.round(tE * rate))}${totalExpPctStr}</td>
        <td class="cell-balance ${bC}">${fmtFull(Math.round(tB * rate))}</td>
        <td class="cell-surplus ${sC}">${fmtFull(Math.round(tS * rate))}</td>
    </tr>`;
}

function debounceSaveBudget(year, month, income, expense) {
    clearTimeout(saveTimeout);
    if (window.__GOZ_DEMO__) return;
    saveTimeout = setTimeout(async () => {
        try {
            await saveBudget(year, month, income, expense);
        } catch (err) {
            console.error('Save budget error:', err);
            showToast('Lỗi lưu: ' + err.message, 'error');
        }
    }, 800);
}

function renderMonthlyBudgetTable() {
    const tbody = document.getElementById('budgetTableBody'), tfoot = document.getElementById('budgetTableFoot');
    if (!tbody || !tfoot) return;

    // Update dynamic header % text & legend text
    const thL = document.getElementById('thLivingPct');
    const thR = document.getElementById('thReservePct');
    const thI = document.getElementById('thInvestPct');
    if (thL) thL.innerHTML = `${budgetRatios.livingPct}% <i class="icon-svg" data-lucide="pencil" style="width:10px;height:10px;"></i>`;
    if (thR) thR.innerHTML = `${budgetRatios.reservePct}% <i class="icon-svg" data-lucide="pencil" style="width:10px;height:10px;"></i>`;
    if (thI) thI.innerHTML = `${budgetRatios.investPct}% <i class="icon-svg" data-lucide="pencil" style="width:10px;height:10px;"></i>`;
    refreshIcons();

    const legL = document.getElementById('legendLiving');
    const legR = document.getElementById('legendReserve');
    const legI = document.getElementById('legendInvest');
    if (legL) legL.textContent = `Sinh hoạt ${budgetRatios.livingPct}%`;
    if (legR) legR.textContent = `Dự phòng ${budgetRatios.reservePct}%`;
    if (legI) legI.textContent = `Đầu tư ${budgetRatios.investPct}%`;

    const rate = exchangeRate || 18.5;
    let tI = 0, tL = 0, tR = 0, tV = 0, tE = 0, tS = 0;
    let tRnew = 0, tVnew = 0;
    let rows = '';
    for (let m = 0; m < 12; m++) {
        const key = getBudgetKey(budgetYear, m), data = monthlyBudget[key] || {};
        const inc = Number(data.income || 0), exp = Number(data.expense || 0);
        const { living, reserve, invest } = getBudgetAllocation(inc);
        const balance = inc - exp, surplus = living - exp;
        const reserveFromBalance = Math.round(balance * (2 / 3));
        const investFromBalance = balance - reserveFromBalance;
        tI += inc; tL += living; tR += reserve; tV += invest; tE += exp; tS += surplus;
        tRnew += (inc || exp) ? reserveFromBalance : 0;
        tVnew += (inc || exp) ? investFromBalance : 0;
        const bC = balance >= 0 ? 'positive' : 'negative', sC = surplus >= 0 ? 'positive' : 'negative';
        const isCurrent = budgetYear === new Date().getFullYear() && m === new Date().getMonth();
        const reserveDisplay = inc ? `${fmtFull(reserve)}<span class="cell-new-val">/ ${fmtFull(reserveFromBalance)}</span>` : '-';
        const investDisplay = inc ? `${fmtFull(invest)}<span class="cell-new-val">/ ${fmtFull(investFromBalance)}</span>` : '-';
        // Extract raw number value to display normally, but formatted
        const incVal = inc ? fmtFullRaw(inc) : '';
        const expVal = exp ? fmtFullRaw(exp) : '';
        const expBadge = getExpensePctBadgeHtml(inc, exp);

        rows += `<tr${isCurrent ? ' style="background:rgba(108,92,231,0.08);"' : ''}>
            <td>${MONTHS[m]}</td>
            <td><input class="income-input" type="text" inputmode="numeric" value="${incVal}" placeholder="₩" oninput="formatInputLive(this); onIncomeInput(${m},this.value)" onfocus="this.select()"></td>
            <td class="cell-living">${inc ? fmtFull(living) : '-'}</td>
            <td class="cell-reserve">${reserveDisplay}</td>
            <td class="cell-invest">${investDisplay}</td>
            <td>
                <div class="expense-cell-container">
                    <input class="expense-input" type="text" inputmode="numeric" value="${expVal}" placeholder="₩" oninput="formatInputLive(this); onExpenseInput(${m},this.value)" onfocus="this.select()">
                    ${expBadge}
                </div>
            </td>
            <td class="cell-balance ${bC}">${inc || exp ? fmtFull(balance) : '-'}</td>
            <td class="cell-surplus ${sC}">${inc || exp ? fmtFull(surplus) : '-'}</td>
        </tr>`;
    }
    tbody.innerHTML = rows;
    updateTableFooter();
}

// ===== Budget Overview Line Chart =====
function legacyRenderBudgetOverviewChart() {
    const container = document.getElementById('budgetOverviewChart');
    if (!container) return;
    const labels = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
    const series = { income: [], living: [], expense: [], balance: [], reserve: [], invest: [] };
    let hasData = false;
    for (let m = 0; m < 12; m++) {
        const key = getBudgetKey(budgetYear, m), bd = monthlyBudget[key] || {};
        const inc = Number(bd.income || 0), exp = Number(bd.expense || 0);
        const { living, reserve, invest } = getBudgetAllocation(inc);
        const bal = inc - exp;
        if (inc || exp) hasData = true;
        series.income.push(inc);
        series.living.push(living);
        series.expense.push(exp);
        series.balance.push(bal);
        series.reserve.push(reserve);
        series.invest.push(invest);
    }
    if (!hasData) {
        container.innerHTML = `<div class="empty-state"><div class="empty-icon">${iconMarkup('chart-no-axes-combined')}</div><p>Nhập dữ liệu để xem biểu đồ</p></div>`;
        refreshIcons();
        return;
    }

    // Chart dimensions
    const W = 900, H = 340;
    const pad = { top: 25, right: 20, bottom: 35, left: 55 };
    const cW = W - pad.left - pad.right;
    const cH = H - pad.top - pad.bottom;

    // Find max value for Y axis
    const allVals = [...series.income, ...series.living, ...series.expense, ...series.balance, ...series.reserve, ...series.invest];
    const maxVal = Math.max(...allVals, 1);
    const niceMax = getNiceMax(maxVal);

    // Helper functions
    function getNiceMax(v) {
        if (v <= 0) return 100;
        const mag = Math.pow(10, Math.floor(Math.log10(v)));
        const norm = v / mag;
        if (norm <= 1.5) return 1.5 * mag;
        if (norm <= 2) return 2 * mag;
        if (norm <= 3) return 3 * mag;
        if (norm <= 5) return 5 * mag;
        if (norm <= 7.5) return 7.5 * mag;
        return 10 * mag;
    }
    function xPos(i) { return pad.left + (i / 11) * cW; }
    function yPos(v) { return pad.top + cH - (v / niceMax) * cH; }

    // Build gridlines
    const gridLines = 5;
    let gridSvg = '';
    for (let i = 0; i <= gridLines; i++) {
        const val = Math.round((niceMax / gridLines) * i);
        const y = yPos(val);
        gridSvg += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="var(--border)" stroke-width="0.5" stroke-dasharray="4,3"/>`;
        gridSvg += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-size="10" font-family="Inter,sans-serif">${fmtCompact(val)}</text>`;
    }

    // X axis labels
    let xLabels = '';
    for (let i = 0; i < 12; i++) {
        const x = xPos(i);
        xLabels += `<text x="${x}" y="${H - 8}" text-anchor="middle" fill="var(--text-muted)" font-size="10" font-weight="600" font-family="Inter,sans-serif">${labels[i]}</text>`;
    }

    // Line series config
    const lineConfig = [
        { key: 'income', color: '#4a90d9', width: 2.5, dash: '', fill: true },
        { key: 'living', color: '#e74c3c', width: 2, dash: '', fill: false },
        { key: 'expense', color: '#8e44ad', width: 2, dash: '6,3', fill: false },
        { key: 'balance', color: '#27ae60', width: 2, dash: '4,2', fill: false },
        { key: 'reserve', color: '#f39c12', width: 1.8, dash: '3,3', fill: false },
        { key: 'invest', color: '#00cec9', width: 1.8, dash: '3,3', fill: false },
    ];

    let linesSvg = '';
    let dotsSvg = '';
    let labelsSvg = '';

    lineConfig.forEach(cfg => {
        const vals = series[cfg.key];
        // Build path
        let points = [];
        for (let i = 0; i < 12; i++) {
            points.push(`${xPos(i).toFixed(1)},${yPos(vals[i]).toFixed(1)}`);
        }
        const pathD = 'M' + points.join('L');

        // Fill area (only for income)
        if (cfg.fill) {
            const fillD = pathD + `L${xPos(11).toFixed(1)},${yPos(0).toFixed(1)}L${xPos(0).toFixed(1)},${yPos(0).toFixed(1)}Z`;
            linesSvg += `<path d="${fillD}" fill="${cfg.color}" fill-opacity="0.08"/>`;
        }

        // Line
        linesSvg += `<path d="${pathD}" fill="none" stroke="${cfg.color}" stroke-width="${cfg.width}" stroke-dasharray="${cfg.dash}" stroke-linecap="round" stroke-linejoin="round"/>`;

        // Dots and labels
        for (let i = 0; i < 12; i++) {
            if (vals[i] === 0 && !series.income[i] && !series.expense[i]) continue;
            const x = xPos(i), y = yPos(vals[i]);
            dotsSvg += `<circle cx="${x}" cy="${y}" r="3.5" fill="${cfg.color}" stroke="var(--bg-card)" stroke-width="1.5"/>`;
            // Show value labels for key series
            if (cfg.key === 'income' || cfg.key === 'expense' || cfg.key === 'balance') {
                if (vals[i] !== 0) {
                    const labelY = cfg.key === 'income' ? y - 10 : (cfg.key === 'balance' ? y + 15 : y - 10);
                    labelsSvg += `<text x="${x}" y="${labelY}" text-anchor="middle" fill="${cfg.color}" font-size="9" font-weight="600" font-family="Inter,sans-serif">${fmtCompact(vals[i])}</text>`;
                }
            }
        }
    });

    // Current month indicator
    const curMonth = new Date().getMonth();
    let curMonthSvg = '';
    if (budgetYear === new Date().getFullYear()) {
        const cx = xPos(curMonth);
        curMonthSvg = `<line x1="${cx}" y1="${pad.top}" x2="${cx}" y2="${pad.top + cH}" stroke="var(--accent-primary)" stroke-width="1" stroke-dasharray="4,4" opacity="0.5"/>`;
    }

    container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" class="line-chart-svg">
        ${gridSvg}
        ${xLabels}
        ${curMonthSvg}
        ${linesSvg}
        ${dotsSvg}
        ${labelsSvg}
    </svg>`;
}

let _budgetChartScope = 'active'; // 'active' (months with data) | 'all' (12 months)
let _budgetChartVisible = { income: true, expense: true, balance: true };
let _budgetChartResizeObs = null;

window.setBudgetChartScope = function (scope) {
    _budgetChartScope = scope === 'all' ? 'all' : 'active';
    renderBudgetOverviewChart();
};

window.toggleBudgetChartSeries = function (key) {
    if (!['income', 'expense', 'balance'].includes(key)) return;
    const activeCount = Object.values(_budgetChartVisible).filter(Boolean).length;
    if (_budgetChartVisible[key] && activeCount <= 1) return; // keep at least 1 visible
    _budgetChartVisible[key] = !_budgetChartVisible[key];
    renderBudgetOverviewChart();
};

function renderBudgetOverviewChart() {
    const container = document.getElementById('budgetOverviewChart');
    if (!container) return;

    if (!_budgetChartResizeObs && typeof ResizeObserver !== 'undefined') {
        let raf = 0;
        _budgetChartResizeObs = new ResizeObserver(() => {
            const w = container.clientWidth;
            if (!w || Math.abs(w - (container._lastRenderW || 0)) < 2) return;
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => renderBudgetOverviewChart());
        });
        _budgetChartResizeObs.observe(container);
    }
    if (container.clientWidth) container._lastRenderW = container.clientWidth;

    const allLabels = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
    const allMonths = [];
    const allocations = { living: 0, reserve: 0, invest: 0 };
    let lastDataIdx = -1;

    for (let m = 0; m < 12; m++) {
        const key = getBudgetKey(budgetYear, m);
        const bd = monthlyBudget[key] || {};
        const inc = Number(bd.income || 0);
        const exp = Number(bd.expense || 0);
        const balance = inc - exp;
        const hasVal = inc > 0 || exp > 0;
        if (hasVal) lastDataIdx = m;

        allocations.living += Math.round(inc * 0.40);
        allocations.reserve += Math.round(inc * 0.40);
        allocations.invest += Math.round(inc * 0.20);
        allMonths.push({ idx: m, label: allLabels[m], income: inc, expense: exp, balance, hasVal });
    }

    if (lastDataIdx === -1) {
        container.innerHTML = `<div class="empty-state"><div class="empty-icon">${iconMarkup('chart-no-axes-combined')}</div><p>Nhập dữ liệu để xem biểu đồ</p></div>`;
        refreshIcons();
        return;
    }

    const activeEnd = Math.min(12, Math.max(lastDataIdx + 1, 5));
    const displayMonths = _budgetChartScope === 'active' ? allMonths.slice(0, activeEnd) : allMonths;
    const isDarkTheme = document.documentElement.dataset.theme === 'dark';

    const W = Math.max(container.clientWidth - 28 || 620, 320);
    const H = 275;
    const isNarrow = W < 440;
    const pad = { top: 20, right: 16, bottom: 32, left: isNarrow ? 48 : 58 };
    const cW = Math.max(160, W - pad.left - pad.right);
    const cH = Math.max(120, H - pad.top - pad.bottom);

    function getNiceStep(val) {
        if (val <= 0) return 100000;
        const mag = Math.pow(10, Math.floor(Math.log10(val)));
        const norm = val / mag;
        if (norm <= 1.2) return 1.2 * mag;
        if (norm <= 1.5) return 1.5 * mag;
        if (norm <= 2) return 2 * mag;
        if (norm <= 2.5) return 2.5 * mag;
        if (norm <= 3) return 3 * mag;
        if (norm <= 4) return 4 * mag;
        if (norm <= 5) return 5 * mag;
        if (norm <= 7.5) return 7.5 * mag;
        return 10 * mag;
    }

    const visibleVals = [0];
    displayMonths.forEach(m => {
        if (_budgetChartVisible.income) visibleVals.push(m.income);
        if (_budgetChartVisible.expense) visibleVals.push(m.expense);
        if (_budgetChartVisible.balance && m.hasVal) visibleVals.push(m.balance);
    });

    const rawMax = Math.max(...visibleVals, 1);
    const rawMin = Math.min(...visibleVals, 0);
    const niceMax = getNiceStep(rawMax * 1.12);
    const niceMin = rawMin < 0 ? -getNiceStep(Math.abs(rawMin) * 1.15) : 0;
    const range = Math.max(1, niceMax - niceMin);

    const yPos = v => pad.top + cH - ((v - niceMin) / range) * cH;
    const zeroY = yPos(0);
    const slotW = cW / displayMonths.length;
    const slotCenter = i => pad.left + slotW * i + slotW / 2;

    const gridColor = isDarkTheme ? 'rgba(148, 163, 184, 0.14)' : 'rgba(56, 88, 107, 0.12)';
    const zeroColor = isDarkTheme ? 'rgba(148, 163, 184, 0.42)' : 'rgba(56, 88, 107, 0.36)';
    const labelColor = isDarkTheme ? '#94a3b8' : '#52605a';
    const cardBg = isDarkTheme ? '#1e2124' : '#eef1ee';
    const colHlColor = isDarkTheme ? 'rgba(255, 255, 255, 0.045)' : 'rgba(56, 88, 107, 0.06)';
    const incColor = isDarkTheme ? '#60a5fa' : '#2563eb';
    const expColor = isDarkTheme ? '#fb7185' : '#e11d48';
    const balColor = isDarkTheme ? '#34d399' : '#0d9488';

    let gridSvg = '';
    const tickCount = 4;
    for (let i = 0; i <= tickCount; i++) {
        const val = niceMin + (range / tickCount) * i;
        const y = yPos(val);
        gridSvg += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="3 4"/>`;
        gridSvg += `<text x="${pad.left - 10}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${labelColor}" class="bcombo-axis-lbl">${fmtCompact(Math.round(val))}</text>`;
    }
    // Always draw crisp 0-baseline
    gridSvg += `<line x1="${pad.left}" y1="${zeroY.toFixed(1)}" x2="${W - pad.right}" y2="${zeroY.toFixed(1)}" stroke="${zeroColor}" stroke-width="1.3"/>`;

    // Bar dimensions
    const showBothBars = _budgetChartVisible.income && _budgetChartVisible.expense;
    const barGap = Math.max(3, Math.min(6, slotW * 0.08));
    const maxBarW = showBothBars ? Math.min(22, (slotW * 0.66 - barGap) / 2) : Math.min(28, slotW * 0.46);
    const barW = Math.max(6, maxBarW);
    const barR = Math.min(5, barW / 2.2);

    let colsHlSvg = '';
    let barsSvg = '';
    let xLabelsSvg = '';
    let hitSvg = '';
    const balancePts = [];

    displayMonths.forEach((m, i) => {
        const cx = slotCenter(i);
        const slotLeft = pad.left + slotW * i;

        colsHlSvg += `<rect class="bcombo-col-hl" data-m="${m.idx}" x="${(slotLeft + 2).toFixed(1)}" y="${pad.top}" width="${Math.max(4, slotW - 4).toFixed(1)}" height="${cH}" rx="8" fill="${colHlColor}" opacity="0"/>`;

        if (_budgetChartVisible.income && m.income > 0) {
            const x = showBothBars ? cx - barGap / 2 - barW : cx - barW / 2;
            const yTop = yPos(m.income);
            const h = Math.max(2, zeroY - yTop);
            barsSvg += `<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="${barR.toFixed(1)}" fill="url(#bcombo-inc-grad)"/>`;
        }

        if (_budgetChartVisible.expense && m.expense > 0) {
            const x = showBothBars ? cx + barGap / 2 : cx - barW / 2;
            const yTop = yPos(m.expense);
            const h = Math.max(2, zeroY - yTop);
            barsSvg += `<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="${barR.toFixed(1)}" fill="url(#bcombo-exp-grad)"/>`;
        }

        if (_budgetChartVisible.balance && m.hasVal) {
            balancePts.push({ x: cx, y: yPos(m.balance), val: m.balance, idx: m.idx });
        }

        xLabelsSvg += `<text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${labelColor}" class="bcombo-axis-lbl">${m.label}</text>`;

        hitSvg += `<rect x="${slotLeft.toFixed(1)}" y="${pad.top}" width="${slotW.toFixed(1)}" height="${cH}" fill="transparent" style="cursor:pointer;"
            onmousemove="showBudgetTooltip(event, ${m.idx}, ${m.income}, ${m.expense}, ${m.balance})"
            onmouseenter="showBudgetTooltip(event, ${m.idx}, ${m.income}, ${m.expense}, ${m.balance})"
            onmouseleave="hideBudgetTooltip()"
            ontouchstart="showBudgetTooltip(event, ${m.idx}, ${m.income}, ${m.expense}, ${m.balance})"/>`;
    });

    let lineSvg = '';
    if (_budgetChartVisible.balance && balancePts.length) {
        const lineD = typeof buildMonotonePath === 'function' ? buildMonotonePath(balancePts) : makeSmoothPath(balancePts);
        lineSvg += `<path d="${lineD}" fill="none" stroke="${balColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" filter="url(#bcombo-line-glow)"/>`;
        balancePts.forEach(pt => {
            const isNeg = pt.val < 0;
            lineSvg += `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="4.6" fill="${isNeg ? expColor : balColor}" stroke="${cardBg}" stroke-width="2.2"/>`;
        });
    }

    const activeCountLabel = `T1–T${activeEnd}`;
    container.innerHTML = `
      <div class="budget-combo-stage">
        <div class="budget-combo-toolbar">
          <div class="budget-combo-legend" role="group" aria-label="Bật tắt dữ liệu">
            <button type="button" class="bcombo-leg-btn ${_budgetChartVisible.income ? '' : 'is-off'}" onclick="toggleBudgetChartSeries('income')">
              <span class="bct-dot income"></span><span>Thu nhập</span>
            </button>
            <button type="button" class="bcombo-leg-btn ${_budgetChartVisible.expense ? '' : 'is-off'}" onclick="toggleBudgetChartSeries('expense')">
              <span class="bct-dot expense"></span><span>Chi tiêu</span>
            </button>
            <button type="button" class="bcombo-leg-btn ${_budgetChartVisible.balance ? '' : 'is-off'}" onclick="toggleBudgetChartSeries('balance')">
              <span class="bct-dot balance"></span><span>Còn lại</span>
            </button>
          </div>
          <div class="budget-combo-scope" role="tablist" aria-label="Phạm vi tháng">
            <button type="button" class="bcombo-scope-btn ${_budgetChartScope === 'active' ? 'active' : ''}" onclick="setBudgetChartScope('active')">${activeCountLabel}</button>
            <button type="button" class="bcombo-scope-btn ${_budgetChartScope === 'all' ? 'active' : ''}" onclick="setBudgetChartScope('all')">12 tháng</button>
          </div>
        </div>
        <div class="budget-combo-svg-wrap">
          <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="budget-combo-svg" role="img" aria-label="Biểu đồ cột thu nhập chi tiêu và đường dòng tiền còn lại">
            <defs>
              <linearGradient id="bcombo-inc-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="${incColor}" stop-opacity="0.95"/>
                <stop offset="100%" stop-color="${incColor}" stop-opacity="0.48"/>
              </linearGradient>
              <linearGradient id="bcombo-exp-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="${expColor}" stop-opacity="0.92"/>
                <stop offset="100%" stop-color="${expColor}" stop-opacity="0.45"/>
              </linearGradient>
              <filter id="bcombo-line-glow" x="-10%" y="-20%" width="120%" height="140%">
                <feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-opacity="0.2"/>
              </filter>
            </defs>
            ${gridSvg}
            ${colsHlSvg}
            ${barsSvg}
            ${lineSvg}
            ${xLabelsSvg}
            ${hitSvg}
          </svg>
          <div class="budget-chart-tooltip" id="budgetChartTooltip"></div>
        </div>
        <div class="budget-combo-alloc">
          <span class="bcombo-alloc-pill"><i class="bct-dot expense"></i>Sinh hoạt 40% <strong>${fmtCompact(allocations.living)}</strong></span>
          <span class="bcombo-alloc-pill"><i class="bct-dot reserve"></i>Dự phòng 40% <strong>${fmtCompact(allocations.reserve)}</strong></span>
          <span class="bcombo-alloc-pill"><i class="bct-dot balance"></i>Đầu tư 20% <strong>${fmtCompact(allocations.invest)}</strong></span>
        </div>
      </div>
    `;
}

window.renderBudgetOverviewChart = renderBudgetOverviewChart;

// ===== Chart Fullscreen =====
function openChartFullscreen() {
    const chart = document.getElementById('budgetOverviewChart');
    const overlay = document.getElementById('chartFullscreen');
    const content = document.getElementById('chartFullscreenContent');
    if (!chart || !overlay || !content) return;
    if (!chart.innerHTML.trim()) { showToast('Chưa có biểu đồ để phóng to', 'info'); return; }
    content.innerHTML = chart.innerHTML;
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeChartFullscreen(e) {
    if (e && e.target !== document.getElementById('chartFullscreen')) return;
    const overlay = document.getElementById('chartFullscreen');
    if (overlay) overlay.classList.remove('active');
    document.body.style.overflow = '';
}

// ===== Pie Charts =====
function renderPieCharts() {
    document.getElementById('pieYearLabel').textContent = budgetYear;

    // 1. Calculate Yearly Data
    let yInc = 0, yExp = 0;
    for (let m = 0; m < 12; m++) {
        const key = getBudgetKey(budgetYear, m);
        const data = monthlyBudget[key] || {};
        yInc += Number(data.income || 0);
        yExp += Number(data.expense || 0);
    }
    const yBal = Math.max(0, yInc - yExp);
    const yRes = Math.round(yBal * (2 / 3));
    const yInv = yBal - yRes;

    // 2. Calculate All-Time Data
    let aInc = 0, aExp = 0;
    Object.values(monthlyBudget).forEach(b => {
        aInc += Number(b.income || 0);
        aExp += Number(b.expense || 0);
    });
    const aBal = Math.max(0, aInc - aExp);
    const aRes = Math.round(aBal * (2 / 3));
    const aInv = aBal - aRes;

    const yearlyData = [
        { label: 'Chi tiêu', value: yExp, color: '#e74c3c' },
        { label: 'Dự phòng', value: yRes, color: '#f39c12' },
        { label: 'Đầu tư', value: yInv, color: '#00cec9' }
    ];
    drawPie('pieChartYearly', yearlyData);
    document.getElementById('pieLegendYearly').innerHTML = getPieLegendHTML(yearlyData);

    const allTimeData = [
        { label: 'Chi tiêu', value: aExp, color: '#e74c3c' },
        { label: 'Dự phòng', value: aRes, color: '#f39c12' },
        { label: 'Đầu tư', value: aInv, color: '#00cec9' }
    ];
    drawPie('pieChartAllTime', allTimeData);
    document.getElementById('pieLegendAllTime').innerHTML = getPieLegendHTML(allTimeData);
}

function getPieLegendHTML(data) {
    return data.map(item => `
        <div class="pie-legend-item">
            <span class="legend-dot" style="background:${item.color}"></span> 
            ${item.label}: <strong>${fmtFull(item.value)} ₩</strong>
        </div>
    `).join('');
}

function drawPie(containerId, data) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const total = data.reduce((sum, item) => sum + item.value, 0);
    if (total <= 0) {
        container.innerHTML = '<div class="pie-empty">Chưa có dữ liệu</div>';
        return;
    }

    let svg = '<svg viewBox="-1 -1 2 2" class="pie-chart-svg">';
    let cumulativePercent = 0;

    data.forEach(slice => {
        const percent = slice.value / total;
        if (percent === 0) return;

        // If one slice is 100%, draw a full circle
        if (percent === 1) {
            svg += `<circle cx="0" cy="0" r="1" fill="${slice.color}" class="pie-slice"><title>${slice.label}: 100%</title></circle>`;
            return;
        }

        const startX = Math.cos(2 * Math.PI * cumulativePercent);
        const startY = Math.sin(2 * Math.PI * cumulativePercent);

        cumulativePercent += percent;

        const endX = Math.cos(2 * Math.PI * cumulativePercent);
        const endY = Math.sin(2 * Math.PI * cumulativePercent);
        const largeArcFlag = percent > 0.5 ? 1 : 0;

        const pathData = [
            `M ${startX} ${startY}`, // Move to edge
            `A 1 1 0 ${largeArcFlag} 1 ${endX} ${endY}`, // Draw arc
            `L 0 0`, // Line to center
        ].join(' ');

        svg += `<path d="${pathData}" fill="${slice.color}" class="pie-slice"><title>${slice.label}: ${(percent * 100).toFixed(1)}%</title></path>`;
    });

    svg += '</svg>';
    container.innerHTML = svg;
}

function getAllocationLegendHTML(data) {
    const total = data.reduce((sum, item) => sum + item.value, 0);
    return data.map(item => {
        const percent = total > 0 ? Math.round((item.value / total) * 100) : 0;
        return `<div class="pie-legend-item allocation-legend-item">
            <span class="legend-dot" style="background:${item.color}"></span>
            ${item.label}: <strong>${percent}%</strong>
        </div>`;
    }).join('');
}

function drawAllocationBars(containerId, data) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const total = data.reduce((sum, item) => sum + item.value, 0);
    if (total <= 0) {
        container.innerHTML = '<div class="pie-empty allocation-empty">Chưa có dữ liệu</div>';
        return;
    }

    const rows = data.map(item => {
        const percent = Math.round((item.value / total) * 100);
        return `<div class="allocation-bar-row">
            <div class="allocation-bar-heading">
                <span><i style="background:${item.color}"></i>${item.label}</span>
                <strong>${percent}%</strong>
            </div>
            <div class="allocation-bar-track">
                <div class="allocation-bar-fill" style="--bar-width:${percent}%; --bar-color:${item.color}"></div>
            </div>
            <div class="allocation-bar-value">${fmtFull(item.value)} KRW</div>
        </div>`;
    }).join('');

    container.innerHTML = `<div class="allocation-bar-chart">${rows}</div>`;
}

renderPieCharts = function () {
    const yearLabel = document.getElementById('pieYearLabel');
    if (yearLabel) yearLabel.textContent = budgetYear;

    let yearlyIncome = 0;
    let yearlyExpense = 0;
    for (let m = 0; m < 12; m++) {
        const key = getBudgetKey(budgetYear, m);
        const data = monthlyBudget[key] || {};
        yearlyIncome += Number(data.income || 0);
        yearlyExpense += Number(data.expense || 0);
    }

    let allIncome = 0;
    let allExpense = 0;
    Object.values(monthlyBudget).forEach(data => {
        allIncome += Number(data.income || 0);
        allExpense += Number(data.expense || 0);
    });

    const yearlyBalance = Math.max(0, yearlyIncome - yearlyExpense);
    const yearlyReserve = Math.round(yearlyBalance * (2 / 3));
    const yearlyInvest = yearlyBalance - yearlyReserve;
    const allBalance = Math.max(0, allIncome - allExpense);
    const allReserve = Math.round(allBalance * (2 / 3));
    const allInvest = allBalance - allReserve;

    const yearlyData = [
        { label: 'Chi tiêu', value: yearlyExpense, color: '#fb7185' },
        { label: 'Dự phòng', value: yearlyReserve, color: '#fbbf24' },
        { label: 'Đầu tư', value: yearlyInvest, color: '#2dd4bf' }
    ];
    const allTimeData = [
        { label: 'Chi tiêu', value: allExpense, color: '#fb7185' },
        { label: 'Dự phòng', value: allReserve, color: '#fbbf24' },
        { label: 'Đầu tư', value: allInvest, color: '#2dd4bf' }
    ];

    drawAllocationBars('pieChartYearly', yearlyData);
    drawAllocationBars('pieChartAllTime', allTimeData);

    const yearlyLegend = document.getElementById('pieLegendYearly');
    const allTimeLegend = document.getElementById('pieLegendAllTime');
    if (yearlyLegend) yearlyLegend.innerHTML = getAllocationLegendHTML(yearlyData);
    if (allTimeLegend) allTimeLegend.innerHTML = getAllocationLegendHTML(allTimeData);
};

// ===== Export CSV =====
function exportToCSV() {
    try {
        const rows = [
            ['Năm', 'Tháng', 'Thu Nhập (₩)', 'Sinh hoạt (₩)', 'Dự Phòng Từ Còn Lại (₩)', 'Đầu Tư Từ Còn Lại (₩)', 'Chi Tiêu Thực Tế (₩)', 'Còn Lại (₩)']
        ];

        let totalInc = 0, totalLiving = 0, totalReserve = 0, totalInvest = 0, totalExp = 0, totalBalance = 0;

        // Sort keys chronologically
        const keys = Object.keys(monthlyBudget).sort();

        keys.forEach(key => {
            const [y, mStr] = key.split('-');
            const m = parseInt(mStr, 10);
            const data = monthlyBudget[key];
            const inc = Number(data.income || 0);
            const exp = Number(data.expense || 0);

            if (inc === 0 && exp === 0) return; // Skip completely empty months

            const { living } = getBudgetAllocation(inc);
            const balance = inc - exp;
            const balPositive = Math.max(0, balance);
            const reserve = Math.round(balPositive * (2 / 3));
            const invest = balPositive - reserve;

            // Accumulate totals
            totalInc += inc;
            totalLiving += living;
            totalReserve += reserve;
            totalInvest += invest;
            totalExp += exp;
            totalBalance += balance;

            rows.push([
                y,
                `Tháng ${m}`,
                inc.toLocaleString('vi-VN'),
                living.toLocaleString('vi-VN'),
                reserve.toLocaleString('vi-VN'),
                invest.toLocaleString('vi-VN'),
                exp.toLocaleString('vi-VN'),
                balance.toLocaleString('vi-VN')
            ]);
        });

        if (rows.length === 1) {
            showToast('Không có dữ liệu để xuất', 'info');
            return;
        }

        // Add TOTAL row
        rows.push([
            'TỔNG CỘNG',
            '',
            totalInc.toLocaleString('vi-VN'),
            totalLiving.toLocaleString('vi-VN'),
            totalReserve.toLocaleString('vi-VN'),
            totalInvest.toLocaleString('vi-VN'),
            totalExp.toLocaleString('vi-VN'),
            totalBalance.toLocaleString('vi-VN')
        ]);

        if (rows.length === 1) {
            showToast('Không có dữ liệu để xuất', 'info');
            return;
        }

        // Mẹo cho Excel: Thêm BOM để hiển thị đúng Tiếng Việt, không cần sep=, nếu dùng dấu phẩy mặc định
        const csvContent = "\uFEFF" + rows.map(r => {
            // Bao bọc các giá trị trong ngoặc kép để tránh dính lỗi
            return r.map(cell => `"${cell}"`).join(',');
        }).join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `TaichinhGOZ_Backup_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        showToast('Đã xuất báo cáo CSV thành công!', 'success');
    } catch (err) {
        console.error('Export error:', err);
        showToast('Lỗi xuất file: ' + err.message, 'error');
    }
}

// ===== Toast =====
function showToast(msg, type = 'info') { const t = document.getElementById('toast'); if (!t) return; t.textContent = msg; t.className = `toast ${type} show`; setTimeout(() => t.classList.remove('show'), 2600); }

// ===== PWA Service Worker & Auto-Update Engine =====
let swRegistration = null;

async function fetchRemoteAppVersion() {
    try {
        const res = await fetch(`index.html?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return null;
        const html = await res.text();
        const match = html.match(/CURRENT_VER\s*=\s*['"]([^'"]+)['"]/);
        return match ? match[1] : null;
    } catch {
        return null;
    }
}

async function applyHardPWAUpdate(newVer) {
    showToast(`Phát hiện bản mới (${newVer})! Đang cập nhật...`, 'success');
    try {
        if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
        }
        if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map(r => r.update().catch(() => {})));
        }
    } catch {}
    setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.set('_upd', Date.now());
        window.location.replace(url.toString());
    }, 650);
}

function registerSW() {
    const curVer = window.APP_VERSION || 'v72';
    const verBadge = document.getElementById('appVersionBadge');
    if (verBadge) verBadge.textContent = `${curVer} (Soft UI Dashboard Edition)`;

    // Clean temporary _upd query param after reload
    try {
        const u = new URL(window.location.href);
        if (u.searchParams.has('_upd')) {
            u.searchParams.delete('_upd');
            window.history.replaceState({}, '', u.pathname + u.search + u.hash);
        }
    } catch {}

    let lastRemoteCheck = 0;
    const checkRemoteAndSW = async (reg) => {
        if (!navigator.onLine) return;
        if (reg) reg.update().catch(() => {});
        const now = Date.now();
        if (now - lastRemoteCheck < 30000) return;
        lastRemoteCheck = now;
        const remoteVer = await fetchRemoteAppVersion();
        if (remoteVer && remoteVer !== curVer) {
            applyHardPWAUpdate(remoteVer);
        }
    };

    if (!('serviceWorker' in navigator)) {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') checkRemoteAndSW(null);
        });
        return;
    }

    // Listen for controllerchange: When a new SW takes over, auto-reload page to apply new code immediately
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        showToast('Đã cập nhật phiên bản mới nhất! Đang tải lại...', 'success');
        setTimeout(() => {
            window.location.reload();
        }, 800);
    });

    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
        swRegistration = reg;

        if (reg.waiting) {
            promptSWUpdate(reg.waiting);
        }

        reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;

            newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                    promptSWUpdate(newWorker);
                }
            });
        });

        // Trigger update check on Mobile PWA reopen & window focus
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') checkRemoteAndSW(reg);
        });
        window.addEventListener('focus', () => checkRemoteAndSW(reg));

        // Check update on startup + every 5 minutes in background
        setTimeout(() => checkRemoteAndSW(reg), 2500);
        setInterval(() => checkRemoteAndSW(reg), 5 * 60 * 1000);
    }).catch(err => {
        console.warn('PWA SW registration failed:', err);
    });
}

// Prompt SW Update & activate
function promptSWUpdate(worker) {
    if (!worker) return;
    showToast('Đã có bản cập nhật mới! Đang tự động áp dụng...', 'info');
    worker.postMessage({ type: 'SKIP_WAITING' });
}

// Manual Check Update for Settings Tab Button
async function checkPWAUpdateManual() {
    const curVer = window.APP_VERSION || 'v72';
    const btn = document.getElementById('checkUpdateBtn');
    const statusEl = document.getElementById('updateStatusText');
    if (btn) btn.disabled = true;
    if (statusEl) statusEl.textContent = 'Đang kiểm tra máy chủ...';

    try {
        showToast('Đang kiểm tra bản cập nhật...', 'info');
        const remoteVer = await fetchRemoteAppVersion();
        if (remoteVer && remoteVer !== curVer) {
            if (statusEl) statusEl.textContent = `Đang tải bản mới (${remoteVer})...`;
            await applyHardPWAUpdate(remoteVer);
            return;
        }

        if ('serviceWorker' in navigator && swRegistration) {
            const updateReg = await swRegistration.update();
            if (updateReg.waiting) {
                promptSWUpdate(updateReg.waiting);
                return;
            }
            if (updateReg.installing) {
                if (statusEl) statusEl.textContent = 'Đang cài đặt bản cập nhật mới...';
                return;
            }
        }

        showToast(`Bạn đang sử dụng phiên bản mới nhất! (${curVer})`, 'success');
        if (statusEl) statusEl.textContent = `Đã là bản mới nhất (${curVer})`;
    } catch (err) {
        console.error('Update check error:', err);
        showToast('Lỗi khi kiểm tra cập nhật. Hãy thử lại!', 'error');
        if (statusEl) statusEl.textContent = 'Không thể kiểm tra';
    } finally {
        if (btn) setTimeout(() => { btn.disabled = false; }, 1200);
    }
}


// ===== Tab Navigation (60 FPS Render Cache + GPU Waterfall) =====
let activeTab = 'overview';
const _renderedTabs = new Set();
let _activeWaterfallAnims = [];

window.invalidateTabCache = function (tabId) {
    if (tabId) _renderedTabs.delete(tabId);
    else _renderedTabs.clear();
};

function animateTabWaterfallGPU(pane) {
    if (!pane || typeof pane.animate !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (document.documentElement.dataset.motion === 'reduced') return;

    // Cancel any in-flight animations immediately for zero-stutter rapid tab switching
    for (const anim of _activeWaterfallAnims) {
        try { anim.cancel(); } catch {}
    }
    _activeWaterfallAnims = [];

    // Gather top-to-bottom visual blocks inside the active tab
    let targets = [];
    const directChildren = Array.from(pane.children).filter(el => el && el.offsetParent !== null);
    if (directChildren.length === 1 && directChildren[0].children.length > 1) {
        targets = Array.from(directChildren[0].children).filter(el => el && el.offsetParent !== null);
    } else {
        targets = directChildren;
    }

    // Expand nested card groups for Assets list if still few blocks
    if (pane.id === 'tab-assets') {
        const groupCards = Array.from(pane.querySelectorAll('#assetsGroupsList > .asset-group-card')).slice(0, 3);
        targets = targets.filter(el => el.id !== 'assetsGroupsList').concat(groupCards);
    }

    // Cap at 8 visible blocks to lock 60-120 FPS on mobile & desktop
    targets = targets.filter(el => el && el.offsetParent !== null).slice(0, 8);
    if (!targets.length) return;

    // Pure GPU compositor waterfall (translate3d + opacity only, zero scale/layout shift)
    targets.forEach((el, idx) => {
        const anim = el.animate(
            [
                { opacity: 0, transform: 'translate3d(0, 14px, 0)' },
                { opacity: 1, transform: 'translate3d(0, 0, 0)' }
            ],
            {
                duration: 280,
                delay: idx * 35,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'backwards'
            }
        );
        _activeWaterfallAnims.push(anim);
        anim.finished.then(() => {
            const i = _activeWaterfallAnims.indexOf(anim);
            if (i >= 0) _activeWaterfallAnims.splice(i, 1);
        }, () => { });
    });
}

function switchTab(tabId) {
    if (activeTab === tabId && document.getElementById('tab-' + tabId)?.classList.contains('active')) {
        return;
    }
    activeTab = tabId;

    // Hide all tab panes and show the selected one (0ms DOM toggle)
    document.querySelectorAll('.tab-pane').forEach(pane => {
        pane.classList.remove('active');
    });

    const selectedPane = document.getElementById('tab-' + tabId);
    if (selectedPane) {
        selectedPane.classList.add('active');
        animateTabWaterfallGPU(selectedPane);
    }

    // Update desktop header tabs active state
    document.querySelectorAll('.header-tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    const headerBtn = document.getElementById('h-nav-' + tabId);
    if (headerBtn) {
        headerBtn.classList.add('active');
    }

    // Update mobile bottom navigation active state
    document.querySelectorAll('.mobile-bottom-nav a').forEach(link => {
        link.classList.remove('active');
    });
    const mobileBtn = document.getElementById('m-nav-' + tabId);
    if (mobileBtn) {
        mobileBtn.classList.add('active');
    }

    // Sync Soft UI Liquid Dock
    window.SoftUINav?.syncTab?.(tabId);

    // Lazy-mount charts only once per tab (unless cache invalidated by data/theme change)
    if (!_renderedTabs.has(tabId)) {
        _renderedTabs.add(tabId);
        requestAnimationFrame(() => {
            if (tabId === 'overview') {
                renderBudgetOverviewChart();
                renderPieCharts();
            } else if (tabId === 'assets') {
                window.GozAssets?.render?.({ animateOdometer: false });
            } else if (tabId === 'exchange') {
                renderExchangeRateChart();
                fetchRealExchangeHistory(currentExchangeDays);
            }
            refreshIcons();
        });
    }
}

// ===== Exchange Rate History Chart (Multi-Currency: KRW, USD & USD/KRW) =====
let currentExchangeMode = 'both'; // 'both', 'krw', 'usd', 'usdKrw'

let currentExchangeDays = 15; // 15, 30, 90

window.setExchangeRateMode = function (mode) {
    currentExchangeMode = mode;
    ['btnRateBoth', 'btnRateKRW', 'btnRateUSD', 'btnRateUSDKRW'].forEach(id => {
        const btn = document.getElementById(id);
        if (btn) btn.classList.remove('active');
    });
    if (mode === 'both') document.getElementById('btnRateBoth')?.classList.add('active');
    if (mode === 'krw') document.getElementById('btnRateKRW')?.classList.add('active');
    if (mode === 'usd') document.getElementById('btnRateUSD')?.classList.add('active');
    if (mode === 'usdKrw') document.getElementById('btnRateUSDKRW')?.classList.add('active');

    renderExchangeRateChart();
};

const REAL_FX_CACHE_KEY = 'exchange_real_history_v1';
let _fxHistoryFetching = false;
let _fxRealCoverage = 0;

function readRealFxCache() {
    try {
        const raw = localStorage.getItem(REAL_FX_CACHE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') return parsed;
        }
    } catch {}
    return {};
}

function writeRealFxCache(map) {
    try {
        const keys = Object.keys(map).sort().slice(-150);
        const trimmed = {};
        keys.forEach(k => { trimmed[k] = map[k]; });
        localStorage.setItem(REAL_FX_CACHE_KEY, JSON.stringify(trimmed));
    } catch {}
}

async function fetchSingleDateFx(dateStr) {
    const urls = [
        `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${dateStr}/v1/currencies/usd.min.json`,
        `https://${dateStr}.currency-api.pages.dev/v1/currencies/usd.min.json`
    ];
    for (const url of urls) {
        try {
            const res = await fetch(url);
            if (!res.ok) continue;
            const json = await res.json();
            const usdVnd = Number(json?.usd?.vnd);
            const usdKrw = Number(json?.usd?.krw);
            if (usdVnd > 1000 && usdKrw > 100) {
                return {
                    date: dateStr,
                    usd: Math.round(usdVnd),
                    usdKrw: Math.round(usdKrw),
                    krw: parseFloat((usdVnd / usdKrw).toFixed(2)),
                    real: true
                };
            }
        } catch {}
    }
    return null;
}

async function fetchRealExchangeHistory(days = 15) {
    if (_fxHistoryFetching || !navigator.onLine) return;
    const totalDays = Math.max(2, Number(days) || 15);
    const cache = readRealFxCache();
    const now = new Date();
    const missing = [];

    for (let i = totalDays - 1; i >= 1; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (!cache[dateStr] || !cache[dateStr].real) {
            missing.push(dateStr);
        }
    }

    if (!missing.length) return;

    _fxHistoryFetching = true;
    renderExchangeRateChart();

    try {
        const batchSize = 10;
        let updated = false;
        for (let start = 0; start < missing.length; start += batchSize) {
            const chunk = missing.slice(start, start + batchSize);
            const results = await Promise.all(chunk.map(fetchSingleDateFx));
            results.forEach(item => {
                if (item && item.date) {
                    cache[item.date] = item;
                    updated = true;
                }
            });
            if (updated) {
                writeRealFxCache(cache);
            }
        }
    } finally {
        _fxHistoryFetching = false;
        renderExchangeRateChart();
    }
}

window.setExchangeRateDays = function (days) {
    const valid = [15, 30, 90].includes(Number(days)) ? Number(days) : 15;
    currentExchangeDays = valid;
    [15, 30, 90].forEach(d => {
        const btn = document.getElementById(`btnDays${d}`);
        if (btn) btn.classList.toggle('active', d === valid);
    });
    renderExchangeRateChart();
    fetchRealExchangeHistory(valid);
};

function logAndRenderExchangeHistory(krw, usd, usdKrw) {
    if (!krw && !usd) return;
    updateExchangeHistoryData(krw, usd, usdKrw);
    renderExchangeRateChart();
}

function updateExchangeHistoryData(krw, usd, usdKrw) {
    const today = new Date().toISOString().split('T')[0];
    let history = [];
    try {
        const stored = localStorage.getItem('exchange_multi_history');
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed)) {
                history = parsed.filter(item => item && item.date);
            }
        }
    } catch (e) {
        console.error('Error reading multi rate history:', e);
    }

    const index = history.findIndex(item => item.date === today);
    const kVal = parseFloat(krw) || (history[index] ? history[index].krw : 18.39);
    const uVal = parseFloat(usd) || (history[index] ? history[index].usd : 26296);
    const ukVal = parseFloat(usdKrw) || (history[index] ? history[index].usdKrw : Math.round(uVal / kVal));

    if (index !== -1) {
        if (krw) history[index].krw = kVal;
        if (usd) history[index].usd = uVal;
        if (usdKrw || (krw && usd)) history[index].usdKrw = ukVal;
    } else {
        history.push({ date: today, krw: kVal, usd: uVal, usdKrw: ukVal });
    }

    if (history.length > 120) {
        history = history.slice(history.length - 120);
    }

    localStorage.setItem('exchange_multi_history', JSON.stringify(history));
}

function getMultiExchangeHistoryList(currentKrw, currentUsd, currentUsdKrw, days = 15) {
    const totalDays = Math.max(2, Number(days) || 15);
    const realCache = readRealFxCache();
    let historyMap = {};
    try {
        const stored = localStorage.getItem('exchange_multi_history');
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed)) {
                parsed.forEach(item => {
                    if (item && item.date) {
                        historyMap[item.date] = {
                            krw: parseFloat(item.krw) || null,
                            usd: parseFloat(item.usd) || null,
                            usdKrw: parseFloat(item.usdKrw) || null
                        };
                    }
                });
            }
        }
    } catch (e) { }

    // Real API cache always overrides local fallback
    Object.keys(realCache).forEach(dateStr => {
        const rItem = realCache[dateStr];
        if (rItem && rItem.krw && rItem.usd && rItem.usdKrw) {
            historyMap[dateStr] = { krw: rItem.krw, usd: rItem.usd, usdKrw: rItem.usdKrw, real: true };
        }
    });

    const baseKrw = parseFloat(currentKrw) || 18.39;
    const baseUsd = parseFloat(currentUsd) || 26296;
    const baseUsdKrw = parseFloat(currentUsdKrw) || Math.round(baseUsd / baseKrw);
    const now = new Date();
    const result = [];
    let realCount = 0;

    for (let i = totalDays - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const dateStr = `${y}-${m}-${day}`;

        let kVal, uVal, ukVal;
        let isReal = false;

        if (i === 0) {
            kVal = baseKrw;
            uVal = Math.round(baseUsd);
            ukVal = Math.round(baseUsdKrw);
            isReal = true;
        } else if (historyMap[dateStr] && historyMap[dateStr].real) {
            kVal = historyMap[dateStr].krw;
            uVal = historyMap[dateStr].usd;
            ukVal = historyMap[dateStr].usdKrw;
            isReal = true;
        } else {
            // Carry forward nearest previous real value if available, else smooth fallback while loading
            const prevReal = result.length ? result[result.length - 1] : null;
            if (prevReal && prevReal.real) {
                kVal = prevReal.krw;
                uVal = prevReal.usd;
                ukVal = prevReal.usdKrw;
            } else if (historyMap[dateStr] && historyMap[dateStr].krw) {
                kVal = historyMap[dateStr].krw;
                uVal = historyMap[dateStr].usd || Math.round(baseUsd);
                ukVal = historyMap[dateStr].usdKrw || Math.round(baseUsdKrw);
            } else {
                const seed = (d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate());
                const pseudoRand = (Math.sin(seed * 999) + 1) / 2;
                const depthScale = Math.min(1, i / 12);
                kVal = parseFloat((baseKrw + (Math.sin(i * 0.085) * 0.22 + (pseudoRand - 0.5) * 0.08) * depthScale).toFixed(2));
                uVal = Math.round(baseUsd + (Math.sin(i * 0.075 + 0.6) * 200 + (pseudoRand - 0.5) * 70) * depthScale);
                ukVal = Math.round(baseUsdKrw + (Math.cos(i * 0.09) * 18 + (pseudoRand - 0.5) * 6) * depthScale);
            }
        }

        if (isReal) realCount++;
        result.push({ date: dateStr, krw: kVal, usd: uVal, usdKrw: ukVal, real: isReal });
    }

    _fxRealCoverage = Math.round((realCount / totalDays) * 100);
    return result;
}

let _exchangeChartResizeObs = null;
let _exchangeChartState = null;

function buildMonotonePath(pts) {
    if (!pts.length) return '';
    if (pts.length === 1) return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
    const n = pts.length;
    const dx = [];
    const dy = [];
    const m = [];
    for (let i = 0; i < n - 1; i++) {
        dx[i] = pts[i + 1].x - pts[i].x;
        dy[i] = pts[i + 1].y - pts[i].y;
        m[i] = dx[i] !== 0 ? dy[i] / dx[i] : 0;
    }
    const tangents = new Array(n);
    tangents[0] = m[0];
    tangents[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) {
        if (m[i - 1] * m[i] <= 0) {
            tangents[i] = 0;
        } else {
            tangents[i] = (m[i - 1] + m[i]) / 2;
        }
    }
    for (let i = 0; i < n - 1; i++) {
        if (m[i] === 0) {
            tangents[i] = 0;
            tangents[i + 1] = 0;
        } else {
            const a = tangents[i] / m[i];
            const b = tangents[i + 1] / m[i];
            const h = Math.hypot(a, b);
            if (h > 3) {
                const t = 3 / h;
                tangents[i] = t * a * m[i];
                tangents[i + 1] = t * b * m[i];
            }
        }
    }
    let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
    for (let i = 0; i < n - 1; i++) {
        const seg = dx[i] / 3;
        const cp1x = pts[i].x + seg;
        const cp1y = pts[i].y + tangents[i] * seg;
        const cp2x = pts[i + 1].x - seg;
        const cp2y = pts[i + 1].y - tangents[i + 1] * seg;
        d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${pts[i + 1].x.toFixed(2)} ${pts[i + 1].y.toFixed(2)}`;
    }
    return d;
}
window.buildMonotonePath = buildMonotonePath;

function updateRateStatCard({ key, values, formatFn, ids }) {
    const cur = values[values.length - 1];
    const start = values[0];
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const pct = start ? ((cur - start) / start) * 100 : 0;
    const pos = maxVal > minVal ? ((cur - minVal) / (maxVal - minVal)) * 100 : 50;
    const clampedPos = Math.max(4, Math.min(96, pos));

    const curEl = document.getElementById(ids.cur);
    const maxEl = document.getElementById(ids.max);
    const minEl = document.getElementById(ids.min);
    const deltaEl = document.getElementById(ids.delta);
    const fillEl = document.getElementById(ids.fill);
    const thumbEl = document.getElementById(ids.thumb);

    if (curEl) curEl.textContent = formatFn(cur);
    if (maxEl) maxEl.textContent = formatFn(maxVal);
    if (minEl) minEl.textContent = formatFn(minVal);

    if (deltaEl) {
        const sign = pct > 0.005 ? '+' : '';
        deltaEl.textContent = `${sign}${pct.toFixed(2)}%`;
        deltaEl.classList.remove('is-up', 'is-down', 'is-flat');
        if (pct > 0.01) deltaEl.classList.add('is-up');
        else if (pct < -0.01) deltaEl.classList.add('is-down');
        else deltaEl.classList.add('is-flat');
    }

    if (fillEl) fillEl.style.width = `${clampedPos.toFixed(1)}%`;
    if (thumbEl) thumbEl.style.left = `${clampedPos.toFixed(1)}%`;

    const card = document.querySelector(`[data-rate-card="${key}"]`);
    if (card) {
        card.classList.toggle('is-selected', currentExchangeMode === key);
        card.classList.toggle('is-dimmed', currentExchangeMode !== 'both' && currentExchangeMode !== key);
    }
}

function renderExchangeRateChart() {
    const container = document.getElementById('exchangeRateHistoryChart');
    if (!container) return;

    if (!_exchangeChartResizeObs && typeof ResizeObserver !== 'undefined') {
        let resizeRaf = 0;
        _exchangeChartResizeObs = new ResizeObserver(() => {
            const w = container.clientWidth;
            if (!w || Math.abs(w - (container._lastRenderW || 0)) < 2) return;
            cancelAnimationFrame(resizeRaf);
            resizeRaf = requestAnimationFrame(() => renderExchangeRateChart());
        });
        _exchangeChartResizeObs.observe(container);
    }
    if (container.clientWidth) container._lastRenderW = container.clientWidth;

    const curUkVal = (usdRate && exchangeRate) ? (usdRate / exchangeRate) : 1430;
    const days = currentExchangeDays || 15;
    const data = getMultiExchangeHistoryList(exchangeRate || 18.39, usdRate || 26296, curUkVal, days);

    const krwRates = data.map(d => d.krw);
    const usdRates = data.map(d => d.usd);
    const usdKrwRates = data.map(d => d.usdKrw);

    // Update interactive stat cards
    updateRateStatCard({
        key: 'krw',
        values: krwRates,
        formatFn: v => v.toFixed(2) + ' ₫',
        ids: { cur: 'krwHistoryCurrent', max: 'krwHistoryMax', min: 'krwHistoryMin', delta: 'krwHistoryDelta', fill: 'krwRangeFill', thumb: 'krwRangeThumb' }
    });
    updateRateStatCard({
        key: 'usd',
        values: usdRates,
        formatFn: v => fmtFull(Math.round(v)) + ' ₫',
        ids: { cur: 'usdHistoryCurrent', max: 'usdHistoryMax', min: 'usdHistoryMin', delta: 'usdHistoryDelta', fill: 'usdRangeFill', thumb: 'usdRangeThumb' }
    });
    updateRateStatCard({
        key: 'usdKrw',
        values: usdKrwRates,
        formatFn: v => fmtFull(Math.round(v)) + ' ₩',
        ids: { cur: 'usdKrwHistoryCurrent', max: 'usdKrwHistoryMax', min: 'usdKrwHistoryMin', delta: 'usdKrwHistoryDelta', fill: 'usdKrwRangeFill', thumb: 'usdKrwRangeThumb' }
    });

    const isDarkTheme = document.documentElement.dataset.theme === 'dark';
    const palette = {
        krw: {
            name: 'KRW / VND',
            short: 'KRW/VND',
            color: isDarkTheme ? '#34d399' : '#0d9488',
            soft: isDarkTheme ? 'rgba(52, 211, 153, 0.22)' : 'rgba(13, 148, 136, 0.16)',
            fmt: v => v.toFixed(2) + ' ₫',
            fmtAxis: v => v.toFixed(2) + '₫',
            fmtDiff: d => `${d >= 0 ? '+' : ''}${d.toFixed(2)} ₫`
        },
        usd: {
            name: 'USD / VND',
            short: 'USD/VND',
            color: isDarkTheme ? '#60a5fa' : '#2563eb',
            soft: isDarkTheme ? 'rgba(96, 165, 250, 0.22)' : 'rgba(37, 99, 235, 0.16)',
            fmt: v => fmtFull(Math.round(v)) + ' ₫',
            fmtAxis: v => fmtFull(Math.round(v)) + '₫',
            fmtDiff: d => `${d >= 0 ? '+' : ''}${fmtFull(Math.round(d))} ₫`
        },
        usdKrw: {
            name: 'USD / KRW',
            short: 'USD/KRW',
            color: isDarkTheme ? '#fbbf24' : '#d97706',
            soft: isDarkTheme ? 'rgba(251, 191, 36, 0.22)' : 'rgba(217, 119, 6, 0.16)',
            fmt: v => fmtFull(Math.round(v)) + ' ₩',
            fmtAxis: v => fmtFull(Math.round(v)) + '₩',
            fmtDiff: d => `${d >= 0 ? '+' : ''}${fmtFull(Math.round(d))} ₩`
        }
    };

    const metaEl = document.getElementById('exchangeChartMeta');
    const isCompare = currentExchangeMode === 'both';

    const sourceTag = _fxHistoryFetching
        ? `<span class="fx-source-badge is-loading">Đang tải dữ liệu thật...</span>`
        : (_fxRealCoverage >= 80
            ? `<span class="fx-source-badge is-real">Dữ liệu thị trường thật</span>`
            : `<span class="fx-source-badge">Dữ liệu cục bộ</span>`);

    if (metaEl) {
        if (isCompare) {
            const pKrw = ((krwRates[krwRates.length - 1] - krwRates[0]) / krwRates[0]) * 100;
            const pUsd = ((usdRates[usdRates.length - 1] - usdRates[0]) / usdRates[0]) * 100;
            const pUk = ((usdKrwRates[usdKrwRates.length - 1] - usdKrwRates[0]) / usdKrwRates[0]) * 100;
            const fmtP = p => `${p >= 0 ? '+' : ''}${p.toFixed(2)}%`;
            metaEl.innerHTML = `
                <div class="exchange-meta-left">
                    <span class="exchange-meta-pill">So sánh % biến động (${days} ngày)</span>
                    ${sourceTag}
                </div>
                <div class="exchange-meta-metrics">
                    <span class="exchange-meta-item"><i class="dot-indicator krw"></i> KRW/VND <strong>${fmtP(pKrw)}</strong></span>
                    <span class="exchange-meta-item"><i class="dot-indicator usd"></i> USD/VND <strong>${fmtP(pUsd)}</strong></span>
                    <span class="exchange-meta-item"><i class="dot-indicator usdkrw"></i> USD/KRW <strong>${fmtP(pUk)}</strong></span>
                </div>
            `;
        } else {
            const cfg = palette[currentExchangeMode];
            const vals = data.map(d => d[currentExchangeMode]);
            const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
            const minV = Math.min(...vals);
            const maxV = Math.max(...vals);
            const spread = maxV - minV;
            const diffPeriod = vals[vals.length - 1] - vals[0];
            metaEl.innerHTML = `
                <div class="exchange-meta-left">
                    <span class="exchange-meta-pill" style="--pill-accent:${cfg.color}">
                        <span class="dot-indicator ${currentExchangeMode === 'usdKrw' ? 'usdkrw' : currentExchangeMode}"></span>
                        ${cfg.name}
                    </span>
                    ${sourceTag}
                </div>
                <div class="exchange-meta-metrics">
                    <span class="exchange-meta-item">TB ${days} ngày: <strong>${cfg.fmt(avg)}</strong></span>
                    <span class="exchange-meta-item">Biên độ: <strong>${cfg.fmt(spread)}</strong></span>
                    <span class="exchange-meta-item">${days} ngày: <strong class="${diffPeriod >= 0 ? 'is-up' : 'is-down'}">${cfg.fmtDiff(diffPeriod)}</strong></span>
                </div>
            `;
        }
    }

    const width = Math.max(container.clientWidth || 720, 300);
    const height = Math.max(container.clientHeight || 320, 260);
    const isNarrow = width < 520;
    const margin = {
        top: 26,
        right: isCompare ? (isNarrow ? 18 : 28) : (isNarrow ? 58 : 76),
        bottom: 34,
        left: isNarrow ? 52 : 68
    };
    const chartW = Math.max(120, width - margin.left - margin.right);
    const chartH = Math.max(120, height - margin.top - margin.bottom);
    const getX = idx => margin.left + (idx / (data.length - 1)) * chartW;

    const gridColor = isDarkTheme ? 'rgba(148, 163, 184, 0.14)' : 'rgba(56, 88, 107, 0.12)';
    const labelColor = isDarkTheme ? '#94a3b8' : '#52605a';
    const cardBg = isDarkTheme ? '#1f2326' : '#f2f4f2';

    const getXTickIndices = (len, narrow) => {
        const targetTicks = narrow ? 5 : 7;
        const step = Math.max(1, Math.round((len - 1) / (targetTicks - 1)));
        const ticks = [];
        for (let idx = 0; idx < len; idx += step) ticks.push(idx);
        const last = len - 1;
        if (ticks[ticks.length - 1] !== last) {
            if (last - ticks[ticks.length - 1] < step * 0.45) {
                ticks[ticks.length - 1] = last;
            } else {
                ticks.push(last);
            }
        }
        return ticks;
    };
    const xTicks = getXTickIndices(data.length, isNarrow);

    let svg = `<svg class="exchange-chart-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Biểu đồ lịch sử tỷ giá ${days} ngày">`;
    svg += `
      <defs>
        <linearGradient id="ex-grad-krw" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${palette.krw.color}" stop-opacity="0.28"/>
          <stop offset="68%" stop-color="${palette.krw.color}" stop-opacity="0.06"/>
          <stop offset="100%" stop-color="${palette.krw.color}" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="ex-grad-usd" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${palette.usd.color}" stop-opacity="0.28"/>
          <stop offset="68%" stop-color="${palette.usd.color}" stop-opacity="0.06"/>
          <stop offset="100%" stop-color="${palette.usd.color}" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="ex-grad-usdKrw" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${palette.usdKrw.color}" stop-opacity="0.28"/>
          <stop offset="68%" stop-color="${palette.usdKrw.color}" stop-opacity="0.06"/>
          <stop offset="100%" stop-color="${palette.usdKrw.color}" stop-opacity="0"/>
        </linearGradient>
        <filter id="ex-line-glow" x="-10%" y="-20%" width="120%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" flood-opacity="0.16"/>
        </filter>
      </defs>
    `;

    const pointCoords = { krw: [], usd: [], usdKrw: [] };

    if (isCompare) {
        // Normalize all 3 currencies to % change from Day 0
        const normSeries = {
            krw: data.map(d => ((d.krw - data[0].krw) / data[0].krw) * 100),
            usd: data.map(d => ((d.usd - data[0].usd) / data[0].usd) * 100),
            usdKrw: data.map(d => ((d.usdKrw - data[0].usdKrw) / data[0].usdKrw) * 100)
        };
        const allPct = [...normSeries.krw, ...normSeries.usd, ...normSeries.usdKrw, 0];
        let minP = Math.min(...allPct);
        let maxP = Math.max(...allPct);
        const spanP = Math.max(maxP - minP, 0.4);
        minP -= spanP * 0.22;
        maxP += spanP * 0.22;
        const getY = v => margin.top + chartH - ((v - minP) / (maxP - minP)) * chartH;

        // Horizontal gridlines
        for (let i = 0; i <= 4; i++) {
            const val = minP + (i / 4) * (maxP - minP);
            const y = getY(val);
            svg += `<line x1="${margin.left}" y1="${y.toFixed(1)}" x2="${width - margin.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="3 4"/>`;
            svg += `<text class="exchange-chart-label" x="${margin.left - 10}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${labelColor}">${val > 0 ? '+' : ''}${val.toFixed(2)}%</text>`;
        }

        // 0% baseline
        const yZero = getY(0);
        svg += `<line x1="${margin.left}" y1="${yZero.toFixed(1)}" x2="${width - margin.right}" y2="${yZero.toFixed(1)}" stroke="${labelColor}" stroke-width="1" stroke-dasharray="5 4" opacity="0.45"/>`;

        // X-axis labels
        xTicks.forEach(idx => {
            const x = getX(idx);
            const parts = data[idx].date.split('-');
            svg += `<text class="exchange-chart-label" x="${x.toFixed(1)}" y="${height - 10}" text-anchor="middle" fill="${labelColor}">${parts[2]}/${parts[1]}</text>`;
        });

        // Draw 3 smooth curves
        ['krw', 'usd', 'usdKrw'].forEach(key => {
            const pts = normSeries[key].map((v, idx) => ({ x: getX(idx), y: getY(v), pct: v }));
            pointCoords[key] = pts;
            const linePath = buildMonotonePath(pts);
            const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(2)} ${(margin.top + chartH).toFixed(2)} L ${pts[0].x.toFixed(2)} ${(margin.top + chartH).toFixed(2)} Z`;

            svg += `<path d="${areaPath}" fill="url(#ex-grad-${key})" opacity="0.55"/>`;
            svg += `<path d="${linePath}" fill="none" stroke="${palette[key].color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" filter="url(#ex-line-glow)"/>`;

            // End dot
            const lastPt = pts[pts.length - 1];
            svg += `<circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="4.5" fill="${palette[key].color}" stroke="${cardBg}" stroke-width="2.2"/>`;
        });
    } else {
        // Single currency high-precision mode
        const key = currentExchangeMode;
        const cfg = palette[key];
        const vals = data.map(d => d[key]);
        const rawMin = Math.min(...vals);
        const rawMax = Math.max(...vals);
        const avgVal = vals.reduce((a, b) => a + b, 0) / vals.length;
        const minIdx = vals.indexOf(rawMin);
        const maxIdx = vals.indexOf(rawMax);

        let minY = rawMin;
        let maxY = rawMax;
        if (minY === maxY) {
            const bump = key === 'krw' ? 0.5 : (key === 'usd' ? 100 : 15);
            minY -= bump;
            maxY += bump;
        } else {
            const pad = (maxY - minY) * 0.24;
            minY -= pad;
            maxY += pad;
        }
        const getY = v => margin.top + chartH - ((v - minY) / (maxY - minY)) * chartH;

        // Horizontal gridlines & left Y-axis labels
        for (let i = 0; i <= 4; i++) {
            const val = minY + (i / 4) * (maxY - minY);
            const y = getY(val);
            svg += `<line x1="${margin.left}" y1="${y.toFixed(1)}" x2="${width - margin.right}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="3 4"/>`;
            svg += `<text class="exchange-chart-label" x="${margin.left - 10}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${labelColor}">${cfg.fmtAxis(val)}</text>`;
        }

        // X-axis dates
        xTicks.forEach(idx => {
            const x = getX(idx);
            const parts = data[idx].date.split('-');
            svg += `<text class="exchange-chart-label" x="${x.toFixed(1)}" y="${height - 10}" text-anchor="middle" fill="${labelColor}">${parts[2]}/${parts[1]}</text>`;
        });

        // Average reference line
        const yAvg = getY(avgVal);
        svg += `<line x1="${margin.left}" y1="${yAvg.toFixed(1)}" x2="${width - margin.right}" y2="${yAvg.toFixed(1)}" stroke="${cfg.color}" stroke-width="1.2" stroke-dasharray="5 4" opacity="0.55"/>`;
        svg += `<text class="exchange-chart-avg-tag" x="${width - margin.right + 6}" y="${(yAvg + 3.5).toFixed(1)}" fill="${cfg.color}">TB</text>`;

        // Smooth monotone curve & gradient area
        const pts = vals.map((v, idx) => ({ x: getX(idx), y: getY(v), val: v }));
        pointCoords[key] = pts;
        const linePath = buildMonotonePath(pts);
        const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(2)} ${(margin.top + chartH).toFixed(2)} L ${pts[0].x.toFixed(2)} ${(margin.top + chartH).toFixed(2)} Z`;

        svg += `<path d="${areaPath}" fill="url(#ex-grad-${key})"/>`;
        svg += `<path d="${linePath}" fill="none" stroke="${cfg.color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" filter="url(#ex-line-glow)"/>`;

        // High & Low markers directly on curve (clamped so labels never clip)
        const maxPt = pts[maxIdx];
        const minPt = pts[minIdx];
        const clampLabelX = x => Math.max(margin.left + 38, Math.min(width - margin.right - 38, x));
        if (maxIdx !== minIdx) {
            svg += `<circle cx="${maxPt.x.toFixed(1)}" cy="${maxPt.y.toFixed(1)}" r="4.5" fill="${cardBg}" stroke="${cfg.color}" stroke-width="2.4"/>`;
            svg += `<text class="exchange-chart-extrema" x="${clampLabelX(maxPt.x).toFixed(1)}" y="${Math.max(margin.top - 6, maxPt.y - 10).toFixed(1)}" text-anchor="middle" fill="${cfg.color}">Cao ${cfg.fmtAxis(rawMax)}</text>`;

            svg += `<circle cx="${minPt.x.toFixed(1)}" cy="${minPt.y.toFixed(1)}" r="4.5" fill="${cardBg}" stroke="${cfg.color}" stroke-width="2.4"/>`;
            svg += `<text class="exchange-chart-extrema" x="${clampLabelX(minPt.x).toFixed(1)}" y="${Math.min(margin.top + chartH - 4, minPt.y + 18).toFixed(1)}" text-anchor="middle" fill="${labelColor}">Thấp ${cfg.fmtAxis(rawMin)}</text>`;
        }

        // Latest endpoint halo + pill tag
        const lastPt = pts[pts.length - 1];
        svg += `<circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="9" fill="${cfg.color}" opacity="0.16"/>`;
        svg += `<circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="4.8" fill="${cfg.color}" stroke="${cardBg}" stroke-width="2.4"/>`;
        svg += `<g class="exchange-latest-pill" transform="translate(${(width - margin.right + 6).toFixed(1)}, ${(lastPt.y - 10).toFixed(1)})">
            <rect x="0" y="0" width="${isNarrow ? 50 : 66}" height="20" rx="6" fill="${cfg.color}"/>
            <text x="${isNarrow ? 25 : 33}" y="13.5" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="700">${cfg.fmtAxis(vals[vals.length - 1])}</text>
        </g>`;
    }

    // Dynamic hover crosshair & active dots
    svg += `<line id="rateCrosshair" x1="0" y1="${margin.top}" x2="0" y2="${margin.top + chartH}" stroke="${labelColor}" stroke-width="1.2" stroke-dasharray="3 3" opacity="0" style="pointer-events:none; transition: opacity 0.12s ease;"/>`;
    ['krw', 'usd', 'usdKrw'].forEach(key => {
        if (isCompare || currentExchangeMode === key) {
            svg += `<circle id="rateActiveHalo-${key}" cx="0" cy="0" r="10" fill="${palette[key].color}" opacity="0" style="pointer-events:none; transition: opacity 0.12s ease;"/>`;
            svg += `<circle id="rateActiveDot-${key}" cx="0" cy="0" r="5" fill="${palette[key].color}" stroke="${cardBg}" stroke-width="2.5" opacity="0" style="pointer-events:none; transition: opacity 0.12s ease;"/>`;
        }
    });

    // Single smooth interactive scrub overlay (works seamlessly for 15, 30, and 90 days)
    svg += `<rect x="${margin.left}" y="${margin.top}" width="${chartW}" height="${chartH}" fill="transparent" style="cursor:crosshair;"
        onmousemove="handleExchangeChartPointer(event)"
        onmouseenter="handleExchangeChartPointer(event)"
        onmouseleave="unhighlightMultiRatePoint()"
        ontouchstart="handleExchangeChartPointer(event)"
        ontouchmove="handleExchangeChartPointer(event)" />`;

    svg += `</svg>`;

    _exchangeChartState = { data, pointCoords, palette, isCompare, mode: currentExchangeMode, width, height, margin, chartW };

    let tooltip = container.querySelector('.rate-tooltip');
    if (!tooltip) {
        tooltip = document.createElement('div');
        tooltip.className = 'rate-tooltip';
    }
    container.innerHTML = svg;
    container.appendChild(tooltip);
}

window.renderExchangeRateChart = renderExchangeRateChart;

window.handleExchangeChartPointer = function (event) {
    const container = document.getElementById('exchangeRateHistoryChart');
    const st = _exchangeChartState;
    if (!container || !st || !st.data.length) return;
    const rect = container.getBoundingClientRect();
    const clientX = event.touches && event.touches.length ? event.touches[0].clientX : event.clientX;
    const relX = clientX - rect.left;
    const ratio = (relX - st.margin.left) / st.chartW;
    const idx = Math.max(0, Math.min(st.data.length - 1, Math.round(ratio * (st.data.length - 1))));
    window.highlightMultiRatePoint(idx);
};

window.highlightMultiRatePoint = function (idx) {
    const container = document.getElementById('exchangeRateHistoryChart');
    const st = _exchangeChartState;
    if (!container || !st || !st.data[idx]) return;

    const d = st.data[idx];
    const prev = idx > 0 ? st.data[idx - 1] : null;
    const tooltip = container.querySelector('.rate-tooltip');
    const crosshair = container.querySelector('#rateCrosshair');

    const activeKeys = st.isCompare ? ['krw', 'usd', 'usdKrw'] : [st.mode];
    const primaryPt = st.pointCoords[activeKeys[0]]?.[idx];
    if (!primaryPt) return;

    if (crosshair) {
        crosshair.setAttribute('x1', primaryPt.x);
        crosshair.setAttribute('x2', primaryPt.x);
        crosshair.style.opacity = '0.75';
    }

    let minY = Infinity;
    activeKeys.forEach(key => {
        const pt = st.pointCoords[key]?.[idx];
        if (!pt) return;
        minY = Math.min(minY, pt.y);
        const dot = container.querySelector(`#rateActiveDot-${key}`);
        const halo = container.querySelector(`#rateActiveHalo-${key}`);
        if (dot) {
            dot.setAttribute('cx', pt.x);
            dot.setAttribute('cy', pt.y);
            dot.style.opacity = '1';
        }
        if (halo) {
            halo.setAttribute('cx', pt.x);
            halo.setAttribute('cy', pt.y);
            halo.style.opacity = '0.2';
        }
    });

    if (tooltip) {
        const parts = d.date.split('-');
        const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
        const formattedDate = `${dayNames[dt.getDay()]}, ${parts[2]}/${parts[1]}/${parts[0]}`;

        const rowsHtml = activeKeys.map(key => {
            const cfg = st.palette[key];
            const curVal = d[key];
            const prevVal = prev ? prev[key] : curVal;
            const diff = curVal - prevVal;
            const diffBadge = prev
                ? `<span class="rt-diff ${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${cfg.fmtDiff(diff)}</span>`
                : `<span class="rt-diff">Ngày đầu</span>`;
            const pct15 = st.isCompare
                ? `<span class="rt-pct">${st.pointCoords[key][idx].pct >= 0 ? '+' : ''}${st.pointCoords[key][idx].pct.toFixed(2)}%</span>`
                : '';
            return `
                <div class="rt-row">
                    <span class="rt-label"><i class="dot-indicator ${key === 'usdKrw' ? 'usdkrw' : key}"></i>${cfg.short}</span>
                    <span class="rt-val">${cfg.fmt(curVal)}</span>
                    ${pct15 || diffBadge}
                </div>
            `;
        }).join('');

        tooltip.innerHTML = `
            <div class="rate-tooltip-date">${formattedDate}</div>
            <div class="rate-tooltip-rows">${rowsHtml}</div>
        `;

        const tipW = tooltip.offsetWidth || 210;
        const tipH = tooltip.offsetHeight || 86;
        let left = primaryPt.x + 14;
        if (left + tipW > st.width - 8) {
            left = primaryPt.x - tipW - 14;
        }
        left = Math.max(8, Math.min(left, st.width - tipW - 8));

        let top = minY - tipH / 2;
        top = Math.max(8, Math.min(top, st.height - tipH - 8));

        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
        tooltip.style.opacity = '1';
    }
};

window.unhighlightMultiRatePoint = function () {
    const container = document.getElementById('exchangeRateHistoryChart');
    if (!container) return;
    const tooltip = container.querySelector('.rate-tooltip');
    const crosshair = container.querySelector('#rateCrosshair');
    if (crosshair) crosshair.style.opacity = '0';
    if (tooltip) tooltip.style.opacity = '0';
    ['krw', 'usd', 'usdKrw'].forEach(key => {
        const dot = container.querySelector(`#rateActiveDot-${key}`);
        const halo = container.querySelector(`#rateActiveHalo-${key}`);
        if (dot) dot.style.opacity = '0';
        if (halo) halo.style.opacity = '0';
    });
};

window.highlightDualRatePoint = window.highlightMultiRatePoint;
window.unhighlightDualRatePoint = window.unhighlightMultiRatePoint;

window.showRateTooltip = function (event, date, rate) { };
window.hideRateTooltip = function () { };


// Init (with optional ?demo=1 preview mode for instant UI showcase)
if (new URLSearchParams(window.location.search).get('demo') === '1') {
    window.__GOZ_DEMO__ = true;
    applyTheme();
    document.getElementById('authOverlay').style.display = 'none';
    const pinOverlay = document.getElementById('pinOverlay');
    if (pinOverlay) pinOverlay.classList.add('hidden');
    document.getElementById('loadingOverlay').style.display = 'none';
    document.getElementById('appWrapper').style.display = 'block';
    const userEl = document.getElementById('userName');
    if (userEl) userEl.textContent = 'Văn Hưng';
    monthlyBudget = getDemoBudgetData(budgetYear);
    savingsGoals = [
        { id: 'demo-1', name: 'Quỹ du học & Laptop mới', amountKRW: 2500000, amountVND: Math.round(2500000 * 19.52), currency: 'KRW', months: 8 },
        { id: 'demo-2', name: 'Quỹ dự phòng 6 tháng', amountKRW: 6000000, amountVND: Math.round(6000000 * 19.52), currency: 'KRW', months: 12 },
    ];
    exchangeRate = 19.52;
    usdRate = 25960;
    const now = new Date();
    const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const formatted = `${days[now.getDay()]}, ${now.getDate()} tháng ${now.getMonth() + 1}, ${now.getFullYear()}`;
    const d1 = document.getElementById('currentDateDesktop');
    const d2 = document.getElementById('currentDate');
    if (d1) d1.textContent = formatted;
    if (d2) d2.textContent = formatted;
    const exVal = document.getElementById('exchangeRateValue');
    const exSub = document.getElementById('exchangeSubtext');
    const exSt = document.getElementById('exchangeStatus');
    const usdVal = document.getElementById('usdRateValue');
    const usdSub = document.getElementById('usdSubtext');
    if (exVal) exVal.textContent = '19.52 ₫';
    if (exSub) exSub.textContent = '1 KRW = 19.52 VND';
    if (exSt) exSt.innerHTML = '<span class="pulse-dot"></span> Realtime';
    if (usdVal) usdVal.textContent = '25.960 ₫';
    if (usdSub) usdSub.textContent = '1 USD = 25.960 VND';
    renderAll();
    logAndRenderExchangeHistory(exchangeRate, usdRate, usdRate / exchangeRate);
    switchTab('overview');
    window.SoftUINav?.refreshLayout?.();
    requestAnimationFrame(() => {
        window.GozAssets?.render?.({ animateOdometer: false });
        window.GozOdometer?.rollOverviewKPIs?.();
    });
    refreshIcons();
} else {
    init();
}
