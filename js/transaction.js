/**
 * transaction.js — 収支登録・一覧・詳細
 */
const Transaction = (() => {

  /* ========================================
     フォームレンダー（支出・収入共通）
     ======================================== */
  async function renderForm(type, editId) {
    const categories = await DB.getAll('categories');
    const payments = await DB.getAll('paymentMethods');
    const catOptions = categories.filter(c => c.type === type);
    const isExpense = type === 'expense';

    let data = null;
    if (editId) data = await DB.get('transactions', editId);

    const today = new Date().toISOString().split('T')[0];
    const d = data || {};

    const catSelect = catOptions.map(c =>
      `<option value="${c.id}" ${d.categoryId === c.id ? 'selected' : ''}>${c.icon} ${c.name}</option>`
    ).join('');

    const paySelect = payments.map(p =>
      `<option value="${p.id}" ${d.paymentMethodId === p.id ? 'selected' : ''}>${p.icon} ${p.name}</option>`
    ).join('');

    const hVal = d.happinessActual != null ? d.happinessActual : 7;
    const hExpVal = d.happinessExpected != null ? d.happinessExpected : '';

    return `
      <form id="tx-form" novalidate>
        <div class="form-section">
          <div class="form-section-title">基本情報</div>

          <div class="form-group">
            <label class="form-label" for="f-date">日付<span class="required">*</span></label>
            <input type="date" id="f-date" class="form-control" value="${d.date || today}" required>
          </div>

          <div class="form-group">
            <label class="form-label" for="f-amount">金額<span class="required">*</span></label>
            <div class="amount-input-wrap">
              <span class="amount-prefix">¥</span>
              <input type="number" id="f-amount" class="form-control" placeholder="0"
                     value="${d.amount || ''}" min="1" step="1" inputmode="numeric" required>
            </div>
            <div class="form-error" id="err-amount">金額を入力してください</div>
          </div>

          <div class="form-group">
            <label class="form-label" for="f-title">内容<span class="required">*</span></label>
            <input type="text" id="f-title" class="form-control" placeholder="${isExpense ? '例：ランチ、映画チケット' : '例：給与、副業収入'}"
                   value="${App.esc(d.title || '')}" required>
            <div class="form-error" id="err-title">内容を入力してください</div>
          </div>

          <div class="form-group">
            <label class="form-label" for="f-category">カテゴリ<span class="required">*</span></label>
            <select id="f-category" class="form-control">
              <option value="">選択してください</option>
              ${catSelect}
            </select>
            <div class="form-error" id="err-category">カテゴリを選択してください</div>
          </div>

          ${isExpense ? `
          <div class="form-group">
            <label class="form-label" for="f-payment">支払い方法<span class="required">*</span></label>
            <select id="f-payment" class="form-control">
              <option value="">選択してください</option>
              ${paySelect}
            </select>
            <div class="form-error" id="err-payment">支払い方法を選択してください</div>
          </div>
          ` : ''}
        </div>

        ${isExpense ? `
        <div class="form-section">
          <div class="form-section-title">😊 幸せポイント</div>

          <div class="form-group">
            <label class="form-label" for="f-happiness">実際の幸せポイント<span class="required">*</span>
              <span class="optional">（1〜10）</span>
            </label>
            <div class="happiness-input-wrap">
              <div class="happiness-display">
                <span class="happiness-emoji" id="h-emoji">😊</span>
                <span class="happiness-value-badge" id="h-badge" style="background:#66BB6A">${hVal}</span>
              </div>
              <input type="range" id="f-happiness" class="happiness-slider" min="1" max="10" step="1" value="${hVal}">
              <div class="happiness-ticks">
                <span>1</span><span>2</span><span>3</span><span>4</span><span>5</span>
                <span>6</span><span>7</span><span>8</span><span>9</span><span>10</span>
              </div>
            </div>
            <div class="form-hint" id="h-hint">${_happinessHint(hVal)}</div>
          </div>

          <div class="form-group">
            <label class="form-label" for="f-h-expected">期待していた幸せポイント
              <span class="optional">任意 / 1〜10</span>
            </label>
            <div class="happiness-input-wrap">
              <div class="happiness-display">
                <span class="happiness-emoji" id="he-emoji">${hExpVal ? App.happinessEmoji(hExpVal) : '—'}</span>
                <span class="happiness-value-badge" id="he-badge" style="background:${hExpVal ? App.happinessColor(hExpVal) : '#BDBDBD'}">${hExpVal || '—'}</span>
              </div>
              <input type="range" id="f-h-expected" class="happiness-slider" min="0" max="10" step="1" value="${hExpVal || 0}">
              <div class="happiness-ticks">
                <span>未設定</span><span></span><span></span><span></span><span></span>
                <span></span><span></span><span></span><span></span><span>10</span>
              </div>
            </div>
            <div class="form-hint">支出前にどれくらい期待していましたか？</div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title">その他</div>
          <div class="form-group">
            <label class="form-label" for="f-reward-rate">ポイント還元率（%）
              <span class="optional">任意</span>
            </label>
            <input type="number" id="f-reward-rate" class="form-control" placeholder="1.0"
                   value="${d.rewardRate != null ? d.rewardRate : ''}" min="0" max="100" step="0.1" inputmode="decimal">
            <div class="form-hint" id="reward-hint">${d.rewardRate && d.amount ? `還元ポイント: 約 ${Math.floor(d.amount * d.rewardRate / 100)} pt` : '支払い方法のデフォルト還元率が自動入力されます'}</div>
          </div>
          <div class="form-group">
            <label class="form-label" for="f-comment">コメント<span class="optional">任意</span></label>
            <textarea id="f-comment" class="form-control" placeholder="この支出についての感想・メモ..."
                      rows="3">${App.esc(d.comment || '')}</textarea>
          </div>
        </div>
        ` : `
        <div class="form-group">
          <label class="form-label" for="f-comment">メモ<span class="optional">任意</span></label>
          <textarea id="f-comment" class="form-control" placeholder="メモ..." rows="2">${App.esc(d.comment || '')}</textarea>
        </div>
        `}

        <div class="btn-row">
          <button type="button" class="btn btn-outline" onclick="App.goBack()">キャンセル</button>
          <button type="submit" class="btn ${isExpense ? 'btn-primary' : 'btn-income'}" id="btn-save">
            ${data ? '更新する' : '記録する'}
          </button>
        </div>
        ${data ? `<div class="text-center mt-16"><button type="button" class="btn-text" id="btn-delete-tx" style="color:var(--expense)">この記録を削除</button></div>` : ''}
      </form>`;
  }

  /* ========================================
     フォームイベントバインド
     ======================================== */
  function bindFormEvents(type, editId) {
    const isExpense = type === 'expense';

    // 幸せスライダー
    if (isExpense) {
      const hSlider = document.getElementById('f-happiness');
      const hExpSlider = document.getElementById('f-h-expected');
      const paymentSelect = document.getElementById('f-payment');

      if (hSlider) {
        _updateHappinessUI(parseInt(hSlider.value), 'h-emoji', 'h-badge', 'h-hint');
        hSlider.addEventListener('input', () => {
          _updateHappinessUI(parseInt(hSlider.value), 'h-emoji', 'h-badge', 'h-hint');
          hSlider.style.background = _sliderGradient(parseInt(hSlider.value));
        });
        hSlider.style.background = _sliderGradient(parseInt(hSlider.value));
      }

      if (hExpSlider) {
        hExpSlider.addEventListener('input', () => {
          const v = parseInt(hExpSlider.value);
          if (v === 0) {
            document.getElementById('he-emoji').textContent = '—';
            document.getElementById('he-badge').textContent = '—';
            document.getElementById('he-badge').style.background = '#BDBDBD';
          } else {
            document.getElementById('he-emoji').textContent = App.happinessEmoji(v);
            document.getElementById('he-badge').textContent = v;
            document.getElementById('he-badge').style.background = App.happinessColor(v);
          }
          hExpSlider.style.background = v === 0 ? '#E0E0E0' : _sliderGradient(v);
        });
        const initV = parseInt(hExpSlider.value);
        hExpSlider.style.background = initV === 0 ? '#E0E0E0' : _sliderGradient(initV);
      }

      // 支払い方法変更時に還元率を自動セット
      if (paymentSelect) {
        paymentSelect.addEventListener('change', async () => {
          const pm = await DB.get('paymentMethods', paymentSelect.value);
          if (pm && pm.defaultRewardRate) {
            document.getElementById('f-reward-rate').value = pm.defaultRewardRate;
            _updateRewardHint();
          }
        });
      }

      // 金額・還元率変更時にヒント更新
      document.getElementById('f-amount')?.addEventListener('input', _updateRewardHint);
      document.getElementById('f-reward-rate')?.addEventListener('input', _updateRewardHint);
    }

    // フォーム送信
    document.getElementById('tx-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      if (!_validateForm(isExpense)) return;

      App.showLoading(true);
      try {
        await _saveTransaction(type, editId);
        App.showToast(editId ? '更新しました ✓' : '記録しました ✓', 'success');
        App.navigate('list');
      } catch (err) {
        App.showToast('保存に失敗しました', 'error');
        console.error(err);
      }
      App.showLoading(false);
    });

    // 削除ボタン
    document.getElementById('btn-delete-tx')?.addEventListener('click', async () => {
      if (!confirm('この記録を削除しますか？')) return;
      App.showLoading(true);
      await DB.remove('transactions', editId);
      App.showToast('削除しました', 'success');
      App.showLoading(false);
      App.navigate('list');
    });
  }

  function _updateRewardHint() {
    const amount = parseFloat(document.getElementById('f-amount')?.value) || 0;
    const rate = parseFloat(document.getElementById('f-reward-rate')?.value) || 0;
    const hint = document.getElementById('reward-hint');
    if (hint) {
      hint.textContent = amount && rate
        ? `還元ポイント: 約 ${Math.floor(amount * rate / 100)} pt`
        : '支払い方法のデフォルト還元率が自動入力されます';
    }
  }

  function _validateForm(isExpense) {
    let ok = true;
    const show = (id, el) => {
      const err = document.getElementById(id);
      if (err) err.classList.toggle('show', !el.value);
      if (!el.value) ok = false;
    };
    show('err-amount', document.getElementById('f-amount'));
    show('err-title', document.getElementById('f-title'));
    show('err-category', document.getElementById('f-category'));
    if (isExpense) show('err-payment', document.getElementById('f-payment'));
    return ok;
  }

  async function _saveTransaction(type, editId) {
    const isExpense = type === 'expense';
    const hSlider = document.getElementById('f-happiness');
    const hExpSlider = document.getElementById('f-h-expected');
    const rateInput = document.getElementById('f-reward-rate');
    const hVal = hSlider ? parseInt(hSlider.value) : null;
    const hExpRaw = hExpSlider ? parseInt(hExpSlider.value) : 0;
    const hExpVal = (hExpSlider && hExpRaw > 0) ? hExpRaw : null;
    const rate = rateInput ? parseFloat(rateInput.value) || 0 : 0;
    const amount = parseFloat(document.getElementById('f-amount').value);

    const now = new Date().toISOString();
    const data = {
      id: editId || DB.uuid(),
      type,
      date: document.getElementById('f-date').value,
      amount,
      categoryId: document.getElementById('f-category').value,
      title: document.getElementById('f-title').value.trim(),
      paymentMethodId: isExpense ? document.getElementById('f-payment').value : null,
      happinessActual: isExpense ? hVal : null,
      happinessExpected: isExpense ? hExpVal : null,
      comment: document.getElementById('f-comment').value.trim(),
      rewardRate: isExpense ? rate : 0,
      rewardPoint: isExpense ? Math.floor(amount * rate / 100) : 0,
      createdAt: editId ? ((await DB.get('transactions', editId))?.createdAt || now) : now,
      updatedAt: now,
    };
    await DB.put('transactions', data);
  }

  /* ========================================
     一覧画面
     ======================================== */
  async function renderList() {
    const ym = App.getStoredMonth() || App.fmtYM(new Date());
    const [year, month] = ym.split('-').map(Number);
    const txs = await DB.getTransactionsByMonth(ym);
    const categories = await DB.getAll('categories');
    const payments = await DB.getAll('paymentMethods');
    const catMap = Object.fromEntries(categories.map(c => [c.id, c]));
    const payMap = Object.fromEntries(payments.map(p => [p.id, p]));

    const income = txs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = txs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

    // 日付でグループ化
    const groups = {};
    txs.forEach(t => {
      if (!groups[t.date]) groups[t.date] = [];
      groups[t.date].push(t);
    });

    const groupsHTML = Object.keys(groups).sort((a, b) => b.localeCompare(a)).map(date => {
      const dayTxs = groups[date];
      const dayExpense = dayTxs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
      const dayIncome = dayTxs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
      const d = new Date(date + 'T00:00:00');
      const dow = ['日','月','火','水','木','金','土'][d.getDay()];
      let dayTotal = '';
      if (dayExpense && dayIncome) dayTotal = `<span class="color-expense">-¥${App.fmt(dayExpense)}</span> <span class="color-income">+¥${App.fmt(dayIncome)}</span>`;
      else if (dayExpense) dayTotal = `<span class="color-expense">-¥${App.fmt(dayExpense)}</span>`;
      else if (dayIncome) dayTotal = `<span class="color-income">+¥${App.fmt(dayIncome)}</span>`;

      const items = dayTxs.map(t => {
        const cat = catMap[t.categoryId];
        const pay = payMap[t.paymentMethodId];
        const isIncome = t.type === 'income';
        return `
          <div class="tx-item" onclick="App.navigate('detail',{id:'${t.id}'})">
            <div class="tx-icon ${isIncome ? 'income-icon' : 'expense-icon'}">${cat ? cat.icon : (isIncome ? '💰' : '💸')}</div>
            <div class="tx-body">
              <div class="tx-title">${App.esc(t.title)}</div>
              <div class="tx-meta">${cat ? cat.name : ''}${pay ? ' · ' + pay.name : ''}</div>
            </div>
            <div class="tx-right">
              <div class="tx-amount ${isIncome ? 'income' : 'expense'}">${isIncome ? '+' : '-'}¥${App.fmt(t.amount)}</div>
              ${!isIncome && t.happinessActual != null ? `<span class="h-badge sm" style="background:${App.happinessColor(t.happinessActual)}">${App.happinessEmoji(t.happinessActual)} ${t.happinessActual}</span>` : ''}
            </div>
          </div>`;
      }).join('');

      return `
        <div class="date-group-header">
          <span>${date}（${dow}）</span>
          <span class="day-total fw-bold">${dayTotal}</span>
        </div>
        <div class="tx-list">${items}</div>`;
    }).join('');

    return `
      <div class="month-nav">
        <button class="month-nav-btn" id="list-prev-month" aria-label="前月">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
        <h2>${year}年${month}月</h2>
        <button class="month-nav-btn" id="list-next-month" aria-label="翌月">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M9 18l6-6-6-6"/></svg>
        </button>
      </div>

      <div class="summary-grid" style="margin-bottom:16px;">
        <div class="summary-card"><div class="label">収入合計</div><div class="value income">+¥${App.fmt(income)}</div></div>
        <div class="summary-card"><div class="label">支出合計</div><div class="value expense">-¥${App.fmt(expense)}</div></div>
      </div>

      <div class="list-filter-bar">
        <button class="filter-chip active" data-filter="all">すべて</button>
        <button class="filter-chip" data-filter="expense">支出</button>
        <button class="filter-chip" data-filter="income">収入</button>
      </div>

      ${txs.length ? groupsHTML : `
        <div class="empty-state">
          <div class="empty-icon">📒</div>
          <h3>記録がありません</h3>
          <p>＋ボタンから収支を記録してみましょう</p>
        </div>`}`;
  }

  function bindListEvents() {
    document.getElementById('list-prev-month')?.addEventListener('click', () => _changeListMonth(-1));
    document.getElementById('list-next-month')?.addEventListener('click', () => _changeListMonth(1));

    document.querySelectorAll('.filter-chip').forEach(chip => {
      chip.addEventListener('click', async () => {
        document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        const filter = chip.dataset.filter;
        document.querySelectorAll('.tx-item').forEach(item => {
          if (filter === 'all') {
            item.style.display = '';
          } else {
            const amountEl = item.querySelector('.tx-amount');
            const isIncome = amountEl && amountEl.classList.contains('income');
            item.style.display = (filter === 'income' ? isIncome : !isIncome) ? '' : 'none';
          }
        });
      });
    });
  }

  function _changeListMonth(delta) {
    const ym = App.getStoredMonth() || App.fmtYM(new Date());
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    App.setStoredMonth(App.fmtYM(d));
    App.navigate('list');
  }

  function _prevMonthLabel(y, m) {
    const d = new Date(y, m - 2, 1);
    return `${d.getMonth()+1}月`;
  }
  function _nextMonthLabel(y, m) {
    const d = new Date(y, m, 1);
    return `${d.getMonth()+1}月`;
  }

  /* ========================================
     詳細画面
     ======================================== */
  async function renderDetail(id) {
    const t = await DB.get('transactions', id);
    if (!t) return `<div class="empty-state"><div class="empty-icon">🔍</div><h3>記録が見つかりません</h3></div>`;

    const categories = await DB.getAll('categories');
    const payments = await DB.getAll('paymentMethods');
    const cat = categories.find(c => c.id === t.categoryId);
    const pay = payments.find(p => p.id === t.paymentMethodId);
    const isIncome = t.type === 'income';

    let happinessSection = '';
    if (!isIncome && t.happinessActual != null) {
      const diff = t.happinessExpected != null ? (t.happinessActual - t.happinessExpected) : null;
      const diffBadge = diff != null
        ? `<span class="diff-badge ${diff > 0 ? 'positive' : diff < 0 ? 'negative' : 'neutral'}">${diff > 0 ? '↑ 期待以上！' : diff < 0 ? '↓ 期待以下…' : '＝ 期待通り'} ${diff > 0 ? '+' : ''}${diff}</span>`
        : '';

      happinessSection = `
        <div class="happiness-compare">
          <div class="happiness-compare-title">🎯 幸せポイント比較</div>
          <div class="happiness-compare-row">
            <span class="happiness-compare-label">実際</span>
            <div class="happiness-compare-bar-wrap">
              <div class="happiness-compare-bar" style="width:${t.happinessActual*10}%;background:${App.happinessColor(t.happinessActual)}"></div>
            </div>
            <span class="h-badge" style="background:${App.happinessColor(t.happinessActual)};margin-left:8px;">${App.happinessEmoji(t.happinessActual)} ${t.happinessActual}</span>
          </div>
          ${t.happinessExpected != null ? `
          <div class="happiness-compare-row">
            <span class="happiness-compare-label">期待</span>
            <div class="happiness-compare-bar-wrap">
              <div class="happiness-compare-bar" style="width:${t.happinessExpected*10}%;background:${App.happinessColor(t.happinessExpected)};opacity:0.6;"></div>
            </div>
            <span class="h-badge" style="background:${App.happinessColor(t.happinessExpected)};opacity:0.7;margin-left:8px;">${App.happinessEmoji(t.happinessExpected)} ${t.happinessExpected}</span>
          </div>
          <div style="display:flex;justify-content:flex-end;margin-top:8px;">${diffBadge}</div>
          ` : '<p style="font-size:12px;color:var(--text-secondary);margin-top:6px;">期待ポイント未記録</p>'}

          <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);">
            <div style="font-size:12px;color:var(--text-secondary);margin-bottom:2px;">幸福単価</div>
            <div style="font-size:16px;font-weight:700;color:var(--primary);">
              ${(t.happinessActual / t.amount * 1000).toFixed(4)} pt / ¥1,000
            </div>
          </div>
        </div>`;
    }

    return `
      <div class="card mb-16">
        <div class="detail-amount ${isIncome ? 'income' : 'expense'}">
          ${isIncome ? '+' : '-'}¥${App.fmt(t.amount)}
        </div>
        <div class="text-center" style="padding-bottom:16px;font-size:14px;color:var(--text-secondary);">
          ${cat ? `${cat.icon} ${cat.name}` : ''} · ${t.date}
        </div>
      </div>

      <div class="detail-info-grid">
        <div class="detail-info-item full">
          <div class="detail-info-label">内容</div>
          <div class="detail-info-value" style="font-size:16px;">${App.esc(t.title)}</div>
        </div>
        <div class="detail-info-item">
          <div class="detail-info-label">種別</div>
          <div class="detail-info-value">${isIncome ? '💰 収入' : '💸 支出'}</div>
        </div>
        <div class="detail-info-item">
          <div class="detail-info-label">日付</div>
          <div class="detail-info-value">${t.date}</div>
        </div>
        ${cat ? `<div class="detail-info-item">
          <div class="detail-info-label">カテゴリ</div>
          <div class="detail-info-value">${cat.icon} ${cat.name}</div>
        </div>` : ''}
        ${pay ? `<div class="detail-info-item">
          <div class="detail-info-label">支払い方法</div>
          <div class="detail-info-value">${pay.icon} ${pay.name}</div>
        </div>` : ''}
        ${t.rewardRate ? `<div class="detail-info-item">
          <div class="detail-info-label">還元率 / ポイント</div>
          <div class="detail-info-value">${t.rewardRate}% / ${App.fmt(t.rewardPoint)} pt</div>
        </div>` : ''}
        ${t.comment ? `<div class="detail-info-item full">
          <div class="detail-info-label">コメント</div>
          <div class="detail-info-value" style="white-space:pre-wrap;">${App.esc(t.comment)}</div>
        </div>` : ''}
      </div>

      ${happinessSection}

      <div class="btn-row mt-16">
        <button class="btn btn-outline" id="btn-edit-detail">✏️ 編集</button>
        <button class="btn btn-danger" id="btn-delete-detail">🗑 削除</button>
      </div>`;
  }

  function bindDetailEvents(id) {
    document.getElementById('btn-edit-detail')?.addEventListener('click', () => {
      const t = DB.get('transactions', id).then(t => {
        App.navigate(t.type === 'income' ? 'income' : 'expense', { id });
      });
    });
    document.getElementById('btn-delete-detail')?.addEventListener('click', async () => {
      if (!confirm('この記録を削除しますか？')) return;
      App.showLoading(true);
      await DB.remove('transactions', id);
      App.showToast('削除しました', 'success');
      App.showLoading(false);
      App.navigate('list');
    });
  }

  /* ========================================
     内部ヘルパー
     ======================================== */
  function _happinessHint(v) {
    const hints = ['','最悪でした…','後悔してます','あまり良くなかった','微妙でした','普通でした','まあ良かった','良かったです','とても満足！','かなり幸せ！','最高の体験！'];
    return hints[Math.round(v)] || '';
  }

  function _updateHappinessUI(v, emojiId, badgeId, hintId) {
    document.getElementById(emojiId).textContent = App.happinessEmoji(v);
    const badge = document.getElementById(badgeId);
    badge.textContent = v;
    badge.style.background = App.happinessColor(v);
    const hint = document.getElementById(hintId);
    if (hint) hint.textContent = _happinessHint(v);
  }

  function _sliderGradient(v) {
    const pct = ((v - 1) / 9) * 100;
    return `linear-gradient(to right, ${App.happinessColor(v)} ${pct}%, #E0E0E0 ${pct}%)`;
  }

  return { renderForm, bindFormEvents, renderList, bindListEvents, renderDetail, bindDetailEvents };
})();
