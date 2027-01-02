"""Response shapes. They document the API at /docs and keep field names stable for clients."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_serializer


class InsolvencyCase(BaseModel):
    """Where the company's own insolvency case stands, by what it told the exchange."""
    status: str = Field(description="in_insolvency | in_liquidation | open_case | plan_approved | petition | ended | unclear")
    level: str = Field(description="stop: in insolvency or liquidation; caution: open case or recent rescue plan; note: only worth a line")
    why: str | None = Field(None, description="For open_case: admitted | stayed | projects (cut down to some of its projects) | quiet (no recent filing says how it stands)")
    since: str | None = Field(None, description="Its first filing about the case")
    date: str = Field(description="When the deciding filing was made")
    quote: str = Field(description="The deciding filing's own words")
    link: str | None = Field(None, description="The filing on NSE")


class WatchList(BaseModel):
    list: str = Field(description="gsm | asm_long | asm_short | esm | ibc (in insolvency) | ica (agreement with its lenders)")
    stage: int
    since: str = Field(description="NSE's file it first appears in, without a break since")
    at_least: bool = Field(description="It may have been on the list before `since`; our files don't go back further")


class WatchNotice(BaseModel):
    kind: str = Field(description="suspension: NSE will stop trading in it; z: it will move to the Z category (series BZ)")
    effective: str
    comply_by: str | None = Field(None, description="It doesn't happen if the company files what is missing by this day")
    link: str = Field(description="NSE's circular")


class Watch(BaseModel):
    """What NSE's extra-watch lists say about the share. Says what the exchange does, not that the company did wrong."""
    as_of: str = Field(description="The day of NSE's file; it holds from the next trading day on")
    level: str = Field(description="none: on no list; caution: on a list, delivery only, or with a notice; stop: suspended, or trades once a week")
    notices_read: bool = Field(description="false: NSE's suspension notices couldn't be read, so `notice` says nothing")
    lists: list[WatchList] = []
    series: str | None = Field(None, description="EQ, or BE and BZ (delivery only)")
    delivery_only: bool = False
    band: float | None = Field(None, description="The most the price may move in a day, %")
    trading: str | None = Field(None, description="weekly | suspended; null when it trades every day")
    notice: WatchNotice | None = None


class BecameCompany(BaseModel):
    symbol: str
    name: str
    page: bool = Field(description="Whether StockSense covers it: a company that has only just begun trading isn't yet")


class Became(BaseModel):
    """What an earlier symbol turned into, from NSE's symbol changes, corporate actions and the companies' own filings."""
    symbol: str
    what: str = Field(description="renamed | split (a demerger) | merged | plan (stopped for a rescue plan in an insolvency case)")
    on: str = Field(description="The day of the new symbol, or for a merger the last day it traded")
    last: str | None = Field(description="The last day it traded under this symbol")
    name: str | None
    isin: str | None
    into: list[BecameCompany] = Field(description="What it became; the first one after a split is the old company under its new symbol. Empty when a merger's filings don't say which company it went into")


class Was(BaseModel):
    symbol: str
    what: str = Field(description="renamed | split | merged")


class WithoutOneOff(BaseModel):
    without: list[float] | None = Field(description="The figure without the one-off gain: at the least and at the most profit the filing allows "
                                                    "(they differ when the tax on the gain isn't filed). 0 for a P/E: the rest is a loss. null: it can't be told")
    word: str | None = Field(description="strong | fair | weak | unclear, going by that; null when the filing leaves it open")


class OneOffGain(BaseModel):
    """A gain that isn't from the ordinary business, inside the four quarters behind `pe`, `roe` or `margin`. Those stay as filed."""
    text: str = Field(description="What it is, how much and in which quarter, in words")
    filed: bool = Field(description="true: the company files it apart, as exceptional or as a business it left. false: it is in another line, "
                                    "and nothing says whether it comes again")
    figures: dict[str, WithoutOneOff] = Field(description="By figure: pe, roe, margin. Only those it changes")


class WorstFall(BaseModel):
    pct: float
    high_date: str
    low_date: str
    back_date: str | None = Field(None, description="First close back at the earlier high; null if not yet")


class IdeaFacts(BaseModel):
    """What could go wrong with a company on a list that suggests some. Null where we don't know."""
    traded: int | None = Field(None, description="Rupees traded on a typical day of the last 60")
    fall: WorstFall | None = Field(None, description="The deepest in five years, by closing prices")
    pledged: float | None = Field(None, description="% of the promoters' stake that is pledged")


class StockOut(BaseModel):
    symbol: str
    name: str
    sector: str = Field(description="StockSense sector code, e.g. it, bank, fmcg")
    sector_label: str
    industry: str | None
    market_cap: float | None = Field(description="₹ crore")
    price: float | None
    change_pct: float | None = Field(description="Day change, %")
    week52_high: float | None
    week52_low: float | None
    pe: float | None = Field(description="Market value ÷ the owners' profit over the last four quarters, from filings; Yahoo's where filings can't give it")
    pb: float | None
    roe: float | None = Field(description="%")
    de: float | None = Field(description="Debt to equity, ratio")
    margin: float | None = Field(description="Net profit margin, %")
    dividend_yield: float | None
    promoter: float | None = Field(description="Promoter holding, %")
    cagr: float | None = Field(description="3-year revenue CAGR, %")
    score: int | None = Field(description="StockSense score 0–100; null when too little data, or when it is withheld because the company is in insolvency")
    updated_at: str | None = Field(description="When its fundamentals were last read")
    price_at: str | None = Field(description="When `price` was taken (UTC)")
    stale: bool = Field(description="Data is over a week older than the latest refresh — usually delisted or renamed")
    pe_from: str | None = Field(None, description="filings | continuing (from filings, without a gain from outside its continuing business) | yahoo, or why there is no P/E: loss (four quarters add up to one) | unclear (the figures we have are far apart, and none is backed up) | undated (delayed prices are on and only Yahoo has one)")
    pe_to: str | None = Field(None, description="The last of the four quarters behind the P/E, when it comes from filings")
    one_off_gain: OneOffGain | None = Field(None, description="Only when a one-off gain makes a figure here look better than the ordinary business. "
                                                              "The words, the score, and sorting and filtering by a figure go by what is left without it")
    split_up: str | None = Field(None, description="The day a part of it became a company of its own (a demerger), within four years. For a year after it there is no "
                                                   "52-week range or dividend yield, and sales that fell across it give no growth")
    used_up: str | None = Field(None, description="Only when losses have used up the owners' money, or all but: the date of the balance sheet that says so. "
                                                  "Debt to equity and return on equity are null then, which isn't a gap in the data")
    insolvency: InsolvencyCase | None = Field(None, description="Only for companies with an insolvency case of their own to mention")
    was: Was | None = Field(None, description="Only in /stocks/search: the earlier symbol searched for, which led here")
    watch: Watch | None = Field(None, description="NSE's extra-watch lists; null when we don't know, which isn't the same as being on none")
    idea: IdeaFacts | None = Field(None, description="Only in /stocks with `ideas`")


class IndexQuote(BaseModel):
    symbol: str
    label: str
    price: float
    change_pct: float | None
    updated_at: str | None


class Breadth(BaseModel):
    advancers: int
    decliners: int
    unchanged: int


class SectorMove(BaseModel):
    sector: str
    label: str
    change_pct: float
    advancers: int
    decliners: int


class Movers(BaseModel):
    gainers: list[StockOut]
    losers: list[StockOut]


class Overview(BaseModel):
    indices: list[IndexQuote]
    breadth: Breadth
    sectors: list[SectorMove]
    movers: Movers
    top_scored: list[StockOut]


