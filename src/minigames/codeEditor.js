// ==========================================================================
// محرر Python المطوّر (Breach IDE):
//   • CodeMirror (بنفس مظهر وألوان المشروع السابق) مع بديل محلي فوري عند انقطاع الإنترنت
//   • تشغيل عبر Pyodide (Python 3 كامل مع دعم المكتبات مثل math / random / numpy)
//     مع عودة تلقائية إلى miniPython عند عدم توفر الشبكة
//   • ترقيم أسطر + تلوين صياغة + إغلاق تلقائي للأقواس + مسافة بادئة ذكية
//   • شريط إدراج سريع + فاحص متغيرات حيّ (Live Variable Inspector)
// ==========================================================================

import { h } from "../ui/dom.js";
import { openModal } from "../ui/modal.js";
import { getIcon } from "../ui/icons.js";
import { runPythonAsync, explainError, getPythonEngineName } from "../python/pyodideEngine.js";
import { audio } from "../core/audio.js";
import { diffConfig } from "../core/difficulty.js";
import { contentUrl, fetchJSON } from "../core/paths.js";

const CM_BASE = "https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16";
let cmLoadPromise = null;

function loadCssOnce(href) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === "1") return resolve();
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error(src)), { once: true });
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => { s.dataset.loaded = "1"; resolve(); };
    s.onerror = () => reject(new Error(src));
    document.head.appendChild(s);
  });
}

function ensureCodeMirror() {
  if (window.CodeMirror) return Promise.resolve(window.CodeMirror);
  if (!cmLoadPromise) {
    loadCssOnce(`${CM_BASE}/codemirror.min.css`);
    cmLoadPromise = (async () => {
      await loadScriptOnce(`${CM_BASE}/codemirror.min.js`);
      await loadScriptOnce(`${CM_BASE}/mode/python/python.min.js`);
      await loadScriptOnce(`${CM_BASE}/addon/edit/closebrackets.min.js`);
      await loadScriptOnce(`${CM_BASE}/addon/edit/matchbrackets.min.js`);
      return window.CodeMirror;
    })().catch(() => {
      cmLoadPromise = null;
      return null;
    });
  }
  return cmLoadPromise;
}

let tasksCache = null;
export async function loadTasks() {
  if (!tasksCache) tasksCache = await fetchJSON(contentUrl("exercises/tasks.json"));
  return tasksCache;
}

const SYMBOLS = ['"', "'", "(", ")", "=", "+=", "#", "+", "-", "*", "//", "%", "**", ":", ",", "[", "]", "{", "}"];
const SNIPPETS = [
  { label: "print()", text: "print()", offset: 6 },
  { label: "type()", text: "type()", offset: 5 },
  { label: 'f""', text: 'f""', offset: 2 },
  { label: "import", text: "import " },
  { label: "True", text: "True" },
  { label: "False", text: "False" },
  { label: "Tab", text: "    " },
];
const PAIRS = { '"': '"', "'": "'", "(": ")", "[": "]", "{": "}" };
const CLOSERS = new Set([")", "]", "}", '"', "'"]);

const PY_KEYWORDS = new Set([
  "and", "as", "assert", "break", "class", "continue", "def", "del",
  "elif", "else", "except", "False", "finally", "for", "from", "global",
  "if", "import", "in", "is", "lambda", "None", "nonlocal", "not", "or",
  "pass", "raise", "return", "True", "try", "while", "with", "yield",
]);
const PY_BUILTINS = new Set([
  "print", "type", "int", "str", "float", "bool", "input", "len",
  "range", "list", "dict", "set", "tuple", "abs", "round", "min", "max", "sum",
]);

function escHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** تلوين صياغة Python حيّ للوضع الاحتياطي بدون إنترنت */
function highlightPython(code) {
  const tokenRe = /(#[^\n]*)|([fF]?"""[\s\S]*?"""|[fF]?'''[\s\S]*?'''|[fF]?"(?:\\.|[^"\\])*"|[fF]?'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*\b)|(\+=|-=|\*=|\/=|\/\/|\*\*|==|!=|<=|>=|[=+\-*/%<>:,()\[\]{}])/g;
  let out = "";
  let last = 0;
  let m;
  while ((m = tokenRe.exec(code)) !== null) {
    if (m.index > last) out += escHtml(code.slice(last, m.index));
    const [tok, comment, str, num, ident, op] = m;
    if (comment) out += `<span class="py-com">${escHtml(comment)}</span>`;
    else if (str) out += `<span class="py-str">${escHtml(str)}</span>`;
    else if (num) out += `<span class="py-num">${escHtml(num)}</span>`;
    else if (ident) {
      if (PY_KEYWORDS.has(ident)) out += `<span class="py-kw">${escHtml(ident)}</span>`;
      else if (PY_BUILTINS.has(ident)) out += `<span class="py-fn">${escHtml(ident)}</span>`;
      else out += escHtml(ident);
    } else if (op) {
      out += `<span class="py-op">${escHtml(op)}</span>`;
    } else {
      out += escHtml(tok);
    }
    last = m.index + tok.length;
  }
  if (last < code.length) out += escHtml(code.slice(last));
  if (code.endsWith("\n")) out += " ";
  return out;
}

function stripComments(code) {
  return code
    .split("\n")
    .map((l) => l.replace(/\s#.*$/, "").replace(/^\s*#.*$/, ""))
    .join("\n");
}

export function checkTask(spec, code, result) {
  const problems = [];
  if (!spec) return problems;
  if (!result.ok) return ["الكود فيه خطأ، صحّحه أولاً."];
  const c = spec.check;
  if (c) {
    if (c.stdout !== undefined) {
      const got = result.stdout.trimEnd();
      if (got !== c.stdout) {
        problems.push(got ? `الناتج الحالي «${got}» والمطلوب «${c.stdout}».` : `لا يوجد ناتج بعد. المطلوب أن يظهر «${c.stdout}».`);
      }
    }
    if (c.anyOutput && !result.stdout.trim()) problems.push("لم يظهر أي ناتج. اطبع رسالة.");
    if (c.vars) {
      for (const [name, want] of Object.entries(c.vars)) {
        const v = result.vars[name];
        if (!v) problems.push(`لم تُعرّف المتغير ${name} بعد.`);
        else if (want.type && v.type !== want.type) problems.push(`المتغير ${name} نوعه الآن ${v.type} والمطلوب ${want.type}.`);
      }
    }
  }
  if (spec.keep && !new RegExp(spec.keep).test(code)) problems.push(spec.keepMsg);
  const src = stripComments(code);
  for (const r of spec.rules || []) {
    if (!new RegExp(r.re).test(src)) problems.push(r.msg);
  }
  return problems;
}

function formatVarValue(v) {
  if (!v) return "None";
  if (typeof v.value === "string") return `"${v.value}"`;
  if (v.value === null || v.value === undefined) return "None";
  if (typeof v.value === "boolean") return v.value ? "True" : "False";
  return String(v.value);
}

/**
 * يفتح مهمة كود في المحرر المطوّر (CodeMirror + Pyodide مع بديل محلي تلقائي).
 * @returns {Promise<{success:boolean, alt?:boolean}>}
 */
export async function runCodeTask(taskId, { difficulty = "explorer", allowAlt = false } = {}) {
  const tasks = await loadTasks();
  const base = tasks[taskId];
  if (!base) throw new Error("مهمة غير معروفة: " + taskId);
  const cfg = diffConfig(difficulty);
  const hard = (difficulty === "veteran" || difficulty === "nightmare") && base.hard;
  const spec = hard ? { ...base, ...base.hard } : base;

  const m = openModal({ title: spec.title, icon: base.icon || "editor", wide: true, cls: "mg-editor" });
  const starter = spec.starter[cfg.editorStarter] ?? spec.starter.empty ?? "";

  const brief = h("p", { class: "ed-brief" }, spec.brief);
  const engineBadge = h("span", { class: "ed-engine-badge", dir: "auto" }, "المحرك: Pyodide (Python 3)");

  // ---- بنية المحرر الاحتياطي (تُستبدل بـ CodeMirror فور توفره) ----
  const gutter = h("div", { class: "ed-gutter", "aria-hidden": "true" }, "1");
  const codeLayer = h("pre", { class: "ed-highlight", "aria-hidden": "true", dir: "ltr" });
  const ta = h("textarea", {
    class: "ed-area ed-area-overlay",
    spellcheck: "false",
    autocapitalize: "off",
    autocomplete: "off",
    autocorrect: "off",
    dir: "ltr",
    rows: "8",
    "aria-label": "محرر Python",
    placeholder: "# اكتب كود Python هنا",
  });
  ta.value = starter;

  const editorWrap = h("div", { class: "ed-shell", dir: "ltr" },
    gutter,
    h("div", { class: "ed-stack" }, codeLayer, ta));

  const out = h("pre", { class: "ed-out", dir: "auto", "aria-live": "polite" }, "ناتج التشغيل يظهر هنا…");
  const varsBox = h("div", { class: "ed-vars", hidden: true, "aria-live": "polite" });
  const status = h("div", { class: "ed-status", role: "status" });

  let cm = null;
  let running = false;
  let done = false;

  const getCode = () => (cm ? cm.getValue() : ta.value);
  const setCode = (val) => {
    if (cm) { cm.setValue(val); cm.focus(); }
    else { ta.value = val; syncVisual(); ta.focus(); }
  };

  function syncVisual() {
    if (cm) return;
    const val = ta.value;
    const lines = Math.max(1, val.split("\n").length);
    let nums = "";
    for (let i = 1; i <= lines; i++) nums += i + "\n";
    gutter.textContent = nums;
    codeLayer.innerHTML = highlightPython(val);
    syncScroll();
  }

  function syncScroll() {
    if (cm) return;
    codeLayer.scrollTop = ta.scrollTop;
    codeLayer.scrollLeft = ta.scrollLeft;
    gutter.scrollTop = ta.scrollTop;
  }

  ta.addEventListener("input", syncVisual);
  ta.addEventListener("scroll", syncScroll);
  syncVisual();

  const insert = (s, offset = null) => {
    if (cm) {
      cm.focus();
      const doc = cm.getDoc();
      const pair = offset === null ? PAIRS[s] : null;
      if (pair) {
        const sel = doc.getSelection();
        if (sel) {
          doc.replaceSelection(s + sel + pair, "around");
        } else {
          const cur = doc.getCursor();
          doc.replaceSelection(s + pair);
          doc.setCursor({ line: cur.line, ch: cur.ch + 1 });
        }
      } else {
        const cur = doc.getCursor();
        doc.replaceSelection(s);
        if (offset !== null) doc.setCursor({ line: cur.line, ch: cur.ch + offset });
      }
      audio.sfx("type");
      return;
    }

    ta.focus();
    const a = ta.selectionStart;
    const b = ta.selectionEnd;
    const pair = offset === null ? PAIRS[s] : null;
    if (pair) {
      if (a !== b) {
        const selected = ta.value.slice(a, b);
        ta.setRangeText(s + selected + pair, a, b, "select");
        ta.setSelectionRange(a + 1, b + 1);
      } else {
        ta.setRangeText(s + pair, a, b, "end");
        ta.setSelectionRange(a + 1, a + 1);
      }
    } else {
      ta.setRangeText(s, a, b, "end");
      if (offset !== null) ta.setSelectionRange(a + offset, a + offset);
    }
    syncVisual();
    audio.sfx("type");
  };

  const symbols = h("div", { class: "ed-symbols", role: "toolbar", "aria-label": "رموز وأوامر سريعة" },
    SNIPPETS.map((sn) => h("button", {
      type: "button", class: "ed-sym ed-sym-snip",
      onclick: () => insert(sn.text, sn.offset ?? null),
      "aria-label": `إدراج ${sn.label}`,
    }, sn.label)),
    SYMBOLS.map((s) => h("button", {
      type: "button", class: "ed-sym",
      onclick: () => insert(s),
      "aria-label": `إدراج ${s}`,
    }, s)));

  function renderVars(vars) {
    const entries = Object.entries(vars || {});
    if (!entries.length) { varsBox.hidden = true; varsBox.replaceChildren(); return; }
    varsBox.hidden = false;
    varsBox.replaceChildren(
      h("div", { class: "ed-vars-head" }, "الذاكرة — المتغيرات المعرّفة"),
      h("div", { class: "ed-vars-grid" },
        entries.map(([name, info]) =>
          h("div", { class: `ed-var-chip t-${info.type || "other"}` },
            h("span", { class: "v-name" }, name),
            h("span", { class: "v-eq" }, "="),
            h("span", { class: "v-val" }, formatVarValue(info)),
            h("span", { class: "v-type" }, info.type || "?")))));
  }

  let hintIdx = 0;
  const hintBox = h("div", { class: "ed-hints", "aria-live": "polite" });
  const hintBtn = h("button", { type: "button", class: "mg-btn ghost", onclick: showHint }, "");
  function updateHintLabel() {
    const total = (spec.hints || []).length;
    hintBtn.innerHTML = getIcon("hint", { size: 16 }) + `<span>تلميح (${hintIdx}/${total})</span>`;
    hintBtn.disabled = hintIdx >= total;
  }
  function showHint() {
    const list = spec.hints || [];
    if (hintIdx >= list.length) return;
    audio.sfx("hint");
    hintBox.append(h("p", { class: "ed-hint" }, h("b", {}, `تلميح ${hintIdx + 1}: `), list[hintIdx]));
    hintIdx++;
    updateHintLabel();
  }

  async function run() {
    if (done || running) return;
    running = true;
    runBtn.disabled = true;
    audio.sfx("click");

    const code = getCode();
    status.className = "ed-status";
    status.textContent = "جارٍ التشغيل…";

    const res = await runPythonAsync(code, {
      onStatus: (msg) => {
        status.textContent = msg;
      },
    });
    engineBadge.textContent = `المحرك: ${getPythonEngineName()}`;

    running = false;
    runBtn.disabled = false;

    out.classList.toggle("is-err", !res.ok);
    out.textContent = res.ok
      ? (res.stdout || "(لا يوجد ناتج مطبوع)")
      : (res.stdout ? res.stdout + "\n" : "") + "⚠ " + explainError(res.error);
    renderVars(res.ok ? res.vars : null);

    if (!res.ok) {
      audio.sfx("fail");
      status.className = "ed-status bad";
      status.textContent = "فيه خطأ — اقرأ الرسالة أعلاه وصحّح.";
      return;
    }
    const problems = checkTask(spec, code, res);
    if (!spec.check && !(spec.rules || []).length) {
      status.className = "ed-status ok";
      status.textContent = "تم التشغيل بنجاح.";
      audio.sfx("confirm");
      return;
    }
    if (problems.length) {
      audio.sfx("wrong");
      status.className = "ed-status bad";
      status.replaceChildren(h("b", {}, "لم يكتمل بعد:"), h("ul", {}, problems.map((p) => h("li", {}, p))));
    } else {
      done = true;
      audio.sfx("success");
      status.className = "ed-status ok";
      status.textContent = "ممتاز! اكتمل الاختراق.";
      runBtn.disabled = true;
      setTimeout(() => m.close({ success: true }), 1150);
    }
  }

  const runBtn = h("button", { type: "button", class: "mg-btn primary", onclick: run }, "");
  runBtn.innerHTML = getIcon("play", { size: 16 }) + "<span>تشغيل</span>";

  const resetBtn = h("button", {
    type: "button", class: "mg-btn ghost",
    onclick: () => { setCode(starter); audio.sfx("click"); },
  }, "إعادة البداية");

  const clearBtn = h("button", {
    type: "button", class: "mg-btn ghost",
    onclick: () => { setCode(""); audio.sfx("click"); },
  }, "مسح");

  ta.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); return; }
    if (e.key === "Tab") { e.preventDefault(); insert("    "); return; }
    const a = ta.selectionStart;
    const b = ta.selectionEnd;
    const val = ta.value;
    if (CLOSERS.has(e.key) && a === b && val[a] === e.key) {
      e.preventDefault();
      ta.setSelectionRange(a + 1, a + 1);
      audio.sfx("type");
      return;
    }
    if (PAIRS[e.key]) { e.preventDefault(); insert(e.key); return; }
    if (e.key === "Backspace" && a === b && a > 0 && PAIRS[val[a - 1]] === val[a]) {
      e.preventDefault();
      ta.setRangeText("", a - 1, a + 1, "end");
      syncVisual();
      audio.sfx("type");
      return;
    }
    if (e.key === "Enter") {
      const lineStart = val.lastIndexOf("\n", a - 1) + 1;
      const line = val.slice(lineStart, a);
      const baseIndent = (line.match(/^\s*/) || [""])[0];
      const extra = line.trimEnd().endsWith(":") ? "    " : "";
      if (baseIndent || extra) {
        e.preventDefault();
        ta.setRangeText("\n" + baseIndent + extra, a, b, "end");
        syncVisual();
        audio.sfx("type");
        return;
      }
    }
    if (e.key.length === 1) audio.sfx("type");
  });

  const actions = h("div", { class: "ed-actions" },
    runBtn,
    cfg.hints && (spec.hints || []).length ? hintBtn : null,
    resetBtn,
    clearBtn,
    allowAlt && cfg.alt
      ? h("button", { type: "button", class: "mg-btn ghost", onclick: () => m.close({ success: false, alt: true }) }, "جرّب طريقة بدون كتابة")
      : null);
  if (cfg.hints) updateHintLabel();

  const metaRow = h("div", { class: "ed-meta-row" },
    h("div", { class: "ed-shortcut" }, "اختصار التشغيل: Ctrl + Enter"),
    engineBadge);

  m.body.append(brief, editorWrap, symbols, actions, metaRow, hintBox, out, varsBox, status);

  // تفعيل CodeMirror بألوان المشروع السابق إن توفر الاتصال
  ensureCodeMirror().then((CodeMirror) => {
    if (!CodeMirror || !document.body.contains(editorWrap)) return;
    const current = ta.value;
    gutter.hidden = true;
    codeLayer.hidden = true;
    cm = CodeMirror.fromTextArea(ta, {
      mode: "python",
      lineNumbers: true,
      indentUnit: 4,
      tabSize: 4,
      indentWithTabs: false,
      autoCloseBrackets: true,
      matchBrackets: true,
      extraKeys: {
        "Ctrl-Enter": () => run(),
        "Cmd-Enter": () => run(),
        Tab: (inst) => {
          if (inst.somethingSelected()) inst.indentSelection("add");
          else inst.replaceSelection("    ", "end");
        },
      },
    });
    cm.setValue(current);
    cm.setSize("100%", "210px");
    cm.on("keydown", (_, e) => {
      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey) audio.sfx("type");
    });
    editorWrap.classList.add("has-cm");
    setTimeout(() => { cm.refresh(); cm.focus(); cm.setCursor(cm.lineCount(), 0); }, 60);
  });

  setTimeout(() => {
    if (!cm) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); syncScroll(); }
  }, 250);

  return (await m.result) || { success: false };
}