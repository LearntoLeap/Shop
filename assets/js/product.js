// Learn to Leap Shop — Product detail page (handles pretty URLs via 404.html fallback)
const fmtVND = (n) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';
const slugify = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const productUrl = (p) => {
  const slug = p.slug || slugify(p.name);
  let tail = '';
  if (p.projectCode && p.model) tail = `${p.projectCode}-${p.model}`;
  else if (p.sku) tail = p.sku;
  return tail ? `${slug}/${encodeURIComponent(tail)}` : slug;
};

// Parse identifier from either ?id= query or path segments after /Shop/
// URL formats supported:
//   /Shop/<slug>          → SP không có SKU, match theo slug
//   /Shop/<slug>/<sku>    → match theo SKU (slug chỉ để URL đẹp)
//   /Shop/?id=<id>        → legacy fallback
function getIdentifier() {
  const q = new URLSearchParams(location.search).get('id');
  if (q) return { type: 'id', value: q };
  const segs = location.pathname.split('/').filter(Boolean);
  if (segs[0] && segs[0].toLowerCase() === 'shop') segs.shift();
  if (segs.length === 0) return null;
  if (segs.length === 1) return { type: 'slug', value: decodeURIComponent(segs[0]) };
  return { type: 'sku', value: decodeURIComponent(segs[segs.length - 1]), slug: decodeURIComponent(segs[segs.length - 2]) };
}

async function loadProduct() {
  const ident = getIdentifier();
  const main = document.getElementById('productMain');
  if (!ident) {
    main.innerHTML = notFoundHtml('Thiếu mã sản phẩm.');
    return;
  }
  try {
    let data;
    // 1) GitHub API (real-time)
    try {
      const r = await fetch('https://api.github.com/repos/LearntoLeap/Shop/contents/data/products.json?ref=main&t=' + Date.now(), {
        headers: { Accept: 'application/vnd.github.raw' }, cache: 'no-store'
      });
      if (r.ok) data = await r.json();
      else if (r.status !== 403) console.warn('API status ' + r.status);
    } catch (e) { console.warn('API fail:', e.message); }
    // 2) Fallbacks
    if (!data) {
      const bust = '?t=' + Date.now();
      const fallbacks = [
        'https://raw.githubusercontent.com/LearntoLeap/Shop/main/data/products.json',
        'https://cdn.jsdelivr.net/gh/LearntoLeap/Shop@main/data/products.json',
        'data/products.json'
      ];
      let lastErr;
      for (const url of fallbacks) {
        try {
          const res = await fetch(url + bust, { cache: 'no-store' });
          if (!res.ok) throw new Error(url + ' → ' + res.status);
          data = await res.json();
          break;
        } catch (e) { lastErr = e; }
      }
      if (!data) throw lastErr;
    }
    let p;
    if (ident.type === 'id') {
      p = data.products.find(x => x.id === ident.value);
    } else if (ident.type === 'slug') {
      // Tìm theo slug (cho SP không có SKU)
      p = data.products.find(x => x.slug === ident.value)
        || data.products.find(x => slugify(x.name) === ident.value)
        || data.products.find(x => x.id === ident.value);
    } else {
      // Tìm theo: <projectCode>-<model> → SKU → id → slug (không SKU/model)
      p = data.products.find(x => x.projectCode && x.model && `${x.projectCode}-${x.model}` === ident.value)
        || data.products.find(x => x.sku && x.sku === ident.value)
        || data.products.find(x => x.id === ident.value)
        || (ident.slug && data.products.find(x => x.slug === ident.slug && !x.sku && !x.model))
        || (ident.slug && data.products.find(x => slugify(x.name) === ident.slug && !x.sku && !x.model));
    }
    if (!p) {
      main.innerHTML = notFoundHtml('Không tìm thấy sản phẩm với mã: <span class="font-mono text-brand-700">' + ident.value + '</span>');
      return;
    }
    // If user landed on a non-canonical URL, replace history with canonical
    const canonical = productUrl(p);
    if (location.pathname !== '/Shop/' + canonical && !location.search.includes('id=')) {
      // optional: history.replaceState({}, '', canonical);
    }
    render(p, data);
  } catch (e) {
    console.error(e);
    main.innerHTML = notFoundHtml('Không tải được dữ liệu sản phẩm.');
  }
}

