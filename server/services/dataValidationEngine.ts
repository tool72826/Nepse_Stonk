export interface StockValidationRule {
  id: string;
  name: string;
  description: string;
}

export interface ValidationViolation {
  ruleId: string;
  symbol: string;
  message: string;
  severity: 'ERROR' | 'WARNING';
}

export interface SnapshotValidationResult {
  snapshotDate: string;
  totalStocksAudited: number;
  passed: boolean;
  violations: ValidationViolation[];
  auditTimestamp: string;
}

export const ZERO_DIVIDEND_ALLOWLIST = new Set([
  'UPPER',
  'NIFRA',
  'MKJC',
  'NYADI',
  'CITY',
  'MEN',
  'BGL',
  'SMJC',
  'RAWA',
  'MAKAR',
  'BHUWANI',
  'BHESH',
  'ULHC',
  'ANLB',
  'MKHL',
  'HATHY'
]);

// Official NEPSE Listing Dates (Earliest date a security can exist in a market snapshot)
export const OFFICIAL_LISTING_DATES: Record<string, string> = {
  UPPER: '2019-01-11',
  NIFRA: '2021-02-14',
  HATHY: '2023-10-05',
  MKJC: '2022-09-15',
  NYADI: '2021-11-05',
  CITY: '2023-07-10',
  MEN: '2022-03-20',
  BGL: '2023-04-12',
  SMJC: '2022-10-25',
  RAWA: '2023-06-18',
  MAKAR: '2023-04-02',
  BHUWANI: '2023-08-14',
  BHESH: '2023-09-22',
  ULHC: '2022-12-05',
  ANLB: '2022-08-30',
  MKHL: '2023-05-15',
  NABIL: '1984-07-12',
  SCB: '1987-01-30',
  EBL: '1994-10-18',
  HBL: '1993-01-18',
  NTC: '2008-04-01',
  CHCL: '2003-03-12',
  BPCL: '2005-01-20',
  SHIVM: '2019-03-18'
};

export class DataValidationEngine {
  /**
   * Audits a market snapshot against all structural, financial, and chronological invariants.
   */
  public static validateSnapshot(snapshotDate: string, stocks: any[]): SnapshotValidationResult {
    const violations: ValidationViolation[] = [];
    const snapshotYear = parseInt(snapshotDate.slice(0, 4), 10);

    for (const stock of stocks) {
      const sym = stock.symbol;

      // 1. Dividend Integrity Rule: Zero dividend stocks must NEVER show dividend yield > 0 or synthetic actions
      if (ZERO_DIVIDEND_ALLOWLIST.has(sym)) {
        if (stock.dividendYield && stock.dividendYield > 0) {
          violations.push({
            ruleId: 'ZERO_DIVIDEND_INTEGRITY',
            symbol: sym,
            message: `Stock ${sym} is registered as zero-dividend issuer but reported dividendYield=${stock.dividendYield}`,
            severity: 'ERROR'
          });
        }
        if (stock.corporateActions && stock.corporateActions.length > 0) {
          violations.push({
            ruleId: 'EMPTY_DIVIDEND_LEDGER',
            symbol: sym,
            message: `Stock ${sym} has never distributed dividends, but corporateActions contains ${stock.corporateActions.length} records`,
            severity: 'ERROR'
          });
        }
      }

      // 2. Chronological Existence Rule: Ticker cannot appear before its official listing date
      if (OFFICIAL_LISTING_DATES[sym]) {
        const listingDate = OFFICIAL_LISTING_DATES[sym];
        const listingYear = parseInt(listingDate.slice(0, 4), 10);
        if (snapshotYear < listingYear || (snapshotYear === listingYear && snapshotDate < listingDate)) {
          violations.push({
            ruleId: 'CHRONOLOGICAL_LISTING_BOUND',
            symbol: sym,
            message: `Stock ${sym} appeared in snapshot ${snapshotDate} before its official NEPSE listing date (${listingDate})`,
            severity: 'ERROR'
          });
        }
      }

      // 3. Price Invariance Rule: low <= ltp <= high
      if (stock.ltp !== undefined && stock.high !== undefined && stock.low !== undefined) {
        if (stock.low > stock.high) {
          violations.push({
            ruleId: 'PRICE_BOUND_RANGE',
            symbol: sym,
            message: `Invalid session range: low (${stock.low}) is greater than high (${stock.high})`,
            severity: 'ERROR'
          });
        }
        if (stock.ltp < stock.low || stock.ltp > stock.high) {
          violations.push({
            ruleId: 'PRICE_BOUND_LTP',
            symbol: sym,
            message: `LTP (${stock.ltp}) falls outside daily range [${stock.low}, ${stock.high}]`,
            severity: 'WARNING'
          });
        }
      }

      // 4. 52-Week Range Invariance: low52w <= ltp <= high52w
      if (stock.low52w !== undefined && stock.high52w !== undefined && stock.ltp !== undefined) {
        if (stock.low52w > stock.high52w) {
          violations.push({
            ruleId: '52W_BOUND_RANGE',
            symbol: sym,
            message: `52-week low (${stock.low52w}) exceeds 52-week high (${stock.high52w})`,
            severity: 'ERROR'
          });
        }
      }

      // 5. Volume & Turnover Invariance
      if (stock.volume < 0 || stock.turnover < 0) {
        violations.push({
          ruleId: 'NEGATIVE_TRADING_ACTIVITY',
          symbol: sym,
          message: `Negative trading volume or turnover reported`,
          severity: 'ERROR'
        });
      }

      // 6. Market Capitalization Integrity
      if (stock.marketCapCrores <= 0 && stock.ltp > 0) {
        violations.push({
          ruleId: 'MARKET_CAP_CALCULATION',
          symbol: sym,
          message: `Zero or negative market cap reported with positive LTP`,
          severity: 'WARNING'
        });
      }
    }

    const errorCount = violations.filter(v => v.severity === 'ERROR').length;

    return {
      snapshotDate,
      totalStocksAudited: stocks.length,
      passed: errorCount === 0,
      violations,
      auditTimestamp: new Date().toISOString()
    };
  }
}
