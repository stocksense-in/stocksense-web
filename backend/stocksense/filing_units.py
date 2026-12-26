"""
Unit errors in companies' own filings: amounts a power of ten too big or too small, because
a figure in lakh or thousands was typed where rupees were asked for (or the reverse).

    TNTELE, Dec 2024: a loss filed as ₹3,425 crore. Its EPS of −0.75 on 4.57 crore shares makes
    ₹3.4 crore, and it spends about ₹3 crore in its other quarters: 1,000 times too big.

`correct` compares each filing with evidence that doesn't depend on the figure in doubt:

  • shares × EPS     the profit the filing's own EPS implies, on the company's usual share count
  • capital          paid-up capital against the company's other filings (it rarely moves, and
                     a split leaves it alone, so 1,000 times more for a quarter is a unit error)
  • size             revenue, income and expenses against the nearest sound filings, same basis
  • sums             income − other income = revenue; profit before tax − tax = profit

A profit-and-loss statement is rescaled only when its size and at least one of the other two
point to the same power of ten and none points elsewhere. A single figure (profit, revenue,
EPS, capital) is rescaled only when the rest of the filing shows that it alone is off. Where a
whole filing is out of line and no single power of ten explains it, the row is marked in
`unit_doubt` and ingest_results counts it as suspect.

Nothing is lost: `corrections` records every change ("net_profit:3;revenue:3" = filed 10³
times too big), `as_filed` undoes them, and the raw filings stay as downloaded. `doubtful`
names single figures that look wrong but can't be put right (EPS, paid-up capital, or a profit
that is a sliver of what the rest of the filing gives: GLENMARK's Mar 2026 profit was filed as a
loss of ₹9.5 lakh, beside ₹301 crore after tax). The rest of such a filing is sound, so it stays,
and `usable` gives readers the table with those figures left blank.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

FLOWS = ["revenue", "other_income", "total_income", "total_expenses", "depreciation", "finance_cost",
         "profit_before_tax", "tax", "net_profit", "excise_duty", "exceptional_items"]
SIZES = ["revenue", "total_income", "total_expenses"]
SHEET = ["equity", "borrowings", "total_assets"]
FACE_VALUES = {1, 2, 3, 4, 5, 6, 8, 10, 20, 25, 50, 100, 1000}

MAX_POWER = 8
FIT = 0.15            # log10: EPS × shares within 1.4 times of a power of ten
CAPITAL_FIT = 0.05    # log10: capital within 12% of a power of ten times its neighbours'
SIZE_FIT = 0.5        # log10: a quarter's size is within about 3 times of its neighbours'
OFF = 0.7             # log10: 5 times out before anything is questioned
MIN_EPS = 0.05        # EPS has two decimals: below this, rounding alone is over 10%
NEIGHBOURS = 8        # nearest sound filings, same company and basis
NEIGHBOUR_DAYS = 1100
MIN_NEIGHBOURS = 3
MOST_WRONG = 0.4      # share of a company's filings that can be rescaled before it's unclear which are right
SUM_FIT = 0.02        # how closely sums within a filing must agree


def _log(s: pd.Series) -> np.ndarray:
    v = pd.to_numeric(s, errors="coerce").abs().to_numpy(dtype=float)
    return np.log10(np.where(v > 0, v, np.nan))


def capital_powers(x: np.ndarray, by_eps: np.ndarray | None = None) -> np.ndarray:
    """The power of ten each filing's capital is off by, for one company in date order (log10 values).

    The smoothest history wins: each step costs its size, and each filing called wrong a little,
    so a spell at 1,000 times the usual level is an error however long, and a lasting rise isn't.
    `by_eps` (log10 of capital ÷ what profit ÷ EPS makes it) has a small say too: where a company
    typed the same wrong capital most of the time, it tells which of the two levels is real."""
    out = np.zeros(len(x), dtype=int)
    known = np.flatnonzero(np.isfinite(x))
    if len(known) < 2 or np.abs(np.diff(x[known])).max() < 1 - CAPITAL_FIT:
        return out
    powers = np.arange(-MAX_POWER, MAX_POWER + 1)
    wrong = 0.03 * (powers != 0)
    levels = x[known][:, None] - powers  # what the capital would really be
    hint = np.zeros(len(x)) if by_eps is None else by_eps
    here = np.nan_to_num(0.1 * np.minimum(np.abs(hint[known][:, None] - powers), 1)) + wrong
    cost, back = here[0], []
    for i in range(1, len(known)):
        total = cost[:, None] + np.abs(levels[i - 1][:, None] - levels[i][None, :])
        back.append(total.argmin(axis=0))
        cost = total.min(axis=0) + here[i]
    j = int(cost.argmin())
    path = [j]
    for b in reversed(back):
        j = int(b[j])
        path.append(j)
    out[known] = powers[path[::-1]]
    return out


def _near(a, b, fit: float = SUM_FIT) -> bool:
    return pd.notna(a) and pd.notna(b) and abs(a - b) <= max(fit * max(abs(a), abs(b)), 0.02)


def _power(value: float, fit: float) -> int | None:
    """The whole power of ten `value` (a log10 ratio) stands for, or None if it isn't close to one."""
    if not np.isfinite(value):
        return None
    k = int(round(value))
    return k if abs(value - k) <= fit else None


