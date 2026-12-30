// المحطة المنسية — القسم المركزي. شكل الغرف في content/levels/region1.json
import { openModal } from "../ui/modal.js";
import { runCodeTask } from "../minigames/codeEditor.js";
import { h } from "../ui/dom.js";
import { audio } from "../core/audio.js";
import { contentUrl, fetchJSON } from "../core/paths.js";

let data = null;

// أين يقف إكو ليدل رون على السيف
export const swordGuide = {
  region1_start: { x: 740, y: 300 }, power: { x: 40, y: 300 }, vault: { x: 70, y: 300 },
  cross: { x: 350, y: 320 }, echo: { x: 730, y: 300 }, armory: { x: 430, y: 300 }
};
export const rooms = {};

export async function loadRooms() {
  if (data) return;
  data = await fetchJSON(contentUrl("levels/region1.json"));
  for (const id of Object.keys(data)) rooms[id] = (world) => build(id, world);
}

function build(id, world) {
  const d = structuredClone(data[id]);
  const exits = {};
  for (const [side, e] of Object.entries(d.exits || {})) {
    exits[side] = { to: e.to, spawn: e.spawn, when: e.need ? (w) => w.flag(e.need) : null };
  }
  const items = (d.items || []).map((it) => ({ range: 40, ...it }));
  return { ...d, exits, interactables: items, area: "المحطة المنسية — " + d.name,
    solids: (d.solids || []).map((s) => ({ ...s })), visual: "station", music: "terminal" };
}

async function message(title, ...lines) {
  const m = openModal({ title });
  m.body.append(...lines.map((t) => h("p", { dir: "rtl" }, t)),
    h("button", { type: "button", class: "mg-btn primary", onclick: () => m.close() }, "متابعة"));
  await m.result;
}

async function solve(w, task, flag, after) {
  if (w.flag(flag)) return false;
  const res = await runCodeTask(task, { difficulty: w.difficulty });
  if (!res?.success) return false;
  w.setFlag(flag);
  audio.sfx("success");
  w.addShake(5, 0.6);
  if (after) w.toast(after, 4200);
  return true;
}

