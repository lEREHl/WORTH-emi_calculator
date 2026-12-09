# WORTH — Loan EMI Calculator

**Know what you're committing to.**

WORTH is a clean, editorial-style loan EMI calculator built with HTML, CSS, and vanilla JavaScript. Designed around a warm white, espresso brown, and muted caramel palette, it helps borrowers quickly determine their monthly commitment, total interest payable, total repayment amount, and principal-versus-interest breakdown.

## Screenshots

![WORTH Loan EMI Calculator](screenshots/worth-homepage.png)

## Key Features

- **Accurate EMI Calculation:** Computes monthly EMI to two decimal places using the standard reducing-balance formula, with dedicated handling for 0% interest loans.
- **Flexible Tenure Input:** Accepts repayment duration in either **Years** or **Months**.
- **Indian Currency Formatting:** Formats all monetary values in Indian Rupees (`₹`) using `en-IN` grouping.
- **Principal vs. Interest Breakdown:** Displays a lightweight CSS-based visual bar alongside percentage shares.
- **Strict Input Validation:** Validates empty fields, negative values, invalid numbers, interest rate bounds, and non-integer month tenures with clear inline feedback.
- **Clean Reset & Intentional Updates:** Results update only when **Calculate EMI** is clicked, and **Reset** restores the initial empty state.
- **Responsive Layout:** Optimised for `1920 × 1080` desktop displays while adapting cleanly across laptops, tablets, and mobile devices.

## Technologies Used

- **HTML5** — Semantic structure and accessible form controls
- **CSS3** — Custom properties, CSS Grid/Flexbox layout, and responsive styling
- **Vanilla JavaScript (ES6+)** — Validation, EMI calculation logic, and DOM updates
- **Google Fonts** — `Playfair Display` and `Plus Jakarta Sans`

## EMI Formula

WORTH calculates the Equated Monthly Instalment (EMI) using:

```text
EMI = P × r × (1 + r)^n / ((1 + r)^n - 1)
```

Where:
- `P` = Principal loan amount
- `r` = Monthly interest rate (`Annual Interest Rate / 12 / 100`)
- `n` = Total number of monthly instalments

For **zero-interest loans** (`Annual Interest Rate = 0`), WORTH divides the principal evenly:

```text
EMI = P / n
```

## Running Locally

No build step or package installation is required.

1. Open `worth/index.html` directly in any modern web browser, **or**
2. Serve the `worth` directory with a lightweight local HTTP server:

   ```bash
   cd worth
   python -m http.server 8000
   ```

   Then open `http://localhost:8000` in your browser.
