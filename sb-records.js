/* ============================================================================
 * 아이퍼스트 플레이룸 — 새 스케치북 줄넘기 기록실 모듈 (sb-records.js)
 * 기준: RULES.md 9대 원칙 · 옛 monday-records.js 시트 연동 기능 계승
 *  - 2026년(legacy): 기존 Apps Script 시트 연동 + 로컬 캐시
 *  - 2027년~(annual): /api/spec/fitness (코치 PIN 세션) + 옛 기록은 읽기 전용 병합
 *  - 핵심 파일(server.js, annual-timeline.js, 출석·인증)은 건드리지 않고 기존 API만 재사용
 * ========================================================================== */
(function () {
  "use strict";

  var Core = window.SB_Core;
  if (!Core || !Core.isActive) return;

  var SHEET_API_URL = "https://script.google.com/macros/s/AKfycbwpteq1It2MQ3cZ07YDR1mXUnZP2Vt2MXSxLExriM6ZcwGx7awb85EZ7dy6plqDamB7ow/exec";
  var STORAGE_KEY = "dojang_arcade_jump_records_v1";
  var ROSTER_CACHE_KEY = "dojang_arcade_sheet_students_v1";
  var TOKEN_KEY = "dojo-spec-session";
  /* PIN 토큰 저장 경로는 옛 화면과 통일한다: 옛 화면은 class-tools.js의
     setSpecToken()으로 메모리(classTools.auth.token)와 sessionStorage를 함께 바꾼다.
     스케치북이 sessionStorage만 바꾸면 옛 화면으로 돌아갔을 때 메모리 토큰이 어긋난다. */
  function readSpecToken() {
    try { return window.sessionStorage.getItem(TOKEN_KEY) || ""; } catch (_e) { return ""; }
  }
  function writeSpecToken(token) {
    if (typeof window.setSpecToken === "function") {
      window.setSpecToken(token || "");
      return;
    }
    try {
      if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
      else window.sessionStorage.removeItem(TOKEN_KEY);
    } catch (_e) {}
  }
  var EVENTS = ["이중뛰기", "모아뛰기", "구보뛰기", "번갈아뛰기", "8자마라톤"];
  var DURATIONS = ["30초", "60초", "120초"];

  var serverDate = "";
  function todayStr() {
    if (serverDate) return serverDate;
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  var state = {
    students: [], records: [], selectedGroup: "", selectedStudent: "",
    selectedEvent: EVENTS[0], selectedDuration: DURATIONS[0], selectedDate: todayStr(), count: "",
    filterName: "", bestEvent: EVENTS[0], bestDuration: DURATIONS[0], bestScope: "all",
    mode: "unknown", year: 0, needsLogin: false, syncing: false, saving: false,
    statusText: "출석부 동기화 대기 중"
  };
  var hostEl = null;
  var syncPromise = null;
  var refreshTimer = null;
  var bigPaint = null;

  function mk(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = String(text);
    return el;
  }

  function normalizeRec(item, idx) {
    item = item || {};
    var event = String(item.event || EVENTS[0]).trim();
    var duration = String(item.duration || "").trim();
    var match = event.match(/^(.*?)\s*\((\d+초)\)$/);
    if (match) { event = match[1].trim(); if (!duration) duration = match[2]; }
    return {
      id: item.id || ((item.rowNumber || "local") + "_" + (item.date || "") + "_" + (item.name || "") + "_" + (idx || 0)),
      rowNumber: Number(item.rowNumber || 0) || 0,
      date: String(item.date || todayStr()).slice(0, 10),
      group: String(item.group || "").trim(),
      name: String(item.name || "").trim(),
      category: String(item.category || "줄넘기").trim(),
      event: event,
      duration: duration || DURATIONS[0],
      value: Number(item.value != null ? item.value : (item.count != null ? item.count : 0)) || 0,
      unit: String(item.unit || "회").trim(),
      partner: String(item.partner || "").trim(),
      memo: String(item.memo || "").trim(),
      source: item.source || "legacy",
      editable: item.editable === true,
      year: Number(item.year || 0)
    };
  }

  function loadCache() {
    try {
      var records = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
      if (Array.isArray(records)) state.records = records.filter(function (r) { return r && r.name; }).map(normalizeRec);
    } catch (_e) {}
    try {
      var students = JSON.parse(window.localStorage.getItem(ROSTER_CACHE_KEY) || "[]");
      if (Array.isArray(students)) state.students = students.filter(function (s) { return s && s.name; });
    } catch (_e) {}
  }

  function saveCache() {
    if (state.mode !== "legacy") return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records)); } catch (_e) {}
    try { window.localStorage.setItem(ROSTER_CACHE_KEY, JSON.stringify(state.students)); } catch (_e) {}
  }

  function checkMode() {
    return fetch("/api/spec/status", { cache: "no-store" })
      .then(function (response) {
        return response.json().then(function (status) { return { ok: response.ok, status: status }; });
      })
      .then(function (res) {
        var year = Number(res.status && res.status.year);
        if (!res.ok || !Number.isInteger(year) || year < 2026 || year > 9999) {
          throw new Error("서버 연도를 확인하지 못했어요. 새로고침 후 다시 시도해 주세요.");
        }
        var next = year >= 2027 ? "annual" : "legacy";
        if (state.mode !== next || state.year !== year) {
          state.records = []; state.students = []; state.selectedStudent = ""; state.selectedGroup = "";
          state.mode = next; state.year = year; state.needsLogin = false;
          if (next === "legacy") loadCache();
          else serverDate = "";
        }
        return next;
      });
  }

  function annualRequest(payload) {
    var token = readSpecToken();
    if (!token) {
      state.needsLogin = true; state.records = []; state.students = [];
      return Promise.reject(new Error("코치 PIN으로 기록실을 열어 주세요."));
    }
    var headers = { "X-Spec-Session": token };
    if (payload) headers["Content-Type"] = "application/json";
    return fetch("/api/spec/fitness", {
      method: payload ? "POST" : "GET",
      cache: "no-store",
      headers: headers,
      body: payload ? JSON.stringify(payload) : undefined
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (response.status === 401 || response.status === 403) {
          state.needsLogin = true; state.records = []; state.students = [];
          if (readSpecToken() === token) writeSpecToken("");
        }
        if (!response.ok || !data.ok) throw new Error(data.error || "해당 연도 기록 연결을 확인해 주세요.");
        state.needsLogin = false;
        return data;
      });
    });
  }

  function syncSheetData() {
    if (syncPromise) return syncPromise;
    state.syncing = true;
    state.statusText = "출석부와 기록을 불러오고 있어요…";
    render();
    syncPromise = checkMode().then(function (mode) {
      if (mode === "annual") {
        return annualRequest().then(function (data) {
          if (Number(data.year) !== state.year || !/^\d{4}-\d{2}-\d{2}$/.test(data.date || "")) {
            throw new Error("서버 연도 확인이 필요해요. 다시 새로고침해 주세요.");
          }
          var previousDate = serverDate;
          serverDate = data.date;
          if (!previousDate || state.selectedDate.slice(0, 4) !== String(state.year)) state.selectedDate = serverDate;
          state.students = (data.students || []).map(function (s) {
            return { name: String(s.name || "").trim(), group: String(s.group || "미분류").trim() };
          }).filter(function (s) { return s.name; });
          state.records = (data.records || []).map(normalizeRec).filter(function (r) { return r.name; });
          // 연도 전환 뒤 옛 Apps Script는 읽기 전용 역사 기록으로만 병합한다.
          var unavailable = Array.isArray(data.unavailableYears) ? data.unavailableYears : [];
          var historyWarning = unavailable.length ? " · " + unavailable.join("년, ") + "년 기록에 연결하지 못했어요" : "";
          return fetch(SHEET_API_URL + "?action=all&t=" + Date.now(), { method: "GET" })
            .then(function (response) {
              if (!response.ok) throw new Error("legacy_read");
              return response.json();
            })
            .then(function (old) {
              if (!old.ok || !Array.isArray(old.records)) throw new Error("legacy_read");
              var historical = old.records.filter(function (r) {
                return r && /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || "")) && String(r.date).slice(0, 4) < "2027";
              }).map(function (r, i) {
                var record = normalizeRec(r, i);
                record.id = "legacy:" + record.id;
                record.source = "legacy";
                record.editable = false;
                return record;
              });
              state.records = state.records.concat(historical.filter(function (r) { return r.name; }));
            })
            .catch(function () { historyWarning += " · 기존 체력 기록 연결은 확인이 필요해요"; })
            .then(function () {
              state.statusText = state.year + "년 출석부 연동 완료 · 명단 " + state.students.length + "명 · 기록 " + state.records.length + "건" + historyWarning;
            });
        });
      }
      return fetch(SHEET_API_URL + "?action=all&t=" + Date.now(), { method: "GET" })
        .then(function (response) {
          if (!response.ok) throw new Error("sheet_connection");
          return response.json();
        })
        .then(function (data) {
          if (!data || !data.ok) throw new Error("sheet_response");
          if (Array.isArray(data.students)) {
            state.students = data.students.map(function (s) {
              return { name: String(s.name || "").trim(), raw: String(s.raw || s.name || "").trim(), group: String(s.group || "미분류").trim() };
            }).filter(function (s) { return s.name; });
          }
          if (Array.isArray(data.records)) {
            state.records = data.records.filter(Boolean).map(normalizeRec).filter(function (r) { return r.name; });
          }
          saveCache();
          state.statusText = "출석부 연동 완료 · 명단 " + state.students.length + "명 · 기록 " + state.records.length + "건";
        });
    }).catch(function (error) {
      state.statusText = state.mode === "legacy"
        ? "연결을 확인해 주세요. 저장된 출석부와 기록을 표시하고 있어요."
        : ((error && error.message) || "기록 연결을 확인해 주세요.");
    }).then(function () {
      state.syncing = false;
      syncPromise = null;
      render();
      if (bigPaint) bigPaint();
    });
    return syncPromise;
  }

  function sendAnnualAction(payload, message) {
    if (state.saving) return Promise.resolve();
    state.saving = true;
    state.statusText = "기록을 저장하고 있어요…";
    render();
    return annualRequest(payload).then(function (result) {
      if (result.record) {
        state.records = state.records.filter(function (r) { return r.id !== result.record.id; });
        state.records.push(normalizeRec(result.record));
      } else if (result.deletedId) {
        state.records = state.records.filter(function (r) { return r.id !== result.deletedId; });
      } else {
        throw new Error("저장 결과를 확인하지 못했어요. 새로고침해 주세요.");
      }
      if (payload.action === "add") state.count = "";
      state.statusText = message;
    }).catch(function (error) {
      state.statusText = error.message + " 저장 완료로 처리하지 않았어요. 새로고침으로 반영 여부를 확인해 주세요.";
    }).then(function () {
      state.saving = false;
      render();
      if (bigPaint) bigPaint();
    });
  }

  function allowMutation() {
    if (state.saving || state.syncing) return Promise.resolve(false);
    var previousYear = state.year;
    return checkMode().then(function () {
      if (previousYear !== state.year) {
        return syncSheetData().then(function () { return false; });
      }
      return true;
    }).catch(function (error) {
      state.statusText = error.message;
      render();
      return false;
    });
  }

  function sendSheetAction(payload, pendingMsg, doneMsg) {
    if (state.saving) return;
    state.saving = true;
    state.statusText = pendingMsg;
    render();
    checkMode().then(function (mode) {
      if (mode !== "legacy" || String(payload.date || "").slice(0, 4) >= "2027") throw new Error("annual_only");
      return fetch(SHEET_API_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
    }).then(function () {
      state.statusText = doneMsg;
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(function () { refreshTimer = null; syncSheetData(); }, 1200);
    }).catch(function () {
      state.statusText = state.mode === "legacy"
        ? "전송하지 못했어요. 로컬 기록은 보관되어 있어요. 인터넷 연결을 확인해 주세요."
        : "연도가 전환되었어요. 출석부를 새로고침하고 다시 저장해 주세요.";
    }).then(function () {
      state.saving = false;
      render();
    });
  }

  function sheetPayload(rec, action) {
    var payload = {
      action: action,
      date: rec.date, group: rec.group, name: rec.name, category: rec.category,
      event: rec.event + " (" + rec.duration + ")", value: rec.value, unit: rec.unit
    };
    if (action === "update") payload.rowNumber = rec.rowNumber;
    return payload;
  }

  function canEdit(rec) {
    return state.mode === "legacy" ||
      (state.mode === "annual" && rec.source === "annual" && rec.editable && rec.year === state.year);
  }

  function saveRecord() {
    allowMutation().then(function (ok) {
      if (!ok) return;
      if (!state.selectedStudent) { Core.toast("출석부에서 아이 이름을 선택해 주세요."); return; }
      var count = Number(state.count);
      if (!state.selectedDate || !isFinite(count) || count < 0 || !Number.isInteger(count)) {
        Core.toast("측정일과 0 이상의 올바른 횟수를 입력해 주세요.");
        return;
      }
      var student = state.students.find(function (s) {
        return s.name === state.selectedStudent && (!state.selectedGroup || s.group === state.selectedGroup);
      });
      if (!student) { Core.toast("출석부에서 아이 이름을 다시 선택해 주세요."); return; }
      var rec = normalizeRec({
        id: "local_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
        date: state.selectedDate, group: student.group, name: student.name, category: "줄넘기",
        event: state.selectedEvent, duration: state.selectedDuration, value: count, unit: "회"
      });
      if (state.mode === "annual") {
        var payload = Object.assign({}, rec, { action: "add" });
        sendAnnualAction(payload, rec.name + " 기록을 해당 연도 시트에 저장했어요.");
        return;
      }
      if (rec.date.slice(0, 4) >= "2027") {
        Core.toast("2027년 이후 기록은 해당 연도에 Node 연결로만 저장할 수 있어요.");
        return;
      }
      state.records.push(rec);
      state.count = "";
      saveCache();
      sendSheetAction(sheetPayload(rec, "add"), rec.name + " 기록 저장 중…",
        rec.name + " 기록 저장 요청을 보냈어요. 시트 동기화 후 반영 여부를 확인해 주세요.");
    });
  }

  function requireSheetRow(rec) {
    if (rec.rowNumber) return true;
    Core.toast("아직 시트 행 번호가 동기화되지 않았습니다. [출석부 새로고침]을 누른 뒤 다시 시도해 주세요.");
    return false;
  }

  function editRecord(rec) {
    allowMutation().then(function (ok) {
      if (!ok) return;
      if (state.mode === "legacy" && rec.date.slice(0, 4) >= "2027") {
        Core.toast("2027년 이후 측정 기록은 기존 연결에서 변경할 수 없어요.");
        return;
      }
      if (state.mode === "annual" ? !canEdit(rec) : !requireSheetRow(rec)) return;
      var value = window.prompt("[" + rec.name + " · " + rec.event + " (" + rec.duration + ")]\n수정할 횟수를 입력해 주세요:", String(rec.value));
      if (value === null) return;
      var nextValue = Number(value.trim());
      if (!value.trim() || !isFinite(nextValue) || nextValue < 0 || !Number.isInteger(nextValue)) {
        Core.toast("0 이상의 올바른 횟수를 입력해 주세요.");
        return;
      }
      if (state.mode === "annual") {
        sendAnnualAction(Object.assign({}, rec, { value: nextValue, action: "update" }), rec.name + " 기록을 수정했어요.");
        return;
      }
      rec.value = nextValue;
      saveCache();
      sendSheetAction(sheetPayload(rec, "update"), rec.name + " 기록 수정 중…",
        rec.name + " 기록 수정 요청을 보냈어요. 시트 동기화 후 반영 여부를 확인해 주세요.");
    });
  }

  function removeRecord(rec) {
    allowMutation().then(function (ok) {
      if (!ok) return;
      if (state.mode === "legacy" && rec.date.slice(0, 4) >= "2027") {
        Core.toast("2027년 이후 측정 기록은 기존 연결에서 변경할 수 없어요.");
        return;
      }
      if (state.mode === "annual" ? !canEdit(rec) : !requireSheetRow(rec)) return;
      if (!window.confirm("[" + rec.name + " · " + rec.date + " · " + rec.event + " " + rec.value + rec.unit + "]\n이 기록을 스프레드시트에서 정말 삭제할까요?")) return;
      if (state.mode === "annual") {
        sendAnnualAction({ action: "delete", id: rec.id, date: rec.date }, rec.name + " 기록을 삭제했어요.");
        return;
      }
      state.records = state.records.filter(function (r) { return r.id !== rec.id; });
      saveCache();
      sendSheetAction({ action: "delete", rowNumber: rec.rowNumber }, rec.name + " 기록 삭제 중…",
        rec.name + " 기록 삭제 요청을 보냈어요. 시트 동기화 후 반영 여부를 확인해 주세요.");
    });
  }

  function getFilteredRecords() {
    var query = state.filterName.trim().toLowerCase();
    return state.records.filter(function (r) {
      return (!query || (r.name + " " + r.group).toLowerCase().indexOf(query) !== -1) &&
        (!state.bestEvent || r.event === state.bestEvent) &&
        (!state.bestDuration || r.duration === state.bestDuration) &&
        (state.bestScope !== "today" || r.date === todayStr());
    });
  }

  function getBestList(records) {
    var best = new Map();
    records.forEach(function (rec) {
      var key = rec.name + "__" + rec.group;
      var previous = best.get(key);
      if (!previous || rec.value > previous.value || (rec.value === previous.value && rec.date > previous.date)) {
        best.set(key, rec);
      }
    });
    return Array.from(best.values()).sort(function (a, b) {
      return b.value - a.value || a.name.localeCompare(b.name, "ko");
    });
  }

  function exportRecords() {
    var rows = [["측정일", "부별", "이름", "분류", "종목", "시간", "횟수", "단위"]].concat(
      getFilteredRecords().map(function (r) {
        return [r.date, r.group, r.name, r.category, r.event, r.duration, r.value, r.unit];
      })
    );
    var csv = rows.map(function (row) {
      return row.map(function (value) {
        return '"' + String(value == null ? "" : value).replace(/^[=+@-]/, "'$&").replace(/"/g, '""') + '"';
      }).join(",");
    }).join("\r\n");
    var url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" }));
    var anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "줄넘기-기록-" + todayStr() + ".csv";
    anchor.click();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* ── 세팅 화면 (기록 입력 + 최고 기록) ─────────────────────────────────── */
  function labeledSelect(labelText, values, selected, onChange, placeholder) {
    var wrap = mk("label", "sbr-field");
    wrap.appendChild(mk("span", "sbr-field-label", labelText));
    var sel = mk("select", "sbr-input");
    if (placeholder != null) {
      var ph = mk("option", "", placeholder);
      ph.value = "";
      sel.appendChild(ph);
    }
    values.forEach(function (v) {
      var opt = mk("option", "", v.label != null ? v.label : v);
      opt.value = v.value != null ? v.value : v;
      if (v.group) opt.dataset.group = v.group;
      sel.appendChild(opt);
    });
    sel.value = selected;
    sel.addEventListener("change", function () { onChange(sel); });
    wrap.appendChild(sel);
    return wrap;
  }

  function render() {
    if (!hostEl || !hostEl.isConnected) return;
    var focused = document.activeElement;
    var focusId = focused && hostEl.contains(focused) ? focused.id : "";
    var caret = focusId && typeof focused.selectionStart === "number" ? focused.selectionStart : null;

    var groups = [];
    state.students.concat(state.records).forEach(function (item) {
      if (item.group && groups.indexOf(item.group) === -1) groups.push(item.group);
    });
    var students = state.students.filter(function (s) {
      return !state.selectedGroup || s.group === state.selectedGroup;
    });
    var records = getFilteredRecords();
    var bestList = getBestList(records);
    var average = records.length
      ? Math.round(records.reduce(function (sum, r) { return sum + r.value; }, 0) / records.length * 10) / 10
      : 0;

    hostEl.innerHTML = "";
    var root = mk("div", "sbr-root");

    // 상태 바
    var statusBar = mk("div", "sbr-statusbar");
    var statusText = mk("div", "sbr-status", state.statusText);
    statusText.setAttribute("role", "status");
    statusText.setAttribute("aria-live", "polite");
    var syncBtn = mk("button", "sb-btn", state.syncing ? "불러오는 중…" : "출석부 새로고침");
    syncBtn.type = "button";
    syncBtn.disabled = state.syncing || state.saving;
    syncBtn.addEventListener("click", function () { Core.audio.click(); syncSheetData(); });
    statusBar.append(statusText, syncBtn);
    root.appendChild(statusBar);

    // 코치 PIN 잠금 (annual 모드)
    if (state.mode === "annual" && state.needsLogin) {
      var pinCard = mk("div", "sb-setting-card sbr-pin-card");
      pinCard.appendChild(mk("h3", "sb-setting-card-title", "🔒 코치 기록실 잠금 해제"));
      var pinRow = mk("div", "sbr-pin-row");
      var pinIn = mk("input", "sbr-input sbr-pin-input");
      pinIn.type = "password";
      pinIn.inputMode = "numeric";
      pinIn.autocomplete = "current-password";
      pinIn.maxLength = 32;
      pinIn.placeholder = "코치 PIN 입력";
      var pinBtn = mk("button", "sb-btn sb-btn-primary", "기록실 열기");
      pinBtn.type = "button";
      pinBtn.disabled = state.syncing;
      function submitPin() {
        var pin = pinIn.value.trim();
        if (!pin) { Core.toast("PIN을 입력해 주세요."); return; }
        pinBtn.disabled = true;
        fetch("/api/spec/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: pin })
        }).then(function (response) {
          return response.json().catch(function () { return {}; }).then(function (data) {
            return { ok: response.ok, data: data };
          });
        }).then(function (res) {
          if (!res.ok || !res.data.token || (res.data.scope && res.data.scope !== "coach")) {
            throw new Error("코치 PIN과 연결 설정을 확인해 주세요.");
          }
          writeSpecToken(res.data.token);
          state.needsLogin = false;
          Core.audio.click();
          syncSheetData();
        }).catch(function (error) {
          state.statusText = error.message;
          render();
        });
      }
      pinBtn.addEventListener("click", submitPin);
      pinIn.addEventListener("keydown", function (ev) { if (ev.key === "Enter") submitPin(); });
      pinRow.append(pinIn, pinBtn);
      pinCard.appendChild(pinRow);
      root.appendChild(pinCard);
    }

    var layout = mk("div", "sbr-layout");

    // 기록 입력 카드
    var entry = mk("div", "sb-setting-card sbr-entry");
    var entryHead = mk("div", "sb-setting-card-head");
    entryHead.appendChild(mk("h3", "sb-setting-card-title", "기록 입력"));
    entryHead.appendChild(mk("span", "sbr-head-note", "출석부 명단 연동"));
    entry.appendChild(entryHead);

    var fields = mk("div", "sbr-fields");
    fields.appendChild(labeledSelect("부별 선택", groups, state.selectedGroup, function (sel) {
      state.selectedGroup = sel.value;
      state.selectedStudent = "";
      render();
    }, "전체 부별"));
    fields.appendChild(labeledSelect("아이 이름",
      students.map(function (s) { return { value: s.name, label: s.name, group: s.group }; }),
      state.selectedStudent, function (sel) {
        state.selectedStudent = sel.value;
        var opt = sel.selectedOptions && sel.selectedOptions[0];
        if (!state.selectedGroup && opt && opt.dataset.group) state.selectedGroup = opt.dataset.group;
        render();
      }, "출석부 명단"));

    var dateWrap = mk("label", "sbr-field");
    dateWrap.appendChild(mk("span", "sbr-field-label", "측정일"));
    var dateIn = mk("input", "sbr-input");
    dateIn.type = "date";
    dateIn.value = state.selectedDate;
    dateIn.addEventListener("change", function () { state.selectedDate = dateIn.value; });
    dateWrap.appendChild(dateIn);
    fields.appendChild(dateWrap);

    /* 입력 종목·시간과 순위 필터는 따로 둔다 (입력 변경이 순위 화면을 바꾸지 않음) */
    fields.appendChild(labeledSelect("줄넘기 종목", EVENTS, state.selectedEvent, function (sel) {
      state.selectedEvent = sel.value;
      render();
    }));
    fields.appendChild(labeledSelect("측정 시간", DURATIONS, state.selectedDuration, function (sel) {
      state.selectedDuration = sel.value;
      render();
    }));

    var countWrap = mk("label", "sbr-field");
    countWrap.appendChild(mk("span", "sbr-field-label", "성공 횟수 (회)"));
    var countIn = mk("input", "sbr-input sbr-count-input");
    countIn.id = "sbrCountInp";
    countIn.type = "number";
    countIn.inputMode = "numeric";
    countIn.min = "0";
    countIn.step = "1";
    countIn.placeholder = "0";
    countIn.value = state.count;
    countIn.addEventListener("input", function () { state.count = countIn.value; });
    countIn.addEventListener("keydown", function (ev) { if (ev.key === "Enter") saveRecord(); });
    countWrap.appendChild(countIn);
    fields.appendChild(countWrap);
    entry.appendChild(fields);

    var saveBtn = mk("button", "sb-btn sb-btn-primary sbr-save-btn",
      state.saving ? "저장 요청 중…" : "기록 저장하기");
    saveBtn.type = "button";
    saveBtn.disabled = state.saving || state.syncing || state.mode === "unknown" || state.needsLogin ||
      (state.mode === "annual" && !state.students.length);
    saveBtn.addEventListener("click", function () { Core.audio.click(); saveRecord(); });
    entry.appendChild(saveBtn);
    entry.appendChild(mk("p", "sbr-help", "출석부에서 아이를 선택하면 스프레드시트에 저장해요. 큰화면 전환을 누르면 최고 기록을 크게 보여 줘요."));
    layout.appendChild(entry);

    // 요약 + 순위 카드
    var right = mk("div", "sbr-right");
    var summary = mk("div", "sbr-summary");
    [["기록 수", records.length + "건"], ["참여 인원", bestList.length + "명"],
     ["최고 기록", (bestList[0] ? bestList[0].value : 0) + "회"], ["평균 기록", average + "회"]
    ].forEach(function (pair) {
      var cell = mk("div", "sbr-summary-cell");
      cell.append(mk("span", "sbr-summary-label", pair[0]), mk("strong", "sbr-summary-value", pair[1]));
      summary.appendChild(cell);
    });
    right.appendChild(summary);

    var rankCard = mk("div", "sb-setting-card sbr-rank-card");
    var rankHead = mk("div", "sb-setting-card-head");
    rankHead.appendChild(mk("h3", "sb-setting-card-title", "우리의 최고 기록"));
    var exportBtn = mk("button", "sb-btn sb-btn-ghost", "CSV 내보내기");
    exportBtn.type = "button";
    exportBtn.style.height = "38px";
    exportBtn.disabled = !records.length;
    exportBtn.addEventListener("click", function () { Core.audio.click(); exportRecords(); });
    rankHead.appendChild(exportBtn);
    rankCard.appendChild(rankHead);

    var filters = mk("div", "sbr-filters");
    filters.appendChild(labeledSelect("종목", EVENTS, state.bestEvent, function (sel) {
      state.bestEvent = sel.value; render();
    }));
    filters.appendChild(labeledSelect("측정 시간", DURATIONS, state.bestDuration, function (sel) {
      state.bestDuration = sel.value; render();
    }));
    filters.appendChild(labeledSelect("기간",
      [{ value: "all", label: "전체 기간" }, { value: "today", label: "오늘 기록" }],
      state.bestScope, function (sel) { state.bestScope = sel.value; render(); }));
    var searchWrap = mk("label", "sbr-field sbr-search-field");
    searchWrap.appendChild(mk("span", "sbr-field-label", "이름·부별 검색"));
    var searchIn = mk("input", "sbr-input");
    searchIn.id = "sbrFilterInp";
    searchIn.type = "search";
    searchIn.placeholder = "아이 이름 또는 부별 검색";
    searchIn.value = state.filterName;
    searchIn.addEventListener("input", function () { state.filterName = searchIn.value; render(); });
    searchWrap.appendChild(searchIn);
    filters.appendChild(searchWrap);
    rankCard.appendChild(filters);

    var list = mk("div", "sbr-rank-list");
    if (!bestList.length) {
      var empty = mk("div", "sbr-empty");
      empty.append(mk("strong", "", "아직 이 조건의 기록이 없어요."),
        mk("span", "", "왼쪽에서 첫 도전을 남겨 주세요."));
      list.appendChild(empty);
    } else {
      bestList.slice(0, 30).forEach(function (item, index) {
        var row = mk("div", "sbr-rank-row" + (index < 3 ? " is-top" + (index + 1) : ""));
        row.appendChild(mk("span", "sbr-rank-place", (index + 1) + "위"));
        var person = mk("div", "sbr-rank-person");
        person.append(mk("strong", "", item.name),
          mk("span", "", item.group + " · " + item.date));
        row.appendChild(person);
        row.appendChild(mk("span", "sbr-rank-score", item.value + item.unit));
        var actions = mk("div", "sbr-rank-actions");
        var editBtn = mk("button", "sb-btn sb-btn-ghost sbr-mini-btn", "수정");
        editBtn.type = "button";
        editBtn.disabled = state.saving || state.syncing || !canEdit(item);
        editBtn.setAttribute("aria-label", item.name + " 기록 수정");
        editBtn.addEventListener("click", function () { Core.audio.click(); editRecord(item); });
        var delBtn = mk("button", "sb-btn sb-btn-ghost sbr-mini-btn", "삭제");
        delBtn.type = "button";
        delBtn.disabled = state.saving || state.syncing || !canEdit(item);
        delBtn.setAttribute("aria-label", item.name + " 기록 삭제");
        delBtn.addEventListener("click", function () { Core.audio.click(); removeRecord(item); });
        actions.append(editBtn, delBtn);
        row.appendChild(actions);
        list.appendChild(row);
      });
    }
    rankCard.appendChild(list);
    rankCard.appendChild(mk("p", "sbr-help", "아이별 최고 기록을 표시해요. 같은 기록이면 최근 측정일을 보여 줘요."));
    right.appendChild(rankCard);
    layout.appendChild(right);
    root.appendChild(layout);
    hostEl.appendChild(root);

    if (focusId) {
      var again = hostEl.querySelector("#" + focusId);
      if (again) {
        again.focus();
        if (caret != null && again.setSelectionRange) {
          try { again.setSelectionRange(caret, caret); } catch (_e) {}
        }
      }
    }
  }

  /* ── 큰화면 (최고 기록 크게) ───────────────────────────────────────────── */
  function mountBig(onExit) {
    var big = Core.openBigScreen({
      hasHud: true,
      isRunning: function () { return false; },
      onExit: onExit,
      onCleanup: function () { bigPaint = null; }
    });

    var hudPill = mk("div", "sb-big-hud-pill", "");
    big.hud.appendChild(hudPill);

    var wrap = mk("div", "sbr-big-wrap");
    var title = mk("div", "sbr-big-title", "줄넘기 최고 기록");
    var listEl = mk("div", "sbr-big-list");
    wrap.append(title, listEl);
    big.stage.appendChild(wrap);

    var eventBtn = mk("button", "sb-btn sb-btn-primary", "");
    eventBtn.type = "button";
    var durBtn = mk("button", "sb-btn", "");
    durBtn.type = "button";
    var scopeBtn = mk("button", "sb-btn", "");
    scopeBtn.type = "button";
    var syncBtn = mk("button", "sb-btn", "새로고침");
    syncBtn.type = "button";
    big.foot.append(eventBtn, durBtn, scopeBtn, syncBtn);

    function paint() {
      var records = getFilteredRecords();
      var bestList = getBestList(records);
      hudPill.textContent = state.bestEvent + " · " + state.bestDuration +
        (state.bestScope === "today" ? " · 오늘" : " · 전체 기간");
      eventBtn.textContent = "종목: " + state.bestEvent;
      durBtn.textContent = "시간: " + state.bestDuration;
      scopeBtn.textContent = state.bestScope === "today" ? "오늘 기록" : "전체 기간";
      listEl.innerHTML = "";
      window.requestAnimationFrame(function () {
        Core.fitTextInBox(title, wrap, { min: 36, max: 72, singleLine: true, padX: 0.9, padY: 0.14 });
      });
      var shown = bestList.slice(0, 10);
      listEl.className = "sbr-big-list" + (shown.length > 6 ? " is-dense" : "");
      listEl.style.gridTemplateRows = "repeat(" + Math.max(1, shown.length) + ", minmax(0, 1fr))";
      if (!bestList.length) {
        listEl.appendChild(mk("div", "sbr-big-empty", "아직 기록이 없어요"));
        return;
      }
      shown.forEach(function (item, index) {
        var row = mk("div", "sbr-big-row" + (index < 3 ? " is-top" + (index + 1) : ""));
        row.append(
          mk("span", "sbr-big-place", (index + 1) + "위"),
          mk("span", "sbr-big-name", item.name),
          mk("span", "sbr-big-meta", item.group + " · " + item.date),
          mk("span", "sbr-big-score", item.value + item.unit)
        );
        listEl.appendChild(row);
      });
    }
    bigPaint = paint;

    eventBtn.addEventListener("click", function () {
      Core.audio.click();
      state.bestEvent = EVENTS[(EVENTS.indexOf(state.bestEvent) + 1) % EVENTS.length];
      paint();
      render();
    });
    durBtn.addEventListener("click", function () {
      Core.audio.click();
      state.bestDuration = DURATIONS[(DURATIONS.indexOf(state.bestDuration) + 1) % DURATIONS.length];
      paint();
      render();
    });
    scopeBtn.addEventListener("click", function () {
      Core.audio.click();
      state.bestScope = state.bestScope === "today" ? "all" : "today";
      paint();
      render();
    });
    syncBtn.addEventListener("click", function () { Core.audio.click(); syncSheetData(); });

    paint();
    if (state.mode === "unknown") syncSheetData();
  }



  /* ==========================================================================
   * 스펙쌓기 (새 스케치북 ?new=1) — spec-records.js 및 기존 서버 API 계승
   *  - GET    /api/spec/status
   *  - POST   /api/spec/auth
   *  - GET    /api/spec/roster
   *  - GET    /api/spec/records
   *  - POST   /api/spec/records/batch
   *  - PUT    /api/spec/records/:id
   *  - DELETE /api/spec/records/:id
   * ========================================================================== */
  var SPEC_RANK_MIN_KEY = "dojo-spec-ranking-min-stickers-v2";
  var SPEC_KINDS = ["심사", "행사", "기타", "스펙"]; /* 서버 normalizeRecord 허용 분류와 일치 */
  var specState = {
    names: [],
    records: [],
    loading: false,
    saving: false,
    configured: true,
    year: 0,
    unavailableYears: [],
    needsLogin: false,
    loginError: "",
    statusText: "동기화 대기 중",
    statusError: false,
    filterName: "",
    filterKind: "",
    rosterQuery: "",
    viewMode: "ranking", // "ranking" | "detail"
    rankMin: (function () {
      try {
        var v = Number(window.localStorage.getItem(SPEC_RANK_MIN_KEY));
        return Number.isInteger(v) && v >= 1 && v <= 100 ? v : 1;
      } catch (_e) { return 1; }
    })(),
    editing: null,
    selectedNames: {},
    draft: { date: todayStr().slice(0, 7) + "-01", kind: "심사", title: "", result: "" },
    bigKind: "",
    bigPaint: null
  };
  var specHostEl = null;

  function specSaveRankMin(v) {
    var n = Number(v);
    if (!Number.isInteger(n) || n < 1) n = 1;
    if (n > 100) n = 100;
    specState.rankMin = n;
    try { window.localStorage.setItem(SPEC_RANK_MIN_KEY, String(n)); } catch (_e) {}
  }

  function specRequest(path, options) {
    options = options || {};
    var token = readSpecToken();
    var headers = {};
    if (options.body) headers["Content-Type"] = "application/json";
    if (token) headers["X-Spec-Session"] = token;
    if (options.headers) {
      Object.keys(options.headers).forEach(function (k) { headers[k] = options.headers[k]; });
    }
    return fetch(path, {
      method: options.method || "GET",
      headers: headers,
      body: options.body
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (payload) {
        if (!res.ok) {
          var err = new Error(payload.error || "요청을 처리하지 못했어요.");
          err.status = res.status;
          err.payload = payload;
          throw err;
        }
        return payload;
      });
    });
  }

  function specClearSession() {
    writeSpecToken("");
    specState.needsLogin = true;
    specState.records = [];
    specState.names = [];
    specState.editing = null;
    specState.selectedNames = {};
  }

  function specParticipation(kindFilter, nameFilter, minStickers) {
    var map = {};
    var kFilter = kindFilter != null ? kindFilter : specState.filterKind;
    var nFilter = (nameFilter != null ? nameFilter : specState.filterName).trim().toLowerCase();
    var minVal = minStickers != null ? minStickers : specState.rankMin;

    specState.records.forEach(function (r) {
      if (!r || !r.studentName) return;
      if (kFilter && r.kind !== kFilter) return;
      if (nFilter && String(r.studentName).toLowerCase().indexOf(nFilter) === -1) return;
      if (!map[r.studentName]) {
        map[r.studentName] = { name: r.studentName, count: 0, records: [], latestDate: "" };
      }
      map[r.studentName].count += 1;
      map[r.studentName].records.push(r);
      if (!map[r.studentName].latestDate || String(r.date) > map[r.studentName].latestDate) {
        map[r.studentName].latestDate = String(r.date || "");
      }
    });

    var list = Object.keys(map).map(function (k) { return map[k]; }).filter(function (item) {
      return item.count >= minVal;
    });

    list.sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name, "ko");
    });

    // Assign standard competition rank (1, 1, 3...)
    var lastCount = -1;
    var lastRank = 0;
    list.forEach(function (item, idx) {
      if (item.count !== lastCount) {
        lastRank = idx + 1;
        lastCount = item.count;
      }
      item.rank = lastRank;
    });

    return list;
  }

  function specLoadData() {
    specState.loading = true;
    specState.statusText = "서버 동기화 중...";
    specState.statusError = false;
    specRender();
    if (typeof specState.bigPaint === "function") specState.bigPaint();

    return specRequest("/api/spec/status").then(function (status) {
      specState.configured = status.configured !== false;
      specState.year = Number(status.year || 0);
      specState.unavailableYears = Array.isArray(status.unavailableYears) ? status.unavailableYears : [];
      if (!specState.configured) {
        specState.loading = false;
        specState.statusText = "시트 연동 설정이 필요합니다 (SPEC_SETUP.md)";
        specState.statusError = true;
        specRender();
        return;
      }
      if (!readSpecToken()) {
        specState.loading = false;
        specState.needsLogin = true;
        specState.statusText = "코치 PIN 잠금을 풀어 주세요";
        specRender();
        return;
      }
      return Promise.all([
        specRequest("/api/spec/roster").catch(function (err) {
          if (err && err.status === 401) throw err;
          return { names: [] };
        }),
        specRequest("/api/spec/records")
      ]).then(function (results) {
        var rosterRes = results[0] || {};
        var recRes = results[1] || {};
        specState.names = Array.isArray(rosterRes.names) ? rosterRes.names.filter(Boolean) : [];
        specState.records = Array.isArray(recRes.records) ? recRes.records : [];
        specState.needsLogin = false;
        specState.loginError = "";
        specState.loading = false;
        specState.statusText = (specState.year ? specState.year + "년 · " : "") + "기록 " + specState.records.length + "건 · 명단 " + specState.names.length + "명";
        specState.statusError = false;
        specRender();
        if (typeof specState.bigPaint === "function") specState.bigPaint();
      });
    }).catch(function (err) {
      specState.loading = false;
      if (err && err.status === 401) {
        specClearSession();
        specState.loginError = "세션이 만료되었습니다. PIN을 다시 입력해 주세요.";
        specState.statusText = "PIN 재입력 필요";
      } else {
        specState.statusText = (err && err.message) || "데이터를 불러오지 못했습니다.";
        specState.statusError = true;
      }
      specRender();
      if (typeof specState.bigPaint === "function") specState.bigPaint();
    });
  }

  function specDoLogin(pin) {
    if (!pin) {
      specState.loginError = "코치 PIN 번호를 입력해 주세요.";
      specRender();
      return;
    }
    specState.loading = true;
    specState.loginError = "";
    specRender();
    specRequest("/api/spec/auth", {
      method: "POST",
      body: JSON.stringify({ pin: pin })
    }).then(function (res) {
      writeSpecToken(res.token || "");
      specState.needsLogin = false;
      specState.loginError = "";
      specLoadData();
    }).catch(function (err) {
      specState.loading = false;
      specState.loginError = (err && err.message) || "PIN이 일치하지 않습니다.";
      specRender();
    });
  }

  function specSubmitForm() {
    var d = specState.draft;
    var title = String(d.title || "").trim();
    var date = String(d.date || "").trim();
    var kind = SPEC_KINDS.indexOf(d.kind) >= 0 ? d.kind : "심사";
    var result = String(d.result || "").trim();

    if (!date) {
      specState.statusText = "날짜를 입력해 주세요.";
      specState.statusError = true;
      specRender();
      return;
    }
    if (!title) {
      specState.statusText = "행사/심사 제목을 입력해 주세요.";
      specState.statusError = true;
      specRender();
      return;
    }

    specState.saving = true;
    specRender();

    if (specState.editing) {
      var editId = specState.editing.id;
      var editName = specState.editing.studentName;
      specRequest("/api/spec/records/" + encodeURIComponent(editId), {
        method: "PUT",
        body: JSON.stringify({ date: date, studentName: editName, memo: specState.editing.memo || "", kind: kind, title: title, result: result })
      }).then(function () {
        specState.saving = false;
        specState.editing = null;
        specState.draft = { date: date, kind: kind, title: "", result: "" };
        specState.statusText = editName + " 기록이 수정되었습니다.";
        specState.statusError = false;
        specLoadData();
      }).catch(function (err) {
        specState.saving = false;
        specState.statusText = (err && err.message) || "수정에 실패했습니다.";
        specState.statusError = true;
        specRender();
      });
      return;
    }

    var selected = Object.keys(specState.selectedNames).filter(function (k) { return specState.selectedNames[k]; });
    if (!selected.length) {
      specState.saving = false;
      specState.statusText = "등록할 학생을 1명 이상 선택해 주세요.";
      specState.statusError = true;
      specRender();
      return;
    }

    /* 서버 batch 형식: {batchId, year, records:[{studentName,date,kind,title,result}]}
       batchId는 재시도해도 중복 등록되지 않게 같은 내용이면 유지한다(옛 화면 계승). */
    if (!specState.batchId) {
      specState.batchId = (window.crypto && typeof window.crypto.randomUUID === "function")
        ? window.crypto.randomUUID()
        : "batch_" + Date.now() + "_" + Math.random().toString(36).slice(2);
    }
    specRequest("/api/spec/records/batch", {
      method: "POST",
      body: JSON.stringify({
        batchId: specState.batchId,
        year: specState.year || undefined,
        records: selected.map(function (studentName) {
          return { studentName: studentName, date: date, kind: kind, title: title, result: result };
        })
      })
    }).then(function (res) {
      specState.saving = false;
      specState.batchId = "";
      specState.selectedNames = {};
      specState.draft = { date: date, kind: kind, title: "", result: "" };
      var saved = (res && Array.isArray(res.records)) ? res.records : [];
      var count = saved.length || selected.length;
      specState.statusText = count + "명의 스펙 기록을 등록했습니다.";
      specState.statusError = false;
      specLoadData();
    }).catch(function (err) {
      specState.saving = false;
      specState.statusText = (err && err.message) || "일괄 등록에 실패했습니다.";
      specState.statusError = true;
      specRender();
    });
  }

  function specDeleteRecord(rec) {
    if (!rec || !rec.id) return;
    specState.saving = true;
    specRender();
    specRequest("/api/spec/records/" + encodeURIComponent(rec.id), {
      method: "DELETE"
    }).then(function () {
      specState.saving = false;
      specState.statusText = rec.studentName + " · " + rec.title + " 기록이 삭제되었습니다.";
      specState.statusError = false;
      specLoadData();
    }).catch(function (err) {
      specState.saving = false;
      specState.statusText = (err && err.message) || "삭제에 실패했습니다.";
      specState.statusError = true;
      specRender();
    });
  }

  function specRender() {
    if (!specHostEl || !specHostEl.isConnected) return;
    specHostEl.innerHTML = "";

    var wrap = mk("div", "sbs-wrap");

    // 1. Not configured
    if (!specState.configured) {
      var setupCard = mk("div", "sbs-center-card");
      setupCard.append(
        mk("div", "sbs-center-icon", "🏆"),
        mk("div", "sbs-center-title", "스펙쌓기 시트 설정이 필요합니다"),
        mk("div", "sbs-center-desc", "서버 환경 변수 및 SPEC_SETUP.md 설정을 완료한 뒤 다시 열어 주세요.")
      );
      wrap.appendChild(setupCard);
      specHostEl.appendChild(wrap);
      return;
    }

    // 2. PIN Login
    if (specState.needsLogin || !readSpecToken()) {
      var loginCard = mk("div", "sbs-center-card");
      var pinInput = document.createElement("input");
      pinInput.type = "password";
      pinInput.inputMode = "numeric";
      pinInput.className = "sbs-input sbs-pin-input";
      pinInput.placeholder = "코치 PIN 번호";
      pinInput.autocomplete = "off";

      var loginBtn = mk("button", "sb-btn sbs-btn-primary sbs-pin-btn", specState.loading ? "확인 중..." : "스펙쌓기 열기");
      loginBtn.type = "button";
      loginBtn.disabled = specState.loading;

      var errEl = mk("div", "sbs-error-msg", specState.loginError || "");

      function tryLogin() {
        Core.audio.click();
        specDoLogin(pinInput.value.trim());
      }
      loginBtn.addEventListener("click", tryLogin);
      pinInput.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") tryLogin();
      });

      loginCard.append(
        mk("div", "sbs-center-icon", "🔒"),
        mk("div", "sbs-center-title", "스펙쌓기 코치 인증"),
        mk("div", "sbs-center-desc", "코치 PIN 번호를 입력하면 행사·심사 순위표와 기록 관리가 열립니다."),
        pinInput,
        loginBtn,
        errEl
      );
      wrap.appendChild(loginCard);
      specHostEl.appendChild(wrap);
      return;
    }

    // 3. Logged in — Top status strip + 2-column grid
    var bar = mk("div", "sbs-topbar");
    var statusBadge = mk("div", "sbs-status" + (specState.statusError ? " is-error" : ""), specState.statusText);
    var barBtns = mk("div", "sbs-topbar-actions");

    var syncBtn = mk("button", "sb-btn sbs-chip-btn", specState.loading ? "동기화 중..." : "🔄 새로고침");
    syncBtn.type = "button";
    syncBtn.disabled = specState.loading;
    syncBtn.addEventListener("click", function () {
      Core.audio.click();
      specLoadData();
    });

    var lockBtn = mk("button", "sb-btn sbs-chip-btn sbs-lock-btn", "🔒 잠그기");
    lockBtn.type = "button";
    lockBtn.addEventListener("click", function () {
      Core.audio.click();
      specClearSession();
      specState.statusText = "잠금되었습니다";
      specRender();
    });

    barBtns.append(syncBtn, lockBtn);
    bar.append(statusBadge, barBtns);
    wrap.appendChild(bar);

    var grid = mk("div", "sbs-grid");

    // Left column: Entry / Batch form
    var left = mk("section", "sbs-panel sbs-panel-left");
    var leftTitle = mk("div", "sbs-panel-title", specState.editing ? "✏️ 기록 수정 (" + specState.editing.studentName + ")" : "➕ 스펙 일괄 등록");
    left.appendChild(leftTitle);

    var formRow1 = mk("div", "sbs-form-row");
    var dateInput = document.createElement("input");
    dateInput.type = "date";
    dateInput.className = "sbs-input";
    dateInput.value = specState.draft.date || todayStr();
    dateInput.addEventListener("change", function () { specState.draft.date = dateInput.value; });

    var kindRow = mk("div", "sbs-kind-row");
    SPEC_KINDS.forEach(function (k) {
      var kb = mk("button", "sbs-preset-btn" + (specState.draft.kind === k ? " is-active" : ""), k);
      kb.type = "button";
      kb.addEventListener("click", function () {
        Core.audio.click();
        specState.draft.kind = k;
        specRender();
      });
      kindRow.appendChild(kb);
    });
    formRow1.append(dateInput, kindRow);

    var titleInput = document.createElement("input");
    titleInput.type = "text";
    titleInput.className = "sbs-input";
    titleInput.placeholder = "행사·심사 이름 (예: 제1회 품새 대회)";
    titleInput.value = specState.draft.title || "";
    titleInput.addEventListener("input", function () { specState.draft.title = titleInput.value; });

    var resultInput = document.createElement("input");
    resultInput.type = "text";
    resultInput.className = "sbs-input";
    resultInput.placeholder = "결과/비고 (예: 금메달, 합격, 참가)";
    resultInput.value = specState.draft.result || "";
    resultInput.addEventListener("input", function () { specState.draft.result = resultInput.value; });

    left.append(formRow1, titleInput, resultInput);

    if (!specState.editing) {
      var rosterHead = mk("div", "sbs-roster-head");
      var rosterQuery = document.createElement("input");
      rosterQuery.type = "text";
      rosterQuery.className = "sbs-input sbs-roster-search";
      rosterQuery.placeholder = "이름 검색...";
      rosterQuery.value = specState.rosterQuery;

      var selAllBtn = mk("button", "sbs-chip-btn", "전체 선택");
      selAllBtn.type = "button";
      var clrSelBtn = mk("button", "sbs-chip-btn", "해제");
      clrSelBtn.type = "button";

      var rosterBox = mk("div", "sbs-roster-grid");
      function drawRosterChips() {
        rosterBox.innerHTML = "";
        var q = specState.rosterQuery.trim().toLowerCase();
        var filtered = specState.names.filter(function (nm) {
          return !q || nm.toLowerCase().indexOf(q) >= 0;
        });
        if (!filtered.length) {
          rosterBox.appendChild(mk("div", "sbs-empty-small", "명단이 비어 있습니다"));
          return;
        }
        filtered.forEach(function (nm) {
          var active = !!specState.selectedNames[nm];
          var chip = mk("button", "sbs-name-chip" + (active ? " is-active" : ""), nm);
          chip.type = "button";
          chip.addEventListener("click", function () {
            Core.audio.click();
            if (specState.selectedNames[nm]) delete specState.selectedNames[nm];
            else specState.selectedNames[nm] = true;
            drawRosterChips();
            updateSubmitText();
          });
          rosterBox.appendChild(chip);
        });
      }

      rosterQuery.addEventListener("input", function () {
        specState.rosterQuery = rosterQuery.value;
        drawRosterChips();
      });
      selAllBtn.addEventListener("click", function () {
        Core.audio.click();
        var q = specState.rosterQuery.trim().toLowerCase();
        specState.names.forEach(function (nm) {
          if (!q || nm.toLowerCase().indexOf(q) >= 0) specState.selectedNames[nm] = true;
        });
        drawRosterChips();
        updateSubmitText();
      });
      clrSelBtn.addEventListener("click", function () {
        Core.audio.click();
        specState.selectedNames = {};
        drawRosterChips();
        updateSubmitText();
      });

      rosterHead.append(rosterQuery, selAllBtn, clrSelBtn);
      left.append(rosterHead, rosterBox);
      drawRosterChips();
    }

    var submitRow = mk("div", "sbs-submit-row");
    var submitBtn = mk("button", "sb-btn sbs-btn-primary sbs-submit-btn", "");
    submitBtn.type = "button";
    submitBtn.disabled = specState.saving;
    function updateSubmitText() {
      if (specState.saving) {
        submitBtn.textContent = "저장 중...";
        return;
      }
      if (specState.editing) {
        submitBtn.textContent = "수정 저장";
      } else {
        var n = Object.keys(specState.selectedNames).filter(function (k) { return specState.selectedNames[k]; }).length;
        submitBtn.textContent = n > 0 ? n + "명 일괄 등록" : "학생 선택 후 등록";
      }
    }
    updateSubmitText();
    submitBtn.addEventListener("click", function () {
      Core.audio.click();
      specSubmitForm();
    });
    submitRow.appendChild(submitBtn);

    if (specState.editing) {
      var cancelBtn = mk("button", "sb-btn sbs-chip-btn", "취소");
      cancelBtn.type = "button";
      cancelBtn.addEventListener("click", function () {
        Core.audio.click();
        specState.editing = null;
        specState.draft = { date: todayStr().slice(0, 7) + "-01", kind: "심사", title: "", result: "" };
        specRender();
      });
      submitRow.appendChild(cancelBtn);
    }
    left.appendChild(submitRow);

    // Right column: Ranking / Detail view
    var right = mk("section", "sbs-panel sbs-panel-right");
    var rightHead = mk("div", "sbs-right-head");
    var modeTabs = mk("div", "sbs-mode-tabs");
    var rankTab = mk("button", "sbs-preset-btn" + (specState.viewMode === "ranking" ? " is-active" : ""), "🏆 순위표");
    rankTab.type = "button";
    rankTab.addEventListener("click", function () {
      Core.audio.click();
      specState.viewMode = "ranking";
      specRender();
    });
    var detailTab = mk("button", "sbs-preset-btn" + (specState.viewMode === "detail" ? " is-active" : ""), "📄 상세 기록");
    detailTab.type = "button";
    detailTab.addEventListener("click", function () {
      Core.audio.click();
      specState.viewMode = "detail";
      specRender();
    });
    modeTabs.append(rankTab, detailTab);

    var minWrap = mk("label", "sbs-min-wrap");
    minWrap.appendChild(document.createTextNode("최소 "));
    var minInput = document.createElement("input");
    minInput.type = "number";
    minInput.min = "1";
    minInput.max = "100";
    minInput.className = "sbs-input sbs-min-input";
    minInput.value = String(specState.rankMin);
    minInput.addEventListener("change", function () {
      specSaveRankMin(minInput.value);
      specRender();
    });
    minWrap.appendChild(minInput);
    minWrap.appendChild(document.createTextNode("개 이상"));

    rightHead.append(modeTabs, minWrap);

    var filterBar = mk("div", "sbs-filter-bar");
    var nameFilter = document.createElement("input");
    nameFilter.type = "text";
    nameFilter.className = "sbs-input sbs-filter-input";
    nameFilter.placeholder = "학생 이름 필터...";
    nameFilter.value = specState.filterName;
    nameFilter.addEventListener("input", function () {
      specState.filterName = nameFilter.value;
      drawRightList();
    });

    var kindFilterRow = mk("div", "sbs-kind-filter-row");
    [""].concat(SPEC_KINDS).forEach(function (k) {
      var label = k || "전체";
      var fb = mk("button", "sbs-preset-btn sbs-filter-chip" + (specState.filterKind === k ? " is-active" : ""), label);
      fb.type = "button";
      fb.addEventListener("click", function () {
        Core.audio.click();
        specState.filterKind = k;
        specRender();
      });
      kindFilterRow.appendChild(fb);
    });
    filterBar.append(nameFilter, kindFilterRow);

    var rightList = mk("div", "sbs-right-list");
    function drawRightList() {
      rightList.innerHTML = "";
      if (specState.viewMode === "ranking") {
        var ranked = specParticipation();
        if (!ranked.length) {
          rightList.appendChild(mk("div", "sbs-empty-small", "조건에 맞는 순위 기록이 없습니다."));
          return;
        }
        ranked.slice(0, 60).forEach(function (item) {
          var row = mk("div", "sbs-rank-row" + (item.rank <= 3 ? " is-top" + item.rank : ""));
          row.append(
            mk("span", "sbs-rank-place", item.rank + "위"),
            mk("span", "sbs-rank-name", item.name),
            mk("span", "sbs-rank-date", item.latestDate || ""),
            mk("span", "sbs-rank-count", item.count + "개")
          );
          rightList.appendChild(row);
        });
      } else {
        var kf = specState.filterKind;
        var nf = specState.filterName.trim().toLowerCase();
        var filtered = specState.records.filter(function (r) {
          if (kf && r.kind !== kf) return false;
          if (nf && String(r.studentName || "").toLowerCase().indexOf(nf) === -1) return false;
          return true;
        });
        if (!filtered.length) {
          rightList.appendChild(mk("div", "sbs-empty-small", "표시할 상세 기록이 없습니다."));
          return;
        }
        filtered.slice(0, 80).forEach(function (r) {
          var row = mk("div", "sbs-detail-row");
          var info = mk("div", "sbs-detail-info");
          info.append(
            mk("div", "sbs-detail-main", r.studentName + " · " + r.title),
            mk("div", "sbs-detail-sub", (r.date || "") + " · " + (r.kind || "") + (r.result ? " · " + r.result : ""))
          );
          var actions = mk("div", "sbs-detail-actions");
          if (r.sourceYear) {
            /* 지난 연도 파일 기록은 조회 전용 (옛 화면 규칙) */
            actions.appendChild(mk("span", "sbs-empty-small", r.sourceYear + "년 · 조회 전용"));
            row.append(info, actions);
            rightList.appendChild(row);
            return;
          }
          var editBtn = mk("button", "sbs-chip-btn", "수정");
          editBtn.type = "button";
          editBtn.addEventListener("click", function () {
            Core.audio.click();
            specState.editing = r;
            specState.draft = {
              date: r.date || todayStr(),
              kind: r.kind || "심사",
              title: r.title || "",
              result: r.result || ""
            };
            specRender();
          });
          var delBtn = mk("button", "sbs-chip-btn sbs-del-btn", "삭제");
          delBtn.type = "button";
          delBtn.addEventListener("click", function () {
            Core.audio.click();
            specDeleteRecord(r);
          });
          actions.append(editBtn, delBtn);
          row.append(info, actions);
          rightList.appendChild(row);
        });
      }
    }

    right.append(rightHead, filterBar, rightList);
    drawRightList();

    grid.append(left, right);
    wrap.appendChild(grid);
    specHostEl.appendChild(wrap);
  }

  function specMountBig(onExitToSetting) {
    var big = Core.openBigScreen({
      title: "스펙쌓기 순위표",
      confirmExit: function () { return false; },
      onExit: function () {
        specState.bigPaint = null;
        if (typeof onExitToSetting === "function") onExitToSetting();
      }
    });

    big.stage.innerHTML = "";
    big.controls.innerHTML = "";

    var wrap = mk("div", "sbr-big-wrap");
    var title = mk("div", "sbr-big-title", "");
    var listEl = mk("div", "sbr-big-list");
    wrap.append(title, listEl);
    big.stage.appendChild(wrap);

    var kindBtn = mk("button", "sb-btn sbr-ctrl-btn", "");
    kindBtn.type = "button";
    var minBtn = mk("button", "sb-btn sbr-ctrl-btn", "");
    minBtn.type = "button";
    var syncBtn = mk("button", "sb-btn sbr-ctrl-btn", "🔄 새로고침");
    syncBtn.type = "button";
    big.controls.append(kindBtn, minBtn, syncBtn);

    function paint() {
      var kList = [""].concat(SPEC_KINDS);
      var kLabel = specState.bigKind || "전체";
      title.textContent = "🏆 스펙쌓기 · " + kLabel;
      kindBtn.textContent = "구분: " + kLabel;
      minBtn.textContent = "최소: " + specState.rankMin + "개";
      listEl.innerHTML = "";

      window.requestAnimationFrame(function () {
        Core.fitTextInBox(title, wrap, { min: 36, max: 72, singleLine: true, padX: 0.9, padY: 0.14 });
      });

      if (specState.needsLogin || !readSpecToken()) {
        listEl.appendChild(mk("div", "sbr-big-empty", "설정 화면에서 코치 PIN으로 먼저 로그인해 주세요"));
        return;
      }

      var bestList = specParticipation(specState.bigKind, "", specState.rankMin);
      var shown = bestList.slice(0, 10);
      listEl.className = "sbr-big-list" + (shown.length > 6 ? " is-dense" : "");
      listEl.style.gridTemplateRows = "repeat(" + Math.max(1, shown.length) + ", minmax(0, 1fr))";
      if (!bestList.length) {
        listEl.appendChild(mk("div", "sbr-big-empty", "아직 스펙 기록이 없어요"));
        return;
      }
      shown.forEach(function (item) {
        var row = mk("div", "sbr-big-row" + (item.rank <= 3 ? " is-top" + item.rank : ""));
        row.append(
          mk("span", "sbr-big-place", item.rank + "위"),
          mk("span", "sbr-big-name", item.name),
          mk("span", "sbr-big-meta", item.latestDate || ""),
          mk("span", "sbr-big-score", item.count + "개")
        );
        listEl.appendChild(row);
      });
    }

    specState.bigPaint = paint;

    kindBtn.addEventListener("click", function () {
      Core.audio.click();
      var kList = [""].concat(SPEC_KINDS);
      specState.bigKind = kList[(kList.indexOf(specState.bigKind) + 1) % kList.length];
      paint();
    });
    minBtn.addEventListener("click", function () {
      Core.audio.click();
      var nextMin = specState.rankMin >= 5 ? 1 : specState.rankMin + 1;
      specSaveRankMin(nextMin);
      paint();
      specRender();
    });
    syncBtn.addEventListener("click", function () {
      Core.audio.click();
      specLoadData();
    });

    paint();
    if (!specState.records.length && readSpecToken()) specLoadData();
  }

  Core.registerModule("records", {
    mountSetting: function (host, opts) {
      if (opts && opts.toolId === "spec") {
        specHostEl = host;
        if (typeof opts.setLaunchLabel === "function") opts.setLaunchLabel("큰화면 순위표");
        specRender();
        specLoadData();
        return function () {
          if (specHostEl === host) specHostEl = null;
        };
      }
      hostEl = host;
      if (opts && typeof opts.setLaunchLabel === "function") opts.setLaunchLabel("화면 전환");
      render();
      syncSheetData();
      return function () {
        if (hostEl === host) hostEl = null;
        window.clearTimeout(refreshTimer);
        refreshTimer = null;
      };
    },
    mountBig: function (opts) {
      if (opts && opts.toolId === "spec") {
        specMountBig(opts.onExitToSetting);
        return;
      }
      mountBig(opts.onExitToSetting);
    }
  });
})();
