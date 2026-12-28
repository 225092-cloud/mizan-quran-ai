/* Mizan — admin dashboard prototype: view logic.
   Vanilla JS, no dependencies, no network calls. All content comes from
   window.MIZAN_MOCK (mock-data.js). */
(function () {
  'use strict';

  var DATA = window.MIZAN_MOCK;
  if (!DATA) return;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var ICONS = {
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>'
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  /* ---------- Formatting helpers ---------- */
  var nf = new Intl.NumberFormat('en-US');
  function num(n) { return nf.format(n); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function dateFromDaysAgo(days) {
    var d = new Date();
    d.setDate(d.getDate() - days);
    return d;
  }
  function fmtDate(days) {
    var d = dateFromDaysAgo(days);
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }
  function fmtDay(days) {
    var d = dateFromDaysAgo(days);
    return d.getDate() + ' ' + MONTHS[d.getMonth()];
  }
  function agoText(n, one, two, few, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return n + ' ' + few;
    return n + ' ' + many;
  }
  function fmtAgo(hours) {
    if (hours < 1) {
      var m = Math.max(1, Math.round(hours * 60));
      return 'قبل ' + agoText(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة');
    }
    if (hours < 24) {
      var h = Math.round(hours);
      return 'قبل ' + agoText(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
    }
    if (hours < 48) return 'أمس';
    var d = Math.round(hours / 24);
    if (d < 30) return 'قبل ' + agoText(d, 'يوم', 'يومين', 'أيام', 'يومًا');
    return fmtDate(d);
  }
  function hourLabel(h) {
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ' ' + (h < 12 ? 'ص' : 'م');
  }
  function initials(name) {
    return name.trim().split(/\s+/)
      .filter(function (w) { return ['بن', 'ابن', 'أبو', 'أبي'].indexOf(w) === -1; })
      .slice(0, 2)
      .map(function (w) {
        var stem = w.length > 2 && w.indexOf('ال') === 0 ? w.slice(2) : w;
        return stem.charAt(0);
      })
      .join('');
  }

  /* ---------- Status vocabulary ---------- */
  var userById = {};
  DATA.users.forEach(function (u) { userById[u.id] = u; });

  function userStatus(u) {
    if (!u.verified) return 'pending';
    if (u.joinedDaysAgo <= 21) return 'new';
    if (u.lastSeenHours <= 48) return 'active';
    return 'quiet';
  }
  var USER_CHIP = {
    active: ['نشط', 'ok'],
    new: ['جديد', 'warn'],
    pending: ['البريد غير موثّق', 'bad'],
    quiet: ['غير نشط', 'mute']
  };
  var Q_CHIP = {
    verified: ['موثّقة', 'ok'],
    review: ['بحاجة مراجعة', 'warn'],
    unanswered: ['بلا إجابة', 'bad']
  };
  var K_CHIP = {
    verified: ['موثّق', 'ok'],
    review: ['قيد المراجعة', 'warn'],
    draft: ['مسودة', 'mute']
  };
  function chip(def) {
    return '<span class="mz-status" data-tone="' + def[1] + '">' + def[0] + '</span>';
  }
  function providerLabel(p) {
    if (p === 'google') return 'Google';
    if (p === 'microsoft') return 'Microsoft';
    return 'بريد وكلمة مرور';
  }

  /* ---------- Toast ---------- */
  var toastTimer;
  function toast(msg) {
    var el = $('#mz-toast');
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2800);
  }

  /* ---------- Router ---------- */
  var VIEWS = { overview: 'نظرة عامة', users: 'المستخدمون', knowledge: 'قاعدة المعرفة', questions: 'الأسئلة' };

  function currentRoute() {
    var h = location.hash.replace(/^#\/?/, '');
    return VIEWS[h] ? h : 'overview';
  }
  function renderRoute() {
    var route = currentRoute();
    $$('.mz-view').forEach(function (v) {
      v.hidden = v.getAttribute('data-view') !== route;
    });
    $$('.mz-nav-item[data-nav]').forEach(function (a) {
      if (a.getAttribute('data-nav') === route) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    $('#mz-crumb-now').textContent = VIEWS[route];
    document.title = VIEWS[route] + ' · ميزان — لوحة المشرف';
    closeSide();
    window.scrollTo(0, 0);
  }

  /* ---------- Overview ---------- */
  function renderKpis() {
    var o = DATA.overview;
    var today = DATA.hourly.reduce(function (a, b) { return a + b; }, 0);
    var items = [
      { label: 'مستخدمون نشطون اليوم', value: num(o.activeUsers), change: o.activeUsersChange, note: 'مقارنة بالأمس' },
      { label: 'أسئلة مُجابة اليوم', value: num(today), change: o.questionsChange, note: 'مقارنة بالأمس' },
      { label: 'مواد موثّقة', value: num(o.verifiedEntries), change: o.verifiedChange, note: 'خلال الأسبوع' },
      { label: 'متوسط زمن الاستجابة', value: o.latencySec, unit: 'ث', change: o.latencyChange, changeUnit: o.latencyChangeUnit, note: 'مقارنة بالأمس' }
    ];
    $('#kpi-strip').innerHTML = items.map(function (k) {
      return '<div class="mz-kpi">' +
        '<p class="mz-kpi-label">' + k.label + '</p>' +
        '<p class="mz-kpi-value"><span class="tnum">' + k.value + '</span>' +
          (k.unit ? '<span class="mz-kpi-unit">' + k.unit + '</span>' : '') +
        '</p>' +
        '<p class="mz-kpi-foot"><span class="mz-delta" data-tone="good"><bdi dir="ltr">' + k.change + '</bdi>' +
          (k.changeUnit ? ' ' + k.changeUnit : '') +
        '</span><span>' + k.note + '</span></p>' +
        '</div>';
    }).join('');
  }

  function renderRhythm() {
    var vals = DATA.hourly;
    var max = Math.max.apply(null, vals);
    var min = Math.min.apply(null, vals);
    var peak = vals.indexOf(max);
    var quiet = vals.indexOf(min);
    var total = vals.reduce(function (a, b) { return a + b; }, 0);
    var bars = $('#rhythm-bars');
    bars.setAttribute('aria-label',
      'عدد الأسئلة على مدار اليوم: ' + num(total) + ' سؤالًا. الذروة عند الساعة ' + hourLabel(peak) +
      ' بـ ' + num(max) + ' سؤالًا، وأقل عدد عند الساعة ' + hourLabel(quiet) + '.');
    bars.innerHTML = vals.map(function (v, i) {
      var h = Math.max(3, Math.round(v / max * 100));
      var cls = v === max ? ' is-peak' : (v / max >= 0.7 ? ' is-mid' : '');
      return '<span class="mz-tick' + cls + '" style="--h:' + h + '%" title="الساعة ' + hourLabel(i) + ' — ' + num(v) + ' سؤالًا"><i></i></span>';
    }).join('');
    $('#rhythm-peak').innerHTML = 'الذروة <b>' + hourLabel(peak) + '</b> · ' + num(max) + ' سؤالًا';
  }

  var range = 30;
  var RANGE_LABEL = { 7: 'آخر 7 أيام', 30: 'آخر 30 يومًا', 90: 'آخر 90 يومًا' };
  function renderChart() {
    var series = DATA.daily.slice(-range);
    var max = Math.max.apply(null, series);
    var sum = series.reduce(function (a, b) { return a + b; }, 0);
    var avg = Math.round(sum / series.length);
    var hiDaysAgo = series.length - 1 - series.indexOf(max);
    $('#chart-sub').textContent = RANGE_LABEL[range];
    $('#chart-bars').innerHTML = series.map(function (v, i) {
      var daysAgo = series.length - 1 - i;
      var h = Math.max(3, Math.round(v / max * 100));
      return '<span class="mz-col' + (i === series.length - 1 ? ' is-last' : '') + '" style="--h:' + h + '%" title="' +
        fmtDay(daysAgo) + ' — ' + num(v) + ' سؤالًا"><i></i></span>';
    }).join('');
    $('#chart-stats').innerHTML =
      '<div><dt>الإجمالي</dt><dd class="tnum">' + num(sum) + '</dd></div>' +
      '<div><dt>المتوسط اليومي</dt><dd class="tnum">' + num(avg) + '</dd></div>' +
      '<div><dt>أعلى يوم · ' + fmtDay(hiDaysAgo) + '</dt><dd class="tnum">' + num(max) + '</dd></div>';
  }

  function renderCategories() {
    $('#cat-list').innerHTML = DATA.categories.map(function (c) {
      return '<li class="mz-cat">' +
        '<div class="mz-cat-top"><span class="mz-cat-name">' + c.name + '</span><span class="mz-cat-val">' + c.share + '%</span></div>' +
        '<span class="mz-cat-track"><i style="width:' + c.share + '%"></i></span>' +
        '</li>';
    }).join('');
  }

  function renderRecent() {
    var recent = DATA.questions.slice().sort(function (a, b) { return a.hoursAgo - b.hoursAgo; }).slice(0, 5);
    $('#recent-body').innerHTML = recent.map(function (q) {
      var u = userById[q.user];
      return '<tr>' +
        '<td><div class="mz-q"><span class="mz-q-text">' + esc(q.text) + '</span>' +
          '<span class="mz-q-meta">' + (u ? esc(u.name) : '—') + '</span></div></td>' +
        '<td><span class="mz-status" data-tone="mute">' + q.category + '</span></td>' +
        '<td>' + chip(Q_CHIP[q.status]) + '</td>' +
        '<td class="mz-muted mz-nowrap">' + fmtAgo(q.hoursAgo) + '</td>' +
        '</tr>';
    }).join('');
  }

  function renderQueue() {
    var pending = DATA.knowledge
      .filter(function (k) { return k.status !== 'verified'; })
      .sort(function (a, b) { return a.addedDaysAgo - b.addedDaysAgo; })
      .slice(0, 4);
    $('#queue-count').textContent = DATA.overview.pendingReview + ' في الانتظار';
    $('#queue-list').innerHTML = pending.map(function (k) {
      var rel = Math.round(k.reliability * 100);
      return '<li class="mz-queue-item">' +
        '<div class="mz-queue-text">' +
          '<p class="mz-queue-title">' + k.title + '</p>' +
          '<p class="mz-queue-meta">' + k.category + ' · ' + k.source + '</p>' +
        '</div>' +
        '<div class="mz-rel" title="درجة الموثوقية ' + rel + '%">' +
          '<span class="tnum">' + rel + '%</span>' +
          '<span class="mz-rel-track"><i style="width:' + rel + '%"></i></span>' +
        '</div>' +
        '</li>';
    }).join('');
  }

  /* ---------- Users ---------- */
  var U = { q: '', filter: 'all', page: 0 };
  var PER = 8;

  function countUserStatuses() {
    var c = { active: 0, new: 0, pending: 0, quiet: 0 };
    DATA.users.forEach(function (u) { c[userStatus(u)]++; });
    return c;
  }
  function filteredUsers() {
    var q = U.q.trim().toLowerCase();
    return DATA.users.filter(function (u) {
      if (U.filter !== 'all' && userStatus(u) !== U.filter) return false;
      if (!q) return true;
      return u.name.toLowerCase().indexOf(q) !== -1 || u.email.toLowerCase().indexOf(q) !== -1;
    });
  }
  function renderUsersHeader() {
    var c = countUserStatuses();
    $('#users-sub').textContent = DATA.users.length + ' حسابًا · ' + c.active + ' نشطًا هذا الأسبوع · ' +
      c.new + ' جدد · ' + c.pending + ' بانتظار توثيق البريد.';
    $$('#users-chips .mz-chip').forEach(function (b) {
      var f = b.getAttribute('data-filter');
      $('.mz-chip-count', b).textContent = f === 'all' ? DATA.users.length : (c[f] || 0);
    });
  }
  function userRow(u) {
    var st = userStatus(u);
    var pct = Math.min(100, Math.round(u.khatmah / u.khatmahTarget * 100));
    return '<tr data-uid="' + u.id + '">' +
      '<td><div class="mz-user">' +
        '<span class="mz-avatar" data-tone="' + u.tone + '" aria-hidden="true">' + initials(u.name) + '</span>' +
        '<div class="mz-user-text">' +
          '<button type="button" class="mz-user-name" data-open-user="' + u.id + '">' + u.name + '</button>' +
          '<span class="mz-user-mail" dir="ltr">' + u.email + '</span>' +
        '</div>' +
      '</div></td>' +
      '<td>' + chip(USER_CHIP[st]) + '</td>' +
      '<td class="mz-muted">' + providerLabel(u.provider) + '</td>' +
      '<td><div class="mz-progress">' +
        '<span class="mz-progress-track"><i style="width:' + pct + '%"></i></span>' +
        '<span class="mz-progress-val tnum"><bdi dir="ltr">' + u.khatmah + ' / ' + u.khatmahTarget + '</bdi></span>' +
      '</div></td>' +
      '<td class="mz-muted">' + fmtAgo(u.lastSeenHours) + '</td>' +
      '<td class="mz-muted tnum">' + fmtDate(u.joinedDaysAgo) + '</td>' +
      '</tr>';
  }
  function renderUsers() {
    var list = filteredUsers();
    var pages = Math.max(1, Math.ceil(list.length / PER));
    if (U.page > pages - 1) U.page = pages - 1;
    var start = U.page * PER;
    var rows = list.slice(start, start + PER);
    var body = $('#users-body');
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="6"><div class="mz-empty">' +
        '<p>لا توجد نتائج مطابقة' + (U.q.trim() ? ' لـ «' + esc(U.q.trim()) + '»' : '') + '.</p>' +
        '<button type="button" class="mz-btn" id="users-reset">مسح عوامل التصفية</button>' +
        '</div></td></tr>';
    } else {
      body.innerHTML = rows.map(userRow).join('');
    }
    $('#users-range').innerHTML = list.length
      ? 'عرض <bdi dir="ltr">' + (start + 1) + '–' + (start + rows.length) + '</bdi> من ' + list.length
      : 'لا نتائج';
    $('#users-page').textContent = 'صفحة ' + (U.page + 1) + ' من ' + pages;
    $('#users-prev').disabled = U.page === 0;
    $('#users-next').disabled = U.page >= pages - 1;
  }

  /* ---------- Knowledge base ---------- */
  var K = { q: '', cat: 'all' };
  var K_CATS = DATA.knowledge.reduce(function (acc, k) {
    if (acc.indexOf(k.category) === -1) acc.push(k.category);
    return acc;
  }, []);

  function renderKnowledgeStats() {
    var o = DATA.overview;
    var cells = [
      ['مواد موثّقة', num(o.verifiedEntries)],
      ['بانتظار المراجعة', num(o.pendingReview)],
      ['متوسط الموثوقية', o.avgReliability + '%']
    ];
    $('#knowledge-stats').innerHTML = cells.map(function (c) {
      return '<div class="mz-kpi"><p class="mz-kpi-label">' + c[0] + '</p>' +
        '<p class="mz-kpi-value"><span class="tnum">' + c[1] + '</span></p></div>';
    }).join('');
  }
  function renderKnowledgeChips() {
    var counts = {};
    DATA.knowledge.forEach(function (k) { counts[k.category] = (counts[k.category] || 0) + 1; });
    var all = [{ v: 'all', label: 'الكل', n: DATA.knowledge.length }].concat(
      K_CATS.map(function (c) { return { v: c, label: c, n: counts[c] || 0 }; })
    );
    $('#knowledge-chips').innerHTML = all.map(function (c) {
      return '<button type="button" class="mz-chip" data-cat="' + c.v + '" aria-pressed="' + (K.cat === c.v) + '">' +
        c.label + ' <span class="mz-chip-count">' + c.n + '</span></button>';
    }).join('');
  }
  function filteredKnowledge() {
    var q = K.q.trim().toLowerCase();
    return DATA.knowledge.filter(function (k) {
      if (K.cat !== 'all' && k.category !== K.cat) return false;
      if (!q) return true;
      return k.title.toLowerCase().indexOf(q) !== -1 || k.source.toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return a.addedDaysAgo - b.addedDaysAgo; });
  }
  function renderKnowledge() {
    var list = filteredKnowledge();
    var body = $('#knowledge-body');
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="5"><div class="mz-empty">' +
        '<p>لا توجد مواد مطابقة' + (K.q.trim() ? ' لـ «' + esc(K.q.trim()) + '»' : '') + '.</p>' +
        '</div></td></tr>';
      return;
    }
    body.innerHTML = list.map(function (k) {
      var rel = Math.round(k.reliability * 100);
      return '<tr>' +
        '<td><div class="mz-doc"><span class="mz-doc-title">' + k.title + '</span>' +
          '<span class="mz-doc-src">' + k.source + '</span></div></td>' +
        '<td><span class="mz-status" data-tone="mute">' + k.category + '</span></td>' +
        '<td><div class="mz-progress">' +
          '<span class="mz-progress-track"><i style="width:' + rel + '%"></i></span>' +
          '<span class="mz-progress-val tnum">' + rel + '%</span>' +
        '</div></td>' +
        '<td>' + chip(K_CHIP[k.status]) + '</td>' +
        '<td class="mz-muted tnum">' + fmtDate(k.addedDaysAgo) + '</td>' +
        '</tr>';
    }).join('');
  }

  /* ---------- Questions ---------- */
  var QS = { q: '', status: 'all' };
  function renderQuestionsHeader() {
    var c = { verified: 0, review: 0, unanswered: 0 };
    DATA.questions.forEach(function (q) { c[q.status]++; });
    $('#questions-sub').textContent = 'عيّنة من ' + DATA.questions.length + ' سؤالًا · ' + c.verified +
      ' موثّقة · ' + c.review + ' بحاجة مراجعة · ' + c.unanswered + ' بلا إجابة.';
    $$('#questions-chips .mz-chip').forEach(function (b) {
      var s = b.getAttribute('data-status');
      $('.mz-chip-count', b).textContent = s === 'all' ? DATA.questions.length : (c[s] || 0);
    });
  }
  function filteredQuestions() {
    var q = QS.q.trim().toLowerCase();
    return DATA.questions.filter(function (x) {
      if (QS.status !== 'all' && x.status !== QS.status) return false;
      if (!q) return true;
      var u = userById[x.user];
      return x.text.toLowerCase().indexOf(q) !== -1 || (u && u.name.toLowerCase().indexOf(q) !== -1);
    }).sort(function (a, b) { return a.hoursAgo - b.hoursAgo; });
  }
  function renderQuestions() {
    var list = filteredQuestions();
    var body = $('#questions-body');
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="6"><div class="mz-empty">' +
        '<p>لا توجد أسئلة مطابقة' + (QS.q.trim() ? ' لـ «' + esc(QS.q.trim()) + '»' : '') + '.</p>' +
        '</div></td></tr>';
      return;
    }
    body.innerHTML = list.map(function (q) {
      var u = userById[q.user];
      return '<tr>' +
        '<td><div class="mz-q"><span class="mz-q-text">' + esc(q.text) + '</span></div></td>' +
        '<td>' + (u
          ? '<span class="mz-user"><span class="mz-avatar mz-avatar-sm" data-tone="' + u.tone + '" aria-hidden="true">' +
            initials(u.name) + '</span><span>' + esc(u.name) + '</span></span>'
          : '—') + '</td>' +
        '<td><span class="mz-status" data-tone="mute">' + q.category + '</span></td>' +
        '<td class="mz-muted tnum">' + (q.latencyMs / 1000).toFixed(1) + ' ث</td>' +
        '<td>' + chip(Q_CHIP[q.status]) + '</td>' +
        '<td class="mz-muted mz-nowrap">' + fmtAgo(q.hoursAgo) + '</td>' +
        '</tr>';
    }).join('');
  }

  /* ---------- User detail drawer ---------- */
  var drawer = $('#mz-drawer');
  var drawerScrim = $('#mz-drawer-scrim');
  var drawerOpen = false;
  var lastFocus = null;

  function openUser(id) {
    var u = userById[id];
    if (!u) return;
    if (!drawerOpen) lastFocus = document.activeElement;
    var st = userStatus(u);
    var pct = Math.min(100, Math.round(u.khatmah / u.khatmahTarget * 100));
    var qs = DATA.questions
      .filter(function (q) { return q.user === id; })
      .sort(function (a, b) { return a.hoursAgo - b.hoursAgo; })
      .slice(0, 3);

    drawer.innerHTML =
      '<div class="mz-drawer-head">' +
        '<div class="mz-drawer-top">' +
          '<p class="mz-eyebrow">USER PROFILE</p>' +
          '<button class="mz-iconbtn" id="mz-drawer-close" type="button" aria-label="إغلاق التفاصيل">' + icon('x') + '</button>' +
        '</div>' +
        '<div class="mz-drawer-id">' +
          '<span class="mz-avatar mz-avatar-lg" data-tone="' + u.tone + '" aria-hidden="true">' + initials(u.name) + '</span>' +
          '<div>' +
            '<h2 class="mz-drawer-name" id="mz-drawer-name">' + esc(u.name) + '</h2>' +
            '<p class="mz-drawer-mail" dir="ltr">' + u.email + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="mz-drawer-chips">' + chip(USER_CHIP[st]) +
          '<span class="mz-status" data-tone="mute">' + providerLabel(u.provider) + '</span></div>' +
      '</div>' +
      '<div class="mz-drawer-body">' +
        '<dl class="mz-mini-stats">' +
          '<div><dt>سلسلة الأيام</dt><dd class="tnum">' + u.streak + '</dd></div>' +
          '<div><dt>آيات محفوظة</dt><dd class="tnum">' + u.memorized + '</dd></div>' +
          '<div><dt>محفوظات</dt><dd class="tnum">' + u.savedItems + '</dd></div>' +
        '</dl>' +
        '<section class="mz-drawer-sec">' +
          '<div class="mz-drawer-sec-head"><h3>تقدّم الختمة</h3>' +
            '<span><bdi dir="ltr">' + u.khatmah + ' / ' + u.khatmahTarget + '</bdi> صفحة</span></div>' +
          '<span class="mz-progress-track mz-progress-track-lg"><i style="width:' + pct + '%"></i></span>' +
        '</section>' +
        '<section class="mz-drawer-sec">' +
          '<h3>آخر الأسئلة</h3>' +
          (qs.length
            ? '<ul class="mz-drawer-qs">' + qs.map(function (q) {
                return '<li class="mz-drawer-q"><p>' + esc(q.text) + '</p>' +
                  '<small>' + q.category + ' · ' + fmtAgo(q.hoursAgo) + ' · ' + Q_CHIP[q.status][0] + '</small></li>';
              }).join('') + '</ul>'
            : '<p class="mz-drawer-none">لا توجد أسئلة مسجّلة لهذا الحساب في العيّنة الحالية.</p>') +
        '</section>' +
        '<section class="mz-drawer-sec">' +
          '<h3>تفاصيل الحساب</h3>' +
          '<dl class="mz-facts">' +
            '<div><dt>تاريخ الانضمام</dt><dd>' + fmtDate(u.joinedDaysAgo) + '</dd></div>' +
            '<div><dt>آخر ظهور</dt><dd>' + fmtAgo(u.lastSeenHours) + '</dd></div>' +
            '<div><dt>توثيق البريد</dt><dd>' + (u.verified ? 'موثّق' : 'غير موثّق') + '</dd></div>' +
            '<div><dt>طريقة الدخول</dt><dd>' + providerLabel(u.provider) + '</dd></div>' +
          '</dl>' +
        '</section>' +
      '</div>' +
      '<div class="mz-drawer-foot">' +
        '<button class="mz-btn mz-btn-ink" type="button" data-toast="إرسال الرسائل غير مفعّل في النموذج الأولي.">' +
          icon('mail') + '<span>إرسال رسالة</span></button>' +
        '<button class="mz-btn mz-btn-danger" type="button" data-toast="تعليق الحسابات غير مفعّل في النموذج الأولي.">تعليق الحساب</button>' +
      '</div>';

    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    drawerScrim.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    drawerOpen = true;
    var closeBtn = $('#mz-drawer-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeUser() {
    if (!drawerOpen) return;
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    drawerScrim.hidden = true;
    document.documentElement.style.overflow = '';
    drawerOpen = false;
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    lastFocus = null;
  }

  /* ---------- Mobile sidebar ---------- */
  var side = $('#mz-side');
  var sideScrim = $('#mz-side-scrim');
  var menuBtn = $('#mz-menu-btn');

  function openSide() {
    side.classList.add('is-open');
    sideScrim.hidden = false;
    menuBtn.setAttribute('aria-expanded', 'true');
  }
  function closeSide() {
    if (!side.classList.contains('is-open')) return;
    side.classList.remove('is-open');
    sideScrim.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
  }

  /* ---------- Event wiring ---------- */
  menuBtn.addEventListener('click', function () {
    if (side.classList.contains('is-open')) closeSide(); else openSide();
  });
  sideScrim.addEventListener('click', closeSide);
  window.addEventListener('hashchange', renderRoute);

  // Overview range switch
  $$('.mz-seg button').forEach(function (b) {
    b.addEventListener('click', function () {
      range = Number(b.getAttribute('data-range')) || 30;
      $$('.mz-seg button').forEach(function (x) {
        x.setAttribute('aria-pressed', String(x === b));
      });
      renderChart();
    });
  });

  // Users
  $('#users-q').addEventListener('input', function (e) {
    U.q = e.target.value; U.page = 0; renderUsers();
  });
  $('#users-chips').addEventListener('click', function (e) {
    var b = e.target.closest('.mz-chip');
    if (!b) return;
    U.filter = b.getAttribute('data-filter'); U.page = 0;
    $$('#users-chips .mz-chip').forEach(function (c) {
      c.setAttribute('aria-pressed', String(c === b));
    });
    renderUsers();
  });
  $('#users-prev').addEventListener('click', function () {
    if (U.page > 0) { U.page--; renderUsers(); }
  });
  $('#users-next').addEventListener('click', function () {
    U.page++; renderUsers();
  });
  $('#users-body').addEventListener('click', function (e) {
    if (e.target.closest('#users-reset')) {
      U.q = ''; U.filter = 'all'; U.page = 0;
      $('#users-q').value = '';
      $$('#users-chips .mz-chip').forEach(function (c) {
        c.setAttribute('aria-pressed', String(c.getAttribute('data-filter') === 'all'));
      });
      renderUsers();
      return;
    }
    var opener = e.target.closest('[data-open-user]');
    if (opener) { openUser(opener.getAttribute('data-open-user')); return; }
    var row = e.target.closest('tr[data-uid]');
    if (row) openUser(row.getAttribute('data-uid'));
  });

  // Knowledge
  $('#knowledge-q').addEventListener('input', function (e) {
    K.q = e.target.value; renderKnowledge();
  });
  $('#knowledge-chips').addEventListener('click', function (e) {
    var b = e.target.closest('.mz-chip');
    if (!b) return;
    K.cat = b.getAttribute('data-cat');
    $$('#knowledge-chips .mz-chip').forEach(function (c) {
      c.setAttribute('aria-pressed', String(c === b));
    });
    renderKnowledge();
  });

  // Questions
  $('#questions-q').addEventListener('input', function (e) {
    QS.q = e.target.value; renderQuestions();
  });
  $('#questions-chips').addEventListener('click', function (e) {
    var b = e.target.closest('.mz-chip');
    if (!b) return;
    QS.status = b.getAttribute('data-status');
    $$('#questions-chips .mz-chip').forEach(function (c) {
      c.setAttribute('aria-pressed', String(c === b));
    });
    renderQuestions();
  });

  // Drawer
  drawer.addEventListener('click', function (e) {
    if (e.target.closest('#mz-drawer-close')) closeUser();
  });
  drawerScrim.addEventListener('click', closeUser);

  // Global: toast triggers, keyboard handling, light focus trap in the drawer
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-toast]') : null;
    if (t) toast(t.getAttribute('data-toast'));
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (drawerOpen) closeUser();
      closeSide();
      return;
    }
    if (e.key === 'Tab' && drawerOpen) {
      var f = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', drawer)
        .filter(function (el) { return !el.disabled && el.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0];
      var last = f[f.length - 1];
      if (!drawer.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- Init ---------- */
  function init() {
    $('#badge-users').textContent = DATA.users.length;
    $('#badge-questions').textContent = DATA.questions.length;
    $('#badge-knowledge').textContent = DATA.overview.pendingReview;

    renderKpis();
    renderRhythm();
    renderChart();
    renderCategories();
    renderRecent();
    renderQueue();

    renderUsersHeader();
    renderUsers();
    renderKnowledgeStats();
    renderKnowledgeChips();
    renderKnowledge();
    renderQuestionsHeader();
    renderQuestions();

    renderRoute();
  }

  init();
})();
