// Backend API base URL (leave empty to demo with built-in sample data).
const API_BASE = "https://ldu7movtl2.execute-api.ap-southeast-2.amazonaws.com";

const SAMPLE_RESPONSE = Object.freeze({
  train: "12393",
  train_name: "Sampoorna Kranti Express",
  verdict: "tight",
  delay_range_min: 40,
  delay_range_max: 75,
  confidence: "Medium",
  buffer_minutes: 45,
  buffer_remaining_min: -30,
  buffer_remaining_max: 5,
  delhi_visibility_m: 800,
  fog_label: "Dense fog",
  alternate: "Next departure from New Delhi after 14:00 gives you a 2h+ buffer.",
  seeded_replay: false,
});

const VERDICT_CONFIG = Object.freeze({
  safe: {
    label: "Safe",
    icon: "✓",
    className: "verdict-safe",
    stateClass: "state-safe",
    phIcon: "ph ph-check-circle",
  },
  tight: {
    label: "Tight",
    icon: "!",
    className: "verdict-tight",
    stateClass: "state-tight",
    phIcon: "ph ph-warning",
  },
  miss: {
    label: "Likely to miss",
    icon: "✕",
    className: "verdict-miss",
    stateClass: "state-missed",
    phIcon: "ph ph-x-circle",
  },
});

const REQUEST_TIMEOUT_MS = 8000;

const TRAIN_NAMES = Object.freeze({
  "12393": "Sampoorna Kranti Express",
  "12303": "Poorva Express",
});

class ApiNotRunningError extends Error {
  constructor(message) {
    super(message);
    this.name = "ApiNotRunningError";
  }
}

let lastSubmittedParams = null;
let lastCompletedKey = null;

const elements = {
  form: document.getElementById("connection-form"),
  trainInput: document.getElementById("train-input"),
  dateInput: document.getElementById("date-input"),
  bufferInput: document.getElementById("buffer-input"),
  trainError: document.getElementById("train-error"),
  dateError: document.getElementById("date-error"),
  bufferError: document.getElementById("buffer-error"),
  checkBtn: document.getElementById("check-btn"),
  btnSpinner: document.querySelector("#check-btn .btn-spinner"),
  btnText: document.querySelector("#check-btn .btn-text"),
  resultCard: document.getElementById("result-card"),
  trainNumberDisplay: document.getElementById("train-number-display"),
  trainNameDisplay: document.getElementById("train-name-display"),
  dataSourceBadge: document.getElementById("data-source-badge"),
  replayBadge: document.getElementById("replay-badge"),
  fallbackNotice: document.getElementById("fallback-notice"),
  earlyEstimateBadge: document.getElementById("early-estimate-badge"),
  notRunningPanel: document.getElementById("not-running-panel"),
  replayBtn: document.getElementById("replay-btn"),
  normalResultContent: document.getElementById("normal-result-content"),
  verdictBanner: document.getElementById("verdict-banner"),
  verdictIcon: document.getElementById("verdict-icon"),
  verdictPhIcon: document.getElementById("verdict-ph-icon"),
  verdictText: document.getElementById("verdict-text"),
  confidenceText: document.getElementById("confidence-text"),
  delayRangeDisplay: document.getElementById("delay-range-display"),
  bufferRemainingDisplay: document.getElementById("buffer-remaining-display"),
  visibilityDisplay: document.getElementById("visibility-display"),
  alternateDisplay: document.getElementById("alternate-display"),
  gaugeFill: document.getElementById("gauge-fill"),
  gaugeCaption: document.getElementById("gauge-caption"),
  bufferRiskBar: document.getElementById("buffer-risk-bar"),
  bufferSafeBar: document.getElementById("buffer-safe-bar"),
  fogBars: document.getElementById("fog-bars"),
  fogMeterLabel: document.getElementById("fog-meter-label"),
  mobileSummaryText: document.getElementById("mobile-summary-text"),
  mobileEditBtn: document.getElementById("mobile-edit-btn"),
  mobileHeaderVis: document.getElementById("mobile-header-vis"),
  mobileEnvVis: document.getElementById("mobile-env-vis"),
  mobileEnvLabel: document.getElementById("mobile-env-label"),
  howDetails: document.getElementById("how-it-works"),
  bufferChips: document.querySelectorAll(".buffer-chip"),
  trainSelectWrap: document.getElementById("train-select-wrap"),
  trainSelectTrigger: document.getElementById("train-select-trigger"),
  trainTriggerLabel: document.getElementById("train-trigger-label"),
  trainListbox: document.getElementById("train-listbox"),
  datePickerWrap: document.getElementById("date-picker-wrap"),
  datePickerTrigger: document.getElementById("date-picker-trigger"),
  dateTriggerLabel: document.getElementById("date-trigger-label"),
  datePopover: document.getElementById("date-popover"),
  dateMonthLabel: document.getElementById("date-month-label"),
  datePrevMonth: document.getElementById("date-prev-month"),
  dateNextMonth: document.getElementById("date-next-month"),
  dateGrid: document.getElementById("date-grid"),
  dateClearBtn: document.getElementById("date-clear-btn"),
  dateTodayBtn: document.getElementById("date-today-btn"),
  liveVisibilityBadge: document.getElementById("live-visibility-badge"),
  liveVisibilityBadgeText: document.getElementById("live-visibility-badge-text"),
  delayFootnote: document.getElementById("delay-footnote"),
};