class ScreenPage(BaseModel):
    total: int
    page: int
    page_size: int
    results: list[StockOut]
    watch_as_of: str | None = Field(None, description="The day of the extra-watch lists used; null: there are none recent enough, so none were left out")
    left_out: list[StockOut] = Field([], description="With `ideas`: companies that pass but are under extra watch, first page only")



class PeerContext(BaseModel):
    """Where the company's value sits among its sector peers (layer 1)."""
    group: str = Field(description="e.g. 'IT Services companies', or 'companies on NSE' for small sectors")
    peers: int
    p25: float
    median: float
    p75: float
    typical_range: str = Field(description="The middle half of peers, e.g. '14–28%'")
    better_than_pct: float | None = Field(description="Share of peers this company beats (direction-aware); None when not ranked, e.g. a loss-making P/E")
    standing: str | None = Field(description="top quarter | above median | below median | bottom quarter")
    text: str


class ScorePart(BaseModel):
    metric: str
    column: str
    value: float | None = Field(description="null only for the P/E of a company whose last four quarters add up to a loss: it scores 0")
    score: float = Field(description="0–100 for this metric: 70% peer_score + 30% absolute_score")
    peer_score: float | None = Field(None, description="Share of sector peers this company beats on the metric (0–100)")
    absolute_score: float = Field(description="The fixed part's 0–100 for this value: 40 where weak ends, 70 where strong begins")
    weight: float = Field(description="Share of the final score after re-normalising for missing metrics")
    points: float = Field(description="score × weight; parts sum to the composite")
    counted: bool = Field(True, description="false: a one-off gain leaves its word open, so the score leaves it out")
    one_off: str | None = Field(None, description="What a one-off gain does to this figure and its word, in a sentence or two; `note` holds it too")
    without_one_off: list[float] | None = Field(None, description="The figure without a one-off gain, at the least and the most profit the filing allows; `verdict` and `score` go by it, `value` is as filed")
    label: str = Field(description="Plain name, e.g. 'Return on equity'")
    measures: str = Field(description="What the metric tells a beginner")
    verdict: str = Field(description="Where the value falls in healthy_range: strong | fair | weak, or unclear | not judged")
    healthy_range: str | None = Field(description="The strong / fair / weak bands for this kind of business: the word and the 30% absolute part go by them")
    yardstick: str | None = Field(None, description="What those bands compare the company with, in words")
    note: str | None = Field(None, description="Caveat for this kind of company (lenders, one-off profits, …)")
    peers: PeerContext | None = Field(None, description="Layer 1: standing among sector peers")
    stage_note: str | None = Field(None, description="Layer 2: what the company's stage means for this metric")
    market_note: str | None = Field(None, description="Layer 3 (P/E only): the sector's valuation today vs its own history")
    history_note: str | None = Field(None, description="The company against its own history (promoter stake over a year)")
    guardrail: str | None = Field(None, description="An absolute warning that holds whatever peers do")
    source_note: str | None = Field(None, description="Where the figure comes from: the company's own filings or Yahoo Finance")


class ScoreDetail(BaseModel):
    value: int | None
    verdict: str | None = Field(description="Strong (65+), Fair (45–64) or Weak")
    coverage: int = Field(description="How many of the six metrics were available")
    missing: list[str] = Field(default_factory=list, description="Metrics with no data, by label")
    coverage_note: str | None = Field(None, description="What the missing metrics mean for this score")
    missing_notes: dict[str, str] = Field(default_factory=dict, description="Why a missing metric has no figure, by label, where we know")
    not_applicable: list[str] = Field(default_factory=list, description="Metrics that don't apply to this company (e.g. promoter holding with no promoter group)")
    stage: str | None = Field(None, description="loss-making | high growth | steady | unknown — how to read the metrics")
    stage_text: str | None = None
    breakdown: list[ScorePart]


class MetricGuide(BaseModel):
    metric: str
    label: str
    measures: str
    higher_is_better: bool
    weight: float = Field(description="Weight in the StockSense score")
    healthy_range: str | None = Field(description="The score's strong / fair / weak bands for this sector")
    yardstick: str | None = Field(None, description="What those bands compare a company with, in words")
    peers: PeerContext | None = Field(description="What's typical among this sector's companies (no company value, so not ranked)")
    watch_for: str | None = Field(None, description="The common trap when reading this metric")


class FinancialQuarter(BaseModel):
    period_end: str
    revenue: float | None = Field(description="₹ crore; for lenders net interest income + other income")
    net_profit: float | None = Field(description="₹ crore, owners' share")
    eps: float | None
    margin_pct: float | None
    exceptional: float | None = Field(None, description="₹ crore the company files as exceptional, minus for a cost; only when a tenth or more of the profit before it. Inside net_profit")
    before_exceptional: float | None = Field(None, description="₹ crore, profit before exceptional items and tax")


class FinancialYear(BaseModel):
    fiscal_year: int = Field(description="Year ending 31 March")
    revenue: float | None
    net_profit: float | None
    margin_pct: float | None
    exceptional: float | None = None
    before_exceptional: float | None = None


class FilingMetrics(BaseModel):
    as_of: str = Field(description="Quarter end of the latest four quarters used")
    net_margin: float | None
    revenue_cagr_3yr: float | None
    roe: float | None
    debt_equity: float | None


class MarginHistory(BaseModel):
    now: float | None
    low: float | None
    median: float | None
    high: float | None
    since: str
    percentile: int = Field(description="Share of the last five years' trailing margins below today's")
    includes_excise: bool = Field(False, description="Measured on revenue including excise duty (older years can't be netted)")


class ResultReaction(BaseModel):
    period_end: str
    filed: str = Field(description="When the result reached the exchange (IST)")
    revenue_yoy_pct: float | None
    profit_yoy_pct: float | None
    move_1d_pct: float | None
    excess_1d_pct: float | None = Field(description="The share's move minus NIFTY 50's, next trading day")
    move_5d_pct: float | None
    excess_5d_pct: float | None


class FinancialNotes(BaseModel):
    quarters: list[str] = []
    years: list[str] = []


class Financials(BaseModel):
    symbol: str
    source: str
    unit: str
    basis: str = Field(description="consolidated or standalone — never a mix")
    kind: str
    revenue_means: str
    quarters: list[FinancialQuarter]
    years: list[FinancialYear]
    margin_history: MarginHistory | None = None
    reactions: list[ResultReaction] = []
    reaction_note: str | None = None
    metrics: FilingMetrics
    notes: FinancialNotes = Field(FinancialNotes(), description="What a reader needs to know about the bars: a period left out and why, or one holding an exceptional item")


class HolderQuarter(BaseModel):
    quarter_end: str
    promoter_pct: float | None
    public_pct: float | None
    employee_trusts_pct: float | None
    fii_pct: float | None = Field(None, description="Foreign institutions (FPIs); latest quarters only")
    dii_pct: float | None = Field(None, description="Domestic institutions: mutual funds, insurers, banks, pension funds")
    mutual_funds_pct: float | None = None
    insurance_pct: float | None = None
    small_retail_pct: float | None = Field(None, description="Individuals holding up to ₹2 lakh of share capital")
    government_pct: float | None = None
    promoter_pledged_pct: float | None = Field(None, description="Share of the promoters' stake pledged (patterns from 2024)")
    promoter_encumbered_pct: float | None = Field(
        None, description="Share of the promoters' stake pledged or otherwise encumbered (non-disposal undertakings etc.)")


class Pledge(BaseModel):
    as_of: str
    pledged_pct_of_promoter: float | None = Field(description="Share of the promoters' own stake pledged")
    pledged_pct_of_total: float | None
    all_pledges_pct_of_total: float | None = Field(description="Every depository pledge by any holder — context only")


