const forecastBoard = document.getElementById("forecastBoard");
const forecastBoardNote = document.getElementById("forecastBoardNote");

let forecastRefreshInterval;
let forecastTickInterval;
let forecastStocks = [];

function formatINR(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);
}

function buildLiveForecastFromSeries(series, latestPrice) {
  const last = latestPrice;
  const shortSeries = series.slice(-5);
  const mediumSeries = series.slice(-10);
  const sma5 = shortSeries.reduce((sum, item) => sum + item, 0) / shortSeries.length;
  const sma10 = mediumSeries.reduce((sum, item) => sum + item, 0) / mediumSeries.length;
  const recentBase = series[Math.max(0, series.length - 4)];
  const momentum = ((last - recentBase) / recentBase) * 100;
  const avgStep = series.slice(1).reduce((sum, item, index) => sum + Math.abs(item - series[index]), 0) / Math.max(series.length - 1, 1);
  const volatility = Math.max(avgStep, last * 0.0045);
  const bullish = last > sma5 && sma5 >= sma10;
  const bearish = last < sma5 && sma5 <= sma10;
  const confidence = Math.max(54, Math.min(87, Math.round(60 + Math.abs(momentum) * 5 + Math.abs(sma5 - sma10) / last * 320)));
  const tilt = bullish ? 1 : bearish ? -1 : 0;
  const low = last - volatility + (tilt * volatility * 0.2);
  const high = last + volatility + (tilt * volatility * 0.2);

  if (bullish) {
    return {
      signal: "Bullish Momentum",
      confidence,
      range: `INR ${low.toFixed(0)} - INR ${high.toFixed(0)}`,
      bias: "Upside bias",
      points: [
        "Price is tracking above the short-term trend line.",
        "Momentum remains positive versus the recent sessions.",
        "The live-style range widens or tightens with current movement."
      ]
    };
  }

  if (bearish) {
    return {
      signal: "Bearish Pressure",
      confidence,
      range: `INR ${low.toFixed(0)} - INR ${high.toFixed(0)}`,
      bias: "Cautious downside",
      points: [
        "Price is slipping under the short-term average.",
        "Recent movement shows sellers keeping the upper hand.",
        "The projected range adapts with current downside pressure."
      ]
    };
  }

  return {
    signal: "Neutral Bias",
    confidence,
    range: `INR ${low.toFixed(0)} - INR ${high.toFixed(0)}`,
    bias: "Sideways movement",
    points: [
      "Price is hovering near the short-term average.",
      "Momentum is mixed rather than strongly directional.",
      "The range updates live while the board waits for a clearer breakout."
    ]
  };
}

function renderForecastBoard() {
  forecastBoard.innerHTML = forecastStocks.map((stock) => `
    <article class="insight-panel forecast-card">
      <div class="panel-title-row">
        <div>
          <p class="panel-label">${stock.exchange} | ${stock.symbol}</p>
          <h3>${stock.name}</h3>
        </div>
        <span class="confidence-badge">${stock.forecast.confidence}% confidence</span>
      </div>

      <div class="forecast-range">
        <div>
          <span>Signal</span>
          <strong>${stock.forecast.signal}</strong>
        </div>
        <div>
          <span>Range</span>
          <strong>${stock.forecast.range}</strong>
        </div>
      </div>

      <p class="forecast-bias">${stock.forecast.bias}</p>
      <p class="live-price-row">
        <strong>${formatINR(stock.price)}</strong>
        <span class="${stock.change >= 0 ? "positive" : "negative"}">${stock.change >= 0 ? "+" : ""}${stock.change.toFixed(2)}%</span>
      </p>
      <ul class="forecast-points">
        ${stock.forecast.points.map((point) => `<li>${point}</li>`).join("")}
      </ul>
      <div class="forecast-card-footer">
        <a class="secondary-button button-link" href="/stocks.html">Explore stock</a>
      </div>
    </article>
  `).join("");
}

function tickForecastBoard() {
  forecastStocks = forecastStocks.map((stock) => {
    const baseSeries = [...stock.baseSeries];
    const drift = (Math.random() - 0.48) * Math.max(stock.price * 0.0018, 1);
    const nextPrice = Number((baseSeries[baseSeries.length - 1] + drift).toFixed(2));
    baseSeries.push(nextPrice);
    if (baseSeries.length > 18) {
      baseSeries.shift();
    }

    const previousPrice = stock.price;
    const change = Number((((nextPrice - baseSeries[0]) / baseSeries[0]) * 100).toFixed(2));

    return {
      ...stock,
      price: nextPrice,
      high: Math.max(stock.high, nextPrice),
      low: Math.min(stock.low, nextPrice),
      change,
      baseSeries,
      forecast: buildLiveForecastFromSeries(baseSeries, nextPrice),
      lastMove: Number((nextPrice - previousPrice).toFixed(2))
    };
  });

  renderForecastBoard();
}

async function loadForecastBoard() {
  const payload = await window.fetchMarketWeaveStocks();
  forecastStocks = (payload.stocks || []).map((stock) => ({
    ...stock,
    baseSeries: [...stock.baseSeries]
  }));

  const sourceLabel = payload.source === "alpha_vantage"
    ? "Live market feed connected"
    : payload.source === "browser_fallback"
      ? "Bundled browser fallback feed active"
      : "Demo fallback feed active";
  const warningLabel = payload.warning ? ` ${payload.warning}` : "";
  forecastBoardNote.textContent = `${sourceLabel}. Forecast cards animate between refreshes.${warningLabel}`;
  renderForecastBoard();
}

function startForecastRefresh() {
  if (forecastRefreshInterval) {
    clearInterval(forecastRefreshInterval);
  }

  forecastRefreshInterval = setInterval(() => {
    loadForecastBoard().catch(() => {});
  }, 60000);
}

function startForecastTicker() {
  if (forecastTickInterval) {
    clearInterval(forecastTickInterval);
  }

  forecastTickInterval = setInterval(() => {
    if (forecastStocks.length) {
      tickForecastBoard();
    }
  }, 3500);
}

loadForecastBoard().catch(() => {
  forecastBoard.innerHTML = `
    <article class="insight-panel forecast-card">
      <h3>Unable to load forecasts</h3>
      <p class="company-summary">Please refresh the page after restarting the backend server.</p>
    </article>
  `;
  forecastBoardNote.textContent = "Live forecast board could not load.";
});

startForecastRefresh();
startForecastTicker();