class _Company:
    """One company's filings in date order, with what each piece of evidence says about them."""

    def __init__(self, g: pd.DataFrame):
        self.g = g
        self.days = pd.to_datetime(g["period_end"]).to_numpy().astype("datetime64[D]").astype(int)
        self.basis = g["consolidated"].to_numpy(dtype=bool)
        capital = _log(g["paid_up_capital"])
        eps = pd.to_numeric(g["eps"], errors="coerce").abs().to_numpy(dtype=float)
        profit_per_eps = np.where(eps >= MIN_EPS, _log(g["net_profit"]) - _log(g["eps"]), np.nan)
        face = pd.to_numeric(g["face_value"], errors="coerce").reset_index(drop=True)
        self.face = face.where(face.isin(FACE_VALUES)).ffill().bfill().to_numpy(dtype=float)
        own = profit_per_eps - capital + np.log10(self.face)
        self.capital = capital_powers(capital, -own)
        self.bracketed = self._settle(own)
        level = pd.Series(capital - self.capital)
        self.level = level.to_numpy(dtype=float)
        self.shares = level.ffill().bfill().to_numpy(dtype=float) - np.log10(self.face)
        self.implied = profit_per_eps - self.shares
        self.sizes = np.column_stack([_log(g[c]) for c in SIZES])
        # Filings whose EPS, or failing that whose capital, shows nothing wrong: what others are measured by.
        self.sound = (self.capital == 0) & ~(np.abs(self.implied) > 0.3)

    def _settle(self, own: np.ndarray) -> np.ndarray:
        """True for filings whose capital is back at the usual level both before and after.

        A ten-fold rise that never comes back, and that the filings' EPS agrees with, is a real issue
        of shares (Indiabulls' merger, 2025), so it isn't called an error. `own`: how far
        profit ÷ EPS is from the share count the filing itself gives."""
        usual = np.flatnonzero(self.capital == 0)
        first, last = (usual[0], usual[-1]) if len(usual) else (0, -1)
        where = np.arange(len(self.capital))
        inside = (where > first) & (where < last)
        for run in (where < first, where > last):
            for k in (-1, 1):
                rows = run & (self.capital == k)
                fits = np.abs(own[rows & np.isfinite(own)]) <= 0.3
                if rows.any() and (not len(fits) or fits.mean() >= 0.5):
                    self.capital[rows] = 0
        return inside

    def _near(self, i: int, days: int = NEIGHBOUR_DAYS, basis: bool = True) -> np.ndarray:
        """The other filings within `days`, nearest first."""
        near = np.abs(self.days - self.days[i]) <= days
        if basis:
            near &= self.basis == self.basis[i]
        near = np.flatnonzero(near)
        near = near[near != i]
        return near[np.argsort(np.abs(self.days[near] - self.days[i]), kind="stable")]

    def usual_face(self, i: int) -> bool:
        return bool((self.face[self._near(i, 750, basis=False)[:6]] == self.face[i]).mean() >= 0.5)

    def usual_capital(self, i: int, fit: float = CAPITAL_FIT) -> bool:
        """With its power of ten taken off, the capital is what a nearby filing gives (within 12%, unless `fit` says)."""
        near = self._near(i, basis=False)
        near = near[(self.capital[near] == 0) & np.isfinite(self.level[near])][:NEIGHBOURS]
        return bool(len(near)) and bool((np.abs(self.level[near] - self.level[i]) <= fit).any())

    def put_right(self, fixed: dict[int, int]) -> None:
        """Statements just rescaled become sound neighbours, so a long spell can be worked through."""
        for i, k in fixed.items():
            self.sizes[i] -= k
            self.sound[i] = True

    def isolated(self, i: int) -> bool:
        """Most filings around this one have EPS, profit and shares in step, on the same face value —
        so the odd one out is this filing, not a face value or capital that is wrong for years."""
        near = self._near(i, 750, basis=False)
        near = near[np.isfinite(self.implied[near])][:6]
        good = self.sound[near] & (self.face[near] == self.face[i])
        return len(near) >= 4 and good.mean() >= 0.6

    def size(self, i: int, spread: float = SIZE_FIT) -> float:
        """log10 of how many times bigger this filing is than its nearest sound neighbours
        (unknown where those differ among themselves by more than `spread`)."""
        near = self._near(i)
        near = near[self.sound[near]][:NEIGHBOURS]
        gaps = []
        for c in range(len(SIZES)):
            values = self.sizes[near, c]
            values = values[np.isfinite(values)]
            if np.isfinite(self.sizes[i, c]) and len(values) >= MIN_NEIGHBOURS and values.std() < spread:
                gaps.append(self.sizes[i, c] - np.median(values))
        return float(np.median(gaps)) if gaps else np.nan


