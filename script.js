const STORAGE_KEY = "pocketTrackTransactions";
const THEME_KEY = "pocketTrackTheme";
const BUDGET_KEY = "nyxiiMonthlyBudget";

const form = document.querySelector("#transaction-form");
const descriptionInput = document.querySelector("#description");
const amountInput = document.querySelector("#amount");
const typeInput = document.querySelector("#type");
const categoryInput = document.querySelector("#category");
const dateInput = document.querySelector("#date");
const idInput = document.querySelector("#transaction-id");
const submitButton = document.querySelector("#submit-button");
const cancelEditButton = document.querySelector("#cancel-edit");
const filterSelect = document.querySelector("#filter");
const transactionList = document.querySelector("#transaction-list");
const themeToggle = document.querySelector("#theme-toggle");
const themeIcon = document.querySelector("#theme-icon");
const exportButton = document.querySelector("#export-csv");
const searchInput = document.querySelector("#search-transactions");
const budgetInput = document.querySelector("#monthly-budget");
const saveBudgetButton = document.querySelector("#save-budget");

let transactions = loadTransactions();
let editingId = null;

function loadTransactions() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD"
  }).format(amount);
}

function formatDate(dateString) {
  if (!dateString) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(`${dateString}T00:00:00Z`));
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function calculateTotals() {
  return transactions.reduce(
    (totals, transaction) => {
      totals[transaction.type] += Number(transaction.amount);
      return totals;
    },
    { income: 0, expense: 0 }
  );
}

function renderSummary() {
  const totals = calculateTotals();
  const balance = totals.income - totals.expense;

  document.querySelector("#total-income").textContent = formatCurrency(totals.income);
  document.querySelector("#total-expenses").textContent = formatCurrency(totals.expense);
  document.querySelector("#balance").textContent = formatCurrency(balance);
}

function getFilteredTransactions() {
  const filter = filterSelect.value;
  const search = searchInput.value.trim().toLowerCase();
  return transactions.filter((transaction) => {
    const matchesFilter = filter === "all" || transaction.type === filter;
    const matchesSearch = !search ||
      transaction.description.toLowerCase().includes(search) ||
      transaction.category.toLowerCase().includes(search) ||
      transaction.amount.includes(search);
    return matchesFilter && matchesSearch;
  });
}

function renderTransactions() {
  const visibleTransactions = getFilteredTransactions();

  if (visibleTransactions.length === 0) {
    transactionList.innerHTML = `
      <div class="empty-state">
        <strong>No transactions found</strong>
        <p>Add a transaction to start tracking your money.</p>
      </div>`;
    return;
  }

  const sortedTransactions = [...visibleTransactions].sort(
    (first, second) => second.date.localeCompare(first.date) || second.createdAt - first.createdAt
  );

  transactionList.innerHTML = sortedTransactions.map((transaction) => {
    const isIncome = transaction.type === "income";
    const sign = isIncome ? "+" : "-";
    return `
      <article class="transaction-item">
        <span class="transaction-badge ${transaction.type}" aria-hidden="true">${isIncome ? "&uarr;" : "&darr;"}</span>
        <div class="transaction-info">
          <strong>${escapeHtml(transaction.description)}</strong>
          <span>${formatDate(transaction.date)}</span>
        </div>
        <span class="transaction-category">${escapeHtml(transaction.category)}</span>
        <span class="transaction-amount ${transaction.type}">${sign}${formatCurrency(Number(transaction.amount))}</span>
        <div class="transaction-buttons">
          <button class="row-button edit-button" type="button" data-id="${transaction.id}" aria-label="Edit ${escapeHtml(transaction.description)}" title="Edit">&#9998;</button>
          <button class="row-button delete-button" type="button" data-id="${transaction.id}" aria-label="Delete ${escapeHtml(transaction.description)}" title="Delete">&#128465;</button>
        </div>
      </article>`;
  }).join("");
}

