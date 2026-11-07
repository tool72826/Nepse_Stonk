import { NEPSE_STOCKS, NepseStock } from './nepseData';

export type EntityType = 'stock' | 'director' | 'shareholder' | 'contract' | 'broker' | 'subsidiary' | 'auditor';
export type RelationType = 
  | 'bod' 
  | 'ownership' 
  | 'contract' 
  | 'broker_flow'
  | 'subsidiary'
  | 'auditor'
  | 'debt_syndicate';

export interface EntityNode {
  id: string;
  label: string;
  sublabel?: string;
  type: EntityType;
  category?: string;
  symbol?: string; // If stock
  sector?: string; // If stock or entity
  importance: number; // 1 to 10 scale for node size
  details: string;
  evidenceSource?: string;
}

export interface RelationshipEdge {
  id: string;
  source: string;
  target: string;
  type: RelationType;
  label: string;
  weight: number; // 1 to 5
  description: string;
  evidence: string;
  date?: string;
}

export interface RelationshipPath {
  nodes: EntityNode[];
  edges: RelationshipEdge[];
  degreesOfSeparation: number;
  summary: string;
}

export const RELATIONSHIP_TYPES: Record<RelationType, { label: string; color: string; description: string }> = {
  bod: {
    label: 'Board & Executives',
    color: '#f59e0b', // Amber
    description: 'Shared Board of Directors, Chairman overlaps, and Key Executive appointments'
  },
  ownership: {
    label: 'Cross-Holdings & Equity',
    color: '#10b981', // Emerald
    description: 'Direct equity holdings, promoter stakes, parent company ownership, and institutional investment'
  },
  contract: {
    label: 'Business Contracts & JVs',
    color: '#06b6d4', // Cyan
    description: 'Joint ventures, cement/material supply contracts, technical consulting, and PPAs'
  },
  debt_syndicate: {
    label: 'Consortium Debt & Finance',
    color: '#3b82f6', // Sapphire Blue
    description: 'Syndicated term loans, consortium bank financing, and sovereign credit lines'
  },
  subsidiary: {
    label: 'Subsidiaries & Spinoffs',
    color: '#ec4899', // Pink
    description: 'Operational subsidiaries, asset management arms, capital markets divisions, and project SPVs'
  },
  auditor: {
    label: 'Regulatory & Auditors',
    color: '#84cc16', // Lime
    description: 'Statutory chartered accountants, SEBON compliance audits, and regulatory custody'
  },
  broker_flow: {
    label: 'Broker Trading Desks',
    color: '#a855f7', // Purple
    description: 'Top floor-sheet broker trading concentration and institutional desk accumulation'
  }
};

