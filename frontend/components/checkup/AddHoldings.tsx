'use client';
// The check-up's input: shares (symbol, quantity, average buy price), a mutual fund (found by name,
// with the amount put in and either units or today's value), and cash set aside for investing.
import React, { useEffect, useState } from 'react';
import { api, fmtRupees, type StockOut } from '@/lib/api';
import { addFund, addStock, MAX_HOLDINGS, setCash, type HoldingsState } from '@/lib/checkup';
import type { Fund } from '@/lib/funds';

const mono = { fontFamily: 'var(--f-mono)' } as const;
type Mode = 'stock' | 'fund';

function Dropdown<T>({ items, render, onPick }: { items: T[]; render: (x: T) => React.ReactNode; onPick: (x: T) => void }) {
  if (!items.length) return null;
  return (
    <div className="card" style={{ position: 'absolute', zIndex: 20, left: 0, right: 0, top: '100%', marginTop: 4, padding: 4 }}>
      {items.map((x, i) => (
        <button key={i} type="button" onClick={() => onPick(x)} className="btn-ghost"
          style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: 8, border: 'none', padding: '7px 10px', textAlign: 'left' }}>
          {render(x)}
        </button>
      ))}
    </div>
  );
}

export function AddHoldings({ s, update }: { s: HoldingsState; update: (s: HoldingsState) => void }) {
  const [mode, setMode] = useState<Mode>('stock');
  const [error, setError] = useState<string | null>(null);
  const full = s.holdings.length >= MAX_HOLDINGS;

  // shares
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<StockOut[]>([]);
  const [picked, setPicked] = useState<StockOut | null>(null);
  const [qty, setQty] = useState('');
  const [avg, setAvg] = useState('');

  // a fund
  const [fq, setFq] = useState('');
  const [funds, setFunds] = useState<Fund[]>([]);
  const [fund, setFund] = useState<Fund | null>(null);
  const [invested, setInvested] = useState('');
  const [measure, setMeasure] = useState<'units' | 'value'>('units');
  const [amount, setAmount] = useState('');

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || (picked && q === picked.symbol)) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      const r = await api.search(q, ctl.signal);
      if (!ctl.signal.aborted) setFound((r ?? []).slice(0, 8));
    }, 200);
    return () => { ctl.abort(); clearTimeout(t); };
  }, [query, picked]);

  useEffect(() => {
    const q = fq.trim();
    if (q.length < 3 || (fund && q === fund.name)) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      const r = await api.mfFunds({ q, sort: 'name', limit: 8 }, ctl.signal);
      if (!ctl.signal.aborted) setFunds(r?.funds ?? []);
    }, 250);
    return () => { ctl.abort(); clearTimeout(t); };
  }, [fq, fund]);

  const addShares = () => {
    const symbol = (picked?.symbol ?? query).trim().toUpperCase();
    const n = Number(qty), p = Number(avg);
    if (!symbol) return setError('Pick a stock first.');
    if (!Number.isInteger(n) || n < 1) return setError('Quantity is a whole number of shares, at least 1.');
    if (!(p > 0)) return setError('Enter the average price you paid per share, from your broker\'s holdings page.');
    const next = addStock(s, { symbol, qty: n, avg: p });
    if (next === s) return setError(full ? `The check-up holds up to ${MAX_HOLDINGS} holdings.` : 'That symbol doesn\'t look like an NSE symbol.');
    update(next);
    setError(null); setQuery(''); setPicked(null); setFound([]); setQty(''); setAvg('');
  };

  const addTheFund = () => {
    const put = Number(invested), v = Number(amount);
    if (!fund) return setError('Search for the fund by name and pick it from the list.');
    if (!(put >= 0) || invested.trim() === '') return setError('Enter how much you have put in altogether.');
    if (!(v > 0)) return setError(measure === 'units' ? 'Enter the units you hold, from your statement.' : 'Enter what your units are worth today.');
    const next = addFund(s, { code: fund.code, name: fund.name, invested: put, units: measure === 'units' ? v : null, value: measure === 'value' ? v : null });
    if (next === s) return setError(`The check-up holds up to ${MAX_HOLDINGS} holdings.`);
    update(next);
    setError(null); setFq(''); setFund(null); setFunds([]); setInvested(''); setAmount('');
  };

  return (
    <div className="card">
      <div className="ct">Add what you own</div>
      <div className="seg-row" style={{ marginTop: 0, marginBottom: 12 }}>
        <button className={`seg-btn${mode === 'stock' ? ' active' : ''}`} onClick={() => { setMode('stock'); setError(null); }}>Shares</button>
        <button className={`seg-btn${mode === 'fund' ? ' active' : ''}`} onClick={() => { setMode('fund'); setError(null); }}>Mutual fund</button>
      </div>

      {mode === 'stock' ? (
        <>
          <div style={{ position: 'relative', marginBottom: 10 }}>
            <div className="field-label">Stock (NSE)</div>
            <input className="fi" value={query} placeholder="Company or symbol, e.g. Infosys"
              onChange={e => { setQuery(e.target.value); if (picked && e.target.value !== picked.symbol) setPicked(null); if (e.target.value.trim().length < 2) setFound([]); }} />
            <Dropdown items={picked ? [] : found} onPick={x => { setPicked(x); setQuery(x.symbol); setFound([]); }}
              render={x => (<>
                <span><strong style={mono}>{x.symbol}</strong> <span style={{ color: 'var(--cream-mute)' }}>{x.name}</span></span>
                <span style={mono}>{fmtRupees(x.price)}</span>
              </>)} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
            <label>
              <div className="field-label">Shares held</div>
              <input className="fi" type="number" min={1} step={1} value={qty} onChange={e => setQty(e.target.value)} />
            </label>
            <label>
              <div className="field-label">Average buy price (₹)</div>
              <input className="fi" type="number" min={0} step="0.05" value={avg} onChange={e => setAvg(e.target.value)} />
            </label>
          </div>
          <button className="btn-gold-main" onClick={addShares} disabled={full}><span>Add shares</span></button>
        </>
      ) : (
        <>
          <div style={{ position: 'relative', marginBottom: 10 }}>
            <div className="field-label">Fund</div>
            <input className="fi" value={fq} placeholder="Fund or AMC name, e.g. Parag Parikh Flexi"
              onChange={e => { setFq(e.target.value); if (fund && e.target.value !== fund.name) setFund(null); if (e.target.value.trim().length < 3) setFunds([]); }} />
            <Dropdown items={fund ? [] : funds} onPick={x => { setFund(x); setFq(x.name); setFunds([]); }}
              render={x => (<>
                <span style={{ color: 'var(--cream)' }}>{x.name}</span>
                <span style={{ color: 'var(--cream-mute)', fontSize: 10 }}>{x.category}</span>
              </>)} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 6 }}>
            <label>
              <div className="field-label">Put in altogether (₹)</div>
              <input className="fi" type="number" min={0} step={1000} value={invested} onChange={e => setInvested(e.target.value)} />
            </label>
            <label>
              <div className="field-label">{measure === 'units' ? 'Units held' : 'Worth today (₹)'}</div>
              <input className="fi" type="number" min={0} step="any" value={amount} onChange={e => setAmount(e.target.value)} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 10, fontSize: 10, color: 'var(--cream-mute)', flexWrap: 'wrap' }}>
            I know the
            <button className={`seg-btn${measure === 'units' ? ' active' : ''}`} style={{ padding: '3px 10px', fontSize: 10 }} onClick={() => setMeasure('units')}>units</button>
            <button className={`seg-btn${measure === 'value' ? ' active' : ''}`} style={{ padding: '3px 10px', fontSize: 10 }} onClick={() => setMeasure('value')}>value today</button>
          </div>
          <button className="btn-gold-main" onClick={addTheFund} disabled={full}><span>Add fund</span></button>
          <p style={{ fontSize: 9.5, color: 'var(--cream-mute)', lineHeight: 1.6, marginTop: 8 }}>
            Units are valued at the <strong>direct</strong> plan&apos;s latest NAV. A regular plan (bought through an agent or a bank)
            has a lower NAV because it costs more each year, so for one of those enter its value today from your statement.
          </p>
        </>
      )}
      {error && <div style={{ fontSize: 10.5, color: 'var(--red)', marginTop: 8 }}>{error}</div>}

      <div style={{ borderTop: '1px solid var(--border)', marginTop: 14, paddingTop: 12 }}>
        <label>
          <div className="field-label">Cash set aside for investing (₹)</div>
          <input className="fi" type="number" min={0} step={1000} value={s.cash || ''} placeholder="0"
            onChange={e => update(setCash(s, Number(e.target.value)))} />
        </label>
        <p style={{ fontSize: 9.5, color: 'var(--cream-mute)', lineHeight: 1.6, marginTop: 6 }}>
          Savings or deposits meant for investing count with the steady (debt) part of the mix. Leave out your emergency fund.
        </p>
      </div>
    </div>
  );
}
