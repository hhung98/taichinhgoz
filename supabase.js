// ===== Supabase Client Module =====
var SUPABASE_URL = 'https://aivypksvvjhgaqzzcndb.supabase.co';
var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFpdnlwa3N2dmpoZ2FxenpjbmRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE4MDY1NjYsImV4cCI6MjA4NzM4MjU2Nn0.2I_OUb0qTMWPLSYdaDEsUaDE_AeDYHqQawvNAEk8xkg';

var supabaseClient;
var currentUser = null;

function initSupabase() {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// ===== Auth Functions =====
async function signUpWithEmail(email, password, fullName) {
    const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } }
    });
    if (error) throw error;
    return data;
}

async function signInWithEmail(email, password) {
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
}

async function signInWithGoogle() {
    const { data, error } = await supabaseClient.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin }
    });
    if (error) throw error;
    return data;
}

async function signOut() {
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
    currentUser = null;
}

async function getSession() {
    const { data: { session }, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    return session;
}

function onAuthStateChange(callback) {
    supabaseClient.auth.onAuthStateChange((event, session) => {
        currentUser = session?.user || null;
        callback(event, session);
    });
}

// ===== Data: Monthly Budgets =====
async function loadBudgets() {
    const { data, error } = await supabaseClient
        .from('monthly_budgets')
        .select('year, month, income, expense')
        .eq('user_id', currentUser.id)
        .order('year', { ascending: true })
        .order('month', { ascending: true });
    if (error) throw error;
    const budgetMap = {};
    data.forEach(row => {
        const key = `${row.year}-${String(row.month + 1).padStart(2, '0')}`;
        budgetMap[key] = { income: Number(row.income), expense: Number(row.expense) };
    });
    return budgetMap;
}

async function saveBudget(year, month, income, expense) {
    const { error } = await supabaseClient
        .from('monthly_budgets')
        .upsert({
            user_id: currentUser.id,
            year,
            month,
            income: income || 0,
            expense: expense || 0,
            updated_at: new Date().toISOString()
        }, {
            onConflict: 'user_id,year,month'
        });
    if (error) throw error;
}

// ===== Data: Savings Goals =====
async function loadGoals() {
    const { data, error } = await supabaseClient
        .from('savings_goals')
        .select('id, name, amount_krw, amount_vnd, currency, target_amount, months_duration, created_at')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: true });
    if (error) throw error;
    return data.map(g => {
        const curr = g.currency === 'VND' ? 'VND' : 'KRW';
        const vndVal = g.amount_vnd !== null && g.amount_vnd !== undefined
            ? Number(g.amount_vnd)
            : (curr === 'VND' && g.target_amount ? Number(g.target_amount) : undefined);
        const krwVal = g.amount_krw !== null && g.amount_krw !== undefined
            ? Number(g.amount_krw)
            : (curr === 'KRW' && g.target_amount ? Number(g.target_amount) : 0);
        return {
            id: g.id,
            name: g.name,
            currency: curr,
            amountKRW: krwVal,
            amountVND: vndVal,
            hasDbCurrency: Boolean(g.currency),
            months: g.months_duration ? Number(g.months_duration) : 0,
            createdAt: g.created_at
        };
    });
}

async function saveGoal(name, amountKRW, months, currency = 'KRW', amountVND = null) {
    const monthsVal = (months && Number(months) > 0) ? Number(months) : 0;
    const curr = currency === 'VND' ? 'VND' : 'KRW';
    const targetAmt = curr === 'VND' ? Number(amountVND || 0) : Number(amountKRW || 0);
    const { data, error } = await supabaseClient
        .from('savings_goals')
        .insert({
            user_id: currentUser.id,
            name,
            currency: curr,
            amount_krw: Math.round(Number(amountKRW || 0)),
            amount_vnd: amountVND !== null && amountVND !== undefined ? Math.round(Number(amountVND)) : null,
            target_amount: targetAmt,
            months_duration: monthsVal
        })
        .select('id, name, amount_krw, amount_vnd, currency, target_amount, months_duration, created_at')
        .single();
    if (error) throw error;
    return {
        id: data.id,
        name: data.name,
        currency: data.currency === 'VND' ? 'VND' : 'KRW',
        amountKRW: Number(data.amount_krw || 0),
        amountVND: data.amount_vnd !== null && data.amount_vnd !== undefined ? Number(data.amount_vnd) : amountVND,
        hasDbCurrency: true,
        months: data.months_duration ? Number(data.months_duration) : 0,
        createdAt: data.created_at
    };
}