class Holders(BaseModel):
    symbol: str
    source: str
    quarters: list[HolderQuarter]
    pledge: Pledge | None
    trend_note: str | None
    pledge_warning: str | None
    institutions_note: str | None = Field(None, description="How foreign and domestic institutions moved their stakes over the past year")
    pledge_note: str | None = Field(None, description="How much of the promoters' stake is pledged, and how that moved over the past year")


class LearnMetrics(BaseModel):
    sector: str
    sector_label: str
    market_note: str | None = Field(description="How the sector (or market) is valued today vs its own history")
    stages: dict[str, str] = Field(description="How a company's stage changes the reading")
    metrics: list[MetricGuide]


class Spread(BaseModel):
    companies: int = Field(description="How many companies have the figure")
    p25: float
    median: float
    p75: float


class MarketSpread(Spread):
    p10: float
    p90: float


class SectorSpread(Spread):
    sector: str
    label: str


class UsualMetric(BaseModel):
    metric: str
    period: str | None = Field(description="The day the accounts behind most of the figures run to")
    read_on: str | None = Field(description="The day the filings were last read")
    everyone: MarketSpread | None
    from_filings: int = Field(description="How many of the figures come from the companies' own filings; the rest are Yahoo Finance's")
    below_zero: int = Field(description="Companies below zero: a loss, or shrinking sales. For P/E, companies without one because of a loss")
    groups: list[SectorSpread] = Field(description="Kinds of business with at least ten figures, by code: no order of merit")


class Available(BaseModel):
    financials: bool = Field(description="GET /stocks/{symbol}/financials has filed results for this company")
    holders: bool = Field(description="GET /stocks/{symbol}/holders has shareholding filings for this company")
    dividends: bool = Field(False, description="GET /stocks/{symbol}/dividends has corporate actions for this company")
    events: bool = Field(False, description="GET /stocks/{symbol}/events has announcements or insider trades")
    concall: bool = Field(False, description="GET /stocks/{symbol}/concall has an earnings-call transcript")
    business: bool = Field(False, description="GET /stocks/{symbol}/business has something its filings say about what it does")
    trading: bool = Field(False, description="GET /stocks/{symbol}/trading has its traded value and past moves")


class CallQuote(BaseModel):
    page: int = Field(description="Page of the transcript PDF")
    text: str = Field(description="The sentence, as said on the call")
    topic: str | None = Field(None, description="revenue, margins, loans, capex, orders…")


class GuidanceChange(BaseModel):
    topic: str
    status: str = Field(description="changed, new, repeated (same figures) or dropped, against the previous call")
    now: CallQuote | None
    before: CallQuote | None


class SourceQuote(BaseModel):
    page: int = Field(description="Page of the transcript PDF")
    text: str = Field(description="The sentence, as said on the call")


class SummarySentence(BaseModel):
    kind: str = Field(description="results, guidance, change or risk")
    text: str = Field(description="One plain sentence, written by a language model")
    quotes: list[SourceQuote] = Field(description="What was said on the call that the sentence rests on")


class CallSummary(BaseModel):
    note: str = Field(description="Says a computer wrote it; show it with the summary, and each sentence with its quotes and pages")
    written: str = Field(description="When the summary was written")
    model: str = Field(description="The language model that wrote it, with its version")
    sentences: list[SummarySentence]


class Concall(BaseModel):
    symbol: str
    source_note: str
    filed: str = Field(description="When the transcript was filed with NSE")
    source: str = Field(description="The transcript PDF on NSE")
    previous_filed: str | None
    highlights: list[CallQuote] = Field(description="Results management reported in its prepared remarks")
    guidance: list[CallQuote] = Field(description="Forward-looking figures management gave")
    changes: list[GuidanceChange]
    summary: CallSummary | None = Field(None, description="The call in 3 to 5 sentences, each with its quotes; null when none "
                                                          "was written or too few sentences passed the checks")


class FiledSource(BaseModel):
    source: str = Field(description="Which filing, and the page when there is one")
    date: str | None = Field(description="When it was filed")
    link: str | None


class FiledQuote(FiledSource):
    quote: str = Field(description="The filing's own words; … marks where they were cut")


class FiledRisk(FiledQuote):
    topic: str


class SalesPart(BaseModel):
    name: str = Field(description="As the company names it")
    share: float = Field(description="% of the year's sales")


class SalesSplit(FiledSource):
    by: str = Field(description="business, region, product or customer (the parts name who pays it, not what it does)")
    group: bool = Field(description="True when the figures cover the company and its subsidiaries")
    to: str | None = Field(None, description="Last day of the year they cover; null for an annual report's table")
    parts: list[SalesPart]
    internal: float | None = Field(description="% of the parts' sales made to each other, counted in every share; null when small")


class OneBusiness(FiledSource):
    name: str


class ListedProducts(FiledSource):
    parts: list[SalesPart] = Field(description="Lines of the table of products in its annual report, for the company without its subsidiaries. "
                                               "They needn't add up: a line that didn't read cleanly is left out")


class ExportShare(FiledSource):
    share: float = Field(description="% of turnover")


class ReportLink(BaseModel):
    years: str
    link: str


class Business(BaseModel):
    symbol: str
    source_note: str
    about: FiledQuote | None = Field(None, description="One sentence on what it does; null when none passed the checks")
    sales: SalesSplit | None = None
    only: OneBusiness | None = Field(None, description="The one business a company reports, when it doesn't split its sales")
    listed: ListedProducts | None = Field(None, description="When `sales` isn't that table already")
    exports: ExportShare | None = None
    customers: FiledQuote | None = None
    risks: list[FiledRisk] = Field(default_factory=list, description="At most two")
    report: ReportLink | None = Field(None, description="Its latest annual report, when we have read one")


class CompanyAddress(BaseModel):
    symbol: str
    enough: bool = Field(description="It trades, and at least a year of its results has been filed and read")


class FundAddress(BaseModel):
    code: int
    name: str
    enough: bool = Field(description="At least three years of returns")


class EtfAddress(BaseModel):
    symbol: str
    was: list[str] = Field([], description="Symbols it used to have, which lead to this one")
    enough: bool = Field(description="A year on the exchange, and a NAV to set beside its price")


class Addresses(BaseModel):
    companies: list[CompanyAddress]
    funds: list[FundAddress]
    themes: list[str]
    etfs: list[EtfAddress] = []


class ThemeRef(BaseModel):
    id: str
    name: str


class TypicalPe(BaseModel):
    median: float | None = Field(description="Middle P/E today; null when fewer than five companies have one")
    counted: int = Field(description="Companies with a P/E")
    without: int = Field(description="Companies without one, usually because they made a loss")


class ThemeSummary(ThemeRef):
    line: str = Field(description="What it is, in one line")
    companies: int
    smaller: int = Field(description="Companies worth under ₹30,000 crore, the screener's small companies")
    stated: int = Field(description="Companies that state how much of their sales it brings")
    pe: TypicalPe


class LeftOut(BaseModel):
    name: str
    why: str


class Themes(BaseModel):
    generated_at: str | None
    since: str | None = Field(description="Filings are read from this day on")
    source: str
    market_pe: TypicalPe
    themes: list[ThemeSummary]
    left_out: list[LeftOut] = Field(description="Themes looked at and not listed, with the reason")


class ThemeRisk(BaseModel):
    title: str
    text: str


class ThemeEvidence(BaseModel):
    kind: str = Field(description="order | making | share (of sales, in an annual report or a call) | says (in an earnings call) | sales (its split of sales) | only (the one business it reports) | does (what it says it does)")
    date: str = Field(description="When it was filed")
    quote: str = Field(description="The filing's own words")
    source: str = Field(description="Which document, with the page where there is one")
    link: str | None = Field(description="The filing on NSE")


