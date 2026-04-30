/**
 * analysis.js — 幸せ分析画面
 */
const Analysis = (() => {

  async function render() {
    const ym = App.getStoredMonth() || App.fmtYM(new Date());
    const [year, month] = ym.split('-').map(Number);

    const txs = await DB.getTransactionsByMonth(ym);
    const categories = await DB.getAll('categories');
    const payments = await DB.getAll('paymentMethods');
    const catMap = Object.fromEntries(categories.map(c => [c.id, c]));
    const payMap = Object.fromEntries(payments.map(p => [p.id, p]));

    const expenses = txs.filter(t => t.type === 'expense');
    const withH = expenses.filter(t => t.happinessActual != null);

    const totalExpense = expenses.reduce((s, t) => s + t.amount, 0);
    const avgH = withH.length ? (withH.reduce((s, t) => s + t.happinessActual, 0) / withH.length) : null;
    const avgHPerYen = withH.length
      ? (withH.reduce((s, t) => s + t.happinessActual / t.amount, 0) / withH.length * 1000)
      : null;

    // 後悔支出（幸せ度 ≤ 4）
    const regrets = withH.filter(t => t.happinessActual <= 4).sort((a, b) => b.amount - a.amount);

    // カテゴリ別集計
    const catStats = {};
    expenses.forEach(t => {
      if (!catStats[t.categoryId]) catStats[t.categoryId] = { total: 0, hSum: 0, hCount: 0 };
      catStats[t.categoryId].total += t.amount;
      if (t.happinessActual != null) { catStats[t.categoryId].hSum += t.happinessActual; catStats[t.categoryId].hCount++; }
    });

    // 支払い方法別集計
    const payStats = {};
    expenses.forEach(t => {
      if (!t.paymentMethodId) return;
      if (!payStats[t.paymentMethodId]) payStats[t.paymentMethodId] = 0;
      payStats[t.paymentMethodId] += t.amount;
    });

    // 幸福単価ランキング（有幸福度支出のみ）
    const ranking = withH.filter(t => t.amount > 0)
      .map(t => ({ ...t, unitScore: t.happinessActual / t.amount * 1000 }))
      .sort((a, b) => b.unitScore - a.unitScore)
      .slice(0, 5);

    // 月次トレンド（直近6ヶ月）
    const trendMonths = _last6Months(year, month);
    const trendData = await Promise.all(trendMonths.map(async ym2 => {
      const t = await DB.getTransactionsByMonth(ym2);
      return {
        ym: ym2,
        expense: t.filter(x => x.type === 'expense').reduce((s, x) => s + x.amount, 0),
        income:  t.filter(x => x.type === 'income').reduce((s, x) => s + x.amount, 0),
      };
    }));

    return `
      <div class="month-nav">
        <button class="month-nav-btn" id="ana-prev" aria-label="前月">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
        <h2>${year}年${month}月</h2>
        <button class="month-nav-btn" id="ana-next" aria-label="翌月">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M9 18l6-6-6-6"/></svg>
        </button>
      </div>

      <!-- サマリー統計 -->
      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-value color-expense">¥${_shortNum(totalExpense)}</div>
          <div class="stat-label">総支出</div>
        </div>
        <div class="stat-card">
          <div class="stat-value color-primary">${avgH != null ? avgH.toFixed(1) : '—'}</div>
          <div class="stat-label">平均幸せ度</div>
        </div>
        <div class="stat-card">
          <div class="stat-value" style="color:#FF7043;">${regrets.length}</div>
          <div class="stat-label">後悔支出数</div>
        </div>
      </div>

      <!-- 月次トレンド -->
      <div class="chart-card">
        <h3>📈 直近6ヶ月の収支推移</h3>
        <div class="chart-wrap" style="height:200px;">
          <canvas id="chart-trend"></canvas>
        </div>
      </div>

      <!-- カテゴリ別支出ドーナツ -->
      ${Object.keys(catStats).length ? `
      <div class="chart-card">
        <h3>🗂 カテゴリ別支出</h3>
        <div class="chart-wrap" style="height:240px;">
          <canvas id="chart-category-donut"></canvas>
        </div>
      </div>` : ''}

      <!-- カテゴリ別幸福度 -->
      ${withH.length ? `
      <div class="chart-card">
        <h3>😊 カテゴリ別平均幸せ度</h3>
        <div class="chart-wrap" style="height:${Math.max(150, Object.keys(catStats).filter(id => catStats[id].hCount > 0).length * 28 + 40)}px;">
          <canvas id="chart-happiness-cat"></canvas>
        </div>
      </div>` : ''}

      <!-- 支払い方法別 -->
      ${Object.keys(payStats).length ? `
      <div class="chart-card">
        <h3>💳 支払い方法別支出</h3>
        <div class="chart-wrap" style="height:200px;">
          <canvas id="chart-payment"></canvas>
        </div>
      </div>` : ''}

      <!-- 散布図（金額 vs 幸福度） -->
      ${withH.length >= 3 ? `
      <div class="chart-card">
        <h3>🎯 金額 vs 幸せ度マップ</h3>
        <p style="font-size:11px;color:var(--text-secondary);margin-bottom:8px;">右上＝高額で高幸福・左下＝低額で低幸福</p>
        <div class="chart-wrap" style="height:220px;">
          <canvas id="chart-scatter"></canvas>
        </div>
      </div>` : ''}

      <!-- 幸福単価ランキング -->
      ${ranking.length ? `
      <div class="chart-card">
        <h3>🏆 幸福単価ランキング TOP5</h3>
        <p style="font-size:11px;color:var(--text-secondary);margin-bottom:10px;">1,000円あたりの幸せポイントが高い支出</p>
        <div class="ranking-list">
          ${ranking.map((t, i) => {
            const cat = catMap[t.categoryId];
            return `<div class="ranking-item">
              <div class="rank-no">${i + 1}</div>
              <span style="font-size:16px;">${cat ? cat.icon : '💸'}</span>
              <div class="rank-title">${App.esc(t.title)}</div>
              <div class="rank-score">${t.unitScore.toFixed(2)} pt/千円</div>
            </div>`;
          }).join('')}
        </div>
      </div>` : ''}

      <!-- 後悔支出 -->
      ${regrets.length ? `
      <div class="chart-card">
        <h3>😔 後悔支出（幸せ度1〜4）</h3>
        <div class="regret-list">
          ${regrets.slice(0, 5).map(t => {
            const cat = catMap[t.categoryId];
            return `<div class="regret-item">
              <span style="font-size:18px;">${cat ? cat.icon : '💸'}</span>
              <div class="ri-title">${App.esc(t.title)}<br><span style="font-size:11px;color:var(--text-secondary);">${t.date}</span></div>
              <span class="h-badge" style="background:${App.happinessColor(t.happinessActual)};flex-shrink:0;">${App.happinessEmoji(t.happinessActual)} ${t.happinessActual}</span>
              <div class="ri-amount">-¥${App.fmt(t.amount)}</div>
            </div>`;
          }).join('')}
        </div>
      </div>` : `
      ${expenses.length > 0 ? `<div class="chart-card" style="border-left:3px solid var(--income);">
        <h3>🎉 後悔支出ゼロ！</h3>
        <p style="font-size:14px;color:var(--text-secondary);">今月は後悔した支出がありません。素晴らしい！</p>
      </div>` : ''}`}

      <!-- 期待差分分析 -->
      ${_renderExpectationAnalysis(withH, catMap)}

      ${expenses.length === 0 ? `
      <div class="empty-state">
        <div class="empty-icon">📊</div>
        <h3>データがありません</h3>
        <p>支出を記録すると分析が表示されます</p>
      </div>` : ''}

      <!-- 心理学的ヒント -->
      <div class="chart-card" style="background:var(--primary-light);">
        <h3>🧠 幸せ消費の科学的ヒント</h3>
        <div style="font-size:13px;line-height:1.8;color:var(--text-secondary);">
          <p>✨ <strong>経験 > 物質</strong>：体験への支出は物への支出より長期的な幸福感が高い傾向があります</p>
          <p style="margin-top:6px;">📅 <strong>期待の管理</strong>：期待値が高すぎると実際の満足度が下がります</p>
          <p style="margin-top:6px;">🔄 <strong>適応効果</strong>：同じ支出を繰り返すと幸福感が下がる傾向（快楽適応）があります</p>
        </div>
      </div>
    `;
  }

  function _renderExpectationAnalysis(withH, catMap) {
    const withBoth = withH.filter(t => t.happinessExpected != null);
    if (!withBoth.length) return '';

    const exceeded = withBoth.filter(t => t.happinessActual > t.happinessExpected);
    const undermet = withBoth.filter(t => t.happinessActual < t.happinessExpected);
    const met      = withBoth.filter(t => t.happinessActual === t.happinessExpected);

    return `
      <div class="chart-card">
        <h3>🎯 期待 vs 実際の分析</h3>
        <div class="stats-row">
          <div class="stat-card"><div class="stat-value color-income">${exceeded.length}</div><div class="stat-label">期待以上</div></div>
          <div class="stat-card"><div class="stat-value" style="color:var(--text-secondary);">${met.length}</div><div class="stat-label">期待通り</div></div>
          <div class="stat-card"><div class="stat-value color-expense">${undermet.length}</div><div class="stat-label">期待以下</div></div>
        </div>
        ${undermet.length ? `
          <div style="margin-top:12px;font-size:12px;color:var(--text-secondary);font-weight:600;margin-bottom:6px;">期待を下回った支出：</div>
          ${undermet.slice(0, 3).map(t => {
            const cat = catMap[t.categoryId];
            const diff = t.happinessActual - t.happinessExpected;
            return `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);">
              <span>${cat ? cat.icon : '💸'}</span>
              <span style="flex:1;font-size:13px;">${App.esc(t.title)}</span>
              <span class="diff-badge negative">${diff} pt</span>
            </div>`;
          }).join('')}
        ` : ''}
      </div>`;
  }

  function bindEvents() {
    document.getElementById('ana-prev')?.addEventListener('click', () => _changeMonth(-1));
    document.getElementById('ana-next')?.addEventListener('click', () => _changeMonth(1));
    _drawCharts();
  }

  async function _drawCharts() {
    const ym = App.getStoredMonth() || App.fmtYM(new Date());
    const [year, month] = ym.split('-').map(Number);

    const txs = await DB.getTransactionsByMonth(ym);
    const categories = await DB.getAll('categories');
    const payments = await DB.getAll('paymentMethods');
    const catMap = Object.fromEntries(categories.map(c => [c.id, c]));
    const payMap = Object.fromEntries(payments.map(p => [p.id, p]));

    const expenses = txs.filter(t => t.type === 'expense');
    const withH = expenses.filter(t => t.happinessActual != null);

    // カテゴリ別集計
    const catStats = {};
    expenses.forEach(t => {
      if (!catStats[t.categoryId]) catStats[t.categoryId] = { total: 0, hSum: 0, hCount: 0 };
      catStats[t.categoryId].total += t.amount;
      if (t.happinessActual != null) { catStats[t.categoryId].hSum += t.happinessActual; catStats[t.categoryId].hCount++; }
    });

    // 支払い方法別
    const payStats = {};
    expenses.forEach(t => {
      if (!t.paymentMethodId) return;
      if (!payStats[t.paymentMethodId]) payStats[t.paymentMethodId] = 0;
      payStats[t.paymentMethodId] += t.amount;
    });

    // カテゴリドーナツ
    if (document.getElementById('chart-category-donut')) {
      const catIds = Object.keys(catStats).filter(id => catStats[id].total > 0);
      ChartUtil.categoryDonut(
        'chart-category-donut',
        catIds.map(id => catMap[id]?.name || id),
        catIds.map(id => catStats[id].total),
        catIds.map(id => catMap[id]?.color || '#BDBDBD')
      );
    }

    // カテゴリ別幸福度
    if (document.getElementById('chart-happiness-cat')) {
      const catIds = Object.keys(catStats).filter(id => catStats[id].hCount > 0)
        .sort((a, b) => (catStats[b].hSum/catStats[b].hCount) - (catStats[a].hSum/catStats[a].hCount));
      ChartUtil.happinessByCategory(
        'chart-happiness-cat',
        catIds.map(id => catMap[id]?.name || id),
        catIds.map(id => catStats[id].hSum / catStats[id].hCount),
        catIds.map(id => App.happinessColor(catStats[id].hSum / catStats[id].hCount))
      );
    }

    // 支払い方法別
    if (document.getElementById('chart-payment')) {
      const payIds = Object.keys(payStats).filter(id => payStats[id] > 0)
        .sort((a, b) => payStats[b] - payStats[a]);
      ChartUtil.paymentBar(
        'chart-payment',
        payIds.map(id => payMap[id]?.name || id),
        payIds.map(id => payStats[id])
      );
    }

    // 散布図
    if (document.getElementById('chart-scatter')) {
      const points = withH.map(t => ({
        x: t.amount,
        y: t.happinessActual,
        h: t.happinessActual,
        label: t.title,
      }));
      ChartUtil.happinessScatter('chart-scatter', points);
    }

    // 月次トレンド
    if (document.getElementById('chart-trend')) {
      const trendMonths = _last6Months(year, month);
      const trendData = await Promise.all(trendMonths.map(async ym2 => {
        const t = await DB.getTransactionsByMonth(ym2);
        return {
          ym: ym2,
          expense: t.filter(x => x.type === 'expense').reduce((s, x) => s + x.amount, 0),
          income:  t.filter(x => x.type === 'income').reduce((s, x) => s + x.amount, 0),
        };
      }));
      ChartUtil.monthlyTrend(
        'chart-trend',
        trendData.map(d => { const [y, m] = d.ym.split('-'); return `${parseInt(m)}月`; }),
        trendData.map(d => d.expense),
        trendData.map(d => d.income)
      );
    }
  }

  function _changeMonth(delta) {
    const ym = App.getStoredMonth() || App.fmtYM(new Date());
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    App.setStoredMonth(App.fmtYM(d));
    App.navigate('analysis');
  }

  function _last6Months(year, month) {
    const result = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(year, month - 1 - i, 1);
      result.push(App.fmtYM(d));
    }
    return result;
  }

  function _shortNum(n) {
    if (n >= 10000) return (n / 10000).toFixed(1) + '万';
    return Number(n).toLocaleString('ja-JP');
  }

  return { render, bindEvents };
})();