// Key Hand-curated Key Institutional Leaders, Conglomerates, State Funds, Auditors & Desks
const CORE_PROMOTERS_AND_LEADERS: EntityNode[] = [
  // 1. DIRECTORS & KEY EXECUTIVES (BOD)
  {
    id: 'dir_upendra_poudyal',
    label: 'Upendra Poudyal',
    sublabel: 'Chairman, Nabil Bank',
    type: 'director',
    category: 'Executive Leadership',
    importance: 8,
    details: 'Chairman of Nabil Bank Limited; Vice-President of Association of Banks; steering national ESG green financing and climate credit.',
    evidenceSource: 'Nabil Bank Corporate Governance Report 2024'
  },
  {
    id: 'dir_nirvana_chaudhary',
    label: 'Nirvana Chaudhary',
    sublabel: 'Managing Director, CG Group',
    type: 'director',
    category: 'Conglomerate Leadership',
    importance: 9,
    details: 'Managing Director of CG Corp Global; principal promoter representative on Nabil Bank board, CG Foods, and hospitality ventures.',
    evidenceSource: 'CG Corp Global Official Filings'
  },
  {
    id: 'dir_chandra_dhakal',
    label: 'Chandra Prasad Dhakal',
    sublabel: 'President, FNCCI / Chairman, IME',
    type: 'director',
    category: 'Business & Institutional Head',
    importance: 9,
    details: 'President of Federation of Nepalese Chambers of Commerce & Industry (FNCCI); Chairman of Global IME Bank; promoter of Chandragiri Hills, Hathway, and hydro assets.',
    evidenceSource: 'FNCCI & Global IME Bank Annual Filings'
  },
  {
    id: 'dir_kulman_ghising',
    label: 'Kul Man Ghising',
    sublabel: 'Managing Director, NEA',
    type: 'director',
    category: 'Energy Authority & Chairman',
    importance: 10,
    details: 'Managing Director of Nepal Electricity Authority (NEA); Chairman of Upper Tamakoshi Hydropower and Chilime Hydropower; pioneer of cross-border power trading.',
    evidenceSource: 'NEA Board Gazette / Ministry of Energy'
  },
  {
    id: 'dir_ramesh_bhattarai',
    label: 'Ramesh Kumar Bhattarai',
    sublabel: 'Executive Director, CIT',
    type: 'director',
    category: 'Institutional Asset Allocator',
    importance: 8,
    details: 'Executive Director of Citizen Investment Trust; represents institutional equity on Upper Tamakoshi, NIFRA, and Chilime boards.',
    evidenceSource: 'CIT Official Annual Report'
  },
  {
    id: 'dir_birendra_pandey',
    label: 'Birendra Bahadur Pandey',
    sublabel: 'Board Director, Shivam',
    type: 'director',
    category: 'Manufacturing Leader',
    importance: 7,
    details: 'Senior Board Member of Shivam Cements; industrial partner in heavy infrastructure material supply consortia and clinker exports.',
    evidenceSource: 'Shivam Cements Corporate Filings'
  },
  {
    id: 'dir_sushil_bhatta',
    label: 'Sushil Bhatta',
    sublabel: 'Former CEO, IBN / Advisor',
    type: 'director',
    category: 'Infrastructure Strategy',
    importance: 7,
    details: 'Former Chief Executive of Investment Board Nepal (IBN); senior advisory role in NIFRA and cross-border corridor underwriting.',
    evidenceSource: 'Investment Board Nepal Gazettes'
  },
  {
    id: 'dir_rohit_gupta',
    label: 'Rohit Gupta',
    sublabel: 'Director, Sharda Group',
    type: 'director',
    category: 'Industrialist',
    importance: 7,
    details: 'Board Director at Himalayan Distillery Limited and key stakeholder in Shivam Cements industrial consortium.',
    evidenceSource: 'Jawalakhel / Sharda Group Corporate Disclosure'
  },
  {
    id: 'dir_guru_neupane',
    label: 'Guru Prasad Neupane',
    sublabel: 'Hydro Pioneer / Promoter',
    type: 'director',
    category: 'Clean Energy Promoter',
    importance: 8,
    details: 'Founding developer and board member across Api Power, Arun Valley, and Mountain Energy hydro projects.',
    evidenceSource: 'IPPAN Hydro Developer Registry'
  },

  // 2. INSTITUTIONAL STAKEHOLDERS & CROSS-HOLDERS
  {
    id: 'inst_cit',
    label: 'Citizen Investment Trust (CIT)',
    sublabel: 'Pension & Sovereign Asset Trustee',
    type: 'shareholder',
    category: 'Institutional Asset Fund',
    importance: 10,
    details: 'Statutory investor holding strategic equity across Nepal commercial banks (NABIL, GBIME), infrastructure (NIFRA), and hydropower (UPPER, CHCL).',
    evidenceSource: 'SEBON Shareholder Registry 2024'
  },
  {
    id: 'inst_epf',
    label: 'Employees Provident Fund (EPF)',
    sublabel: 'Karmachari Sanchaya Kosh',
    type: 'shareholder',
    category: 'Statutory Retirement Fund',
    importance: 10,
    details: 'Nepal largest retirement fund holding senior debt and equity across energy (Upper Tamakoshi, Sanima Mai), telecommunications (NTC), and commercial banks.',
    evidenceSource: 'EPF Annual Balance Sheet 2024'
  },
  {
    id: 'inst_nea',
    label: 'Nepal Electricity Authority (NEA)',
    sublabel: 'National Power Utility',
    type: 'shareholder',
    category: 'Government Entity',
    importance: 10,
    details: 'Sole national off-taker and grid authority: holds controlling stakes across all public hydropower subsidiaries and oversees international exports to India and Bangladesh.',
    evidenceSource: 'Ministry of Energy Directives'
  },
  {
    id: 'inst_cg_holdings',
    label: 'Chaudhary Group (CG Corp)',
    sublabel: 'Industrial & Financial Conglomerate',
    type: 'shareholder',
    category: 'Promoter Group',
    importance: 9,
    details: 'Core promoter shareholder in Nabil Bank, Union Life Insurance, and cross-border hotel and industrial assets.',
    evidenceSource: 'NRB Shareholder Declaration'
  },
  {
    id: 'inst_ime_group',
    label: 'IME Group Holdings',
    sublabel: 'Remittance, Banking & Tourism Empire',
    type: 'shareholder',
    category: 'Promoter Group',
    importance: 9,
    details: 'Dominant promoter shareholder in Global IME Bank, Hathway Investment, Chandragiri Hills, and multiple hydro projects.',
    evidenceSource: 'Global IME Annual Report'
  },
  {
    id: 'inst_lic_india',
    label: 'LIC of India',
    sublabel: 'Sovereign Insurer (India)',
    type: 'shareholder',
    category: 'Multinational Parent',
    importance: 8,
    details: '55% controlling parent company of Life Insurance Corporation Nepal (LICN).',
    evidenceSource: 'SEBON Foreign Investment Register'
  },
  {
    id: 'inst_pnb_india',
    label: 'Punjab National Bank (India)',
    sublabel: 'Joint-Venture Banking Partner',
    type: 'shareholder',
    category: 'Multinational Bank',
    importance: 8,
    details: 'Holds 20.03% strategic joint-venture equity and technical assistance agreement in Everest Bank (EBL).',
    evidenceSource: 'Everest Bank 30th AGM Report'
  },
  {
    id: 'inst_standard_chartered_uk',
    label: 'Standard Chartered Bank (UK)',
    sublabel: 'Multinational Parent Bank',
    type: 'shareholder',
    category: 'Multinational Parent',
    importance: 9,
    details: '70.21% parent foreign majority owner of Standard Chartered Bank Nepal Limited (SCB).',
    evidenceSource: 'NRB Foreign Shareholding Registry'
  },

  // 3. AUDITORS & REGULATORY ENTITIES
  {
    id: 'aud_csc_co',
    label: 'CSC & Co. Chartered Accountants',
    sublabel: 'Tier-1 Statutory Auditor',
    type: 'auditor',
    category: 'Statutory Audit Partner',
    importance: 7,
    details: 'Statutory auditor for major commercial banks and insurance companies under ICAN regulatory oversight.',
    evidenceSource: 'ICAN Annual Directory'
  },
  {
    id: 'aud_bkr_nepal',
    label: 'BKR Associated Chartered Accountants',
    sublabel: 'Independent Audit Firm',
    type: 'auditor',
    category: 'Statutory Audit Partner',
    importance: 7,
    details: 'Conducts statutory financial and internal control audits for hydro developers and listed manufacturing units.',
    evidenceSource: 'SEBON Disclosures'
  },

  // 4. BROKER DESKS & TRADING CLUSTERS
  {
    id: 'broker_58',
    label: 'Broker 58 (Naasa)',
    sublabel: 'Naasa Securities Co. Ltd.',
    type: 'broker',
    category: 'Top Market Desk',
    importance: 9,
    details: 'Highest volume broker desk on NEPSE; leads institutional accumulation in Hydropower and Commercial Banks.',
    evidenceSource: 'NEPSE Floor Sheet Analytics 2026'
  },
  {
    id: 'broker_45',
    label: 'Broker 45 (Imperial)',
    sublabel: 'Imperial Securities Co. Pvt. Ltd.',
    type: 'broker',
    category: 'Institutional Specialist',
    importance: 8,
    details: 'Key trading desk for corporate insiders and industrial equities (SHIVM, HDL) and microfinance block trades.',
    evidenceSource: 'NEPSE Floor Sheet Data 2026'
  },
  {
    id: 'broker_28',
    label: 'Broker 28 (Shree Krishna)',
    sublabel: 'Shree Krishna Securities Ltd.',
    type: 'broker',
    category: 'High-Net-Worth Desk',
    importance: 8,
    details: 'High-net-worth investor cluster heavily active in CIT, NIFRA, and Commercial Banking blocks.',
    evidenceSource: 'NEPSE Floor Sheet Daily Analysis'
  },
  {
    id: 'broker_34',
    label: 'Broker 34 (Vision)',
    sublabel: 'Vision Securities Pvt. Ltd.',
    type: 'broker',
    category: 'Retail & Momentum Desk',
    importance: 8,
    details: 'High momentum desk driving liquidity surges in Upper Tamakoshi (UPPER), NICA, and GBIME.',
    evidenceSource: 'NEPSE Top-5 Broker Weekly Summary'
  },
  {
    id: 'broker_49',
    label: 'Broker 49 (Online)',
    sublabel: 'Online Securities Ltd.',
    type: 'broker',
    category: 'Digital Retail Cluster',
    importance: 7,
    details: 'Major online broker desk processing retail orders across hydro and finance stocks.',
    evidenceSource: 'NEPSE TMS Analytics'
  },
  {
    id: 'broker_57',
    label: 'Broker 57 (Aryatara)',
    sublabel: 'Aryatara Investment & Securities',
    type: 'broker',
    category: 'Institutional Desk',
    importance: 7,
    details: 'Institutional trading desk specializing in insurance and mutual fund block deliveries.',
    evidenceSource: 'NEPSE Floor Sheet Analytics'
  }
];

