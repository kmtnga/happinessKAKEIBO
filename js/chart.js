/**
 * chart.js — Chart.jsラッパー（グラフ生成ユーティリティ）
 */
const ChartUtil = (() => {
  const _instances = {};

  /* 既存チャートを破棄してから新規作成 */
  function create(canvasId, config) {
    if (_instances[canvasId]) {
      _instances[canvasId].destroy();
      delete _instances[canvasId];
    }
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    _instances[canvasId] = new Chart(ctx, config);
    return _instances[canvasId];
  }

  /* カテゴリ別支出ドーナツ */
  function categoryDonut(canvasId, labels, data, colors) {
    return create(canvasId, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{ data, backgroundColor: colors, borderWidth: 2, borderColor: '#fff', hoverOffset: 6 }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { position: 'bottom', labels: { font: { size: 11 }, padding: 10, boxWidth: 12, usePointStyle: true } },
          tooltip: { callbacks: { label: ctx => ` ¥${Number(ctx.parsed).toLocaleString('ja-JP')}` } }
        },
        cutout: '60%',
      }
    });
  }

  /* カテゴリ別平均幸福度 横棒 */
  function happinessByCategory(canvasId, labels, data, colors) {
    return create(canvasId, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors,
          borderRadius: 6,
          barThickness: 16,
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ` ${ctx.parsed.x.toFixed(1)} pt` } } },
        scales: {
          x: { min: 0, max: 10, grid: { color: '#F0F0F0' }, ticks: { font: { size: 11 } } },
          y: { ticks: { font: { size: 11 } } }
        }
      }
    });
  }

  /* 支払い方法別支出 棒グラフ */
  function paymentBar(canvasId, labels, data) {
    const colors = ['#5C6BC0','#42A5F5','#26C6DA','#66BB6A','#FFA726','#EC407A','#AB47BC'];
    return create(canvasId, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors.slice(0, labels.length),
          borderRadius: 6,
          barThickness: 28,
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ` ¥${Number(ctx.parsed.y).toLocaleString('ja-JP')}` } } },
        scales: {
          x: { ticks: { font: { size: 11 } } },
          y: { grid: { color: '#F0F0F0' }, ticks: { font: { size: 11 }, callback: v => `¥${Number(v).toLocaleString('ja-JP')}` } }
        }
      }
    });
  }

  /* 月次支出トレンド 折れ線 */
  function monthlyTrend(canvasId, labels, expenseData, incomeData) {
    return create(canvasId, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: '支出',
            data: expenseData,
            borderColor: '#E53935',
            backgroundColor: 'rgba(229,57,53,0.08)',
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointBackgroundColor: '#E53935',
          },
          {
            label: '収入',
            data: incomeData,
            borderColor: '#43A047',
            backgroundColor: 'rgba(67,160,71,0.08)',
            fill: true,
            tension: 0.4,
            pointRadius: 4,
            pointBackgroundColor: '#43A047',
          }
        ]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { position: 'bottom', labels: { font: { size: 11 }, usePointStyle: true, pointStyleWidth: 8 } },
          tooltip: { callbacks: { label: ctx => ` ¥${Number(ctx.parsed.y).toLocaleString('ja-JP')}` } }
        },
        scales: {
          x: { ticks: { font: { size: 11 } } },
          y: { grid: { color: '#F0F0F0' }, ticks: { font: { size: 11 }, callback: v => `¥${(v/10000).toFixed(0)}万` } }
        }
      }
    });
  }

  /* 幸福単価散布図（金額 vs 幸福度） */
  function happinessScatter(canvasId, points) {
    return create(canvasId, {
      type: 'scatter',
      data: {
        datasets: [{
          data: points,
          backgroundColor: points.map(p => App.happinessColor(p.h) + 'CC'),
          pointRadius: 6,
          pointHoverRadius: 8,
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => {
                const p = points[ctx.dataIndex];
                return [`¥${Number(p.x).toLocaleString('ja-JP')}`, `幸せ: ${p.h}pt`, p.label];
              }
            }
          }
        },
        scales: {
          x: {
            title: { display: true, text: '金額（円）', font: { size: 11 } },
            ticks: { font: { size: 10 }, callback: v => `¥${(v/1000).toFixed(0)}k` },
            grid: { color: '#F0F0F0' }
          },
          y: {
            title: { display: true, text: '幸せポイント', font: { size: 11 } },
            min: 0, max: 10,
            ticks: { font: { size: 10 } },
            grid: { color: '#F0F0F0' }
          }
        }
      }
    });
  }

  function destroyAll() {
    Object.keys(_instances).forEach(id => {
      _instances[id]?.destroy();
      delete _instances[id];
    });
  }

  return { create, categoryDonut, happinessByCategory, paymentBar, monthlyTrend, happinessScatter, destroyAll };
})();
