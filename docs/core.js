(function (root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else root.GGCore = core;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MAX_QUANTITY = 99;
  const money = value => '$' + Number(value).toLocaleString('en-US', { maximumFractionDigits: 0 });
  function normalizeCart(input, items) {
    const allowed = new Set(items.map(item => item.id));
    const cart = {};
    if (!input || typeof input !== 'object' || Array.isArray(input)) return cart;
    for (const [id, qty] of Object.entries(input)) {
      if (allowed.has(id) && Number.isInteger(qty) && qty > 0) cart[id] = Math.min(qty, MAX_QUANTITY);
    }
    return cart;
  }
  function changeQuantity(cart, id, change, items) {
    const next = normalizeCart(cart, items);
    if (!items.some(item => item.id === id) || !Number.isInteger(change)) return next;
    const qty = Math.min(MAX_QUANTITY, (next[id] || 0) + change);
    if (qty > 0) next[id] = qty;
    else delete next[id];
    return next;
  }
  function orderSummary(cart, items) {
    const valid = normalizeCart(cart, items);
    const lines = items.filter(item => valid[item.id]).map(item => ({ ...item, quantity: valid[item.id], lineTotal: item.price * valid[item.id] }));
    return { lines, count: lines.reduce((sum, item) => sum + item.quantity, 0), total: lines.reduce((sum, item) => sum + item.lineTotal, 0) };
  }
  function filterItems(items, { query = '', kind = 'all', category = 'all' } = {}) {
    const text = query.trim().toLocaleLowerCase();
    return items.filter(item => (kind === 'all' || item.kind === kind) && (category === 'all' || item.category === category) &&
      (!text || (item.name + ' ' + (item.description || '') + ' ' + item.category).toLocaleLowerCase().includes(text)));
  }
  function discountTotals(subtotal, discount) {
    if (!Number.isSafeInteger(subtotal) || subtotal < 0) throw new Error('Invalid order total.');
    let discountAmount = 0;
    if (discount) {
      if (!['percent', 'fixed'].includes(discount.kind) || !Number.isInteger(discount.amount) || discount.amount < 1 || discount.amount > (discount.kind === 'percent' ? 100 : 1000000)) throw new Error('Invalid discount.');
      discountAmount = Math.min(subtotal, discount.kind === 'percent' ? Math.round(subtotal * discount.amount / 100) : discount.amount);
    }
    return { subtotal, discountAmount, total: subtotal - discountAmount };
  }
  function receipt(cart, items, discount = null) {
    const order = orderSummary(cart, items);
    const totals = discountTotals(order.total, discount);
    return ['GRIN & GRILL', ...order.lines.map(item => `${item.quantity} x ${item.name} — ${money(item.lineTotal)}`), '', ...(discount ? [`Subtotal: ${money(totals.subtotal)}`, `${discount.name}: −${money(totals.discountAmount)}`] : []), `TOTAL TO CHARGE: ${money(totals.total)}`].join('\n');
  }
  function validateItems(value) {
    if (!Array.isArray(value)) throw new Error('Menu could not be loaded.');
    const ids = new Set();
    return value.map(item => {
      if (!item || typeof item.id !== 'string' || !/^[a-z0-9-]+$/.test(item.id) || ids.has(item.id) ||
        typeof item.name !== 'string' || !item.name.trim() || item.name.length > 120 ||
        !Number.isSafeInteger(item.price) || item.price < 0 || item.price > 1000000 ||
        !['food', 'drink'].includes(item.kind) || typeof item.category !== 'string') throw new Error('A menu entry needs attention.');
      ids.add(item.id);
      return item;
    });
  }
  return { MAX_QUANTITY, money, normalizeCart, changeQuantity, orderSummary, discountTotals, filterItems, receipt, validateItems };
});