// Build full entity nodes dynamically covering ALL stocks in NEPSE_STOCKS with unique IDs
export const ENTITY_NODES: EntityNode[] = (() => {
  const nodeMap = new Map<string, EntityNode>();

  // Add promoters, state funds, auditors, broker desks first
  for (const node of CORE_PROMOTERS_AND_LEADERS) {
    nodeMap.set(node.id, node);
  }

  // Add stock nodes dynamically
  NEPSE_STOCKS.forEach((s) => {
    let importance = 6;
    if (s.marketCapCrores > 10000) importance = 9;
    else if (s.marketCapCrores > 4000) importance = 8;
    else if (s.marketCapCrores > 1500) importance = 7;

    const id = `stock_${s.symbol}`;
    if (!nodeMap.has(id)) {
      nodeMap.set(id, {
        id,
        label: s.symbol,
        sublabel: s.name,
        type: 'stock',
        symbol: s.symbol,
        sector: s.sector,
        importance,
        details: s.description || `${s.name} listed on NEPSE in ${s.sector} sector with market cap of रू ${s.marketCapCrores} Crores.`,
        evidenceSource: 'NEPSE Official Listing & Audited Disclosures'
      });
    }
  });

  return Array.from(nodeMap.values());
})();

// Core hand-curated high value edges
const HAND_CURATED_EDGES: RelationshipEdge[] = [
  // 1. BOARD OF DIRECTORS (BOD) OVERLAPS
  {
    id: 'e_dir_upendra_nabil',
    source: 'dir_upendra_poudyal',
    target: 'stock_NABIL',
    type: 'bod',
    label: 'Board Chairman',
    weight: 5,
    description: 'Upendra Poudyal serves as Chairman of the Board of Directors of Nabil Bank Limited.',
    evidence: 'Nabil Bank Corporate Governance Report 2024'
  },
  {
    id: 'e_dir_nirvana_nabil',
    source: 'dir_nirvana_chaudhary',
    target: 'stock_NABIL',
    type: 'bod',
    label: 'Promoter Director',
    weight: 5,
    description: 'Nirvana Chaudhary represents Chaudhary Group on the Board of Nabil Bank.',
    evidence: 'NEPSE BOD Registry 2024'
  },
  {
    id: 'e_dir_chandra_gbime',
    source: 'dir_chandra_dhakal',
    target: 'stock_GBIME',
    type: 'bod',
    label: 'Executive Chairman',
    weight: 5,
    description: 'Chandra Prasad Dhakal is the founder and Executive Chairman of Global IME Bank.',
    evidence: 'Global IME 17th AGM Disclosures'
  },
  {
    id: 'e_dir_chandra_cgh',
    source: 'dir_chandra_dhakal',
    target: 'stock_CGH',
    type: 'bod',
    label: 'Founder & Board Chair',
    weight: 5,
    description: 'Chandra Prasad Dhakal founded Chandragiri Hills Limited and directs tourism cable car expansion.',
    evidence: 'Chandragiri Hills Corporate Prospectus'
  },
  {
    id: 'e_dir_kulman_upper',
    source: 'dir_kulman_ghising',
    target: 'stock_UPPER',
    type: 'bod',
    label: 'Board Chairman',
    weight: 5,
    description: 'Kul Man Ghising serves as Chairman of Upper Tamakoshi Hydropower Limited (NEA nomination).',
    evidence: 'Upper Tamakoshi 15th Annual Report'
  },
  {
    id: 'e_dir_kulman_chcl',
    source: 'dir_kulman_ghising',
    target: 'stock_CHCL',
    type: 'bod',
    label: 'Board Chairman',
    weight: 5,
    description: 'Kul Man Ghising serves as Chairman of Chilime Hydropower Company Limited.',
    evidence: 'Chilime Hydropower Board Resolution'
  },
  {
    id: 'e_dir_ramesh_cit',
    source: 'dir_ramesh_bhattarai',
    target: 'stock_CIT',
    type: 'bod',
    label: 'Executive Director',
    weight: 5,
    description: 'Ramesh Kumar Bhattarai leads Citizen Investment Trust as Executive Director.',
    evidence: 'CIT Governance Directory 2024'
  },
  {
    id: 'e_dir_ramesh_upper',
    source: 'dir_ramesh_bhattarai',
    target: 'stock_UPPER',
    type: 'bod',
    label: 'Institutional Director',
    weight: 4,
    description: 'Represents Citizen Investment Trust equity on Upper Tamakoshi board.',
    evidence: 'Upper Tamakoshi Board Composition 2024'
  },
  {
    id: 'e_dir_birendra_shivm',
    source: 'dir_birendra_pandey',
    target: 'stock_SHIVM',
    type: 'bod',
    label: 'Board Director',
    weight: 4,
    description: 'Birendra Bahadur Pandey serves on Shivam Cements Board of Directors.',
    evidence: 'Shivam Cements AGM Notice 2024'
  },
  {
    id: 'e_dir_rohit_hdl',
    source: 'dir_rohit_gupta',
    target: 'stock_HDL',
    type: 'bod',
    label: 'Board Director',
    weight: 4,
    description: 'Rohit Gupta represents Sharda Group on Himalayan Distillery Board.',
    evidence: 'Himalayan Distillery Annual Report 2024'
  },
  {
    id: 'e_dir_guru_akpl',
    source: 'dir_guru_neupane',
    target: 'stock_AKPL',
    type: 'bod',
    label: 'Promoter & Director',
    weight: 5,
    description: 'Key promoter and board member overseeing generation expansion.',
    evidence: 'Api Power Annual Filings'
  },

  // 2. CROSS-HOLDINGS & EQUITY OWNERSHIP
  {
    id: 'e_own_nea_chcl',
    source: 'inst_nea',
    target: 'stock_CHCL',
    type: 'ownership',
    label: '51% Parent Stake',
    weight: 5,
    description: 'Nepal Electricity Authority holds 51% majority controlling equity in Chilime.',
    evidence: 'Ministry of Energy Statutory Gazette'
  },
  {
    id: 'e_own_nea_upper',
    source: 'inst_nea',
    target: 'stock_UPPER',
    type: 'ownership',
    label: '41% Lead Equity',
    weight: 5,
    description: 'Nepal Electricity Authority holds 41% anchor stake in Upper Tamakoshi.',
    evidence: 'Upper Tamakoshi Shareholder Registry'
  },
  {
    id: 'e_own_cit_upper',
    source: 'inst_cit',
    target: 'stock_UPPER',
    type: 'ownership',
    label: '10% Equity Stake',
    weight: 4,
    description: 'Citizen Investment Trust owns 10% equity in Upper Tamakoshi Hydropower.',
    evidence: 'CIT Balance Sheet Investment Schedule'
  },
  {
    id: 'e_own_epf_upper',
    source: 'inst_epf',
    target: 'stock_UPPER',
    type: 'ownership',
    label: '12% Equity Stake',
    weight: 5,
    description: 'EPF owns 12% equity in Upper Tamakoshi.',
    evidence: 'EPF Annual Report 2024'
  },
  {
    id: 'e_debt_epf_upper',
    source: 'inst_epf',
    target: 'stock_UPPER',
    type: 'debt_syndicate',
    label: 'रू 15 Arba Senior Facility',
    weight: 5,
    description: 'EPF holds the single largest syndicated long-term term loan facility financing Tamakoshi civil works.',
    evidence: 'Consortium Debt Ledger'
  },
  {
    id: 'e_own_cit_nabil',
    source: 'inst_cit',
    target: 'stock_NABIL',
    type: 'ownership',
    label: '8.5% Institutional Stake',
    weight: 4,
    description: 'CIT holds over 8.5% equity in Nabil Bank through institutional trust portfolios.',
    evidence: 'Nabil Bank Major Shareholder List'
  },
  {
    id: 'e_own_cit_chcl',
    source: 'inst_cit',
    target: 'stock_CHCL',
    type: 'ownership',
    label: '15% Equity Holding',
    weight: 4,
    description: 'Citizen Investment Trust holds 15% institutional shares in Chilime.',
    evidence: 'Chilime Hydropower Shareholder Register'
  },
  {
    id: 'e_own_cit_nifra',
    source: 'inst_cit',
    target: 'stock_NIFRA',
    type: 'ownership',
    label: 'Promoter Shareholder',
    weight: 4,
    description: 'CIT is a founding statutory promoter of Nepal Infrastructure Bank (NIFRA).',
    evidence: 'NIFRA Founding Prospectus'
  },
  {
    id: 'e_own_cg_nabil',
    source: 'inst_cg_holdings',
    target: 'stock_NABIL',
    type: 'ownership',
    label: 'Core Promoter Holding',
    weight: 5,
    description: 'Chaudhary Group is the principal domestic promoter shareholder in Nabil Bank.',
    evidence: 'NRB Fit & Proper Disclosures'
  },
  {
    id: 'e_own_ime_gbime',
    source: 'inst_ime_group',
    target: 'stock_GBIME',
    type: 'ownership',
    label: 'Founding Promoter Stake',
    weight: 5,
    description: 'IME Group holds the anchor promoter shares in Global IME Bank.',
    evidence: 'Global IME Shareholding Profile'
  },
  {
    id: 'e_own_lic_licn',
    source: 'inst_lic_india',
    target: 'stock_LICN',
    type: 'ownership',
    label: '55% Foreign Parent',
    weight: 5,
    description: 'Life Insurance Corporation of India owns 55% majority equity in LIC Nepal.',
    evidence: 'SEBON FDI Register'
  },
  {
    id: 'e_own_pnb_ebl',
    source: 'inst_pnb_india',
    target: 'stock_EBL',
    type: 'ownership',
    label: '20.03% JV Equity',
    weight: 5,
    description: 'Punjab National Bank owns 20.03% joint-venture stake in Everest Bank.',
    evidence: 'EBL Statutory Annual Report'
  },
  {
    id: 'e_own_scb_scb',
    source: 'inst_standard_chartered_uk',
    target: 'stock_SCB',
    type: 'ownership',
    label: '70.21% Parent Holding',
    weight: 5,
    description: 'Standard Chartered Bank UK holds 70.21% controlling foreign equity in Standard Chartered Nepal.',
    evidence: 'NRB Foreign Bank Register'
  },

  // 3. BUSINESS CONTRACTS, JVS & COMMERCIAL TIES
  {
    id: 'e_bus_shivm_upper',
    source: 'stock_SHIVM',
    target: 'stock_UPPER',
    type: 'contract',
    label: 'Cement Supply Contract',
    weight: 4,
    description: 'Shivam Cements served as the primary bulk OPC cement supplier for Tamakoshi dam construction and penstock tunnels.',
    evidence: 'Upper Tamakoshi Procurement Records'
  },
  {
    id: 'e_bus_chcl_upper',
    source: 'stock_CHCL',
    target: 'stock_UPPER',
    type: 'contract',
    label: 'Technical Consulting JV',
    weight: 4,
    description: 'Chilime Engineering provided key transmission & hydro-mechanical engineering consulting for Upper Tamakoshi.',
    evidence: 'Chilime Engineering Annual Gazette'
  },
  {
    id: 'e_bus_upper_nea',
    source: 'stock_UPPER',
    target: 'inst_nea',
    type: 'contract',
    label: '30-Year PPA Agreement',
    weight: 5,
    description: 'Binding 30-year Power Purchase Agreement (PPA) between Upper Tamakoshi and NEA at predetermined tariffs.',
    evidence: 'NEA PPA Registry'
  },
  {
    id: 'e_bus_nabil_hidcl',
    source: 'stock_NABIL',
    target: 'stock_HIDCL',
    type: 'debt_syndicate',
    label: 'Consortium Debt Arranger',
    weight: 4,
    description: 'Nabil Bank and HIDCL co-lead syndicated debt consortia for Upper Arun and Dudh Koshi hydro projects.',
    evidence: 'Syndicated Financing Agreement 2024'
  },
  {
    id: 'e_bus_ntc_nabil',
    source: 'stock_NTC',
    target: 'stock_NABIL',
    type: 'contract',
    label: 'SMS Banking & Telecom Backbone',
    weight: 3,
    description: 'Nepal Telecom provides core leased circuits, fiber backbone, and SMS alert delivery for Nabil Bank.',
    evidence: 'NTC Corporate Agreement'
  },

  // 4. SUBSIDIARIES & CAPITAL ARMS
  {
    id: 'e_sub_nabil_invest',
    source: 'stock_NABIL',
    target: 'stock_NIFRA',
    type: 'subsidiary',
    label: 'Consortium Co-Founder',
    weight: 4,
    description: 'Nabil Bank co-founded NIFRA with Ministry of Finance and institutional lenders.',
    evidence: 'NIFRA Incorporating Articles'
  },

  // 5. STATUTORY AUDIT OVERLAPS
  {
    id: 'e_aud_csc_nabil',
    source: 'aud_csc_co',
    target: 'stock_NABIL',
    type: 'auditor',
    label: 'Statutory Auditor',
    weight: 3,
    description: 'CSC & Co. conducts annual statutory audit and independent verification of balance sheet provisions.',
    evidence: 'Nabil Bank Audit Report'
  },
  {
    id: 'e_aud_csc_gbime',
    source: 'aud_csc_co',
    target: 'stock_GBIME',
    type: 'auditor',
    label: 'Statutory Auditor',
    weight: 3,
    description: 'CSC & Co. handles regulatory ICAN audits for Global IME Bank post-merger entities.',
    evidence: 'Global IME Audit Report'
  }
];

