/* ProGramerly - Neumathway: static neuro-symbolic retrieval and routing
 * Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED
 *
 * Three layers, all local, all deterministic:
 *   1. Symbolic  - intent rules map words to known subjects and boosts.
 *   2. Vector    - feature-hashed bag-of-words vectors rank facts (RAG).
 *   3. Graph     - a single-head graph-attention step spreads score from
 *                  each fact to its related facts over typed, weighted edges.
 * A tiny functional preference object (platform, recent clicks, per-fact
 * weights) nudges ranking. Answers are curated strings from the index; this
 * module never generates text and never calls the network.
 *
 * Works as a browser global (window.Neumathway) and as a CommonJS module.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Neumathway = factory();
}(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var DIM = 192;
  var VERSION = '1.0.0';
  var STOP = {};
  ('a an the and or but if then else of to in on at by for with from as is are was were be been being it its this that these those i you he she we they me my your our their do does did done have has had can could should would will shall may might must not no yes so than too very just about into over under again more most some any each every all both few other such only own same s t don now here there when where why how what which who whom whose out off up down').split(' ').forEach(function (w) { STOP[w] = true; });

  function normalise(text) {
    return String(text == null ? '' : text).toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function stem(w) {
    if (w.length <= 3) return w;
    if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
    if (/ing$/.test(w) && w.length > 5) return w.slice(0, -3);
    if (/ed$/.test(w) && w.length > 4) return w.slice(0, -2);
    if (/es$/.test(w) && w.length > 4) return w.slice(0, -2);
    if (/s$/.test(w) && !/ss$/.test(w) && w.length > 3) return w.slice(0, -1);
    return w;
  }

  function tokenize(text) {
    var out = [];
    normalise(text).split(' ').forEach(function (w) {
      if (!w || w.length < 2 || STOP[w]) return;
      out.push(stem(w));
    });
    return out;
  }

  function fnv1a(str, seed) {
    var h = seed >>> 0;
    for (var i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  /** Feature-hashed vector for a text, with optional tag tokens weighted twice. */
  function vectorize(text, tags) {
    var v = new Float32Array(DIM);
    var counts = {};
    tokenize(text).forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
    (tags || []).forEach(function (tag) {
      tokenize(tag).forEach(function (t) { counts[t] = (counts[t] || 0) + 2; });
    });
    var norm = 0;
    Object.keys(counts).forEach(function (t) {
      var h = fnv1a(t, 2166136261);
      var idx = h % DIM;
      var sign = (fnv1a(t, 374761393) & 1) ? 1 : -1;
      var val = sign * (1 + Math.log(counts[t]));
      v[idx] += val;
    });
    for (var i = 0; i < DIM; i += 1) norm += v[i] * v[i];
    norm = Math.sqrt(norm) || 1;
    for (var j = 0; j < DIM; j += 1) v[j] /= norm;
    return v;
  }

  function cosine(a, b) {
    var dot = 0;
    var n = Math.min(a.length, b.length);
    for (var i = 0; i < n; i += 1) dot += a[i] * b[i];
    return dot;
  }

  function prepare(index) {
    if (index.__prepared) return index;
    var docList = index.docs || [];
    docList.forEach(function (d) {
      if (!(d._vec instanceof Float32Array)) d._vec = Float32Array.from(d.vec || []);
      d._titleTokens = tokenize(d.title || '');
      d._textTokens = tokenize(d.text || '');
      d._tagTokens = [];
      (d.tags || []).forEach(function (tag) { d._tagTokens = d._tagTokens.concat(tokenize(tag)); });
    });
    index.__rules = (index.rules || []).map(function (r) {
      return { intent: r.intent, re: new RegExp(r.pattern, 'i'), boost: r.boost || [], add: r.add || [] };
    });
    index.__edges = [];
    (index.edges || []).forEach(function (e) {
      if (Array.isArray(e) && e.length >= 3) index.__edges.push([e[0], e[1], Number(e[2]) || 0]);
    });
    index.__byId = {};
    index.__vocab = {};
    docList.forEach(function (d) {
      index.__byId[d.id] = d;
      d._tagTokens.concat(d._titleTokens, d._textTokens).forEach(function (t) { index.__vocab[t] = true; });
    });
    // adjacency for the graph-attention step
    index.__adj = {};
    index.__edges.forEach(function (e) {
      (index.__adj[e[0]] = index.__adj[e[0]] || []).push([e[1], e[2]]);
      (index.__adj[e[1]] = index.__adj[e[1]] || []).push([e[0], e[2]]);
    });
    index.__prepared = true;
    return index;
  }

  function fallback(index) {
    var d = (index.docs || []).filter(function (x) { return x.id === 'overview'; })[0] || (index.docs || [])[0] || null;
    return {
      ok: true, fallback: true, intent: 'help', docId: d ? d.id : null, title: d ? d.title : 'ProGramerly',
      answer: 'I can help with installing ProGramerly, Git Workbench, Forge, Tasks, Toolbox, local AI, licensing, security or contacting Ionity.',
      actions: [
        { label: 'Show downloads', href: '#downloads' },
        { label: 'Explore the suite', href: '#suite' },
        { label: 'Contact Ionity', href: 'mailto:ai@ionity.today' }
      ],
      sources: d ? [d.id] : [], confidence: 0, scores: []
    };
  }

  /**
   * Rank facts for a question. Pure function: no DOM, no cookie, no network.
   * @param {object} index  built by scripts/build-neumathway.js
   * @param {string} query
   * @param {{p?:string, w?:object, v?:string[]}} [prefs] functional preference
   */
  function query(index, text, prefs) {
    index = prepare(index || {});
    prefs = prefs || {};
    var raw = normalise(text);
    if (!raw) return fallback(index);
    // Greetings and acknowledgements go straight to the help card.
    if (/^(hi|hello|hey|hiya|howdy|good (morning|afternoon|evening)|thanks|thank you|ok|okay|cheers)\b/.test(raw) && tokenize(raw).length <= 3) {
      return Object.assign(fallback(index), {
        answer: 'Hello. Ask me about installing ProGramerly, a workspace such as Git Workbench or Forge, local AI, licensing or contacting Ionity.'
      });
    }
    var qTokens = tokenize(raw);
    if (!qTokens.length) return fallback(index);
    var qv = vectorize(raw);
    var qset = {};
    qTokens.forEach(function (t) { qset[t] = true; });

    // 1. symbolic intent rules
    var intent = null;
    var ruleBoost = {};
    var ruleAdd = {};
    index.__rules.forEach(function (r) {
      if (r.re.test(raw)) {
        if (!intent) intent = r.intent;
        r.boost.forEach(function (id) { ruleBoost[id] = (ruleBoost[id] || 0) + 0.5; });
        r.add.forEach(function (id) { ruleAdd[id] = (ruleAdd[id] || 0) + 0.14; });
      }
    });
    // A query with no known word and no rule match cannot be answered from the index.
    var known = qTokens.some(function (t) { return index.__vocab[t]; });
    if (!known && !intent) return fallback(index);

    // 2. vector + lexical score per fact
    var scores = {};
    (index.docs || []).forEach(function (d) {
      var sim = cosine(qv, d._vec);
      var lexical = 0;
      Object.keys(qset).forEach(function (t) {
        if (d._tagTokens.indexOf(t) >= 0) lexical += 0.42;
        else if (d._titleTokens.indexOf(t) >= 0) lexical += 0.34;
        else if (d._textTokens.indexOf(t) >= 0) lexical += 0.05;
      });
      var s = sim * 0.85 + Math.min(lexical, 1.1) + (ruleBoost[d.id] || 0) + (ruleAdd[d.id] || 0);

      // functional preference: platform + recent + learned per-fact weights
      if (prefs.p && d.platform === prefs.p) {
        var platformIntent = intent && /^platform_/.test(intent);
        var wantsDownload = /\b(download|install|installer|setup|get|dmg|exe|appimage)\b/.test(raw);
        s += platformIntent ? 0.22 : (wantsDownload ? 0.13 : 0.04);
      }
      if (prefs.w && typeof prefs.w[d.id] === 'number') s += Math.min(0.28, Math.max(0, prefs.w[d.id]) * 0.09);
      if (Array.isArray(prefs.v)) {
        var pos = prefs.v.indexOf(d.id);
        if (pos >= 0) s += Math.max(0.02, 0.08 - pos * 0.015);
      }
      scores[d.id] = s;
    });

    // 3. one graph-attention step: neighbours compete for attention via softmax
    var attended = {};
    (index.docs || []).forEach(function (d) {
      var neighbours = index.__adj[d.id] || [];
      if (!neighbours.length) { attended[d.id] = 0; return; }
      var weights = [], sum = 0, ctx = 0;
      for (var i = 0; i < neighbours.length; i += 1) {
        var nid = neighbours[i][0], ew = neighbours[i][1];
        var base = Math.max(0, scores[nid] || 0);
        var w = Math.exp(base * 1.8) * ew;
        weights.push(w); sum += w;
      }
      if (sum > 0) {
        for (var j = 0; j < neighbours.length; j += 1) {
          ctx += (weights[j] / sum) * Math.max(0, scores[neighbours[j][0]] || 0);
        }
      }
      attended[d.id] = ctx;
    });
    (index.docs || []).forEach(function (d) {
      scores[d.id] = (scores[d.id] || 0) + 0.5 * (attended[d.id] || 0);
    });

    var ranked = (index.docs || []).map(function (d) { return { id: d.id, score: Math.round(scores[d.id] * 10000) / 10000 }; })
      .sort(function (a, b) { return b.score - a.score; });
    var top = ranked[0];
    if (!top || top.score < 0.16) return Object.assign(fallback(index), { scores: ranked.slice(0, 3) });
    var best = index.__byId[top.id];
    var second = ranked[1] ? ranked[1].score : 0;
    var confidence = Math.max(0, Math.min(1, top.score / (top.score + second + 0.05)));
    return {
      ok: true, fallback: false, intent: intent || best.kind || 'general',
      docId: best.id, title: best.title, answer: best.answer,
      actions: best.actions ? best.actions.slice(0, 4) : [{ label: 'Show this section', href: best.anchor || '#suite' }],
      sources: ranked.slice(0, 3).map(function (r) { return r.id; }),
      confidence: Math.round(confidence * 100) / 100,
      scores: ranked.slice(0, 3)
    };
  }

  /** Shape a preference click: returns a new plain preference object. */
  function remember(prefs, answer, platform) {
    var p = { p: prefs && prefs.p ? String(prefs.p) : '', w: {}, v: [] };
    if (prefs && prefs.w) Object.keys(prefs.w).forEach(function (k) { if (typeof prefs.w[k] === 'number') p.w[k] = Math.max(0, Math.min(12, prefs.w[k])); });
    if (prefs && Array.isArray(prefs.v)) p.v = prefs.v.slice(0, 6);
    if (platform && /^(windows|macos|linux)$/.test(platform)) p.p = platform;
    if (answer && answer.docId) {
      p.w[answer.docId] = Math.min(12, (p.w[answer.docId] || 0) + 1);
      p.v = [answer.docId].concat(p.v.filter(function (x) { return x !== answer.docId; })).slice(0, 6);
    }
    return p;
  }

  return {
    version: VERSION,
    DIM: DIM,
    query: query,
    remember: remember,
    _internals: { normalise: normalise, tokenize: tokenize, stem: stem, vectorize: vectorize, cosine: cosine, fnv1a: fnv1a, prepare: prepare }
  };
}));
