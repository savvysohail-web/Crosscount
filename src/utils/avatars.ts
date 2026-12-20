import { AvatarId, AvatarStyle } from '../types/game';

export interface AvatarDef {
  id: AvatarId;
  name: string;
  style: AvatarStyle;
  paletteLabel: string;
  motif:
    | 'meridian'
    | 'tangent'
    | 'apex'
    | 'prism'
    | 'lattice'
    | 'abacus'
    | 'matrix'
    | 'astrolabe'
    | 'fibonacci'
    | 'orbit'
    | 'contour'
    | 'harmonic';
  bg: string;
  bgSecondary: string;
  fg: string;
  accent: string;
}

export const AVATAR_STYLE_LABELS: Record<AvatarStyle, string> = {
  geometric: 'Geometric',
  lattice: 'Crosswise Grid',
  orbital: 'Astrolabe',
  contour: 'Line Study',
};

export const AVATARS: AvatarDef[] = [
  {
    id: 'meridian-slate',
    name: 'Meridian',
    style: 'geometric',
    paletteLabel: 'Graphite Slate',
    motif: 'meridian',
    bg: '#1e2430',
    bgSecondary: '#2c3547',
    fg: '#f3f5f9',
    accent: '#e86a4a',
  },
  {
    id: 'tangent-vermilion',
    name: 'Tangent',
    style: 'geometric',
    paletteLabel: 'Studio Vermilion',
    motif: 'tangent',
    bg: '#b83524',
    bgSecondary: '#8f2518',
    fg: '#fff7f5',
    accent: '#ffd8a8',
  },
  {
    id: 'apex-emerald',
    name: 'Apex',
    style: 'geometric',
    paletteLabel: 'Botanical Forest',
    motif: 'apex',
    bg: '#124e3b',
    bgSecondary: '#0c382a',
    fg: '#effaf4',
    accent: '#7ce3b5',
  },
  {
    id: 'prism-amber',
    name: 'Prism',
    style: 'geometric',
    paletteLabel: 'Warm Ochre',
    motif: 'prism',
    bg: '#23201b',
    bgSecondary: '#363026',
    fg: '#faf6ee',
    accent: '#e5a93c',
  },
  {
    id: 'lattice-cobalt',
    name: 'Lattice',
    style: 'lattice',
    paletteLabel: 'Mineral Navy',
    motif: 'lattice',
    bg: '#1c2a3a',
    bgSecondary: '#273a50',
    fg: '#eef4fb',
    accent: '#7bb6eb',
  },
  {
    id: 'abacus-terracotta',
    name: 'Abacus',
    style: 'lattice',
    paletteLabel: 'Kiln Clay',
    motif: 'abacus',
    bg: '#4a251d',
    bgSecondary: '#663429',
    fg: '#fdf3f0',
    accent: '#f4b384',
  },
  {
    id: 'matrix-sage',
    name: 'Matrix',
    style: 'lattice',
    paletteLabel: 'Eucalyptus Sage',
    motif: 'matrix',
    bg: '#243831',
    bgSecondary: '#324d43',
    fg: '#f1f8f5',
    accent: '#a3dec4',
  },
  {
    id: 'astrolabe-indigo',
    name: 'Astrolabe',
    style: 'orbital',
    paletteLabel: 'Twilight Ink',
    motif: 'astrolabe',
    bg: '#21223a',
    bgSecondary: '#303254',
    fg: '#f4f4fc',
    accent: '#f0b865',
  },
  {
    id: 'fibonacci-gold',
    name: 'Spiral',
    style: 'orbital',
    paletteLabel: 'Obsidian Gold',
    motif: 'fibonacci',
    bg: '#17171c',
    bgSecondary: '#262630',
    fg: '#f7f5ef',
    accent: '#e5a93c',
  },
  {
    id: 'orbit-charcoal',
    name: 'Concentric',
    style: 'orbital',
    paletteLabel: 'Basalt Steel',
    motif: 'orbit',
    bg: '#292b30',
    bgSecondary: '#3a3d45',
    fg: '#f5f6f8',
    accent: '#d4d8e2',
  },
  {
    id: 'contour-teal',
    name: 'Contour',
    style: 'contour',
    paletteLabel: 'Deep Lagoon',
    motif: 'contour',
    bg: '#133d42',
    bgSecondary: '#1c535a',
    fg: '#eef9fa',
    accent: '#7ad9d1',
  },
  {
    id: 'harmonic-plum',
    name: 'Harmonic',
    style: 'contour',
    paletteLabel: 'Dusk Aubergine',
    motif: 'harmonic',
    bg: '#332233',
    bgSecondary: '#472f47',
    fg: '#faf2fa',
    accent: '#e3a5c7',
  },
];

export const DEFAULT_AVATAR_ID: AvatarId = 'meridian-slate';

const VALID_AVATAR_SET = new Set<string>(AVATARS.map((a) => a.id));

export function isValidAvatarId(id: unknown): id is AvatarId {
  return typeof id === 'string' && VALID_AVATAR_SET.has(id);
}

export function getAvatarById(id: unknown): AvatarDef {
  if (isValidAvatarId(id)) {
    const found = AVATARS.find((a) => a.id === id);
    if (found) return found;
  }
  return AVATARS[0];
}