def _after_tax(r: dict) -> float | None:
    if pd.isna(r.get("profit_before_tax")):
        return None
    return r["profit_before_tax"] - (r["tax"] if pd.notna(r.get("tax")) else 0)


def _surplus(r: dict) -> float | None:
    """Income less expenses: profit before tax, but for exceptional items and associates."""
    if pd.isna(r.get("total_income")) or pd.isna(r.get("total_expenses")):
        return None
    return r["total_income"] - r["total_expenses"]


def _trust(c: _Company, i: int, k: int, r: dict) -> bool:
    """Is `k` safe to take off a whole statement? A ten-fold move can be a real one (a merger, a big
    project finishing), so that needs a steady company, sums that agree and a return to normal."""
    capital_too = c.capital[i] == k
    if abs(k) > 1:
        return bool(c.bracketed[i] or not capital_too or abs(c.size(i) - k) <= 0.3)
    after = _after_tax(r)
    if after is None or not _near(r["net_profit"], after, 0.05):
        return False
    return bool(c.bracketed[i] and c.usual_capital(i, 0.01) and c.usual_face(i) if capital_too else c.isolated(i) and abs(c.size(i, 0.25) - k) <= 0.2)


def _judge(c: _Company, i: int, r: dict) -> tuple[dict[str, int], set[str], bool, int]:
    """(field → power of ten to take off, fields that look wrong but can't be put right, profit in doubt,
    power of ten the whole statement is off by)."""
    fix: dict[str, int] = {}
    doubtful: set[str] = set()
    implied, size, capital = c.implied[i], c.size(i), int(c.capital[i])
    by_eps = _power(implied, FIT)
    statement = 0

    # The whole statement: size and EPS (or capital, where EPS can't say) name the same power.
    k = by_eps if by_eps else capital if np.isnan(implied) else 0
    if k and abs(size - k) <= SIZE_FIT and _trust(c, i, k, r):
        statement = k
        fix.update({f: k for f in FLOWS if pd.notna(r.get(f)) and r[f] != 0})

    # Capital: only where the filing's own EPS, or its corrected statement, bears it out.
    if capital:
        rest = implied - statement
        if abs(rest) <= FIT or (c.usual_capital(i) and (np.isnan(rest) and abs(capital) > 1 or abs(rest) <= 0.3)):
            fix["paid_up_capital"] = capital
        else:
            doubtful.add("paid_up_capital")

    after_tax, surplus = _after_tax(r), _surplus(r)
    doubt = False
    if not statement and abs(implied) > OFF:
        normal = abs(size) <= SIZE_FIT
        if by_eps and normal and after_tax is not None and _near(r["net_profit"] / 10.0 ** by_eps, after_tax):
            fix["net_profit"] = by_eps                       # the profit line alone
        elif normal and _near(r["net_profit"], after_tax):   # the profit adds up: it's the EPS
            agrees = surplus is not None and _near(r["profit_before_tax"], surplus, 0.25)
            readable = pd.notna(r.get("paid_up_capital")) and abs(r["eps"]) * 10.0 ** (by_eps or 0) >= MIN_EPS
            if by_eps and agrees and readable and c.isolated(i):
                fix["eps"] = -by_eps
            else:
                doubtful.add("eps")
                if by_eps and abs(by_eps) > 1 and not agrees and c.isolated(i):
                    doubtful.add("net_profit")  # profit and profit before tax may both be out
        else:
            # A profit that is a sliver of what both EPS and the sums give is a slip (often the owners'
            # share of other comprehensive income in its place). One far above them can be real: a
            # business sold, say, which the EPS of continuing operations leaves out. A filing out of
            # size the same way as its profit is wrong as a whole.
            sliver = implied < 0 and after_tax is not None and abs(r["net_profit"]) < abs(after_tax) / 5
            outsize = abs(size) > OFF and size * implied > 0
            doubt = bool(outsize or (np.isnan(size) and abs(implied) > 1.5 and not sliver))
            doubtful.add("net_profit" if sliver and not doubt else "eps")
        if "eps" in doubtful and not c.isolated(i):  # years out of step: more likely the capital or face value
            doubtful = (doubtful - {"eps"}) | {"paid_up_capital"}
    elif not statement and np.isnan(implied) and capital:
        doubt = not abs(size) <= 1  # out of size, or nothing to measure it by

    # Revenue alone: income less other income says what it should be.
    revenue, income, other = (r.get(f) for f in ("revenue", "total_income", "other_income"))
    if not statement and pd.notna(revenue) and pd.notna(income) and revenue > 0:
        expected = income - (other if pd.notna(other) else 0)
        k = _power(np.log10(revenue / expected), 0.01) if expected > 0 else None
        if k:
            at = _revenue_size(c, i)
            if at is not None and abs(at - k) <= SIZE_FIT:
                fix["revenue"] = k
    return fix, doubtful, doubt, statement


