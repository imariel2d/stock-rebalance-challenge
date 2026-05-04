import React, { FC, useState, useMemo, useCallback } from "react";

/* ─────────────────────────────────────────────────────────────
   Domain types
   ───────────────────────────────────────────────────────────── */
interface StockData {
	ticker: string;
	shares: number;
	currentPrice: number;
}

interface AllocationEntry {
	ticker: string;
	weight: number;
}

interface RebalanceAction {
	ticker: string;
	action: "BUY" | "SELL";
	shares: number;
	deltaValue: number;
	currentPrice: number;
}

interface PositionRow {
	ticker: string;
	shares: number;
	price: number;
	value: number;
	actualPct: number;
	targetPct: number;
	drift: number;
}

/* ─────────────────────────────────────────────────────────────
   Pure rebalancing logic
   ───────────────────────────────────────────────────────────── */
function computePositions(
	stocks: StockData[],
	allocations: AllocationEntry[]
): PositionRow[] {
	const tv = stocks.reduce((s, st) => s + st.shares * st.currentPrice, 0);
	const allocMap = new Map(allocations.map((a) => [a.ticker, a.weight]));
	const allTickers = new Set([
		...stocks.map((s) => s.ticker),
		...allocations.map((a) => a.ticker),
	]);
	const rows: PositionRow[] = [];
	for (const ticker of allTickers) {
		const stock = stocks.find((s) => s.ticker === ticker);
		const shares = stock?.shares ?? 0;
		const price = stock?.currentPrice ?? 0;
		const value = shares * price;
		const actualPct = tv > 0 ? (value / tv) * 100 : 0;
		const targetPct = (allocMap.get(ticker) ?? 0) * 100;
		rows.push({ ticker, shares, price, value, actualPct, targetPct, drift: actualPct - targetPct });
	}
	return rows.sort((a, b) => b.value - a.value);
}

function computeRebalance(
	stocks: StockData[],
	allocations: AllocationEntry[],
	threshold: number = 0
): RebalanceAction[] {
	const tv = stocks.reduce((s, st) => s + st.shares * st.currentPrice, 0);
	if (tv === 0) return [];
	const allocMap = new Map(allocations.map((a) => [a.ticker, a.weight]));
	const allTickers = new Set([
		...stocks.map((s) => s.ticker),
		...allocations.map((a) => a.ticker),
	]);
	const actions: RebalanceAction[] = [];
	for (const ticker of allTickers) {
		const stock = stocks.find((s) => s.ticker === ticker);
		if (!stock || stock.currentPrice === 0) continue;
		const targetWeight = allocMap.get(ticker) ?? 0;
		const actualValue = stock.shares * stock.currentPrice;
		const targetValue = tv * targetWeight;
		const delta = targetValue - actualValue;
		if (Math.abs(delta) / tv <= threshold) continue;
		actions.push({
			ticker,
			action: delta > 0 ? "BUY" : "SELL",
			shares: parseFloat((Math.abs(delta) / stock.currentPrice).toFixed(4)),
			deltaValue: parseFloat(delta.toFixed(2)),
			currentPrice: stock.currentPrice,
		});
	}
	return actions.sort((a, b) => Math.abs(b.deltaValue) - Math.abs(a.deltaValue));
}

/* ─────────────────────────────────────────────────────────────
   Seed data
   ───────────────────────────────────────────────────────────── */
const INITIAL_STOCKS: StockData[] = [
	{ ticker: "META", shares: 50, currentPrice: 510 },
	{ ticker: "AAPL", shares: 30, currentPrice: 195 },
	{ ticker: "MSFT", shares: 10, currentPrice: 420 },
	{ ticker: "NVDA", shares: 8, currentPrice: 880 },
];

const INITIAL_ALLOCS: AllocationEntry[] = [
	{ ticker: "META", weight: 0.3 },
	{ ticker: "AAPL", weight: 0.25 },
	{ ticker: "MSFT", weight: 0.2 },
	{ ticker: "NVDA", weight: 0.25 },
];

/* ─────────────────────────────────────────────────────────────
   Utility
   ───────────────────────────────────────────────────────────── */
const fmt = (n: number) =>
	n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;

/* ─────────────────────────────────────────────────────────────
   Component
   ───────────────────────────────────────────────────────────── */