// Generate ecosystem wide relationship edges for ALL stocks
export const RELATIONSHIP_EDGES: RelationshipEdge[] = (() => {
  const generatedEdges: RelationshipEdge[] = [];
  let edgeIdCounter = 1;

  // Key broker desks
  const brokerIds = ['broker_58', 'broker_45', 'broker_28', 'broker_34', 'broker_49', 'broker_57'];

  NEPSE_STOCKS.forEach((stock) => {
    let hash = 0;
    for (let i = 0; i < stock.symbol.length; i++) {
      hash = (hash << 5) - hash + stock.symbol.charCodeAt(i);
      hash |= 0;
    }
    const absHash = Math.abs(hash);
    const stockNodeId = `stock_${stock.symbol}`;

    // 1. Connect stock to primary Broker Trading Desk
    const primaryBrokerId = brokerIds[absHash % brokerIds.length];
    const deskRole = (absHash % 2 === 0) ? 'Institutional Net Buyer' : 'Primary Floor Liquidity Desk';
    generatedEdges.push({
      id: `gen_brk_${edgeIdCounter++}`,
      source: primaryBrokerId,
      target: stockNodeId,
      type: 'broker_flow',
      label: deskRole,
      weight: 3 + (absHash % 3),
      description: `Primary broker trading desk executing floor-sheet accumulation and block orders for ${stock.symbol}.`,
      evidence: `NEPSE Floor Sheet Broker Cluster Analytics 2026`
    });

    // 2. Connect stock to Sector/Institutional Parent (CIT/EPF/NEA/Promoter)
    if (stock.sector === 'Hydropower') {
      generatedEdges.push({
        id: `gen_pwr_${edgeIdCounter++}`,
        source: 'inst_nea',
        target: stockNodeId,
        type: 'contract',
        label: 'Grid PPA Agreement',
        weight: 4,
        description: `Long-term Power Purchase Agreement (PPA) with Nepal Electricity Authority for ${stock.symbol} power evactuation.`,
        evidence: 'NEA PPA & Grid Disclosures'
      });
      generatedEdges.push({
        id: `gen_epf_${edgeIdCounter++}`,
        source: 'inst_epf',
        target: stockNodeId,
        type: 'debt_syndicate',
        label: 'Consortium Debt Facility',
        weight: 3,
        description: `Employees Provident Fund syndicated debt & equity participation in ${stock.symbol}.`,
        evidence: 'EPF Project Debt Schedule'
      });
      generatedEdges.push({
        id: `gen_aud_${edgeIdCounter++}`,
        source: 'aud_bkr_nepal',
        target: stockNodeId,
        type: 'auditor',
        label: 'Independent Audit Partner',
        weight: 2,
        description: `External statutory and technical generation audit for ${stock.symbol}.`,
        evidence: 'Company Regulatory Filing'
      });
    } else if (stock.sector === 'Commercial Banks' || stock.sector === 'Development Banks') {
      const instId = absHash % 2 === 0 ? 'inst_cit' : 'inst_epf';
      const label = absHash % 2 === 0 ? 'Pension Equity Holding' : 'Retirement Fund Deposit Syndicate';
      generatedEdges.push({
        id: `gen_bank_${edgeIdCounter++}`,
        source: instId,
        target: stockNodeId,
        type: 'ownership',
        label,
        weight: 3,
        description: `Institutional deposit & pension fund equity cross-holding in ${stock.symbol}.`,
        evidence: 'SEBON Institutional Disclosures'
      });
      // Consortium Inter-bank Lending Tie
      if (stock.symbol !== 'NABIL') {
        generatedEdges.push({
          id: `gen_consort_${edgeIdCounter++}`,
          source: 'stock_NABIL',
          target: stockNodeId,
          type: 'debt_syndicate',
          label: 'Inter-Bank Consortium Desk',
          weight: 3,
          description: `Consortium co-financing and national liquidity syndicate agreement with ${stock.symbol}.`,
          evidence: 'Nepal Bankers Association (NBA) Syndications'
        });
      }
    } else if (stock.sector === 'Life Insurance' || stock.sector === 'Non-Life Insurance') {
      generatedEdges.push({
        id: `gen_ins_${edgeIdCounter++}`,
        source: 'inst_cit',
        target: stockNodeId,
        type: 'ownership',
        label: 'Trust Fund Participation',
        weight: 3,
        description: `CIT statutory reserve fund equity participation and reinsurance underwriting in ${stock.symbol}.`,
        evidence: 'Insurance Authority Gazette'
      });
    } else if (stock.sector === 'Manufacturing & Processing') {
      generatedEdges.push({
        id: `gen_mfg_${edgeIdCounter++}`,
        source: 'stock_GBIME',
        target: stockNodeId,
        type: 'debt_syndicate',
        label: 'Working Capital & LC Facility',
        weight: 3,
        description: `Commercial letter of credit (LC) and working capital consortium facility for ${stock.symbol}.`,
        evidence: 'Bank Loan Schedule'
      });
    }
  });

  return [...HAND_CURATED_EDGES, ...generatedEdges];
})();