def _revenue_size(c: _Company, i: int) -> float | None:
    near = c._near(i)
    values = c.sizes[near[c.sound[near]][:NEIGHBOURS], 0]
    values = values[np.isfinite(values)]
    return float(c.sizes[i, 0] - np.median(values)) if len(values) >= MIN_NEIGHBOURS else None


def _sheet_power(g: pd.DataFrame, i: int) -> int | None:
    """The balance sheet's power of ten: equity and total assets both off by it against the company's others.
    (Ten times can be real: Kiri Industries' equity rose that much when it sold DyStar in 2026.)"""
    ks = []
    for f in ("equity", "total_assets"):
        v = _log(g[f])
        others = np.delete(v, i)
        others = others[np.isfinite(others)]
        if not np.isfinite(v[i]) or len(others) < 2:
            return None
        ks.append(_power(v[i] - np.median(others), 0.3))
    return ks[0] if ks[0] == ks[1] and ks[0] is not None and abs(ks[0]) > 1 else None


def correct(df: pd.DataFrame) -> pd.DataFrame:
    """`df` with unit errors put right, and three columns: corrections, doubtful, unit_doubt."""
    df = df.copy()
    order = df.sort_values(["symbol", "period_end", "consolidated"], kind="stable").index
    df = df.loc[order].reset_index(drop=True)
    corrections, doubtful = [""] * len(df), [""] * len(df)
    doubt = np.zeros(len(df), dtype=bool)
    changes: list[tuple[int, str, int]] = []
    fields = [f for f in FLOWS + ["paid_up_capital", "eps"] if f in df]
    sheet = [f for f in SHEET if f in df]
    for _, g in df.groupby("symbol", sort=False):
        c = _Company(g)
        ask = (c.capital != 0) | (np.abs(c.implied) > OFF)
        income = g["total_income"] - g["other_income"].fillna(0)
        ask |= np.abs(_log(g["revenue"]) - _log(income)) > OFF
        rows, left, verdicts = g[fields].to_dict("records"), [int(i) for i in np.flatnonzero(ask)], {}
        while left:
            verdicts.update({i: _judge(c, i, rows[i]) for i in left})
            fixed = {i: verdicts[i][3] for i in left if verdicts[i][3]}
            if not fixed:
                break
            c.put_right(fixed)
            left = [i for i in left if i not in fixed]
        # With nearly as many filings at one level as at the other, nothing says which is real.
        unclear = sum(v[3] != 0 for v in verdicts.values()) > MOST_WRONG * len(g)
        for i, (fix, odd, in_doubt, statement) in verdicts.items():
            at = int(g.index[i])
            if unclear and statement:
                fix, odd, in_doubt = {}, odd | {"paid_up_capital"}, True
            changes += [(at, f, k) for f, k in fix.items() if f in fields]
            corrections[at] = ";".join(f"{f}:{k}" for f, k in sorted(fix.items()))
            doubtful[at], doubt[at] = ";".join(sorted(odd)), in_doubt
        if len(sheet) == len(SHEET) and g["equity"].notna().sum() >= 3:
            for _, b in g.groupby("consolidated"):
                b = b[b["equity"].notna()]
                for i in range(len(b)):
                    k = _sheet_power(b, i)
                    if k:
                        at = int(b.index[i])
                        new = [(at, f, k) for f in sheet if pd.notna(b.iloc[i][f])]
                        changes += new
                        corrections[at] = ";".join(filter(None, [corrections[at], *(f"{f}:{k}" for _, f, k in new)]))
    df[fields + sheet] = df[fields + sheet].astype(float)
    for field, group in pd.DataFrame(changes, columns=["at", "field", "k"]).groupby("field"):
        rows = group["at"].to_numpy()
        df.loc[rows, field] = df.loc[rows, field].to_numpy() / 10.0 ** group["k"].to_numpy(dtype=float)
    df["corrections"], df["doubtful"], df["unit_doubt"] = corrections, doubtful, doubt
    return df


def usable(df: pd.DataFrame) -> pd.DataFrame:
    """The table for readers: a profit or EPS that doesn't fit the rest of its filing is left blank."""
    if "doubtful" not in df:
        return df
    df = df.copy()
    codes, texts = pd.factorize(df["doubtful"].fillna(""))  # a handful of different ones in the whole table
    for field in ("net_profit", "eps"):
        df[field] = df[field].mask(np.array([field in text.split(";") for text in texts], dtype=bool)[codes])
    return df


def as_filed(df: pd.DataFrame) -> pd.DataFrame:
    """The figures as the companies filed them: `correct` undone."""
    df = df.copy()
    for at, text in df.loc[df["corrections"] != "", "corrections"].items():
        for item in text.split(";"):
            field, k = item.split(":")
            df.at[at, field] = df.at[at, field] * 10.0 ** int(k)
    return df
