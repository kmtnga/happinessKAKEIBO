/**
 * db.js — IndexedDB操作層（idbライブラリ使用）
 */
const DB = (() => {
  const DB_NAME = 'happy-budget-db';
  const DB_VERSION = 1;
  let _db = null;

  /* ---- 初期化 ---- */
  async function init() {
    _db = await idb.openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('transactions')) {
          const s = db.createObjectStore('transactions', { keyPath: 'id' });
          s.createIndex('date', 'date');
          s.createIndex('type', 'type');
          s.createIndex('categoryId', 'categoryId');
          s.createIndex('paymentMethodId', 'paymentMethodId');
        }
        if (!db.objectStoreNames.contains('categories')) {
          db.createObjectStore('categories', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('paymentMethods')) {
          db.createObjectStore('paymentMethods', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('appSettings')) {
          db.createObjectStore('appSettings', { keyPath: 'key' });
        }
      }
    });
    await _seedDefaults();
    return _db;
  }

  /* ---- CRUD汎用 ---- */
  async function getAll(store) {
    return _db.getAll(store);
  }
  async function get(store, id) {
    return _db.get(store, id);
  }
  async function add(store, data) {
    return _db.add(store, data);
  }
  async function put(store, data) {
    return _db.put(store, data);
  }
  async function remove(store, id) {
    return _db.delete(store, id);
  }

  /* ---- 月別トランザクション取得 ---- */
  async function getTransactionsByMonth(yearMonth) {
    const all = await _db.getAllFromIndex('transactions', 'date');
    return all.filter(t => t.date && t.date.startsWith(yearMonth)).sort((a, b) => b.date.localeCompare(a.date));
  }

  /* ---- 全トランザクション（降順） ---- */
  async function getAllTransactions() {
    const all = await _db.getAllFromIndex('transactions', 'date');
    return all.sort((a, b) => b.date.localeCompare(a.date));
  }

  /* ---- 設定値 ---- */
  async function getSetting(key, defaultVal = null) {
    const rec = await _db.get('appSettings', key);
    return rec ? rec.value : defaultVal;
  }
  async function setSetting(key, value) {
    return _db.put('appSettings', { key, value });
  }

  /* ---- UUID生成 ---- */
  function uuid() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  /* ---- デフォルトデータ投入 ---- */
  async function _seedDefaults() {
    const cats = await _db.getAll('categories');
    if (cats.length === 0) {
      const now = new Date().toISOString();
      const defaultCategories = [
        { id: uuid(), name: '食費', type: 'expense', color: '#EF5350', icon: '🍜', createdAt: now, updatedAt: now },
        { id: uuid(), name: '交通費', type: 'expense', color: '#42A5F5', icon: '🚃', createdAt: now, updatedAt: now },
        { id: uuid(), name: '住居費', type: 'expense', color: '#AB47BC', icon: '🏠', createdAt: now, updatedAt: now },
        { id: uuid(), name: '光熱費', type: 'expense', color: '#FF7043', icon: '💡', createdAt: now, updatedAt: now },
        { id: uuid(), name: '通信費', type: 'expense', color: '#26C6DA', icon: '📱', createdAt: now, updatedAt: now },
        { id: uuid(), name: '娯楽費', type: 'expense', color: '#EC407A', icon: '🎮', createdAt: now, updatedAt: now },
        { id: uuid(), name: '医療費', type: 'expense', color: '#EF5350', icon: '🏥', createdAt: now, updatedAt: now },
        { id: uuid(), name: '衣服費', type: 'expense', color: '#7E57C2', icon: '👗', createdAt: now, updatedAt: now },
        { id: uuid(), name: '教育費', type: 'expense', color: '#5C6BC0', icon: '📚', createdAt: now, updatedAt: now },
        { id: uuid(), name: '美容費', type: 'expense', color: '#F06292', icon: '💄', createdAt: now, updatedAt: now },
        { id: uuid(), name: '日用品', type: 'expense', color: '#66BB6A', icon: '🛒', createdAt: now, updatedAt: now },
        { id: uuid(), name: 'その他', type: 'expense', color: '#BDBDBD', icon: '📦', createdAt: now, updatedAt: now },
        { id: uuid(), name: '給与', type: 'income', color: '#43A047', icon: '💰', createdAt: now, updatedAt: now },
        { id: uuid(), name: '副業', type: 'income', color: '#00ACC1', icon: '💻', createdAt: now, updatedAt: now },
        { id: uuid(), name: 'その他収入', type: 'income', color: '#FFA726', icon: '🎁', createdAt: now, updatedAt: now },
      ];
      for (const c of defaultCategories) await _db.add('categories', c);
    }

    const payments = await _db.getAll('paymentMethods');
    if (payments.length === 0) {
      const now = new Date().toISOString();
      const defaultPayments = [
        { id: uuid(), name: '現金', type: 'cash', defaultRewardRate: 0, memo: '', icon: '💴', createdAt: now, updatedAt: now },
        { id: uuid(), name: 'クレジットカード', type: 'credit', defaultRewardRate: 1.0, memo: '', icon: '💳', createdAt: now, updatedAt: now },
        { id: uuid(), name: 'Suica / ICカード', type: 'ic', defaultRewardRate: 0.5, memo: '', icon: '🚇', createdAt: now, updatedAt: now },
        { id: uuid(), name: 'PayPay / QR決済', type: 'qr', defaultRewardRate: 1.0, memo: '', icon: '📲', createdAt: now, updatedAt: now },
        { id: uuid(), name: '銀行引落', type: 'bank', defaultRewardRate: 0, memo: '家賃・奨学金など', icon: '🏦', createdAt: now, updatedAt: now },
      ];
      for (const p of defaultPayments) await _db.add('paymentMethods', p);
    }
  }

  return { init, getAll, get, add, put, remove, getTransactionsByMonth, getAllTransactions, getSetting, setSetting, uuid };
})();