class ThemeOrder(BaseModel):
    value_cr: float = Field(description="The largest order among the quoted filings, ₹ crore")
    date: str
    sales_cr: float = Field(description="The company's sales over its last four quarters, ₹ crore")
    of_sales: float = Field(description="The order as % of those sales. An order can take years to deliver, so this isn't the theme's share of sales")


class ThemeTrading(BaseModel):
    typical: int = Field(description="Rupees traded on a typical day of the last 60")
    fall: WorstFall | None = Field(None, description="The deepest in five years, by closing prices")


class SharesOverYears(BaseModel):
    """What happened to the shares of one group over `years` years, from every month-end. In % of `cases`."""
    model_config = {"populate_by_name": True}
    first: int = Field(alias="from", description="Rank by how much was traded")
    last: int | None = Field(None, alias="to")
    cases: int
    lower: float
    halved: float
    stopped: float


class QuietAndBusy(BaseModel):
    since: str
    years: int
    quiet: SharesOverYears = Field(description="The least traded shares")
    busy: SharesOverYears = Field(description="The most traded")


class ThemeCompany(BaseModel):
    stock: StockOut
    near: bool = Field(description="Its industry is close to the theme; false means the theme is probably a side of the business")
    share: float | None = Field(description="% of sales the filing states for the theme; null when it isn't stated")
    mixed: bool = Field(False, description="Other things are in the same line, so `share` is the most it can be and not the least")
    filings: int = Field(description="Filings that show it, on different days")
    latest: str = Field(description="The newest of them")
    red_flags: int = Field(description="Red-flag filings in the past year: defaults, insolvency, an auditor resigning")
    order: ThemeOrder | None = Field(None, description="Null when no quoted order states its value clearly, or a year's sales aren't known")
    trading: ThemeTrading | None = None
    evidence: list[ThemeEvidence]


class ThemeDetail(ThemeSummary):
    what: str
    why: str
    wrong: list[ThemeRisk]
    counts: str = Field(description="What puts a company in this theme")
    generated_at: str | None
    since: str | None
    market_pe: TypicalPe
    odds: QuietAndBusy | None = Field(None, description="How often little-traded shares halved, beside the most traded")
    members: list[ThemeCompany] = Field(description="Smallest market value first; companies without one last")


class DividendYear(BaseModel):
    fiscal_year: int = Field(description="Year ending 31 March, by ex-date")
    per_share: float


class LastDividend(BaseModel):
    ex_date: str
    per_share: float


class CapitalAction(BaseModel):
    ex_date: str
    kind: str = Field(description="split, bonus, rights, restructuring (demerger/merger), consolidation")
    subject: str


class ShareAction(BaseModel):
    ex_date: str
    shares: float | None = Field(description="How many shares each one held becomes: 2 after a 1:1 bonus")
    dividend: float | None = Field(description="₹ a share, before tax")
    other: str | None = Field(description="rights, restructuring, or a split or bonus whose ratio isn't known")
    subject: str


class ShareActions(BaseModel):
    as_of: str
    since: str
    symbols: dict[str, list[ShareAction]]


class ShareNames(BaseModel):
    names: list[tuple[str, str]] = Field(description="[symbol, name] of every covered company, the largest first")
    was: dict[str, str] = Field(description="Earlier symbol: today's symbol, for covered companies")
    sme: list[tuple[str, str | None]] = Field(description="[symbol, name] of shares on NSE's SME board, which aren't covered")
    old: list[Became] = Field([], description="Earlier symbols of companies that split up or merged into another, which one new symbol can't answer for")
    etfs: list[tuple[str, str, list[str]]] = Field([], description="[symbol, name, earlier symbols] of the ETFs on NSE")


class WorkCompany(BaseModel):
    symbol: str
    name: str
    cap: int | None = Field(description="Worth, ₹ crore")
    typical: int | None = Field(description="Rupees traded on a typical day; null when we don't know")
    price: float | None = Field(None, description="What one share costs, in rupees")
    says: list[tuple[str, str, float | None, int, str | None]] = Field(description="[kind, the filing's words, % of sales, index in `sources`, link]. Kinds: "
        "part (of its sales, by its results) | only (the one business it reports) | listed (its annual report's table of products) | about (a sentence on "
        "what it does) | named (a business its latest results name, without a year's share) | buyers (who buys) | told (an order or a product it told NSE of) | "
        "kind (not its words: the kind of business we hold for it, and `source` says why it is here). Only named and told have a link here. Empty: nothing")
    watch: Watch | None = Field(None, description="Only when it is on a list or under a notice")
    insolvency: InsolvencyCase | None = None

    @model_serializer(mode="wrap")
    def _only_what_there_is(self, whole):
        # Thousands of these go in one answer. What is inside `watch` and `insolvency` stays whole, as on a company's own page.
        return {k: v for k, v in whole(self).items() if v not in (None, [])}


class Work(BaseModel):
    """What every company says it does, for finding one by a word such as "pumps". The browser does the searching."""
    generated_at: str | None
    watch_as_of: str | None = Field(description="NSE's extra-watch lists; null when we don't have recent ones")
    sources: list[str]
    companies: list[WorkCompany] = Field(description="By symbol: no order of merit")


class PriceMove(BaseModel):
    pct: float
    market_pct: float | None = Field(None, description="NIFTY 500 over the same days")


class RisesOver(BaseModel):
    """What happened to every share of the group, from every month-end, over one length of time. All in % of `cases`."""
    cases: int
    closed: list[float] = Field(description="Closed higher by each of `gains`, or more, at the end")
    touched: list[float] = Field(description="Closed higher by each of `gains`, or more, on any day of it")
    lower: float = Field(description="Ended below where they started")
    halved: float = Field(description="Ended at half or less")
    stopped: float = Field(description="No longer trading at the end; their last price is used")


class SharesAlike(BaseModel):
    """The shares that were traded about as much, by rank of traded value on each past day."""
    model_config = {"populate_by_name": True}
    since: str | None
    gains: list[int]
    first: int = Field(alias="from")
    last: int | None = Field(None, alias="to", description="Null for every share after `from`")
    periods: dict[str, RisesOver] = Field(description="1w, 1m, 3m, 6m, 1y, 2y, 3y")


class Trading(BaseModel):
    symbol: str
    source: str
    as_of: str
    last_day: str = Field(description="The last day it traded")
    first_day: str | None = Field(None, description="Its first day on NSE; null when it was there before 2010")
    series: str = Field(description="EQ as usual, BE trade for trade, BZ for breaking listing rules")
    typical: int = Field(description="Rupees traded on the middle day of the last `sessions`, days without a trade counted as 0")
    recent: int = Field(description="The same over the last 5 sessions")
    sessions: int
    days_traded: int
    one_price_days: int = Field(description="Days on which every trade was at one price")
    moves: dict[str, PriceMove | None] = Field(description="1m, 3m, 1y")
    fall: WorstFall | None = Field(None, description="The deepest in five years, by closing prices")
    alike: SharesAlike | None = Field(None, description="Null while it has traded for under 20 sessions")


class SmeShare(BaseModel):
    """A share on NSE's SME board. Null parts are ones we have nothing on."""
    symbol: str
    name: str | None = None
    price: float | None = Field(None, description="The last close, as traded, on trading.last_day")
    lot: int | None = Field(None, description="Shares in one lot, the least that can be bought or sold in one order")
    trading: Trading | None = Field(None, description="Series SM as usual, ST trade for trade, SZ for breaking listing rules. `alike` is always null")
    watch: Watch | None = Field(None, description="NSE's extra-watch lists; null when we don't know")


