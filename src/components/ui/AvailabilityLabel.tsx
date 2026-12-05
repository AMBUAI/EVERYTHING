import React from 'react';
import {Cpu, Globe, Layers, Smartphone, WifiOff} from 'lucide-react';
import type {AvailabilityType} from '../../types/tool';

const META: Record<
  AvailabilityType,
  {label: string; textClass: string; Icon: React.ComponentType<{className?: string}>}
> = {
  OFFLINE: {
    label: 'Offline',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    Icon: WifiOff,
  },
  ONLINE_REQUIRED: {
    label: 'Online Required',
    textClass: 'text-amber-700 dark:text-amber-400',
    Icon: Globe,
  },
  HYBRID: {
    label: 'Hybrid',
    textClass: 'text-blue-700 dark:text-blue-400',
    Icon: Layers,
  },
  DEVICE_DEPENDENT: {
    label: 'Device-Dependent',
    textClass: 'text-slate-600 dark:text-slate-300',
    Icon: Cpu,
  },
  NATIVE_ANDROID_REQUIRED: {
    label: 'Native Android Required',
    textClass: 'text-rose-700 dark:text-rose-400',
    Icon: Smartphone,
  },
};

export const AvailabilityLabel: React.FC<{availability: AvailabilityType}> = ({availability}) => {
  const {label, textClass, Icon} = META[availability];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${textClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};
