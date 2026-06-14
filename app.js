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
  const UNITS = ['adet', 'm', 'm²', 'm³', 'kg', 'ton', 'torba', 'paket', 'litre', 'rulo', 'kova', 'sefer', 'boy'];
  const CONCRETE_CLASSES = ['Grobeton', 'C16/20', 'C20/25', 'C25/30', 'C30/37', 'C35/45', 'C40/50', 'C45/55', 'C50/60'];
  const CONCRETE_ELEMENTS = ['Grobeton', 'Temel', 'Radye Temel', 'Perde', 'Kolon', 'Kiriş', 'Döşeme', 'Merdiven', 'Şap', 'Saha Betonu', 'Diğer'];
  const STOCK_CATEGORIES = ['Demir / Çelik', 'Çimento / Beton', 'Kereste / Kalıp', 'İzolasyon', 'Tesisat', 'Elektrik', 'Boya', 'Hırdavat', 'Agrega', 'Diğer'];
  const SEVERITY = ['Düşük', 'Orta', 'Yüksek', 'Kritik'];
  const DEFECT_STATUS = ['Açık', 'İşlemde', 'Giderildi'];
  const WAYBILL_STATUS = ['Teslim Alındı', 'Bekliyor', 'Kısmi', 'İade'];
  const ATTENDANCE = ['Tam Gün', 'Yarım Gün', 'Mesai', 'İzinli', 'Raporlu', 'Gelmedi'];
  const METRAJ_TYPES = ['Hacim (m³)', 'Alan (m²)', 'Uzunluk (m)', 'Adet'];
  const IMALAT_STATUS = ['Başlamadı', 'Devam Ediyor', 'Tamamlandı'];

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
    return { meta: { version: 2, seeded: false }, activeProjectId: null,
      projects: [], reports: [], personnel: [], equipment: [], expenses: [], visitors: [],
      puantaj: [], imalat: [], metraj: [], defects: [], concrete: [], stock: [], waybills: [] };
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
    DB.puantaj.push(
      { id: uid(), projectId: pid, date: t, worker: 'Mehmet Demir', category: 'Usta', status: 'Tam Gün', hours: 9, overtime: 1, note: '' },
      { id: uid(), projectId: pid, date: t, worker: 'Ali Kaya', category: 'Düz İşçi', status: 'Tam Gün', hours: 9, overtime: 0, note: '' },
      { id: uid(), projectId: pid, date: t, worker: 'Veli Şahin', category: 'Düz İşçi', status: 'Yarım Gün', hours: 4.5, overtime: 0, note: 'Öğleden sonra izinli' }
    );
    DB.imalat.push(
      { id: uid(), projectId: pid, date: t, name: 'Bodrum kat perde betonu', location: 'B1 - C aksı', quantity: 45, unit: 'm³', progress: 70, status: 'Devam Ediyor', note: '' }
    );
    DB.metraj.push(
      { id: uid(), projectId: pid, date: t, name: 'Radye Temel Betonu', type: 'Hacim (m³)', length: 24, width: 18, height: 0.8, count: 1, result: 345.6, unit: 'm³', note: '' },
      { id: uid(), projectId: pid, date: t, name: 'Zemin Kat Döşeme', type: 'Alan (m²)', length: 24, width: 18, height: 0, count: 1, result: 432, unit: 'm²', note: '' }
    );
    DB.defects.push(
      { id: uid(), projectId: pid, date: t, location: '2. Kat C2 kolonu', description: 'Beton yüzeyinde segregasyon (boşluk) tespit edildi', severity: 'Orta', responsible: 'Beton Taşeronu', status: 'Açık' }
    );
    DB.concrete.push(
      { id: uid(), projectId: pid, date: t, slipNo: 'BTN-10452', supplier: 'Akçansa Hazır Beton', concreteClass: 'C30/37', quantity: 48, element: 'Radye Temel', pump: 'Mobil Pompa', plate: '34 ABC 123', slump: 16 }
    );
    DB.stock.push(
      { id: uid(), projectId: pid, name: 'İnşaat Demiri Ø12', category: 'Demir / Çelik', quantity: 3.2, unit: 'ton', minLevel: 2, note: '' },
      { id: uid(), projectId: pid, name: 'Çimento (Portland)', category: 'Çimento / Beton', quantity: 35, unit: 'torba', minLevel: 50, note: 'Kritik seviyenin altında' },
      { id: uid(), projectId: pid, name: 'Kalıp Plywood', category: 'Kereste / Kalıp', quantity: 120, unit: 'adet', minLevel: 40, note: '' }
    );
    DB.waybills.push(
      { id: uid(), projectId: pid, date: t, docNo: 'İRS-2026-0087', supplier: 'Demir Tic. Ltd.', material: 'İnşaat demiri Ø12 - 5 ton', quantity: 5, unit: 'ton', status: 'Teslim Alındı' }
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
    puantaj: {
      title: 'Puantaj Kaydı',
      fields: [
        { key: 'date', label: 'Tarih', type: 'date', required: true, default: todayISO },
        { key: 'worker', label: 'Personel / İşçi', type: 'text', required: true },
        { key: 'category', label: 'Görev', type: 'select', options: PERSONNEL_CATEGORIES },
        { key: 'status', label: 'Durum', type: 'select', options: ATTENDANCE, required: true, default: () => 'Tam Gün' },
        { key: 'hours', label: 'Çalışma Saati', type: 'number', default: () => 9 },
        { key: 'overtime', label: 'Fazla Mesai (saat)', type: 'number', default: () => 0 },
        { key: 'note', label: 'Açıklama', type: 'text' },
      ],
    },
    imalat: {
      title: 'İmalat Kaydı',
      fields: [
        { key: 'date', label: 'Tarih', type: 'date', required: true, default: todayISO },
        { key: 'name', label: 'İmalat / İş Kalemi', type: 'text', required: true, ph: 'Örn: Perde betonu, Sıva, Şap' },
        { key: 'location', label: 'Yer (Blok / Kat / Aks)', type: 'text' },
        { key: 'quantity', label: 'Miktar', type: 'number', default: () => 0 },
        { key: 'unit', label: 'Birim', type: 'select', options: UNITS, default: () => 'm³' },
        { key: 'progress', label: 'İlerleme (%)', type: 'number', default: () => 0 },
        { key: 'status', label: 'Durum', type: 'select', options: IMALAT_STATUS, default: () => 'Devam Ediyor' },
        { key: 'note', label: 'Açıklama', type: 'text', full: true },
      ],
    },
    metraj: {
      title: 'Metraj',
      compute: (d) => Object.assign(d, metrajCompute(d)),
      formHook: metrajFormHook,
      fields: [
        { key: 'date', label: 'Tarih', type: 'date', required: true, default: todayISO },
        { key: 'name', label: 'İş Kalemi / Poz', type: 'text', required: true, ph: 'Örn: Temel Betonu, Döşeme' },
        { key: 'type', label: 'Hesap Türü', type: 'select', options: METRAJ_TYPES, required: true, default: () => 'Hacim (m³)' },
        { key: 'length', label: 'Uzunluk (m)', type: 'number', default: () => 0 },
        { key: 'width', label: 'Genişlik (m)', type: 'number', default: () => 0 },
        { key: 'height', label: 'Yükseklik / Kalınlık (m)', type: 'number', default: () => 0 },
        { key: 'count', label: 'Adet / Tekrar', type: 'number', default: () => 1 },
        { key: '_result', label: '', type: 'metrajResult' },
        { key: 'note', label: 'Açıklama', type: 'text', full: true },
      ],
    },
    defects: {
      title: 'Hatalı İmalat',
      fields: [
        { key: 'date', label: 'Tarih', type: 'date', required: true, default: todayISO },
        { key: 'location', label: 'Yer / Konum', type: 'text', required: true, ph: 'Örn: 2. Kat C2 kolonu' },
        { key: 'description', label: 'Hata Açıklaması', type: 'textarea', required: true, full: true },
        { key: 'severity', label: 'Önem Derecesi', type: 'select', options: SEVERITY, default: () => 'Orta' },
        { key: 'responsible', label: 'Sorumlu / Taşeron', type: 'text' },
        { key: 'status', label: 'Durum', type: 'select', options: DEFECT_STATUS, default: () => 'Açık' },
      ],
    },
    concrete: {
      title: 'Beton Fişi',
      fields: [
        { key: 'date', label: 'Tarih', type: 'date', required: true, default: todayISO },
        { key: 'slipNo', label: 'Fiş / İrsaliye No', type: 'text' },
        { key: 'supplier', label: 'Beton Santrali / Firma', type: 'text', required: true },
        { key: 'concreteClass', label: 'Beton Sınıfı', type: 'select', options: CONCRETE_CLASSES, required: true, default: () => 'C30/37' },
        { key: 'quantity', label: 'Miktar (m³)', type: 'number', required: true, default: () => 0 },
        { key: 'element', label: 'Dökülen Eleman', type: 'select', options: CONCRETE_ELEMENTS, default: () => 'Temel' },
        { key: 'pump', label: 'Pompa', type: 'text', ph: 'Mobil / Sabit / Yok' },
        { key: 'plate', label: 'Araç Plakası', type: 'text' },
        { key: 'slump', label: 'Slump / Kıvam (cm)', type: 'number', default: () => 0 },
      ],
    },
    stock: {
      title: 'Malzeme', global: false,
      fields: [
        { key: 'name', label: 'Malzeme Adı', type: 'text', required: true, ph: 'Örn: İnşaat demiri Ø12' },
        { key: 'category', label: 'Kategori', type: 'select', options: STOCK_CATEGORIES, default: () => 'Diğer' },
        { key: 'quantity', label: 'Mevcut Miktar', type: 'number', required: true, default: () => 0 },
        { key: 'unit', label: 'Birim', type: 'select', options: UNITS, required: true, default: () => 'adet' },
        { key: 'minLevel', label: 'Kritik Seviye', type: 'number', default: () => 0 },
        { key: 'note', label: 'Açıklama', type: 'text', full: true },
      ],
    },
    waybills: {
      title: 'İrsaliye',
      fields: [
        { key: 'date', label: 'Tarih', type: 'date', required: true, default: todayISO },
        { key: 'docNo', label: 'İrsaliye No', type: 'text' },
        { key: 'supplier', label: 'Firma / Tedarikçi', type: 'text', required: true },
        { key: 'material', label: 'Malzeme / İçerik', type: 'text', required: true, full: true },
        { key: 'quantity', label: 'Miktar', type: 'number', default: () => 0 },
        { key: 'unit', label: 'Birim', type: 'select', options: UNITS, default: () => 'adet' },
        { key: 'status', label: 'Durum', type: 'select', options: WAYBILL_STATUS, default: () => 'Teslim Alındı' },
      ],
    },
  };

  /* ---------- Metraj Hesaplama ---------- */
  function metrajCompute(d) {
    const L = num(d.length), W = num(d.width), H = num(d.height), C = num(d.count) || 1;
    let result = 0, unit = 'adet';
    switch (d.type) {
      case 'Hacim (m³)': result = L * W * H * C; unit = 'm³'; break;
      case 'Alan (m²)': result = L * W * C; unit = 'm²'; break;
      case 'Uzunluk (m)': result = L * C; unit = 'm'; break;
      default: result = C; unit = 'adet';
    }
    return { result: Math.round(result * 1000) / 1000, unit };
  }
  function metrajFormHook(form) {
    const upd = () => {
      const d = {
        type: form.querySelector('[name=type]').value,
        length: form.querySelector('[name=length]').value,
        width: form.querySelector('[name=width]').value,
        height: form.querySelector('[name=height]').value,
        count: form.querySelector('[name=count]').value,
      };
      const { result, unit } = metrajCompute(d);
      const box = form.querySelector('#metrajResultBox');
      if (box) box.innerHTML = `<strong style="font-size:24px">${fmtNum(result)}</strong> <span style="font-size:15px">${unit}</span>`;
      // alanları türüne göre vurgula
      const type = d.type;
      const wField = form.querySelector('[name=width]').closest('.field');
      const hField = form.querySelector('[name=height]').closest('.field');
      if (wField) wField.style.opacity = (type === 'Uzunluk (m)' || type === 'Adet') ? '.4' : '1';
      if (hField) hField.style.opacity = (type === 'Hacim (m³)') ? '1' : '.4';
    };
    ['type', 'length', 'width', 'height', 'count'].forEach(n => {
      const el = form.querySelector('[name=' + n + ']');
      if (el) { el.addEventListener('input', upd); el.addEventListener('change', upd); }
    });
    upd();
  }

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
      if (f.type === 'metrajResult') return `<div class="field full"><label>Hesaplanan Metraj</label>
        <div id="metrajResultBox" style="background:var(--amber-bg);color:var(--accent-d);border-radius:10px;padding:14px 16px">—</div>
        <span class="hint">Boyutları girdikçe otomatik hesaplanır (Hacim = U × G × Y × Adet).</span></div>`;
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

    // entity'ye özel form davranışı (örn. metraj canlı hesap)
    if (cfg.formHook) cfg.formHook(form);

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
        } else if (f.type === 'metrajResult') {
          // hesaplanan alan; aşağıda compute ile doldurulur
        } else if (f.type === 'number') {
          data[f.key] = num(fd.get(f.key));
        } else {
          data[f.key] = (fd.get(f.key) || '').toString().trim();
        }
      });
      // doğrulama
      for (const f of cfg.fields) {
        if (f.required && f.type !== 'weather' && f.type !== 'metrajResult' && (data[f.key] === '' || data[f.key] == null)) {
          toast(`"${f.label}" zorunlu`, 'err'); return;
        }
      }
      // hesaplanan alanlar (örn. metraj)
      if (cfg.compute) cfg.compute(data);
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
    const concreteMonth = listFor('concrete').filter(x => inMonth(x.date, ym)).reduce((s, x) => s + num(x.quantity), 0);
    const openDefects = listFor('defects').filter(x => x.status !== 'Giderildi').length;
    const lowStock = listFor('stock').filter(x => num(x.minLevel) > 0 && num(x.quantity) <= num(x.minLevel)).length;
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
      <div class="stat-card"><div class="ico">🧱</div><div class="label">Bu Ay Beton</div><div class="value">${fmtNum(concreteMonth)} <small>m³</small></div></div>
      <div class="stat-card" style="${openDefects ? 'border-color:var(--red);' : ''}"><div class="ico">⚠️</div><div class="label">Açık Hatalı İmalat</div><div class="value" style="${openDefects ? 'color:var(--red)' : ''}">${openDefects}</div></div>
      <div class="stat-card" style="${lowStock ? 'border-color:var(--red);' : ''}"><div class="ico">📦</div><div class="label">Kritik Stok</div><div class="value" style="${lowStock ? 'color:var(--red)' : ''}">${lowStock}</div></div>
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

  /* ---------- Rozet yardımcıları ---------- */
  function statusBadge(value) {
    const map = {
      'Açık': 'badge-red', 'İşlemde': 'badge-amber', 'Giderildi': 'badge-green',
      'Tam Gün': 'badge-green', 'Yarım Gün': 'badge-amber', 'Mesai': 'badge-blue',
      'İzinli': 'badge-gray', 'Raporlu': 'badge-purple', 'Gelmedi': 'badge-red',
      'Başlamadı': 'badge-gray', 'Devam Ediyor': 'badge-amber', 'Tamamlandı': 'badge-green',
      'Teslim Alındı': 'badge-green', 'Bekliyor': 'badge-amber', 'Kısmi': 'badge-blue', 'İade': 'badge-red',
      'Düşük': 'badge-gray', 'Orta': 'badge-amber', 'Yüksek': 'badge-red', 'Kritik': 'badge-red',
    };
    return `<span class="badge ${map[value] || 'badge-gray'}">${escapeHtml(value || '-')}</span>`;
  }
  function progressBar(pct) {
    const p = Math.max(0, Math.min(100, num(pct)));
    const col = p >= 100 ? 'var(--green)' : p > 0 ? 'var(--accent)' : 'var(--muted)';
    return `<div style="display:flex;align-items:center;gap:8px">
      <div style="flex:1;min-width:60px;height:7px;background:var(--surface-2);border-radius:99px;overflow:hidden">
        <div style="height:100%;width:${p}%;background:${col}"></div></div>
      <span style="font-size:13px;min-width:34px;text-align:right">${p}%</span></div>`;
  }

  function renderPuantaj() {
    const items = listFor('puantaj');
    const t = todayISO();
    const todayItems = items.filter(x => x.date === t);
    const present = todayItems.filter(x => x.status !== 'Gelmedi' && x.status !== 'İzinli' && x.status !== 'Raporlu').length;
    const totalHours = items.reduce((s, x) => s + num(x.hours) + num(x.overtime), 0);
    let html = pageHead('Puantaj', `Bugün ${present} kişi işbaşı • Toplam ${fmtNum(totalHours)} saat`,
      `<button class="btn btn-primary" onclick="window.__openForm('puantaj')">+ Puantaj Ekle</button>`);
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState('⏱️', 'Puantaj kaydı yok', 'Günlük işçi yoklaması ve çalışma saatlerini girin.',
        `<button class="btn btn-primary" onclick="window.__openForm('puantaj')">+ Puantaj Ekle</button>`);
    } else {
      html += `<table class="data"><thead><tr><th>Tarih</th><th>Personel</th><th>Görev</th><th>Durum</th><th class="num">Saat</th><th class="num">Mesai</th><th>Açıklama</th><th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => `<tr>
        <td>${fmtDate(x.date)}</td>
        <td><strong>${escapeHtml(x.worker || '-')}</strong></td>
        <td class="text-soft">${escapeHtml(x.category || '—')}</td>
        <td>${statusBadge(x.status)}</td>
        <td class="num">${fmtNum(x.hours)}</td>
        <td class="num">${num(x.overtime) ? '+' + fmtNum(x.overtime) : '—'}</td>
        <td class="text-soft">${escapeHtml(x.note || '')}</td>
        <td class="num"><div class="row-actions">
          <button class="btn btn-sm" onclick="window.__openForm('puantaj','${x.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('puantaj','${x.id}')">Sil</button>
        </div></td></tr>`).join('');
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderImalat() {
    const items = listFor('imalat');
    const done = items.filter(x => x.status === 'Tamamlandı').length;
    let html = pageHead('İmalat', `${items.length} kalem • ${done} tamamlandı`,
      `<button class="btn btn-primary" onclick="window.__openForm('imalat')">+ İmalat Ekle</button>`);
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState('🏗️', 'İmalat kaydı yok', 'Yapılan imalatları ve ilerleme durumunu kaydedin.',
        `<button class="btn btn-primary" onclick="window.__openForm('imalat')">+ İmalat Ekle</button>`);
    } else {
      html += `<table class="data"><thead><tr><th>Tarih</th><th>İmalat</th><th>Yer</th><th class="num">Miktar</th><th>İlerleme</th><th>Durum</th><th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => `<tr>
        <td>${fmtDate(x.date)}</td>
        <td><strong>${escapeHtml(x.name || '-')}</strong>${x.note ? `<div class="text-soft" style="font-size:13px">${escapeHtml(x.note)}</div>` : ''}</td>
        <td class="text-soft">${escapeHtml(x.location || '—')}</td>
        <td class="num">${fmtNum(x.quantity)} ${escapeHtml(x.unit || '')}</td>
        <td style="min-width:140px">${progressBar(x.progress)}</td>
        <td>${statusBadge(x.status)}</td>
        <td class="num"><div class="row-actions">
          <button class="btn btn-sm" onclick="window.__openForm('imalat','${x.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('imalat','${x.id}')">Sil</button>
        </div></td></tr>`).join('');
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderMetraj() {
    const items = listFor('metraj');
    const totalVol = items.filter(x => x.unit === 'm³').reduce((s, x) => s + num(x.result), 0);
    const totalArea = items.filter(x => x.unit === 'm²').reduce((s, x) => s + num(x.result), 0);
    let html = pageHead('Metraj', `Toplam ${fmtNum(totalVol)} m³ hacim • ${fmtNum(totalArea)} m² alan`,
      `<button class="btn btn-primary" onclick="window.__openForm('metraj')">+ Metraj Ekle</button>`);
    html += `<div class="cards" style="margin-bottom:4px">
      <div class="stat-card"><div class="ico">🧱</div><div class="label">Toplam Beton Hacmi</div><div class="value">${fmtNum(totalVol)} <small>m³</small></div></div>
      <div class="stat-card"><div class="ico">⬛</div><div class="label">Toplam Alan</div><div class="value">${fmtNum(totalArea)} <small>m²</small></div></div>
    </div>`;
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState('📐', 'Metraj kaydı yok', 'İş kalemi seçip boyutları girin; hacim/alan otomatik hesaplanır.',
        `<button class="btn btn-primary" onclick="window.__openForm('metraj')">+ Metraj Ekle</button>`);
    } else {
      html += `<table class="data"><thead><tr><th>İş Kalemi</th><th>Tür</th><th class="num">U (m)</th><th class="num">G (m)</th><th class="num">Y/K (m)</th><th class="num">Adet</th><th class="num">Sonuç</th><th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => `<tr>
        <td><strong>${escapeHtml(x.name || '-')}</strong>${x.note ? `<div class="text-soft" style="font-size:13px">${escapeHtml(x.note)}</div>` : ''}<div class="text-soft" style="font-size:12px">${fmtDate(x.date)}</div></td>
        <td><span class="badge badge-blue">${escapeHtml((x.type || '').split(' ')[0])}</span></td>
        <td class="num">${fmtNum(x.length)}</td>
        <td class="num">${num(x.width) ? fmtNum(x.width) : '—'}</td>
        <td class="num">${num(x.height) ? fmtNum(x.height) : '—'}</td>
        <td class="num">${fmtNum(x.count)}</td>
        <td class="num"><strong>${fmtNum(x.result)} ${escapeHtml(x.unit || '')}</strong></td>
        <td class="num"><div class="row-actions">
          <button class="btn btn-sm" onclick="window.__openForm('metraj','${x.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('metraj','${x.id}')">Sil</button>
        </div></td></tr>`).join('');
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderDefects() {
    const items = listFor('defects');
    const open = items.filter(x => x.status !== 'Giderildi').length;
    let html = pageHead('Hatalı İmalat', `${open} açık / ${items.length} toplam kayıt`,
      `<button class="btn btn-primary" onclick="window.__openForm('defects')">+ Hata Bildir</button>`);
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState('⚠️', 'Hatalı imalat kaydı yok', 'Sahada tespit edilen hata ve uygunsuzlukları kaydedin.',
        `<button class="btn btn-primary" onclick="window.__openForm('defects')">+ Hata Bildir</button>`);
    } else {
      html += `<table class="data"><thead><tr><th>Tarih</th><th>Yer</th><th>Açıklama</th><th>Önem</th><th>Sorumlu</th><th>Durum</th><th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => `<tr>
        <td>${fmtDate(x.date)}</td>
        <td><strong>${escapeHtml(x.location || '-')}</strong></td>
        <td class="text-soft" style="max-width:280px">${escapeHtml(x.description || '')}</td>
        <td>${statusBadge(x.severity)}</td>
        <td class="text-soft">${escapeHtml(x.responsible || '—')}</td>
        <td>${statusBadge(x.status)}</td>
        <td class="num"><div class="row-actions">
          <button class="btn btn-sm" onclick="window.__openForm('defects','${x.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('defects','${x.id}')">Sil</button>
        </div></td></tr>`).join('');
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderConcrete() {
    const items = listFor('concrete');
    const totalM3 = items.reduce((s, x) => s + num(x.quantity), 0);
    let html = pageHead('Beton Fişi', `${items.length} fiş • Toplam ${fmtNum(totalM3)} m³ beton`,
      `<button class="btn btn-primary" onclick="window.__openForm('concrete')">+ Beton Fişi</button>`);
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState('🚛', 'Beton fişi yok', 'Gelen hazır beton sevkiyatlarını fiş bilgisiyle kaydedin.',
        `<button class="btn btn-primary" onclick="window.__openForm('concrete')">+ Beton Fişi</button>`);
    } else {
      html += `<table class="data"><thead><tr><th>Tarih</th><th>Fiş No</th><th>Santral</th><th>Sınıf</th><th class="num">m³</th><th>Eleman</th><th>Pompa</th><th>Plaka</th><th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => `<tr>
        <td>${fmtDate(x.date)}</td>
        <td>${escapeHtml(x.slipNo || '—')}</td>
        <td><strong>${escapeHtml(x.supplier || '-')}</strong></td>
        <td><span class="badge badge-purple">${escapeHtml(x.concreteClass || '-')}</span></td>
        <td class="num"><strong>${fmtNum(x.quantity)}</strong></td>
        <td>${escapeHtml(x.element || '—')}</td>
        <td class="text-soft">${escapeHtml(x.pump || '—')}</td>
        <td class="text-soft">${escapeHtml(x.plate || '—')}</td>
        <td class="num"><div class="row-actions">
          <button class="btn btn-sm" onclick="window.__openForm('concrete','${x.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('concrete','${x.id}')">Sil</button>
        </div></td></tr>`).join('');
      html += `<tr style="background:var(--surface-2)"><td colspan="4"><strong>Toplam Beton</strong></td><td class="num"><strong>${fmtNum(totalM3)} m³</strong></td><td colspan="4"></td></tr>`;
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderStock() {
    const items = listFor('stock');
    const low = items.filter(x => num(x.minLevel) > 0 && num(x.quantity) <= num(x.minLevel));
    let html = pageHead('Malzeme Stoğu', `${items.length} kalem${low.length ? ` • ⚠️ ${low.length} kritik seviyede` : ''}`,
      `<button class="btn btn-primary" onclick="window.__openForm('stock')">+ Malzeme Ekle</button>`);
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState('📦', 'Malzeme kaydı yok', 'Depodaki malzemeleri ve kritik stok seviyelerini takip edin.',
        `<button class="btn btn-primary" onclick="window.__openForm('stock')">+ Malzeme Ekle</button>`);
    } else {
      html += `<table class="data"><thead><tr><th>Malzeme</th><th>Kategori</th><th class="num">Mevcut</th><th class="num">Kritik Seviye</th><th>Durum</th><th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => {
        const isLow = num(x.minLevel) > 0 && num(x.quantity) <= num(x.minLevel);
        return `<tr>
        <td><strong>${escapeHtml(x.name || '-')}</strong>${x.note ? `<div class="text-soft" style="font-size:13px">${escapeHtml(x.note)}</div>` : ''}</td>
        <td class="text-soft">${escapeHtml(x.category || '—')}</td>
        <td class="num"><strong>${fmtNum(x.quantity)} ${escapeHtml(x.unit || '')}</strong></td>
        <td class="num text-soft">${num(x.minLevel) ? fmtNum(x.minLevel) + ' ' + escapeHtml(x.unit || '') : '—'}</td>
        <td>${isLow ? '<span class="badge badge-red">⚠️ Kritik</span>' : '<span class="badge badge-green">Yeterli</span>'}</td>
        <td class="num"><div class="row-actions">
          <button class="btn btn-sm" onclick="window.__openForm('stock','${x.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('stock','${x.id}')">Sil</button>
        </div></td></tr>`;
      }).join('');
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderWaybills() {
    const items = listFor('waybills');
    let html = pageHead('İrsaliyeler', `${items.length} irsaliye`,
      `<button class="btn btn-primary" onclick="window.__openForm('waybills')">+ İrsaliye Ekle</button>`);
    html += `<div class="panel"><div class="table-wrap">`;
    if (!items.length) {
      html += emptyState('🧾', 'İrsaliye kaydı yok', 'Gelen malzeme irsaliyelerini kaydedin.',
        `<button class="btn btn-primary" onclick="window.__openForm('waybills')">+ İrsaliye Ekle</button>`);
    } else {
      html += `<table class="data"><thead><tr><th>Tarih</th><th>İrsaliye No</th><th>Firma</th><th>Malzeme</th><th class="num">Miktar</th><th>Durum</th><th class="num">İşlem</th></tr></thead><tbody>`;
      html += items.map(x => `<tr>
        <td>${fmtDate(x.date)}</td>
        <td>${escapeHtml(x.docNo || '—')}</td>
        <td><strong>${escapeHtml(x.supplier || '-')}</strong></td>
        <td class="text-soft">${escapeHtml(x.material || '')}</td>
        <td class="num">${fmtNum(x.quantity)} ${escapeHtml(x.unit || '')}</td>
        <td>${statusBadge(x.status)}</td>
        <td class="num"><div class="row-actions">
          <button class="btn btn-sm" onclick="window.__openForm('waybills','${x.id}')">Düzenle</button>
          <button class="btn btn-sm btn-danger" onclick="window.__del('waybills','${x.id}')">Sil</button>
        </div></td></tr>`).join('');
      html += `</tbody></table>`;
    }
    html += `</div></div>`;
    return html;
  }

  function renderCalendar() {
    // tüm tarihli kayıtları topla ve güne göre grupla
    const sources = [
      ['reports', '📝', 'Günlük Kayıt', x => x.workDone || 'Günlük rapor'],
      ['puantaj', '⏱️', 'Puantaj', x => `${x.worker} — ${x.status}`],
      ['imalat', '🏗️', 'İmalat', x => `${x.name} (${fmtNum(x.quantity)} ${x.unit || ''})`],
      ['metraj', '📐', 'Metraj', x => `${x.name} — ${fmtNum(x.result)} ${x.unit || ''}`],
      ['defects', '⚠️', 'Hatalı İmalat', x => `${x.location}: ${x.description}`],
      ['concrete', '🚛', 'Beton Fişi', x => `${x.supplier} — ${fmtNum(x.quantity)} m³ ${x.concreteClass || ''}`],
      ['waybills', '🧾', 'İrsaliye', x => `${x.supplier} — ${x.material}`],
      ['expenses', '💰', 'Harcama', x => `${x.description} — ${fmtMoney(x.amount)}`],
      ['visitors', '🚪', 'Ziyaretçi', x => `${x.name} (${x.company || ''})`],
      ['equipment', '🚜', 'Ekipman', x => `${x.name} — ${fmtNum(x.hours)} saat`],
    ];
    const byDate = {};
    sources.forEach(([type, icon, label, desc]) => {
      listFor(type).forEach(x => {
        if (!x.date) return;
        (byDate[x.date] = byDate[x.date] || []).push({ icon, label, text: desc(x) });
      });
    });
    const dates = Object.keys(byDate).sort((a, b) => b.localeCompare(a));
    let html = pageHead('Takvim', `${dates.length} günde kayıt`);
    if (!dates.length) {
      html += `<div class="panel">${emptyState('📅', 'Kayıt yok', 'Tüm modüllerdeki tarihli kayıtlar burada gün gün listelenir.')}</div>`;
      return html;
    }
    html += dates.map(d => `<div class="panel">
      <div class="panel-head">📅 ${fmtDate(d, true)} <span class="spacer"></span><span class="text-soft" style="font-weight:600;font-size:13px">${byDate[d].length} kayıt</span></div>
      <div class="panel-body">${byDate[d].map(e => `
        <div class="mini-row">
          <span style="font-size:18px">${e.icon}</span>
          <span class="badge badge-gray">${escapeHtml(e.label)}</span>
          <span class="text-soft" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(e.text)}</span>
        </div>`).join('')}</div>
    </div>`).join('');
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
      const counts = ['reports','personnel','equipment','expenses','visitors','puantaj','imalat','metraj','defects','concrete','stock','waybills']
        .map(t => (DB[t] || []).filter(x => x.projectId === p.id).length).reduce((a, b) => a + b, 0);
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
    const labels = { projects: 'şantiye', reports: 'rapor', personnel: 'personel', equipment: 'ekipman',
      expenses: 'harcama', visitors: 'ziyaretçi', puantaj: 'puantaj', imalat: 'imalat', metraj: 'metraj',
      defects: 'hatalı imalat', concrete: 'beton fişi', stock: 'malzeme', waybills: 'irsaliye' };
    const stats = Object.keys(labels)
      .map(t => `${(DB[t] || []).length} ${labels[t]}`).join(' • ');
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
    const puan = listFor('puantaj').filter(x => inRange(x.date)).reverse();
    const imal = listFor('imalat').filter(x => inRange(x.date)).reverse();
    const metr = listFor('metraj').filter(x => inRange(x.date)).reverse();
    const defc = listFor('defects').filter(x => inRange(x.date)).reverse();
    const conc = listFor('concrete').filter(x => inRange(x.date)).reverse();
    const wayb = listFor('waybills').filter(x => inRange(x.date)).reverse();
    const stck = listFor('stock');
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

    <h2>⏱️ Puantaj</h2>
    ${tbl(['Tarih','Personel','Görev','Durum','Saat','Mesai'], puan.map(x =>
      `<tr><td>${fmtDate(x.date)}</td><td>${escapeHtml(x.worker||'')}</td><td>${escapeHtml(x.category||'')}</td><td>${escapeHtml(x.status||'')}</td><td class="r">${fmtNum(x.hours)}</td><td class="r">${fmtNum(x.overtime)}</td></tr>`))}

    <h2>🏗️ İmalat</h2>
    ${tbl(['Tarih','İmalat','Yer','Miktar','İlerleme','Durum'], imal.map(x =>
      `<tr><td>${fmtDate(x.date)}</td><td>${escapeHtml(x.name||'')}</td><td>${escapeHtml(x.location||'')}</td><td class="r">${fmtNum(x.quantity)} ${escapeHtml(x.unit||'')}</td><td class="r">${num(x.progress)}%</td><td>${escapeHtml(x.status||'')}</td></tr>`))}

    <h2>📐 Metraj</h2>
    ${tbl(['İş Kalemi','Tür','U','G','Y/K','Adet','Sonuç'], metr.map(x =>
      `<tr><td>${escapeHtml(x.name||'')}</td><td>${escapeHtml(x.type||'')}</td><td class="r">${fmtNum(x.length)}</td><td class="r">${fmtNum(x.width)}</td><td class="r">${fmtNum(x.height)}</td><td class="r">${fmtNum(x.count)}</td><td class="r">${fmtNum(x.result)} ${escapeHtml(x.unit||'')}</td></tr>`))}

    <h2>⚠️ Hatalı İmalat</h2>
    ${tbl(['Tarih','Yer','Açıklama','Önem','Sorumlu','Durum'], defc.map(x =>
      `<tr><td>${fmtDate(x.date)}</td><td>${escapeHtml(x.location||'')}</td><td>${escapeHtml(x.description||'')}</td><td>${escapeHtml(x.severity||'')}</td><td>${escapeHtml(x.responsible||'')}</td><td>${escapeHtml(x.status||'')}</td></tr>`))}

    <h2>🚛 Beton Fişleri</h2>
    ${conc.length ? `<table><thead><tr><th>Tarih</th><th>Fiş No</th><th>Santral</th><th>Sınıf</th><th class="r">m³</th><th>Eleman</th><th>Plaka</th></tr></thead><tbody>${conc.map(x =>
      `<tr><td>${fmtDate(x.date)}</td><td>${escapeHtml(x.slipNo||'')}</td><td>${escapeHtml(x.supplier||'')}</td><td>${escapeHtml(x.concreteClass||'')}</td><td class="r">${fmtNum(x.quantity)}</td><td>${escapeHtml(x.element||'')}</td><td>${escapeHtml(x.plate||'')}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="4">Toplam Beton</td><td class="r">${fmtNum(conc.reduce((s,x)=>s+num(x.quantity),0))} m³</td><td colspan="2"></td></tr></tfoot></table>` : '<p class="muted">Kayıt yok.</p>'}

    <h2>🧾 İrsaliyeler</h2>
    ${tbl(['Tarih','İrsaliye No','Firma','Malzeme','Miktar','Durum'], wayb.map(x =>
      `<tr><td>${fmtDate(x.date)}</td><td>${escapeHtml(x.docNo||'')}</td><td>${escapeHtml(x.supplier||'')}</td><td>${escapeHtml(x.material||'')}</td><td class="r">${fmtNum(x.quantity)} ${escapeHtml(x.unit||'')}</td><td>${escapeHtml(x.status||'')}</td></tr>`))}

    <h2>📦 Malzeme Stoğu</h2>
    ${tbl(['Malzeme','Kategori','Mevcut','Kritik Seviye','Birim'], stck.map(x =>
      `<tr><td>${escapeHtml(x.name||'')}</td><td>${escapeHtml(x.category||'')}</td><td class="r">${fmtNum(x.quantity)}</td><td class="r">${fmtNum(x.minLevel)}</td><td>${escapeHtml(x.unit||'')}</td></tr>`))}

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
    lines.push('');
    add(['PUANTAJ']); add(['Tarih', 'Personel', 'Görev', 'Durum', 'Saat', 'Mesai', 'Açıklama']);
    listFor('puantaj').reverse().forEach(x => add([x.date, x.worker, x.category, x.status, x.hours, x.overtime, x.note]));
    lines.push('');
    add(['İMALAT']); add(['Tarih', 'İmalat', 'Yer', 'Miktar', 'Birim', 'İlerleme %', 'Durum', 'Açıklama']);
    listFor('imalat').reverse().forEach(x => add([x.date, x.name, x.location, x.quantity, x.unit, x.progress, x.status, x.note]));
    lines.push('');
    add(['METRAJ']); add(['Tarih', 'İş Kalemi', 'Tür', 'Uzunluk', 'Genişlik', 'Yükseklik', 'Adet', 'Sonuç', 'Birim']);
    listFor('metraj').reverse().forEach(x => add([x.date, x.name, x.type, x.length, x.width, x.height, x.count, x.result, x.unit]));
    lines.push('');
    add(['HATALI İMALAT']); add(['Tarih', 'Yer', 'Açıklama', 'Önem', 'Sorumlu', 'Durum']);
    listFor('defects').reverse().forEach(x => add([x.date, x.location, x.description, x.severity, x.responsible, x.status]));
    lines.push('');
    add(['BETON FİŞLERİ']); add(['Tarih', 'Fiş No', 'Santral', 'Sınıf', 'm³', 'Eleman', 'Pompa', 'Plaka', 'Slump']);
    listFor('concrete').reverse().forEach(x => add([x.date, x.slipNo, x.supplier, x.concreteClass, x.quantity, x.element, x.pump, x.plate, x.slump]));
    lines.push('');
    add(['İRSALİYELER']); add(['Tarih', 'İrsaliye No', 'Firma', 'Malzeme', 'Miktar', 'Birim', 'Durum']);
    listFor('waybills').reverse().forEach(x => add([x.date, x.docNo, x.supplier, x.material, x.quantity, x.unit, x.status]));
    lines.push('');
    add(['MALZEME STOĞU']); add(['Malzeme', 'Kategori', 'Mevcut', 'Birim', 'Kritik Seviye', 'Açıklama']);
    listFor('stock').forEach(x => add([x.name, x.category, x.quantity, x.unit, x.minLevel, x.note]));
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
    sec('PUANTAJ');
    listFor('puantaj').reverse().forEach(x => L.push(`• ${fmtDate(x.date)} — ${x.worker} (${x.category || '-'}): ${x.status}, ${x.hours} saat${num(x.overtime) ? ' +' + x.overtime + ' mesai' : ''}`));
    sec('İMALAT');
    listFor('imalat').reverse().forEach(x => L.push(`• ${fmtDate(x.date)} — ${x.name}${x.location ? ' [' + x.location + ']' : ''}: ${fmtNum(x.quantity)} ${x.unit || ''}, %${num(x.progress)} — ${x.status || ''}`));
    sec('METRAJ');
    listFor('metraj').reverse().forEach(x => L.push(`• ${x.name} (${x.type}): ${fmtNum(x.length)}×${fmtNum(x.width)}×${fmtNum(x.height)} ×${fmtNum(x.count)} = ${fmtNum(x.result)} ${x.unit || ''}`));
    sec('HATALI İMALAT');
    listFor('defects').reverse().forEach(x => L.push(`• ${fmtDate(x.date)} — [${x.severity}] ${x.location}: ${x.description} (${x.status})`));
    sec('BETON FİŞLERİ');
    listFor('concrete').reverse().forEach(x => L.push(`• ${fmtDate(x.date)} — ${x.supplier} | ${x.concreteClass} | ${fmtNum(x.quantity)} m³ | ${x.element || ''} | Fiş: ${x.slipNo || '-'}`));
    sec('İRSALİYELER');
    listFor('waybills').reverse().forEach(x => L.push(`• ${fmtDate(x.date)} — ${x.docNo || '-'} | ${x.supplier}: ${x.material} (${fmtNum(x.quantity)} ${x.unit || ''}) — ${x.status}`));
    sec('MALZEME STOĞU');
    listFor('stock').forEach(x => L.push(`• ${x.name} (${x.category || '-'}): ${fmtNum(x.quantity)} ${x.unit || ''} ${num(x.minLevel) && num(x.quantity) <= num(x.minLevel) ? '⚠️ KRİTİK' : ''}`));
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
    puantaj: renderPuantaj, imalat: renderImalat, metraj: renderMetraj,
    defects: renderDefects, concrete: renderConcrete, stock: renderStock,
    waybills: renderWaybills, calendar: renderCalendar,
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
