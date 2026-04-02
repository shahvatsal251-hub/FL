(function () {
  const fallbackStocks = [
    {
      id: "reliance",
      symbol: "RELIANCE",
      name: "Reliance Industries",
      exchange: "BSE",
      price: 2945.3,
      change: 1.24,
      high: 2971.4,
      low: 2912.2,
      volume: "8.1M",
      summary: "Energy-to-retail heavyweight with strong index influence and broad investor interest.",
      forecast: {
        signal: "Bullish Momentum",
        confidence: 74,
        range: "INR 2,930 - INR 2,985",
        bias: "Moderate upside",
        points: [
          "Price remains above the short-term moving average.",
          "Volume trend suggests buyers are still active.",
          "Momentum is healthy, but upside looks measured rather than explosive."
        ]
      },
      baseSeries: [2870, 2878, 2882, 2889, 2898, 2906, 2914, 2911, 2919, 2928, 2936, 2943],
      asOfDate: "2026-03-30"
    },
    {
      id: "tcs",
      symbol: "TCS",
      name: "Tata Consultancy Services",
      exchange: "BSE",
      price: 4018.55,
      change: 0.82,
      high: 4042.2,
      low: 3988.7,
      volume: "3.4M",
      summary: "Large-cap IT leader known for stable earnings, export exposure, and defensive appeal.",
      forecast: {
        signal: "Steady Uptrend",
        confidence: 68,
        range: "INR 3,998 - INR 4,045",
        bias: "Gradual upside",
        points: [
          "Trend is positive, though price expansion is controlled.",
          "Recent candles show buyers stepping in on small dips.",
          "Momentum is supportive but not overheated."
        ]
      },
      baseSeries: [3940, 3946, 3958, 3962, 3970, 3978, 3984, 3996, 4003, 4009, 4015, 4019],
      asOfDate: "2026-03-30"
    },
    {
      id: "hdfc",
      symbol: "HDFCBANK",
      name: "HDFC Bank",
      exchange: "BSE",
      price: 1628.2,
      change: -0.44,
      high: 1641.8,
      low: 1619.2,
      volume: "5.6M",
      summary: "Banking bellwether with relatively steady movement and strong institutional attention.",
      forecast: {
        signal: "Neutral Bias",
        confidence: 61,
        range: "INR 1,617 - INR 1,636",
        bias: "Sideways",
        points: [
          "Recent price action is balanced between buyers and sellers.",
          "Momentum has softened after a prior push higher.",
          "A breakout will likely need stronger volume confirmation."
        ]
      },
      baseSeries: [1642, 1638, 1636, 1632, 1630, 1627, 1625, 1629, 1626, 1624, 1627, 1628],
      asOfDate: "2026-03-30"
    },
    {
      id: "infosys",
      symbol: "INFY",
      name: "Infosys",
      exchange: "BSE",
      price: 1534.85,
      change: 1.66,
      high: 1542.4,
      low: 1511.9,
      volume: "4.9M",
      summary: "Technology major with strong retail familiarity and momentum-driven swings around earnings.",
      forecast: {
        signal: "Bullish Rebound",
        confidence: 72,
        range: "INR 1,522 - INR 1,548",
        bias: "Positive recovery",
        points: [
          "The stock is recovering after finding support near recent lows.",
          "Short-term momentum is improving faster than sector peers.",
          "If volume stays firm, buyers may hold control into the next session."
        ]
      },
      baseSeries: [1484, 1491, 1496, 1502, 1507, 1511, 1515, 1520, 1528, 1531, 1533, 1535],
      asOfDate: "2026-03-30"
    }
  ];

  function cloneStock(stock) {
    return {
      ...stock,
      forecast: {
        ...stock.forecast,
        points: [...stock.forecast.points]
      },
      baseSeries: [...stock.baseSeries]
    };
  }

  async function fetchMarketWeaveStocks() {
    try {
      const response = await fetch("/api/stocks", {
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }

      const payload = await response.json();
      if (!Array.isArray(payload.stocks) || payload.stocks.length === 0) {
        throw new Error("No stocks returned by API");
      }

      return payload;
    } catch (error) {
      return {
        stocks: fallbackStocks.map(cloneStock),
        source: "browser_fallback",
        lastUpdated: new Date().toISOString(),
        warning: `Using bundled fallback data because the deployed API request failed: ${error.message}`
      };
    }
  }

  window.fetchMarketWeaveStocks = fetchMarketWeaveStocks;
})();