class Dividends(BaseModel):
    symbol: str
    source: str
    years: list[DividendYear]
    ttm_per_share: float
    paid_years_in_a_row: int
    streak_since_data_start: bool = Field(False, description="The streak reaches back to where the data starts")
    data_from_fiscal_year: int | None = None
    last_dividend: LastDividend | None
    capital_actions: list[CapitalAction]
    note: str | None = Field(None, description="The dividend habit and yield at today's price, in one line")


class StockDetail(BaseModel):
    stock: StockOut
    score: ScoreDetail
    pe_note: str | None = Field(None, description="Where the P/E comes from, or why there is none, in a sentence")
    peers: list[StockOut]
    available: Available = Field(description="Which company-page panels have data, so the UI can skip the rest")
    themes: list[ThemeRef] = Field(default_factory=list, description="Themes its own filings put it in (GET /themes)")
    became: Became | None = Field(None, description="Only for a symbol that no longer trades and whose end our data explains")


class PricePoint(BaseModel):
    t: int = Field(description="Unix seconds")
    close: float


class ChartDividend(BaseModel):
    t: int = Field(description="The first point from the ex-date on")
    ex_date: str
    per_share: float
    pct: float = Field(description="Of the price the evening before")


class History(BaseModel):
    symbol: str
    range: str
    points: list[PricePoint]
    dividends: list[ChartDividend] = Field([], description="Days in this period when a dividend of 3% of the price or more was paid, which look like a fall")
    with_dividends_pct: float | None = Field(None, description="The change over the period with those dividends counted, when there are any")
    starts: str | None = Field(None, description="The chart starts here and not earlier: the price moved further that day than NSE's limit allows, and nothing on record explains it")


class SectorEffect(BaseModel):
    sector: str
    code: str | None = Field(description="Screener sector code, when one exists")
    effect: str = Field(description="risk | opportunity | haven | watch")
    label: str


class Alert(BaseModel):
    date: str
    symbol: str
    kind: str = Field(description="price_move | unusual_volume | results_filed | large_order | promoter_stake | pledge_change")
    value: float | None
    text: str = Field(description="What happened, written for a beginner")
    known: bool = Field(True, description="Whether we have a page about it. Not yet for a company listed in the last days, and never for an ETF")


class Alerts(BaseModel):
    generated_at: str | None
    days: list[str] = Field(description="Trading sessions covered, newest first")
    alerts: list[Alert]


class CalendarEvent(BaseModel):
    date: str = Field(description="YYYY-MM-DD, in India")
    kind: str = Field(description="results | dividend | split | bonus | rights | ipo_open | ipo_close | ipo_listing | rbi_policy | holiday")
    symbol: str | None = Field(description="NSE symbol; null for RBI, for a holiday and for an IPO NSE doesn't list yet")
    company: str | None
    detail: str = Field(description="What happens that day, written for a beginner")
    amount: float | None = Field(description="Rupees a share: the dividend, the rights price, or an IPO's top price")
    last_day: str | None = Field(description="Dividends, splits, bonuses, rights: the last trading day before the ex-date")
    confirmed: bool = Field(description="False when the date is worked out from a filing or a usual timetable, not published")
    source_url: str | None = Field(description="The filing or official page behind it")
    known: bool = Field(True, description="Whether we have a page about the company; false when there is no symbol")


class Calendar(BaseModel):
    generated_at: str | None
    start: str | None = Field(description="First day the calendar covers")
    end: str | None = Field(description="Last day the calendar covers")
    sessions: list[str] = Field([], description="Weekend days and holidays of the last weeks on which shares traded all the same")
    total: int = Field(description="Events that match, before `limit`")
    events: list[CalendarEvent]


class CompanyHeadline(BaseModel):
    title: str
    link: str
    source: str = Field(description="Publisher")
    published: str | None


class NewsEvent(BaseModel):
    title: str
    link: str
    source: str
    published: str | None
    topics: list[str]
    sectors: list[SectorEffect]


class Exposure(BaseModel):
    sector: str
    code: str | None
    sensitivity: int = Field(description="Share of recent macro news about this sector, 0–100")
    effect: str
    label: str
    headlines: int


class Geopolitics(BaseModel):
    updated_at: str
    exposure: list[Exposure]
    events: list[NewsEvent]


class AnalogueCell(BaseModel):
    """How a sector did after past events of one type, versus NIFTY 50."""
    sector: str
    horizon_days: int
    n: int = Field(description="Past occurrences with data for this sector")
    mean_excess_pct: float = Field(description="Average return minus NIFTY 50's, in percent")
    median_excess_pct: float
    hit_rate: float = Field(description="Share of occurrences where the sector beat NIFTY 50")
    ci_low_pct: float = Field(description="95% confidence interval of the mean, low end")
    ci_high_pct: float
    baseline_pct: float = Field(description="The sector's average excess return over all days")
    notable: bool = Field(description="The confidence interval excludes the baseline")


class AnalogueEvidence(BaseModel):
    actors: str
    place: str | None
    articles: int
    url: str


class AnalogueOccurrence(BaseModel):
    date: str
    evidence: list[AnalogueEvidence]


class AnalogueSummary(BaseModel):
    code: str
    label: str
    rule: str
    occurrences: int
    first: str | None
    last: str | None


class AnalogueDetail(AnalogueSummary):
    recent: list[AnalogueOccurrence]
    sectors: list[AnalogueCell]


class Analogues(BaseModel):
    generated_at: str
    data_from: str
    data_through: str
    benchmark: str
    horizons_days: list[int]
    method: str
    notable_share: dict[str, float] = Field(
        default_factory=dict,
        description="Per horizon (days), share of sector cells flagged notable; ~0.05 is what chance alone gives",
    )
    sector_sources: dict[str, str]
    events: list[AnalogueSummary]


class Evidence(BaseModel):
    page: int
    quote: str


class Finding(BaseModel):
    id: str
    title: str
    severity: str = Field(description="high | medium | low")
    summary: str
    why: str
    evidence: list[Evidence]
    track_record: str | None = Field(None, description="How past IPOs with this flag did in the six months after listing")


class Check(BaseModel):
    id: str
    title: str
    note: str | None = Field(None, description="What was read, where the prospectus says it in figures")


class ScanResult(BaseModel):
    pages: int
    findings: list[Finding]
    clear: list[Check] = Field(description="Checks that ran and found nothing to warn of")
    unread: list[Check] = Field(default_factory=list, description="Checks that couldn't find the figures they need: not the same as nothing found")


class Health(BaseModel):
    status: str = Field(description="ok | degraded: the database can't be read, or `old_files` isn't empty")
    data_source: str = Field(description="supabase | snapshot | fixture")
    stocks: int
    stale: int
    scored: int
    prices_updated_at: str | None
    files: dict[str, str | None] = Field(description="The day each data file runs to")
    old_files: list[str] = Field(description="Files that should have been rewritten by now")
    no_yahoo: bool = Field(False, description="Nothing from Yahoo Finance or Screener.in is served (STOCKSENSE_NO_YAHOO)")


class Subscription(BaseModel):
    """Times subscribed per category: 2.5 means bids for 2.5× the shares on offer."""

    qib: float | None = Field(description="Qualified institutional buyers")
    nii: float | None = Field(description="Non-institutional (HNI) investors")
    retail: float | None
    employees: float | None
    total: float | None
    updated_at: str | None


class Demand(BaseModel):
    level: str = Field(description="strong | moderate | weak | early — demand so far, not a recommendation")
    summary: str


