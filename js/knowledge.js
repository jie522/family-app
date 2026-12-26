/* 知識庫模組:公開的概念/產業知識(跟 Wiki/ 不同——這裡的內容是刻意公開給全家看的) */
const Knowledge = {
  manifest: null,

  async loadManifest() {
    if (this.manifest) return this.manifest;
    try {
      const res = await fetch('knowledge/manifest.json', { cache: 'no-cache' });
      this.manifest = res.ok ? await res.json() : [];
    } catch { this.manifest = []; }
    return this.manifest;
  },

  search: '',
  texts: {}, // slug → 內文(搜尋全文用,第一次搜尋時才去抓)

  async loadTexts(items) {
    await Promise.all(items.filter(it => this.texts[it.slug] == null).map(async it => {
      try {
        const res = await fetch(`knowledge/${encodeURIComponent(it.slug)}.md`, { cache: 'no-cache' });
        const text = res.ok ? await res.text() : '';
        this.texts[it.slug] = text.trimStart().startsWith('<') ? '' : text;
      } catch { this.texts[it.slug] = ''; }
    }));
  },

  /* 內文裡命中關鍵字的那一小段,讓人知道為什麼搜得到這篇 */
  snippet(text, kw) {
    const plain = text.replace(/^#[^\n]*\n/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*>`]/g, '').replace(/\s+/g, ' ');
    const i = plain.toLowerCase().indexOf(kw);
    if (i < 0) return '';
    const start = Math.max(0, i - 20);
    return (start ? '…' : '') + plain.slice(start, i + kw.length + 40) + '…';
  },

  async render() {
    const list = document.getElementById('knowledge-list');
    if (!list) return;
    const items = await this.loadManifest();
    const kw = (this.search || '').trim().toLowerCase();
    let shown = items, snippets = {};
    if (kw) {
      await this.loadTexts(items);
      if (kw !== (this.search || '').trim().toLowerCase()) return; // 抓內文期間又打了新的字,交給新的那次畫
      shown = items.filter(it => {
        if ([it.title, it.summary].some(v => (v || '').toLowerCase().includes(kw))) return true;
        const s = this.snippet(this.texts[it.slug] || '', kw);
        if (s) snippets[it.slug] = s;
        return !!s;
      });
    }
    list.innerHTML = shown.length
      ? shown.map(it => `
        <button class="knowledge-card" data-slug="${esc(it.slug)}">
          <div class="knowledge-card-title">${esc(it.title)}</div>
          <div class="knowledge-card-summary">${esc(it.summary || '')}</div>
          ${snippets[it.slug] ? `<div class="knowledge-card-summary">🔍 ${esc(snippets[it.slug])}</div>` : ''}
        </button>`).join('')
      : `<p class="hint">${kw ? `找不到提到「${esc(this.search.trim())}」的文章` : '還沒有知識庫內容。'}</p>`;
    list.querySelectorAll('.knowledge-card').forEach(el =>
      el.addEventListener('click', () => this.openConcept(el.dataset.slug)));
  },

  async openConcept(slug) {
    const items = await this.loadManifest();
    const meta = items.find(it => it.slug === slug);
    Modal.open(`
      <button class="modal-close" data-close>✕</button>
      <h2>${esc(meta?.title || slug)}</h2>
      <div id="knowledge-body" class="md-body"><p class="hint">讀取中…</p></div>
    `);
    this.bindLinks();
    try {
      const res = await fetch(`knowledge/${encodeURIComponent(slug)}.md`, { cache: 'no-cache' });
      const text = res.ok ? await res.text() : '';
      if (!res.ok || text.trimStart().startsWith('<')) throw new Error();
      const box = document.getElementById('knowledge-body');
      if (!box) return; // 彈窗已關掉
      box.innerHTML = mdToHtml(text.replace(/^#[^\n]*\n/, '')); // 標題已經顯示在 modal <h2>,內文不用重複
      this.bindLinks();
    } catch {
      const box = document.getElementById('knowledge-body');
      if (box) box.innerHTML = '<p class="hint">這篇內容讀取失敗。</p>';
    }
  },

  /* 攔截內文裡的站內連結:k:slug 跳到另一篇知識、s:代號 跳去股票詳情 */
  bindLinks() {
    const modal = document.getElementById('modal');
    if (!modal) return;
    modal.querySelectorAll('.k-link').forEach(el =>
      el.addEventListener('click', e => {
        e.preventDefault();
        this.openConcept(el.dataset.k);
      }));
    // 股票追蹤頁已經移除,內文裡舊的 (s:代號) 連結沒有地方可以跳轉了,顯示代號讓人自己查
    modal.querySelectorAll('.s-link').forEach(el =>
      el.addEventListener('click', e => {
        e.preventDefault();
        toast(`股票追蹤功能已移除,代號:${el.dataset.s}`);
      }));
  },
};
