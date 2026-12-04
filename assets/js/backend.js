// Data layer. Uses Supabase when config.js is filled in; otherwise runs in
// DEMO MODE, saving everything in this browser only (for previews and testing).
(function () {
  'use strict';
  var S = window.Senica;
  var sb = S.sb;

  function err(e) { return Promise.reject(e instanceof Error ? e : new Error((e && e.message) || String(e))); }
  function unwrap(res) { if (res.error) throw res.error; return res.data; }

  // ── Supabase ───────────────────────────────────────────────
  var live = {
    mode: 'live',
    start: function () { return sb.rpc('start_submission').then(unwrap); },
    get: function (token) { return sb.rpc('get_submission', { p_token: token }).then(unwrap); },
    save: function (token, answers) { return sb.rpc('save_answers', { p_token: token, p_answers: answers }).then(unwrap); },
    submit: function (token) {
      return sb.rpc('submit_submission', { p_token: token }).then(unwrap).then(function (ts) {
        // Ask the server to email the studio. Failure here never blocks the client.
        fetch('/.netlify/functions/notify-submission', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: token })
        }).catch(function () {});
        return ts;
      });
    },
    publicSettings: function () { return sb.rpc('get_public_settings').then(unwrap); },
    setSections: function (token, ids) { return sb.rpc('set_sections', { p_token: token, p_sections: ids }).then(unwrap); },
    upload: function (token, qid, file) {
      var safe = file.name.replace(/[^A-Za-z0-9._-]+/g, '-').slice(-80);
      var path = token + '/' + qid + '/' + Date.now() + '-' + safe;
      return sb.storage.from('uploads').upload(path, file, { contentType: file.type, upsert: false }).then(function (res) {
        if (res.error) throw res.error;
        return { path: path, name: file.name, size: file.size, type: file.type };
      });
    },

    // Dashboard
    session: function () { return sb.auth.getSession().then(function (r) { return r.data.session; }); },
    signIn: function (email, password) { return sb.auth.signInWithPassword({ email: email, password: password }).then(unwrap); },
    signOut: function () { return sb.auth.signOut(); },
    resetPassword: function (email) { return sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/admin/' }).then(unwrap); },
    onRecovery: function (cb) { sb.auth.onAuthStateChange(function (event) { if (event === 'PASSWORD_RECOVERY') cb(); }); },
    updatePassword: function (pw) { return sb.auth.updateUser({ password: pw }).then(unwrap); },
    isAdmin: function () {
      return sb.auth.getUser().then(function (r) {
        var u = r.data && r.data.user; if (!u) return false;
        return sb.from('admins').select('user_id').eq('user_id', u.id).maybeSingle().then(function (x) { return !!(x.data); });
      });
    },
    list: function () {
      return sb.from('submissions').select('id,status,client_name,business_name,client_email,created_at,updated_at,submitted_at,answers,sections,sections_by')
        .order('updated_at', { ascending: false }).then(unwrap);
    },
    getById: function (id) { return sb.from('submissions').select('*').eq('id', id).single().then(unwrap); },
    createLink: function (d) {
      return sb.from('submissions').insert({
        business_name: d.business_name || null, client_name: d.client_name || null,
        answers: d.answers || {}, sections: d.sections, sections_by: 'studio', can_add: !!d.can_add
      }).select('id,token').single().then(unwrap);
    },
    update: function (id, patch) { patch.updated_at = new Date().toISOString(); return sb.from('submissions').update(patch).eq('id', id).then(unwrap); },
    remove: function (id, files) {
      var p = files && files.length ? sb.storage.from('uploads').remove(files) : Promise.resolve();
      return p.then(function () { return sb.from('submissions').delete().eq('id', id).then(unwrap); });
    },
    saveQuestions: function (config) { return sb.from('questionnaire').upsert({ id: 1, config: config, updated_at: new Date().toISOString() }).then(unwrap); },
    resetQuestions: function () { return sb.from('questionnaire').delete().eq('id', 1).then(unwrap); },
    getSettings: function () { return sb.from('settings').select('*').eq('id', 1).maybeSingle().then(unwrap); },
    saveSettings: function (s) { return sb.from('settings').upsert(Object.assign({ id: 1 }, s, { updated_at: new Date().toISOString() })).then(unwrap); },
    fileUrl: function (path) {
      return sb.storage.from('uploads').createSignedUrl(path, 3600).then(function (r) { return r.data ? r.data.signedUrl : null; });
    }
  };

  // ── Demo (this browser only) ───────────────────────────────
  function read(key, fallback) { try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } }
  function write(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }
  var K = { subs: 'senica_demo_submissions', q: 'senica_demo_questionnaire', s: 'senica_demo_settings', files: 'senica_demo_files', auth: 'senica_demo_signed_in' };
  function subs() { return read(K.subs, {}); }
  function randomToken() {
    var a = new Uint8Array(18); (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function byId(id) { var all = subs(); for (var t in all) if (all[t].id === id) return all[t]; return null; }
  function delay(v) { return new Promise(function (r) { setTimeout(function () { r(v); }, 120); }); }

  var demo = {
    mode: 'demo',
    start: function () {
      var all = subs(), token = randomToken(), now = new Date().toISOString();
      all[token] = { id: 'demo-' + token.slice(0, 8), token: token, status: 'in_progress', answers: {}, notes: '', sections: null, sections_by: null, can_add: false, created_at: now, updated_at: now, submitted_at: null };
      write(K.subs, all); return delay(token);
    },
    get: function (token) { var r = subs()[token]; return delay(r ? { answers: r.answers, status: r.status, submitted_at: r.submitted_at, sections: r.sections || null, sections_by: r.sections_by || null, can_add: !!r.can_add } : null); },
    setSections: function (token, ids) {
      var all = subs(), r = all[token]; if (!r || r.status !== 'in_progress') return delay(false);
      if (r.sections_by === 'studio') {
        if (!r.can_add) return delay(false);
        ids = (r.sections || []).concat((ids || []).filter(function (x) { return (r.sections || []).indexOf(x) < 0; }));
      } else r.sections_by = 'client';
      r.sections = ids; r.updated_at = new Date().toISOString(); write(K.subs, all);
      return delay(true);
    },
    save: function (token, answers) {
      var all = subs(), r = all[token]; if (!r || r.status !== 'in_progress') return delay(false);
      r.answers = answers; r.client_name = answers.contact_name || null; r.business_name = answers.business_name || null;
      r.client_email = answers.contact_email || null; r.updated_at = new Date().toISOString();
      return delay(write(K.subs, all));
    },
    submit: function (token) {
      var all = subs(), r = all[token]; if (!r) return err('Not found');
      r.status = 'new'; r.submitted_at = r.updated_at = new Date().toISOString(); write(K.subs, all);
      return delay(r.submitted_at);
    },
    publicSettings: function () {
      var s = read(K.s, null) || defaultSettings();
      return delay({ contact_email: s.contact_email, picker_enabled: s.picker_enabled, always_include: s.always_include });
    },
    upload: function (token, qid, file) {
      var path = token + '/' + qid + '/' + Date.now() + '-' + file.name;
      var meta = { path: path, name: file.name, size: file.size, type: file.type };
      if (file.size > 1500000 || !/^image\//.test(file.type)) return delay(meta); // demo keeps only small images
      return new Promise(function (resolve) {
        var fr = new FileReader();
        fr.onload = function () { var f = read(K.files, {}); f[path] = fr.result; write(K.files, f); resolve(meta); };
        fr.onerror = function () { resolve(meta); };
        fr.readAsDataURL(file);
      });
    },
    session: function () { return delay(read(K.auth, false) ? { user: { email: 'demo@senica' } } : null); },
    signIn: function () { write(K.auth, true); return delay({}); },
    signOut: function () { write(K.auth, false); return delay(); },
    resetPassword: function () { return delay(); },
    onRecovery: function () {},
    updatePassword: function () { return delay(); },
    isAdmin: function () { return delay(true); },
    list: function () {
      var all = subs(); var arr = Object.keys(all).map(function (t) { return all[t]; });
      arr.sort(function (a, b) { return (b.updated_at || '').localeCompare(a.updated_at || ''); });
      return delay(arr);
    },
    getById: function (id) { var r = byId(id); return r ? delay(r) : err('Not found'); },
    createLink: function (d) {
      var all = subs(), token = randomToken(), now = new Date().toISOString();
      var r = { id: 'demo-' + token.slice(0, 8), token: token, status: 'in_progress', answers: d.answers || {}, notes: '',
        business_name: d.business_name || null, client_name: d.client_name || null, client_email: null,
        sections: d.sections, sections_by: 'studio', can_add: !!d.can_add, created_at: now, updated_at: now, submitted_at: null };
      all[token] = r; write(K.subs, all); return delay({ id: r.id, token: token });
    },
    update: function (id, patch) {
      var all = subs(); for (var t in all) if (all[t].id === id) { Object.assign(all[t], patch, { updated_at: new Date().toISOString() }); }
      write(K.subs, all); return delay();
    },
    remove: function (id) { var all = subs(); for (var t in all) if (all[t].id === id) delete all[t]; write(K.subs, all); return delay(); },
    saveQuestions: function (config) { write(K.q, config); return delay(); },
    resetQuestions: function () { try { localStorage.removeItem(K.q); } catch (e) {} return delay(); },
    getSettings: function () { return delay(read(K.s, null) || defaultSettings()); },
    saveSettings: function (s) { write(K.s, Object.assign({}, read(K.s, null) || defaultSettings(), s)); return delay(); },
    fileUrl: function (path) { return delay(read(K.files, {})[path] || null); }
  };
  function defaultSettings() { return { alert_email: 'eloise@thebreadcollective.co.nz', contact_email: 'eloise@thebreadcollective.co.nz' }; }

  // In demo mode, questions saved in the editor are kept in this browser.
  if (!sb) {
    var baseLoad = S.loadQuestions;
    S.loadQuestions = function () {
      var saved = read(K.q, null);
      return saved && saved.sections ? Promise.resolve(saved) : baseLoad();
    };
  }

  S.api = sb ? live : demo;
})();
