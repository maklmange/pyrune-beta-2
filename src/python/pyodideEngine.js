// ==========================================================================
// pyodideEngine — تشغيل Python 3 كامل داخل المتصفح عبر Pyodide (WebAssembly)
//   • يدعم المكتبات القياسية (math, random, json, datetime, re, ...)
//   • يدعم تحميل حزم خارجية مثل numpy/pandas تلقائياً عند import
//   • يحتفظ بنفس الواجهة: { ok, stdout, vars, error }
//   • يعود تلقائياً إلى miniPython إذا لم يتوفر الإنترنت أو فشل التحميل
// ==========================================================================

import { runPython as runMiniPython, explainError as explainMiniError } from "./miniPython.js";

const PYODIDE_INDEX = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
const PYODIDE_SCRIPT = `${PYODIDE_INDEX}pyodide.js`;

let pyodidePromise = null;
let pyodideInstance = null;
let lastEngine = "mini";

export function getPythonEngineName() {
  return lastEngine === "pyodide" ? "Pyodide (Python 3)" : "miniPython (بدون إنترنت)";
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      if (typeof window.loadPyodide === "function") return resolve();
      return reject(new Error("تعذّر تهيئة Pyodide"));
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("فشل تحميل Pyodide من الشبكة"));
    document.head.appendChild(s);
  });
}

export async function ensurePyodide(onStatus = null) {
  if (pyodideInstance) {
    lastEngine = "pyodide";
    return pyodideInstance;
  }
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      onStatus?.("جارٍ تحميل محرك Python (Pyodide)…");
      await loadScriptOnce(PYODIDE_SCRIPT);
      if (typeof window.loadPyodide !== "function") {
        throw new Error("loadPyodide غير متاح");
      }
      const py = await window.loadPyodide({ indexURL: PYODIDE_INDEX });
      pyodideInstance = py;
      lastEngine = "pyodide";
      return py;
    })().catch((err) => {
      pyodidePromise = null;
      throw err;
    });
  }
  return pyodidePromise;
}

const PY_RUNNER = `
import sys, io, json, builtins, traceback

def _pyrune_run(code, inputs_json):
    inputs = json.loads(inputs_json)
    buf = io.StringIO()
    old_out = sys.stdout
    old_input = builtins.input
    it = iter(inputs)

    def _fake_input(prompt=""):
        if prompt:
            buf.write(str(prompt))
        try:
            return str(next(it))
        except StopIteration:
            return ""

    ns = {"__name__": "__main__"}
    err_info = None
    ok = True
    try:
        sys.stdout = buf
        builtins.input = _fake_input
        exec(compile(code, "<pyrune>", "exec"), ns)
    except SyntaxError as e:
        ok = False
        err_info = {"type": "SyntaxError", "message": e.msg or str(e), "line": e.lineno or 0}
    except Exception as e:
        ok = False
        tb = traceback.extract_tb(e.__traceback__)
        line = 0
        for frame in reversed(tb):
            if frame.filename == "<pyrune>":
                line = frame.lineno or 0
                break
        err_info = {"type": type(e).__name__, "message": str(e), "line": line}
    finally:
        sys.stdout = old_out
        builtins.input = old_input

    vars_out = {}
    if ok:
        for k, v in ns.items():
            if k.startswith("_"):
                continue
            tname = type(v).__name__
            if tname in ("module", "function", "type", "builtin_function_or_method"):
                continue
            if isinstance(v, (int, float, str, bool)) or v is None:
                val = v
            else:
                try:
                    val = repr(v)
                except Exception:
                    val = f"<{tname}>"
            vars_out[k] = {"type": tname, "value": val}

    return json.dumps({
        "ok": ok,
        "stdout": buf.getvalue(),
        "vars": vars_out,
        "error": err_info,
    }, ensure_ascii=False)
`;

export function explainError(err) {
  if (!err) return "";
  if (typeof err === "string") return explainMiniError(err);
  const { type = "Error", message = "", line = 0 } = err;
  const lineTag = line ? ` (سطر ${line})` : "";
  const map = {
    SyntaxError: `خطأ صياغة${lineTag}: ${message}`,
    IndentationError: `خطأ مسافة بادئة${lineTag}: ${message}`,
    NameError: `اسم غير معرّف${lineTag}: ${message}`,
    TypeError: `خطأ في النوع${lineTag}: ${message}`,
    ValueError: `قيمة غير صالحة${lineTag}: ${message}`,
    ZeroDivisionError: `لا يمكن القسمة على صفر${lineTag}`,
    IndexError: `فهرس خارج النطاق${lineTag}: ${message}`,
    KeyError: `مفتاح غير موجود${lineTag}: ${message}`,
    ModuleNotFoundError: `المكتبة غير متوفرة${lineTag}: ${message}`,
    ImportError: `تعذّر استيراد المكتبة${lineTag}: ${message}`,
  };
  return map[type] || explainMiniError(`${type}: ${message}${lineTag}`);
}

export async function runPythonAsync(code, { inputs = [], onStatus = null, allowFallback = true } = {}) {
  try {
    const py = await ensurePyodide(onStatus);
    if (!py.globals.has("_pyrune_run")) {
      await py.runPythonAsync(PY_RUNNER);
    }
    if (/\b(?:import|from)\s+/.test(code)) {
      onStatus?.("جارٍ تحميل المكتبات المطلوبة…");
      try {
        await py.loadPackagesFromImports(code);
      } catch (_) {
        // المكتبات القياسية مضمّنة أصلاً أو قد يظهر الخطأ الحقيقي من Python نفسه
      }
    }
    py.globals.set("_pyrune_code", code);
    py.globals.set("_pyrune_inputs", JSON.stringify(inputs));
    const raw = await py.runPythonAsync("_pyrune_run(_pyrune_code, _pyrune_inputs)");
    const parsed = JSON.parse(raw);
    lastEngine = "pyodide";
    return parsed;
  } catch (err) {
    if (!allowFallback) {
      return {
        ok: false,
        stdout: "",
        vars: {},
        error: { type: "RuntimeError", message: err?.message || String(err), line: 0 },
      };
    }
    lastEngine = "mini";
    onStatus?.("تعذّر الاتصال بـ Pyodide — تم التحويل إلى miniPython");
    return runMiniPython(code, { inputs });
  }
}
