'use client';
// Paper trading on real prices: a virtual ₹1,00,000 portfolio kept in this browser, orders filled
// at the latest price the site has, Indian delivery charges, stop losses, and a comparison with
// NIFTY 50 over the same days. The rules are in lib/paper.ts (tested in lib/paper.test.ts).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, fmtPct, fmtRupees, type StockOut } from '@/lib/api';
import {
  benchmarkSince, buy, CHARGES, charges, inPriceTime, MAX_TRADES, missions, newPortfolio, sell, stopPrice, tradesCsv, valuation,
  valueHistory, type Close, type Portfolio,
} from '@/lib/paper';
import { todayInIndia } from '@/lib/rules';
import { inr, pct } from '@/lib/rulesWords';
import { usePaperPortfolio } from '@/lib/paperStore';
import { pricedBy, settle, soldBy } from '@/lib/practiceActions';
import { practiceQuotes } from '@/lib/practiceQuotes';
import { LAG_DAYS, longDay } from '@/lib/pricesAsOf';
import { useLate } from '@/lib/pricesAsOfStore';
import { practiceParams } from '@/lib/checklist';
import { PaperValueChart } from '@/components/charts/PaperValueChart';

const REFRESH_MS = 60_000;
const mono = { fontFamily: 'var(--f-mono)' } as const;
const tone = (v: number | null | undefined) => (v == null ? 'var(--cream-dim)' : v >= 0 ? 'var(--green)' : 'var(--red)');
const signed = (v: number | null | undefined) => (v == null ? '—' : `${v >= 0 ? '+' : '-'}${fmtRupees(Math.abs(v), 0)}`);

function rangeFor(startedAt: string): string {
  const days = (Date.now() - Date.parse(startedAt)) / 86_400_000;
  return days < 25 ? '1mo' : days < 170 ? '6mo' : days < 350 ? '1y' : '5y';
}

