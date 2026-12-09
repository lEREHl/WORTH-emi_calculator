/**
 * WORTH — Loan EMI Calculator
 * Handles input validation, EMI calculation, Indian currency formatting, and UI updates.
 */

const MAX_LOAN_AMOUNT = 1e12; // ₹1,00,00,00,00,000
const MAX_INTEREST_RATE = 100;
const MAX_TENURE_MONTHS = 1200; // 100 years

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const UNFORMATTED_NUMBER_RE = /^[+-]?(\d+\.?\d*|\.\d+)$/;
const INDIAN_GROUPED_NUMBER_RE = /^[+-]?\d{1,2}(,\d{2})*,\d{3}(\.\d+)?$/;
const SMALL_RATE_THRESHOLD = 1e-7;

/**
 * Format a numeric value in Indian Rupees (₹) to two decimal places.
 * @param {number} value
 * @returns {string}
 */
function formatINR(value) {
  const normalized = Math.abs(value) < 0.005 ? 0 : value;
  return inrFormatter.format(normalized);
}

/**
 * Parse a raw user input string into a finite number.
 * Returns null when empty, and NaN when malformed.
 * @param {string} rawValue
 * @param {boolean} allowCommas
 * @returns {number | null}
 */
function parseNumericInput(rawValue, allowCommas = false) {
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) {
    return null;
  }

  const cleaned = allowCommas ? trimmed.replace(/,/g, "") : trimmed;
  if (!UNFORMATTED_NUMBER_RE.test(cleaned)) {
    return Number.NaN;
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

/**
 * Parse a loan amount string while enforcing Indian comma grouping when commas are used.
 * @param {string} rawValue
 * @returns {{ status: "empty" | "ok" | "invalid_format" | "invalid_number", value: number | null }}
 */
function parseLoanAmountInput(rawValue) {
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) {
    return { status: "empty", value: null };
  }

  if (trimmed.includes(",")) {
    if (!INDIAN_GROUPED_NUMBER_RE.test(trimmed)) {
      const hasOnlyNumericChars = /^[+-]?[\d,.]+$/.test(trimmed);
      return {
        status: hasOnlyNumericChars ? "invalid_format" : "invalid_number",
        value: Number.NaN,
      };
    }

    const parsed = Number(trimmed.replace(/,/g, ""));
    return Number.isFinite(parsed)
      ? { status: "ok", value: parsed }
      : { status: "invalid_number", value: Number.NaN };
  }

  if (!UNFORMATTED_NUMBER_RE.test(trimmed)) {
    return { status: "invalid_number", value: Number.NaN };
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed)
    ? { status: "ok", value: parsed }
    : { status: "invalid_number", value: Number.NaN };
}

/**
 * Validate loan calculator inputs and return structured errors or parsed values.
 * @param {{ amountRaw: string, rateRaw: string, tenureRaw: string, tenureUnit: "years" | "months" }} input
 */
function validateLoanInputs({ amountRaw, rateRaw, tenureRaw, tenureUnit }) {
  const errors = {
    amount: "",
    rate: "",
    tenure: "",
  };

  const parsedAmount = parseLoanAmountInput(amountRaw);
  const principal = parsedAmount.value;
  if (parsedAmount.status === "empty") {
    errors.amount = "Please enter a loan amount.";
  } else if (parsedAmount.status === "invalid_format") {
    errors.amount =
      "Please enter a valid amount using Indian comma grouping (e.g. 10,00,000) or digits only.";
  } else if (parsedAmount.status === "invalid_number") {
    errors.amount = "Please enter a valid numeric loan amount.";
  } else if (principal <= 0) {
    errors.amount = "Loan amount must be greater than ₹0.";
  } else if (principal > MAX_LOAN_AMOUNT) {
    errors.amount = "Loan amount cannot exceed ₹1,00,00,00,00,000.";
  }

  const annualRate = parseNumericInput(rateRaw, false);
  if (annualRate === null) {
    errors.rate = "Please enter an annual interest rate.";
  } else if (Number.isNaN(annualRate)) {
    errors.rate = "Please enter a valid numeric interest rate.";
  } else if (annualRate < 0) {
    errors.rate = "Interest rate cannot be negative.";
  } else if (annualRate > MAX_INTEREST_RATE) {
    errors.rate = "Interest rate must be 100% or lower.";
  }

  const tenureValue = parseNumericInput(tenureRaw, false);
  let totalMonths = 0;

  if (tenureValue === null) {
    errors.tenure = "Please enter a loan tenure.";
  } else if (Number.isNaN(tenureValue)) {
    errors.tenure = "Please enter a valid numeric loan tenure.";
  } else if (tenureValue <= 0) {
    errors.tenure = "Loan tenure must be greater than 0.";
  } else {
    const rawMonths = tenureUnit === "years" ? tenureValue * 12 : tenureValue;
    const roundedMonths = Math.round(rawMonths);

    if (Math.abs(rawMonths - roundedMonths) > 1e-6) {
      errors.tenure = "Loan tenure must equal a whole number of months.";
    } else if (roundedMonths < 1) {
      errors.tenure = "Loan tenure must be at least 1 month.";
    } else if (roundedMonths > MAX_TENURE_MONTHS) {
      errors.tenure = "Loan tenure cannot exceed 100 years (1,200 months).";
    } else {
      totalMonths = roundedMonths;
    }
  }

  const isValid = !errors.amount && !errors.rate && !errors.tenure;

  return {
    isValid,
    errors,
    values: isValid
      ? {
          principal,
          annualRate,
          tenureValue,
          tenureUnit,
          totalMonths,
        }
      : null,
  };
}

