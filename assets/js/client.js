// Client questionnaire: welcome → sections → review → thank you.
(function () {
  'use strict';
  var S = window.Senica, h = S.h, api = S.api;
  var app = document.getElementById('app');
  var IMG = 'assets/img/';
  var WORDS = ['ONE','TWO','THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE','TEN','ELEVEN','TWELVE','THIRTEEN','FOURTEEN','FIFTEEN'];
  var MAX_FILE = 20 * 1024 * 1024;

  var state = { config: null, token: null, answers: {}, step: 'welcome', submittedAt: null, contactEmail: '', errors: {}, notice: '',
    sections: null, sectionsBy: null, canAdd: false, settings: S.sectionSettings(null) };
  var saveTimer = null, saveEl = null;

  // ── Helpers ─────────────────────────────────────────────────
  function sections() {
    return S.chosenSections(state.config, state.sections).filter(function (s) {
      return (s.questions || []).some(function (q) { return S.isVisible(q, state.answers); });
    });
  }
  function visibleQs(sec) { return (sec.questions || []).filter(function (q) { return S.isVisible(q, state.answers); }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function link() { return location.origin + location.pathname + '?t=' + state.token; }
  function setUrl() {
    try { history.replaceState(null, '', '?t=' + state.token); } catch (e) {}
    if (api.mode === 'demo') { try { localStorage.setItem('senica_demo_last_token', state.token); } catch (e) {} }
  }
  function top() { window.scrollTo(0, 0); }
  function goStep(step) { saveNow(); state.step = step; render(); top(); }
  // Can this client choose their sections? On a link the studio made, only if the studio allowed it.
  function pickerAllowed() { return state.sectionsBy === 'studio' ? state.canAdd : state.settings.picker_enabled; }
  function toast(msg) {
    var t = h('div', { class: 'toast', role: 'status', text: msg }); document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }
  function copy(text) {
    var done = function () { toast('Link copied'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
    function fallback() {
      var ta = h('textarea', { value: text, style: 'position:fixed;opacity:0' }); document.body.appendChild(ta);
      ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove();
    }
  }
  function svgEl(markup) { var d = document.createElement('div'); d.innerHTML = markup; return d.firstChild; } // static markup only
  var ARROW = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>';
  var TICK = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#E8DEBF" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5 9-10"></path></svg>';
  var BOOKMARK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"></path></svg>';
  var CROSS = '<svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8"></path></svg>';

  // ── Saving ──────────────────────────────────────────────────
  function setSave(text) { if (saveEl) saveEl.textContent = text; }
  function scheduleSave() {
    if (!state.token) return;
    setSave('SAVING…');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 900);
  }
  function saveNow() {
    clearTimeout(saveTimer);
    if (!state.token) return Promise.resolve();
    var payload = Object.assign({}, state.answers, { _step: typeof state.step === 'number' ? state.step : 0 });
    return api.save(state.token, payload).then(function () { setSave('SAVED'); },
      function () { setSave('NOT SAVED — CHECK YOUR CONNECTION'); });
  }
  function setAnswer(id, value, rerender) {
    state.answers[id] = value;
    if (state.errors[id]) { delete state.errors[id]; rerender = true; }
    scheduleSave();
    if (rerender) render();
  }

  // ── Validation ──────────────────────────────────────────────
  function validate(qs) {
    var errors = {};
    qs.forEach(function (q) {
      var v = state.answers[q.id];
      if (q.required && S.isEmpty(v)) errors[q.id] = 'Please answer this one.';
      else if (q.format === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim())) errors[q.id] = 'That email address doesn’t look quite right.';
    });
    return errors;
  }

  // ── Screens ─────────────────────────────────────────────────
  function render() {
    S.clear(app);
    saveEl = h('span', { class: 'label save-state', text: state.token ? 'SAVED' : '' });
    if (state.step === 'welcome') app.appendChild(welcome());
    else if (state.step === 'review') app.appendChild(shell(review(), 'review'));
    else if (state.step === 'pick') app.appendChild(shell(pickView(), 'pick'));
    else if (state.step === 'thanks') app.appendChild(thanks());
    else app.appendChild(shell(stepView(state.step), state.step));
    if (api.mode === 'demo') app.appendChild(h('div', { class: 'demo-badge label' }, 'Preview mode · saved in this browser only · ',
      h('a', { href: 'admin/index.html', style: 'color:inherit', text: 'Open dashboard' }), ' · ',
      h('a', { href: location.pathname, style: 'color:inherit', text: 'Start a new one', onClick: startOver })));
  }

  function welcome() {
    var secs = sections(), mins = S.totalMinutes(secs);
    var NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
    var count = NUM[secs.length] || String(secs.length);
    var timeText = mins >= 20 ? (Math.floor(mins / 5) * 5 - 5) + '–' + (Math.floor(mins / 5) * 5 + 5) + ' minutes.' : 'About ' + mins + ' minutes.';
    var points = [
      ['01', timeText, ' ' + count + ' short section' + (secs.length === 1 ? '' : 's') + ', most questions optional.'],
      ['02', 'Save as you go.', ' Grab your private link and finish later.'],
      ['03', 'I’ll be in touch', ' to talk next steps.']
    ];
    return h('div', { class: 'welcome' },
      h('section', { class: 'welcome-left' },
        h('img', { src: IMG + 'logo-almond.png', alt: 'Senica', style: 'height:36px;width:auto;align-self:flex-start' }),
        h('div', { class: 'spacer', style: 'margin-top:auto' }),
        h('div', { class: 'label', text: 'Client onboarding' }),
        h('h1', null, 'Every brand starts with a ', h('em', { text: 'good' }), ' conversation.'),
        h('p', { text: 'Tell me about your business, your people and the feeling you want to create. I’ll take it from there.' }),
        state.notice ? h('p', { class: 'label', text: state.notice }) : null,
        h('button', { type: 'button', class: 'btn btn-almond', onClick: begin }, state.answers._step !== undefined ? 'Continue' : 'Let’s begin'),
        h('p', { class: 'privacy', text: 'Your answers are stored securely and only used to prepare your brand work.' })
      ),
      h('section', { class: 'welcome-right' },
        h('div', { class: 'label', style: 'text-align:right', text: 'Kia ora' }),
        h('img', { src: IMG + 'wheat-3-pair.png', alt: '', class: 'welcome-art' }),
        h('p', { class: 'welcome-quote', text: 'Good brands are grown, not made.' }),
        h('div', { class: 'points' }, points.map(function (p) {
          return h('div', null, h('span', { class: 'label', text: p[0] }), h('span', null, h('strong', { style: 'font-weight:600', text: p[1] }), p[2]));
        }))
      )
    );
  }

  function begin() {
    var go = function () { state.step = typeof state.answers._step === 'number' ? Math.min(state.answers._step, sections().length - 1) : 0; render(); top(); };
    if (state.token) return go();
    var btn = app.querySelector('.btn-almond'); if (btn) { btn.disabled = true; btn.textContent = 'One moment…'; }
    api.start().then(function (token) { state.token = token; setUrl(); go(); },
      function () { if (btn) { btn.disabled = false; btn.textContent = 'Let’s begin'; } toast('Sorry, something went wrong. Please try again.'); });
  }

  function shell(main, current) {
    var secs = sections();
    var idx = current === 'review' ? secs.length : (current === 'pick' ? 0 : current);
    var pct = Math.round(((current === 'review' ? secs.length : idx + 1) / secs.length) * 100);
    var progressText = current === 'review' ? 'REVIEW' : (current === 'pick' ? '01 DONE' : pad(idx + 1) + ' / ' + pad(secs.length));
    var bar = h('header', { class: 'topbar' },
      h('img', { src: IMG + 'logo-umber.png', alt: 'Senica', class: 'logo' }),
      h('div', { class: 'progress' },
        h('span', { class: 'label', style: 'white-space:nowrap', text: progressText }),
        h('div', { class: 'progress-track' }, h('div', { class: 'progress-fill', style: 'width:' + pct + '%' }))
      ),
      h('button', { type: 'button', class: 'btn btn-ghost save-full', style: 'padding:10px 18px;min-height:40px;font-weight:500;font-size:14px', onClick: openSaveModal }, 'Save & get my link'),
      h('button', { type: 'button', class: 'btn btn-ghost save-icon', 'aria-label': 'Save and get my link', style: 'padding:0;width:44px;min-height:44px', onClick: openSaveModal }, svgEl(BOOKMARK))
    );
    var nav = h('nav', { class: 'side-nav', 'aria-label': 'Sections' },
      secs.map(function (s, i) {
        var cur = current === i;
        return h('button', { type: 'button', class: (cur ? 'current' : (i < idx || (current === 'pick' && i === 0) ? 'done' : '')), 'aria-current': cur ? 'step' : null,
          onClick: function () { goStep(i); } },
          h('span', { class: 'label', text: pad(i + 1) }), h('span', { text: s.title }));
      }),
      pickerAllowed() ? h('button', { type: 'button', class: current === 'pick' ? 'current' : '', 'aria-current': current === 'pick' ? 'step' : null, onClick: function () { goStep('pick'); } },
        h('span', { class: 'label', text: '+' }), h('span', { text: 'Change sections' })) : null,
      h('button', { type: 'button', class: current === 'review' ? 'current' : '', onClick: function () { goStep('review'); } },
        h('span', { class: 'label', text: '✓' }), h('span', { text: 'Review' })),
      h('img', { src: IMG + 'wheat-5-solid-upright.png', alt: '', class: 'side-art' })
    );
    return h('div', { class: 'shell' }, bar, h('div', { class: 'layout' }, nav, main));
  }

  function stepView(i) {
    var secs = sections();
    if (i >= secs.length) i = secs.length - 1;
    var sec = secs[i];
    var qs = visibleQs(sec);
    var isLast = i === secs.length - 1;
    var next = function () {
      var errs = validate(qs);
      state.errors = errs;
      if (Object.keys(errs).length) {
        render();
        var first = app.querySelector('.has-error'); if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (sec.id === S.REQUIRED_SECTION && pickerAllowed() && !state.answers._picked) return goStep('pick');
      goStep(isLast ? 'review' : i + 1);
    };
    var showPickNext = sec.id === S.REQUIRED_SECTION && pickerAllowed() && !state.answers._picked;
    return h('main', { class: 'step' },
      h('div', null,
        h('div', { class: 'label label-olive', style: 'margin-bottom:6px', text: 'Section ' + (WORDS[i] || (i + 1)) }),
        h('h1', { text: sec.title }),
        sec.intro ? h('p', { class: 'step-intro', text: sec.intro }) : null
      ),
      qs.map(question),
      notesBox(sec),
      h('div', { class: 'step-foot' },
        i > 0 ? h('button', { type: 'button', class: 'btn-text', onClick: function () { goStep(i - 1); } }, '← Back')
              : h('button', { type: 'button', class: 'btn-text', onClick: function () { goStep('welcome'); } }, '← Welcome'),
        saveEl,
        h('button', { type: 'button', class: 'btn btn-primary', onClick: next }, showPickNext ? 'Next: choose your sections' : (isLast ? 'Review my answers' : 'Next: ' + secs[i + 1].title), svgEl(ARROW))
      )
    );
  }

  // A free-text note at the end of every section.
  function notesBox(sec) {
    var id = 'note-' + sec.id;
    var notes = state.answers._notes || {};
    return h('div', { class: 'notes-box' },
      h('div', { class: 'notes-head' }, h('label', { for: id, text: 'Notes on this section' }), h('span', { class: 'label', text: 'Optional' })),
      h('div', { id: id + '-help', style: 'font-size:14px', text: 'Anything the questions didn’t cover, or that you’d like me to know about your answers.' }),
      h('textarea', { class: 'textarea', id: id, rows: 2, placeholder: 'Add a note…', 'aria-describedby': id + '-help', onInput: function (e) {
        var n = Object.assign({}, state.answers._notes || {}); n[sec.id] = e.target.value;
        setAnswer('_notes', n);
      } }, notes[sec.id] || ''));
  }

  // ── Choose your sections ────────────────────────────────────
  var CHECK = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5 9-10"></path></svg>';
  function pickView() {
    var all = (state.config.sections || []).filter(function (s) { return s.id !== S.REQUIRED_SECTION; });
    var studio = state.sectionsBy === 'studio';
    // Locked: the studio's own picks on a link they made, otherwise the "always include" sections.
    var locked = studio ? (state.sections || []) : state.settings.always_include;
    var isLocked = function (id) { return S.isCore(id) || locked.indexOf(id) > -1; };
    var draft = state.pickDraft || (state.sections ? state.sections.slice() : all.map(function (s) { return s.id; }));
    state.pickDraft = draft;
    var picked = function (id) { return isLocked(id) || draft.indexOf(id) > -1; };
    var optional = all.filter(function (s) { return !isLocked(s.id); });
    var everything = optional.every(function (s) { return picked(s.id); });
    var chosen = all.filter(function (s) { return picked(s.id); });
    var about = (state.config.sections || []).filter(function (s) { return s.id === S.REQUIRED_SECTION; });
    var mins = S.totalMinutes(about.concat(chosen));
    var toggle = function (id) {
      state.pickDraft = draft.indexOf(id) > -1 ? draft.filter(function (x) { return x !== id; }) : draft.concat([id]);
      render();
    };
    var box = function (on) { return h('span', { class: 'pick-box' + (on ? ' on' : '') }, on ? svgEl(CHECK) : null); };
    var finish = function () {
      var ids = [S.REQUIRED_SECTION].concat(all.filter(function (s) { return picked(s.id); }).map(function (s) { return s.id; }));
      var everyId = ids.length === (state.config.sections || []).length;
      var save = studio ? ids : (everyId ? null : ids);
      state.sections = studio ? ids : save;
      state.answers._picked = true; state.pickDraft = null;
      var firstNext = sections()[1];
      api.setSections(state.token, save).then(null, function () { toast('Sorry, that didn’t save. Please try again.'); });
      goStep(firstNext ? 1 : 'review');
    };
    var nextSec = all.filter(function (s) { return picked(s.id); })[0];
    return h('main', { class: 'step pick' },
      h('div', { style: 'display:flex;flex-direction:column;gap:10px;max-width:760px' },
        h('div', { class: 'label label-olive', text: 'Before we go on' }),
        h('h1', null, 'What would you like ', h('em', { text: 'help' }), ' with?'),
        h('p', { class: 'step-intro', style: 'font-size:17px;line-height:1.6' },
          studio ? 'I’ve picked the sections I think you need. Add any others you’d like help with.'
                 : 'Tick the parts of your brand you’d like to work on. You’ll only see questions for those, and you can change this later.')),
      optional.length ? h('button', { type: 'button', class: 'pick-all', 'aria-pressed': String(everything), onClick: function () {
        state.pickDraft = everything ? [] : all.map(function (s) { return s.id; }); render();
      } }, box(everything), h('span', { style: 'display:flex;flex-direction:column;gap:2px' },
        h('span', { style: 'font-size:18px;font-weight:600', text: 'Everything' }),
        h('span', { style: 'font-size:14px', text: 'The full brand questionnaire, all ' + ((state.config.sections || []).length) + ' sections. About ' + S.totalMinutes(state.config.sections || []) + ' minutes.' }))) : null,
      studio ? null : h('p', { class: 'pick-tip', text: 'Even if you only need help with a few things, the full questionnaire helps me get the vibe of your business. Leave a note on any section you’re happy with as it is.' }),
      h('div', { class: 'pick-core' }, h('span', { class: 'label', text: 'Included for everyone' }),
        h('span', { class: 'core-pills' }, (state.config.sections || []).filter(function (s) { return S.isCore(s.id); }).map(function (s) {
          return h('span', { class: 'core-pill' }, svgEl(CHECK), s.title);
        }))),
      h('div', { class: 'pick-grid' }, all.filter(function (s) { return !S.isCore(s.id); }).map(function (s) {
        var on = picked(s.id), lock = isLocked(s.id);
        var num = (state.config.sections || []).indexOf(s) + 1;
        return h('button', { type: 'button', class: 'pick-card', 'aria-pressed': String(on), 'aria-disabled': lock ? 'true' : null, onClick: function () { if (!lock) toggle(s.id); } },
          box(on),
          h('span', { style: 'display:flex;flex-direction:column;gap:4px;min-width:0' },
            h('span', { style: 'display:flex;gap:10px;align-items:baseline' }, h('span', { class: 'label', text: pad(num) }), h('span', { style: 'font-size:17px;font-weight:600', text: s.title })),
            s.intro ? h('span', { style: 'font-size:14px;line-height:1.45', text: s.intro }) : null,
            lock ? h('span', { class: 'label label-olive', style: 'margin-top:2px', text: studio && state.settings.always_include.indexOf(s.id) < 0 ? 'Chosen for you' : 'Always included' }) : null));
      })),
      h('div', { class: 'step-foot' },
        h('button', { type: 'button', class: 'btn-text', onClick: function () { state.pickDraft = null; goStep(0); } }, '← ' + ((about[0] && about[0].title) || 'Back')),
        h('span', { class: 'label', text: (chosen.length + about.length) + ' sections · about ' + mins + ' minutes' }),
        h('button', { type: 'button', class: 'btn btn-primary', onClick: finish }, nextSec ? 'Next: ' + nextSec.title : 'Review my answers', svgEl(ARROW))));
  }

  // ── Questions ───────────────────────────────────────────────
  function question(q) {
    var id = 'q-' + q.id;
    var err = state.errors[q.id];
    var labelEl = h(q.type === 'short' || q.type === 'long' ? 'label' : 'div', { class: 'q-label', for: (q.type === 'short' || q.type === 'long') ? id : null, id: id + '-label' },
      q.label, q.required ? h('span', { class: 'req', 'aria-hidden': 'true', text: ' *' }) : null);
    var control;
    switch (q.type) {
      case 'short': control = shortInput(q, id); break;
      case 'long': control = longInput(q, id); break;
      case 'choice': control = choice(q); break;
      case 'words': control = words(q); break;
      case 'sliders': control = sliders(q); break;
      case 'colours': control = colours(q); break;
      case 'lettering': control = lettering(q); break;
      case 'upload': control = upload(q); break;
      case 'links': control = links(q); break;
      default: control = longInput(q, id);
    }
    return h('div', { class: 'field' + (err ? ' has-error' : ''), role: (q.type === 'short' || q.type === 'long') ? null : 'group', 'aria-labelledby': (q.type === 'short' || q.type === 'long') ? null : id + '-label' },
      labelEl,
      q.help ? h('div', { class: 'q-help', text: q.help }) : null,
      control,
      err ? h('div', { class: 'error-text', role: 'alert', text: err }) : null
    );
  }

  function shortInput(q, id) {
    var type = { email: 'email', tel: 'tel', url: 'url' }[q.format] || 'text';
    return h('input', { class: 'input', id: id, type: type, value: state.answers[q.id] || '', placeholder: q.placeholder || '',
      autocomplete: { contact_name: 'name', contact_email: 'email', contact_phone: 'tel', business_name: 'organization' }[q.id] || null,
      onInput: function (e) { setAnswer(q.id, e.target.value); }, style: 'max-width:560px' });
  }
  function longInput(q, id) {
    return h('textarea', { class: 'textarea', id: id, rows: 4, placeholder: q.placeholder || '', onInput: function (e) { setAnswer(q.id, e.target.value); } }, state.answers[q.id] || '');
  }
  function choice(q) {
    var cur = state.answers[q.id];
    return h('div', { class: 'choice-list', style: 'max-width:560px' }, (q.options || []).map(function (o) {
      var val = typeof o === 'object' ? o.value : o, label = typeof o === 'object' ? o.label : o;
      return h('button', { type: 'button', class: 'choice', 'aria-pressed': String(cur === val), onClick: function () { setAnswer(q.id, cur === val ? '' : val, true); } },
        h('span', { class: 'dot' }), label);
    }));
  }
  function words(q) {
    var cur = (state.answers[q.id] || []).slice();
    var max = q.max || 99;
    var list = (q.options || []).slice();
    cur.forEach(function (w) { if (list.indexOf(w) < 0) list.push(w); });
    var addInput = h('input', { class: 'input', type: 'text', placeholder: 'Add your own', 'aria-label': 'Add your own word', style: 'width:200px;padding:9px 12px;font-size:14px',
      onKeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); add(); } } });
    function add() {
      var w = addInput.value.trim(); if (!w) return;
      if (cur.indexOf(w) < 0) { if (cur.length >= max) { toast('You can pick up to ' + max + '.'); return; } cur.push(w); }
      setAnswer(q.id, cur, true);
    }
    return h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
      h('div', { class: 'chips' }, list.map(function (w) {
        var on = cur.indexOf(w) > -1;
        return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onClick: function () {
          if (on) cur = cur.filter(function (x) { return x !== w; });
          else { if (cur.length >= max) { toast('You can pick up to ' + max + '. Unselect one first.'); return; } cur.push(w); }
          setAnswer(q.id, cur, true);
        } }, w);
      })),
      q.allowCustom ? h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, addInput, h('button', { type: 'button', class: 'chip chip-add', onClick: add }, '+ Add')) : null,
      h('div', { class: 'label', text: cur.length + (q.min || q.max ? ' of ' + (q.min && q.max ? q.min + '–' + q.max : (q.max || q.min)) : '') + ' chosen' })
    );
  }
  function sliders(q) {
    var pairs = q.pairs || [];
    var cur = (state.answers[q.id] || []).slice();
    return h('div', { class: 'slider-grid' + (pairs.length === 1 ? ' single' : '') }, pairs.map(function (p, i) {
      var v = cur[i] !== undefined && cur[i] !== null ? cur[i] : 50;
      return h('label', { class: 'slider' },
        h('span', { class: 'ends' }, h('span', { text: p[0] }), h('span', { text: p[1] })),
        h('input', { type: 'range', min: 0, max: 100, value: v, 'aria-label': p[0] + ' to ' + p[1],
          onInput: function (e) { cur[i] = Number(e.target.value); for (var k = 0; k < pairs.length; k++) if (cur[k] === undefined || cur[k] === null) cur[k] = 50; setAnswer(q.id, cur.slice()); } })
      );
    }));
  }
  function colours(q) {
    var n = q.count || 3;
    var cur = (state.answers[q.id] || []).slice(); while (cur.length < n) cur.push(null);
    return h('div', { class: 'colour-row' }, cur.slice(0, n).map(function (c, i) {
      var circle = h('label', { class: 'colour-circle ' + (c ? 'filled' : 'empty'), style: c ? 'background:' + c : null },
        c ? null : h('span', { 'aria-hidden': 'true', text: '+' }),
        h('input', { type: 'color', value: c || '#877E32', 'aria-label': 'Pick colour ' + (i + 1),
          onInput: function (e) { circle.style.background = e.target.value; circle.className = 'colour-circle filled'; var s = circle.querySelector('span'); if (s) s.remove(); hex.value = e.target.value.toUpperCase(); },
          onChange: function (e) { cur[i] = e.target.value.toUpperCase(); setAnswer(q.id, cur.slice(), true); } })
      );
      var hex = h('input', { class: 'hex-input', type: 'text', value: c || '', placeholder: '#HEX', 'aria-label': 'Hex code for colour ' + (i + 1),
        onChange: function (e) {
          var t = e.target.value.trim(); if (t && t[0] !== '#') t = '#' + t;
          if (!t) cur[i] = null; else if (/^#[0-9a-fA-F]{6}$/.test(t)) cur[i] = t.toUpperCase(); else { toast('Use a 6-digit hex code, like #877E32'); return; }
          setAnswer(q.id, cur.slice(), true);
        } });
      return h('div', { class: 'colour-item' }, circle, h('span', { class: 'label', style: 'font-size:11px', text: 'Colour ' + (i + 1) }), hex);
    }));
  }
  var LETTER_FONTS = { 'Serif': "font-family:'Fraunces',serif", 'Sans-serif': "font-family:'DM Sans',sans-serif", 'Script': "font-family:'Pinyon Script',cursive",
    'Display': "font-family:'Fraunces',serif;font-weight:700", 'Handwritten': "font-family:'Caveat Brush',cursive" };
  function lettering(q) {
    var cur = (state.answers[q.id] || []).slice();
    return h('div', { class: 'lettering-grid' }, (q.options || []).map(function (o) {
      var on = cur.indexOf(o) > -1, font = LETTER_FONTS[o];
      return h('button', { type: 'button', class: 'letter-card', 'aria-pressed': String(on), onClick: function () {
        cur = on ? cur.filter(function (x) { return x !== o; }) : cur.concat([o]); setAnswer(q.id, cur, true);
      } }, h('span', { class: 'aa', style: font || "font-family:'Fraunces',serif;font-style:italic;font-size:22px", text: font ? 'Aa' : o }), h('span', { class: 'label', style: 'font-size:11px', text: o }));
    }));
  }
  function upload(q) {
    var cur = (state.answers[q.id] || []).slice();
    var status = h('span', { class: 'label', 'aria-live': 'polite' });
    var input = h('input', { type: 'file', multiple: true, accept: 'image/*,application/pdf', class: 'sr-only', id: 'file-' + q.id,
      onChange: function (e) {
        var files = Array.prototype.slice.call(e.target.files || []);
        if (!files.length) return;
        var tooBig = files.filter(function (f) { return f.size > MAX_FILE; });
        if (tooBig.length) toast(tooBig[0].name + ' is over 20 MB, so it was skipped.');
        files = files.filter(function (f) { return f.size <= MAX_FILE; });
        status.textContent = 'UPLOADING ' + files.length + '…';
        var chain = Promise.resolve();
        files.forEach(function (f) {
          chain = chain.then(function () { return api.upload(state.token, q.id, f).then(function (meta) { cur.push(meta); }, function () { toast('Couldn’t upload ' + f.name + '.'); }); });
        });
        chain.then(function () { setAnswer(q.id, cur, true); });
      } });
    return h('div', { style: 'display:flex;flex-direction:column;gap:10px;max-width:640px' },
      h('div', { class: 'dropzone' },
        input,
        h('label', { for: 'file-' + q.id, class: 'btn btn-ghost', style: 'min-height:44px;padding:10px 18px;font-size:14px' }, 'Choose files'),
        h('span', { style: 'font-size:14px', text: 'Images or PDFs, up to 20 MB each.' }), status),
      cur.length ? h('ul', { class: 'file-list' }, cur.map(function (f, i) {
        return h('li', null, h('span', { text: f.name }),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove ' + f.name, onClick: function () { cur.splice(i, 1); setAnswer(q.id, cur, true); } }, svgEl(CROSS)));
      })) : null
    );
  }
  function links(q) {
    var cur = (state.answers[q.id] || []).slice(); if (!cur.length) cur.push('');
    return h('div', { style: 'display:flex;flex-direction:column;gap:8px;max-width:640px' },
      cur.map(function (u, i) {
        return h('div', { class: 'link-row' },
          h('input', { class: 'input', type: 'url', value: u, placeholder: q.placeholder || 'https://', 'aria-label': 'Link ' + (i + 1),
            onInput: function (e) { cur[i] = e.target.value; setAnswer(q.id, cur.filter(function (x) { return x; })); } }),
          cur.length > 1 ? h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove link ' + (i + 1), onClick: function () { cur.splice(i, 1); setAnswer(q.id, cur.filter(function (x) { return x; }), true); } }, svgEl(CROSS)) : null);
      }),
      h('button', { type: 'button', class: 'chip chip-add', style: 'align-self:flex-start', onClick: function () {
        var saved = (state.answers[q.id] || []).slice(); saved.push(''); state.answers[q.id] = saved; render();
      } }, '+ Add another link')
    );
  }

  // ── Review ──────────────────────────────────────────────────
  function reviewAnswer(q, v) {
    if (S.isEmpty(v)) return h('div', { class: 'a empty', text: 'Not answered' });
    if (q.type === 'colours') return h('div', { class: 'a' }, v.filter(Boolean).map(function (c) { return h('span', { style: 'margin-right:14px;white-space:nowrap' }, h('span', { class: 'swatch', style: 'background:' + c }), c); }));
    return h('div', { class: 'a', text: S.answerText(q, v) });
  }
  function review() {
    var secs = sections();
    var submit = function (e) {
      var btn = e.currentTarget;
      for (var i = 0; i < secs.length; i++) {
        var errs = validate(visibleQs(secs[i]));
        if (Object.keys(errs).length) { state.errors = errs; state.step = i; render(); top(); toast('A couple of answers are still needed.'); return; }
      }
      btn.disabled = true; btn.textContent = 'Sending…';
      saveNow().then(function () { return api.submit(state.token); }).then(function (ts) {
        state.submittedAt = ts || new Date().toISOString(); state.step = 'thanks'; render(); top();
      }, function () { btn.disabled = false; btn.textContent = 'Submit'; toast('Sorry, that didn’t send. Please try again.'); });
    };
    return h('main', { class: 'step' },
      h('div', null,
        h('div', { class: 'label label-olive', style: 'margin-bottom:6px', text: 'Last step' }),
        h('h1', { text: 'Review your answers' }),
        h('p', { class: 'step-intro', text: 'Have a quick look over everything. You can edit any section before you send it.' })),
      secs.map(function (sec, i) {
        var note = S.sectionNote(state.answers, sec.id);
        return h('section', { class: 'review-section' },
          h('div', { class: 'review-head' }, h('h2', null, h('span', { class: 'label', text: pad(i + 1) }), sec.title),
            h('button', { type: 'button', class: 'btn-text', style: 'text-decoration:underline', 'aria-label': 'Edit ' + sec.title, onClick: function () { goStep(i); } }, 'Edit')),
          visibleQs(sec).map(function (q) {
            return h('div', { class: 'review-item' }, h('div', { class: 'q', text: q.label }), reviewAnswer(q, state.answers[q.id]));
          }),
          note ? h('div', { class: 'review-note' }, h('span', { class: 'label', text: 'Your note' }), h('span', { text: note })) : null);
      }),
      h('div', { class: 'step-foot' },
        h('button', { type: 'button', class: 'btn-text', onClick: function () { goStep(secs.length - 1); } }, '← Back'),
        saveEl,
        h('button', { type: 'button', class: 'btn btn-primary btn-big', onClick: submit }, 'Submit'))
    );
  }

  // ── Thank you ───────────────────────────────────────────────
  function thanks() {
    var first = String(state.answers.contact_name || '').trim().split(/\s+/)[0];
    var email = state.contactEmail;
    var steps = ['I’ll read through everything', 'We’ll set up a call', 'You’ll receive your proposal'];
    return h('div', { class: 'thanks' },
      h('a', { href: location.pathname, onClick: startOver, style: 'align-self:flex-start;position:relative;line-height:0', 'aria-label': 'Senica — back to the start' },
        h('img', { src: IMG + 'logo-almond.png', alt: 'Senica', style: 'height:36px;width:auto' })),
      h('img', { src: IMG + 'wheat-3-pair-almond.png', alt: '', class: 'thanks-art' }),
      h('h1', null, first ? 'Thank you, ' + first + '.' : 'Thank you.', h('br'), 'The ', h('em', { text: 'first seed' }), h('br'), 'is planted.'),
      h('span', { class: 'pill label' }, h('span', { class: 'tick' }, svgEl(TICK)), 'Submitted · ' + S.formatDate(state.submittedAt).toUpperCase()),
      h('div', { class: 'thanks-card' },
        h('div', { style: 'display:flex;flex-direction:column;gap:10px' },
          h('span', { class: 'label', text: 'What happens next' }),
          h('div', null, steps.map(function (s, i) {
            return h('div', { class: 'next-row' }, h('span', { class: 'label label-olive', text: pad(i + 1) }), h('span', { style: 'font-size:16px', text: s }));
          }))),
        h('div', { class: 'link-side' },
          h('span', { class: 'label', text: 'Your private link' }),
          h('span', { style: 'font-size:16px;line-height:1.5', text: 'Look back over your answers any time.' }),
          h('button', { type: 'button', class: 'btn btn-primary', style: 'align-self:flex-start', onClick: function () { copy(link()); } }, 'Copy my link'),
          email ? h('span', { style: 'margin-top:auto;font-size:14px' }, 'Questions? ', h('a', { href: 'mailto:' + email, text: email })) : null)
      )
    );
  }

  // Back to a fresh welcome screen (the submitted answers stay saved).
  function startOver(e) {
    if (e) e.preventDefault();
    try { localStorage.removeItem('senica_demo_last_token'); } catch (x) {}
    try { history.replaceState(null, '', location.pathname); } catch (x) {}
    state.token = null; state.answers = {}; state.errors = {}; state.submittedAt = null; state.notice = ''; state.step = 'welcome';
    state.sections = null; state.sectionsBy = null; state.canAdd = false; state.pickDraft = null;
    render(); top();
  }

  // ── Save-link dialog ────────────────────────────────────────
  function openSaveModal() {
    saveNow();
    var close = function () { back.remove(); document.removeEventListener('keydown', esc); };
    var esc = function (e) { if (e.key === 'Escape') close(); };
    var closeBtn = h('button', { type: 'button', class: 'btn-text', style: 'align-self:center;text-decoration:underline', onClick: close }, 'Keep going');
    var back = h('div', { class: 'modal-back', onClick: function (e) { if (e.target === back) close(); } },
      h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'save-title' },
        h('div', { class: 'label label-olive', text: 'All saved' }),
        h('h2', { id: 'save-title', text: 'Here’s your private link.' }),
        h('p', { style: 'margin:0', text: 'Bookmark it or keep it somewhere safe. It takes you straight back to where you left off, on any device.' }),
        h('input', { class: 'input link-box', type: 'text', readOnly: true, value: link(), 'aria-label': 'Your private link', onFocus: function (e) { e.target.select(); } }),
        h('button', { type: 'button', class: 'btn btn-primary', onClick: function (e) { var b = e.currentTarget; copy(link()); b.textContent = 'Copied ✓'; } }, 'Copy link'),
        h('p', { class: 'label', style: 'margin:0;font-size:11px', text: 'Anyone with this link can see your answers — keep it private.' }),
        closeBtn));
    document.body.appendChild(back); document.addEventListener('keydown', esc); closeBtn.focus();
  }

  // ── Start ───────────────────────────────────────────────────
  function init() {
    var params = new URLSearchParams(location.search);
    var token = params.get('t');
    if (!token && api.mode === 'demo') { try { token = localStorage.getItem('senica_demo_last_token'); } catch (e) {} }
    var settings = api.publicSettings().then(function (s) {
      state.contactEmail = (s && s.contact_email) || '';
      state.settings = S.sectionSettings(s);
    }, function () {});
    Promise.all([S.loadQuestions(), settings]).then(function (r) { return r[0]; }).then(function (cfg) {
      state.config = cfg;
      if (!token) { render(); return; }
      return api.get(token).then(function (sub) {
        if (!sub) { state.notice = 'That link wasn’t recognised, so you’ll start fresh.'; try { history.replaceState(null, '', location.pathname); } catch (e) {} render(); return; }
        state.token = token;
        state.answers = sub.answers || {};
        state.sections = sub.sections || null; state.sectionsBy = sub.sections_by || null; state.canAdd = !!sub.can_add;
        if (sub.status !== 'in_progress') { state.submittedAt = sub.submitted_at; state.step = 'thanks'; }
        else if (state.answers._step !== undefined) state.notice = 'Welcome back — your answers are saved.';
        render();
      });
    }).catch(function () {
      S.clear(app).appendChild(h('div', { class: 'setup-note' }, h('h1', { class: 'serif', text: 'Sorry — this page didn’t load.' }), h('p', { text: 'Please refresh and try again.' })));
    });
  }
  window.addEventListener('beforeunload', function () { if (saveTimer) saveNow(); });
  init();
})();