export function PaperTradingPage() {
  const { portfolio, update, reset, current } = usePaperPortfolio();
  const late = useLate();
  const [quotes, setQuotes] = useState<Record<string, StockOut>>({});
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<StockOut[]>([]);
  const [picked, setPicked] = useState<StockOut | null>(null);
  const [qty, setQty] = useState('1');
  const [stop, setStop] = useState('8');
  const [toast, setToast] = useState<{ msg: string; color: string } | null>(null);
  const [niftyCloses, setNiftyCloses] = useState<Close[] | null>(null);
  const [closes, setCloses] = useState<Record<string, Close[] | null>>({});
  const [offline, setOffline] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((msg: string, color = 'var(--gold)') => {
    setToast({ msg, color });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const positions = useMemo(() => portfolio?.positions ?? [], [portfolio]);
  const watched = useMemo(() => {
    const s = new Set(positions.map(p => p.symbol));
    if (picked) s.add(picked.symbol);
    return [...s].sort().join(',');
  }, [positions, picked]);

  // Stops are checked each time prices arrive.
  const checkStops = useCallback(async (fresh: StockOut[]) => {
    const r = await settle(current, update, fresh);
    if (!r) return;
    const { came, hit } = r;
    if (!hit.length) {
      if (came.length) say(came.map(a => (a.shares ? `${a.symbol}: ${a.before} shares became ${a.before + a.added}` : `${a.symbol}: ${fmtRupees(a.cash)} dividend`)).join(' · '), 'var(--green)');
      return;
    }
    say(hit.map(t => `Stop loss: sold ${t.qty} ${t.symbol} at ${fmtRupees(t.price)} (${signed(t.pnl)})`).join(' · '), 'var(--red)');
  }, [current, update, say]);

  // Latest prices for what's held (and the stock being traded), every minute.
  useEffect(() => {
    if (!watched) return;
    const ctl = new AbortController();
    const load = async () => {
      const page = await practiceQuotes(watched, ctl.signal);
      if (ctl.signal.aborted) return;
      setOffline(page === null);
      if (!page) return;
      setQuotes(q => ({ ...q, ...Object.fromEntries(page.map(s => [s.symbol, s])) }));
      checkStops(page);
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => { ctl.abort(); clearInterval(t); };
  }, [watched, checkStops]);

  const prices = useMemo(
    () => Object.fromEntries(Object.entries(quotes).map(([s, q]) => [s, q.price])) as Record<string, number | null>,
    [quotes]);

  // Daily closes since the start, for NIFTY 50 and every stock traded (sold ones too: they were
  // held on some of those days), to compare with the index and draw the value by day.
  const timed = useMemo(() => portfolio && inPriceTime(portfolio), [portfolio]);
  const startedAt = timed?.startedAt;
  const traded = useMemo(() => [...new Set((portfolio?.trades ?? []).map(t => t.symbol))].sort().join(','), [portfolio]);
  useEffect(() => {
    if (!startedAt) return;
    const ctl = new AbortController();
    const range = rangeFor(startedAt);
    const symbols = traded ? traded.split(',') : [];
    Promise.all([api.history('NIFTY50', range, ctl.signal), ...symbols.map(s => api.history(s, range, ctl.signal))]).then(([n, ...rest]) => {
      if (ctl.signal.aborted) return;
      setNiftyCloses(n?.points ?? null);
      setCloses(Object.fromEntries(symbols.map((s, i) => [s, rest[i]?.points ?? null])));
    });
    return () => ctl.abort();
  }, [startedAt, traded]);
  const nifty = useMemo(() => (startedAt && niftyCloses ? benchmarkSince(niftyCloses, startedAt) : null), [startedAt, niftyCloses]);
  const byDay = useMemo(() => (timed ? valueHistory(timed, closes, niftyCloses, new Date()) : []), [timed, closes, niftyCloses]);

  // Stock search
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || (picked && q === picked.symbol)) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      const r = await api.search(q, ctl.signal);
      if (!ctl.signal.aborted) setFound((r ?? []).filter(s => s.price != null).slice(0, 8));
    }, 200);
    return () => { ctl.abort(); clearTimeout(t); };
  }, [query, picked]);

  // A link such as /paper-trading?s=INFY&q=8 (from "Before you buy") preselects the stock and quantity.
  // Read after mount, and state is set only once the stock has loaded, so the server HTML still matches.
  useEffect(() => {
    const want = practiceParams(new URLSearchParams(window.location.search));
    if (!want) return;
    const ctl = new AbortController();
    api.stock(want.symbol, ctl.signal).then(d => {
      const s = d?.stock;
      if (ctl.signal.aborted || !s || s.price == null) return;
      setPicked(s);
      setQuery(s.symbol);
      setQuotes(q => ({ ...q, [s.symbol]: q[s.symbol] ?? s }));
      if (want.qty) setQty(String(want.qty));
    });
    return () => ctl.abort();
  }, []);

  const choose = (s: StockOut) => {
    setPicked(s);
    setQuery(s.symbol);
    setFound([]);
    setQuotes(q => ({ ...q, [s.symbol]: q[s.symbol] ?? s }));
  };

  const live = picked ? quotes[picked.symbol] ?? picked : null;
  const price = live?.price ?? null;
  const n = Number(qty);
  const stopPct = stop.trim() === '' ? null : Number(stop);
  const value = price && n > 0 ? price * n : 0;
  const buyCost = value ? charges('BUY', value, todayInIndia()) : null;
  const held = picked ? positions.find(p => p.symbol === picked.symbol) : undefined;
  const shown = query.trim().length >= 2 && !(picked && query.trim() === picked.symbol) ? found : [];

  const place = (side: 'BUY' | 'SELL') => {
    if (!picked || price == null) { say('Pick a stock first.', 'var(--red)'); return; }
    const now = new Date();
    const base: Portfolio = current();
    const r = side === 'BUY'
      ? buy(base, { symbol: picked.symbol, name: picked.name, sector: picked.sector_label ?? picked.sector, qty: n, price, stopPct, ...pricedBy(live ?? picked) }, now)
      : sell(base, picked.symbol, n, price, now, 'order', soldBy(live ?? picked));
    if (!r.ok) { say(r.error, 'var(--red)'); return; }
    update(r.portfolio);
    const at = late?.day ? `${fmtRupees(price)}, the close of ${longDay(late.day)}` : fmtRupees(price);
    say(side === 'BUY'
      ? `Bought ${n} ${picked.symbol} at ${at} · charges ${fmtRupees(r.trade.charges)}`
      : `Sold ${n} ${picked.symbol} at ${at} · ${signed(r.trade.pnl)} after charges`,
      side === 'BUY' ? 'var(--green)' : tone(r.trade.pnl));
  };

  const exit = (symbol: string) => {
    const p = positions.find(x => x.symbol === symbol);
    const px = prices[symbol];
    if (!p || px == null) { say(`No price for ${symbol} yet.`, 'var(--red)'); return; }
    const r = sell(current(), symbol, p.qty, px, new Date(), 'order', soldBy(quotes[symbol]));
    if (!r.ok) { say(r.error, 'var(--red)'); return; }
    update(r.portfolio);
    say(`Sold ${p.qty} ${symbol} at ${fmtRupees(px)} · ${signed(r.trade.pnl)} after charges`, tone(r.trade.pnl));
  };

  const downloadTrades = () => {
    const trades = current().trades;
    if (!trades.length) return;
    const url = URL.createObjectURL(new Blob([tradesCsv(trades)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `stocksense-paper-trades-${new Date(Date.now() + 19_800_000).toISOString().slice(0, 10)}.csv`; // IST date
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const startOver = () => {
    if (window.confirm('Start again with ₹1,00,000? Your trades and holdings here will be cleared.')) {
      reset();
      setNiftyCloses(null);
      setCloses({});
      say('New portfolio: ₹1,00,000 to practise with.');
    }
  };

  const p = portfolio;
  const v = p ? valuation(p, prices) : null;
  // Not current(): that reads localStorage, which the server-rendered HTML can't match.
  const ms = missions(p ?? newPortfolio(new Date()), prices, new Date());
  const recent = (p?.trades ?? []).slice(-15).reverse();
  const benchmark = p ? nifty : null;
  const ahead = v?.returnPct != null && benchmark != null ? v.returnPct - benchmark : null;

  return (
    <div>
      {toast && <div className="toast show"><span style={{ color: toast.color }}>{toast.msg}</span></div>}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
        <div className="sim-badge"><div className="sim-dot" />Practice · virtual ₹1,00,000 · real prices · saved in this browser</div>
        {p && <button className="btn-ghost" style={{ fontSize: 10 }} onClick={startOver}>Start again</button>}
      </div>
      {offline && <div className="nudge" style={{ marginBottom: 12, color: 'var(--red)' }}>Prices can&apos;t be loaded right now, so orders and stop losses wait until they can.</div>}

      <div className="g4" style={{ marginBottom: 12 }}>
        <div className="card card-gold">
          <div className="ct" style={{ color: 'var(--gold)' }}>Portfolio value</div>
          <div className="bn bn-gold">{fmtRupees(v?.total ?? p?.cash ?? 100_000, 0)}</div>
          <div style={{ fontSize: 9, color: tone(v?.returnPct), marginTop: 3, ...mono }}>
            {v?.returnPct != null && p
              ? `${fmtPct(v.returnPct, 2, true)} since ${new Date(p.startedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
              : late ? 'Cash + holdings at the prices shown' : 'Cash + holdings at the latest prices'}
          </div>
        </div>
        <div className="card">
          <div className="ct">Against NIFTY 50</div>
          <div className="bn" style={{ color: tone(ahead) }}>{ahead == null ? '—' : `${ahead >= 0 ? '+' : ''}${ahead.toFixed(2)} pts`}</div>
          <div style={{ fontSize: 9, color: 'var(--cream-mute)', marginTop: 3 }}>
            {benchmark == null ? (late ? 'Once prices from after your first trade are shown' : 'From your first trade, once a day has closed') : `NIFTY 50 ${fmtPct(benchmark, 2, true)} over the same days`}
          </div>
        </div>
        <div className="card">
          <div className="ct">Profit &amp; loss</div>
          <div className="bn" style={{ color: tone(v?.unrealised) }}>{signed(v ? v.unrealised : 0)}</div>
          <div style={{ fontSize: 9, color: 'var(--cream-mute)', marginTop: 3 }}>
            On holdings · sold: <span style={{ color: tone(v?.realised), ...mono }}>{signed(v?.realised ?? 0)}</span>
          </div>
        </div>
        <div className="card">
          <div className="ct">Cash</div>
          <div className="bn">{fmtRupees(p?.cash ?? 100_000, 0)}</div>
          <div style={{ fontSize: 9, color: 'var(--cream-mute)', marginTop: 3 }}>Charges paid: <span style={mono}>{fmtRupees(v?.charges ?? 0)}</span></div>
        </div>
      </div>

      <div className="g2" style={{ marginBottom: 12 }}>
        <div className="card">
          <div className="ct">Place an order</div>
          <div style={{ position: 'relative', marginBottom: 10 }}>
            <div className="field-label">Stock</div>
            <input className="fi" value={query} placeholder="Search a company or symbol, e.g. Infosys"
              onChange={e => { setQuery(e.target.value); if (picked && e.target.value !== picked.symbol) setPicked(null); }} />
            {shown.length > 0 && (
              <div className="card" style={{ position: 'absolute', zIndex: 20, left: 0, right: 0, top: '100%', marginTop: 4, padding: 4 }}>
                {shown.map(s => (
                  <button key={s.symbol} type="button" onClick={() => choose(s)} className="btn-ghost"
                    style={{ display: 'flex', width: '100%', justifyContent: 'space-between', border: 'none', padding: '7px 10px' }}>
                    <span><strong style={mono}>{s.symbol}</strong> <span style={{ color: 'var(--cream-mute)' }}>{s.name}</span></span>
                    <span style={mono}>{fmtRupees(s.price)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {live && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, fontSize: 11 }}>
              <span>{live.name ?? live.symbol}{held ? <span style={{ color: 'var(--cream-mute)' }}> · you hold {held.qty}</span> : null}</span>
              <span style={mono}>
                {fmtRupees(price)} <span style={{ color: tone(live.change_pct) }}>{fmtPct(live.change_pct, 2, true)}</span>
                {live.stale && <span style={{ color: 'var(--cream-mute)' }}> · last close</span>}
              </span>
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
            <div>
              <div className="field-label">Shares</div>
              <input className="fi" type="number" min={1} step={1} value={qty} onChange={e => setQty(e.target.value)} />
            </div>
            <div>
              <div className="field-label">Stop loss, % below cost (blank: none)</div>
              <input className="fi" type="number" min={1} max={50} value={stop} onChange={e => setStop(e.target.value)} />
            </div>
          </div>
          {buyCost && (
            <div style={{ fontSize: 10, color: 'var(--cream-mute)', marginBottom: 10, lineHeight: 1.7 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Value</span><strong style={{ color: 'var(--gold)', ...mono }}>{fmtRupees(value)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span title={`Securities transaction tax ${pct(CHARGES.stt)}, stamp duty ${pct(CHARGES.stamp)}, exchange and SEBI fees with GST. Selling also pays STT and a depository charge of about ${inr(CHARGES.dp)}.`}>
                  Charges to buy (STT {fmtRupees(buyCost.stt)}, stamp {fmtRupees(buyCost.stamp)}, fees {fmtRupees(buyCost.exchange + buyCost.sebi + buyCost.gst)})
                </span>
                <span style={mono}>{fmtRupees(buyCost.total)}</span>
              </div>
              {stopPct != null && price != null && stopPct > 0 && (
                <div>A stop at {stopPct}% sells if the price falls to {fmtRupees(price * (1 - stopPct / 100))}.</div>
              )}
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button className="btn-gold-main" onClick={() => place('BUY')} disabled={!picked}><span>Buy</span></button>
            <button className="btn-destruct" onClick={() => place('SELL')} disabled={!held}>Sell</button>
          </div>
        </div>

        <div className="card">
          <div className="ct">Holdings</div>
          {p?.funds?.length && v ? (<div style={{ fontSize: 11, color: 'var(--cream-mute)', paddingBottom: 8 }}>
            You also hold {p.funds.length} mutual fund{p.funds.length === 1 ? '' : 's'}, worth {fmtRupees(v.funds, 0)}. Switch to the new look to see or sell {p.funds.length === 1 ? 'it' : 'them'}.
          </div>) : null}
          {positions.length === 0 ? (
            <div style={{ fontSize: 11, color: 'var(--cream-mute)', padding: '16px 0', textAlign: 'center' }}>
              {p?.funds?.length ? 'No shares yet.' : 'No holdings yet.'} Search for a stock and buy a few shares to begin.
            </div>
          ) : (
            <table className="tbl">
              <thead><tr><th>Stock</th><th>Qty</th><th>Avg</th><th>Price</th><th>P&amp;L</th><th>Stop</th><th /></tr></thead>
              <tbody>
                {positions.map(h => {
                  const px = prices[h.symbol];
                  const pl = px == null ? null : (px - h.avgCost) * h.qty;
                  const sp = stopPrice(h);
                  return (
                    <tr key={h.symbol}>
                      <td>
                        <button type="button" onClick={() => choose(quotes[h.symbol] ?? ({ symbol: h.symbol, name: h.name, price: px } as StockOut))}
                          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--cream)', textAlign: 'left' }}>
                          <div style={{ fontWeight: 600, fontSize: 11, ...mono }}>{h.symbol}</div>
                          <div style={{ fontSize: 9, color: 'var(--cream-mute)' }}>{h.sector ?? ''}</div>
                        </button>
                      </td>
                      <td style={{ fontSize: 11, ...mono }}>{h.qty}</td>
                      <td style={{ fontSize: 11, ...mono }}>{fmtRupees(h.avgCost)}</td>
                      <td style={{ fontSize: 11, ...mono }}>{fmtRupees(px)}</td>
                      <td>
                        <div style={{ fontSize: 11, color: tone(pl), ...mono }}>{signed(pl)}</div>
                        <div style={{ fontSize: 9, color: tone(pl), ...mono }}>{px == null ? '' : fmtPct((px / h.avgCost - 1) * 100, 1, true)}</div>
                      </td>
                      <td style={{ fontSize: 10, color: 'var(--cream-mute)', ...mono }}>{sp == null ? 'none' : fmtRupees(sp, 0)}</td>
                      <td><button className="btn-destruct" onClick={() => exit(h.symbol)} style={{ padding: '3px 9px', fontSize: 9 }}>SELL ALL</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {p && byDay.length >= 2 && <PaperValueChart series={byDay} />}

      {recent.length > 0 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <div className="ct">Trades{p && p.trades.length > recent.length ? ` · latest ${recent.length} of ${p.trades.length}` : ''}</div>
            <button className="btn-ghost" style={{ fontSize: 10 }} onClick={downloadTrades}
              title={`Every trade kept here (up to the last ${MAX_TRADES}): date, side, symbol, quantity, price, charges, profit after charges, reason`}>
              Download trades (CSV)
            </button>
          </div>
          <table className="tbl">
            <thead><tr><th>When</th><th>Order</th><th>Price</th><th>Charges</th><th>Made</th></tr></thead>
            <tbody>
              {recent.map(t => (
                <tr key={t.id}>
                  <td style={{ fontSize: 10, color: 'var(--cream-mute)' }}>{new Date(t.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                  <td style={{ fontSize: 11 }}>
                    <span style={{ color: t.side === 'BUY' ? 'var(--green)' : 'var(--red)', ...mono }}>{t.side === 'BUY' ? 'Bought' : 'Sold'}</span> {t.qty} <strong style={mono}>{t.symbol}</strong>
                    {t.reason === 'stop' && <span style={{ color: 'var(--red)', fontSize: 9 }}> · stop loss</span>}
                  </td>
                  <td style={{ fontSize: 11, ...mono }}>{fmtRupees(t.price)}</td>
                  <td style={{ fontSize: 11, ...mono }}>{fmtRupees(t.charges)}</td>
                  <td style={{ fontSize: 11, color: tone(t.pnl), ...mono }}>{t.pnl == null ? '' : signed(t.pnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="ct" style={{ marginBottom: 10 }}>Learning missions</div>
      <div className="split" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 12 }}>
        {ms.map(m => (
          <div key={m.id} className={`mission-card${m.done ? ' done' : ''}`} style={{ cursor: 'default' }}>
            <div className={`m-ic ${m.done ? 'm-ic-green' : 'm-ic-gold'}`}>{m.done ? '✓' : '→'}</div>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 3, color: 'var(--cream)' }}>{m.title}</div>
            <div style={{ fontSize: 10, color: 'var(--cream-mute)', lineHeight: 1.5, marginBottom: 6 }}>{m.desc}</div>
            <div style={{ fontSize: 9, fontWeight: 500, color: m.done ? 'var(--green)' : 'var(--cream-mute)', letterSpacing: '1px', textTransform: 'uppercase', ...mono }}>
              {m.done ? 'Completed' : m.progress}
            </div>
          </div>
        ))}
      </div>

      <div style={{ fontSize: 10, color: 'var(--cream-mute)', lineHeight: 1.6 }}>
        {late ? `Orders fill at the closing price shown${late.day ? `, now that of ${longDay(late.day)}` : ''}: this site shows prices at least ${LAG_DAYS} days late.` : 'Orders fill at the latest price shown, which on the public site is the last closing price;'}{' '}
        {late ? 'A' : 'a'} real order fills at whatever the market price is when it executes. Stop losses are checked when prices update, so after a sharp fall a
        stock can be sold below its stop, as it can in a real market. Charges are an estimate for equity delivery with a
        zero-brokerage broker. This is practice with virtual money, not advice to buy or sell anything.
      </div>
    </div>
  );
}
