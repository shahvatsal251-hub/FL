const http = require("http");
const fs = require("fs");
const path = require("path");
const { stockCatalog, fallbackStocks } = require("./data");

function loadLocalEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim().replace(/^"(.*)"$/, "$1");
    if (key && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadLocalEnv();

const PORT = process.env.PORT || 3000;
const root = __dirname;
const ALPHA_VANTAGE_API_KEY = process.env.ALPHA_VANTAGE_API_KEY;
const API_BASE = "https://www.alphavantage.co/query";
const CACHE_TTL_MS = 60 * 1000;

const stockCache = {
  fetchedAt: 0,
  payload: null,
  pending: null
};

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml"
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendJson(res, 404, { error: "File not found" });
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": mimeTypes[extension] || "application/octet-stream"
    });
    res.end(content);
  });
}

function formatVolume(value) {
  const numeric = Number(value || 0);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return "N/A";
  }

  if (numeric >= 1_000_000_000) {
    return `${(numeric / 1_000_000_000).toFixed(1)}B`;
  }

  if (numeric >= 1_000_000) {
    return `${(numeric / 1_000_000).toFixed(1)}M`;
  }

  if (numeric >= 1_000) {
    return `${(numeric / 1_000).toFixed(1)}K`;
  }

  return `${numeric}`;
}

function formatRange(low, high) {
  return `INR ${low.toFixed(2)} - INR ${high.toFixed(2)}`;
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
}

function buildForecast(closes, highs, lows) {
  const latestClose = closes[closes.length - 1];
  const sma5 = average(closes.slice(-5));
  const sma10 = average(closes.slice(-10));
  const lookbackClose = closes[Math.max(0, closes.length - 4)];
  const momentum = ((latestClose - lookbackClose) / lookbackClose) * 100;
  const avgRange = average(highs.map((high, index) => high - lows[index]));
  const bullish = latestClose > sma5 && sma5 >= sma10;
  const bearish = latestClose < sma5 && sma5 <= sma10;
  const direction = bullish ? 1 : bearish ? -1 : 0;
  const rangeHalf = Math.max(avgRange * 0.55, latestClose * 0.0065);
  const predictedLow = latestClose - rangeHalf + (direction * rangeHalf * 0.25);
  const predictedHigh = latestClose + rangeHalf + (direction * rangeHalf * 0.25);
  const confidence = Math.max(56, Math.min(84, Math.round(62 + Math.abs(momentum) * 4 + Math.abs(sma5 - sma10) / latestClose * 250)));

  if (bullish) {
    return {
      signal: "Bullish Momentum",
      confidence,
      range: formatRange(predictedLow, predictedHigh),
      bias: "Upside bias",
      points: [
        "Recent closes are holding above the short-term average.",
        "Momentum is positive versus the last few sessions.",
        "The projected range still assumes normal day-to-day volatility."
      ]
    };
  }

  if (bearish) {
    return {
      signal: "Bearish Pressure",
      confidence,
      range: formatRange(predictedLow, predictedHigh),
      bias: "Cautious downside",
      points: [
        "Price is trading below its short-term trend line.",
        "Recent sessions show weaker follow-through from buyers.",
        "The forecast assumes the current pressure continues into the next session."
      ]
    };
  }

  return {
    signal: "Neutral Bias",
    confidence,
    range: formatRange(predictedLow, predictedHigh),
    bias: "Sideways movement",
    points: [
      "Price is moving close to its short-term average.",
      "Momentum is balanced rather than strongly directional.",
      "The next session may stay range-bound unless volume expands."
    ]
  };
}

async function fetchDailySeries(providerSymbol) {
  const url = new URL(API_BASE);
  url.searchParams.set("function", "TIME_SERIES_DAILY");
  url.searchParams.set("symbol", providerSymbol);
  url.searchParams.set("outputsize", "compact");
  url.searchParams.set("apikey", ALPHA_VANTAGE_API_KEY);

  const response = await fetch(url, {
    headers: {
      "User-Agent": "StockPulse/1.0"
    }
  });

  if (!response.ok) {
    throw new Error(`Alpha Vantage request failed with status ${response.status}`);
  }

  const payload = await response.json();
  if (payload["Error Message"] || payload.Information || payload.Note) {
    throw new Error(payload["Error Message"] || payload.Information || payload.Note);
  }

  return payload;
}

