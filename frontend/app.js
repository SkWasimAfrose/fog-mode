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
  },
  tight: {
    label: "Tight",
    icon: "!",
    className: "verdict-tight",
  },
  miss: {
    label: "Likely to miss",
    icon: "✕",
    className: "verdict-miss",
  },
});

const REQUEST_TIMEOUT_MS = 8000;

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
  verdictBanner: document.getElementById("verdict-banner"),
  verdictIcon: document.getElementById("verdict-icon"),
  verdictText: document.getElementById("verdict-text"),
  confidenceText: document.getElementById("confidence-text"),
  delayRangeDisplay: document.getElementById("delay-range-display"),
  bufferRemainingDisplay: document.getElementById("buffer-remaining-display"),
  visibilityDisplay: document.getElementById("visibility-display"),
  alternateDisplay: document.getElementById("alternate-display"),
};

function getTodayLocalISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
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
  elements.btnSpinner.hidden = !isLoading;
  elements.btnText.textContent = isLoading ? "Checking fog & train status…" : "Check my connection";
  elements.resultCard.setAttribute("aria-busy", String(isLoading));
  elements.resultCard.classList.toggle("is-loading", isLoading);
}

function renderPrediction(data, options = {}) {
  const { isSample = true, fallbackWarning = false } = options;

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

  elements.verdictBanner.className = `verdict-banner ${verdict.className}`;
  elements.verdictIcon.textContent = verdict.icon;
  elements.verdictText.textContent = verdict.label;

  const confidence = String(data.confidence || SAMPLE_RESPONSE.confidence);
  elements.confidenceText.textContent = `Confidence: ${confidence}`;

  elements.delayRangeDisplay.textContent = formatDelayRange(
    data.delay_range_min,
    data.delay_range_max
  );

  elements.bufferRemainingDisplay.textContent =
    `Your ${bufferMinutes} min buffer becomes ${formatSignedMinutes(orderedRemLow)} to ${formatSignedMinutes(orderedRemHigh)} min`;

  const visibility = Number.isFinite(Number(data.delhi_visibility_m))
    ? Math.round(Number(data.delhi_visibility_m))
    : SAMPLE_RESPONSE.delhi_visibility_m;
  const fogLabel = String(data.fog_label || SAMPLE_RESPONSE.fog_label);
  elements.visibilityDisplay.textContent = `Delhi visibility: ${visibility} m — ${fogLabel}`;

  elements.alternateDisplay.textContent = String(data.alternate || SAMPLE_RESPONSE.alternate);
}

async function fetchPrediction(params) {
  const baseUrl = API_BASE.trim().replace(/\/+$/, "");
  const query = new URLSearchParams({
    train: params.train,
    date: params.date,
    buffer: String(params.buffer),
  });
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
      throw new Error(`HTTP ${response.status}`);
    }

    const payload = await response.json();
    if (!payload || typeof payload !== "object") {
      throw new Error("Invalid response payload");
    }

    return payload;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function handleFormSubmit(event) {
  event.preventDefault();

  const params = validateForm();
  if (!params) return;

  if (!API_BASE.trim()) {
    renderPrediction(SAMPLE_RESPONSE, { isSample: true, fallbackWarning: false });
    return;
  }

  setLoadingState(true);
  try {
    const prediction = await fetchPrediction(params);
    renderPrediction(prediction, { isSample: false, fallbackWarning: false });
  } catch (_err) {
    renderPrediction(SAMPLE_RESPONSE, { isSample: true, fallbackWarning: true });
  } finally {
    setLoadingState(false);
  }
}

function init() {
  if (!elements.dateInput.value) {
    elements.dateInput.value = getTodayLocalISO();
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
    if (raw !== "" && Number.isFinite(num) && num >= 0) {
      setFieldError(elements.bufferInput, elements.bufferError, "");
    }
  });

  elements.form.addEventListener("submit", handleFormSubmit);

  // Show sample prediction immediately on load so the page always demos well.
  renderPrediction(SAMPLE_RESPONSE, { isSample: true, fallbackWarning: false });
}

init();