class Ipo(BaseModel):
    symbol: str
    name: str
    board: str = Field(description="mainboard | sme")
    status: str = Field(description="open | upcoming | closed")
    opens: str | None
    closes: str | None
    price_low: float | None
    price_high: float | None
    shares_offered: float | None
    size_crore: float | None = Field(description="Issue size at the top of the price band, ₹ crore")
    subscription: Subscription
    demand: Demand
    seller: str | None = Field(None, description="Who gets the money: company (new shares) | owners (an offer for sale) | both")


class IpoBoard(BaseModel):
    updated_at: str
    open: list[Ipo]
    upcoming: list[Ipo]


class ProspectusFlag(BaseModel):
    id: str
    title: str
    severity: str = Field(description="high | medium | low (a past IPO's smaller sale by its owners)")
    summary: str


class PipelineFlag(ProspectusFlag):
    track_record: str | None = Field(None, description="How past IPOs with this flag did after listing")


class MinorFinding(BaseModel):
    id: str
    summary: str


class PipelineIssue(BaseModel):
    company: str
    filed: str = Field(description="When the red herring prospectus was filed with SEBI")
    url: str = Field(description="The filing on SEBI's site")
    price_band: str | None = Field(description="When a price-band filing followed the RHP, if one has")
    price_band_url: str | None
    opens: str | None = Field(None, description="First day to apply, as printed in the prospectus")
    closes: str | None = Field(None, description="Last day to apply, as printed in the prospectus")
    pages: int = Field(description="Pages read; 0 when the PDF couldn't be fetched or read yet")
    flags: list[PipelineFlag] = Field(description="Medium and high findings of the prospectus checker")
    clear: int = Field(description="Checks that found nothing")
    low: int = Field(description="Low-severity findings")
    minor: list[MinorFinding] = Field(default_factory=list, description="The low-severity findings")
    clear_ids: list[str] = Field(default_factory=list, description="The checks that found nothing")
    unread_ids: list[str] = Field(default_factory=list, description="The checks that couldn't find the figures they need")
    notes: dict[str, str] = Field(default_factory=dict, description="For a check that found nothing to warn of: what was read, by the check's id")
    symbol: str | None = Field(None, description="NSE symbol once the company has listed and StockSense tracks it")


class IpoPipeline(BaseModel):
    updated_at: str | None
    window_days: int
    issues: list[PipelineIssue]


class ListingProspectus(BaseModel):
    url: str = Field(description="The red herring prospectus on SEBI's site")
    flags: list[ProspectusFlag] = Field(description="Medium and high findings of the prospectus checker, and any sale by the owners")


class Listing(BaseModel):
    symbol: str
    name: str
    board: str
    listed: str
    issue_price: float | None
    price: float | None = Field(description="Latest price, when StockSense tracks the stock")
    return_pct: float | None = Field(description="Return from issue price to latest price, %")
    prospectus: ListingProspectus | None = Field(None, description="Its prospectus, scanned (mainboard IPOs)")
    day_one_pct: float | None = Field(None, description="From the issue price to the first day's close, %")
    close: float | None = Field(None, description="Last close in the exchange's daily file, for followed companies and others")
    close_date: str | None = None


class IpoSpread(BaseModel):
    """Returns of a group of IPOs; 0.114 = +11.4%."""

    n: int
    p10: float = Field(description="One in ten did worse than this")
    p25: float
    p50: float
    p75: float
    p90: float = Field(description="One in ten did better than this")
    mean: float
    below: int = Field(description="How many were below the price paid")
    bands: list[int] = Field(description="How many fell in each band; the edges are the document's `bands`")


class IpoAgainst(IpoSpread):
    index_p50: float = Field(description="The index over the same dates, median")
    behind: int = Field(description="How many did worse than the index over their own dates")


class IpoAfter(BaseModel):
    stopped: int = Field(description="Had stopped trading by then; counted at their last price")
    allotted: IpoAgainst = Field(description="Paid the issue price; the index from the day the issue closed")
    bought: IpoAgainst = Field(description="Paid the first day's close; the index from that day")


class IpoYear(BaseModel):
    year: int
    n: int
    p50: float = Field(description="Median first day")
    below: int
    over40: int = Field(description="Closed the first day 40% or more above the issue price")


class IpoBoardRecord(BaseModel):
    issues: int
    first: str
    last: str
    gone: int = Field(description="Have stopped trading since: failed, suspended or merged")
    day_one: IpoSpread
    after: dict[str, IpoAfter] = Field(description="6m, 1y and 3y, for issues old enough")
    years: list[IpoYear]


class IpoRecord(BaseModel):
    as_of: str | None = Field(description="Last trading day in the data")
    index: str = "NIFTY 500"
    includes_dividends: bool = False
    bands: list[float] = Field(default_factory=list, description="Edges of the bands counted in `bands`")
    left_out: dict[str, int] = Field(default_factory=dict, description="Issues not counted, by reason")
    boards: dict[str, IpoBoardRecord]


class Announcement(BaseModel):
    at: str = Field(description="When NSE published it (IST)")
    group: str = Field(description="warning | exchange | legal | results | orders | deals | capital | rating | management | business")
    category: str = Field(description="NSE's category")
    title: str
    link: str | None = Field(description="The filing (PDF) on NSE's archive")


class InsiderTrade(BaseModel):
    date: str
    person: str
    role: str = Field(description="Promoters | Promoter Group | Director | Key Managerial Personnel")
    side: Literal["buy", "sell"]
    value_cr: float | None
    pct_after: float | None = Field(description="The person's holding afterwards, % of the company")


class Deal(BaseModel):
    date: str
    kind: str = Field(description="bulk (over 0.5% of the company in a day) | block (₹10 crore+ in the block window)")
    client: str = Field(description="Who bought or sold, as NSE reports it")
    side: str = Field(description="buy | sell")
    quantity: int
    price: float
    value_cr: float


class Insiders(BaseModel):
    bought_cr: float | None
    sold_cr: float | None
    buys: int
    sells: int
    trades: list[InsiderTrade]


class Events(BaseModel):
    symbol: str
    source: str
    since: str | None = Field(description="Announcements from this day on")
    as_of: str | None = Field(None, description="The day they were last collected: nothing newer is here")
    insiders_until: str | None = Field(description="Last day of NSE's insider-trading feed in the data")
    counts: dict[str, int] = Field(description="Notable announcements in the past year, by group")
    announcements: list[Announcement]
    insiders: Insiders | None
    insider_note: str | None
    deals: list[Deal] = Field(default_factory=list, description="Latest bulk/block deals, newest first")
    deals_since: str | None = Field(None, description="First day of bulk/block deals in the data (collected daily)")


class EconomySeries(BaseModel):
    series: str = Field(description="repo_rate | cpi_inflation | iip_growth | fx_reserves | gsec_10y")
    label: str
    unit: str
    value: float
    period: str = Field(description="The month (or day, for the repo rate) the value is for")
    year_ago: float | None
    released: str = Field(description="When it became public (estimated from the usual release lag)")
    source: str
    note: str = Field(description="Where it stands now, for a beginner")
    why: str = Field(description="Why it matters for shares")
    history: list[tuple[str, float]] = Field(description="[period, value], oldest first")


class Economy(BaseModel):
    as_of: str | None
    series: list[EconomySeries]


class OneOff(BaseModel):
    """A jump in a bond or mixed fund's value far beyond all others of its kind: usually money back from a failed loan. It won't come again."""
    date: str = Field(description="The end of the week of the largest one in the last 5 years")
    pct: float = Field(description="What the fund gained in that week, %")
    count: int = Field(description="How many such weeks the last 5 years have")
    return_1y: float | None = Field(description="The fund's return without them, %; null when this period has none")
    return_3y: float | None
    return_5y: float | None


