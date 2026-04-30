/**
 * app.js — ルーター・メインコントローラー
 */
const App = (() => {
  let _history = [];
  let _currentView = '';
  let _toastTimer = null;

  /* ========================================
     初期化
     ======================================== */
  async function init() {
    showLoading(true);
    try {
      await DB.init();
    } catch (e) {
      showLoading(false);
      document.getElementById('main-content').innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">⚠️</div>
          <h3>データベースエラー</h3>
          <p>IndexedDBを利用できません。プライベートブラウジングを解除してください。</p>
        </div>`;
      return;
    }

    // Service Worker登録
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./service-worker.js').catch(() => {});
    }

    // イベント設定
    _setupNav();
    _setupFab();

    // ルーティング
    window.addEventListener('hashchange', _route);
    _route();

    showLoading(false);
  }

  /* ========================================
     ナビゲーション
     ======================================== */
  function _setupNav() {
    document.querySelectorAll('.nav-item').forEach(el => {
      el.addEventListener('click', e => {
        e.preventDefault();
        const view = el.dataset.view;
        navigate(view);
      });
    });

    document.getElementById('btn-back').addEventListener('click', goBack);
  }

  function _setupFab() {
    const fabBtn = document.getElementById('fab-btn');
    const fabMenu = document.getElementById('fab-menu');
    const fabBackdrop = fabMenu.querySelector('.fab-backdrop');

    fabBtn.addEventListener('click', () => {
      const isOpen = !fabMenu.classList.contains('hidden');
      if (isOpen) hideAddMenu(); else showAddMenu();
    });

    fabBackdrop.addEventListener('click', hideAddMenu);

    document.getElementById('fab-expense').addEventListener('click', () => {
      hideAddMenu();
      navigate('expense');
    });
    document.getElementById('fab-income').addEventListener('click', () => {
      hideAddMenu();
      navigate('income');
    });
  }

  function navigate(view, params = {}) {
    let hash = '#' + view;
    if (params.id) hash += '?id=' + params.id;
    window.location.hash = hash;
  }

  function goBack() {
    if (_history.length > 1) {
      _history.pop();
      const prev = _history[_history.length - 1];
      window.location.hash = '#' + prev;
    } else {
      navigate('home');
    }
  }

  function showAddMenu() {
    document.getElementById('fab-menu').classList.remove('hidden');
    document.getElementById('fab-btn').classList.add('open');
  }

  function hideAddMenu() {
    document.getElementById('fab-menu').classList.add('hidden');
    document.getElementById('fab-btn').classList.remove('open');
  }

  /* ========================================
     ルーター
     ======================================== */
  async function _route() {
    hideAddMenu();
    const raw = window.location.hash.replace('#', '') || 'home';
    const [view, queryStr] = raw.split('?');
    const params = {};
    if (queryStr) {
      queryStr.split('&').forEach(p => {
        const [k, v] = p.split('=');
        params[k] = decodeURIComponent(v || '');
      });
    }

    _currentView = view;
    if (!_history.length || _history[_history.length - 1] !== view) {
      _history.push(view);
      if (_history.length > 20) _history.shift();
    }

    _updateNav(view);
    _updateHeader(view, params);

    showLoading(true);
    const main = document.getElementById('main-content');
    try {
      switch (view) {
        case 'home':      main.innerHTML = await _renderHome(); break;
        case 'expense':   main.innerHTML = await Transaction.renderForm('expense', params.id); break;
        case 'income':    main.innerHTML = await Transaction.renderForm('income', params.id); break;
        case 'list':      main.innerHTML = await Transaction.renderList(); break;
        case 'detail':    main.innerHTML = await Transaction.renderDetail(params.id); break;
        case 'analysis':  main.innerHTML = await Analysis.render(); break;
        case 'export':    main.innerHTML = await PDF.renderExportView(); break;
        case 'settings':  main.innerHTML = await Settings.render(); break;
        case 'settings-categories':  main.innerHTML = await Settings.renderCategories(); break;
        case 'settings-payments':    main.innerHTML = await Settings.renderPaymentMethods(); break;
        default:          main.innerHTML = await _renderHome();
      }
      // フォームイベント・グラフ初期化はレンダー後に各モジュールが担当
      _afterRender(view, params);
    } catch (e) {
      console.error(e);
      main.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><h3>表示エラー</h3><p>${e.message}</p></div>`;
    }
    showLoading(false);
  }

  function _afterRender(view, params) {
    switch (view) {
      case 'expense': Transaction.bindFormEvents('expense', params.id); break;
      case 'income':  Transaction.bindFormEvents('income', params.id); break;
      case 'list':    Transaction.bindListEvents(); break;
      case 'detail':  Transaction.bindDetailEvents(params.id); break;
      case 'analysis': Analysis.bindEvents(); break;
      case 'export':  PDF.bindEvents(); break;
      case 'settings': Settings.bindEvents(); break;
      case 'settings-categories': Settings.bindCategoryEvents(); break;
      case 'settings-payments':   Settings.bindPaymentEvents(); break;
    }
  }

  function _updateNav(view) {
    const topViews = ['home', 'list', 'analysis', 'settings'];
    document.querySelectorAll('.nav-item').forEach(el => {
      el.classList.toggle('active', el.dataset.view === view);
    });
    // ボトムナビ表示制御（非トップレベル画面では隠さない — スクロール時の邪魔を防ぐため常時表示）
  }

  function _updateHeader(view, params) {
    const titles = {
      home: '幸せ家計簿',
      expense: params.id ? '支出を編集' : '支出を記録',
      income:  params.id ? '収入を編集' : '収入を記録',
      list:    '収支一覧',
      detail:  '詳細',
      analysis: '幸せ分析',
      export:  'PDF出力',
      settings: '設定',
      'settings-categories': 'カテゴリ管理',
      'settings-payments':   '支払い方法管理',
    };
    document.getElementById('page-title').textContent = titles[view] || '幸せ家計簿';

    const topViews = ['home', 'list', 'analysis', 'settings'];
    const backBtn = document.getElementById('btn-back');
    backBtn.classList.toggle('hidden', topViews.includes(view));

    const actions = document.getElementById('header-actions');
    if (view === 'list') {
      actions.innerHTML = `
        <button class="btn-icon" id="btn-export-header" aria-label="PDF出力">
          <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <polyline points="14 2 14 8 20 8"/>
            <line x1="12" y1="18" x2="12" y2="12"/>
            <polyline points="9 15 12 12 15 15"/>
          </svg>
        </button>`;
      document.getElementById('btn-export-header')?.addEventListener('click', () => navigate('export'));
    } else {
      actions.innerHTML = '';
    }
  }

  /* ========================================
     ホーム画面レンダー
     ======================================== */
  async function _renderHome() {
    const today = new Date();
    const ym = _getStoredMonth() || _fmtYM(today);
    const [year, month] = ym.split('-').map(Number);
    const label = `${year}年${month}月`;

    const txs = await DB.getTransactionsByMonth(ym);
    const categories = await DB.getAll('categories');
    const catMap = Object.fromEntries(categories.map(c => [c.id, c]));

    const income = txs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expenses = txs.filter(t => t.type === 'expense');
    const expenseTotal = expenses.reduce((s, t) => s + t.amount, 0);
    const balance = income - expenseTotal;
    const withHappiness = expenses.filter(t => t.happinessActual != null);
    const avgHappiness = withHappiness.length
      ? (withHappiness.reduce((s, t) => s + t.happinessActual, 0) / withHappiness.length).toFixed(1)
      : null;

    const recent = txs.slice(0, 8);

    return `
      <div class="month-nav">
        <button class="month-nav-btn" id="home-prev-month" aria-label="前月">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
        <h2>${label}</h2>
        <button class="month-nav-btn" id="home-next-month" aria-label="翌月">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M9 18l6-6-6-6"/></svg>
        </button>
      </div>

      <div class="summary-grid">
        <button class="summary-card summary-card--btn" onclick="App.navigate('income')" aria-label="収入を記録">
          <div class="summary-card-header">
            <div class="label">収入</div>
            <span class="summary-card-add income">＋ 記録</span>
          </div>
          <div class="value income">+¥${_fmt(income)}</div>
        </button>
        <button class="summary-card summary-card--btn" onclick="App.navigate('expense')" aria-label="支出を記録">
          <div class="summary-card-header">
            <div class="label">支出</div>
            <span class="summary-card-add expense">＋ 記録</span>
          </div>
          <div class="value expense">-¥${_fmt(expenseTotal)}</div>
        </button>
        <div class="summary-card">
          <div class="label">収支</div>
          <div class="value ${balance >= 0 ? 'balance-pos' : 'balance-neg'}">${balance >= 0 ? '+' : ''}¥${_fmt(balance)}</div>
        </div>
        <div class="summary-card">
          <div class="label">平均幸せ度</div>
          ${avgHappiness != null ? `
            <div class="value primary" style="display:flex;align-items:center;gap:6px;">
              ${_happinessEmoji(parseFloat(avgHappiness))} ${avgHappiness}
            </div>
            <div class="happiness-bar-wrap mt-8">
              <div class="happiness-bar" style="width:${(parseFloat(avgHappiness)/10)*100}%;background:${_happinessColor(parseFloat(avgHappiness))};"></div>
            </div>
          ` : `<div class="value" style="color:var(--text-secondary);font-size:14px;">記録なし</div>`}
        </div>
      </div>

      <div class="section-title">最近の記録</div>
      ${recent.length ? `
        <div class="tx-list">
          ${recent.map(t => _txItem(t, catMap)).join('')}
        </div>
        ${txs.length > 8 ? `<div class="text-center mt-16"><button class="btn btn-outline" id="home-view-all">すべて見る</button></div>` : ''}
      ` : `
        <div class="empty-state">
          <div class="empty-icon">📒</div>
          <h3>まだ記録がありません</h3>
          <p>＋ボタンから収支を記録してみましょう</p>
        </div>
      `}`;
  }

  function _txItem(t, catMap) {
    const cat = catMap[t.categoryId];
    const isIncome = t.type === 'income';
    return `
      <div class="tx-item" data-id="${t.id}" onclick="App.navigate('detail',{id:'${t.id}'})">
        <div class="tx-icon ${isIncome ? 'income-icon' : 'expense-icon'}">${cat ? cat.icon : (isIncome ? '💰' : '💸')}</div>
        <div class="tx-body">
          <div class="tx-title">${_esc(t.title)}</div>
          <div class="tx-meta">${t.date}${cat ? ' · ' + cat.name : ''}</div>
        </div>
        <div class="tx-right">
          <div class="tx-amount ${isIncome ? 'income' : 'expense'}">${isIncome ? '+' : '-'}¥${_fmt(t.amount)}</div>
          ${!isIncome && t.happinessActual != null ? `<span class="h-badge sm" style="background:${_happinessColor(t.happinessActual)}">${_happinessEmoji(t.happinessActual)} ${t.happinessActual}</span>` : ''}
        </div>
      </div>`;
  }

  /* ========================================
     ユーティリティ
     ======================================== */
  function _fmt(n) { return Number(n).toLocaleString('ja-JP'); }
  function _esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function _fmtYM(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; }

  function _getStoredMonth() { try { return sessionStorage.getItem('hb_month'); } catch { return null; } }
  function _setStoredMonth(ym) { try { sessionStorage.setItem('hb_month', ym); } catch {} }

  function _happinessColor(v) {
    const colors = ['','#E53935','#E53935','#EF5350','#FF7043','#FFA726','#FFA726','#FFCA28','#66BB6A','#43A047','#2E7D32'];
    return colors[Math.round(v)] || '#BDBDBD';
  }
  function _happinessEmoji(v) {
    const emojis = ['','😞','😞','😔','😕','😐','🙂','😊','😊','😄','🤩'];
    return emojis[Math.round(v)] || '😐';
  }

  /* ========================================
     UI ヘルパー
     ======================================== */
  function showLoading(on) {
    document.getElementById('loading').classList.toggle('hidden', !on);
  }

  function showToast(msg, type = '') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = `toast${type ? ' ' + type : ''}`;
    if (_toastTimer) clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  /* ========================================
     ホーム月ナビイベント（レンダー後にバインド）
     ======================================== */
  function _bindHomeEvents() {
    const prevBtn = document.getElementById('home-prev-month');
    const nextBtn = document.getElementById('home-next-month');
    const allBtn  = document.getElementById('home-view-all');
    if (prevBtn) prevBtn.addEventListener('click', () => _changeHomeMonth(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => _changeHomeMonth(1));
    if (allBtn)  allBtn.addEventListener('click', () => navigate('list'));
  }

  function _changeHomeMonth(delta) {
    const stored = _getStoredMonth() || _fmtYM(new Date());
    const [y, m] = stored.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    _setStoredMonth(_fmtYM(d));
    window.location.hash = '#home';
    _route();
  }

  // _afterRenderにhomeを追加
  const _origAfterRender = _afterRender;

  return {
    init,
    navigate,
    goBack,
    showAddMenu,
    hideAddMenu,
    showToast,
    showLoading,
    // ヘルパー（他モジュールから利用）
    fmt: (n) => Number(n).toLocaleString('ja-JP'),
    esc: (s) => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),
    fmtYM: (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`,
    happinessColor: _happinessColor,
    happinessEmoji: _happinessEmoji,
    getStoredMonth: _getStoredMonth,
    setStoredMonth: _setStoredMonth,
    txItem: _txItem,
    bindHomeEvents: _bindHomeEvents,
  };
})();

// DOM準備完了後に初期化
document.addEventListener('DOMContentLoaded', () => App.init());

// ホーム画面のafterRenderにバインド処理を追加
const _origAfterRender2 = App._afterRender;
// app.jsのafterRender内でhomeケースも処理するため、_routeの_afterRender呼び出しにhomeを追記済み
// →直接bindHomeEventsを_routeのswitch後に呼ぶ
(function patchRoute() {
  const origNavigate = App.navigate;
  // ハッシュチェンジ時にホームならバインド
  window.addEventListener('hashchange', () => {
    const view = (window.location.hash.replace('#', '') || 'home').split('?')[0];
    if (view === 'home') setTimeout(() => App.bindHomeEvents(), 50);
  });
  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      const view = (window.location.hash.replace('#', '') || 'home').split('?')[0];
      if (view === 'home') App.bindHomeEvents();
    }, 300);
  });
})();