function notFoundHtml(msg) {
  return `<div class="text-center py-20">
    <div class="text-5xl mb-3">🔍</div>
    <div class="text-slate-600 mb-4">${msg}</div>
    <a href="index.html" class="text-brand-700 font-semibold hover:underline">← Về trang chủ</a>
  </div>`;
}

function render(p, data) {
  const cat = data.categories.find(c => c.id === p.category);
  const img = (p.images && p.images[0]) || 'https://placehold.co/800x800/e2e8f0/64748b?text=No+Image';
  const isContact = p.priceMode === 'contact';
  const discount = !isContact && p.originalPrice && p.originalPrice > p.price
    ? Math.round((1 - p.price / p.originalPrice) * 100) : 0;

  document.title = p.name + ' — Learn to Leap Shop';

  const priceHtml = isContact
    ? `<span class="text-3xl font-extrabold text-brand-700">Liên hệ</span>`
    : `<span class="text-3xl font-extrabold text-brand-700">${fmtVND(p.price)}</span>
       ${p.originalPrice && p.originalPrice > p.price ? `<span class="text-base text-slate-400 line-through">${fmtVND(p.originalPrice)}</span>` : ''}
       ${discount > 0 ? `<span class="bg-red-500 text-white text-xs font-bold px-2 py-1 rounded">-${discount}%</span>` : ''}`;

  document.getElementById('productMain').innerHTML = `
    <nav class="text-sm text-slate-500 mb-5 flex items-center gap-2 flex-wrap">
      <a href="index.html" class="hover:text-brand-700">Trang chủ</a>
      <span>›</span>
      ${cat ? `<a href="index.html" class="hover:text-brand-700">${cat.icon || ''} ${cat.name}</a><span>›</span>` : ''}
      <span class="text-slate-700 truncate">${p.name}</span>
    </nav>

    <div class="grid md:grid-cols-2 gap-8">
      <div>
        <div class="bg-slate-100 rounded-xl overflow-hidden border border-purple-100">
          <img id="mainImg" src="${img}" alt="${p.name}" class="w-full aspect-square object-cover" />
        </div>
        ${p.images && p.images.length > 1 ? `
          <div class="flex gap-2 mt-3 overflow-x-auto">
            ${p.images.map((i, idx) => `
              <img src="${i}" onclick="document.getElementById('mainImg').src='${i}'"
                class="w-20 h-20 object-cover rounded-lg border-2 ${idx === 0 ? 'border-brand-500' : 'border-slate-200'} cursor-pointer hover:border-brand-400" />
            `).join('')}
          </div>
        ` : ''}
      </div>

      <div>
        ${cat ? `<div class="text-sm text-brand-600 font-semibold mb-2">${cat.icon || ''} ${cat.name}</div>` : ''}
        <h1 class="text-2xl md:text-3xl font-extrabold mb-3 text-slate-800">${p.name}</h1>
        ${p.shortDescription ? `<p class="text-slate-600 mb-4 whitespace-pre-line">${p.shortDescription}</p>` : ''}

        <div class="flex items-center gap-3 flex-wrap mb-1">${priceHtml}</div>
        ${isContact ? '' : `<div class="text-xs text-slate-500 italic mb-5 pb-5 border-b border-slate-200">(Giá trên ${p.vatIncluded ? "đã" : "chưa"} bao gồm VAT)</div>`}
        ${isContact ? '<div class="mb-5 pb-5 border-b border-slate-200"></div>' : ''}

        <div class="space-y-2 mb-5 text-sm">
          <div class="flex items-center gap-2">
            <span class="text-slate-500 w-28">Tình trạng:</span>
            ${p.stock > 0
              ? `<span class="text-emerald-600 font-semibold">● Còn hàng (${p.stock})</span>`
              : `<span class="text-amber-600 font-semibold">● Liên hệ để đặt</span>`}
          </div>
          ${p.model ? `<div class="flex items-center gap-2">
            <span class="text-slate-500 w-28">Model:</span>
            <span class="font-mono text-slate-800 font-semibold">${p.model}</span>
          </div>` : ''}
          ${p.brand ? `<div class="flex items-center gap-2">
            <span class="text-slate-500 w-28">Hãng:</span>
            <span class="font-semibold text-slate-800">${p.brand}</span>
          </div>` : ''}
          ${p.origin ? `<div class="flex items-center gap-2">
            <span class="text-slate-500 w-28">Xuất xứ:</span>
            <span class="text-slate-800">${p.origin}</span>
          </div>` : ''}
          ${p.sku ? `<div class="flex items-center gap-2">
            <span class="text-slate-500 w-28">Mã SP:</span>
            <span class="font-mono text-brand-700 font-semibold">${p.sku}</span>
          </div>` : ''}
        </div>

        ${(p.tags && p.tags.length) ? `
          <div class="flex flex-wrap gap-1.5 mb-5">
            ${p.tags.map(t => `<span class="text-xs bg-purple-50 text-brand-700 border border-purple-200 px-2 py-1 rounded-full">#${t}</span>`).join('')}
          </div>
        ` : ''}

        <a href="mailto:contact@learntoleap.vn?subject=${encodeURIComponent('Liên hệ đặt sản phẩm: ' + p.name + (p.sku ? ' (' + p.sku + ')' : ''))}&body=${encodeURIComponent('Tôi quan tâm đến sản phẩm: ' + p.name + (p.sku ? '\nMã: ' + p.sku : ''))}"
          class="block text-center bg-gradient-to-r from-accent-500 to-brand-600 hover:opacity-90 text-white font-semibold py-3.5 rounded-lg shadow-lg shadow-purple-200 mb-3">
          📧 Liên hệ đặt sản phẩm
        </a>
        <a href="index.html" class="block text-center border-2 border-brand-200 text-brand-700 font-semibold py-2.5 rounded-lg hover:bg-purple-50">← Xem sản phẩm khác</a>
      </div>
    </div>

    ${p.description ? `
      <div class="mt-10 bg-white border border-purple-100 rounded-xl p-6 shadow-sm">
        <h2 class="text-xl font-bold mb-4 text-slate-800 flex items-center gap-2">📋 Mô tả chi tiết</h2>
        <div id="descBox" class="desc-collapsed">
          <div class="prose prose-sm max-w-none text-slate-700 whitespace-pre-line leading-relaxed">${p.description}</div>
        </div>
        <button id="descToggle" onclick="toggleDesc()" class="hidden mt-3 text-brand-700 hover:text-brand-800 font-semibold text-sm inline-flex items-center gap-1">
          <span id="descToggleLabel">Xem thêm</span> <span id="descToggleIcon">▼</span>
        </button>
      </div>
    ` : ''}

    ${relatedHtml(p, data)}
  `;

  // Show "Xem thêm" only if description is actually taller than the collapsed max
  requestAnimationFrame(() => {
    const box = document.getElementById('descBox');
    const btn = document.getElementById('descToggle');
    if (!box || !btn) return;
    if (box.scrollHeight - 4 > box.clientHeight) btn.classList.remove('hidden');
  });
}

