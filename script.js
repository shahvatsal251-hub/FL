let stocks = [];

const stockGrid = document.getElementById("stockGrid");
const tickerStrip = document.getElementById("tickerStrip");
const selectedStockName = document.getElementById("selectedStockName");
const livePrice = document.getElementById("livePrice");
const liveChange = document.getElementById("liveChange");
const forecastSignal = document.getElementById("forecastSignal");
const forecastConfidence = document.getElementById("forecastConfidence");
const forecastRange = document.getElementById("forecastRange");
const forecastBias = document.getElementById("forecastBias");
const forecastPoints = document.getElementById("forecastPoints");
const snapshotName = document.getElementById("snapshotName");
const snapshotExchange = document.getElementById("snapshotExchange");
const snapshotPrice = document.getElementById("snapshotPrice");
const snapshotHigh = document.getElementById("snapshotHigh");
const snapshotLow = document.getElementById("snapshotLow");
const snapshotVolume = document.getElementById("snapshotVolume");
const companySummary = document.getElementById("companySummary");
const heroPanel = document.getElementById("heroPanel");
const graphStatus = document.getElementById("graphStatus");
const graphRange = document.getElementById("graphRange");
const graphPulse = document.getElementById("graphPulse");
const graphPulseCopy = document.getElementById("graphPulseCopy");
const chartLink = document.getElementById("chartLink");

const canvas = document.getElementById("liveChart");
const ctx = canvas.getContext("2d");

let selectedStockId = "";
let series = [];
let liveInterval;
let refreshInterval;

function estimatePreviousClose(stock) {
  const divisor = 1 + (Number(stock.change || 0) / 100);
  if (!Number.isFinite(divisor) || divisor === 0) {
    return Number(stock.price || 0);
  }

  return Number((stock.price / divisor).toFixed(2));
}

