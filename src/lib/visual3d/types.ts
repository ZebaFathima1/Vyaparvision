export type Visual3DMode = 'pnl_comparison' | 'net_pnl' | 'categories';

export type Visual3DCameraPreset = 'iso' | 'front' | 'top' | 'side';

export interface Visual3DItem {
  id: string;
  label: string;
  shortLabel: string;
  revenuePaise: number;
  cogsPaise: number;
  grossProfitPaise: number;
  expensesPaise: number;
  netProfitPaise: number;
  txCount: number;
  marginPct: number;
  isLoss: boolean;
  /** Primary normalized values (0..1) depending on active mode */
  primaryNorm: number;
  secondaryNorm: number;
  tertiaryNorm: number;
  /** Signed normalized value (-1..+1) used by Net P&L diverging mode */
  signedNorm: number;
}

export interface Visual3DDataset {
  mode: Visual3DMode;
  periodLabel: string;
  dateRangeLabel: string;
  isSamplePreview: boolean;
  isInventoryFallback: boolean;
  items: Visual3DItem[];
  maxPositiveRupees: number;
  maxNegativeRupees: number;
  totalNetSalesPaise: number;
  totalNetProfitPaise: number;
  isOverallLoss: boolean;
}

export interface Visual3DSelectionInfo {
  id: string;
  label: string;
  revenuePaise: number;
  cogsPaise: number;
  grossProfitPaise: number;
  expensesPaise: number;
  netProfitPaise: number;
  txCount: number;
  marginPct: number;
  isLoss: boolean;
  mode: Visual3DMode;
  isInventoryFallback: boolean;
}
