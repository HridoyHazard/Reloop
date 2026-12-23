import type { LucideIcon } from 'lucide-react';
import {
  BatteryCharging,
  Camera,
  HardDrive,
  Keyboard,
  Layers,
  Monitor,
  PlugZap,
  ScanSearch,
  Smartphone,
  Wrench,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  'phone-screen': Smartphone,
  'phone-battery': BatteryCharging,
  'phone-charging-port': PlugZap,
  'phone-back-glass': Layers,
  'phone-camera': Camera,
  'phone-diagnostic': ScanSearch,
  'laptop-battery': BatteryCharging,
  'laptop-ssd': HardDrive,
  'laptop-keyboard': Keyboard,
  'laptop-screen': Monitor,
  'laptop-charging-port': PlugZap,
  'laptop-diagnostic': ScanSearch,
};

interface RepairIconProps {
  repairId: string;
  size?: number;
}

export function RepairIcon({ repairId, size = 22 }: RepairIconProps) {
  const Icon = ICONS[repairId] ?? Wrench;
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />;
}