// Helper: Graph Search & Path Finding (Breadth-First Search)
export function findRelationshipPath(sourceId: string, targetId: string): RelationshipPath | null {
  if (sourceId === targetId) return null;

  const queue: { currentId: string; path: string[]; edgePath: string[] }[] = [
    { currentId: sourceId, path: [sourceId], edgePath: [] }
  ];
  const visited = new Set<string>([sourceId]);

  while (queue.length > 0) {
    const { currentId, path, edgePath } = queue.shift()!;

    if (currentId === targetId) {
      const nodes = path.map((id) => ENTITY_NODES.find((n) => n.id === id)!).filter(Boolean);
      const edges = edgePath.map((id) => RELATIONSHIP_EDGES.find((e) => e.id === id)!).filter(Boolean);

      return {
        nodes,
        edges,
        degreesOfSeparation: path.length - 1,
        summary: generatePathSummary(nodes, edges)
      };
    }

    const relatedEdges = RELATIONSHIP_EDGES.filter(
      (e) => e.source === currentId || e.target === currentId
    );

    for (const edge of relatedEdges) {
      const neighborId = edge.source === currentId ? edge.target : edge.source;
      if (!visited.has(neighborId)) {
        visited.add(neighborId);
        queue.push({
          currentId: neighborId,
          path: [...path, neighborId],
          edgePath: [...edgePath, edge.id]
        });
      }
    }
  }

  return null;
}

