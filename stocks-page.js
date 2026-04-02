const exploreStockGrid = document.getElementById("exploreStockGrid");
const exploreName = document.getElementById("exploreName");
const exploreExchange = document.getElementById("exploreExchange");
const explorePrice = document.getElementById("explorePrice");
const exploreChange = document.getElementById("exploreChange");
const exploreHigh = document.getElementById("exploreHigh");
const exploreLow = document.getElementById("exploreLow");
const exploreVolume = document.getElementById("exploreVolume");
const exploreSignal = document.getElementById("exploreSignal");
const exploreSummary = document.getElementById("exploreSummary");

let exploreStocks = [];
let selectedExploreId = "";
let exploreRefreshInterval;
let exploreLiveInterval;

function estimatePreviousClose(stock) {
  const divisor = 1 + (Number(stock.change || 0) / 100);
  if (!Number.isFinite(divisor) || divisor === 0) {
    return Number(stock.price || 0);
  }

  return Number((stock.price / divisor).toFixed(2));
}

function hydrateExploreStocks(nextStocks) {
  return nextStocks.map((stock) => ({
    ...stock,
    previousClose: estimatePreviousClose(stock),
    livePrice: Number(stock.price),
    liveHigh: Number(stock.high),
    liveLow: Number(stock.low),
    liveChange: Number(stock.change)
  }));
}

function formatINR(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);
}

function getSelectedExploreStock() {
  return exploreStocks.find((stock) => stock.id === selectedExploreId);
}

function renderExploreGrid() {
  exploreStockGrid.innerHTML = exploreStocks.map((stock) => `
    <article class="stock-card ${stock.id === selectedExploreId ? "active" : ""}" data-stock-id="${stock.id}">
      <div class="stock-card-header">
        <span>${stock.exchange}</span>
        <strong class="${stock.liveChange >= 0 ? "positive" : "negative"}">${stock.liveChange >= 0 ? "+" : ""}${stock.liveChange.toFixed(2)}%</strong>
      </div>
      <h3>${stock.symbol}</h3>
      <p>${stock.name}</p>
      <div class="stock-price">${formatINR(stock.livePrice)}</div>
      <div class="stock-card-footer">
        <span>Open details</span>
        <span>${stock.forecast.signal}</span>
      </div>
    </article>
  `).join("");

  exploreStockGrid.querySelectorAll(".stock-card").forEach((card) => {
    card.addEventListener("click", () => {
      selectedExploreId = card.dataset.stockId;
      renderExploreGrid();
      updateExplorePanel();
    });
  });
}

function updateExplorePanel() {
  const stock = getSelectedExploreStock();
  if (!stock) {
    return;
  }

  exploreName.textContent = stock.name;
  exploreExchange.textContent = stock.exchange;
  explorePrice.textContent = formatINR(stock.livePrice);
  exploreChange.textContent = `${stock.liveChange >= 0 ? "+" : ""}${stock.liveChange.toFixed(2)}%`;
  exploreChange.className = stock.liveChange >= 0 ? "positive" : "negative";
  exploreHigh.textContent = formatINR(stock.liveHigh);
  exploreLow.textContent = formatINR(stock.liveLow);
  exploreVolume.textContent = stock.volume;
  exploreSignal.textContent = stock.forecast.signal;
  exploreSummary.textContent = stock.summary;
}

function tickExploreStocks() {
  if (!exploreStocks.length) {
    return;
  }

  exploreStocks = exploreStocks.map((stock) => {
    const referencePrice = Number(stock.livePrice || stock.price);
    const drift = (Math.random() - 0.48) * (referencePrice * 0.0012);
    const floor = stock.previousClose * 0.94;
    const ceiling = stock.previousClose * 1.06;
    const nextPrice = Math.min(ceiling, Math.max(floor, referencePrice + drift));
    const livePriceValue = Number(nextPrice.toFixed(2));
    const liveChangeValue = Number((((livePriceValue - stock.previousClose) / stock.previousClose) * 100).toFixed(2));

    return {
      ...stock,
      livePrice: livePriceValue,
      liveHigh: Number(Math.max(stock.liveHigh, livePriceValue).toFixed(2)),
      liveLow: Number(Math.min(stock.liveLow, livePriceValue).toFixed(2)),
      liveChange: liveChangeValue
    };
  });

  renderExploreGrid();
  updateExplorePanel();
}

async function initExplorePage() {
  const response = await fetch("/api/stocks");
  const payload = await response.json();
  const nextStocks = payload.stocks || [];
  const previousSelection = selectedExploreId;
  exploreStocks = hydrateExploreStocks(nextStocks);
  selectedExploreId = exploreStocks.some((stock) => stock.id === previousSelection) ? previousSelection : exploreStocks[0]?.id || "";
  renderExploreGrid();
  updateExplorePanel();
}

function startExploreRefresh() {
  if (exploreRefreshInterval) {
    clearInterval(exploreRefreshInterval);
  }

  exploreRefreshInterval = setInterval(() => {
    initExplorePage().catch(() => {});
  }, 60000);
}

function startExploreLiveUpdates() {
  if (exploreLiveInterval) {
    clearInterval(exploreLiveInterval);
  }

  tickExploreStocks();
  exploreLiveInterval = setInterval(tickExploreStocks, 1000);
}

initExplorePage().catch(() => {
  exploreStockGrid.innerHTML = `
    <article class="stock-card active">
      <h3>Unable to load stocks</h3>
      <p>Please refresh the page after restarting the backend server.</p>
    </article>
  `;
});

startExploreRefresh();
startExploreLiveUpdates();
