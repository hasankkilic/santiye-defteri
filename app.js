/* ============================================================
   Şantiye Defteri — Web Sürümü
   Saf JavaScript, kurulum gerektirmez. Veriler tarayıcıda
   (localStorage) saklanır. Hava durumu Open-Meteo (anahtarsız).
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Sabitler ---------- */
  const STORAGE_KEY = 'santiyeDefteri_v1';

  const PERSONNEL_CATEGORIES = [
    'Mühendis', 'Şantiye Şefi', 'Formen', 'Usta', 'Kalfa',
    'Düz İşçi', 'Operatör', 'Şoför', 'Taşeron', 'Güvenlik', 'Diğer'
  ];
  const EXPENSE_CATEGORIES = [
    'Malzeme', 'İşçilik', 'Ekipman Kirası', 'Yakıt', 'Nakliye',
    'Yemek / İaşe', 'Taşeron Hakedişi', 'Resmi / Harç', 'Diğer'
  ];
  const VISITOR_PURPOSES = [
    'Denetim', 'Kontrol Teşkilatı', 'Müşteri / Mal Sahibi',
    'Tedarikçi', 'Belediye / Resmi', 'Taşeron', 'Ziyaret', 'Diğer'
  ];

  const MONTHS_SHORT = ['Oca','Şub','Mar','Nis','May','Haz','Tem','Ağu','Eyl','Eki','Kas','Ara'];
  const MONTHS_LONG = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];

  /* ---------- Yardımcılar ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function fmtDate(iso, long) {
    if (!iso) return '-';
    const [y, m, d] = iso.split('-').map(Number);
    if (!y) return iso;
    const mo = long ? MONTHS_LONG[m - 1] : MONTHS_SHORT[m - 1];
    return `${d} ${mo} ${y}`;
  }
  function dayNum(iso) { return iso ? Number(iso.split('-')[2]) : ''; }
  function monthShort(iso) { return iso ? MONTHS_SHORT[Number(iso.split('-')[1]) - 1] : ''; }
  const moneyFmt = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 2 });
  function fmtMoney(n) { return moneyFmt.format(Number(n) || 0); }
  function fmtNum(n) { return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(Number(n) || 0); }
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function num(v) { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; }

  let toastTimer;
  function toast(msg, type) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast' + (type ? ' ' + type : '');
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  function weatherInfo(code) {
    const c = Number(code);
    const map = [
      [[0], '☀️', 'Açık'],
      [[1], '🌤️', 'Az Bulutlu'],
      [[2], '⛅', 'Parçalı Bulutlu'],
      [[3], '☁️', 'Çok Bulutlu'],
      [[45, 48], '🌫️', 'Sisli'],
      [[51, 53, 55], '🌦️', 'Çiseli'],
      [[56, 57, 66, 67], '🌧️', 'Donan Yağmur'],
      [[61, 63, 65], '🌧️', 'Yağmurlu'],
      [[71, 73, 75, 77], '❄️', 'Karlı'],
      [[80, 81, 82], '🌦️', 'Sağanak'],
      [[85, 86], '🌨️', 'Kar Sağanağı'],
      [[95, 96, 99], '⛈️', 'Gök Gürültülü'],
    ];
    for (const [codes, icon, text] of map) if (codes.includes(c)) return { icon, text };
    return { icon: '🌡️', text: 'Bilinmiyor' };
  }

  /* ---------- Veri Katmanı ---------- */
  let DB;

  function blankDB() {
    return { meta: { version: 1, seeded: false }, activeProjectId: null,
      projects: [], reports: [], personnel: [], equipment: [], expenses: [], visitors: [] };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      DB = raw ? JSON.parse(raw) : blankDB();
    } catch (e) { DB = blankDB(); }
    // alanların varlığını garanti et
    const base = blankDB();
    for (const k in base) if (DB[k] === undefined) DB[k] = base[k];
    if (!DB.meta.seeded) seed();
    if (!DB.activeProjectId && DB.projects[0]) DB.activeProjectId = DB.projects[0].id;
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(DB)); }
    catch (e) { toast('Kaydetme hatası: depolama dolu olabilir', 'err'); }
  }

  function seed() {
    const pid = uid();
    DB.projects.push({ id: pid, name: 'Örnek Şantiye — A Blok', location: 'İstanbul, Başakşehir',
      contractor: 'Demir İnşaat A.Ş.', startDate: '2026-03-01', createdAt: Date.now() });
    DB.activeProjectId = pid;
    const t = todayISO();
    DB.reports.push({ id: uid(), projectId: pid, date: t, weatherTemp: 24, weatherCode: 1,
      workDone: 'Bodrum kat kalıp işleri devam etti. Demir donatı %70 tamamlandı.',
      notes: 'Beton dökümü için yarın pompa ayarlandı.', createdAt: Date.now() });
    DB.personnel.push(
      { id: uid(), projectId: pid, date: t, category: 'Düz İşçi', name: '', count: 12, hours: 9, note: '' },
      { id: uid(), projectId: pid, date: t, category: 'Usta', name: '', count: 4, hours: 9, note: 'Kalıpçı' },
      { id: uid(), projectId: pid, date: t, category: 'Mühendis', name: 'Hasan K.', count: 1, hours: 9, note: 'Saha kontrol' }
    );
    DB.equipment.push(
      { id: uid(), projectId: pid, date: t, name: 'Ekskavatör (CAT 320)', hours: 6, hourlyCost: 1500, note: 'Kazı' },
      { id: uid(), projectId: pid, date: t, name: 'Vinç (Kule)', hours: 8, hourlyCost: 900, note: '' }
    );
    DB.expenses.push(
      { id: uid(), projectId: pid, date: t, category: 'Malzeme', description: 'İnşaat demiri 5 ton', amount: 95000 },
      { id: uid(), projectId: pid, date: t, category: 'Yakıt', description: 'Mazot (iş makinaları)', amount: 8500 }
    );
    DB.visitors.push(
      { id: uid(), projectId: pid, date: t, name: 'Ahmet Yılmaz', company: 'Kontrol Teşkilatı', purpose: 'Denetim', timeIn: '10:30' }
    );
    DB.meta.seeded = true;
    save();
  }

  function activeProject() { return DB.projects.find(p => p.id === DB.activeProjectId) || null; }
  function listFor(type) {
    return (DB[type] || []).filter(x => x.projectId === DB.activeProjectId)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
  }
  function getItem(type, id) { return (DB[type] || []).find(x => x.id === id); }
  function removeItem(type, id) {
    DB[type] = DB[type].filter(x => x.id !== id); save();
  }

  /* ---------- Entity Tanımları (form üretimi için) ---------- */
  const ENTITIES = {
    projects: {
      title: 'Şantiye', global: true,
      fields: [
        { key: 'name', label: 'Şantiye Adı', type: 'text', required: true, ph: 'Örn: A Blok İnşaatı' },
        { key: 'location', label: 'Konum / Adres', type: 'text', ph: 'İl, ilçe veya adres' },
        { key: 'contractor', label: 'Müteahhit / Firma', type: 'text' },
        { key: 'startDate', label: 'Başlangıç Tarihi', type: 'date' },
      ],
    },
    reports: {
      title: 'Günlük Rapor',
      fields: [
        { key: 'date', label: 'Tarih', type: 'date', required: true, default: todayISO },
        { key: 'weather', label: 'Hava Durumu', type: 'weather' },
        { key: 'workDone', label: 'Yapılan İşler', type: 'textarea', ph: 'Gün içinde tamamlanan/işlenen işler...' },
        { key: 'notes', label: 'Notlar / Uyarılar', type: 'textarea', ph: 'Gecikme, malzeme eksiği, iş güvenliği notu...' },
      ],
    },
    personnel: {
      title: 'Personel Kaydı',
      fields: [
        { key: 'date', label: 'Tarih', type: 'date', required: true, default: todayISO },
        { key: 'category', label: 'Kategori', type: 'select', options: PERSONNEL_CATEGORIES, required: true },
        { key: 'count', label: 'Kişi Sayısı', type: 'number', required: true, default: () => 1 },
        { key: 'hours', label: 'Çalışma Saati (kişi başı)', type: 'number', default: () => 8 },
        { key: 'name', label: 'İsim (opsiyonel)', type: 'text', ph: 'Tekil kişi ise adı' },
        { key: 'note', label: 'Açıklama', type: 'text' },
      ],
    },
    equipment: {
      title: 'Ekipman Kaydı',
      fields: [
        { key: 'date', label: 'Tarih', type: 'date', required: true, default: todayISO },
        { key: 'name', label: 'Ekipman / Makine', type: 'text', required: true, ph: 'Örn: Ekskavatör, Vinç, Kamyon' },
        { key: 'hours', label: 'Çalışma Saati', type: 'number', required: true, default: () => 0 },
        { key: 'hourlyCost', label: 'Saatlik Maliyet (₺)', type: 'number', default: () => 0 },
        { key: 'note', label: 'Açıklama', type: 'text' },
      ],
    },
    expenses: {
      title: 'Harcama',
      fields: [
        { key: 'date', label: 'Tarih', type: 'date', required: true, default: todayISO },
        { key: 'category', label: 'Kategori', type: 'select', options: EXPENSE_CATEGORIES, required: true },
        { key: 'description', label: 'Açıklama', type: 'text', required: true, ph: 'Harcama kalemi' },
        { key: 'amount', label: 'Tutar (₺)', type: 'number', required: true, default: () => 0 },
      ],
    },
    visitors: {
      title: 'Ziyaretçi',
      fields: [
        { key: 'date', label: 'Tarih', type: 'date', required: true, default: todayISO },
        { key: 'name', label: 'Ad Soyad', type: 'text', required: true },
        { key: 'company', label: 'Firma / Kurum', type: 'text' },
        { key: 'purpose', label: 'Geliş Amacı', type: 'select', options: VISITOR_PURPOSES },
        { key: 'timeIn', label: 'Geliş Saati', type: 'time' },
      ],
    },
  };

  /* ---------- Modal ---------- */
  function openModal(title, bodyHtml) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = bodyHtml;
    $('#modal').hidden = false;
  }
  function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; }

  /* ---------- Form Üretimi ---------- */
  function fieldHtml(f, val) {
    const v = val == null ? '' : val;
    const req = f.required ? 'required' : '';
    const ph = f.ph ? `placeholder="${escapeHtml(f.ph)}"` : '';
    let input = '';
    if (f.type === 'textarea') {
      input = `<textarea name="${f.key}" ${ph} ${req}>${escapeHtml(v)}</textarea>`;
    } else if (f.type === 'select') {
      const opts = f.options.map(o => `<option ${o === v ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('');
      input = `<select name="${f.key}" ${req}><option value="">Seçiniz...</option>${opts}</select>`;
    } else if (f.type === 'number') {
      input = `<input type="number" step="any" min="0" name="${f.key}" value="${escapeHtml(v)}" ${ph} ${req} />`;
    } else if (f.type === 'date') {
      input = `<input type="date" name="${f.key}" value="${escapeHtml(v)}" ${req} />`;
    } else if (f.type === 'time') {
      input = `<input type="time" name="${f.key}" value="${escapeHtml(v)}" ${req} />`;
    } else {
      input = `<input type="text" name="${f.key}" value="${escapeHtml(v)}" ${ph} ${req} />`;
    }
    return `<div class="field ${f.full ? 'full' : ''}"><label>${escapeHtml(f.label)}${f.required ? ' *' : ''}</label>${input}</div>`;
  }

  function weatherFieldHtml(item) {
    const temp = item.weatherTemp != null ? item.weatherTemp : '';
    const code = item.weatherCode != null ? item.weatherCode : '';
    const info = code !== '' ? weatherInfo(code) : null;
    return `
      <div class="field full">
        <label>Hava Durumu</label>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <button type="button" class="btn btn-sm btn-blue" id="weatherBtn">📍 Konumdan Al</button>
          <input type="number" step="any" name="weatherTemp" value="${escapeHtml(temp)}" placeholder="°C" style="width:90px" />
          <select name="weatherCode" style="max-width:200px">
            <option value="">Durum seç...</option>
            ${[0,1,2,3,45,51,61,71,80,95].map(c => {
              const wi = weatherInfo(c);
              return `<option value="${c}" ${String(c)===String(code)?'selected':''}>${wi.icon} ${wi.text}</option>`;
            }).join('')}
          </select>
          <span id="weatherPreview" class="text-soft" style="font-size:13px">${info ? info.icon + ' ' + info.text : ''}</span>
        </div>
        <span class="hint">Konum izni verilirse sıcaklık ve durum otomatik doldurulur.</span>
      </div>`;
  }

  function openForm(type, id) {
    const cfg = ENTITIES[type];
    const item = id ? Object.assign({}, getItem(type, id)) : {};
    if (!id) cfg.fields.forEach(f => { if (f.default && item[f.key] === undefined) item[f.key] = typeof f.default === 'function' ? f.default() : f.default; });

    const body = cfg.fields.map(f => {
      if (f.type === 'weather') return weatherFieldHtml(item);
      return fieldHtml(f, item[f.key]);
    }).join('');

    const html = `
      <form id="entityForm" class="form-grid cols-2">
        ${body}
        <div class="form-actions full">
          <button type="button" class="btn" id="cancelForm">İptal</button>
          <button type="submit" class="btn btn-primary">${id ? 'Güncelle' : 'Kaydet'}</button>
        </div>
      </form>`;

    openModal((id ? 'Düzenle — ' : 'Yeni ') + cfg.title, html);
    const form = $('#entityForm');
    $('#cancelForm').onclick = closeModal;

    // Hava durumu butonu
    const wBtn = $('#weatherBtn');
    if (wBtn) wBtn.onclick = () => autoWeather(form);

    form.onsubmit = (e) => {
      e.preventDefault();
      const data = id ? getItem(type, id) : { id: uid(), createdAt: Date.now() };
      if (!cfg.global) data.projectId = DB.activeProjectId;
      const fd = new FormData(form);
      cfg.fields.forEach(f => {
        if (f.type === 'weather') {
          const tv = fd.get('weatherTemp'); const cv = fd.get('weatherCode');
          data.weatherTemp = tv === '' || tv == null ? null : num(tv);
          data.weatherCode = cv === '' || cv == null ? null : Number(cv);
        } else if (f.type === 'number') {
          data[f.key] = num(fd.get(f.key));
        } else {
          data[f.key] = (fd.get(f.key) || '').toString().trim();
        }
      });
      // doğrulama
      for (const f of cfg.fields) {
        if (f.required && f.type !== 'weather' && (data[f.key] === '' || data[f.key] == null)) {
          toast(`"${f.label}" zorunlu`, 'err'); return;
        }
      }
      if (!id) DB[type].push(data);
      save();
      closeModal();
      toast(id ? 'Güncellendi' : 'Kaydedildi', 'ok');
      if (type === 'projects') { refreshProjectSelect(); if (!DB.activeProjectId) DB.activeProjectId = data.id; }
      render();
    };
  }

  async function autoWeather(form) {
    const btn = $('#weatherBtn');
    if (!navigator.geolocation) { toast('Tarayıcı konum desteklemiyor', 'err'); return; }
    btn.textContent = '⏳ Alınıyor...'; btn.disabled = true;
    try {
      const pos = await new Promise((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, { timeout: 10000, enableHighAccuracy: false }));
      const { latitude, longitude } = pos.coords;
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code`;
      const r = await fetch(url);
      const j = await r.json();
      const temp = Math.round(j.current.temperature_2m);
      const code = j.current.weather_code;
      form.querySelector('[name=weatherTemp]').value = temp;
      const sel = form.querySelector('[name=weatherCode]');
      // en yakın listelenmiş kodu seç, yoksa ekle
      if (![...sel.options].some(o => o.value === String(code))) {
        const wi = weatherInfo(code);
        sel.add(new Option(`${wi.icon} ${wi.text}`, String(code)));
      }
      sel.value = String(code);
      const wi = weatherInfo(code);
      $('#weatherPreview').textContent = `${wi.icon} ${wi.text}, ${temp}°C`;
      toast('Hava durumu alındı', 'ok');
    } catch (e) {
      toast('Hava durumu alınamadı (izin/bağlantı)', 'err');
    } finally { btn.textContent = '📍 Konumdan Al'; btn.disabled = false; }
  }

  function confirmDelete(type, id) {
    const html = `
      <p>Bu kaydı silmek istediğinize emin misiniz? Bu işlem geri alınamaz.</p>
      <div class="form-actions">
        <button class="btn" id="cancelDel">Vazgeç</button>
        <button class="btn btn-danger" id="doDel">Sil</button>
      </div>`;
    openModal('Kaydı Sil', html);
    $('#cancelDel').onclick = closeModal;
    $('#doDel').onclick = () => {
      removeItem(type, id);
      // projeyi silersek aktif projeyi güncelle
      if (type === 'projects') {
        if (DB.activeProjectId === id) DB.activeProjectId = DB.projects[0] ? DB.projects[0].id : null;
        refreshProjectSelect();
      }
      closeModal(); toast('Silindi', 'ok'); render();
    };
  }

  /* ---------- Hesaplamalar ---------- */
  function sumExpenses(items) { return items.reduce((s, x) => s + num(x.amount), 0); }
  function equipmentCost(x) { return num(x.hours) * num(x.hourlyCost); }
  function inMonth(iso, ym) { return iso && iso.slice(0, 7) === ym; }
  function thisMonthYM() { return todayISO().slice(0, 7); }

  /* ---------- Görünümler ---------- */
  function pageHead(title, sub, actionsHtml) {
    return `<div class="page-head">
      <div><h1>${escapeHtml(title)}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>
      <div class="spacer"></div>${actionsHtml || ''}</div>`;
  }

  function noProjectsHtml() {
    return pageHead('Şantiye Defteri', 'Başlamak için bir şantiye oluşturun') + `
      <div class="panel"><div class="empty">
        <div class="big">🏗️</div>
        <p><strong>Henüz şantiye yok</strong></p>
        <p>İlk şantiyenizi oluşturarak günlük kayıt tutmaya başlayın.</p>
        <p style="margin-top:14px"><button class="btn btn-primary" onclick="window.__newProject()">+ Yeni Şantiye</button></p>
      </div></div>`;
  }

  function renderDashboard() {
    const t = todayISO(); const ym = thisMonthYM();
    const persToday = listFor('personnel').filter(x => x.date === t);
    const persCount = persToday.reduce((s, x) => s + num(x.count), 0);
    const equipToday = listFor('equipment').filter(x => x.date === t);
    const equipHours = equipToday.reduce((s, x) => s + num(x.hours), 0);
    const expMonth = listFor('expenses').filter(x => inMonth(x.date, ym));
    const expMonthTotal = sumExpenses(expMonth);
    const expToday = sumExpenses(listFor('expenses').filter(x => x.date === t));
    const visToday = listFor('visitors').filter(x => x.date === t).length;
    const reports = listFor('reports');
    const lastReport = reports[0];
    const wi = lastReport && lastReport.weatherCode != null ? weatherInfo(lastReport.weatherCode) : null;

    // harcama kategori dağılımı (bu ay)
    const byCat = {};
    expMonth.forEach(x => { byCat[x.category || 'Diğer'] = (byCat[x.category || 'Diğer'] || 0) + num(x.amount); });
    const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const catMax = catRows.length ? catRows[0][1] : 1;

    const p = activeProject();
    const sub = `${escapeHtml(p.name)}${p.location ? ' • ' + escapeHtml(p.location) : ''}`;

    let html = pageHead('Özet', sub,
      `<button class="btn btn-primary" onclick="window.__openForm('reports')">+ Günlük Rapor</button>`);

    html += `<div class="cards">
      <div class="stat-card"><div class="ico">👷</div><div class="label">Bugün Personel</div><div class="value">${persCount} <small>kişi</small></div></div>
      <div class="stat-card"><div class="ico">🚜</div><div class="label">Bugün Ekipman Saati</div><div class="value">${fmtNum(equipHours)} <small>saat</small></div></div>
      <div class="stat-card"><div class="ico">💰</div><div class="label">Bu Ay Harcama</div><div class="value" style="font-size:22px">${fmtMoney(expMonthTotal)}</div></div>
      <div class="stat-card"><div class="ico">🚪</div><div class="label">Bugün Ziyaretçi</div><div class="value">${visToday}</div></div>
      ${wi ? `<div class="stat-card weather-card"><div class="ico">${wi.icon}</div><div class="label">Son Rapor Havası</div><div class="value">${lastReport.weatherTemp != null ? lastReport.weatherTemp + '°C' : wi.text}</div><div class="meta">${wi.text} • ${fmtDate(lastReport.date)}</div></div>` : ''}
    </div>`;

    // Bugünün harcaması + kategori dağılımı
    html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:18px" class="dash-grid">`;
    html += `<div class="panel">
      <div class="panel-head">💸 Bu Ay Harcama Dağılımı<span class="spacer"></span><span class="text-soft" style="font-weight:600;font-size:13px">${MONTHS_LONG[Number(ym.slice(5))-1]} ${ym.slice(0,4)}</span></div>
      <div class="panel-body">${catRows.length ? catRows.map(([c, v]) => `
        <div class="mini-row">
          <span class="dot" style="background:${catColor(c)}"></span>
          <span style="min-width:120px">${escapeHtml(c)}</span>
          <div style="flex:1;height:8px;background:var(--surface-2);border-radius:99px;overflow:hidden;margin:0 8px">
            <div style="height:100%;width:${Math.max(4,(v/catMax)*100)}%;background:${catColor(c)}"></div>
          </div>
          <strong style="min-width:110px;text-align:right">${fmtMoney(v)}</strong>
        </div>`).join('') : emptyMini('Bu ay harcama kaydı yok')}</div>
    </div>`;

    // Son raporlar
    html += `<div class="panel">
      <div class="panel-head">📝 Son Raporlar<span class="spacer"></span><a class="btn btn-sm btn-ghost" href="#reports">Tümü →</a></div>
      <div class="panel-body">${reports.length ? reports.slice(0, 5).map(r => `
        <div class="mini-row">
          <span class="badge badge-amber">${fmtDate(r.date)}</span>
          <span class="spacer"></span>
          <span class="text-soft" style="max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(r.workDone || '—')}</span>
        </div>`).join('') : emptyMini('Henüz rapor yok')}</div>
    </div>`;
    html += `</div>`;

    return html;
  }

  function catColor(c) {
    const colors = ['#f59e0b','#2563eb','#16a34a','#dc2626','#7c3aed','#0891b2','#db2777','#65a30d','#ea580c'];
    let h = 0; for (let i = 0; i < c.length; i++) h = (h * 31 + c.charCodeAt(i)) % colors.length;
    return colors[h];
  }
  function emptyMini(text) {
    return `<div class="empty" style="padding:28px"><p>${escapeHtml(text)}</p></div>`;
  }
  function emptyState(icon, title, desc, btn) {
    return `<div class="empty"><div class="big">${icon}</div><p><strong>${escapeHtml(title)}</strong></p><p>${escapeHtml(desc)}</p>${btn ? `<p style="margin-top:14px">${btn}</p>` : ''}</div>`;
  }

  function renderReports() {
    const items = listFor('reports');
    let html = pageHead('Günlük Rapor', `${items.length} kayıt`,
      `<button class="btn btn-primary" onclick="window.__openForm('reports')">+ Yeni Rapor</button>`);
    html += `<div class="panel"><div class="panel-body" style="padding:0">`;
    if (!items.length) {
      html += emptyState('📝', 'Henüz rapor yok', 'İlk günlük raporunuzu ekleyin.',
        `<button class="btn btn-primary" onclick="window.__openForm('reports')">+ Yeni Rapor</button>`);
    } else {
      html += items.map(r => {
        const wi = r.weatherCode != null ? weatherInfo(r.weatherCode) : null;
        return `<div class="report-item">
          <div class="report-date"><div class="d">${dayNum(r.date)}</div><div class="m">${monthShort(r.date)}</div></div>
          <div class="report-main">
            <div class="title">${escapeHtml(r.workDone || 'Günlük rapor')}</div>
            ${r.notes ? `<div class="desc">📌 ${escapeHtml(r.notes)}</div>` : ''}
            <div class="report-meta">
              ${wi ? `<span class="badge badge-blue">${wi.icon} ${wi.text}${r.weatherTemp != null ? ' ' + r.weatherTemp + '°C' : ''}</span>` : ''}
              <span class="badge badge-gray">${fmtDate(r.date, true)}</span>
            </div>
          </div>
          <div class="row-actions">
            <button class="btn btn-sm" onclick="window.__openForm('reports','${r.id}')">Düzenle</button>
            <button class="btn btn-sm btn-danger" onclick="window.__del('reports','${r.id}')">Sil</button>
          </div>
        </div>`;
      }).join('');
    }
    html += `</div></div>`;
    return html;
  }

  function tableView(type, columns, rowsFn, headTitle, icon) {
    const items = listFor(type);
    let html = pageHead(headTitle, `${items.length} kayıt`,
      `<button class="btn btn-primary" onclick="window.__openForm('${type}')">+ Yeni</button>`);
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState(icon, 'Kayıt yok', 'İlk kaydı eklemek için "Yeni" butonuna basın.',
        `<button class="btn btn-primary" onclick="window.__openForm('${type}')">+ Yeni</button>`);
    } else {
      html += `<table class="data"><thead><tr>${columns.map(c => `<th class="${c.num ? 'num' : ''}">${c.label}</th>`).join('')}<th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => `<tr>${rowsFn(x)}<td class="num"><div class="row-actions">
        <button class="btn btn-sm" onclick="window.__openForm('${type}','${x.id}')">Düzenle</button>
        <button class="btn btn-sm btn-danger" onclick="window.__del('${type}','${x.id}')">Sil</button>
      </div></td></tr>`).join('');
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderPersonnel() {
    const items = listFor('personnel');
    const total = items.reduce((s, x) => s + num(x.count), 0);
    const todayCount = items.filter(x => x.date === todayISO()).reduce((s, x) => s + num(x.count), 0);
    let html = pageHead('Personel', `Bugün ${todayCount} kişi • Toplam kayıt ${items.length}`,
      `<button class="btn btn-primary" onclick="window.__openForm('personnel')">+ Personel Ekle</button>`);
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState('👷', 'Personel kaydı yok', 'Sahadaki ekibi kategoriye göre kaydedin.',
        `<button class="btn btn-primary" onclick="window.__openForm('personnel')">+ Personel Ekle</button>`);
    } else {
      html += `<table class="data"><thead><tr><th>Tarih</th><th>Kategori</th><th>İsim</th><th class="num">Kişi</th><th class="num">Saat</th><th>Açıklama</th><th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => `<tr>
        <td>${fmtDate(x.date)}</td>
        <td><span class="badge badge-blue">${escapeHtml(x.category || '-')}</span></td>
        <td>${escapeHtml(x.name || '—')}</td>
        <td class="num"><strong>${fmtNum(x.count)}</strong></td>
        <td class="num">${fmtNum(x.hours)}</td>
        <td class="text-soft">${escapeHtml(x.note || '')}</td>
        <td class="num"><div class="row-actions">
          <button class="btn btn-sm" onclick="window.__openForm('personnel','${x.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('personnel','${x.id}')">Sil</button>
        </div></td></tr>`).join('');
      html += `<tr style="background:var(--surface-2)"><td colspan="3"><strong>Toplam</strong></td><td class="num"><strong>${fmtNum(total)}</strong></td><td colspan="3"></td></tr>`;
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderEquipment() {
    const items = listFor('equipment');
    const totalHours = items.reduce((s, x) => s + num(x.hours), 0);
    const totalCost = items.reduce((s, x) => s + equipmentCost(x), 0);
    let html = pageHead('Ekipman', `Toplam ${fmtNum(totalHours)} saat • ${fmtMoney(totalCost)} maliyet`,
      `<button class="btn btn-primary" onclick="window.__openForm('equipment')">+ Ekipman Ekle</button>`);
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState('🚜', 'Ekipman kaydı yok', 'İş makinesi ve ekipman çalışma saatlerini girin.',
        `<button class="btn btn-primary" onclick="window.__openForm('equipment')">+ Ekipman Ekle</button>`);
    } else {
      html += `<table class="data"><thead><tr><th>Tarih</th><th>Ekipman</th><th class="num">Saat</th><th class="num">Saatlik (₺)</th><th class="num">Maliyet</th><th>Açıklama</th><th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => `<tr>
        <td>${fmtDate(x.date)}</td>
        <td><strong>${escapeHtml(x.name || '-')}</strong></td>
        <td class="num">${fmtNum(x.hours)}</td>
        <td class="num">${fmtMoney(x.hourlyCost)}</td>
        <td class="num"><strong>${fmtMoney(equipmentCost(x))}</strong></td>
        <td class="text-soft">${escapeHtml(x.note || '')}</td>
        <td class="num"><div class="row-actions">
          <button class="btn btn-sm" onclick="window.__openForm('equipment','${x.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('equipment','${x.id}')">Sil</button>
        </div></td></tr>`).join('');
      html += `<tr style="background:var(--surface-2)"><td colspan="2"><strong>Toplam</strong></td><td class="num"><strong>${fmtNum(totalHours)}</strong></td><td></td><td class="num"><strong>${fmtMoney(totalCost)}</strong></td><td colspan="2"></td></tr>`;
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderExpenses() {
    const items = listFor('expenses');
    const ym = thisMonthYM();
    const total = sumExpenses(items);
    const monthTotal = sumExpenses(items.filter(x => inMonth(x.date, ym)));
    let html = pageHead('Harcamalar', `Bu ay ${fmtMoney(monthTotal)} • Toplam ${fmtMoney(total)}`,
      `<button class="btn btn-primary" onclick="window.__openForm('expenses')">+ Harcama Ekle</button>`);
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState('💰', 'Harcama kaydı yok', 'Malzeme, işçilik, yakıt gibi giderleri kaydedin.',
        `<button class="btn btn-primary" onclick="window.__openForm('expenses')">+ Harcama Ekle</button>`);
    } else {
      html += `<table class="data"><thead><tr><th>Tarih</th><th>Kategori</th><th>Açıklama</th><th class="num">Tutar</th><th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => `<tr>
        <td>${fmtDate(x.date)}</td>
        <td><span class="badge badge-amber">${escapeHtml(x.category || '-')}</span></td>
        <td>${escapeHtml(x.description || '')}</td>
        <td class="num"><strong>${fmtMoney(x.amount)}</strong></td>
        <td class="num"><div class="row-actions">
          <button class="btn btn-sm" onclick="window.__openForm('expenses','${x.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('expenses','${x.id}')">Sil</button>
        </div></td></tr>`).join('');
      html += `<tr style="background:var(--surface-2)"><td colspan="3"><strong>Genel Toplam</strong></td><td class="num"><strong>${fmtMoney(total)}</strong></td><td></td></tr>`;
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderVisitors() {
    const items = listFor('visitors');
    let html = pageHead('Ziyaretçiler', `${items.length} kayıt`,
      `<button class="btn btn-primary" onclick="window.__openForm('visitors')">+ Ziyaretçi Ekle</button>`);
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState('🚪', 'Ziyaretçi kaydı yok', 'Sahaya gelen denetçi, müşteri ve tedarikçileri kaydedin.',
        `<button class="btn btn-primary" onclick="window.__openForm('visitors')">+ Ziyaretçi Ekle</button>`);
    } else {
      html += `<table class="data"><thead><tr><th>Tarih</th><th>Saat</th><th>Ad Soyad</th><th>Firma / Kurum</th><th>Amaç</th><th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => `<tr>
        <td>${fmtDate(x.date)}</td>
        <td>${escapeHtml(x.timeIn || '—')}</td>
        <td><strong>${escapeHtml(x.name || '-')}</strong></td>
        <td>${escapeHtml(x.company || '—')}</td>
        <td><span class="badge badge-purple">${escapeHtml(x.purpose || '-')}</span></td>
        <td class="num"><div class="row-actions">
          <button class="btn btn-sm" onclick="window.__openForm('visitors','${x.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('visitors','${x.id}')">Sil</button>
        </div></td></tr>`).join('');
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderProjects() {
    let html = pageHead('Şantiyeler', `${DB.projects.length} şantiye`,
      `<button class="btn btn-primary" onclick="window.__newProject()">+ Yeni Şantiye</button>`);
    html += `<div class="cards">`;
    if (!DB.projects.length) {
      html += `</div>` + emptyState('🏗️', 'Şantiye yok', 'İlk şantiyenizi oluşturun.',
        `<button class="btn btn-primary" onclick="window.__newProject()">+ Yeni Şantiye</button>`);
      return html;
    }
    DB.projects.forEach(p => {
      const active = p.id === DB.activeProjectId;
      const counts = ['reports','personnel','equipment','expenses','visitors']
        .map(t => DB[t].filter(x => x.projectId === p.id).length).reduce((a, b) => a + b, 0);
      html += `<div class="stat-card" style="${active ? 'border-color:var(--accent);box-shadow:0 0 0 2px var(--amber-bg)' : ''}">
        <div style="display:flex;align-items:center;gap:8px">
          <span class="ico">🏗️</span>${active ? '<span class="badge badge-amber">Aktif</span>' : ''}
        </div>
        <div class="value" style="font-size:18px;margin-top:10px">${escapeHtml(p.name)}</div>
        <div class="label" style="font-weight:500">${escapeHtml(p.location || '—')}</div>
        ${p.contractor ? `<div class="text-soft" style="font-size:13px;margin-top:4px">${escapeHtml(p.contractor)}</div>` : ''}
        ${p.startDate ? `<div class="text-soft" style="font-size:13px">Başlangıç: ${fmtDate(p.startDate)}</div>` : ''}
        <div class="text-soft" style="font-size:13px;margin-top:6px">${counts} kayıt</div>
        <div class="row-actions" style="margin-top:12px;justify-content:flex-start;gap:6px">
          ${active ? '' : `<button class="btn btn-sm btn-blue" onclick="window.__setProject('${p.id}')">Seç</button>`}
          <button class="btn btn-sm" onclick="window.__openForm('projects','${p.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('projects','${p.id}')">Sil</button>
        </div>
      </div>`;
    });
    html += `</div>`;
    return html;
  }

  function renderExport() {
    const p = activeProject();
    let html = pageHead('Dışa Aktar', `Aktif şantiye: ${escapeHtml(p ? p.name : '-')}`);
    html += `<div class="panel panel-pad">
      <p class="text-soft mt-0">Aktif şantiyenin tüm kayıtlarını rapor olarak dışa aktarın.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:14px">
        <button class="btn btn-danger" onclick="window.__export('pdf')">📄 PDF / Yazdır</button>
        <button class="btn btn-blue" onclick="window.__export('excel')">📊 Excel (CSV)</button>
        <button class="btn" onclick="window.__export('text')">📝 Metin (.txt)</button>
      </div>
      <p class="hint" style="margin-top:14px">PDF için açılan yazdırma penceresinde "Hedef: PDF olarak kaydet" seçeneğini kullanın.</p>
    </div>`;
    html += `<div class="panel panel-pad">
      <h3 class="mt-0">📅 Tarihe Göre Filtreli Aktarım</h3>
      <div class="filter-bar">
        <label>Başlangıç <input type="date" id="expFrom"></label>
        <label>Bitiş <input type="date" id="expTo"></label>
        <button class="btn btn-blue" onclick="window.__exportRange()">📄 Aralığı Yazdır</button>
      </div>
    </div>`;
    return html;
  }

  function renderSettings() {
    let html = pageHead('Ayarlar', 'Yedekleme ve veri yönetimi');
    const stats = ['projects','reports','personnel','equipment','expenses','visitors']
      .map(t => `${DB[t].length} ${({projects:'şantiye',reports:'rapor',personnel:'personel',equipment:'ekipman',expenses:'harcama',visitors:'ziyaretçi'})[t]}`).join(' • ');
    html += `<div class="panel panel-pad">
      <h3 class="mt-0">💾 Yedekleme</h3>
      <p class="text-soft">Tüm verileriniz bu tarayıcıda saklanır. Düzenli olarak yedek almanız önerilir.</p>
      <p class="text-soft" style="font-size:13px">${stats}</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:12px">
        <button class="btn btn-blue" onclick="window.__backup()">⬇️ Yedek İndir (JSON)</button>
        <label class="btn">⬆️ Yedek Yükle<input type="file" id="restoreFile" accept="application/json" hidden></label>
      </div>
    </div>`;
    html += `<div class="panel panel-pad">
      <h3 class="mt-0" style="color:var(--red)">⚠️ Tehlikeli Bölge</h3>
      <p class="text-soft">Tüm verileri kalıcı olarak siler. Önce yedek almanız önerilir.</p>
      <button class="btn btn-danger" onclick="window.__wipe()">🗑️ Tüm Verileri Sil</button>
    </div>`;
    html += `<div class="panel panel-pad">
      <h3 class="mt-0">ℹ️ Hakkında</h3>
      <p class="text-soft mt-0">Şantiye Defteri — Web Sürümü. İnşaat sahaları için dijital günlük defter.
      Personel, ekipman, harcama ve ziyaretçi takibi; otomatik hava durumu ve PDF/Excel dışa aktarma.</p>
    </div>`;
    return html;
  }

  /* ---------- Dışa Aktarma ---------- */
  function buildReportHTML(from, to) {
    const p = activeProject();
    const inRange = (d) => (!from || d >= from) && (!to || d <= to);
    const reports = listFor('reports').filter(x => inRange(x.date)).reverse();
    const pers = listFor('personnel').filter(x => inRange(x.date)).reverse();
    const equip = listFor('equipment').filter(x => inRange(x.date)).reverse();
    const exp = listFor('expenses').filter(x => inRange(x.date)).reverse();
    const vis = listFor('visitors').filter(x => inRange(x.date)).reverse();
    const rangeTxt = from || to ? `${from ? fmtDate(from) : '...'} — ${to ? fmtDate(to) : '...'}` : 'Tüm Kayıtlar';

    const tbl = (head, rows) => rows.length ? `<table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>` : `<p class="muted">Kayıt yok.</p>`;

    return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Şantiye Raporu — ${escapeHtml(p.name)}</title>
    <style>
      body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:32px;font-size:13px}
      h1{font-size:22px;margin:0 0 4px} h2{font-size:16px;margin:26px 0 8px;border-bottom:2px solid #f59e0b;padding-bottom:4px}
      .meta{color:#555;margin-bottom:6px} .muted{color:#888}
      table{width:100%;border-collapse:collapse;margin-top:6px}
      th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}
      th{background:#f3f4f6} .r{text-align:right} tfoot td{font-weight:bold;background:#fafafa}
      .hdr{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #0f172a;padding-bottom:10px}
      @media print{body{margin:12mm}}
    </style></head><body>
    <div class="hdr"><div>
      <h1>🏗️ ${escapeHtml(p.name)}</h1>
      <div class="meta">${escapeHtml(p.location || '')} ${p.contractor ? '• ' + escapeHtml(p.contractor) : ''}</div>
      <div class="meta">Dönem: <strong>${rangeTxt}</strong></div>
    </div><div class="meta" style="text-align:right">Şantiye Defteri<br>Oluşturma: ${fmtDate(todayISO())}</div></div>

    <h2>📝 Günlük Raporlar</h2>
    ${tbl(['Tarih','Hava','Yapılan İşler','Notlar'], reports.map(r => {
      const wi = r.weatherCode != null ? weatherInfo(r.weatherCode) : null;
      return `<tr><td>${fmtDate(r.date)}</td><td>${wi ? wi.text + (r.weatherTemp != null ? ' ' + r.weatherTemp + '°C' : '') : '-'}</td><td>${escapeHtml(r.workDone || '')}</td><td>${escapeHtml(r.notes || '')}</td></tr>`;
    }))}

    <h2>👷 Personel</h2>
    ${tbl(['Tarih','Kategori','İsim','Kişi','Saat','Açıklama'], pers.map(x =>
      `<tr><td>${fmtDate(x.date)}</td><td>${escapeHtml(x.category||'')}</td><td>${escapeHtml(x.name||'')}</td><td class="r">${fmtNum(x.count)}</td><td class="r">${fmtNum(x.hours)}</td><td>${escapeHtml(x.note||'')}</td></tr>`))}

    <h2>🚜 Ekipman</h2>
    ${tbl(['Tarih','Ekipman','Saat','Saatlik','Maliyet','Açıklama'], equip.map(x =>
      `<tr><td>${fmtDate(x.date)}</td><td>${escapeHtml(x.name||'')}</td><td class="r">${fmtNum(x.hours)}</td><td class="r">${fmtMoney(x.hourlyCost)}</td><td class="r">${fmtMoney(equipmentCost(x))}</td><td>${escapeHtml(x.note||'')}</td></tr>`))}

    <h2>💰 Harcamalar</h2>
    ${exp.length ? `<table><thead><tr><th>Tarih</th><th>Kategori</th><th>Açıklama</th><th class="r">Tutar</th></tr></thead><tbody>${exp.map(x =>
      `<tr><td>${fmtDate(x.date)}</td><td>${escapeHtml(x.category||'')}</td><td>${escapeHtml(x.description||'')}</td><td class="r">${fmtMoney(x.amount)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="3">Toplam</td><td class="r">${fmtMoney(sumExpenses(exp))}</td></tr></tfoot></table>` : '<p class="muted">Kayıt yok.</p>'}

    <h2>🚪 Ziyaretçiler</h2>
    ${tbl(['Tarih','Saat','Ad Soyad','Firma/Kurum','Amaç'], vis.map(x =>
      `<tr><td>${fmtDate(x.date)}</td><td>${escapeHtml(x.timeIn||'')}</td><td>${escapeHtml(x.name||'')}</td><td>${escapeHtml(x.company||'')}</td><td>${escapeHtml(x.purpose||'')}</td></tr>`))}
    </body></html>`;
  }

  function exportPDF(from, to) {
    const w = window.open('', '_blank');
    if (!w) { toast('Açılır pencere engellendi', 'err'); return; }
    w.document.write(buildReportHTML(from, to));
    w.document.close();
    setTimeout(() => { w.focus(); w.print(); }, 400);
  }

  function downloadBlob(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvCell(v) { const s = String(v == null ? '' : v).replace(/"/g, '""'); return `"${s}"`; }
  function exportExcel() {
    const p = activeProject();
    const lines = [];
    const add = (arr) => lines.push(arr.map(csvCell).join(';'));
    add([`Şantiye: ${p.name}`]); add([`Konum: ${p.location || ''}`]); lines.push('');
    add(['GÜNLÜK RAPORLAR']); add(['Tarih', 'Hava', 'Sıcaklık', 'Yapılan İşler', 'Notlar']);
    listFor('reports').reverse().forEach(r => { const wi = r.weatherCode != null ? weatherInfo(r.weatherCode).text : ''; add([r.date, wi, r.weatherTemp ?? '', r.workDone, r.notes]); });
    lines.push('');
    add(['PERSONEL']); add(['Tarih', 'Kategori', 'İsim', 'Kişi', 'Saat', 'Açıklama']);
    listFor('personnel').reverse().forEach(x => add([x.date, x.category, x.name, x.count, x.hours, x.note]));
    lines.push('');
    add(['EKİPMAN']); add(['Tarih', 'Ekipman', 'Saat', 'Saatlik Maliyet', 'Toplam Maliyet', 'Açıklama']);
    listFor('equipment').reverse().forEach(x => add([x.date, x.name, x.hours, x.hourlyCost, equipmentCost(x), x.note]));
    lines.push('');
    add(['HARCAMALAR']); add(['Tarih', 'Kategori', 'Açıklama', 'Tutar']);
    listFor('expenses').reverse().forEach(x => add([x.date, x.category, x.description, x.amount]));
    add(['', '', 'TOPLAM', sumExpenses(listFor('expenses'))]);
    lines.push('');
    add(['ZİYARETÇİLER']); add(['Tarih', 'Saat', 'Ad Soyad', 'Firma/Kurum', 'Amaç']);
    listFor('visitors').reverse().forEach(x => add([x.date, x.timeIn, x.name, x.company, x.purpose]));
    const csv = '﻿' + lines.join('\r\n'); // BOM -> Excel Türkçe karakter
    downloadBlob(csv, `santiye-${slug(p.name)}.csv`, 'text/csv;charset=utf-8');
    toast('Excel (CSV) indirildi', 'ok');
  }

  function exportText() {
    const p = activeProject();
    const L = [];
    L.push('=================================================');
    L.push(`  ŞANTİYE DEFTERİ — ${p.name}`);
    if (p.location) L.push(`  Konum: ${p.location}`);
    if (p.contractor) L.push(`  Müteahhit: ${p.contractor}`);
    L.push(`  Rapor Tarihi: ${fmtDate(todayISO(), true)}`);
    L.push('=================================================\n');
    const sec = (t) => { L.push(`\n--- ${t} ---`); };
    sec('GÜNLÜK RAPORLAR');
    listFor('reports').reverse().forEach(r => {
      const wi = r.weatherCode != null ? ` [${weatherInfo(r.weatherCode).text}${r.weatherTemp != null ? ' ' + r.weatherTemp + '°C' : ''}]` : '';
      L.push(`\n• ${fmtDate(r.date)}${wi}`);
      if (r.workDone) L.push(`  İşler: ${r.workDone}`);
      if (r.notes) L.push(`  Not: ${r.notes}`);
    });
    sec('PERSONEL');
    listFor('personnel').reverse().forEach(x => L.push(`• ${fmtDate(x.date)} — ${x.category}: ${x.count} kişi${x.name ? ' ('+x.name+')' : ''}, ${x.hours} saat ${x.note ? '— '+x.note : ''}`));
    sec('EKİPMAN');
    listFor('equipment').reverse().forEach(x => L.push(`• ${fmtDate(x.date)} — ${x.name}: ${x.hours} saat, maliyet ${fmtMoney(equipmentCost(x))} ${x.note ? '— '+x.note : ''}`));
    sec('HARCAMALAR');
    listFor('expenses').reverse().forEach(x => L.push(`• ${fmtDate(x.date)} — [${x.category}] ${x.description}: ${fmtMoney(x.amount)}`));
    L.push(`  TOPLAM: ${fmtMoney(sumExpenses(listFor('expenses')))}`);
    sec('ZİYARETÇİLER');
    listFor('visitors').reverse().forEach(x => L.push(`• ${fmtDate(x.date)} ${x.timeIn || ''} — ${x.name} (${x.company || '-'}) — ${x.purpose || ''}`));
    downloadBlob(L.join('\n'), `santiye-${slug(p.name)}.txt`, 'text/plain;charset=utf-8');
    toast('Metin dosyası indirildi', 'ok');
  }

  function slug(s) { return String(s || 'rapor').toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40); }

  function backup() {
    downloadBlob(JSON.stringify(DB, null, 2), `santiye-defteri-yedek-${todayISO()}.json`, 'application/json');
    toast('Yedek indirildi', 'ok');
  }
  function restore(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data.projects) throw new Error('Geçersiz dosya');
        DB = Object.assign(blankDB(), data);
        save(); refreshProjectSelect(); render();
        toast('Yedek geri yüklendi', 'ok');
      } catch (e) { toast('Geçersiz yedek dosyası', 'err'); }
    };
    reader.readAsText(file);
  }
  function wipe() {
    const html = `<p>TÜM şantiyeler ve kayıtlar kalıcı olarak silinecek. Emin misiniz?</p>
      <div class="form-actions"><button class="btn" id="cancelWipe">Vazgeç</button>
      <button class="btn btn-danger" id="doWipe">Evet, hepsini sil</button></div>`;
    openModal('Tüm Verileri Sil', html);
    $('#cancelWipe').onclick = closeModal;
    $('#doWipe').onclick = () => { localStorage.removeItem(STORAGE_KEY); DB = blankDB(); DB.meta.seeded = true; save(); closeModal(); refreshProjectSelect(); location.hash = '#dashboard'; render(); toast('Tüm veriler silindi', 'ok'); };
  }

  /* ---------- Router ---------- */
  const VIEWS = {
    dashboard: renderDashboard, reports: renderReports, personnel: renderPersonnel,
    equipment: renderEquipment, expenses: renderExpenses, visitors: renderVisitors,
    projects: renderProjects, export: renderExport, settings: renderSettings,
  };

  function currentView() {
    const h = (location.hash || '#dashboard').slice(1);
    return VIEWS[h] ? h : 'dashboard';
  }

  function render() {
    const view = currentView();
    $$('.nav-item').forEach(a => a.classList.toggle('active', a.dataset.view === view));
    // proje yoksa ve veri gerektiren bir görünümdeyse uyar
    const needsProject = !['projects', 'settings'].includes(view);
    if (needsProject && !activeProject()) {
      $('#main').innerHTML = noProjectsHtml();
    } else {
      $('#main').innerHTML = VIEWS[view]();
    }
    // export sayfası dosya inputlarını bağla
    if (view === 'export') {
      const ff = $('#expFrom'), ft = $('#expTo');
      // değerler global'de okunacak
    }
    if (view === 'settings') {
      const rf = $('#restoreFile');
      if (rf) rf.onchange = (e) => { if (e.target.files[0]) restore(e.target.files[0]); };
    }
    window.scrollTo(0, 0);
  }

  function refreshProjectSelect() {
    const sel = $('#projectSelect');
    sel.innerHTML = DB.projects.map(p => `<option value="${p.id}" ${p.id === DB.activeProjectId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')
      || '<option value="">— Şantiye yok —</option>';
  }

  /* ---------- Global köprüler (inline onclick için) ---------- */
  window.__openForm = (type, id) => openForm(type, id);
  window.__del = (type, id) => confirmDelete(type, id);
  window.__newProject = () => openForm('projects');
  window.__setProject = (id) => { DB.activeProjectId = id; save(); refreshProjectSelect(); render(); toast('Şantiye değiştirildi', 'ok'); };
  window.__export = (kind) => { if (kind === 'pdf') exportPDF(); else if (kind === 'excel') exportExcel(); else exportText(); };
  window.__exportRange = () => { exportPDF($('#expFrom').value, $('#expTo').value); };
  window.__backup = backup;
  window.__wipe = wipe;

  /* ---------- Başlatma ---------- */
  function init() {
    load();
    refreshProjectSelect();

    $('#projectSelect').onchange = (e) => { DB.activeProjectId = e.target.value; save(); render(); };
    $('#modalClose').onclick = closeModal;
    $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

    // mobil menü
    const sidebar = $('#sidebar'), backdrop = $('#backdrop');
    $('#menuToggle').onclick = () => { sidebar.classList.toggle('open'); backdrop.classList.toggle('show'); };
    backdrop.onclick = () => { sidebar.classList.remove('open'); backdrop.classList.remove('show'); };
    $$('.nav-item').forEach(a => a.addEventListener('click', () => { sidebar.classList.remove('open'); backdrop.classList.remove('show'); }));

    window.addEventListener('hashchange', render);
    if (!location.hash) location.hash = '#dashboard';
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