function renderCategoryChart() {
  const chart = document.querySelector("#category-chart");
  const categoryTotals = transactions
    .filter((transaction) => transaction.type === "expense")
    .reduce((totals, transaction) => {
      totals[transaction.category] = (totals[transaction.category] || 0) + Number(transaction.amount);
      return totals;
    }, {});

  const entries = Object.entries(categoryTotals).sort(([, first], [, second]) => second - first);
  if (entries.length === 0) {
    chart.innerHTML = '<p class="chart-empty">No expense data yet</p>';
    return;
  }

  const maxAmount = Math.max(...entries.map(([, amount]) => amount));
  chart.innerHTML = entries.map(([category, amount]) => {
    const width = Math.max(4, (amount / maxAmount) * 100);
    return `
      <div class="chart-row">
        <span class="chart-name">${escapeHtml(category)}</span>
        <div class="chart-track" aria-hidden="true">
          <div class="chart-bar" style="width:${width}%"></div>
        </div>
        <span class="chart-value">${formatCurrency(amount)}</span>
      </div>`;
  }).join("");
}

function renderInsights() {
  const totals = calculateTotals();
  const saveRate = totals.income > 0
    ? Math.round(((totals.income - totals.expense) / totals.income) * 100)
    : 0;
  document.querySelector("#save-rate").textContent = `${saveRate}%`;
  document.querySelector("#save-rate-copy").textContent =
    saveRate >= 0 ? "of income saved" : "over income spent";

  const categoryTotals = transactions
    .filter((transaction) => transaction.type === "expense")
    .reduce((totalsByCategory, transaction) => {
      totalsByCategory[transaction.category] =
        (totalsByCategory[transaction.category] || 0) + Number(transaction.amount);
      return totalsByCategory;
    }, {});
  const topCategory = Object.entries(categoryTotals)
    .sort(([, first], [, second]) => second - first)[0];

  document.querySelector("#top-category").textContent = topCategory ? topCategory[0] : "None";
  document.querySelector("#top-category-copy").textContent = topCategory
    ? `${formatCurrency(topCategory[1])} spent`
    : "No expenses yet";

  const budget = Number(localStorage.getItem(BUDGET_KEY)) || 0;
  const now = new Date();
  const currentMonth = now.toISOString().slice(0, 7);
  const monthlyExpenses = transactions
    .filter((transaction) =>
      transaction.type === "expense" &&
      transaction.date &&
      transaction.date.startsWith(currentMonth)
    )
    .reduce((sum, transaction) => sum + Number(transaction.amount), 0);

  const budgetBar = document.querySelector("#budget-bar");
  const budgetCopy = document.querySelector("#budget-copy");
  if (!budget) {
    budgetBar.style.width = "0%";
    budgetBar.classList.remove("over-budget");
    budgetCopy.textContent = "Set a budget to track spending";
  } else {
    const percentage = (monthlyExpenses / budget) * 100;
    budgetBar.style.width = `${Math.min(percentage, 100)}%`;
    budgetBar.classList.toggle("over-budget", percentage > 100);
    budgetCopy.textContent = percentage > 100
      ? `${formatCurrency(monthlyExpenses - budget)} over budget`
      : `${formatCurrency(budget - monthlyExpenses)} left this month`;
  }
}

function render() {
  renderSummary();
  renderTransactions();
  renderCategoryChart();
  renderInsights();
}

function clearErrors() {
  document.querySelectorAll(".error").forEach((error) => {
    error.textContent = "";
  });
  form.querySelectorAll(".invalid").forEach((field) => {
    field.classList.remove("invalid");
  });
}

function setError(field, message) {
  field.classList.add("invalid");
  document.querySelector(`#${field.id}-error`).textContent = message;
}