function getDefaultJourneyDateISO() {
  const target = new Date();
  if (target.getHours() < 12) {
    target.setDate(target.getDate() - 1);
  }
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, "0");
  const day = String(target.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeVerdict(rawVerdict) {
  const key = String(rawVerdict || "").trim().toLowerCase();
  if (key === "safe") return VERDICT_CONFIG.safe;
  if (key === "tight") return VERDICT_CONFIG.tight;
  if (key === "miss" || key === "likely_to_miss" || key === "likely to miss") {
    return VERDICT_CONFIG.miss;
  }
  return VERDICT_CONFIG.tight;
}

function formatSignedMinutes(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  const rounded = Math.round(num);
  if (rounded < 0) return `−${Math.abs(rounded)}`;
  if (rounded > 0) return `+${rounded}`;
  return "0";
}

function formatDelayRange(minDelay, maxDelay) {
  const low = Number(minDelay);
  const high = Number(maxDelay);
  if (!Number.isFinite(low) || !Number.isFinite(high)) {
    return `${SAMPLE_RESPONSE.delay_range_min}–${SAMPLE_RESPONSE.delay_range_max} min late`;
  }
  const orderedLow = Math.min(Math.round(low), Math.round(high));
  const orderedHigh = Math.max(Math.round(low), Math.round(high));
  return `${orderedLow}–${orderedHigh} min late`;
}

function setFieldError(inputEl, errorEl, message) {
  if (message) {
    inputEl.setAttribute("aria-invalid", "true");
    errorEl.textContent = message;
    errorEl.hidden = false;
    return false;
  }
  inputEl.removeAttribute("aria-invalid");
  errorEl.textContent = "";
  errorEl.hidden = true;
  return true;
}

function validateForm() {
  const train = elements.trainInput.value.trim();
  const date = elements.dateInput.value.trim();
  const bufferRaw = elements.bufferInput.value.trim();
  const bufferNum = Number(bufferRaw);

  let firstInvalid = null;

  const trainOk = setFieldError(
    elements.trainInput,
    elements.trainError,
    train ? "" : "Enter a train number (e.g. 12393)."
  );
  if (!trainOk && !firstInvalid) firstInvalid = elements.trainInput;

  const dateOk = setFieldError(
    elements.dateInput,
    elements.dateError,
    date ? "" : "Select your journey date."
  );
  if (!dateOk && !firstInvalid) firstInvalid = elements.dateInput;

  const bufferValid =
    bufferRaw !== "" && Number.isFinite(bufferNum) && bufferNum >= 0 && bufferNum <= 1440;
  const bufferOk = setFieldError(
    elements.bufferInput,
    elements.bufferError,
    bufferValid ? "" : "Enter minutes between trains (0 or more, e.g. 45)."
  );
  if (!bufferOk && !firstInvalid) firstInvalid = elements.bufferInput;

  if (firstInvalid) {
    firstInvalid.focus();
    return null;
  }

  return {
    train,
    date,
    buffer: Math.round(bufferNum),
  };
}

function setLoadingState(isLoading) {
  elements.checkBtn.disabled = isLoading;
  elements.replayBtn.disabled = isLoading;
  elements.btnSpinner.hidden = !isLoading;
  elements.btnText.textContent = isLoading ? "Checking fog & train status…" : "Check my connection";
  elements.resultCard.setAttribute("aria-busy", String(isLoading));
  elements.resultCard.classList.toggle("is-loading", isLoading);
}

function renderNotRunningState(params) {
  const trainNumber = String(params.train || SAMPLE_RESPONSE.train);
  elements.trainNumberDisplay.textContent = trainNumber;
  elements.trainNameDisplay.textContent = TRAIN_NAMES[trainNumber] || SAMPLE_RESPONSE.train_name;

  elements.dataSourceBadge.hidden = true;
  elements.replayBadge.hidden = true;
  elements.fallbackNotice.hidden = true;
  elements.earlyEstimateBadge.hidden = true;
  elements.normalResultContent.hidden = true;
  elements.notRunningPanel.hidden = false;
  if (elements.liveVisibilityBadge) {
    elements.liveVisibilityBadge.hidden = true;
  }
}

function renderPrediction(data, options = {}) {
  const { isSample = true, fallbackWarning = false } = options;

  elements.notRunningPanel.hidden = true;
  elements.normalResultContent.hidden = false;

  const verdict = normalizeVerdict(data.verdict);
  const bufferMinutes = Number.isFinite(Number(data.buffer_minutes))
    ? Math.round(Number(data.buffer_minutes))
    : SAMPLE_RESPONSE.buffer_minutes;

  const remMin = Number.isFinite(Number(data.buffer_remaining_min))
    ? Number(data.buffer_remaining_min)
    : SAMPLE_RESPONSE.buffer_remaining_min;
  const remMax = Number.isFinite(Number(data.buffer_remaining_max))
    ? Number(data.buffer_remaining_max)
    : SAMPLE_RESPONSE.buffer_remaining_max;

  const orderedRemLow = Math.min(remMin, remMax);
  const orderedRemHigh = Math.max(remMin, remMax);

  elements.trainNumberDisplay.textContent = String(data.train || SAMPLE_RESPONSE.train);
  elements.trainNameDisplay.textContent = String(data.train_name || SAMPLE_RESPONSE.train_name);

  elements.dataSourceBadge.hidden = !isSample;
  elements.dataSourceBadge.textContent = "Sample data";

  elements.replayBadge.hidden = data.seeded_replay !== true;
  elements.fallbackNotice.hidden = !fallbackWarning;

  const isNotStarted =
    data.route_percent !== null &&
    data.route_percent !== undefined &&
    data.route_percent !== "" &&
    Number(data.route_percent) === 0;
  elements.earlyEstimateBadge.hidden = !isNotStarted;

  elements.verdictBanner.className = `frost-hairline verdict-banner ${verdict.className} ${verdict.stateClass}`;
  elements.resultCard.classList.remove("state-safe", "state-tight", "state-missed");
  elements.resultCard.classList.add(verdict.stateClass);
  elements.verdictIcon.textContent = verdict.icon;
  if (elements.verdictPhIcon) {
    elements.verdictPhIcon.className = verdict.phIcon;
  }
  elements.verdictText.textContent = verdict.label;

  const confidence = String(data.confidence || SAMPLE_RESPONSE.confidence);
  elements.confidenceText.textContent = `Confidence: ${confidence}`;

  elements.delayRangeDisplay.textContent = formatDelayRange(
    data.delay_range_min,
    data.delay_range_max
  );

  elements.bufferRemainingDisplay.textContent =
    `Your ${bufferMinutes} min buffer becomes ${formatSignedMinutes(orderedRemLow)} to ${formatSignedMinutes(orderedRemHigh)} min`;

  // Update visual depletion gauge & buffer split bar
  const maxDelay = Number.isFinite(Number(data.delay_range_max))
    ? Number(data.delay_range_max)
    : SAMPLE_RESPONSE.delay_range_max;
  const depletionPct = bufferMinutes > 0
    ? Math.max(8, Math.min(100, Math.round((maxDelay / bufferMinutes) * 100)))
    : 100;
  if (elements.gaugeFill) {
    elements.gaugeFill.style.width = `${depletionPct}%`;
  }
  if (elements.gaugeCaption) {
    elements.gaugeCaption.textContent =
      depletionPct >= 100 ? "100% BUFFER DEPLETED" : `${depletionPct}% BUFFER CONSUMED`;
  }
  if (elements.bufferRiskBar && elements.bufferSafeBar) {
    const span = Math.max(1, orderedRemHigh - orderedRemLow);
    const riskRatio = orderedRemHigh <= 0
      ? 100
      : orderedRemLow >= 0
        ? 0
        : Math.round((Math.abs(orderedRemLow) / span) * 100);
    elements.bufferRiskBar.style.width = `${riskRatio}%`;
    elements.bufferSafeBar.style.width = `${100 - riskRatio}%`;
  }

  if (elements.delayFootnote) {
    elements.delayFootnote.textContent =
      data.seeded_replay === true
        ? "Recorded fog-day replay — labelled demo data"
        : "Based on live status, fog visibility & 8-day fog log";
  }

  const visibility = Number.isFinite(Number(data.delhi_visibility_m))
    ? Math.round(Number(data.delhi_visibility_m))
    : SAMPLE_RESPONSE.delhi_visibility_m;
  const fogLabel = String(data.fog_label || SAMPLE_RESPONSE.fog_label);
  elements.visibilityDisplay.textContent = `Delhi visibility: ${visibility} m — ${fogLabel}`;

  if (elements.liveVisibilityBadge && elements.liveVisibilityBadgeText) {
    if (!isSample && Number.isFinite(Number(data.delhi_visibility_m))) {
      elements.liveVisibilityBadgeText.textContent = `Delhi visibility: ${visibility} m`;
      elements.liveVisibilityBadge.hidden = false;
    } else {
      elements.liveVisibilityBadge.hidden = true;
    }
  }

  if (elements.mobileHeaderVis) {
    elements.mobileHeaderVis.textContent = `${visibility} m`;
  }
  if (elements.mobileEnvVis) {
    elements.mobileEnvVis.textContent = `Delhi visibility: ${visibility} m`;
  }
  if (elements.mobileEnvLabel) {
    elements.mobileEnvLabel.textContent = fogLabel.toUpperCase();
  }
  if (elements.fogMeterLabel) {
    elements.fogMeterLabel.textContent = fogLabel.toUpperCase().replace(/\s+FOG$/, "");
  }
  if (elements.fogBars) {
    const activeBars = visibility <= 200 ? 5 : visibility <= 500 ? 4 : visibility <= 900 ? 3 : visibility <= 1500 ? 2 : 1;
    const bars = elements.fogBars.querySelectorAll(".fog-bar");
    bars.forEach((bar, idx) => {
      bar.className = idx < activeBars ? `fog-bar is-active-${idx + 1}` : "fog-bar";
    });
  }

  elements.alternateDisplay.textContent = String(data.alternate || SAMPLE_RESPONSE.alternate);
}

async function fetchPrediction(params, options = {}) {
  const { replay = false } = options;
  const baseUrl = API_BASE.trim().replace(/\/+$/, "");
  const query = new URLSearchParams({
    train: params.train,
    date: params.date,
    buffer: String(params.buffer),
  });
  if (replay) {
    query.set("replay", "1");
  }
  const url = `${baseUrl}/predict?${query.toString()}`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new ApiNotRunningError(`HTTP ${response.status}`);
    }

    const payload = await response.json();
    if (!payload || typeof payload !== "object") {
      throw new ApiNotRunningError("Invalid response payload");
    }

    if (Object.prototype.hasOwnProperty.call(payload, "error") && payload.error) {
      throw new ApiNotRunningError("Train not running on selected date");
    }

    return payload;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function runPrediction(params, options = {}) {
  const { replay = false } = options;
  lastSubmittedParams = params;
  const requestKey = `${params.train}|${params.date}|${params.buffer}|${replay}`;

  if (!API_BASE.trim()) {
    renderPrediction(SAMPLE_RESPONSE, { isSample: true, fallbackWarning: false });
    lastCompletedKey = requestKey;
    return;
  }

  setLoadingState(true);
  try {
    const prediction = await fetchPrediction(params, { replay });
    renderPrediction(prediction, { isSample: false, fallbackWarning: false });
    lastCompletedKey = requestKey;
  } catch (err) {
    lastCompletedKey = null;
    if (err instanceof ApiNotRunningError) {
      renderNotRunningState(params);
    } else {
      renderPrediction(SAMPLE_RESPONSE, { isSample: true, fallbackWarning: true });
    }
  } finally {
    setLoadingState(false);
  }
}

function formatShortDate(isoDate) {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const parsed = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function updateMobileSummary(params) {
  if (!elements.mobileSummaryText || !params) return;
  const shortDate = formatShortDate(params.date);
  elements.mobileSummaryText.textContent = `${params.train} · ${shortDate} · ${params.buffer}m`;
}

function syncBufferChips(activeValue) {
  if (!elements.bufferChips) return;
  const numericVal = Number(activeValue);
  elements.bufferChips.forEach((chip) => {
    const chipVal = Number(chip.dataset.buffer);
    chip.classList.toggle("is-active", Number.isFinite(numericVal) && chipVal === numericVal);
  });
}

function syncHowItWorksAccordion() {
  if (!elements.howDetails) return;
  elements.howDetails.open = window.innerWidth > 768;
}

function initCustomTrainSelect() {
  const selectEl = elements.trainInput;
  const trigger = elements.trainSelectTrigger;
  const label = elements.trainTriggerLabel;
  const listbox = elements.trainListbox;
  const wrap = elements.trainSelectWrap;
  if (!selectEl || !trigger || !label || !listbox || !wrap) return;

  function renderOptions() {
    listbox.innerHTML = "";
    Array.from(selectEl.options).forEach((opt) => {
      const li = document.createElement("li");
      li.className = "custom-option";
      li.setAttribute("role", "option");
      li.dataset.value = opt.value;
      const isSelected = opt.value === selectEl.value;
      li.setAttribute("aria-selected", String(isSelected));

      const textSpan = document.createElement("span");
      textSpan.textContent = opt.textContent.trim();
      li.appendChild(textSpan);

      if (isSelected) {
        const icon = document.createElement("i");
        icon.className = "ph ph-check custom-option-check";
        icon.setAttribute("aria-hidden", "true");
        li.appendChild(icon);
      }

      li.addEventListener("click", () => {
        selectEl.value = opt.value;
        selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        syncFromSelect();
        closeList();
      });

      listbox.appendChild(li);
    });
  }

  function syncFromSelect() {
    const selectedOpt = selectEl.options[selectEl.selectedIndex];
    label.textContent = selectedOpt ? selectedOpt.textContent.trim() : "";
    renderOptions();
  }

  function openList() {
    if (elements.datePopover) {
      elements.datePopover.hidden = true;
      elements.datePickerTrigger?.setAttribute("aria-expanded", "false");
    }
    listbox.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
  }

  function closeList() {
    listbox.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
  }

  trigger.addEventListener("click", () => {
    const isOpen = !listbox.hidden;
    if (isOpen) closeList();
    else openList();
  });

  document.addEventListener("click", (e) => {
    if (!wrap.contains(e.target)) closeList();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeList();
  });

  syncFromSelect();
}

function initCustomDatePicker() {
  const inputEl = elements.dateInput;
  const trigger = elements.datePickerTrigger;
  const label = elements.dateTriggerLabel;
  const popover = elements.datePopover;
  const monthLabel = elements.dateMonthLabel;
  const prevBtn = elements.datePrevMonth;
  const nextBtn = elements.dateNextMonth;
  const grid = elements.dateGrid;
  const clearBtn = elements.dateClearBtn;
  const todayBtn = elements.dateTodayBtn;
  const wrap = elements.datePickerWrap;
  if (!inputEl || !trigger || !label || !popover || !grid || !wrap) return;

  let viewDate = parseISODate(inputEl.value) || new Date();

  function parseISODate(iso) {
    if (!iso) return null;
    const parts = iso.split("-");
    if (parts.length !== 3) return null;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function toISODate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function updateTriggerLabel() {
    const d = parseISODate(inputEl.value);
    if (!d) {
      label.textContent = "Select date";
      return;
    }
    label.textContent = d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function renderCalendar() {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    monthLabel.textContent = viewDate.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });

    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);

    const todayISO = toISODate(new Date());
    const selectedISO = inputEl.value;

    grid.innerHTML = "";
    for (let i = 0; i < 42; i++) {
      const cellDate = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i
      );
      const cellISO = toISODate(cellDate);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "date-day-btn";
      btn.textContent = String(cellDate.getDate());
      btn.setAttribute("aria-label", cellDate.toDateString());

      if (cellDate.getMonth() !== month) btn.classList.add("is-outside");
      if (cellISO === todayISO) btn.classList.add("is-today");
      if (cellISO === selectedISO) {
        btn.classList.add("is-selected");
        btn.setAttribute("aria-selected", "true");
      }

      btn.addEventListener("click", () => {
        inputEl.value = cellISO;
        viewDate = new Date(cellDate.getFullYear(), cellDate.getMonth(), 1);
        inputEl.dispatchEvent(new Event("input", { bubbles: true }));
        updateTriggerLabel();
        renderCalendar();
        closePopover();
      });

      grid.appendChild(btn);
    }
  }

  function openPopover() {
    if (elements.trainListbox) {
      elements.trainListbox.hidden = true;
      elements.trainSelectTrigger?.setAttribute("aria-expanded", "false");
    }
    const current = parseISODate(inputEl.value);
    if (current) {
      viewDate = new Date(current.getFullYear(), current.getMonth(), 1);
    }
    renderCalendar();
    popover.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
  }

  function closePopover() {
    popover.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
  }

  trigger.addEventListener("click", () => {
    const isOpen = !popover.hidden;
    if (isOpen) closePopover();
    else openPopover();
  });

  prevBtn?.addEventListener("click", () => {
    viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1);
    renderCalendar();
  });

  nextBtn?.addEventListener("click", () => {
    viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1);
    renderCalendar();
  });

  clearBtn?.addEventListener("click", () => {
    inputEl.value = "";
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    updateTriggerLabel();
    renderCalendar();
    closePopover();
  });

  todayBtn?.addEventListener("click", () => {
    const now = new Date();
    inputEl.value = toISODate(now);
    viewDate = new Date(now.getFullYear(), now.getMonth(), 1);
    inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    updateTriggerLabel();
    renderCalendar();
    closePopover();
  });

  document.addEventListener("click", (e) => {
    if (!wrap.contains(e.target)) closePopover();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closePopover();
  });

  updateTriggerLabel();
}

