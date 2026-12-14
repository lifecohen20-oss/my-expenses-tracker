(function () {
  "use strict";

  var STORE_KEY = "expenses-tracker-v1";

  var CATEGORIES = {
    expense: ["אוכל וקניות", "תחבורה", "דיור וחשבונות", "בריאות", "בילויים", "ביגוד", "חינוך", "אחר"],
    income: ["משכורת", "עסק / פרילנס", "קצבה", "מתנה", "אחר"]
  };

  var PALETTE = ["#3f8a63", "#7fb08f", "#5b8fa8", "#c9a35b", "#a089b8", "#8fb8c9", "#a8c7b1", "#d5b98a", "#8a8f9c"];

  var state = {
    entries: [],
    goals: {},
    currency: "₪",
    month: monthKey(new Date()),
    typeFilter: "all",
    editingId: null,
    formType: "expense"
  };

  var el = {};

  /* ---------- helpers ---------- */

  function monthKey(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function money(n) {
    var v = Number(n) || 0;
    var s = v.toLocaleString("he-IL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return s + " " + state.currency;
  }

  function dateLabel(iso) {
    var p = iso.split("-");
    if (p.length !== 3) return iso;
    return p[2] + "." + p[1] + "." + p[0];
  }

  function monthLabel(key) {
    var p = key.split("-");
    var names = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
    return names[Number(p[1]) - 1] + " " + p[0];
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function pctLabel(p) {
    if (!isFinite(p) || p <= 0) return "0%";
    if (p < 1) return "פחות מ־1%";
    return Math.round(p) + "%";
  }

  /* ---------- storage ---------- */

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (Array.isArray(data.entries)) {
        state.entries = data.entries.filter(function (e) {
          return e && e.id && e.date && typeof e.amount === "number";
        });
      }
      if (data.goals && typeof data.goals === "object") {
        Object.keys(data.goals).forEach(function (k) {
          var v = Number(data.goals[k]);
          if (isFinite(v) && v > 0) state.goals[k] = v;
        });
      }
      if (typeof data.currency === "string" && data.currency) state.currency = data.currency;
    } catch (err) {
      /* damaged data: start empty, do not crash */
    }
  }

  var saveTimer = null;
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        entries: state.entries,
        goals: state.goals,
        currency: state.currency
      }));
      if (saveTimer) clearTimeout(saveTimer);
      el.saveState.textContent = "נשמר ✓";
      el.saveState.classList.add("show");
      saveTimer = setTimeout(function () {
        el.saveState.classList.remove("show");
      }, 1600);
    } catch (err) {
      el.saveState.textContent = "שמירה נכשלה — אין מקום בדפדפן";
      el.saveState.classList.add("show");
    }
  }

  var goalSaveTimer = null;
  function saveGoalsSoon() {
    if (goalSaveTimer) clearTimeout(goalSaveTimer);
    goalSaveTimer = setTimeout(save, 700);
  }

  /* ---------- rendering ---------- */

  function visibleEntries() {
    var list = state.entries.slice();
    if (state.month) {
      list = list.filter(function (e) { return e.date.slice(0, 7) === state.month; });
    }
    if (state.typeFilter !== "all") {
      list = list.filter(function (e) { return e.type === state.typeFilter; });
    }
    list.sort(function (a, b) {
      if (a.date === b.date) return b.createdAt - a.createdAt;
      return a.date < b.date ? 1 : -1;
    });
    return list;
  }

  function renderSummary() {
    var month = state.month;
    var income = 0, expense = 0;
    state.entries.forEach(function (e) {
      if (month && e.date.slice(0, 7) !== month) return;
      if (e.type === "income") income += e.amount;
      else expense += e.amount;
    });
    var balance = income - expense;

    el.sumIncome.textContent = money(income);
    el.sumExpense.textContent = money(expense);
    el.sumBalance.textContent = (balance < 0 ? "−" : "") + money(Math.abs(balance));
    el.sumBalance.parentElement.classList.toggle("is-negative", balance < 0);
  }

  function expenseByCategory() {
    var map = {};
    state.entries.forEach(function (e) {
      if (e.type !== "expense") return;
      if (state.month && e.date.slice(0, 7) !== state.month) return;
      map[e.category] = (map[e.category] || 0) + e.amount;
    });
    return map;
  }

  function categoryRows() {
    var map = expenseByCategory();
    var rows = Object.keys(map).map(function (cat) {
      return { cat: cat, amount: map[cat] };
    });
    rows.sort(function (a, b) { return b.amount - a.amount; });
    return rows;
  }

  function renderChart() {
    var rows = categoryRows();
    var total = rows.reduce(function (s, r) { return s + r.amount; }, 0);

    el.chartCaption.textContent =
      (state.month ? "לחודש " + monthLabel(state.month) : "לכל החודשים") +
      (total > 0 ? " · סה\"כ " + money(total) : "");

    el.donutTotal.textContent = money(total);

    if (!rows.length) {
      el.chartBody.classList.add("hidden");
      el.chartEmpty.classList.remove("hidden");
      el.donut.innerHTML = "";
      el.legend.innerHTML = "";
      return;
    }
    el.chartBody.classList.remove("hidden");
    el.chartEmpty.classList.add("hidden");

    var svg = '<circle class="donut-track" cx="21" cy="21" r="15.9155"></circle>';
    var start = 0;
    var legend = "";

    rows.forEach(function (r, i) {
      var color = PALETTE[i % PALETTE.length];
      var pct = total > 0 ? (r.amount / total) * 100 : 0;
      var len = Math.max(pct - 0.7, 0.5);
      svg += '<circle class="donut-seg" cx="21" cy="21" r="15.9155" stroke="' + color +
        '" stroke-dasharray="' + len.toFixed(2) + " " + (100 - len).toFixed(2) +
        '" stroke-dashoffset="' + (-start).toFixed(2) + '"></circle>';
      start += pct;

      legend += '<li class="legend-item">' +
        '<span class="swatch" style="background:' + color + '"></span>' +
        '<span class="legend-name">' + esc(r.cat) + '</span>' +
        '<span class="legend-amt">' + money(r.amount) + '</span>' +
        '<span class="legend-pct">' + pctLabel(pct) + '</span>' +
        '</li>';
    });

    el.donut.innerHTML = svg;
    el.legend.innerHTML = legend;
  }

  function renderGoalBars() {
    var map = expenseByCategory();
    var total = 0;
    Object.keys(map).forEach(function (k) { total += map[k]; });

    var cats = CATEGORIES.expense.filter(function (c) {
      return (map[c] || 0) > 0 || (state.goals[c] || 0) > 0;
    });
    cats.sort(function (a, b) {
      return (map[b] || 0) - (map[a] || 0);
    });

    if (!cats.length) {
      el.goalList.innerHTML = "";
      el.goalList.classList.add("hidden");
      el.goalEmpty.classList.remove("hidden");
      return;
    }
    el.goalList.classList.remove("hidden");
    el.goalEmpty.classList.add("hidden");

    el.goalList.innerHTML = cats.map(function (cat) {
      var amount = map[cat] || 0;
      var goal = state.goals[cat] || 0;
      var pctTotal = total > 0 ? (amount / total) * 100 : 0;
      var pctGoal = goal > 0 ? (amount / goal) * 100 : 0;
      var over = goal > 0 && amount > goal;
      var width = goal > 0 ? Math.min(pctGoal, 100) : Math.min(pctTotal, 100);
      var fillClass = goal > 0 ? (over ? " is-over" : "") : " is-muted";

      var right = goal > 0
        ? '<span class="' + (over ? "is-over" : "strong") + '">' +
            (over ? "חריגה של " + Math.round(pctGoal - 100) + "% מהיעד" : pctLabel(pctGoal) + " מהיעד") +
          '</span>'
        : '<span>לא הוגדר יעד</span>';

      return '<div class="goal-row">' +
        '<div class="goal-head">' +
          '<span class="goal-name">' + esc(cat) + '</span>' +
          '<span class="goal-amt">' + money(amount) + (goal > 0 ? " / " + money(goal) : "") + '</span>' +
        '</div>' +
        '<div class="bar"><span class="bar-fill' + fillClass + '" style="width:' + width.toFixed(1) + '%"></span></div>' +
        '<div class="goal-meta">' +
          '<span>' + pctLabel(pctTotal) + ' מסך ההוצאות</span>' +
          right +
        '</div>' +
      '</div>';
    }).join("");
  }

  function renderGoalInputs() {
    el.goalInputs.innerHTML = CATEGORIES.expense.map(function (cat) {
      var v = state.goals[cat] ? state.goals[cat] : "";
      return '<label class="goal-input-row">' +
        '<span>' + esc(cat) + '</span>' +
        '<span class="goal-input-wrap">' +
          '<input type="number" min="0" step="50" inputmode="decimal" data-cat="' + esc(cat) + '" value="' + v + '" placeholder="0">' +
          '<span class="cur-tag">' + esc(state.currency) + '</span>' +
        '</span>' +
      '</label>';
    }).join("");
  }

  function renderList() {
    var list = visibleEntries();
    el.count.textContent = list.length === 1 ? "תנועה אחת" : list.length + " תנועות";

    if (list.length === 0) {
      el.list.innerHTML = "";
      el.empty.classList.remove("hidden");
      return;
    }
    el.empty.classList.add("hidden");

    el.list.innerHTML = list.map(function (e) {
      var sign = e.type === "income" ? "+" : "−";
      return '' +
        '<li class="item" data-id="' + e.id + '">' +
          '<div class="item-main">' +
            '<div class="item-title">' + esc(e.note || e.category) + '</div>' +
            '<div class="item-meta">' + esc(dateLabel(e.date)) + " · " + esc(e.category) + '</div>' +
          '</div>' +
          '<div class="item-amount ' + e.type + '">' + sign + money(e.amount) + '</div>' +
          '<div class="item-actions">' +
            '<button class="icon-btn" type="button" data-act="edit" aria-label="עריכה">✏️</button>' +
            '<button class="icon-btn" type="button" data-act="delete" aria-label="מחיקה">🗑️</button>' +
          '</div>' +
        '</li>';
    }).join("");
  }

  function renderCategories() {
    var cats = CATEGORIES[state.formType];
    var current = el.category.value;
    el.category.innerHTML = cats.map(function (c) {
      return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
    }).join("");
    if (cats.indexOf(current) !== -1) el.category.value = current;
  }

  function renderCurrency() {
    el.amountCur.textContent = state.currency;
    el.currencySelect.value = state.currency;
  }

  function renderAll() {
    renderSummary();
    renderChart();
    renderGoalBars();
    renderList();
    renderCurrency();
  }

  /* ---------- form ---------- */

  function setFormType(type) {
    state.formType = type;
    Array.prototype.forEach.call(document.querySelectorAll(".seg-btn"), function (b) {
      b.classList.toggle("is-on", b.dataset.type === type);
    });
    renderCategories();
  }

  function resetForm() {
    state.editingId = null;
    el.form.reset();
    el.date.value = todayISO();
    setFormType("expense");
    el.submitBtn.textContent = "הוספה";
    el.cancelEdit.classList.add("hidden");
    el.amount.focus();
  }

  function startEdit(entry) {
    state.editingId = entry.id;
    setFormType(entry.type);
    el.category.value = entry.category;
    if (el.category.value !== entry.category) {
      var opt = document.createElement("option");
      opt.value = entry.category;
      opt.textContent = entry.category;
      el.category.appendChild(opt);
      el.category.value = entry.category;
    }
    el.amount.value = entry.amount;
    el.date.value = entry.date;
    el.note.value = entry.note || "";
    el.submitBtn.textContent = "עדכון";
    el.cancelEdit.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
    el.amount.focus();
  }

  function onSubmit(ev) {
    ev.preventDefault();
    var amount = Math.round(parseFloat(el.amount.value) * 100) / 100;
    if (!isFinite(amount) || amount <= 0) {
      el.amount.focus();
      return;
    }
    var date = el.date.value || todayISO();
    var type = state.formType;
    var category = el.category.value || CATEGORIES[type][0];
    var note = el.note.value.trim();

    if (state.editingId) {
      var target = state.entries.find(function (e) { return e.id === state.editingId; });
      if (target) {
        target.amount = amount;
        target.date = date;
        target.type = type;
        target.category = category;
        target.note = note;
      }
    } else {
      state.entries.push({
        id: uid(),
        amount: amount,
        date: date,
        type: type,
        category: category,
        note: note,
        createdAt: Date.now()
      });
    }

    save();
    if (state.month && date.slice(0, 7) !== state.month) {
      state.month = date.slice(0, 7);
      el.month.value = state.month;
    }
    resetForm();
    renderAll();
  }

  /* ---------- list actions ---------- */

  function onListClick(ev) {
    var btn = ev.target.closest("[data-act]");
    if (!btn) return;
    var row = btn.closest(".item");
    if (!row) return;
    var id = row.dataset.id;
    var entry = state.entries.find(function (e) { return e.id === id; });
    if (!entry) return;

    if (btn.dataset.act === "edit") {
      startEdit(entry);
      return;
    }

    var label = entry.note || entry.category;
    if (window.confirm('למחוק את התנועה "' + label + '"? הפעולה אינה ניתנת לביטול.')) {
      state.entries = state.entries.filter(function (e) { return e.id !== id; });
      if (state.editingId === id) resetForm();
      save();
      renderAll();
    }
  }

  /* ---------- goals input ---------- */

  function onGoalInput(ev) {
    var input = ev.target;
    if (!input || !input.dataset || !input.dataset.cat) return;
    var cat = input.dataset.cat;
    var v = Math.round(parseFloat(input.value) * 100) / 100;
    if (isFinite(v) && v > 0) state.goals[cat] = v;
    else delete state.goals[cat];
    renderGoalBars();
    saveGoalsSoon();
  }

  /* ---------- CSV ---------- */

  function exportCsv() {
    var rows = [["תאריך", "סוג", "קטגוריה", "תיאור", "סכום", "מטבע"]];
    visibleEntries().slice().reverse().forEach(function (e) {
      rows.push([
        e.date,
        e.type === "income" ? "הכנסה" : "הוצאה",
        e.category,
        e.note || "",
        e.amount.toFixed(2),
        state.currency
      ]);
    });

    var csv = rows.map(function (r) {
      return r.map(function (cell) {
        var s = String(cell);
        if (/[",\n;]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
        return s;
      }).join(",");
    }).join("\r\n");

    var blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    var name = "תנועות-" + (state.month || monthKey(new Date())) + ".csv";
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  /* ---------- init ---------- */

  function init() {
    el = {
      form: document.getElementById("entry-form"),
      amount: document.getElementById("amount"),
      date: document.getElementById("date"),
      category: document.getElementById("category"),
      note: document.getElementById("note"),
      submitBtn: document.getElementById("submit-btn"),
      cancelEdit: document.getElementById("cancel-edit"),
      list: document.getElementById("list"),
      empty: document.getElementById("empty"),
      month: document.getElementById("month"),
      typeFilter: document.getElementById("type-filter"),
      allMonths: document.getElementById("all-months"),
      sumIncome: document.getElementById("sum-income"),
      sumExpense: document.getElementById("sum-expense"),
      sumBalance: document.getElementById("sum-balance"),
      count: document.getElementById("count-line"),
      exportBtn: document.getElementById("export-btn"),
      currencySelect: document.getElementById("currency"),
      amountCur: document.getElementById("amount-cur"),
      saveState: document.getElementById("save-state"),
      todayLine: document.getElementById("today-line"),
      chartBody: document.getElementById("chart-body"),
      chartCaption: document.getElementById("chart-caption"),
      chartEmpty: document.getElementById("chart-empty"),
      donut: document.getElementById("donut"),
      donutTotal: document.getElementById("donut-total"),
      legend: document.getElementById("legend"),
      goalList: document.getElementById("goal-list"),
      goalEmpty: document.getElementById("goal-empty"),
      goalInputs: document.getElementById("goal-inputs")
    };

    load();

    el.todayLine.textContent = "היום " + dateLabel(todayISO()) + " · נשמר בדפדפן הזה";
    el.date.value = todayISO();
    el.month.value = state.month;
    el.typeFilter.value = state.typeFilter;
    renderCategories();
    renderGoalInputs();
    renderAll();

    document.querySelectorAll(".seg-btn").forEach(function (b) {
      b.addEventListener("click", function () { setFormType(b.dataset.type); });
    });

    el.form.addEventListener("submit", onSubmit);
    el.cancelEdit.addEventListener("click", function () {
      resetForm();
      renderAll();
    });

    el.list.addEventListener("click", onListClick);
    el.goalInputs.addEventListener("input", onGoalInput);
    el.goalInputs.addEventListener("change", onGoalInput);

    el.month.addEventListener("change", function () {
      state.month = el.month.value || "";
      el.allMonths.textContent = state.month ? "הצג את כל החודשים" : "חזרה לחודש הנוכחי";
      renderAll();
    });

    el.allMonths.addEventListener("click", function () {
      state.month = "";
      el.month.value = "";
      renderAll();
      el.allMonths.textContent = "חזרה לחודש הנוכחי";
    });

    el.typeFilter.addEventListener("change", function () {
      state.typeFilter = el.typeFilter.value;
      renderList();
    });

    el.exportBtn.addEventListener("click", exportCsv);

    el.currencySelect.addEventListener("change", function () {
      state.currency = el.currencySelect.value;
      save();
      renderGoalInputs();
      renderAll();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
