# Portfolio Rebalancing Engine

Built collaboratively with Claude — [view the full conversation](https://claude.ai).

---

## Thought Process

Rebalancing a portfolio is fundamentally a subtraction problem. For every stock you hold, there are two values: what it's actually worth right now, and what it should be worth according to your target allocation. The difference is the trade.

The first decision was separating the calculation from the execution. The rebalance method returns a list of trades but never mutates the portfolio. In a real trading system you'd route those actions through risk checks and an order-management layer before executing anything — coupling the math to the mutation would make that impossible. The UI reflects this too: "Calculate Trades" and "Execute All" are deliberately two separate buttons.

The second decision was about who owns the price. A stock receives its price from the outside (a market-data feed, a manual update, whatever) and the portfolio just reads it. The portfolio never fetches prices — it reacts to them. This keeps the dependency arrow pointing the right way and makes the whole thing trivial to test: set any price you want, call rebalance, assert the output.

Allocations are validated eagerly. If your target weights don't sum to 100%, that's a bug, not a rounding preference. The module throws immediately and the UI locks the rebalance button until the sliders add up. Silent misconfiguration is worse than a loud error.

The threshold parameter exists because real trading has friction. If a stock is 0.3% off target, generating a trade for it costs more in commissions than it's worth. Filtering out noise below a configurable threshold keeps the output actionable.

Finally, the algorithm needs to handle the edges: stocks you hold but aren't targeting (sell everything), tickers in the allocation you don't hold yet (need a price first or we can't compute shares), and the degenerate case of an empty portfolio (nothing to do). Each of these gets an explicit path rather than falling through to a confusing default.

The UI is a thin layer over the same logic. Every number on screen comes from the same two pure functions — `computePositions` and `computeRebalance` — so the dashboard and the TypeScript module always agree.

https://claude.ai/share/296bdafd-07d0-4c81-b970-26207ccf09b1