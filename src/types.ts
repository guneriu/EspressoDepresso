export type Language = 'en' | 'tr';
export type ThemeMode = 'system' | 'light' | 'dark';

export type RoastLevel = 'light' | 'medium' | 'medium-dark' | 'dark' | 'omni';
export type BasketType = '2-cup' | '1-cup' | 'dual-wall';
export type PullMode = 'manual' | 'preset';
export type TasteBalance = 'sour' | 'balanced' | 'bitter';
export type TasteTag = 'thin' | 'syrupy' | 'astringent' | 'choked' | 'gushed' | 'with-milk';

export interface MachineSpec {
  id: string;
  brand: string;
  model: string;
  portafilterMm: number;
  brewTempC: number;
  hasPid: boolean;
  tempNote: string;
  pumpBar: number;
  maxPreInfusionS: number;
  defaultBaskets: BasketType[];
  isCustom?: boolean;
}

export interface GrinderSpec {
  id: string;
  brand: string;
  model: string;
  dialMin: number;
  dialMax: number;
  stepSize: number;
  micronsPerStep: number;
  burrSpec: string;
  trueZeroOffset: number;
  isCustom?: boolean;
}

export interface EquipmentSetup {
  id: 'default';
  machine: MachineSpec;
  grinder: GrinderSpec;
  onboardingCompleted: boolean;
}

export interface Bean {
  id: string;
  name: string;
  roaster: string;
  roastLevel: RoastLevel;
  isDecaf: boolean;
  blendNote: string; // e.g., "100% Arabica" or "80/20 Arabica/Robusta"
  flavorNotes: string;
  bagWeightG: number;
  remainingG: number;
  dateType: 'roast' | 'mhd';
  roastOrMhdDate: string; // YYYY-MM-DD
  mhdShelfLifeMonths: 12 | 18 | 24;
  archived: boolean;
  pinnedShotId?: string;
  guideImage?: string; // Built-in './guides/...' path or user-uploaded data URL
  createdAt: string;
}

export interface Shot {
  id: string;
  beanId: string;
  timestamp: string; // ISO string
  machineId: string;
  grinderId: string;
  grindSetting: number;
  doseG: number;
  yieldG: number;
  basket: BasketType;
  pullMode: PullMode;
  preInfusionS: number;
  firstDripS: number;
  totalTimeS: number;
  tasteBalance: TasteBalance;
  tags: TasteTag[];
  rating: number; // 1-10
  notes: string;
  forFriend?: boolean;
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  equipment: EquipmentSetup | null;
  beans: Bean[];
  shots: Shot[];
}

export type ActiveTab = 'log' | 'beans' | 'history' | 'gear' | 'settings';