const PortfolioDashboard: FC = () => {
	const [stocks, setStocks] = useState<StockData[]>(INITIAL_STOCKS);
	const [allocations, setAllocations] = useState<AllocationEntry[]>(INITIAL_ALLOCS);
	const [showRebalance, setShowRebalance] = useState(false);
	const [threshold, setThreshold] = useState(0);
	const [editingPrice, setEditingPrice] = useState<string | null>(null);
	const [editingShares, setEditingShares] = useState<string | null>(null);
	const [newTicker, setNewTicker] = useState("");
	const [newShares, setNewShares] = useState("");
	const [newPrice, setNewPrice] = useState("");
	const [newWeight, setNewWeight] = useState("");
	const [animatedRows, setAnimatedRows] = useState(false);

	React.useEffect(() => {
		requestAnimationFrame(() => setAnimatedRows(true));
	}, []);

	const totalValue = useMemo(
		() => stocks.reduce((s, st) => s + st.shares * st.currentPrice, 0),
		[stocks]
	);
	const positions = useMemo(() => computePositions(stocks, allocations), [stocks, allocations]);
	const trades = useMemo(
		() => computeRebalance(stocks, allocations, threshold / 100),
		[stocks, allocations, threshold]
	);
	const totalAllocWeight = useMemo(
		() => allocations.reduce((s, a) => s + a.weight, 0),
		[allocations]
	);

	const updatePrice = useCallback((ticker: string, price: number) => {
		setStocks((prev) =>
			prev.map((s) => (s.ticker === ticker ? { ...s, currentPrice: Math.max(0, price) } : s))
		);
	}, []);

	const updateShares = useCallback((ticker: string, shares: number) => {
		setStocks((prev) =>
			prev.map((s) => (s.ticker === ticker ? { ...s, shares: Math.max(0, shares) } : s))
		);
	}, []);

	const updateWeight = useCallback((ticker: string, weight: number) => {
		setAllocations((prev) =>
			prev.map((a) =>
				a.ticker === ticker ? { ...a, weight: Math.max(0, Math.min(1, weight)) } : a
			)
		);
	}, []);

	const addStock = useCallback(() => {
		const ticker = newTicker.trim().toUpperCase();
		if (!ticker || stocks.some((s) => s.ticker === ticker)) return;
		const shares = parseFloat(newShares) || 0;
		const price = parseFloat(newPrice) || 0;
		const weight = parseFloat(newWeight) / 100 || 0;
		setStocks((prev) => [...prev, { ticker, shares, currentPrice: price }]);
		if (weight > 0) setAllocations((prev) => [...prev, { ticker, weight }]);
		setNewTicker("");
		setNewShares("");
		setNewPrice("");
		setNewWeight("");
	}, [newTicker, newShares, newPrice, newWeight, stocks]);

	const removeStock = useCallback((ticker: string) => {
		setStocks((prev) => prev.filter((s) => s.ticker !== ticker));
		setAllocations((prev) => prev.filter((a) => a.ticker !== ticker));
	}, []);

	const applyRebalance = useCallback(() => {
		setStocks((prev) => {
			return prev.map((s) => {
				const trade = trades.find((t) => t.ticker === s.ticker);
				if (!trade) return s;
				const updated =
					trade.action === "BUY"
						? s.shares + trade.shares
						: Math.max(0, s.shares - trade.shares);
				return { ...s, shares: parseFloat(updated.toFixed(4)) };
			});
		});
		setShowRebalance(false);
	}, [trades]);

	const inputCls =
		"bg-slate-800 border border-slate-700 rounded-md text-slate-200 font-mono text-[12px] px-2.5 py-[7px] outline-none transition-colors focus:border-slate-500";

	return (
		<div className="relative min-h-screen bg-[linear-gradient(168deg,#0c0f1a_0%,#111827_40%,#0f172a_100%)] text-slate-200 font-mono text-[13px] px-7 pt-6 pb-10 overflow-hidden">
			{/* Noise overlay */}
			<div
				className="fixed inset-0 pointer-events-none opacity-[0.03]"
				style={{
					backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
				}}
			/>

			{/* Header */}
			<header className="flex justify-between items-end mb-7 pb-5 border-b border-slate-800">
				<div className="flex items-center gap-3.5">
					<div
						className="text-[28px] text-emerald-300"
						style={{ filter: "drop-shadow(0 0 8px #6ee7b740)" }}
					>
						◈
					</div>
					<div>
						<h1 className="text-[22px] font-extrabold tracking-[0.18em] m-0 text-slate-100">
							PORTFOLIO
						</h1>
						<p className="text-[11px] text-slate-500 tracking-[0.12em] m-0 uppercase">
							Rebalancing Engine
						</p>
					</div>
				</div>
				<div className="text-right">
					<div className="text-[10px] text-slate-500 tracking-[0.14em] uppercase">TOTAL VALUE</div>
					<div className="text-[28px] font-bold text-slate-100 leading-tight">{fmt(totalValue)}</div>
					<div className="text-[11px] text-slate-600 mt-0.5">
						{stocks.length} positions · {allocations.length} targets
					</div>
				</div>
			</header>

			{/* Main grid */}
			<div className="grid grid-cols-[1fr_320px] gap-5 mb-5">
				{/* Positions table */}
				<section className="bg-[#0f172a]/50 border border-slate-800 rounded-[10px] px-5 py-[18px] backdrop-blur-xl">
					<div className="flex justify-between items-center mb-3.5">
						<h2 className="text-[12px] font-bold tracking-[0.14em] text-slate-400 m-0">
							POSITIONS
						</h2>
						<span className="text-[11px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded-md font-semibold">
							{positions.length}
						</span>
					</div>

					<div className="overflow-x-auto">
						<table className="w-full border-collapse whitespace-nowrap">
							<thead>
								<tr>
									{["TICKER", "SHARES", "PRICE", "VALUE", "ACTUAL", "TARGET", "DRIFT", ""].map(
										(h, idx) => (
											<th
												key={h + idx}
												className={`text-[10px] font-semibold text-slate-600 tracking-[0.1em] px-2.5 pb-2.5 border-b border-slate-800 ${idx === 0 ? "text-left" : "text-right"}`}
											>
												{h}
											</th>
										)
									)}
								</tr>
							</thead>
							<tbody>
								{positions.map((p, i) => (
									<tr
										key={p.ticker}
										className="border-b border-slate-800/10"
										style={{
											opacity: animatedRows ? 1 : 0,
											transform: animatedRows ? "translateY(0)" : "translateY(8px)",
											transition: `all 0.4s cubic-bezier(.22,1,.36,1) ${i * 0.06}s`,
										}}
									>
										<td className="px-2.5 py-2.5 font-bold text-slate-100 text-left">
											<span className="flex items-center gap-2">
												<span
													className="w-1.5 h-1.5 rounded-full flex-shrink-0"
													style={{
														background:
															Math.abs(p.drift) < 1
																? "#475569"
																: p.drift > 0
																	? "#f87171"
																	: "#34d399",
														boxShadow:
															Math.abs(p.drift) >= 1
																? `0 0 6px ${p.drift > 0 ? "#f8717140" : "#34d39940"}`
																: "none",
													}}
												/>
												{p.ticker}
											</span>
										</td>
										<td
											className="px-2.5 py-2.5 text-right text-slate-300 [font-variant-numeric:tabular-nums] cursor-pointer"
											onDoubleClick={() => setEditingShares(p.ticker)}
										>
											{editingShares === p.ticker ? (
												<input
													className="w-[70px] bg-slate-800 border border-slate-700 rounded text-slate-100 font-mono text-[13px] px-1.5 py-0.5 text-right outline-none"
													type="number"
													defaultValue={p.shares}
													autoFocus
													onBlur={(e) => {
														updateShares(p.ticker, parseFloat(e.target.value) || 0);
														setEditingShares(null);
													}}
													onKeyDown={(e) => {
														if (e.key === "Enter") {
															updateShares(
																p.ticker,
																parseFloat((e.target as HTMLInputElement).value) || 0
															);
															setEditingShares(null);
														}
													}}
												/>
											) : (
												p.shares.toFixed(2)
											)}
										</td>
										<td
											className="px-2.5 py-2.5 text-right text-slate-300 [font-variant-numeric:tabular-nums] cursor-pointer"
											onDoubleClick={() => setEditingPrice(p.ticker)}
										>
											{editingPrice === p.ticker ? (
												<input
													className="w-[70px] bg-slate-800 border border-slate-700 rounded text-slate-100 font-mono text-[13px] px-1.5 py-0.5 text-right outline-none"
													type="number"
													defaultValue={p.price}
													autoFocus
													onBlur={(e) => {
														updatePrice(p.ticker, parseFloat(e.target.value) || 0);
														setEditingPrice(null);
													}}
													onKeyDown={(e) => {
														if (e.key === "Enter") {
															updatePrice(
																p.ticker,
																parseFloat((e.target as HTMLInputElement).value) || 0
															);
															setEditingPrice(null);
														}
													}}
												/>
											) : (
												fmt(p.price)
											)}
										</td>
										<td className="px-2.5 py-2.5 text-right text-slate-300 [font-variant-numeric:tabular-nums]">
											{fmt(p.value)}
										</td>
										<td className="px-2.5 py-2.5 text-right text-slate-300 [font-variant-numeric:tabular-nums]">
											<div className="flex items-center justify-end gap-2">
												<div className="w-12 h-1 bg-slate-800 rounded-sm overflow-hidden">
													<div
														className="h-full bg-emerald-300 rounded-sm transition-[width] duration-500"
														style={{ width: `${Math.min(p.actualPct, 100)}%` }}
													/>
												</div>
												{p.actualPct.toFixed(1)}%
											</div>
										</td>
										<td className="px-2.5 py-2.5 text-right text-slate-300 [font-variant-numeric:tabular-nums]">
											<div className="flex items-center justify-end gap-2">
												<div className="w-12 h-1 bg-slate-800 rounded-sm overflow-hidden">
													<div
														className="h-full bg-sky-300 rounded-sm transition-[width] duration-500"
														style={{ width: `${Math.min(p.targetPct, 100)}%` }}
													/>
												</div>
												{p.targetPct.toFixed(1)}%
											</div>
										</td>
										<td
											className={`px-2.5 py-2.5 text-right [font-variant-numeric:tabular-nums] font-semibold ${
												Math.abs(p.drift) < 1
													? "text-slate-400"
													: p.drift > 0
														? "text-red-400"
														: "text-emerald-400"
											}`}
										>
											{pct(p.drift)}
										</td>
										<td className="px-1 py-2.5 text-center">
											<button
												className="bg-transparent border-none text-slate-700 text-base cursor-pointer px-1 leading-none transition-colors hover:text-red-400"
												onClick={() => removeStock(p.ticker)}
												title="Remove"
											>
												×
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<p className="text-[10px] text-slate-700 mt-2.5 mb-0 italic">
						Double-click shares or price to edit
					</p>
				</section>

				{/* Right column */}
				<div className="flex flex-col gap-5">
					{/* Allocation editor */}
					<section className="bg-[#0f172a]/50 border border-slate-800 rounded-[10px] px-5 py-[18px] backdrop-blur-xl">
						<div className="flex justify-between items-center mb-3.5">
							<h2 className="text-[12px] font-bold tracking-[0.14em] text-slate-400 m-0">
								ALLOCATION
							</h2>
							<span
								className={`text-[11px] px-2 py-0.5 rounded-md font-semibold ${
									Math.abs(totalAllocWeight - 1) < 0.001
										? "bg-emerald-950/50 text-emerald-300"
										: "bg-red-950/50 text-red-400"
								}`}
							>
								{(totalAllocWeight * 100).toFixed(1)}%
							</span>
						</div>

						<div className="flex flex-col gap-2.5">
							{allocations.map((a) => (
								<div key={a.ticker} className="flex items-center gap-2.5">
									<span className="w-12 font-bold text-[12px] text-slate-200">{a.ticker}</span>
									<input
										type="range"
										min={0}
										max={100}
										step={1}
										value={Math.round(a.weight * 100)}
										onChange={(e) =>
											updateWeight(a.ticker, parseInt(e.target.value) / 100)
										}
										className="flex-1 h-1 cursor-pointer accent-sky-300"
									/>
									<span className="w-9 text-right text-[12px] text-sky-300 font-semibold">
										{(a.weight * 100).toFixed(0)}%
									</span>
								</div>
							))}
						</div>

						{Math.abs(totalAllocWeight - 1) >= 0.001 && (
							<div className="mt-3 text-[11px] text-amber-400 bg-amber-950/30 px-2.5 py-1.5 rounded-md border border-amber-900/40">
								⚠ Weights must sum to 100% for rebalancing
							</div>
						)}
					</section>

					{/* Add stock */}
					<section className="bg-[#0f172a]/50 border border-slate-800 rounded-[10px] px-5 py-[18px] backdrop-blur-xl">
						<h2 className="text-[12px] font-bold tracking-[0.14em] text-slate-400 m-0 mb-2.5">
							ADD POSITION
						</h2>
						<div className="grid grid-cols-2 gap-2 mb-2.5">
							<input
								className={inputCls}
								placeholder="TICKER"
								value={newTicker}
								onChange={(e) => setNewTicker(e.target.value.toUpperCase())}
								maxLength={5}
							/>
							<input
								className={inputCls}
								placeholder="Shares"
								type="number"
								value={newShares}
								onChange={(e) => setNewShares(e.target.value)}
							/>
							<input
								className={inputCls}
								placeholder="Price"
								type="number"
								value={newPrice}
								onChange={(e) => setNewPrice(e.target.value)}
							/>
							<input
								className={inputCls}
								placeholder="Target %"
								type="number"
								value={newWeight}
								onChange={(e) => setNewWeight(e.target.value)}
							/>
						</div>
						<button
							className={`w-full bg-slate-800 border border-slate-700 rounded-md text-slate-400 font-mono text-[12px] font-semibold py-2 cursor-pointer transition-all ${
								newTicker.trim() && !stocks.some((s) => s.ticker === newTicker.trim())
									? "opacity-100"
									: "opacity-40"
							}`}
							onClick={addStock}
						>
							+ Add to Portfolio
						</button>
					</section>
				</div>
			</div>

			{/* Rebalance section */}
			<section className="bg-[#0f172a]/50 border border-slate-800 rounded-[10px] px-6 py-5 backdrop-blur-xl">
				<div className="flex justify-between items-start mb-4 flex-wrap gap-3">
					<div>
						<h2 className="text-[12px] font-bold tracking-[0.14em] text-slate-400 m-0">
							REBALANCE
						</h2>
						<div className="flex items-center gap-2.5 mt-2">
							<label className="text-[11px] text-slate-600 tracking-[0.08em]">Threshold</label>
							<input
								type="range"
								min={0}
								max={10}
								step={0.5}
								value={threshold}
								onChange={(e) => setThreshold(parseFloat(e.target.value))}
								className="flex-1 h-1 cursor-pointer accent-sky-300"
							/>
							<span className="text-[12px] text-sky-300 font-semibold w-10">
								{threshold.toFixed(1)}%
							</span>
						</div>
					</div>
					<div className="flex gap-2.5">
						<button
							className={`bg-gradient-to-br from-[#065f46] to-[#047857] border border-emerald-700 rounded-lg text-emerald-50 font-mono text-[13px] font-bold px-[22px] py-2.5 cursor-pointer tracking-[0.04em] transition-all shadow-[0_0_20px_#05966920] ${
								Math.abs(totalAllocWeight - 1) < 0.001 ? "opacity-100" : "opacity-35"
							}`}
							onClick={() => setShowRebalance(true)}
							disabled={Math.abs(totalAllocWeight - 1) >= 0.001}
						>
							◈ Calculate Trades
						</button>
						{showRebalance && trades.length > 0 && (
							<button
								className="bg-gradient-to-br from-[#1e3a5f] to-[#1e40af] border border-blue-500 rounded-lg text-blue-100 font-mono text-[13px] font-bold px-[22px] py-2.5 cursor-pointer tracking-[0.04em] transition-all shadow-[0_0_20px_#3b82f620]"
								onClick={applyRebalance}
							>
								✓ Execute All
							</button>
						)}
					</div>
				</div>

				{showRebalance && (
					<div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
						{trades.length === 0 ? (
							<div className="col-span-full text-center text-slate-600 py-5 text-[13px]">
								Portfolio is balanced within threshold — no trades needed.
							</div>
						) : (
							trades.map((t, i) => (
								<div
									key={t.ticker}
									className={`border rounded-lg px-4 py-3.5 [animation:fadeSlideUp_0.35s_ease-out_both] ${
										t.action === "BUY"
											? "bg-[linear-gradient(145deg,#064e3b20_0%,#06543920_100%)] border-[#065f46]/25"
											: "bg-[linear-gradient(145deg,#7f1d1d20_0%,#991b1b18_100%)] border-[#7f1d1d]/30"
									}`}
									style={{ animationDelay: `${i * 0.07}s` }}
								>
									<div className="flex items-center gap-2 mb-1.5">
										<span
											className={`text-[10px] font-extrabold tracking-[0.12em] px-[7px] py-0.5 rounded ${
												t.action === "BUY"
													? "text-emerald-400 bg-emerald-950/50"
													: "text-red-400 bg-red-950/50"
											}`}
										>
											{t.action}
										</span>
										<span className="font-bold text-slate-100 text-[14px]">{t.ticker}</span>
									</div>
									<div className="text-[18px] font-bold text-slate-200 leading-snug">
										{t.shares.toFixed(2)} shares
									</div>
									<div className="text-[11px] text-slate-500 mt-0.5">
										@ {fmt(t.currentPrice)} · {fmt(Math.abs(t.deltaValue))}
									</div>
								</div>
							))
						)}
					</div>
				)}
			</section>
		</div>
	);
};

export default PortfolioDashboard;
