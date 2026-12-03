(function () {
  "use strict";

  const STORE = "nen-vibe-survey-v1";
  const VIS = window.VISUALS || [];
  const ENDPOINT = ((window.SURVEY_CONFIG || {}).endpoint || "").trim();
  const app = document.getElementById("app");

  const SCALES = {
    nen: {
      title: "Насколько это НЭН?",
      hint: "Узнаётся ли тут НЭН: интонация, характер, ощущение «это мы».",
      lo: "совсем не НЭН",
      hi: "стопроцентный НЭН",
    },
    like: {
      title: "Насколько тебе нравится?",
      hint: "Просто личная симпатия, без оглядки на бренд.",
      lo: "совсем не моё",
      hi: "очень нравится",
    },
  };

  // ── состояние ─────────────────────────────────────
  let state = load();

  function fresh() {
    const order = VIS.map((v) => v.id);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return {
      rid: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)),
      order,
      step: "intro", // intro | rate | final | sent
      idx: 0,
      answers: {},
      overall: { fit: null, most: "", least: "", words: "" },
      startedAt: null,
    };
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || "null");
      if (s && Array.isArray(s.order) && s.order.length === VIS.length && s.order.every((id) => VIS.some((v) => v.id === id))) return s;
    } catch (e) { /* ignore */ }
    return fresh();
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  const byId = (id) => VIS.find((v) => v.id === id);
  const ans = (id) => (state.answers[id] = state.answers[id] || { nen: null, like: null, comment: "" });

  // ── утилиты ───────────────────────────────────────
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "html") el.innerHTML = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
    return many;
  }

  function rateRow(value, onPick, labelId) {
    const row = h("div", { class: "rate", role: "radiogroup", "aria-labelledby": labelId });
    for (let n = 1; n <= 5; n++) {
      row.append(h("button", {
        type: "button", role: "radio", "aria-checked": value === n ? "true" : "false", "aria-label": String(n),
        onclick: () => onPick(n),
      }, String(n)));
    }
    return row;
  }
  function scaleBlock(key, value, onPick) {
    const s = SCALES[key];
    const id = "q-" + key;
    return h("section", { class: "q" },
      h("h3", { id }, s.title),
      h("p", { class: "hint" }, s.hint),
      rateRow(value, onPick, id),
      h("div", { class: "ends" }, h("span", {}, "1 — " + s.lo), h("span", {}, "5 — " + s.hi)),
    );
  }

  // ── экраны ────────────────────────────────────────
  function render() {
    app.innerHTML = "";
    window.scrollTo(0, 0);
    ({ intro: renderIntro, rate: renderRate, final: renderFinal, sent: renderSent }[state.step] || renderIntro)();
  }

  function renderIntro() {
    const started = Object.keys(state.answers).length > 0;
    app.append(h("div", { class: "screen" },
      h("h1", {}, "Новый визуал НЭН: это мы?"),
      h("p", { class: "lead" }, "Привет! Мы обновляем визуальный язык и хотим понять, попадает ли он в ощущение НЭН. Покажем " + VIS.length + " картинок — посты, сторис, баннеры, кусочки сайта."),
      h("p", {}, "У каждой картинки две оценки от 1 до 5. Это разные вещи: что-то может нравиться, но быть совсем не про нас, а что-то — очень НЭН, но не в твоём вкусе. Отвечай по первому ощущению, долго не думай."),
      h("div", { class: "scale-explain" },
        h("div", {}, h("b", {}, "Насколько это НЭН"), "Узнаётся ли тут НЭН: интонация, характер, ощущение «это мы»."),
        h("div", {}, h("b", {}, "Насколько тебе нравится"), "Личная симпатия, без оглядки на бренд."),
      ),
      h("ul", { class: "facts" },
        h("li", {}, "анонимно"),
        h("li", {}, "5–7 минут"),
        h("li", {}, "комментарии по желанию"),
        h("li", {}, "прогресс сохраняется"),
      ),
      h("button", {
        class: "btn", type: "button",
        onclick: () => {
          if (!state.startedAt) state.startedAt = new Date().toISOString();
          state.step = "rate";
          save(); render();
        },
      }, started ? "Продолжить с " + (state.idx + 1) + "-й картинки" : "Начать"),
      started ? h("p", { class: "note" }, h("button", { class: "link", type: "button", onclick: () => { if (confirm("Начать заново? Ответы, которые уже есть, сотрутся.")) { state = fresh(); save(); render(); } } }, "начать заново")) : null,
    ));
  }

  function renderRate() {
    const id = state.order[state.idx];
    const v = byId(id);
    const a = ans(id);
    const total = state.order.length;
    const done = state.order.filter((x) => state.answers[x] && state.answers[x].nen && state.answers[x].like).length;
    const isLast = state.idx === total - 1;

    const next = h("button", { class: "btn", type: "button", disabled: !(a.nen && a.like), onclick: goNext }, isLast ? "К последним вопросам" : "Дальше");
    const back = h("button", { class: "btn ghost", type: "button", onclick: goBack, "aria-label": "Назад" }, "←");

    function pick(key, n) {
      a[key] = n; save();
      document.querySelectorAll(".q-" + key + " .rate button").forEach((b, i) => b.setAttribute("aria-checked", i + 1 === n ? "true" : "false"));
      next.disabled = !(a.nen && a.like);
      bar.style.width = pct() + "%";
    }
    const pct = () => Math.round(100 * state.order.filter((x) => state.answers[x] && state.answers[x].nen && state.answers[x].like).length / total);

    const img = h("img", { src: "img/" + id + ".jpg", alt: "Визуал " + (state.idx + 1), width: v.w, height: v.h, onclick: () => openLightbox("img/" + id + ".jpg") });
    const bar = h("i", { style: "width:" + Math.round(100 * done / total) + "%" });

    const nenBlock = scaleBlock("nen", a.nen, (n) => pick("nen", n)); nenBlock.classList.add("q-nen");
    const likeBlock = scaleBlock("like", a.like, (n) => pick("like", n)); likeBlock.classList.add("q-like");
    const ta = h("textarea", { id: "cmt", maxlength: "1000", placeholder: "Что цепляет, что смущает, на что похоже…", oninput: (e) => { a.comment = e.target.value; save(); } });
    ta.value = a.comment || "";

    app.append(h("div", { class: "step" },
      h("header", { class: "topbar" },
        h("span", { class: "count" }, (state.idx + 1) + " из " + total),
        h("div", { class: "progress", role: "progressbar", "aria-label": "Прогресс", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(100 * done / total)) }, bar),
      ),
      h("div", { class: "stage" },
        h("figure", { class: "visual", style: "margin:0" }, img, h("span", { class: "zoom-hint" }, "нажми, чтобы увеличить")),
        h("div", { class: "panel" },
          nenBlock,
          likeBlock,
          h("section", { class: "q comment" },
            h("h3", {}, h("label", { for: "cmt" }, "Комментарий")),
            h("p", { class: "hint" }, "По желанию."),
            ta,
          ),
          h("div", { class: "nav" }, back, next),
          h("p", { class: "keys" }, "Можно клавишами: ", h("kbd", {}, "1"), "–", h("kbd", {}, "5"), " — сначала НЭН, потом симпатия, ", h("kbd", {}, "Enter"), " — дальше, ", h("kbd", {}, "←"), " — назад."),
        ),
      ),
    ));

    // подгрузить следующую картинку заранее
    const nid = state.order[state.idx + 1];
    if (nid) { const pre = new Image(); pre.src = "img/" + nid + ".jpg"; }

    keyHandler = (e) => {
      if (e.target.tagName === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!document.getElementById("lightbox").hidden) return;
      if (/^[1-5]$/.test(e.key)) {
        const n = Number(e.key);
        pick(a.nen ? "like" : "nen", n);
        e.preventDefault();
      } else if (e.key === "Enter" && a.nen && a.like) { goNext(); e.preventDefault(); }
      else if (e.key === "ArrowLeft") { goBack(); e.preventDefault(); }
    };
  }

  function goNext() {
    const a = ans(state.order[state.idx]);
    if (!(a.nen && a.like)) return;
    if (state.idx < state.order.length - 1) state.idx++;
    else state.step = "final";
    save(); render();
  }
  function goBack() {
    if (state.idx > 0) { state.idx--; }
    else { state.step = "intro"; }
    save(); render();
  }

  function renderFinal() {
    const o = state.overall;
    const send = h("button", { class: "btn", type: "button", disabled: !o.fit, onclick: submit }, "Отправить");
    const err = h("p", { class: "error", hidden: true });

    function field(key, title, hint, ph) {
      const id = "f-" + key;
      const ta = h("textarea", { id, maxlength: "1500", placeholder: ph || "", oninput: (e) => { o[key] = e.target.value; save(); } });
      ta.value = o[key] || "";
      return h("section", { class: "q" }, h("h3", {}, h("label", { for: id }, title)), hint ? h("p", { class: "hint" }, hint) : null, ta);
    }

    const fitBlock = h("section", { class: "q" },
      h("h3", { id: "q-fit" }, "Если смотреть на всё вместе — это ощущается как НЭН?"),
      h("p", { class: "hint" }, "Общее впечатление от нового визуала целиком."),
      rateRow(o.fit, (n) => {
        o.fit = n; save();
        fitBlock.querySelectorAll(".rate button").forEach((b, i) => b.setAttribute("aria-checked", i + 1 === n ? "true" : "false"));
        send.disabled = false;
      }, "q-fit"),
      h("div", { class: "ends" }, h("span", {}, "1 — совсем не НЭН"), h("span", {}, "5 — это точно мы")),
    );

    app.append(h("div", { class: "screen final" },
      h("p", { class: "note", style: "margin:0 0 8px" }, "Почти всё"),
      h("h1", {}, "Пара общих вопросов"),
      fitBlock,
      field("most", "Что из увиденного самое НЭН и почему?", "По желанию.", "Например: опоссумы, «родительский вопрос», цвета…"),
      field("least", "Что выбивается или точно не про нас?", "По желанию."),
      field("words", "НЭН для тебя — это…", "Два-три слова. По желанию."),
      h("div", { class: "nav", style: "margin-top:8px" },
        h("button", { class: "btn ghost", type: "button", "aria-label": "Назад", onclick: () => { state.step = "rate"; state.idx = state.order.length - 1; save(); render(); } }, "←"),
        send,
      ),
      err,
    ));

    async function submit() {
      if (!o.fit) return;
      err.hidden = true;
      if (!ENDPOINT) {
        err.textContent = "Опрос пока не подключён к таблице ответов. Напиши, пожалуйста, тому, кто прислал ссылку.";
        err.hidden = false;
        return;
      }
      send.disabled = true; send.textContent = "Отправляем…";
      const payload = {
        rid: state.rid,
        startedAt: state.startedAt,
        finishedAt: new Date().toISOString(),
        answers: state.order.map((id, pos) => ({ id, pos: pos + 1, nen: state.answers[id].nen, like: state.answers[id].like, comment: (state.answers[id].comment || "").trim() })),
        overall: { fit: o.fit, most: o.most.trim(), least: o.least.trim(), words: o.words.trim() },
      };
      try {
        const r = await fetch(ENDPOINT, { method: "POST", body: JSON.stringify(payload) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || "ошибка");
        state.step = "sent"; save();
        render();
      } catch (e) {
        err.textContent = "Не получилось отправить. Проверь интернет и нажми ещё раз — ответы никуда не пропали.";
        err.hidden = false;
        send.disabled = false; send.textContent = "Отправить ещё раз";
      }
    }
  }

  function renderSent() {
    app.append(h("div", { class: "screen" },
      h("h1", {}, "Спасибо!"),
      h("p", { class: "lead" }, "Ответы улетели. Это правда поможет понять, куда двигать визуал дальше."),
      h("p", { class: "note" }, h("button", { class: "link", type: "button", onclick: () => { if (confirm("Заполнить ещё одну анкету? Например, если за этим компьютером другой человек.")) { state = fresh(); save(); render(); } } }, "заполнить ещё одну анкету")),
    ));
  }

  // ── лайтбокс и клавиши ─────────────────────────────
  const lb = document.getElementById("lightbox");
  function openLightbox(src) { lb.querySelector("img").src = src; lb.hidden = false; }
  lb.addEventListener("click", () => { lb.hidden = true; });

  let keyHandler = null;
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !lb.hidden) { lb.hidden = true; return; }
    if (state.step === "rate" && keyHandler) keyHandler(e);
  });

  render();
})();