async function updateGoalCurrencyInDB(goalId, currency, amountKRW, amountVND) {
    if (!currentUser) return;
    const curr = currency === 'VND' ? 'VND' : 'KRW';
    const targetAmt = curr === 'VND' ? Number(amountVND || 0) : Number(amountKRW || 0);
    const { error } = await supabaseClient
        .from('savings_goals')
        .update({
            currency: curr,
            amount_krw: Math.round(Number(amountKRW || 0)),
            amount_vnd: amountVND !== null && amountVND !== undefined ? Math.round(Number(amountVND)) : null,
            target_amount: targetAmt
        })
        .eq('id', goalId)
        .eq('user_id', currentUser.id);
    if (error) throw error;
}

async function deleteGoalFromDB(goalId) {
    const { error } = await supabaseClient
        .from('savings_goals')
        .delete()
        .eq('id', goalId)
        .eq('user_id', currentUser.id);
    if (error) throw error;
}

// ===== Profiles =====
async function getProfile() {
    const { data, error } = await supabaseClient
        .from('profiles')
        .select('full_name, avatar_url')
        .eq('id', currentUser.id)
        .single();
    if (error && error.code !== 'PGRST116') throw error;
    return data;
}

// ===== Data: Portfolio Assets (per-account) =====
function mapAssetTypeFromDB(t) {
    if (t === 'stock_vn') return 'stock';
    return t || 'cash';
}

function mapAssetTypeToDB(t) {
    if (t === 'stock') return 'stock_vn';
    return t || 'cash';
}

async function loadPortfolioAssets() {
    if (!currentUser) return [];
    const { data, error } = await supabaseClient
        .from('portfolio_assets')
        .select('id, type, symbol, name, amount, buy_price, current_price, currency, created_at, updated_at')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(row => ({
        id: row.id,
        type: mapAssetTypeFromDB(row.type),
        symbol: String(row.symbol || '').toUpperCase(),
        name: row.name || row.symbol || '',
        qty: Number(row.amount || 0),
        buyPrice: Number(row.buy_price || 0),
        livePrice: Number(row.current_price || row.buy_price || 0),
        priceCurrency: row.currency || 'VND'
    }));
}

async function savePortfolioAsset(asset) {
    if (!currentUser) throw new Error('Chưa đăng nhập');
    const payload = {
        user_id: currentUser.id,
        type: mapAssetTypeToDB(asset.type),
        symbol: String(asset.symbol || '').toUpperCase(),
        name: asset.name || asset.symbol || '',
        amount: Number(asset.qty || 0),
        buy_price: Number(asset.buyPrice || 0),
        current_price: Number(asset.livePrice || asset.buyPrice || 0),
        currency: asset.priceCurrency || 'VND',
        updated_at: new Date().toISOString()
    };
    const { data, error } = await supabaseClient
        .from('portfolio_assets')
        .insert(payload)
        .select()
        .single();
    if (error) throw error;
    return {
        id: data.id,
        type: mapAssetTypeFromDB(data.type),
        symbol: String(data.symbol || '').toUpperCase(),
        name: data.name || data.symbol || '',
        qty: Number(data.amount || 0),
        buyPrice: Number(data.buy_price || 0),
        livePrice: Number(data.current_price || data.buy_price || 0),
        priceCurrency: data.currency || 'VND'
    };
}

