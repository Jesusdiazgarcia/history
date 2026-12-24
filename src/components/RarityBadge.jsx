import Icon from './Icon';
import { itemRarity } from '../utils/inventoryVisual';

export default function RarityBadge({ item, rarity, className = '', compact = false }) {
  const tier = rarity || itemRarity(typeof item === 'string' ? { name: item } : item);
  if (!tier) return null;

  const iconSize = compact ? 12 : 13;
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 rounded-full border px-xs py-0.5 text-label-sm font-semibold leading-tight ${className}`}
      style={{
        color: tier.color,
        borderColor: `color-mix(in srgb, ${tier.color} 55%, transparent)`,
        backgroundColor: `color-mix(in srgb, ${tier.color} 14%, var(--bg-surface-1))`,
      }}
      title={`Rareza: ${tier.label}`}
    >
      <Icon name={tier.icon} size={iconSize} className="shrink-0" />
      <span className="truncate">{tier.label}</span>
    </span>
  );
}
