const bigGraph = document.getElementById("bigGraph");
const bigCtx = bigGraph.getContext("2d");
const graphPageTitle = document.getElementById("graphPageTitle");
const graphPagePrice = document.getElementById("graphPagePrice");
const graphPageChange = document.getElementById("graphPageChange");
const graphPageRange = document.getElementById("graphPageRange");
const graphPageVolume = document.getElementById("graphPageVolume");
const graphPageSignal = document.getElementById("graphPageSignal");
const miniGraphGrid = document.getElementById("miniGraphGrid");

let graphStocks = [];
let selectedGraphId = "";
let graphRefreshInterval;
let graphTickInterval;

function formatINR(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);
}

function getQuerySelectedId() {
  const params = new URLSearchParams(window.location.search);
  return params.get("stock");
}

function getSelectedGraphStock() {
  return graphStocks.find((stock) => stock.id === selectedGraphId);
}

function drawLineChart(ctx, canvas, dataPoints, options = {}) {
  const { accent = "#5fe0b7", fillTop = "rgba(95, 224, 183, 0.28)", fillBottom = "rgba(95, 224, 183, 0)" } = options;
  const { width, height } = canvas;
  const padding = { top: 18, right: 18, bottom: 24, left: 18 };
  const min = Math.min(...dataPoints) - 8;
  const max = Math.max(...dataPoints) + 8;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1;

  for (let i = 0; i < 4; i += 1) {
    const y = padding.top + (plotHeight / 3) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
  }

  const gradient = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
  gradient.addColorStop(0, fillTop);
  gradient.addColorStop(1, fillBottom);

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
  ctx.strokeStyle = accent;
  ctx.stroke();

  ctx.lineTo(width - padding.right, height - padding.bottom);
  ctx.lineTo(padding.left, height - padding.bottom);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();
}

function updateMainGraph() {
  const stock = getSelectedGraphStock();
  graphPageTitle.textContent = stock.name;
  graphPagePrice.textContent = formatINR(stock.price);
  graphPageChange.textContent = `${stock.change >= 0 ? "+" : ""}${stock.change.toFixed(2)}% live`;
  graphPageChange.className = stock.change >= 0 ? "positive" : "negative";
  graphPageRange.textContent = `${formatINR(stock.low)} - ${formatINR(stock.high)}`;
  graphPageVolume.textContent = stock.volume;
  graphPageSignal.textContent = stock.forecast.signal;

  drawLineChart(bigCtx, bigGraph, stock.baseSeries, {
    accent: stock.change >= 0 ? "#63e6be" : "#ff8f7a",
    fillTop: stock.change >= 0 ? "rgba(99, 230, 190, 0.28)" : "rgba(255, 143, 122, 0.28)",
    fillBottom: stock.change >= 0 ? "rgba(99, 230, 190, 0)" : "rgba(255, 143, 122, 0)"
  });
}

function renderMiniGraphs() {
  const others = graphStocks.filter((stock) => stock.id !== selectedGraphId);

  miniGraphGrid.innerHTML = others.map((stock) => `
    <article class="mini-graph-card" data-stock-id="${stock.id}">
      <div class="stock-card-header">
        <div>
          <strong>${stock.symbol}</strong>
          <p>${stock.name}</p>
        </div>
        <span class="${stock.change >= 0 ? "positive" : "negative"}">${stock.change >= 0 ? "+" : ""}${stock.change.toFixed(2)}%</span>
      </div>
      <canvas class="mini-graph-canvas" width="280" height="120" data-canvas-stock="${stock.id}" aria-label="${stock.name} mini graph"></canvas>
    </article>
  `).join("");

  miniGraphGrid.querySelectorAll(".mini-graph-card").forEach((card) => {
    card.addEventListener("click", () => {
      selectedGraphId = card.dataset.stockId;
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set("stock", selectedGraphId);
      window.history.replaceState({}, "", nextUrl);
      updateMainGraph();
      renderMiniGraphs();
    });
  });

  miniGraphGrid.querySelectorAll(".mini-graph-canvas").forEach((canvas) => {
    const stock = graphStocks.find((item) => item.id === canvas.dataset.canvasStock);
    const ctx = canvas.getContext("2d");
    drawLineChart(ctx, canvas, stock.baseSeries, {
      accent: stock.change >= 0 ? "#63e6be" : "#ff8f7a",
      fillTop: stock.change >= 0 ? "rgba(99, 230, 190, 0.18)" : "rgba(255, 143, 122, 0.18)",
      fillBottom: stock.change >= 0 ? "rgba(99, 230, 190, 0)" : "rgba(255, 143, 122, 0)"
    });
  });
}

async function initGraphPage() {
  const response = await fetch("/api/stocks");
  const payload = await response.json();
  const nextStocks = payload.stocks || [];
  const requested = getQuerySelectedId();
  const previousSelection = selectedGraphId || requested;
  graphStocks = nextStocks.map((stock) => ({
    ...stock,
    baseSeries: [...stock.baseSeries]
  }));
  selectedGraphId = graphStocks.some((stock) => stock.id === previousSelection) ? previousSelection : graphStocks[0]?.id || "";
  updateMainGraph();
  renderMiniGraphs();
}

function startGraphRefresh() {
  if (graphRefreshInterval) {
    clearInterval(graphRefreshInterval);
  }

  graphRefreshInterval = setInterval(() => {
    initGraphPage().catch(() => {});
  }, 60000);
}

function buildLiveGraphForecast(series, latestPrice) {
  const sma5 = series.slice(-5).reduce((sum, item) => sum + item, 0) / Math.min(series.slice(-5).length, 5);
  const sma10 = series.slice(-10).reduce((sum, item) => sum + item, 0) / Math.min(series.slice(-10).length, 10);
  if (latestPrice > sma5 && sma5 >= sma10) {
    return "Bullish Momentum";
  }

  if (latestPrice < sma5 && sma5 <= sma10) {
    return "Bearish Pressure";
  }

  return "Neutral Bias";
}

function tickGraphPage() {
  graphStocks = graphStocks.map((stock) => {
    const nextSeries = [...stock.baseSeries];
    const drift = (Math.random() - 0.48) * Math.max(stock.price * 0.0018, 1);
    const nextPrice = Number((nextSeries[nextSeries.length - 1] + drift).toFixed(2));

    nextSeries.push(nextPrice);
    if (nextSeries.length > 18) {
      nextSeries.shift();
    }

    const base = nextSeries[0];
    const nextHigh = Math.max(stock.high, nextPrice);
    const nextLow = Math.min(stock.low, nextPrice);

    return {
      ...stock,
      price: nextPrice,
      change: Number((((nextPrice - base) / base) * 100).toFixed(2)),
      high: Number(nextHigh.toFixed(2)),
      low: Number(nextLow.toFixed(2)),
      baseSeries: nextSeries,
      forecast: {
        ...stock.forecast,
        signal: buildLiveGraphForecast(nextSeries, nextPrice)
      }
    };
  });

  updateMainGraph();
  renderMiniGraphs();
}

function startGraphTicker() {
  if (graphTickInterval) {
    clearInterval(graphTickInterval);
  }

  graphTickInterval = setInterval(() => {
    if (graphStocks.length) {
      tickGraphPage();
    }
  }, 3500);
}

initGraphPage().catch(() => {
  miniGraphGrid.innerHTML = `
    <article class="mini-graph-card">
      <strong>Unable to load graph data</strong>
    </article>
  `;
});

startGraphRefresh();
startGraphTicker();