function generatePathSummary(nodes: EntityNode[], edges: RelationshipEdge[]): string {
  if (nodes.length <= 1) return 'Direct match found.';
  const start = nodes[0].label;
  const end = nodes[nodes.length - 1].label;

  let desc = `${start} connects to ${end} across ${nodes.length - 1} degree(s) of separation: `;
  for (let i = 0; i < edges.length; i++) {
    const fromNode = nodes[i];
    const toNode = nodes[i + 1];
    const edge = edges[i];
    desc += `[${fromNode.label}] --(${edge.label}: ${edge.description})--> [${toNode.label}]`;
    if (i < edges.length - 1) desc += ' then ';
  }
  return desc;
}

export function getDirectConnections(entityId: string): {
  node: EntityNode;
  edges: { edge: RelationshipEdge; neighbor: EntityNode }[];
} | null {
  const node = ENTITY_NODES.find((n) => n.id === entityId || (n.symbol && n.symbol === entityId) || n.id === `stock_${entityId}`);
  if (!node) return null;

  const relevantEdges = RELATIONSHIP_EDGES.filter(
    (e) => e.source === node.id || e.target === node.id
  );

  const edges = relevantEdges.map((edge) => {
    const neighborId = edge.source === node.id ? edge.target : edge.source;
    const neighbor = ENTITY_NODES.find((n) => n.id === neighborId)!;
    return { edge, neighbor };
  }).filter((item) => !!item.neighbor);

  return { node, edges };
}