function toggleDesc() {
  const box = document.getElementById('descBox');
  const label = document.getElementById('descToggleLabel');
  const icon = document.getElementById('descToggleIcon');
  const collapsed = box.classList.toggle('desc-collapsed');
  label.textContent = collapsed ? 'Xem thêm' : 'Thu gọn';
  icon.textContent = collapsed ? '▼' : '▲';
  if (collapsed) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function relatedHtml(current, data) {
  // Match storefront order: oldest → newest
  const related = data.products.slice().reverse()
    .filter(p => p.id !== current.id && p.category === current.category)
    .slice(0, 4);
  if (!related.length) return '';
  return `
    <div class="mt-10">
      <h2 class="text-xl font-bold mb-4 text-slate-800">Sản phẩm cùng danh mục</h2>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
        ${related.map(p => {
          const img = (p.images && p.images[0]) || 'https://placehold.co/400x400/e2e8f0/64748b?text=No+Image';
          const priceTxt = p.priceMode === 'contact' ? 'Liên hệ' : fmtVND(p.price);
          return `
            <a href="${productUrl(p)}" class="block bg-white rounded-lg border border-slate-100 hover:shadow-md transition overflow-hidden">
              <img src="${img}" class="w-full aspect-square object-cover" loading="lazy" />
              <div class="p-3">
                <div class="text-sm font-semibold text-slate-800 line-clamp-2 min-h-[2.5rem]">${p.name}</div>
                <div class="text-sm font-bold text-brand-700 mt-1">${priceTxt}</div>
              </div>
            </a>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

loadProduct();
