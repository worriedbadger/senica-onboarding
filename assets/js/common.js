// Shared helpers for the questionnaire and the dashboard.
(function () {
  'use strict';

  var cfg = window.SENICA_CONFIG || {};
  var configured = cfg.supabaseUrl && cfg.supabaseUrl.indexOf('PASTE_') !== 0 &&
                   cfg.supabaseAnonKey && cfg.supabaseAnonKey.indexOf('PASTE_') !== 0;

  var sb = null;
  if (configured && window.supabase && window.supabase.createClient) {
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  }

  // Tiny element builder. Text is always set with textContent, never as HTML.
  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.setAttribute('style', v);
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'readOnly' || k === 'multiple') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : String(v));
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(el, c); }); return; }
    if (typeof child === 'string' || typeof child === 'number') { el.appendChild(document.createTextNode(String(child))); return; }
    el.appendChild(child);
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  function isVisible(q, answers) {
    if (!q.showIf || !q.showIf.question) return true;
    return (answers || {})[q.showIf.question] === q.showIf.equals;
  }

  function isEmpty(v) {
    if (v === null || v === undefined) return true;
    if (typeof v === 'string') return v.trim() === '';
    if (Array.isArray(v)) return v.filter(function (x) { return x !== null && x !== '' && x !== undefined; }).length === 0;
    if (typeof v === 'object') return Object.keys(v).length === 0;
    return false;
  }

  function optionLabel(q, value) {
    var opts = q.options || [];
    for (var i = 0; i < opts.length; i++) {
      var o = opts[i];
      if (typeof o === 'object' && o.value === value) return o.label;
    }
    return value;
  }

  function sliderBar(v) {
    var n = Math.round((Number(v) || 0) / 10);
    var s = '';
    for (var i = 0; i < 10; i++) s += i < n ? '▮' : '▯';
    return s;
  }

  // Plain-text version of an answer (used in the review screen, dashboard and Notion export).
  function answerText(q, v) {
    if (isEmpty(v)) return '';
    switch (q.type) {
      case 'choice': return optionLabel(q, v);
      case 'words':
      case 'lettering': return (v || []).join(', ');
      case 'sliders':
        return (q.pairs || []).map(function (p, i) {
          var val = v && v[i] !== undefined && v[i] !== null ? v[i] : 50;
          return p[0] + ' ' + sliderBar(val) + ' ' + p[1];
        }).join('\n');
      case 'colours': return (v || []).filter(Boolean).join(', ');
      case 'upload': return (v || []).map(function (f) { return f.name; }).join(', ');
      case 'links': return (v || []).filter(Boolean).join('\n');
      default: return String(v);
    }
  }

  function formatDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return d.toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function loadQuestions() {
    var fallback = window.SENICA_DEFAULT_QUESTIONS;
    if (!sb) return Promise.resolve(fallback);
    return sb.from('questionnaire').select('config').eq('id', 1).maybeSingle().then(function (res) {
      if (res.data && res.data.config && res.data.config.sections) return res.data.config;
      return fallback;
    }, function () { return fallback; });
  }

  // ── Choosing sections ──────────────────────────────────────
  // A submission's `sections` is a list of section ids, or null for "every section".
  // About you comes first, and the core sections below are in every questionnaire.
  var REQUIRED_SECTION = 'about';
  var CORE_SECTIONS = ['about', 'business', 'story', 'audience', 'different', 'personality', 'wrapup'];
  function isCore(id) { return CORE_SECTIONS.indexOf(id) > -1; }
  var DEFAULT_SECTION_SETTINGS = {
    picker_enabled: true,
    always_include: [],
    presets: [
      { name: 'Full brand', sections: null },
      { name: 'Brand refresh', sections: ['tone', 'visual'] },
      { name: 'Visual identity', sections: ['inspiration', 'visual'] },
      { name: 'Voice only', sections: ['tone'] },
      { name: 'Operations', sections: ['systems'] }
    ]
  };
  function sectionSettings(s) {
    s = s || {};
    var d = DEFAULT_SECTION_SETTINGS;
    return {
      picker_enabled: s.picker_enabled === undefined || s.picker_enabled === null ? d.picker_enabled : !!s.picker_enabled,
      always_include: Array.isArray(s.always_include) ? s.always_include : d.always_include.slice(),
      presets: Array.isArray(s.presets) ? s.presets : JSON.parse(JSON.stringify(d.presets))
    };
  }
  // The config's sections that are in `ids` (null = all), in questionnaire order.
  function chosenSections(config, ids) {
    var all = (config && config.sections) || [];
    if (!ids) return all.slice();
    return all.filter(function (s) { return isCore(s.id) || ids.indexOf(s.id) > -1; });
  }
  function sectionMinutes(sec) {
    if (sec.minutes) return sec.minutes;
    return Math.max(1, Math.round((sec.questions || []).length * 0.6));
  }
  function totalMinutes(secs) { return secs.reduce(function (t, s) { return t + sectionMinutes(s); }, 0); }
  // Client notes on each section live in answers._notes, keyed by section id.
  function sectionNote(answers, id) {
    var n = answers && answers._notes;
    return n && typeof n[id] === 'string' ? n[id].trim() : '';
  }
  // Does this section have any answers (or a note)?
  function sectionTouched(sec, answers) {
    return !!sectionNote(answers, sec.id) || (sec.questions || []).some(function (q) { return !isEmpty((answers || {})[q.id]); });
  }

  var STATUS_LABELS = {
    in_progress: 'In progress', new: 'New', reviewing: 'Reviewing',
    proposal_sent: 'Proposal sent', active: 'Active', archived: 'Archived'
  };

  window.Senica = {
    sb: sb, configured: !!sb, h: h, clear: clear, isVisible: isVisible, isEmpty: isEmpty,
    answerText: answerText, sliderBar: sliderBar, optionLabel: optionLabel,
    formatDate: formatDate, loadQuestions: loadQuestions, STATUS_LABELS: STATUS_LABELS,
    REQUIRED_SECTION: REQUIRED_SECTION, CORE_SECTIONS: CORE_SECTIONS, isCore: isCore, sectionSettings: sectionSettings, chosenSections: chosenSections,
    sectionMinutes: sectionMinutes, totalMinutes: totalMinutes, sectionNote: sectionNote, sectionTouched: sectionTouched
  };
})();