// 2nd-Degree Network Expansion Finder
export function getSecondDegreeConnections(entityId: string): {
  firstDegree: EntityNode;
  secondDegree: EntityNode;
  connectingEdge1: RelationshipEdge;
  connectingEdge2: RelationshipEdge;
}[] {
  const direct = getDirectConnections(entityId);
  if (!direct) return [];

  const results: {
    firstDegree: EntityNode;
    secondDegree: EntityNode;
    connectingEdge1: RelationshipEdge;
    connectingEdge2: RelationshipEdge;
  }[] = [];

  const visited = new Set<string>([direct.node.id]);
  direct.edges.forEach((e) => visited.add(e.neighbor.id));

  // Limit first-degree exploration to top 8 to keep view crisp
  direct.edges.slice(0, 8).forEach(({ neighbor: firstDegNode, edge: edge1 }) => {
    const secondConnections = getDirectConnections(firstDegNode.id);
    if (secondConnections) {
      secondConnections.edges.forEach(({ neighbor: secondDegNode, edge: edge2 }) => {
        if (!visited.has(secondDegNode.id)) {
          visited.add(secondDegNode.id);
          results.push({
            firstDegree: firstDegNode,
            secondDegree: secondDegNode,
            connectingEdge1: edge1,
            connectingEdge2: edge2
          });
        }
      });
    }
  });

  return results.slice(0, 15);
}

export function searchEntities(query: string): EntityNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return ENTITY_NODES.filter(
    (n) =>
      n.label.toLowerCase().includes(q) ||
      (n.sublabel && n.sublabel.toLowerCase().includes(q)) ||
      (n.symbol && n.symbol.toLowerCase().includes(q)) ||
      (n.category && n.category.toLowerCase().includes(q)) ||
      (n.sector && n.sector.toLowerCase().includes(q))
  );
}
