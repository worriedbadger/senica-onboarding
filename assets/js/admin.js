// Studio dashboard: submissions, client detail + Notion export, question editor, settings.
(function () {
  'use strict';
  var S = window.Senica, h = S.h, api = S.api;
  var app = document.getElementById('app');
  var IMG = '../assets/img/';
  var STATUSES = ['new', 'reviewing', 'proposal_sent', 'active', 'archived', 'in_progress'];
  var state = { config: null, subs: [], filter: 'all', search: '' };

  var CROSS = '<svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8"></path></svg>';
  var ARROW = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>';
  var SEARCH = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg>';
  function svgEl(m) { var d = document.createElement('div'); d.innerHTML = m; return d.firstChild; } // static markup only

  function toast(msg) { var t = h('div', { class: 'toast', role: 'status', text: msg }); document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600); }
  function copy(text, msg) {
    var ok = function () { toast(msg || 'Copied'); };
    var fallback = function () { var ta = h('textarea', { value: text, style: 'position:fixed;opacity:0' }); document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { toast('Copy didn’t work — select the text and copy it.'); } ta.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
  }
  function questionnaireLink() { return new URL('../', location.href).href; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function confirmBox(title, body, yesLabel) {
    return new Promise(function (resolve) {
      var close = function (v) { back.remove(); resolve(v); };
      var back = h('div', { class: 'modal-back', style: 'position:fixed;inset:0;background:rgba(42,32,25,.45);display:flex;align-items:center;justify-content:center;padding:20px;z-index:40' },
        h('div', { role: 'dialog', 'aria-modal': 'true', style: 'background:var(--almond);border-radius:18px;padding:28px;max-width:440px;display:flex;flex-direction:column;gap:14px' },
          h('h2', { class: 'serif', style: 'margin:0;font-weight:500;font-size:26px', text: title }),
          h('p', { style: 'margin:0', text: body }),
          h('div', { style: 'display:flex;gap:10px;justify-content:flex-end' },
            h('button', { type: 'button', class: 'btn btn-ghost', onClick: function () { close(false); } }, 'Cancel'),
            h('button', { type: 'button', class: 'btn btn-primary', style: 'background:#8a2a1a', onClick: function () { close(true); } }, yesLabel))));
      document.body.appendChild(back);
    });
  }

  // ── Routing (plain #names) ──────────────────────────────────
  function route() {
    var hsh = (location.hash || '').replace('#', '');
    if (hsh.indexOf('client-') === 0) return detailView(hsh.slice(7));
    if (hsh === 'questions') return editorView();
    if (hsh === 'settings') return settingsView();
    return listView();
  }
  function go(name) { if (location.hash === '#' + name) route(); else location.hash = name; }
  window.addEventListener('hashchange', function () { if (state.ready && !recovering && location.hash.indexOf('access_token') < 0) route(); });

  function layout(active, content) {
    S.clear(app);
    var nav = function (name, label) { return h('a', { href: '#' + name, class: active === name ? 'active' : null }, label); };
    app.appendChild(h('div', { class: 'admin' },
      h('nav', { class: 'sidebar', 'aria-label': 'Dashboard' },
        h('img', { src: IMG + 'logo-almond.png', alt: 'Senica', class: 'logo' }),
        h('div', { class: 'label', style: 'font-size:11px;margin:0 0 20px', text: 'Studio dashboard' }),
        nav('submissions', 'Submissions'), nav('questions', 'Questions'), nav('settings', 'Settings'),
        h('button', { type: 'button', onClick: function () { api.signOut().then(start); } }, 'Sign out'),
        h('img', { src: IMG + 'wheat-2-outline-almond.png', alt: '', class: 'art' })),
      content));
    if (api.mode === 'demo') app.appendChild(h('div', { class: 'demo-badge label' }, 'Preview mode · saved in this browser only · ', h('a', { href: '../index.html', style: 'color:inherit', text: 'Open questionnaire' })));
    window.scrollTo(0, 0);
  }

  // ── Submissions list ────────────────────────────────────────
  function progressOf(sub) {
    var secs = (state.config.sections || []);
    var done = secs.filter(function (s) { return (s.questions || []).some(function (q) { return !S.isEmpty((sub.answers || {})[q.id]); }); }).length;
    return { done: done, total: secs.length };
  }
  function listView() {
    var main = h('main', { class: 'view' }, h('p', { text: 'Loading…' }));
    layout('submissions', main);
    api.list().then(function (subs) { state.subs = subs || []; draw(); }, function (e) { S.clear(main).appendChild(h('p', { class: 'error-text', text: 'Couldn’t load submissions: ' + e.message })); });

    function draw() {
      S.clear(main);
      var q = state.search.toLowerCase();
      var rows = state.subs.filter(function (s) {
        if (state.filter !== 'all' && s.status !== state.filter) return false;
        if (!q) return true;
        return [s.business_name, s.client_name, s.client_email].join(' ').toLowerCase().indexOf(q) > -1;
      });
      var searchInput = h('input', { type: 'search', placeholder: 'Search clients', 'aria-label': 'Search clients', value: state.search,
        onInput: function (e) { state.search = e.target.value; var pos = e.target.selectionStart; draw(); var el = main.querySelector('.search input'); el.focus(); el.setSelectionRange(pos, pos); } });
      main.appendChild(h('div', { class: 'view-head' },
        h('div', null, h('div', { class: 'label label-olive', style: 'margin-bottom:6px', text: 'Mōrena' }), h('h1', { text: 'Submissions' })),
        h('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' },
          h('label', { class: 'search' }, svgEl(SEARCH), searchInput),
          h('button', { type: 'button', class: 'btn btn-ghost', style: 'font-size:16px;padding:10px 20px', disabled: !rows.length, onClick: function () { downloadCsv(allClientsCsv(rows), 'senica-submissions-' + today() + '.csv'); } }, 'Download for Excel'),
          h('button', { type: 'button', class: 'btn btn-primary', style: 'font-size:16px;padding:10px 20px', onClick: function () { copy(questionnaireLink(), 'Questionnaire link copied'); } }, 'Copy questionnaire link'))));
      var filters = ['all'].concat(STATUSES);
      main.appendChild(h('div', { class: 'chips' }, filters.map(function (f) {
        var n = f === 'all' ? state.subs.length : state.subs.filter(function (s) { return s.status === f; }).length;
        return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(state.filter === f), onClick: function () { state.filter = f; draw(); } },
          f === 'all' ? 'All' : S.STATUS_LABELS[f], h('span', { class: 'label', style: 'margin-left:6px;font-size:11px', text: String(n) }));
      })));
      if (!rows.length) {
        main.appendChild(h('div', { class: 'empty-state' }, h('img', { src: IMG + 'wheat-6-outline-pair.png', alt: '' }),
          h('p', { text: state.subs.length ? 'No clients match that.' : 'No submissions yet. Send a client your questionnaire link to get started.' })));
        return;
      }
      main.appendChild(h('div', { class: 'table' },
        h('div', { class: 'row head label' }, h('span', { text: 'Client' }), h('span', { text: 'Submitted' }), h('span', { text: 'Progress' }), h('span', { text: 'Status' }), h('span')),
        rows.map(function (s) {
          var p = progressOf(s);
          return h('a', { class: 'row', href: '#client-' + s.id },
            h('span', { style: 'display:flex;flex-direction:column;gap:2px;min-width:0' },
              h('span', { class: 'biz', text: s.business_name || 'Unnamed business' }),
              h('span', { style: 'font-size:13px', text: [s.client_name, s.client_email].filter(Boolean).join(' · ') || 'No contact details yet' })),
            h('span', { style: 'font-size:14px', text: s.submitted_at ? S.formatDate(s.submitted_at) : '—' }),
            h('span', { class: 'label', style: 'font-size:11px' }, h('span', { class: 'mini-bar' }, h('span', { style: 'width:' + Math.round(p.done / Math.max(1, p.total) * 100) + '%' })), p.done + '/' + p.total),
            h('span', null, h('span', { class: 'status ' + s.status, text: S.STATUS_LABELS[s.status] || s.status })),
            svgEl(ARROW));
        })));
    }
  }

  // ── Notion export ───────────────────────────────────────────
  function markdown(sub) {
    var a = sub.answers || {};
    var lines = ['# ' + (sub.business_name || 'Unnamed business'), ''];
    var contact = [sub.client_name, sub.client_email, a.contact_phone].filter(Boolean).join(' · ');
    if (contact) lines.push('**Contact:** ' + contact);
    lines.push('**Status:** ' + (S.STATUS_LABELS[sub.status] || sub.status) + (sub.submitted_at ? ' · Submitted ' + S.formatDate(sub.submitted_at) : ''), '');
    allSections(sub).forEach(function (sec) {
      var qs = sec.questions.filter(function (q) { return !S.isEmpty(a[q.id]); });
      if (!qs.length) return;
      lines.push('## ' + sec.title, '');
      qs.forEach(function (q) { lines.push('**' + q.label + '**', S.answerText(q, a[q.id]), ''); });
    });
    lines.push('## Studio notes (private)', '', (sub.notes && sub.notes.trim()) ? sub.notes.trim() : '_No notes yet._');
    return lines.join('\n');
  }
  // ── Spreadsheet export (CSV, opens in Excel, Numbers, Google Sheets) ──
  function cellText(q, v) {
    if (S.isEmpty(v)) return '';
    if (q.type === 'sliders') {
      return (q.pairs || []).map(function (p, i) {
        var val = v && v[i] !== undefined && v[i] !== null ? v[i] : 50;
        return p[0] + ' / ' + p[1] + ': ' + val + '%';
      }).join('; ');
    }
    return S.answerText(q, v).replace(/\n/g, '; ');
  }
  function csvCell(x) {
    var s = x === null || x === undefined ? '' : String(x);
    // Stop spreadsheets reading answers as formulas, but leave @handles and phone numbers alone.
    if (/^[=\t\r]/.test(s) || /^[+\-@].*[(!]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function downloadCsv(rows, name) {
    var text = '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    var plain = function () {
      var url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      var a = h('a', { href: url, download: name, style: 'display:none' });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('Downloaded ' + name);
    };
    // Inside a Claude artifact preview, files have to go through its downloads capability.
    var c = window.claude;
    if (!c || typeof c.use !== 'function') return plain();
    c.use('downloads').then(function (d) {
      if (!d) return plain();
      d.save({ filename: name, data: text }).then(function () { toast('Downloaded ' + name); }, function (e) {
        if (e && e.code !== 'declined') toast('Couldn’t download the file here.');
      });
    }, plain);
  }
  function fileSlug(s) { return (s || 'client').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'client'; }
  function today() { return new Date().toISOString().slice(0, 10); }
  function clientCsv(sub) {
    var a = sub.answers || {};
    var rows = [['Section', 'Question', 'Answer'],
      ['Client', 'Business', sub.business_name || ''],
      ['Client', 'Contact', [sub.client_name, sub.client_email, a.contact_phone].filter(Boolean).join(' · ')],
      ['Client', 'Status', S.STATUS_LABELS[sub.status] || sub.status],
      ['Client', 'Submitted', sub.submitted_at ? S.formatDate(sub.submitted_at) : 'Not submitted yet']];
    allSections(sub).forEach(function (sec) {
      sec.questions.forEach(function (q) { if (!S.isEmpty(a[q.id])) rows.push([sec.title, q.label, cellText(q, a[q.id])]); });
    });
    rows.push(['Studio notes (private)', 'Notes', (sub.notes || '').trim()]);
    return rows;
  }
  function allClientsCsv(subs) {
    var cols = [], seen = {};
    (state.config.sections || []).forEach(function (sec) { (sec.questions || []).forEach(function (q) { if (!seen[q.id]) { seen[q.id] = 1; cols.push(q); } }); });
    var head = ['Business', 'Client', 'Email', 'Status', 'Submitted'].concat(cols.map(function (q) { return q.label; }), ['Studio notes (private)']);
    return [head].concat(subs.map(function (s) {
      var a = s.answers || {};
      return [s.business_name || '', s.client_name || '', s.client_email || '', S.STATUS_LABELS[s.status] || s.status, s.submitted_at ? S.formatDate(s.submitted_at) : '']
        .concat(cols.map(function (q) { return cellText(q, a[q.id]); }), [(s.notes || '').trim()]);
    }));
  }

  // ── PDF export (A4, via the browser's print window → Save as PDF) ──
  var PRINT_SKIP = { contact_name: 1, contact_email: 1, contact_phone: 1, contact_role: 1, business_name: 1, business_location: 1, business_age: 1, brand_type: 1, contact_pref: 1 };
  var PAPER = { white: '#FFFFFF', almond: '#E8DEBF' };
  function isImage(f) { return /^image\//.test(f.type || '') || /\.(png|jpe?g|gif|webp)$/i.test(f.name || ''); }
  function cssString(s) { return '"' + String(s).replace(/[\\"]/g, '\\$&').replace(/[\r\n]+/g, ' ') + '"'; }

  function printAnswer(q, v, waits) {
    switch (q.type) {
      case 'words': case 'lettering':
        return h('div', { class: 'pb-chips' }, (v || []).map(function (w) { return h('span', { text: w }); }));
      case 'sliders':
        return h('div', { class: 'pb-sliders' + ((q.pairs || []).length > 3 ? ' two' : '') }, (q.pairs || []).map(function (p, i) {
          var val = v && v[i] !== undefined && v[i] !== null ? v[i] : 50;
          return h('div', { class: 'pb-slider' }, h('div', { class: 'ends' }, h('span', { text: p[0] }), h('span', { text: p[1] })),
            h('div', { class: 'line', role: 'img', 'aria-label': p[0] + ' to ' + p[1] + ': ' + val + '%' }, h('span', { style: 'left:' + val + '%' })));
        }));
      case 'colours':
        return h('div', { class: 'pb-colours' }, (v || []).filter(Boolean).map(function (c) {
          var dot = h('span', { class: 'dot' }); dot.style.background = c;
          return h('div', null, dot, h('span', { class: 'mono', text: c }));
        }));
      case 'upload':
        var imgs = (v || []).filter(isImage), shown = imgs.slice(0, 5);
        var thumbs = h('div', { class: 'pb-thumbs' });
        shown.forEach(function (f) {
          var box = h('div'); thumbs.appendChild(box);
          waits.push(api.fileUrl(f.path).then(function (url) {
            if (!url) return;
            var img = h('img', { src: url, alt: f.name }); box.appendChild(img);
            return new Promise(function (res) { if (img.complete) res(); else { img.onload = img.onerror = res; } });
          }).catch(function () {}));
        });
        return h('div', null, shown.length ? thumbs : null,
          h('div', { class: 'mono', text: (v || []).map(function (f) { return f.name; }).join(' · ') }));
      case 'links':
        return h('div', { class: 'mono', style: 'display:flex;flex-direction:column;gap:2px' }, (v || []).filter(Boolean).map(function (u) { return h('span', { text: u }); }));
      default:
        return h('p', { text: S.answerText(q, v) });
    }
  }

  function buildPrint(sub, paper, waits) {
    var a = sub.answers || {};
    var byId = {}; allSections(sub).forEach(function (s) { s.questions.forEach(function (q) { byId[q.id] = q; }); });
    function opt(id) { return byId[id] && !S.isEmpty(a[id]) ? S.answerText(byId[id], a[id]) : ''; }
    var facts = [['Based in', a.business_location], ['In business', a.business_age], ['Best contact', opt('contact_pref')],
      ['Brand', a.brand_type === 'refresh' ? 'Brand refresh' : (a.brand_type === 'new' ? 'New brand' : '')],
      ['Submitted', sub.submitted_at ? S.formatDate(sub.submitted_at) : 'Not yet']].filter(function (f) { return f[1]; });

    var n = 0;
    var secs = allSections(sub).map(function (sec) {
      var qs = sec.questions.filter(function (q) { return !PRINT_SKIP[q.id] && !S.isEmpty(a[q.id]); });
      n++;
      if (!qs.length) return null;
      var body = [], kv = null;
      qs.forEach(function (q) {
        if (q.type === 'short' || q.type === 'choice') {
          if (!kv) { kv = h('div', { class: 'pb-kv' }); body.push(kv); }
          kv.appendChild(h('span', { class: 'k', text: q.label })); kv.appendChild(h('span', { text: S.answerText(q, a[q.id]) }));
        } else {
          kv = null;
          body.push(h('div', { class: 'pb-qa' }, h('div', { class: 'q', text: q.label }), printAnswer(q, a[q.id], waits)));
        }
      });
      return h('section', null, h('h2', null, h('span', { class: 'num', text: sec.id === '_other' ? '··' : pad(n) }), sec.title), body);
    });

    return h('div', { class: 'print-brief measuring', 'data-paper': paper },
      h('div', { class: 'pb-intro' },
        h('header', { class: 'pb-head' }, h('img', { src: IMG + 'logo-umber.png', alt: 'Senica' }),
          h('span', { class: 'label', text: 'Client brief · Exported ' + S.formatDate(new Date().toISOString()) })),
        h('div', { class: 'pb-title' },
          h('div', { class: 'pb-row' }, h('h1', { text: sub.business_name || 'Unnamed business' }), h('span', { class: 'pill label', text: S.STATUS_LABELS[sub.status] || sub.status })),
          h('div', { class: 'contact', text: [sub.client_name, a.contact_role, sub.client_email, a.contact_phone].filter(Boolean).join(' · ') })),
        facts.length ? h('div', { class: 'pb-facts', style: 'grid-template-columns:repeat(' + facts.length + ',minmax(0,1fr))' }, facts.map(function (f) { return h('div', null, h('span', { class: 'label', text: f[0] }), h('span', { text: f[1] })); })) : null),
      h('div', { class: 'pb-col pb-measure' }, secs),
      h('div', { class: 'pb-notes' },
        h('div', { class: 'pb-row' }, h('span', { class: 'serif', text: 'Studio notes' }), h('span', { class: 'label', text: 'Private' })),
        h('p', { text: (sub.notes && sub.notes.trim()) || 'No notes yet.' }),
        h('img', { src: IMG + 'wheat-3-pair.png', alt: '', 'aria-hidden': 'true' })));
  }

  // Lay sections out into A4 pages of two columns: fill the left column, then the right, then a new page.
  // (The browser's own multi-column splitting across printed pages is unreliable.)
  var PAGE_MM = { contentW: 188, contentH: 271 }; // A4 210×297 minus the @page margins below
  function paginate(root) {
    var probe = h('div', { style: 'width:100mm;position:absolute;visibility:hidden' }); root.appendChild(probe);
    var mm = probe.getBoundingClientRect().width / 100; probe.remove();
    var pageH = PAGE_MM.contentH * mm - 8;
    var intro = root.querySelector('.pb-intro'), measure = root.querySelector('.pb-measure'), notes = root.querySelector('.pb-notes');
    var secs = Array.prototype.slice.call(measure.children);
    var heights = secs.map(function (el) { return el.getBoundingClientRect().height; });
    var introH = intro.getBoundingClientRect().height;
    measure.remove();
    var pages = [], page, cols, col, used, avail;
    function newPage(first) {
      cols = [h('div', { class: 'pb-col' }), h('div', { class: 'pb-col' })];
      page = h('div', { class: 'pb-page' }, first ? intro : null, h('div', { class: 'pb-cols' }, cols));
      pages.push(page); col = 0; used = [0, 0]; avail = pageH - (first ? introH : 0);
    }
    newPage(true);
    secs.forEach(function (el, i) {
      var hgt = heights[i];
      if (used[col] && used[col] + hgt > avail) {
        if (col === 0) col = 1; else newPage(false);
        if (used[col] && used[col] + hgt > avail) newPage(false);
      }
      cols[col].appendChild(el); used[col] += hgt;
    });
    // Balance the last page's sections across its two columns, keeping their order.
    var last = cols.reduce(function (all, c) { return all.concat(Array.prototype.slice.call(c.children)); }, []);
    if (last.length > 1) {
      var hs = last.map(function (el) { return heights[secs.indexOf(el)]; });
      var total = hs.reduce(function (x, y) { return x + y; }, 0), best = 1, bestMax = Infinity, run = 0;
      for (var k = 1; k < last.length; k++) {
        run += hs[k - 1];
        var m = Math.max(run, total - run);
        if (m < bestMax && run <= avail && total - run <= avail) { bestMax = m; best = k; }
      }
      if (bestMax < Infinity) last.forEach(function (el, k) { cols[k < best ? 0 : 1].appendChild(el); });
    }
    pages[pages.length - 1].appendChild(notes);
    pages.forEach(function (p) { root.appendChild(p); });
    root.classList.remove('measuring');
  }

  function downloadPdf(sub, paper) {
    var waits = [];
    var root = buildPrint(sub, paper, waits);
    var name = sub.business_name || 'Client';
    var pageCss = h('style', { text:
      '@page { size: A4; margin: 12mm 11mm 14mm; background: ' + PAPER[paper] + ';' +
      ' @bottom-left { content: ' + cssString(name.toUpperCase()) + '; font: 600 9pt "DM Sans", sans-serif; letter-spacing: 1.4px; color: #513F32; }' +
      ' @bottom-right { content: "PAGE " counter(page) " OF " counter(pages); font: 600 9pt "DM Sans", sans-serif; letter-spacing: 1.4px; color: #513F32; } }' +
      '@media print { html, body { background: ' + PAPER[paper] + ' !important; } }' });
    var oldTitle = document.title;
    document.head.appendChild(pageCss);
    document.body.appendChild(root);
    document.body.classList.add('is-printing');
    document.title = name + ' — Senica brief';
    var cleanup = function () {
      window.removeEventListener('afterprint', cleanup);
      root.remove(); pageCss.remove(); document.body.classList.remove('is-printing'); document.title = oldTitle;
    };
    toast('Opening the print window — choose “Save as PDF”');
    var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    var imgs = Array.prototype.map.call(root.querySelectorAll('img'), function (img) { return new Promise(function (res) { if (img.complete) res(); else { img.onload = img.onerror = res; } }); });
    var timeout = new Promise(function (res) { setTimeout(res, 6000); });
    Promise.race([Promise.all([fontsReady].concat(waits, imgs)), timeout]).then(function () {
      paginate(root);
      window.addEventListener('afterprint', cleanup);
      window.print();
    });
  }

  // Current sections, plus any answers to questions that have since been removed.
  function allSections(sub) {
    var a = sub.answers || {}, known = {};
    var secs = (state.config.sections || []).map(function (s) { (s.questions || []).forEach(function (q) { known[q.id] = 1; }); return s; });
    var extra = Object.keys(a).filter(function (k) { return k[0] !== '_' && !known[k] && !S.isEmpty(a[k]); })
      .map(function (k) { return { id: k, type: Array.isArray(a[k]) ? 'words' : 'long', label: k.replace(/_/g, ' ') }; });
    if (extra.length) secs = secs.concat([{ id: '_other', title: 'Other answers', questions: extra }]);
    return secs;
  }

  // ── Client detail ───────────────────────────────────────────
  function detailView(id) {
    var main = h('main', { class: 'view' }, h('p', { text: 'Loading…' }));
    layout('submissions', main);
    api.getById(id).then(function (sub) { draw(sub); }, function () { S.clear(main).appendChild(h('p', null, 'That client wasn’t found. ', h('a', { href: '#submissions', text: 'Back to submissions' }))); });

    function draw(sub) {
      S.clear(main);
      var a = sub.answers || {};
      var notesTimer = null;
      var md = h('pre', { class: 'md', text: markdown(sub) });
      var notesState = h('span', { class: 'label', style: 'font-size:11px' });
      main.appendChild(h('a', { href: '#submissions', style: 'font-size:14px;text-decoration:none', text: '← All submissions' }));
      main.appendChild(h('div', { class: 'view-head', style: 'padding-bottom:20px;border-bottom:1px solid var(--umber)' },
        h('div', null,
          h('h1', { text: sub.business_name || 'Unnamed business' }),
          h('div', { style: 'font-size:14px;margin-top:8px', text: [sub.client_name, a.contact_role, sub.client_email, a.contact_phone, a.business_location].filter(Boolean).join(' · ') })),
        h('div', { class: 'label', style: 'text-align:right;line-height:1.8' },
          sub.submitted_at ? 'Submitted ' + S.formatDate(sub.submitted_at) : 'Not submitted yet', h('br'),
          a.brand_type === 'refresh' ? 'Brand refresh' : (a.brand_type === 'new' ? 'New brand' : ''))));

      var answersCol = h('div', { class: 'answers' }, allSections(sub).map(function (sec, i) {
        var qs = sec.questions.filter(function (q) { return !S.isEmpty(a[q.id]); });
        if (!qs.length) return null;
        return h('section', null, h('h2', null, h('span', { class: 'label', text: sec.id === '_other' ? '··' : pad(i + 1) }), sec.title),
          qs.map(function (q) { return h('div', { class: 'qa' }, h('div', { class: 'q', text: q.label }), answerView(q, a[q.id])); }));
      }));
      if (!answersCol.children.length) answersCol.appendChild(h('p', { class: 'muted', text: 'No answers yet.' }));

      var statusSel = h('select', { class: 'select', 'aria-label': 'Status', onChange: function (e) {
        var v = e.target.value;
        api.update(sub.id, { status: v }).then(function () { sub.status = v; md.textContent = markdown(sub); toast('Status updated'); }, function () { toast('Couldn’t update status'); });
      } }, STATUSES.map(function (s) { var o = h('option', { value: s, text: S.STATUS_LABELS[s] }); if (s === sub.status) o.selected = true; return o; }));
      var notes = h('textarea', { class: 'textarea', rows: 6, placeholder: 'Private — only you see these. They’re included at the end of the Notion export.', onInput: function (e) {
        sub.notes = e.target.value; md.textContent = markdown(sub); notesState.textContent = 'SAVING…';
        clearTimeout(notesTimer);
        notesTimer = setTimeout(function () { api.update(sub.id, { notes: sub.notes }).then(function () { notesState.textContent = 'SAVED'; }, function () { notesState.textContent = 'NOT SAVED'; }); }, 800);
      } }, sub.notes || '');

      var files = [];
      Object.keys(a).forEach(function (k) { if (Array.isArray(a[k])) a[k].forEach(function (f) { if (f && f.path) files.push(f.path); }); });

      main.appendChild(h('div', { class: 'detail-grid' }, answersCol,
        h('aside', { class: 'aside' },
          h('label', { class: 'field' }, h('span', { class: 'label', text: 'Status' }), statusSel),
          h('label', { class: 'field' }, h('span', { style: 'display:flex;justify-content:space-between' }, h('span', { class: 'label', text: 'Private notes' }), notesState), notes),
          h('div', { class: 'panel' },
            h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, h('span', { class: 'serif', style: 'font-size:20px', text: 'Export for Notion' }), h('span', { class: 'label', style: 'font-size:11px', text: 'Markdown' })),
            md,
            h('button', { type: 'button', class: 'btn btn-primary', onClick: function () { copy(md.textContent, 'Copied — paste it into a Notion page'); } }, 'Copy brief'),
            h('button', { type: 'button', class: 'btn btn-ghost', onClick: function () { downloadCsv(clientCsv(sub), fileSlug(sub.business_name) + '-brief-' + today() + '.csv'); } }, 'Download for Excel'),
            h('div', { class: 'pdf-row' }, h('span', { class: 'label', text: 'PDF' }),
              h('button', { type: 'button', class: 'btn btn-ghost', onClick: function () { downloadPdf(sub, 'white'); } }, 'White'),
              h('button', { type: 'button', class: 'btn btn-ghost', onClick: function () { downloadPdf(sub, 'almond'); } }, 'Almond')),
            h('span', { style: 'font-size:13px', text: 'Every export includes your private notes. Excel downloads a .csv (also opens in Numbers and Google Sheets). PDF opens the print window: choose “Save as PDF”. White is best for printing.' })),
          h('button', { type: 'button', class: 'small-btn danger', style: 'align-self:flex-start', onClick: function () {
            confirmBox('Delete this submission?', 'This permanently removes ' + (sub.business_name || 'this client') + '’s answers and uploaded files. It can’t be undone.', 'Delete').then(function (yes) {
              if (!yes) return;
              api.remove(sub.id, files).then(function () { toast('Deleted'); go('submissions'); }, function () { toast('Couldn’t delete'); });
            });
          } }, 'Delete submission'))));
    }
  }

  function answerView(q, v) {
    switch (q.type) {
      case 'words': case 'lettering':
        return h('div', null, (v || []).map(function (w) { return h('span', { class: 'word', text: w }); }));
      case 'sliders':
        return h('div', { class: 'dot-slider', style: (q.pairs || []).length === 1 ? 'grid-template-columns:minmax(0,1fr);max-width:360px' : null }, (q.pairs || []).map(function (p, i) {
          var val = v && v[i] !== undefined && v[i] !== null ? v[i] : 50;
          return h('div', { class: 's' }, h('div', { class: 'ends' }, h('span', { text: p[0] }), h('span', { text: p[1] })),
            h('div', { class: 'line', role: 'img', 'aria-label': p[0] + ' to ' + p[1] + ': ' + val + '%' }, h('span', { class: 'mark', style: 'left:' + val + '%' })));
        }));
      case 'colours':
        return h('div', { style: 'display:flex;gap:18px;flex-wrap:wrap' }, (v || []).filter(Boolean).map(function (c) {
          return h('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:6px' },
            h('span', { style: 'width:56px;height:56px;border-radius:50%;border:1px solid var(--line);background:' + c }), h('span', { class: 'label', style: 'font-size:11px', text: c }));
        }));
      case 'upload':
        var wrap = h('div', { class: 'thumbs' });
        (v || []).forEach(function (f) {
          var card = h('a', { class: 'thumb', target: '_blank', rel: 'noopener' }, h('span', { text: f.name }));
          wrap.appendChild(card);
          api.fileUrl(f.path).then(function (url) {
            if (!url) return;
            card.setAttribute('href', url);
            if (/^image\//.test(f.type || '') || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name)) card.insertBefore(h('img', { src: url, alt: f.name }), card.firstChild);
          });
        });
        return wrap;
      case 'links':
        return h('div', { style: 'display:flex;flex-direction:column;gap:4px' }, (v || []).filter(Boolean).map(function (u) {
          return /^https?:\/\//i.test(u) ? h('a', { href: u, target: '_blank', rel: 'noopener', text: u, style: 'word-break:break-all' }) : h('span', { text: u });
        }));
      default:
        return h('div', { class: 'a', text: S.answerText(q, v) });
    }
  }

  // ── Question editor ─────────────────────────────────────────
  var TYPES = [['short', 'Short answer'], ['long', 'Paragraph'], ['choice', 'Pick one'], ['words', 'Word picker'], ['sliders', 'Sliders'],
    ['colours', 'Colour circles'], ['lettering', 'Lettering picker'], ['upload', 'File upload'], ['links', 'Web links']];
  var TYPE_LABEL = {}; TYPES.forEach(function (t) { TYPE_LABEL[t[0]] = t[1]; });
  var ed = { draft: null, sec: 0, q: 0, dirty: false };
  function newId(prefix) { return prefix + '_' + Math.random().toString(36).slice(2, 8); }

  function editorView() {
    var main = h('main', { class: 'view' });
    layout('questions', main);
    if (!ed.draft || !ed.dirty) ed.draft = JSON.parse(JSON.stringify(state.config));
    draw();

    function mark() { ed.dirty = true; draw(); }
    function move(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return false; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; return true; }

    function draw() {
      S.clear(main);
      var secs = ed.draft.sections;
      if (ed.sec >= secs.length) ed.sec = Math.max(0, secs.length - 1);
      var sec = secs[ed.sec];
      var qs = sec ? sec.questions : [];
      if (ed.q >= qs.length) ed.q = Math.max(0, qs.length - 1);
      var q = qs[ed.q];

      main.appendChild(h('div', { class: 'view-head' },
        h('div', null, h('div', { class: 'label label-olive', style: 'margin-bottom:6px', text: 'Shape the questions' }), h('h1', { text: 'Questionnaire' })),
        h('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' },
          ed.dirty ? h('span', { class: 'label unsaved', text: 'Unpublished changes' }) : null,
          h('a', { class: 'btn btn-ghost', href: questionnaireLink(), target: '_blank', rel: 'noopener' }, 'Preview as client'),
          h('button', { type: 'button', class: 'btn btn-ghost', onClick: function () {
            confirmBox('Reset to the original questions?', 'This replaces your edited questions with the original set. Answers clients already gave are kept.', 'Reset').then(function (yes) {
              if (!yes) return;
              api.resetQuestions().then(function () { state.config = window.SENICA_DEFAULT_QUESTIONS; ed.draft = JSON.parse(JSON.stringify(state.config)); ed.dirty = false; ed.sec = ed.q = 0; draw(); toast('Questions reset'); });
            });
          } }, 'Reset'),
          h('button', { type: 'button', class: 'btn btn-olive', style: 'font-size:16px;padding:10px 22px', disabled: !ed.dirty, onClick: function () {
            api.saveQuestions(ed.draft).then(function () { state.config = JSON.parse(JSON.stringify(ed.draft)); ed.dirty = false; draw(); toast('Published — clients now see these questions'); }, function (e) { toast('Couldn’t save: ' + e.message); });
          } }, 'Publish changes'))));

      var sectionList = h('div', { class: 'ed-list' },
        h('div', { class: 'label', style: 'padding-bottom:8px', text: 'Sections' }),
        secs.map(function (s, i) {
          return h('button', { type: 'button', class: 'ed-item' + (i === ed.sec ? ' sel' : ''), onClick: function () { ed.sec = i; ed.q = 0; draw(); } },
            h('span', { class: 'label', style: 'font-size:11px', text: pad(i + 1) }), s.title);
        }),
        h('button', { type: 'button', class: 'small-btn', style: 'margin-top:8px;align-self:flex-start', onClick: function () {
          secs.push({ id: newId('section'), title: 'New section', intro: '', questions: [] }); ed.sec = secs.length - 1; ed.q = 0; mark();
        } }, '+ Add section'));

      var questionList = h('div', { style: 'display:flex;flex-direction:column;gap:10px;min-width:0' });
      if (sec) {
        questionList.appendChild(h('div', { class: 'ed-panel', style: 'position:static' },
          h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' }, h('span', { class: 'label', text: 'Section ' + pad(ed.sec + 1) }),
            h('div', { class: 'row-btns' },
              h('button', { type: 'button', class: 'small-btn', 'aria-label': 'Move section up', onClick: function () { if (move(secs, ed.sec, -1)) { ed.sec--; mark(); } } }, '↑'),
              h('button', { type: 'button', class: 'small-btn', 'aria-label': 'Move section down', onClick: function () { if (move(secs, ed.sec, 1)) { ed.sec++; mark(); } } }, '↓'),
              h('button', { type: 'button', class: 'small-btn danger', onClick: function () {
                confirmBox('Delete “' + sec.title + '”?', 'Its questions are removed from the questionnaire. Answers clients already gave are kept.', 'Delete').then(function (yes) { if (yes) { secs.splice(ed.sec, 1); ed.sec = Math.max(0, ed.sec - 1); mark(); } });
              } }, 'Delete'))),
          h('label', { class: 'field' }, h('span', { class: 'label', text: 'Title' }), h('input', { class: 'input', value: sec.title, onChange: function (e) { sec.title = e.target.value || 'Untitled'; mark(); } })),
          h('label', { class: 'field' }, h('span', { class: 'label', text: 'Intro line' }), h('input', { class: 'input', value: sec.intro || '', onChange: function (e) { sec.intro = e.target.value; mark(); } }))));
        questionList.appendChild(h('div', { class: 'label', style: 'margin-top:6px', text: 'Questions' }));
        qs.forEach(function (qq, i) {
          var meta = (TYPE_LABEL[qq.type] || qq.type) + (qq.required ? ' · required' : '') + (qq.showIf ? ' · ' + (qq.showIf.equals === 'refresh' ? 'refresh only' : 'new brands only') : '');
          questionList.appendChild(h('button', { type: 'button', class: 'q-card' + (i === ed.q ? ' sel' : ''), onClick: function () { ed.q = i; draw(); } },
            h('span', { style: 'display:flex;flex-direction:column' }, h('span', { class: 't', text: qq.label }), h('span', { class: 'm', text: meta }))));
        });
        questionList.appendChild(h('button', { type: 'button', class: 'q-card', style: 'border-style:dashed', onClick: function () {
          qs.push({ id: newId('q'), type: 'long', label: 'New question' }); ed.q = qs.length - 1; mark();
        } }, '+ Add question to this section'));
      }

      main.appendChild(h('div', { class: 'editor' }, sectionList, questionList, q ? questionPanel(q, qs) : h('div')));
    }

    function questionPanel(q, qs) {
      var field = function (label, control) { return h('label', { class: 'field' }, h('span', { class: 'label', text: label }), control); };
      var lines = function (arr) { return (arr || []).join('\n'); };
      var parseLines = function (t) { return t.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); };
      var showTo = q.showIf ? (q.showIf.equals === 'refresh' ? 'refresh' : 'new') : 'all';
      var panel = h('div', { class: 'ed-panel' },
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' },
          h('span', { class: 'serif', style: 'font-size:22px', text: 'Edit question' }),
          h('div', { class: 'row-btns' },
            h('button', { type: 'button', class: 'small-btn', 'aria-label': 'Move question up', onClick: function () { if (move(qs, ed.q, -1)) { ed.q--; mark(); } } }, '↑'),
            h('button', { type: 'button', class: 'small-btn', 'aria-label': 'Move question down', onClick: function () { if (move(qs, ed.q, 1)) { ed.q++; mark(); } } }, '↓'),
            h('button', { type: 'button', class: 'small-btn danger', onClick: function () { qs.splice(ed.q, 1); mark(); } }, 'Delete'))),
        field('Question', h('textarea', { class: 'textarea', rows: 2, onChange: function (e) { q.label = e.target.value || 'Untitled question'; mark(); } }, q.label)),
        field('Help text (optional)', h('input', { class: 'input', value: q.help || '', onChange: function (e) { q.help = e.target.value || undefined; mark(); } })),
        field('Answer type', h('select', { class: 'select', onChange: function (e) { q.type = e.target.value; if (q.type === 'sliders' && !q.pairs) q.pairs = [['Left', 'Right']]; if ((q.type === 'choice' || q.type === 'words' || q.type === 'lettering') && !q.options) q.options = []; mark(); } },
          TYPES.map(function (t) { var o = h('option', { value: t[0], text: t[1] }); if (t[0] === q.type) o.selected = true; return o; }))));

      if (q.type === 'short') panel.appendChild(field('Format', h('select', { class: 'select', onChange: function (e) { q.format = e.target.value === 'text' ? undefined : e.target.value; mark(); } },
        [['text', 'Text'], ['email', 'Email'], ['tel', 'Phone'], ['url', 'Website']].map(function (t) { var o = h('option', { value: t[0], text: t[1] }); if ((q.format || 'text') === t[0]) o.selected = true; return o; }))));
      if (q.type === 'choice') panel.appendChild(field('Options — one per line', h('textarea', { class: 'textarea', rows: 4, onChange: function (e) {
        q.options = parseLines(e.target.value).map(function (label) {
          var existing = (q.options || []).filter(function (o) { return (typeof o === 'object' ? o.label : o) === label; })[0];
          return existing && typeof existing === 'object' ? existing : { value: label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || newId('opt'), label: label };
        }); mark();
      } }, lines((q.options || []).map(function (o) { return typeof o === 'object' ? o.label : o; })))));
      if (q.type === 'words' || q.type === 'lettering') panel.appendChild(field(q.type === 'words' ? 'Word list — one per line' : 'Styles — one per line', h('textarea', { class: 'textarea', rows: 6, onChange: function (e) { q.options = parseLines(e.target.value); mark(); } }, lines(q.options))));
      if (q.type === 'words') {
        panel.appendChild(h('div', { style: 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px' },
          field('Min picks', h('input', { class: 'input', type: 'number', min: 0, value: q.min || '', onChange: function (e) { q.min = Number(e.target.value) || undefined; mark(); } })),
          field('Max picks', h('input', { class: 'input', type: 'number', min: 1, value: q.max || '', onChange: function (e) { q.max = Number(e.target.value) || undefined; mark(); } }))));
        panel.appendChild(h('label', { style: 'display:flex;gap:10px;align-items:center;font-size:14px' },
          h('input', { type: 'checkbox', checked: !!q.allowCustom, style: 'width:18px;height:18px;accent-color:var(--olive)', onChange: function (e) { q.allowCustom = e.target.checked; mark(); } }), 'Let clients add their own words'));
      }
      if (q.type === 'sliders') panel.appendChild(field('Slider pairs — one per line, as Left | Right', h('textarea', { class: 'textarea', rows: 5, onChange: function (e) {
        q.pairs = parseLines(e.target.value).map(function (l) { var p = l.split('|'); return [(p[0] || '').trim() || 'Left', (p[1] || '').trim() || 'Right']; }); mark();
      } }, lines((q.pairs || []).map(function (p) { return p[0] + ' | ' + p[1]; })))));
      if (q.type === 'colours') panel.appendChild(field('Number of circles', h('input', { class: 'input', type: 'number', min: 1, max: 6, value: q.count || 3, onChange: function (e) { q.count = Math.min(6, Math.max(1, Number(e.target.value) || 3)); mark(); } })));

      panel.appendChild(field('Show to', h('select', { class: 'select', onChange: function (e) {
        var v = e.target.value; q.showIf = v === 'all' ? undefined : { question: 'brand_type', equals: v }; mark();
      } }, [['all', 'Everyone'], ['new', 'New brands only'], ['refresh', 'Brand refreshes only']].map(function (t) { var o = h('option', { value: t[0], text: t[1] }); if (showTo === t[0]) o.selected = true; return o; }))));
      panel.appendChild(h('label', { style: 'display:flex;gap:10px;align-items:center;font-size:14px' },
        h('input', { type: 'checkbox', checked: !!q.required, style: 'width:18px;height:18px;accent-color:var(--olive)', onChange: function (e) { q.required = e.target.checked || undefined; mark(); } }), 'Required'));
      return panel;
    }
  }

  // ── Settings ────────────────────────────────────────────────
  function settingsView() {
    var main = h('main', { class: 'view', style: 'max-width:720px' }, h('p', { text: 'Loading…' }));
    layout('settings', main);
    api.getSettings().then(function (s) {
      s = s || {};
      S.clear(main);
      var alert = h('input', { class: 'input', type: 'email', value: s.alert_email || '', id: 'alert-email' });
      var contact = h('input', { class: 'input', type: 'email', value: s.contact_email || '', id: 'contact-email' });
      main.appendChild(h('div', null, h('div', { class: 'label label-olive', style: 'margin-bottom:6px', text: 'Studio' }), h('h1', { text: 'Settings' })));
      main.appendChild(h('div', { class: 'field' }, h('label', { class: 'q-label', for: 'alert-email', text: 'Send new-submission alerts to' }),
        h('div', { class: 'q-help', text: 'You’ll get an email here each time a client submits.' }), alert));
      main.appendChild(h('div', { class: 'field' }, h('label', { class: 'q-label', for: 'contact-email', text: 'Contact email shown to clients' }),
        h('div', { class: 'q-help', text: 'Appears as “Questions?” on the thank-you page.' }), contact));
      main.appendChild(h('button', { type: 'button', class: 'btn btn-olive', style: 'align-self:flex-start', onClick: function () {
        var ok = function (v) { return !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); };
        if (!ok(alert.value.trim()) || !ok(contact.value.trim())) { toast('Check the email addresses'); return; }
        api.saveSettings({ alert_email: alert.value.trim(), contact_email: contact.value.trim() }).then(function () { toast('Settings saved'); }, function (e) { toast('Couldn’t save: ' + e.message); });
      } }, 'Save settings'));
      main.appendChild(h('div', { class: 'panel', style: 'margin-top:12px' },
        h('span', { class: 'label', text: 'Your questionnaire link' }),
        h('span', { style: 'font-family:var(--mono);font-size:14px;word-break:break-all', text: questionnaireLink() }),
        h('button', { type: 'button', class: 'btn btn-primary', style: 'align-self:flex-start', onClick: function () { copy(questionnaireLink(), 'Questionnaire link copied'); } }, 'Copy link')));
    });
  }

  // ── Sign in ─────────────────────────────────────────────────
  function loginView(message) {
    S.clear(app);
    var email = h('input', { class: 'input', type: 'email', id: 'email', autocomplete: 'username', required: true });
    var pw = h('input', { class: 'input', type: 'password', id: 'pw', autocomplete: 'current-password', required: true });
    var msg = h('p', { class: 'error-text', role: 'alert', text: message || '' });
    var form = h('form', { class: 'login-form', onSubmit: function (e) {
      e.preventDefault(); msg.textContent = '';
      api.signIn(email.value.trim(), pw.value).then(start, function () { msg.textContent = 'That email and password didn’t match.'; });
    } },
      h('div', { class: 'label label-olive', text: 'Studio dashboard' }),
      h('h1', { class: 'serif', style: 'margin:0;font-weight:500;font-size:44px;line-height:1.05', text: 'Welcome back.' }),
      api.mode === 'demo' ? h('p', { style: 'margin:0', text: 'Preview mode: type any email and password to look around.' }) : null,
      h('label', { class: 'field' }, h('span', { class: 'label', text: 'Email' }), email),
      h('label', { class: 'field' }, h('span', { class: 'label', text: 'Password' }), pw),
      msg,
      h('button', { type: 'submit', class: 'btn btn-olive', style: 'align-self:flex-start' }, 'Sign in'),
      h('button', { type: 'button', class: 'btn-text', style: 'align-self:flex-start;text-decoration:underline;font-size:14px', onClick: function () {
        if (!email.value.trim()) { msg.textContent = 'Type your email first, then click this again.'; return; }
        api.resetPassword(email.value.trim()).then(function () { msg.textContent = 'If that email has an account, a reset link is on its way.'; });
      } }, 'Forgotten your password?'));
    app.appendChild(h('div', { class: 'login' },
      h('div', { class: 'login-left' }, h('img', { src: IMG + 'logo-almond.png', alt: 'Senica', style: 'height:36px;width:auto;align-self:flex-start' }),
        h('img', { src: IMG + 'wheat-3-pair-almond.png', alt: '', style: 'max-height:380px;object-fit:contain' }),
        h('p', { class: 'serif', style: 'font-style:italic;font-size:24px;margin:0', text: 'Good brands are grown, not made.' })),
      form));
  }

  // ── New password (from a reset email) ───────────────────────
  var recovering = false;
  function newPasswordView() {
    recovering = true;
    S.clear(app);
    var pw = h('input', { class: 'input', type: 'password', id: 'npw', autocomplete: 'new-password', minlength: 8, required: true });
    var msg = h('p', { class: 'error-text', role: 'alert' });
    app.appendChild(h('form', { class: 'login-form', style: 'margin:0 auto', onSubmit: function (e) {
      e.preventDefault();
      if (pw.value.length < 8) { msg.textContent = 'Use at least 8 characters.'; return; }
      api.updatePassword(pw.value).then(function () { recovering = false; try { history.replaceState(null, '', location.pathname); } catch (x) {} toast('Password updated'); start(); },
        function (x) { msg.textContent = 'Couldn’t update password: ' + x.message; });
    } },
      h('h1', { class: 'serif', style: 'margin:0;font-weight:500;font-size:40px', text: 'Choose a new password' }),
      h('label', { class: 'field' }, h('span', { class: 'label', text: 'New password' }), pw), msg,
      h('button', { type: 'submit', class: 'btn btn-olive', style: 'align-self:flex-start' }, 'Save password')));
  }
  if (api.onRecovery) api.onRecovery(newPasswordView);

  // ── Start ───────────────────────────────────────────────────
  function start() {
    if (recovering) return;
    state.ready = false;
    api.session().then(function (session) {
      if (!session) return loginView();
      return api.isAdmin().then(function (ok) {
        if (!ok) { api.signOut(); return loginView('This account isn’t set up as a studio admin yet — see step 5 of the README.'); }
        return S.loadQuestions().then(function (cfg) { state.config = cfg; state.ready = true; route(); });
      });
    }).catch(function (e) { loginView('Something went wrong: ' + e.message); });
  }
  start();
})();