async function updatePortfolioAsset(id, asset) {
    if (!currentUser) throw new Error('Chưa đăng nhập');
    const payload = {
        type: mapAssetTypeToDB(asset.type),
        symbol: String(asset.symbol || '').toUpperCase(),
        name: asset.name || asset.symbol || '',
        amount: Number(asset.qty || 0),
        buy_price: Number(asset.buyPrice || 0),
        current_price: Number(asset.livePrice || asset.buyPrice || 0),
        currency: asset.priceCurrency || 'VND',
        updated_at: new Date().toISOString()
    };
    const { data, error } = await supabaseClient
        .from('portfolio_assets')
        .update(payload)
        .eq('id', id)
        .eq('user_id', currentUser.id)
        .select()
        .single();
    if (error) throw error;
    return {
        id: data.id,
        type: mapAssetTypeFromDB(data.type),
        symbol: String(data.symbol || '').toUpperCase(),
        name: data.name || data.symbol || '',
        qty: Number(data.amount || 0),
        buyPrice: Number(data.buy_price || 0),
        livePrice: Number(data.current_price || data.buy_price || 0),
        priceCurrency: data.currency || 'VND'
    };
}

async function deletePortfolioAsset(id) {
    if (!currentUser) throw new Error('Chưa đăng nhập');
    const { error } = await supabaseClient
        .from('portfolio_assets')
        .delete()
        .eq('id', id)
        .eq('user_id', currentUser.id);
    if (error) throw error;
}

// ===== Data: Net Worth Monthly Snapshots =====
async function loadNetWorthSnapshots() {
    if (!currentUser) return [];
    const { data, error } = await supabaseClient
        .from('net_worth_snapshots')
        .select('month_key, cash_balance_vnd, portfolio_vnd, net_worth_vnd, updated_at')
        .eq('user_id', currentUser.id)
        .order('month_key', { ascending: true });
    if (error) throw error;
    return (data || []).map(row => ({
        monthKey: row.month_key,
        cashBalanceVND: Number(row.cash_balance_vnd || 0),
        portfolioVND: Number(row.portfolio_vnd || 0),
        netWorthVND: Number(row.net_worth_vnd || 0),
        updatedAt: row.updated_at
    }));
}

async function upsertNetWorthSnapshot(monthKey, cashBalanceVND, portfolioVND, netWorthVND) {
    if (!currentUser || !monthKey) return;
    const { error } = await supabaseClient
        .from('net_worth_snapshots')
        .upsert({
            user_id: currentUser.id,
            month_key: monthKey,
            cash_balance_vnd: Math.round(Number(cashBalanceVND || 0)),
            portfolio_vnd: Math.round(Number(portfolioVND || 0)),
            net_worth_vnd: Math.round(Number(netWorthVND || 0)),
            updated_at: new Date().toISOString()
        }, { onConflict: 'user_id,month_key' });
    if (error) throw error;
}

// ===== Global Export =====
window.initSupabase = initSupabase;
window.signUpWithEmail = signUpWithEmail;
window.signInWithEmail = signInWithEmail;
window.signInWithGoogle = signInWithGoogle;
window.signOut = signOut;
window.getSession = getSession;
window.onAuthStateChange = onAuthStateChange;
window.loadBudgets = loadBudgets;
window.saveBudget = saveBudget;
window.loadGoals = loadGoals;
window.saveGoal = saveGoal;
window.updateGoalCurrencyInDB = updateGoalCurrencyInDB;
window.deleteGoalFromDB = deleteGoalFromDB;
window.getProfile = getProfile;
window.loadPortfolioAssets = loadPortfolioAssets;
window.savePortfolioAsset = savePortfolioAsset;
window.updatePortfolioAsset = updatePortfolioAsset;
window.deletePortfolioAsset = deletePortfolioAsset;
window.loadNetWorthSnapshots = loadNetWorthSnapshots;
window.upsertNetWorthSnapshot = upsertNetWorthSnapshot;