/**
 * Compute EMI, total repayment, total interest, and percentage breakdown.
 * Formula: EMI = P * r * (1 + r)^n / ((1 + r)^n - 1)
 * For zero-interest loans: EMI = P / n
 * @param {{ principal: number, annualRate: number, totalMonths: number }} params
 */
function calculateEMI({ principal, annualRate, totalMonths }) {
  let monthlyEmi;
  let totalRepayment;
  let totalInterest;

  if (annualRate === 0) {
    monthlyEmi = principal / totalMonths;
    totalRepayment = principal;
    totalInterest = 0;
  } else {
    const monthlyRate = annualRate / 12 / 100;

    if (monthlyRate < SMALL_RATE_THRESHOLD) {
      // Use log1p/expm1 to avoid catastrophic cancellation for very small interest rates.
      const logGrowth = totalMonths * Math.log1p(monthlyRate);
      const denom = Math.expm1(logGrowth);

      if (denom === 0) {
        monthlyEmi = principal / totalMonths;
        totalRepayment = principal;
        totalInterest = 0;
      } else {
        monthlyEmi = principal * (monthlyRate / denom + monthlyRate);
        totalInterest = Math.max(0, monthlyEmi * totalMonths - principal);
        totalRepayment = principal + totalInterest;
      }
    } else {
      const growthFactor = Math.pow(1 + monthlyRate, totalMonths);

      if (!Number.isFinite(growthFactor)) {
        throw new RangeError("Loan parameters exceed numeric calculation bounds.");
      }

      monthlyEmi = (principal * monthlyRate * growthFactor) / (growthFactor - 1);
      totalRepayment = monthlyEmi * totalMonths;
      totalInterest = Math.max(0, totalRepayment - principal);
    }
  }

  const principalPct = totalRepayment > 0 ? (principal / totalRepayment) * 100 : 100;
  const interestPct = Math.max(0, 100 - principalPct);

  return {
    monthlyEmi,
    principal,
    totalInterest,
    totalRepayment,
    principalPct,
    interestPct,
  };
}

/**
 * Initialize DOM bindings when running in a browser environment.
 */
