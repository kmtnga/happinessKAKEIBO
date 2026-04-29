/**
 * pdf.js — PDF出力（html2canvas + jsPDF）
 */
const PDF = (() => {

  async function renderExportView() {
    const ym = App.getStoredMonth() || App.fmtYM(new Date());
    return `
      <div class="form-section">
        <div class="form-section-title">出力期間</div>
        <div class="export-period-select">
          <input type="month" id="export-month" value="${ym}">
        </div>
        <button class="btn btn-primary" id="btn-preview-pdf">
          📋 プレビューを更新
        </button>
      </div>

      <div id="export-preview-wrap"></div>

      <div id="pdf-capture-area"></div>
    `;
  }

  function bindEvents() {
    document.getElementById('export-month')?.addEventListener('change', () => _renderPreview());
    document.getElementById('btn-preview-pdf')?.addEventListener('click', () => _renderPreview());
    _renderPreview();
  }

  async function _renderPreview() {
    const ym = document.getElementById('export-month')?.value || App.fmtYM(new Date());
    App.setStoredMonth(ym);
    const [year, month] = ym.split('-').map(Number);

    const txs = await DB.getTransactionsByMonth(ym);
    const categories = await DB.getAll('categories');
    const payments = await DB.getAll('paymentMethods');
    const catMap = Object.fromEntries(categories.map(c => [c.id, c]));
    const payMap = Object.fromEntries(payments.map(p => [p.id, p]));

    const income = txs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expenses = txs.filter(t => t.type === 'expense');
    const expenseTotal = expenses.reduce((s, t) => s + t.amount, 0);
    const balance = income - expenseTotal;
    const withH = expenses.filter(t => t.happinessActual != null);
    const avgH = withH.length ? (withH.reduce((s, t) => s + t.happinessActual, 0) / withH.length).toFixed(1) : null;
    const regrets = withH.filter(t => t.happinessActual <= 4).length;

    const wrap = document.getElementById('export-preview-wrap');
    if (!wrap) return;

    wrap.innerHTML = `
      <div class="export-preview">
        <h2>${year}年${month}月 収支レポート</h2>
        <div class="period">${year}年${month}月1日 〜 ${year}年${month}月末日</div>

        <div class="export-summary-row"><span class="label">収入合計</span><span class="value color-income">+¥${App.fmt(income)}</span></div>
        <div class="export-summary-row"><span class="label">支出合計</span><span class="value color-expense">-¥${App.fmt(expenseTotal)}</span></div>
        <div class="export-summary-row"><span class="label">収支</span><span class="value ${balance >= 0 ? 'color-income' : 'color-expense'}">${balance >= 0 ? '+' : ''}¥${App.fmt(balance)}</span></div>
        <div class="export-summary-row"><span class="label">平均幸せ度</span><span class="value color-primary">${avgH != null ? `${App.happinessEmoji(parseFloat(avgH))} ${avgH} / 10` : '記録なし'}</span></div>
        <div class="export-summary-row"><span class="label">後悔支出</span><span class="value">${regrets} 件</span></div>
        <div class="export-summary-row"><span class="label">記録件数</span><span class="value">${txs.length} 件</span></div>
      </div>

      ${txs.length ? `<button class="btn btn-primary" id="btn-dl-pdf">
        📄 PDFをダウンロード
      </button>` : `<div class="empty-state"><div class="empty-icon">📋</div><h3>記録がありません</h3></div>`}
    `;

    document.getElementById('btn-dl-pdf')?.addEventListener('click', () => _generate(ym, txs, catMap, payMap, income, expenseTotal, balance, avgH, regrets));
  }

  async function _generate(ym, txs, catMap, payMap, income, expenseTotal, balance, avgH, regreCount) {
    App.showLoading(true);
    try {
      const [year, month] = ym.split('-').map(Number);
      const expenses = txs.filter(t => t.type === 'expense');
      const incomes  = txs.filter(t => t.type === 'income');

      // カテゴリ別集計
      const catStats = {};
      expenses.forEach(t => {
        const id = t.categoryId;
        if (!catStats[id]) catStats[id] = { name: catMap[id]?.name || '不明', total: 0, hSum: 0, hCount: 0 };
        catStats[id].total += t.amount;
        if (t.happinessActual != null) { catStats[id].hSum += t.happinessActual; catStats[id].hCount++; }
      });

      // PDF用HTMLを構築
      const captureEl = document.getElementById('pdf-capture-area');
      captureEl.innerHTML = _buildPDFHTML(year, month, txs, expenses, incomes, catMap, payMap, catStats, income, expenseTotal, balance, avgH, regreCount);
      captureEl.style.left = '0';
      captureEl.style.top = '0';
      captureEl.style.zIndex = '9999';

      await new Promise(r => setTimeout(r, 200)); // 描画待ち

      const canvas = await html2canvas(captureEl, {
        scale: 1.5,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
      });

      captureEl.style.left = '-9999px';
      captureEl.style.zIndex = '-1';

      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const imgW = pageW;
      const imgH = (canvas.height * imgW) / canvas.width;
      const imgData = canvas.toDataURL('image/png', 0.95);

      let y = 0;
      let pageNum = 0;
      while (y < imgH) {
        if (pageNum > 0) pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, -y, imgW, imgH);
        y += pageH;
        pageNum++;
      }

      pdf.save(`幸せ家計簿_${year}年${month}月.pdf`);
      App.showToast('PDFをダウンロードしました ✓', 'success');
    } catch (e) {
      console.error(e);
      App.showToast('PDF生成に失敗しました', 'error');
    }
    App.showLoading(false);
  }

  function _buildPDFHTML(year, month, txs, expenses, incomes, catMap, payMap, catStats, income, expenseTotal, balance, avgH, regreCount) {
    const expRows = expenses.sort((a, b) => b.date.localeCompare(a.date)).map(t => {
      const cat = catMap[t.categoryId];
      const pay = payMap[t.paymentMethodId];
      const hCell = t.happinessActual != null ? `${t.happinessActual}/10` : '—';
      const expCell = t.happinessExpected != null ? `${t.happinessExpected}/10` : '—';
      return `<tr>
        <td>${t.date}</td>
        <td>${_esc(t.title)}</td>
        <td>${cat ? cat.name : '—'}</td>
        <td>${pay ? pay.name : '—'}</td>
        <td style="text-align:right;">¥${Number(t.amount).toLocaleString('ja-JP')}</td>
        <td style="text-align:center;">${hCell}</td>
        <td style="text-align:center;">${expCell}</td>
        <td style="font-size:11px;">${_esc(t.comment || '')}</td>
      </tr>`;
    }).join('');

    const incRows = incomes.map(t => {
      const cat = catMap[t.categoryId];
      return `<tr>
        <td>${t.date}</td>
        <td>${_esc(t.title)}</td>
        <td>${cat ? cat.name : '—'}</td>
        <td style="text-align:right;">¥${Number(t.amount).toLocaleString('ja-JP')}</td>
        <td style="font-size:11px;">${_esc(t.comment || '')}</td>
      </tr>`;
    }).join('');

    const catRows = Object.values(catStats).sort((a, b) => b.total - a.total).map(c => {
      const avgHCat = c.hCount > 0 ? (c.hSum / c.hCount).toFixed(1) : '—';
      return `<tr>
        <td>${_esc(c.name)}</td>
        <td style="text-align:right;">¥${Number(c.total).toLocaleString('ja-JP')}</td>
        <td style="text-align:center;">${avgHCat}</td>
      </tr>`;
    }).join('');

    return `
      <h1>幸せ度管理型 家計簿レポート</h1>
      <div class="pdf-period">${year}年${month}月（${year}-${String(month).padStart(2,'0')}-01 〜 月末）</div>
      <div style="font-size:11px;color:#999;margin-bottom:24px;">作成日：${new Date().toLocaleDateString('ja-JP')}</div>

      <div class="pdf-section">
        <div class="pdf-section-title">収支サマリー</div>
        <div class="pdf-summary-grid">
          <div class="pdf-summary-item">
            <div class="label">収入合計</div>
            <div class="value" style="color:#43A047;">+¥${Number(income).toLocaleString('ja-JP')}</div>
          </div>
          <div class="pdf-summary-item">
            <div class="label">支出合計</div>
            <div class="value" style="color:#E53935;">-¥${Number(expenseTotal).toLocaleString('ja-JP')}</div>
          </div>
          <div class="pdf-summary-item">
            <div class="label">収支</div>
            <div class="value" style="color:${balance >= 0 ? '#43A047' : '#E53935'};">${balance >= 0 ? '+' : ''}¥${Number(balance).toLocaleString('ja-JP')}</div>
          </div>
          <div class="pdf-summary-item">
            <div class="label">平均幸せ度</div>
            <div class="value" style="color:#5C6BC0;">${avgH != null ? avgH + ' / 10' : '記録なし'}</div>
          </div>
        </div>
        <table>
          <thead><tr><th>項目</th><th>値</th></tr></thead>
          <tbody>
            <tr><td>記録件数（支出）</td><td>${expenses.length} 件</td></tr>
            <tr><td>後悔支出件数（幸せ度4以下）</td><td>${regreCount} 件</td></tr>
            <tr><td>幸せポイント記録率</td><td>${expenses.length ? Math.round(expenses.filter(t => t.happinessActual != null).length / expenses.length * 100) : 0}%</td></tr>
          </tbody>
        </table>
      </div>

      ${expRows ? `
      <div class="pdf-section">
        <div class="pdf-section-title">支出一覧</div>
        <table>
          <thead><tr><th>日付</th><th>内容</th><th>カテゴリ</th><th>支払方法</th><th>金額</th><th>幸せ度</th><th>期待値</th><th>コメント</th></tr></thead>
          <tbody>${expRows}</tbody>
        </table>
      </div>` : ''}

      ${incRows ? `
      <div class="pdf-section">
        <div class="pdf-section-title">収入一覧</div>
        <table>
          <thead><tr><th>日付</th><th>内容</th><th>カテゴリ</th><th>金額</th><th>コメント</th></tr></thead>
          <tbody>${incRows}</tbody>
        </table>
      </div>` : ''}

      ${catRows ? `
      <div class="pdf-section">
        <div class="pdf-section-title">カテゴリ別集計</div>
        <table>
          <thead><tr><th>カテゴリ</th><th>支出合計</th><th>平均幸せ度</th></tr></thead>
          <tbody>${catRows}</tbody>
        </table>
      </div>` : ''}
    `;
  }

  function _esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

  return { renderExportView, bindEvents };
})();
