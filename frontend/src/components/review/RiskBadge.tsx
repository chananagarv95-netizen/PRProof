import { RiskLevel, Severity } from '@/types';
import { cn } from '@/lib/utils';
import { AlertTriangle, Info, AlertCircle, ShieldAlert } from 'lucide-react';

export function RiskBadge({ level, type = 'risk' }: { level: RiskLevel | Severity, type?: 'risk' | 'severity' }) {
  const isCritical = level === 'CRITICAL';
  const isHigh = level === 'HIGH';
  const isMedium = level === 'MEDIUM';
  const isLow = level === 'LOW';

  const Icon = isCritical ? ShieldAlert : isHigh ? AlertCircle : isMedium ? AlertTriangle : Info;

  return (
    <span className={cn(
      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium uppercase tracking-wider border",
      isCritical && "bg-red-500/10 text-red-400 border-red-500/20",
      isHigh && "bg-orange-500/10 text-orange-400 border-orange-500/20",
      isMedium && "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
      isLow && "bg-green-500/10 text-green-400 border-green-500/20"
    )}>
      <Icon className="w-3.5 h-3.5" />
      {level}
    </span>
  );
}