function normalizeStock(meta, payload) {
  const series = payload["Time Series (Daily)"];
  const dates = Object.keys(series || {}).sort();
  if (dates.length < 12) {
    throw new Error(`Not enough history for ${meta.symbol}`);
  }

  const recentDates = dates.slice(-12);
  const recentCandles = recentDates.map((date) => {
    const candle = series[date];
    return {
      date,
      high: Number(candle["2. high"]),
      low: Number(candle["3. low"]),
      close: Number(candle["4. close"]),
      volume: Number(candle["5. volume"])
    };
  });

  const latest = recentCandles[recentCandles.length - 1];
  const previous = recentCandles[recentCandles.length - 2];
  const closes = recentCandles.map((candle) => candle.close);
  const highs = recentCandles.map((candle) => candle.high);
  const lows = recentCandles.map((candle) => candle.low);

  return {
    id: meta.id,
    symbol: meta.symbol,
    name: meta.name,
    exchange: meta.exchange,
    price: Number(latest.close.toFixed(2)),
    change: Number((((latest.close - previous.close) / previous.close) * 100).toFixed(2)),
    high: Number(latest.high.toFixed(2)),
    low: Number(latest.low.toFixed(2)),
    volume: formatVolume(latest.volume),
    summary: meta.summary,
    forecast: buildForecast(closes, highs, lows),
    baseSeries: closes.map((close) => Number(close.toFixed(2))),
    asOfDate: latest.date
  };
}

async function fetchLiveStocks() {
  const stocks = [];

  for (const meta of stockCatalog) {
    const payload = await fetchDailySeries(meta.providerSymbol);
    stocks.push(normalizeStock(meta, payload));
  }

  return {
    stocks,
    source: "alpha_vantage",
    lastUpdated: new Date().toISOString()
  };
}

async function getStocksPayload() {
  const useCache = stockCache.payload && (Date.now() - stockCache.fetchedAt < CACHE_TTL_MS);
  if (useCache) {
    return stockCache.payload;
  }

  if (!ALPHA_VANTAGE_API_KEY) {
    return {
      stocks: fallbackStocks,
      source: "fallback",
      lastUpdated: new Date().toISOString(),
      warning: "ALPHA_VANTAGE_API_KEY is not configured."
    };
  }

  if (!stockCache.pending) {
    stockCache.pending = fetchLiveStocks()
      .then((payload) => {
        stockCache.payload = payload;
        stockCache.fetchedAt = Date.now();
        return payload;
      })
      .catch((error) => {
        if (stockCache.payload) {
          return {
            ...stockCache.payload,
            warning: `Using cached data because live refresh failed: ${error.message}`
          };
        }

        return {
          stocks: fallbackStocks,
          source: "fallback",
          lastUpdated: new Date().toISOString(),
          warning: `Using fallback data because live refresh failed: ${error.message}`
        };
      })
      .finally(() => {
        stockCache.pending = null;
      });
  }

  return stockCache.pending;
}

const server = http.createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url, `http://${req.headers.host}`);
    const pathname = requestUrl.pathname;

    if (pathname === "/api/stocks") {
      const payload = await getStocksPayload();
      sendJson(res, 200, payload);
      return;
    }

    if (pathname.startsWith("/api/stocks/")) {
      const stockId = pathname.split("/").pop();
      const payload = await getStocksPayload();
      const stock = payload.stocks.find((item) => item.id === stockId);

      if (!stock) {
        sendJson(res, 404, { error: "Stock not found" });
        return;
      }

      sendJson(res, 200, {
        stock,
        source: payload.source,
        lastUpdated: payload.lastUpdated,
        warning: payload.warning
      });
      return;
    }

    const safePath = pathname === "/" ? "/index.html" : pathname;
    const resolved = path.join(root, safePath);

    if (!resolved.startsWith(root)) {
      sendJson(res, 403, { error: "Forbidden" });
      return;
    }

    serveFile(res, resolved);
  } catch (error) {
    sendJson(res, 500, { error: error.message });
  }
});

server.listen(PORT, () => {
  console.log(`MarketWeave server running at http://localhost:${PORT}`);
});