class FundMoved(BaseModel):
    """The fund at the house that had it before another took it over. Its figures run through."""
    was: str = Field(description="Its name there")
    amc: str = Field(description="The fund house that had it")
    on: str = Field(description="The first NAV held under its code of today")


class FundMedians(BaseModel):
    return_1y: float | None = Field(description="Median 1-year return of the category's current funds, %")
    return_3y: float | None = Field(description="Median 3-year CAGR, %")
    return_5y: float | None = Field(description="Median 5-year CAGR, %")
    rolling_3y_beat_pct: float | None = Field(description="Median share of rolling 3-year periods beating the category median, %")
    volatility: float | None = Field(description="Median annualised volatility of weekly returns over 3 years, %")
    max_drawdown: float | None = Field(description="Median worst fall from a peak, % (negative)")


class FundCategory(BaseModel):
    group: str = Field(description="Equity, Hybrid, Debt, Index Fund, Solution Oriented, Fund of Funds or Life Cycle")
    category: str = Field(description="SEBI category, one name for AMFI's old and new spellings")
    funds: int = Field(description="Current direct-plan growth funds in it")
    mixed: bool = Field(False, description="Its funds hold such different things that they have no middle fund: every median is null")
    median: FundMedians
    fall_through_2020: float | None = Field(None, description="Median worst fall of the funds already open before the crash of 2020, %; "
                                                              "the plain median also has younger funds that never went through one")


class FundCategories(BaseModel):
    as_of: str | None = Field(description="Latest NAV date")
    notes: dict[str, str] = Field(description="What each figure means, in plain words")
    categories: list[FundCategory]


class RegularPlan(BaseModel):
    """The same fund's regular plan, sold through a bank, agent or adviser, whose commission comes out of the fund."""
    code: int = Field(description="AMFI scheme code of the regular plan's growth option")
    isin: str | None
    nav: float
    nav_date: str
    gap_1y: float | None = Field(description="How much less it earned than the direct plan over the last year, percentage points, "
                                             "from both plans' NAVs on the same dates; null when the fund is too young")
    gap_3y: float | None = Field(description="The same, a year over 3 years (CAGR)")
    gap_5y: float | None = Field(description="The same, a year over 5 years (CAGR)")


class FundSummary(BaseModel):
    code: int = Field(description="AMFI scheme code of the direct plan's growth option")
    name: str
    amc: str | None
    group: str
    category: str
    tracks: str | None = Field(None, description="What a passive fund follows (NIFTY 50, NIFTY Next 50, BSE Sensex, NIFTY 100, "
                                                 "NIFTY Midcap 150, NIFTY Smallcap 250, NIFTY 500; Gold or Silver for those "
                                                 "funds of funds); null otherwise")
    isin: str | None
    nav: float
    nav_date: str
    launched: str | None = Field(description="The scheme's launch date (AMFI scheme master)")
    history_from: str = Field(description="First NAV StockSense holds for this plan (weekly history goes back ~10 years)")
    age_years: float = Field(description="Years since launch (or since history_from when the launch date is unknown)")
    min_investment: float | None = Field(description="Minimum lump-sum investment, ₹ (AMFI scheme master)")
    expense_ratio: float | None = Field(None, description="Total expense ratio of the direct plan, % a year, as last published; "
                                                          "null when not known (no cleared source yet)")
    expense_ratio_date: str | None = Field(None, description="The day that expense ratio is for")
    regular: RegularPlan | None = Field(None, description="Its regular plan; null when there is none, it couldn't be matched for certain, "
                                                           "or a list wasn't asked for it (regular=true)")
    return_1y: float | None = Field(description="Return over the last year, %")
    return_3y: float | None = Field(description="Annualised return (CAGR) over 3 years, %")
    return_5y: float | None = Field(description="Annualised return (CAGR) over 5 years, %")
    rolling_3y_beat_pct: float | None = Field(description="Share of weekly rolling 3-year periods in which the fund beat the "
                                                          "median of similar funds (its category, `kin` or index), %")
    rolling_3y_periods: int = Field(description="How many rolling periods that share is over")
    volatility: float | None = Field(description="Annualised volatility of weekly returns over the last 3 years, %")
    max_drawdown: float | None = Field(description="Worst fall from a peak in the history held, % (negative)")
    one_off: OneOff | None = Field(None, description="Set when the returns of the last 5 years hold a jump that won't come again")
    kin: str | None = Field(None, description="In a category that mixes too much, the narrower kind the fund is compared within")
    moved: FundMoved | None = Field(None, description="Set when another fund house had it before")
    similar_drawdown: float | None = Field(None, description="The middle worst fall of similar funds open for all of this fund's "
                                                             "history, over the same weeks, %; null with fewer than five")
    drawdown_peak: str | None
    drawdown_trough: str | None


class FundList(BaseModel):
    as_of: str | None
    total: int = Field(description="Funds matching the filters (before limit/offset)")
    funds: list[FundSummary]


class NavPoint(BaseModel):
    date: str
    nav: float


class AverageFund(BaseModel):
    """Money spread evenly over every fund of a kind, closed and merged ones included, as an index from mid-2018."""
    by: Literal["category", "tracks", "kind"]
    name: str = Field(description="The category, the index its funds follow, or the narrower kind inside a mixed category")
    funds: int = Field(description="Its funds that are open now")
    closed: int = Field(description="Its funds that have closed or merged since the index starts, counted until they did")
    values: list[float | None] = Field(description="The index in the same weeks as `weekly`; null before it starts")


class DirectoryCompany(BaseModel):
    symbol: str
    name: str | None
    isin: str | None = Field(description="From NSE's list of companies; null for one that isn't in the copy we hold")


class DirectoryFund(BaseModel):
    code: int = Field(description="AMFI scheme code of the direct plan's growth option")
    name: str
    isin: str | None = Field(description="Of the direct plan's growth option")
    regular: bool = Field(description="Whether its regular plan is known")
    regular_isin: str | None


class DirectoryEtf(BaseModel):
    symbol: str
    name: str
    isin: str
    was: list[str] = Field(description="Symbols it used to have")


class Directory(BaseModel):
    companies: list[DirectoryCompany]
    old: list[Became] = Field([], description="Symbols that stopped trading in the last few years, and what they became")
    funds: list[DirectoryFund]
    etfs: list[DirectoryEtf] = []


class FundDetail(FundSummary):
    average: AverageFund | None = Field(None, description="The average fund of its kind; null for kinds that mix too much")
    nifty: AverageFund | None = Field(None, description="For share funds, the average index fund that copies the NIFTY 50")
    category_median: FundMedians | None = Field(description="Of its `kin` when it has one, else of its category; empty for a mixed one")
    category_funds: int = Field(description="Open funds in its `kin`, else in its category")
    mixed: bool = Field(False, description="Its category mixes too much to compare within")
    weekly: list[NavPoint] = Field(description="Each week's last NAV, oldest first (for a chart)")


class EtfGapNow(BaseModel):
    pct: float = Field(description="Market price over NAV, %: above 0 a buyer pays more than a unit holds")
    date: str = Field(description="The day of both. NAVs come out in the evening, so it is often a day before the newest price")
    typical: float = Field(description="The middle size of the gap over the year, above or below")