function initWorthCalculator() {
  const form = document.getElementById("emi-form");
  if (!form) {
    return;
  }

  const amountInput = document.getElementById("loan-amount");
  const rateInput = document.getElementById("interest-rate");
  const tenureInput = document.getElementById("loan-tenure");
  const tenureHint = document.getElementById("tenure-hint");
  const unitButtons = Array.from(document.querySelectorAll(".unit-btn"));
  const resetBtn = document.getElementById("reset-btn");

  const fieldGroups = {
    amount: {
      group: document.getElementById("group-amount"),
      input: amountInput,
      error: document.getElementById("loan-amount-error"),
    },
    rate: {
      group: document.getElementById("group-rate"),
      input: rateInput,
      error: document.getElementById("interest-rate-error"),
    },
    tenure: {
      group: document.getElementById("group-tenure"),
      input: tenureInput,
      error: document.getElementById("loan-tenure-error"),
    },
  };

  const resultsEmpty = document.getElementById("results-empty");
  const resultsContent = document.getElementById("results-content");
  const resultEmi = document.getElementById("result-emi");
  const resultMeta = document.getElementById("result-meta");
  const resultPrincipal = document.getElementById("result-principal");
  const resultInterest = document.getElementById("result-interest");
  const resultTotal = document.getElementById("result-total");
  const breakdownRatio = document.getElementById("breakdown-ratio");
  const breakdownBar = document.getElementById("breakdown-bar");
  const barPrincipal = document.getElementById("bar-principal");
  const barInterest = document.getElementById("bar-interest");
  const legendPrincipalPct = document.getElementById("legend-principal-pct");
  const legendInterestPct = document.getElementById("legend-interest-pct");

  const navToggle = document.getElementById("nav-toggle");
  const primaryNav = document.getElementById("primary-nav");
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));
  const currentYearEl = document.getElementById("current-year");

  if (currentYearEl) {
    currentYearEl.textContent = String(new Date().getFullYear());
  }

  let tenureUnit = "years";

  function setFieldError(key, message) {
    const field = fieldGroups[key];
    if (!field) return;

    field.error.textContent = message;
    if (message) {
      field.group.classList.add("has-error");
      field.input.setAttribute("aria-invalid", "true");
    } else {
      field.group.classList.remove("has-error");
      field.input.removeAttribute("aria-invalid");
    }
  }

  function clearAllErrors() {
    Object.keys(fieldGroups).forEach((key) => setFieldError(key, ""));
  }

  function setTenureUnit(unit) {
    tenureUnit = unit === "months" ? "months" : "years";

    unitButtons.forEach((btn) => {
      const isSelected = btn.dataset.unit === tenureUnit;
      btn.classList.toggle("is-active", isSelected);
      btn.setAttribute("aria-pressed", String(isSelected));
    });

    if (tenureUnit === "years") {
      tenureInput.placeholder = "20";
      tenureHint.textContent = "Repayment in years";
    } else {
      tenureInput.placeholder = "240";
      tenureHint.textContent = "Repayment in months";
    }

    setFieldError("tenure", "");
  }

  function showEmptyState() {
    resultsContent.hidden = true;
    resultsEmpty.hidden = false;
    barPrincipal.style.width = "0%";
    barInterest.style.width = "0%";
  }

  function renderResults(calculation, values) {
    const principalPctText = `${calculation.principalPct.toFixed(1)}%`;
    const interestPctText = `${calculation.interestPct.toFixed(1)}%`;

    resultEmi.textContent = formatINR(calculation.monthlyEmi);
    resultPrincipal.textContent = formatINR(calculation.principal);
    resultInterest.textContent = formatINR(calculation.totalInterest);
    resultTotal.textContent = formatINR(calculation.totalRepayment);

    const tenureSummary =
      values.tenureUnit === "years"
        ? `${values.tenureValue} ${values.tenureValue === 1 ? "year" : "years"} (${values.totalMonths} ${values.totalMonths === 1 ? "month" : "months"})`
        : `${values.totalMonths} ${values.totalMonths === 1 ? "month" : "months"}`;

    resultMeta.textContent = `At ${values.annualRate}% p.a. over ${tenureSummary}`;
    breakdownRatio.textContent = `${principalPctText} / ${interestPctText}`;
    legendPrincipalPct.textContent = principalPctText;
    legendInterestPct.textContent = interestPctText;

    breakdownBar.setAttribute(
      "aria-label",
      `Principal ${principalPctText} versus Interest ${interestPctText}`
    );

    resultsEmpty.hidden = true;
    resultsContent.hidden = false;

    requestAnimationFrame(() => {
      barPrincipal.style.width = `${calculation.principalPct.toFixed(2)}%`;
      barInterest.style.width = `${calculation.interestPct.toFixed(2)}%`;
    });
  }

  unitButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setTenureUnit(button.dataset.unit);
    });
  });

  Object.entries(fieldGroups).forEach(([key, field]) => {
    field.input.addEventListener("input", () => {
      if (field.error.textContent) {
        setFieldError(key, "");
      }
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const validation = validateLoanInputs({
      amountRaw: amountInput.value,
      rateRaw: rateInput.value,
      tenureRaw: tenureInput.value,
      tenureUnit,
    });

    setFieldError("amount", validation.errors.amount);
    setFieldError("rate", validation.errors.rate);
    setFieldError("tenure", validation.errors.tenure);

    if (!validation.isValid) {
      const firstInvalidKey = ["amount", "rate", "tenure"].find(
        (key) => validation.errors[key]
      );
      if (firstInvalidKey) {
        fieldGroups[firstInvalidKey].input.focus();
      }
      return;
    }

    try {
      const result = calculateEMI(validation.values);
      renderResults(result, validation.values);
    } catch (error) {
      setFieldError("rate", "Unable to calculate with the entered values. Please adjust rate or tenure.");
    }
  });

  resetBtn.addEventListener("click", () => {
    form.reset();
    clearAllErrors();
    setTenureUnit("years");
    showEmptyState();
  });

  if (navToggle && primaryNav) {
    navToggle.addEventListener("click", () => {
      const isOpen = primaryNav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", String(isOpen));
    });

    navLinks.forEach((link) => {
      link.addEventListener("click", () => {
        primaryNav.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  setTenureUnit("years");
  showEmptyState();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initWorthCalculator);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    formatINR,
    parseNumericInput,
    parseLoanAmountInput,
    validateLoanInputs,
    calculateEMI,
  };
}