function validateForm() {
  clearErrors();
  let isValid = true;

  if (!descriptionInput.value.trim()) {
    setError(descriptionInput, "Please enter a description.");
    isValid = false;
  }

  const amount = Number(amountInput.value);
  if (!amountInput.value || !Number.isFinite(amount) || amount <= 0) {
    setError(amountInput, "Enter an amount greater than 0.");
    isValid = false;
  }

  if (!typeInput.value) {
    setError(typeInput, "Please select a type.");
    isValid = false;
  }

  if (!categoryInput.value) {
    setError(categoryInput, "Please select a category.");
    isValid = false;
  }

  if (!dateInput.value) {
    setError(dateInput, "Please select a date.");
    isValid = false;
  }

  return isValid;
}

function resetForm() {
  form.reset();
  editingId = null;
  idInput.value = "";
  submitButton.textContent = "Add transaction";
  cancelEditButton.hidden = true;
  dateInput.value = new Date().toISOString().slice(0, 10);
  clearErrors();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!validateForm()) return;

  const transactionData = {
    description: descriptionInput.value.trim(),
    amount: Number(amountInput.value).toFixed(2),
    type: typeInput.value,
    category: categoryInput.value,
    date: dateInput.value
  };

  if (editingId) {
    transactions = transactions.map((transaction) =>
      transaction.id === editingId
        ? { ...transaction, ...transactionData }
        : transaction
    );
  } else {
    transactions.push({
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      createdAt: Date.now(),
      ...transactionData
    });
  }

  saveTransactions();
  resetForm();
  render();
});

transactionList.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  const id = button.dataset.id;
  if (button.classList.contains("delete-button")) {
    const transaction = transactions.find((item) => item.id === id);
    if (transaction && window.confirm(`Delete "${transaction.description}"?`)) {
      transactions = transactions.filter((item) => item.id !== id);
      if (editingId === id) resetForm();
      saveTransactions();
      render();
    }
  }

  if (button.classList.contains("edit-button")) {
    const transaction = transactions.find((item) => item.id === id);
    if (!transaction) return;

    editingId = transaction.id;
    idInput.value = transaction.id;
    descriptionInput.value = transaction.description;
    amountInput.value = transaction.amount;
    typeInput.value = transaction.type;
    categoryInput.value = transaction.category;
    dateInput.value = transaction.date;
    submitButton.textContent = "Save changes";
    cancelEditButton.hidden = false;
    clearErrors();
    document.querySelector("#form-heading").scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

cancelEditButton.addEventListener("click", resetForm);
filterSelect.addEventListener("change", renderTransactions);
searchInput.addEventListener("input", renderTransactions);

saveBudgetButton.addEventListener("click", () => {
  const budget = Number(budgetInput.value);
  if (!Number.isFinite(budget) || budget <= 0) {
    budgetInput.classList.add("invalid");
    budgetInput.focus();
    return;
  }
  budgetInput.classList.remove("invalid");
  localStorage.setItem(BUDGET_KEY, budget.toFixed(2));
  renderInsights();
});

exportButton.addEventListener("click", () => {
  if (transactions.length === 0) {
    window.alert("There are no transactions to export.");
    return;
  }

  const headings = ["Description", "Amount", "Type", "Category", "Date"];
  const rows = transactions.map((transaction) => [
    transaction.description,
    transaction.amount,
    transaction.type,
    transaction.category,
    transaction.date
  ]);
  const csv = [headings, ...rows]
    .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "nyxii-pocket-transactions.csv";
  link.click();
  URL.revokeObjectURL(url);
});

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isDark = theme === "dark";
  themeIcon.textContent = isDark ? "\u2600" : "\u263D";
  themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
  localStorage.setItem(THEME_KEY, theme);
}

themeToggle.addEventListener("click", () => {
  const currentTheme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  applyTheme(currentTheme === "dark" ? "light" : "dark");
});

const savedTheme = localStorage.getItem(THEME_KEY);
const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
applyTheme(savedTheme || preferredTheme);
dateInput.value = new Date().toISOString().slice(0, 10);
budgetInput.value = localStorage.getItem(BUDGET_KEY) || "";

const hour = new Date().getHours();
const greeting = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
document.querySelector("#day-greeting").textContent = greeting;
document.querySelector("#today-date").textContent =
  new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric"
  }).format(new Date());
render();