function hydrateStocks(nextStocks) {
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

function renderStockCards() {
  stockGrid.innerHTML = stocks.map((stock) => `
    <article class="stock-card ${stock.id === selectedStockId ? "active" : ""}" data-stock-id="${stock.id}">
      <div class="stock-card-header">
        <span>${stock.exchange}</span>
        <strong class="${stock.liveChange >= 0 ? "positive" : "negative"}">${stock.liveChange >= 0 ? "+" : ""}${stock.liveChange.toFixed(2)}%</strong>
      </div>
      <h3>${stock.symbol}</h3>
      <p>${stock.name}</p>
      <div class="stock-price">${formatINR(stock.livePrice)}</div>
      <div class="stock-card-footer">
        <span>Tap to inspect</span>
        <span>${stock.forecast.signal}</span>
      </div>
    </article>
  `).join("");

  stockGrid.querySelectorAll(".stock-card").forEach((card) => {
    card.addEventListener("click", () => {
      selectedStockId = card.dataset.stockId;
      const stock = getSelectedStock();
      series = [...stock.baseSeries];
      renderStockCards();
      renderTickerStrip();
      updatePanels();
      startLiveUpdates();
    });
  });
}

function renderTickerStrip() {
  tickerStrip.innerHTML = stocks.map((stock) => `
    <div class="ticker-pill">${stock.symbol} <strong class="${stock.liveChange >= 0 ? "positive" : "negative"}">${stock.liveChange >= 0 ? "+" : ""}${stock.liveChange.toFixed(2)}%</strong></div>
  `).join("");
}

function getSelectedStock() {
  return stocks.find((stock) => stock.id === selectedStockId);
}

function updatePanels() {
  const stock = getSelectedStock();
  if (!stock) {
    return;
  }

  selectedStockName.textContent = stock.name;
  livePrice.textContent = formatINR(stock.livePrice);
  liveChange.textContent = `${stock.liveChange >= 0 ? "+" : ""}${stock.liveChange.toFixed(2)}% live`;
  liveChange.className = stock.liveChange >= 0 ? "positive" : "negative";

  forecastSignal.textContent = stock.forecast.signal;
  forecastConfidence.textContent = `${stock.forecast.confidence}% confidence`;
  forecastRange.textContent = stock.forecast.range;
  forecastBias.textContent = stock.forecast.bias;
  forecastPoints.innerHTML = stock.forecast.points.map((point) => `<li>${point}</li>`).join("");

  snapshotName.textContent = stock.name;
  snapshotExchange.textContent = stock.exchange;
  snapshotPrice.textContent = formatINR(stock.livePrice);
  snapshotHigh.textContent = formatINR(stock.liveHigh);
  snapshotLow.textContent = formatINR(stock.liveLow);
  snapshotVolume.textContent = stock.volume;
  companySummary.textContent = stock.summary;
  graphStatus.textContent = "Streaming";
  graphRange.textContent = `${formatINR(stock.liveLow)} - ${formatINR(stock.liveHigh)}`;
  graphPulse.textContent = stock.liveChange >= 0 ? "Buyers in control" : "Pressure building";
  graphPulseCopy.textContent = stock.liveChange >= 0
    ? "Momentum remains constructive with measured upside pressure."
    : "Sellers are leaning on the tape, though support is still nearby.";
  if (chartLink) {
    chartLink.href = `/graph.html?stock=${stock.id}`;
  }

  drawChart(series);
}

function drawChart(dataPoints) {
  const { width, height } = canvas;
  const padding = { top: 20, right: 22, bottom: 34, left: 18 };
  const min = Math.min(...dataPoints) - 8;
  const max = Math.max(...dataPoints) + 8;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  ctx.clearRect(0, 0, width, height);

  const gradient = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
  gradient.addColorStop(0, "rgba(95, 224, 183, 0.32)");
  gradient.addColorStop(1, "rgba(95, 224, 183, 0)");

  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const y = padding.top + (plotHeight / 3) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(255,255,255,0.62)";
  ctx.font = "12px Space Grotesk";
  ctx.fillText(formatINR(max).replace(".00", ""), padding.left, 14);
  ctx.fillText(formatINR(min).replace(".00", ""), padding.left, height - 8);

  ctx.beginPath();
  dataPoints.forEach((point, index) => {
    const x = padding.left + (plotWidth / (dataPoints.length - 1)) * index;
    const y = padding.top + ((max - point) / (max - min || 1)) * plotHeight;

    if (index === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });

  ctx.lineWidth = 3;
  ctx.strokeStyle = "#5fe0b7";
  ctx.stroke();

  ctx.lineTo(width - padding.right, height - padding.bottom);
  ctx.lineTo(padding.left, height - padding.bottom);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.beginPath();
  dataPoints.forEach((point, index) => {
    const x = padding.left + (plotWidth / (dataPoints.length - 1)) * index;
    const y = padding.top + ((max - point) / (max - min || 1)) * plotHeight;

    if (index === dataPoints.length - 1) {
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    }
  });
  ctx.fillStyle = "#f7f1e9";
  ctx.fill();
}

function tickLiveData() {
  if (!stocks.length) {
    return;
  }

  stocks = stocks.map((stock) => {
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

  const stock = getSelectedStock();
  if (!stock) {
    return;
  }

  series.push(stock.livePrice);
  if (series.length > 16) {
    series.shift();
  }

  renderStockCards();
  renderTickerStrip();
  updatePanels();
}

function startLiveUpdates() {
  if (liveInterval) {
    clearInterval(liveInterval);
  }

  tickLiveData();
  liveInterval = setInterval(tickLiveData, 1000);
}

function setupPanelHoverEffect() {
  if (!heroPanel) {
    return;
  }

  heroPanel.addEventListener("pointermove", (event) => {
    const rect = heroPanel.getBoundingClientRect();
    const offsetX = event.clientX - rect.left;
    const offsetY = event.clientY - rect.top;
    const rotateY = ((offsetX / rect.width) - 0.5) * 8;
    const rotateX = (0.5 - (offsetY / rect.height)) * 6;

    heroPanel.style.transform = `translateY(-12px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;
  });

  heroPanel.addEventListener("pointerleave", () => {
    heroPanel.style.transform = "";
  });
}

async function loadStocks() {
  const response = await fetch("/api/stocks");

  if (!response.ok) {
    throw new Error("Unable to load stock data");
  }

  const payload = await response.json();
  const nextStocks = payload.stocks || [];

  if (!nextStocks.length) {
    throw new Error("No stocks available");
  }

  const previousSelection = selectedStockId;
  stocks = hydrateStocks(nextStocks);
  selectedStockId = stocks.some((stock) => stock.id === previousSelection) ? previousSelection : stocks[0].id;
  series = [...getSelectedStock().baseSeries];
  renderStockCards();
  renderTickerStrip();
  updatePanels();
  startLiveUpdates();
  setupPanelHoverEffect();
}

function startAutoRefresh() {
  if (refreshInterval) {
    clearInterval(refreshInterval);
  }

  refreshInterval = setInterval(() => {
    loadStocks().catch((error) => console.error(error));
  }, 60000);
}

loadStocks().catch((error) => {
  console.error(error);
  stockGrid.innerHTML = `
    <article class="stock-card active">
      <h3>Unable to load stock data</h3>
      <p>Please make sure the backend server is running, then refresh the page.</p>
    </article>
  `;
});

startAutoRefresh();