async function handleFormSubmit(event) {
  event.preventDefault();

  const params = validateForm();
  if (!params) return;

  updateMobileSummary(params);
  if (window.innerWidth <= 768) {
    document.body.classList.add("show-result");
    window.scrollTo({ top: 0 });
  }

  const requestKey = `${params.train}|${params.date}|${params.buffer}|false`;
  if (lastCompletedKey === requestKey && elements.resultCard.getAttribute("aria-busy") !== "true") {
    return;
  }

  await runPrediction(params, { replay: false });
}

function init() {
  if (!elements.dateInput.value) {
    elements.dateInput.value = getDefaultJourneyDateISO();
  }

  if (!elements.bufferInput.value) {
    elements.bufferInput.value = "45";
  }

  elements.trainInput.addEventListener("change", () => {
    if (elements.trainInput.value.trim()) {
      setFieldError(elements.trainInput, elements.trainError, "");
    }
  });

  elements.dateInput.addEventListener("input", () => {
    if (elements.dateInput.value.trim()) {
      setFieldError(elements.dateInput, elements.dateError, "");
    }
  });

  elements.bufferInput.addEventListener("input", () => {
    const raw = elements.bufferInput.value.trim();
    const num = Number(raw);
    syncBufferChips(num);
    if (raw !== "" && Number.isFinite(num) && num >= 0) {
      setFieldError(elements.bufferInput, elements.bufferError, "");
    }
  });

  if (elements.bufferChips) {
    elements.bufferChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        const val = chip.dataset.buffer;
        if (!val) return;
        elements.bufferInput.value = val;
        setFieldError(elements.bufferInput, elements.bufferError, "");
        syncBufferChips(val);
      });
    });
  }

  if (elements.mobileEditBtn) {
    elements.mobileEditBtn.addEventListener("click", () => {
      document.body.classList.remove("show-result");
      window.scrollTo({ top: 0 });
    });
  }

  syncBufferChips(elements.bufferInput.value);
  syncHowItWorksAccordion();
  window.addEventListener("resize", syncHowItWorksAccordion);
  initCustomTrainSelect();
  initCustomDatePicker();

  elements.form.addEventListener("submit", handleFormSubmit);

  elements.replayBtn.addEventListener("click", () => {
    const params = validateForm() || lastSubmittedParams;
    if (params) {
      runPrediction(params, { replay: true });
    }
  });

  // Auto-run the live /predict check on page load with default selections.
  const initialParams = {
    train: elements.trainInput.value.trim() || SAMPLE_RESPONSE.train,
    date: elements.dateInput.value.trim() || getDefaultJourneyDateISO(),
    buffer: Number(elements.bufferInput.value) || SAMPLE_RESPONSE.buffer_minutes,
  };
  updateMobileSummary(initialParams);
  runPrediction(initialParams, { replay: false });
}

init();
