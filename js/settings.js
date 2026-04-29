/**
 * settings.js — 設定・カテゴリ・支払い方法管理
 */
const Settings = (() => {

  /* ========================================
     設定トップ
     ======================================== */
  async function render() {
    const categories = await DB.getAll('categories');
    const payments = await DB.getAll('paymentMethods');
    const txs = await DB.getAllTransactions();

    return `
      <div class="settings-section">
        <div class="settings-section-title">データ管理</div>
        <div class="settings-list">
          <div class="settings-item" id="si-categories">
            <div class="si-icon" style="background:#E8EAF6;">🗂</div>
            <div class="si-body">
              <div class="si-title">カテゴリ管理</div>
              <div class="si-desc">${categories.length} 件登録済み</div>
            </div>
            <svg class="si-arrow" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
          </div>
          <div class="settings-item" id="si-payments">
            <div class="si-icon" style="background:#E3F2FD;">💳</div>
            <div class="si-body">
              <div class="si-title">支払い方法管理</div>
              <div class="si-desc">${payments.length} 件登録済み</div>
            </div>
            <svg class="si-arrow" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
          </div>
        </div>
      </div>

      <div class="settings-section">
        <div class="settings-section-title">エクスポート / インポート</div>
        <div class="settings-list">
          <div class="settings-item" id="si-export-json">
            <div class="si-icon" style="background:#E8F5E9;">📤</div>
            <div class="si-body">
              <div class="si-title">データをエクスポート</div>
              <div class="si-desc">JSON形式でバックアップ（${txs.length} 件）</div>
            </div>
          </div>
          <div class="settings-item" id="si-import-json">
            <div class="si-icon" style="background:#FFF3E0;">📥</div>
            <div class="si-body">
              <div class="si-title">データをインポート</div>
              <div class="si-desc">JSONファイルから復元</div>
            </div>
          </div>
          <input type="file" id="import-file-input" accept=".json" style="display:none;">
        </div>
      </div>

      <div class="settings-section">
        <div class="settings-section-title">その他</div>
        <div class="settings-list">
          <div class="settings-item" id="si-pdf">
            <div class="si-icon" style="background:#FCE4EC;">📄</div>
            <div class="si-body">
              <div class="si-title">PDF出力</div>
              <div class="si-desc">月次レポートをPDFで出力</div>
            </div>
            <svg class="si-arrow" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
          </div>
          <div class="settings-item" id="si-clear">
            <div class="si-icon" style="background:#FFEBEE;">🗑</div>
            <div class="si-body">
              <div class="si-title">全データ削除</div>
              <div class="si-desc" style="color:var(--expense);">すべての記録を削除します</div>
            </div>
          </div>
        </div>
      </div>

      <div class="settings-section">
        <div class="settings-section-title">アプリ情報</div>
        <div class="settings-list">
          <div class="settings-item" style="cursor:default;">
            <div class="si-icon" style="background:#E8EAF6;">ℹ️</div>
            <div class="si-body">
              <div class="si-title">幸せ度管理型家計簿</div>
              <div class="si-desc">Version 1.0.0 — データはこの端末のみに保存されます</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindEvents() {
    document.getElementById('si-categories')?.addEventListener('click', () => App.navigate('settings-categories'));
    document.getElementById('si-payments')?.addEventListener('click', () => App.navigate('settings-payments'));
    document.getElementById('si-pdf')?.addEventListener('click', () => App.navigate('export'));

    document.getElementById('si-export-json')?.addEventListener('click', _exportJSON);
    document.getElementById('si-import-json')?.addEventListener('click', () => {
      document.getElementById('import-file-input')?.click();
    });
    document.getElementById('import-file-input')?.addEventListener('change', _importJSON);

    document.getElementById('si-clear')?.addEventListener('click', async () => {
      if (!confirm('すべての収支記録を削除します。この操作は取り消せません。続行しますか？')) return;
      if (!confirm('本当に削除しますか？')) return;
      App.showLoading(true);
      const txs = await DB.getAllTransactions();
      for (const t of txs) await DB.remove('transactions', t.id);
      App.showToast('全データを削除しました', 'success');
      App.showLoading(false);
      App.navigate('settings');
    });
  }

  /* ========================================
     カテゴリ管理
     ======================================== */
  async function renderCategories() {
    const cats = await DB.getAll('categories');
    const expenseCats = cats.filter(c => c.type === 'expense');
    const incomeCats  = cats.filter(c => c.type === 'income');

    const catList = (list) => list.map(c => `
      <div class="manage-item" data-id="${c.id}">
        <span style="font-size:20px;">${c.icon || '📦'}</span>
        <div class="mi-color" style="background:${c.color || '#BDBDBD'};"></div>
        <div class="mi-name">${App.esc(c.name)}</div>
        <div class="mi-actions">
          <button class="btn-icon-sm btn-edit-cat" data-id="${c.id}" aria-label="編集">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn-icon-sm danger btn-del-cat" data-id="${c.id}" aria-label="削除">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
          </button>
        </div>
      </div>`).join('');

    return `
      <div class="settings-section">
        <div class="settings-section-title">支出カテゴリ</div>
        <div class="manage-list">${catList(expenseCats)}</div>
        <button class="btn btn-outline mt-8" id="btn-add-cat-expense">＋ 支出カテゴリを追加</button>
      </div>
      <div class="settings-section">
        <div class="settings-section-title">収入カテゴリ</div>
        <div class="manage-list">${catList(incomeCats)}</div>
        <button class="btn btn-outline mt-8" id="btn-add-cat-income">＋ 収入カテゴリを追加</button>
      </div>
    `;
  }

  function bindCategoryEvents() {
    document.getElementById('btn-add-cat-expense')?.addEventListener('click', () => _showCatModal(null, 'expense'));
    document.getElementById('btn-add-cat-income')?.addEventListener('click', () => _showCatModal(null, 'income'));

    document.querySelectorAll('.btn-edit-cat').forEach(btn => {
      btn.addEventListener('click', async () => {
        const cat = await DB.get('categories', btn.dataset.id);
        if (cat) _showCatModal(cat, cat.type);
      });
    });

    document.querySelectorAll('.btn-del-cat').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('このカテゴリを削除しますか？')) return;
        await DB.remove('categories', btn.dataset.id);
        App.showToast('削除しました', 'success');
        App.navigate('settings-categories');
      });
    });
  }

  function _showCatModal(cat, type) {
    const container = document.getElementById('modal-container');
    const content = container.querySelector('.modal-content');
    const isNew = !cat;
    const icons = ['🍜','🚃','🏠','💡','📱','🎮','🏥','👗','📚','💄','🛒','📦','💰','💻','🎁','🍣','☕','🎵','✈️','🎪'];

    content.innerHTML = `
      <div class="modal-handle"></div>
      <div class="modal-title">${isNew ? 'カテゴリを追加' : 'カテゴリを編集'}</div>
      <div class="form-group">
        <label class="form-label">名前<span class="required">*</span></label>
        <input type="text" id="modal-cat-name" class="form-control" value="${App.esc(cat?.name || '')}" placeholder="カテゴリ名">
      </div>
      <div class="form-group">
        <label class="form-label">アイコン</label>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;" id="icon-picker">
          ${icons.map(ic => `<button type="button" class="icon-pick-btn" data-icon="${ic}" style="font-size:22px;padding:4px;border-radius:8px;background:${cat?.icon === ic ? 'var(--primary-light)' : 'transparent'};">${ic}</button>`).join('')}
        </div>
        <input type="hidden" id="modal-cat-icon" value="${cat?.icon || '📦'}">
      </div>
      <div class="form-group">
        <label class="form-label">カラー</label>
        <input type="color" id="modal-cat-color" value="${cat?.color || '#BDBDBD'}" style="width:60px;height:40px;border:none;border-radius:8px;cursor:pointer;padding:0;">
      </div>
      <div class="btn-row mt-16">
        <button class="btn btn-outline" id="modal-cat-cancel">キャンセル</button>
        <button class="btn btn-primary" id="modal-cat-save">${isNew ? '追加' : '更新'}</button>
      </div>
    `;
    container.classList.remove('hidden');

    container.querySelector('.modal-backdrop').addEventListener('click', _closeModal);
    document.getElementById('modal-cat-cancel').addEventListener('click', _closeModal);

    document.querySelectorAll('.icon-pick-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.icon-pick-btn').forEach(b => b.style.background = 'transparent');
        btn.style.background = 'var(--primary-light)';
        document.getElementById('modal-cat-icon').value = btn.dataset.icon;
      });
    });

    document.getElementById('modal-cat-save').addEventListener('click', async () => {
      const name = document.getElementById('modal-cat-name').value.trim();
      if (!name) { App.showToast('名前を入力してください', 'error'); return; }
      const now = new Date().toISOString();
      const data = {
        id: cat?.id || DB.uuid(),
        name,
        type,
        icon: document.getElementById('modal-cat-icon').value,
        color: document.getElementById('modal-cat-color').value,
        createdAt: cat?.createdAt || now,
        updatedAt: now,
      };
      await DB.put('categories', data);
      _closeModal();
      App.showToast(isNew ? 'カテゴリを追加しました ✓' : '更新しました ✓', 'success');
      App.navigate('settings-categories');
    });
  }

  /* ========================================
     支払い方法管理
     ======================================== */
  async function renderPaymentMethods() {
    const payments = await DB.getAll('paymentMethods');
    const list = payments.map(p => `
      <div class="manage-item" data-id="${p.id}">
        <span style="font-size:20px;">${p.icon || '💳'}</span>
        <div class="mi-name">${App.esc(p.name)}</div>
        <div class="mi-detail">還元率: ${p.defaultRewardRate || 0}%</div>
        <div class="mi-actions">
          <button class="btn-icon-sm btn-edit-pay" data-id="${p.id}" aria-label="編集">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn-icon-sm danger btn-del-pay" data-id="${p.id}" aria-label="削除">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          </button>
        </div>
      </div>`).join('');

    return `
      <div class="settings-section">
        <div class="settings-section-title">支払い方法</div>
        <div class="manage-list">${list}</div>
        <button class="btn btn-outline mt-8" id="btn-add-pay">＋ 支払い方法を追加</button>
      </div>
    `;
  }

  function bindPaymentEvents() {
    document.getElementById('btn-add-pay')?.addEventListener('click', () => _showPayModal(null));

    document.querySelectorAll('.btn-edit-pay').forEach(btn => {
      btn.addEventListener('click', async () => {
        const p = await DB.get('paymentMethods', btn.dataset.id);
        if (p) _showPayModal(p);
      });
    });

    document.querySelectorAll('.btn-del-pay').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('この支払い方法を削除しますか？')) return;
        await DB.remove('paymentMethods', btn.dataset.id);
        App.showToast('削除しました', 'success');
        App.navigate('settings-payments');
      });
    });
  }

  function _showPayModal(p) {
    const container = document.getElementById('modal-container');
    const content = container.querySelector('.modal-content');
    const isNew = !p;
    const payIcons = ['💴','💳','🚇','📲','🏦','💵','💶','🏧','📱','💰'];

    content.innerHTML = `
      <div class="modal-handle"></div>
      <div class="modal-title">${isNew ? '支払い方法を追加' : '支払い方法を編集'}</div>
      <div class="form-group">
        <label class="form-label">名前<span class="required">*</span></label>
        <input type="text" id="modal-pay-name" class="form-control" value="${App.esc(p?.name || '')}" placeholder="例：楽天カード">
      </div>
      <div class="form-group">
        <label class="form-label">アイコン</label>
        <div style="display:flex;flex-wrap:wrap;gap:8px;" id="pay-icon-picker">
          ${payIcons.map(ic => `<button type="button" class="pay-icon-btn" data-icon="${ic}" style="font-size:22px;padding:4px;border-radius:8px;background:${p?.icon === ic ? 'var(--primary-light)' : 'transparent'};">${ic}</button>`).join('')}
        </div>
        <input type="hidden" id="modal-pay-icon" value="${p?.icon || '💳'}">
      </div>
      <div class="form-group">
        <label class="form-label">デフォルト還元率（%）<span class="optional">任意</span></label>
        <input type="number" id="modal-pay-rate" class="form-control" value="${p?.defaultRewardRate || 0}" min="0" max="100" step="0.1" inputmode="decimal">
      </div>
      <div class="form-group">
        <label class="form-label">メモ<span class="optional">任意</span></label>
        <input type="text" id="modal-pay-memo" class="form-control" value="${App.esc(p?.memo || '')}" placeholder="例：電車・コンビニ利用">
      </div>
      <div class="btn-row mt-16">
        <button class="btn btn-outline" id="modal-pay-cancel">キャンセル</button>
        <button class="btn btn-primary" id="modal-pay-save">${isNew ? '追加' : '更新'}</button>
      </div>
    `;
    container.classList.remove('hidden');

    container.querySelector('.modal-backdrop').addEventListener('click', _closeModal);
    document.getElementById('modal-pay-cancel').addEventListener('click', _closeModal);

    document.querySelectorAll('.pay-icon-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.pay-icon-btn').forEach(b => b.style.background = 'transparent');
        btn.style.background = 'var(--primary-light)';
        document.getElementById('modal-pay-icon').value = btn.dataset.icon;
      });
    });

    document.getElementById('modal-pay-save').addEventListener('click', async () => {
      const name = document.getElementById('modal-pay-name').value.trim();
      if (!name) { App.showToast('名前を入力してください', 'error'); return; }
      const now = new Date().toISOString();
      const data = {
        id: p?.id || DB.uuid(),
        name,
        type: 'custom',
        icon: document.getElementById('modal-pay-icon').value,
        defaultRewardRate: parseFloat(document.getElementById('modal-pay-rate').value) || 0,
        memo: document.getElementById('modal-pay-memo').value.trim(),
        createdAt: p?.createdAt || now,
        updatedAt: now,
      };
      await DB.put('paymentMethods', data);
      _closeModal();
      App.showToast(isNew ? '追加しました ✓' : '更新しました ✓', 'success');
      App.navigate('settings-payments');
    });
  }

  /* ========================================
     データエクスポート / インポート
     ======================================== */
  async function _exportJSON() {
    const txs = await DB.getAllTransactions();
    const cats = await DB.getAll('categories');
    const pays = await DB.getAll('paymentMethods');
    const payload = { version: 1, exportedAt: new Date().toISOString(), transactions: txs, categories: cats, paymentMethods: pays };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `幸せ家計簿_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    App.showToast('エクスポートしました ✓', 'success');
  }

  async function _importJSON(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data.transactions) throw new Error('フォーマットが不正です');
      if (!confirm(`${data.transactions.length} 件の記録をインポートします。既存データは上書きされます。続行しますか？`)) return;
      App.showLoading(true);
      for (const t of data.transactions) await DB.put('transactions', t);
      if (data.categories) for (const c of data.categories) await DB.put('categories', c);
      if (data.paymentMethods) for (const p of data.paymentMethods) await DB.put('paymentMethods', p);
      App.showToast(`${data.transactions.length} 件インポートしました ✓`, 'success');
      App.showLoading(false);
      App.navigate('settings');
    } catch (err) {
      App.showLoading(false);
      App.showToast('インポートに失敗しました: ' + err.message, 'error');
    }
    e.target.value = '';
  }

  function _closeModal() {
    document.getElementById('modal-container').classList.add('hidden');
  }

  return { render, bindEvents, renderCategories, bindCategoryEvents, renderPaymentMethods, bindPaymentEvents };
})();