class Etf(BaseModel):
    """An exchange-traded fund on NSE, as in a list."""
    symbol: str
    was: list[str] = Field([], description="Symbols it used to have")
    name: str
    amc: str
    kind: str = Field(description="shares | gold | silver | bonds | cash | foreign | mixed")
    group: str | None = Field(description="Of Indian shares: broad | smaller | theme | rule")
    follows: str | None = Field(description="The index in its name, or Gold or Silver")
    pays_out: bool = Field(description="An overnight fund that pays out what it earns, so its NAV stands still and it has no returns here")
    price: float = Field(description="Last close, as traded")
    price_date: str
    split: str | None = Field(None, description="First day of the newest units, when they were ever split")
    gap: EtfGapNow | None = Field(description="Null when AMFI gave no NAV for a day it traded on lately")
    traded: int = Field(description="Rupees traded on the middle day of the last `sessions`")
    quiet: int = Field(description="Of those sessions, how many had under ₹1 lakh traded, or nothing")
    sessions: int
    return_1y: float | None = Field(description="Of the NAV, %")
    return_3y: float | None = Field(description="Of the NAV, % a year")
    fall: float | None = Field(description="Worst fall of the NAV, %")


class EtfClosed(BaseModel):
    symbol: str
    name: str | None
    last_day: str


class EtfList(BaseModel):
    as_of: str | None
    nav_to: str | None
    etfs: list[Etf]
    closed: list[EtfClosed] = Field(description="ETFs that stopped trading in the last three years")


class EtfGapYear(BaseModel):
    """The gap over the year before its newest day, on every day we hold a NAV for: about one a week."""
    days: int
    from_: str = Field(alias="from")
    typical: float
    middle: float = Field(description="The middle gap, with its sign")
    wide: int = Field(description="Days on which it was 2% or more, either way")
    low: float
    low_date: str
    high: float
    high_date: str


class EtfGap(BaseModel):
    pct: float
    date: str
    price: float
    nav: float
    year: EtfGapYear


class EtfTraded(BaseModel):
    typical: int
    sessions: int
    none: int = Field(description="Sessions without a single trade")
    quiet: int = Field(description="Sessions with under ₹1 lakh traded, those without a trade included")
    last_day: str


class EtfSince(BaseModel):
    pct: float
    from_: str = Field(alias="from")


class EtfReturns(BaseModel):
    """Of the NAV, in today's units. y3 and y5 are % a year."""
    y1: float | None
    y3: float | None
    y5: float | None
    since: EtfSince = Field(description="In total, since the first NAV held")


class EtfFall(BaseModel):
    pct: float
    peak: str
    trough: str
    recovered: str | None = Field(description="First week it was back at the peak; null when it isn't yet")


class EtfStretch(BaseModel):
    pct: float
    from_: str = Field(alias="from")
    to: str


class EtfYears(BaseModel):
    """Every stretch of 52 weeks in the NAVs held."""
    weeks: int
    lost: int = Field(description="Stretches that ended lower than they began")
    worst: EtfStretch
    best: EtfStretch


class EtfBeside(BaseModel):
    """One ETF and all that follow the same index, over the same days. % a year, of the NAV."""
    own: float
    count: int
    low: float
    middle: float
    high: float
    from_: str = Field(alias="from")
    to: str


class EtfAlike(BaseModel):
    y1: EtfBeside | None = None
    y3: EtfBeside | None = None


class EtfDetail(BaseModel):
    symbol: str
    was: list[str]
    isin: str
    code: int = Field(description="AMFI scheme code")
    name: str
    amc: str
    kind: str
    group: str | None
    follows: str | None
    pays_out: bool
    launched: str | None
    listed: str | None = Field(description="First day on NSE; null when that is before our prices begin, in January 2010")
    price: float
    price_date: str
    split: str | None = Field(description="First day of the newest units, when they were ever split")
    nav: float | None
    nav_date: str | None
    gap: EtfGap | None
    traded: EtfTraded
    returns: EtfReturns | None
    price_1y: float | None = Field(description="What the market price did over the same year as returns.y1, %")
    fall: EtfFall | None
    year: EtfYears | None
    alike: EtfAlike | None = Field(description="Null when fewer than three that follow the same index have a year of NAVs")
    source: str
    as_of: str
    navs: list[tuple[str, float]] = Field(description="Each week's last NAV, in today's units")
    gaps: list[tuple[str, float]] = Field(description="The gap on each day of the last year with a NAV, %")
    same: list[Etf] = Field(description="The others that follow the same index, or the same metal, the most traded first")


class SipOutcome(BaseModel):
    start: str = Field(description="Month of the first instalment, YYYY-MM")
    xirr: float = Field(description="Yearly return on the SIP's cash flows (0.12 = 12%)")
    value: int = Field(description="What the units were worth at the end, for `amount` a month (₹)")


class SipPeriod(BaseModel):
    years: int
    months: int = Field(description="Instalments: 12 a year")
    invested: int = Field(description="Total put in for `amount` a month (₹)")
    count: int = Field(description="Start months with a full period of history")
    median_xirr: float
    p10_xirr: float = Field(description="One start month in ten did worse than this")
    p90_xirr: float = Field(description="One start month in ten did better than this")
    median_value: int
    p10_value: int
    p90_value: int
    worst: SipOutcome
    best: SipOutcome
    beat_fd: float = Field(description="Share of start months whose return beat `fd_rate` (0–1)")
    lost: float = Field(description="Share of start months that ended below the money put in (0–1)")
    fd_value: int = Field(description="The same instalments compounding at `fd_rate` a year (₹)")
    windows: list[SipOutcome] = Field(description="Every start month, oldest first")


class CrashStep(BaseModel):
    date: str
    close: float
    days: int = Field(description="Trading days since the step before; 0 for the first")
    down_days: int = Field(description="How many of those closed lower than the day before")
    worst_day: float | None = Field(None, description="Biggest one-day move down since the step before (-0.05 = -5%)")
    best_day: float | None = None
    worst_day_record: int | None = Field(None, description="When that day was worse than any before this step: how many years of records that covers (three or more)")
    low_days: int | None = Field(None, description="Calendar days since the index last closed this low or lower; null when it never had")
    vix: float | None = Field(None, description="INDIA VIX at the close")
    vix_usual: float | None = Field(None, description="Its median over every earlier reading (a year or more of them)")


class CrashFall(BaseModel):
    high_date: str
    high: float
    low_date: str
    low: float
    pct: float = Field(description="From the high to the low (-0.38 = -38%)")
    back_date: str | None = Field(None, description="First close at or above the old high, even after the episode; null if not yet")


class CrashEpisode(BaseModel):
    id: str
    index: str
    every: str = Field(description="Time between steps, in words")
    start: str
    end: str
    dividend_yield: float | None = Field(None, description="The index's average dividend yield over these dates (0.013 = 1.3%)")
    steps: list[CrashStep]
    monthly: list[tuple[str, float]] = Field(description="Date and close when a monthly SIP over these dates would buy")
    fall: CrashFall
    path: list[tuple[str, float]] = Field(description="Date and close about weekly, from the start to well after the end")


class CrashReplay(BaseModel):
    as_of: str | None = Field(description="Last index close in the data")
    includes_dividends: bool = Field(False, description="False: price indices, so dividends are left out")
    episodes: list[CrashEpisode]


class SipHistory(BaseModel):
    as_of: str | None = Field(description="Last index close in the data")
    index: str = "NIFTY 50"
    includes_dividends: bool = Field(False, description="False: the price index, so dividends are left out")
    dividend_yield: float | None = Field(None, description="The index's average dividend yield over the data (0.013 = 1.3%)")
    amount: int = Field(10_000, description="Monthly instalment the values are for (₹); scale linearly for other amounts")
    fd_rate: float = Field(0.07, description="Fixed-deposit-like yearly return the outcomes are compared with")
    first_month: str | None = Field(None, description="Earliest start month, YYYY-MM")
    valued_to: str | None = Field(None, description="Latest valuation day: the first trading day of this month")
    periods: list[SipPeriod]