export async function onInteract(id, w) {
  const item = w.room.interactables.find((i) => i.id === id);
  if (item.kind === "door") {
    if (item.need && !w.flag(item.need)) return w.toast("الباب مقفل.. شيء في هذه الغرفة ينتظر أمرك");
    return w.goTo(item.to, item.spawn);
  }
  if (item.task) {
    if (w.flag(item.done)) return message("وحدة مُصلحة", "تعمل الآن كما يجب.");
    if (id === "check_term" && !(w.flag("seal_a") && w.flag("seal_b")))
      return message("ماسح الأختام", "ينقصك ختم. أحدهما في ورشة الإصلاح، والآخر في المختبر خلف أرشيف السجلات.");
    return solve(w, item.task, item.done, item.toast);
  }
  if (id === "sword") {
    w.setFlag("has_sword");
    w.player.castT = 0.9;
    audio.sfx("success");
    w.spawnParts(item.x, w.room.groundY - 40, 30, "#4fb4ff", { speed: 120, life: 0.9 });
    return w.toast("الزر الأيسر: ضرب · الزر الأيمن: صد (قبل الضربة مباشرة لترد المقذوف)", 7000);
  }
  if (id === "shield_logs") {
    if (w.flag(id)) return message("تجويف فارغ", "لا شيء هنا الآن.");
    w.setFlag(id);
    w.player.maxShields += 1; w.player.shields = w.player.maxShields; w.saveShields();
    return message("نواة درع", "حصلت على درع إضافي.");
  }
  const notes = {
    hall_note: ["لوحة تالفة", "«آلات الصيانة لم تعد تعرف من تخدم»."],
    junction_note: ["لوحة الاتجاهات", "بوابة التفتيش تطلب ختمين: ختم الورشة، وختم المختبر (خلف الأرشيف)."],
    tool_note: ["سجل الصيانة", "«الجدار الأيمن متشقق. أجلنا إصلاحه مرة أخرى»."],
    arch_note: ["سجل الأسماء", "«المتغير اسم يحفظ قيمة. غيّر القيمة ويبقى الاسم»."],
    cool_note: ["لوحة التبريد", "الحرارة مستقرة. المحولات في الأعلى."],
    rest_note: ["نقش على الجدار", "«ما وراء هذه البوابة لا يُمحى بسهولة.. أو هكذا ظننا»."],
    final_door: ["بوابة الخروج", "هنا تبدأ مطاردة المحو. (قيد البناء)"]
  };
  if (notes[id]) return message(...notes[id]);

  if (id === "wake") {
    if (w.flag("woke")) return message("وحدة الصوت", "رسالتك ما زالت محفورة في ذاكرة الغرفة.");
    await solve(w, "wake", "woke", "الجدران سمعتك.. والباب يُفتح");
  } else if (id === "generator") {
    if (w.flag("power_on")) return message("المولّد", "المولّد يعمل بهدوء. النور عاد إلى المحطة.");
    await solve(w, "power_comment", "power_on", "عادت الطاقة. هناك كبسولة استيقظت في الأعلى..");
  } else if (id === "comment_note") {
    await message("ملاحظة المهندس", "ما يبدأ بعلامة # لا تنفذه الآلة. إنه تعليق يقرؤه البشر فقط.",
      "إذا أفسد سطرٌ النظام، فلا تمحه. ضع # قبله، فقد تحتاج إليه لاحقاً.");
  } else if (id === "sign") {
    await message("لوحة الاتجاهات", "الأسفل شرقاً: محطة الطاقة الفرعية.", "الأعلى غرباً: قاعة الكبسولات.",
      "وتحتها بخط باهت: «من يندفع في الهواء يجد ما أخفيناه».");
  } else if (id === "door_great") {
    await message("البوابة الكبرى", "ثلاثة أختام مطفأة. كل ختم ينتمي إلى منطقة لم تزرها بعد.", "لا شيء تملكه الآن يفتحها.");
  } else if (id === "high") {
    await message("سجل قديم", "«أغلقنا القفل لنحمي العالم. لم نسأل ماذا سيحدث حين يكبر».");
  } else if (id === "echo_meet") {
    if (!w.flag("power_on")) return message("كبسولة خاملة", "وميض ضعيف خلف الزجاج. لا توجد طاقة كافية.");
    if (w.flag("echo_met")) return message("ECHO", "بعض الأنظمة تسمع التعليمات ولا تنفذ إلا الصحيح منها. راقب الفجوة في الممر العلوي.");
    audio.sfx("success");
    await message("ECHO", "...رون؟ لا أعرف كيف عرفت اسمك.", "أنا إكو. لا أستطيع أن أفتح لك باباً، لكني أستطيع أن أريك الطريق.");
    w.setFlag("echo_met");
    w.echo.x = item.x; w.echo.y = w.room.groundY - 50;
    await message("ECHO", "في هذه الغرف خطر. أعرف أين تُرك نصل يشبهك.. اتبعني.");
  } else if (id === "core_box") {
    if (w.flag("vault_open")) return message("صندوق الذاكرة", "الصندوق فارغ الآن.");
    if (await solve(w, "vault_var", "vault_open")) {
      const p = w.player;
      p.maxShields += 1; p.shields = p.maxShields;
      w.saveShields();
      await message("نواة درع", "فتحت الصندوق وحصلت على درع إضافي.");
    }
  }
}

export function onEnter(id, w) {
  const hints = {
    cross: "W / S للسلالم · L أو Shift للاندفاع",
    power: "المكان مظلم.. ابحث عن المولّد"
  };
  if (hints[id] && !w.flag("hint_" + id)) {
    w.setFlag("hint_" + id);
    w.toast(hints[id], 4200);
  }
}
export function resetBossState() {}
export function playBossVO() {}
export async function onBossDefeated() {}
