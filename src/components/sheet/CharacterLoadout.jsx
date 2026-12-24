import Icon from '../Icon';
import { EQUIPMENT_SLOTS, equipmentBySlot } from '../../utils/inventoryVisual';
import './Loadout.css';

export default function CharacterLoadout({ char, toggleEquip }) {
  const slots = equipmentBySlot(char?.inventory || []);

  return (
    <div className="loadout" aria-label="Equipamiento visual del personaje">
      <div className="loadout__silhouette" aria-hidden="true">
        <svg viewBox="0 0 120 190" role="presentation">
          <circle cx="60" cy="28" r="18" />
          <path d="M42 50c-9 10-13 29-15 51l-9 44h16l7-30 3 75h32l3-75 7 30h16l-9-44c-2-22-6-41-15-51-7 7-15 10-18 10s-11-3-18-10Z" />
        </svg>
        <span>Equipo actual</span>
      </div>
      <div className="loadout__slots">
        {EQUIPMENT_SLOTS.map((slot) => {
          const equipped = slots[slot.id] || [];
          const first = equipped[0];
          return (
            <div
              key={slot.id}
              className={`loadout__slot ${first ? 'loadout__slot--filled' : 'loadout__slot--empty'}`}
              style={first ? { borderColor: first.rarity.color } : undefined}
            >
              <span className="loadout__slot-icon" style={first ? { color: first.rarity.color } : undefined}>
                <Icon name={slot.icon} size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="loadout__slot-label">{slot.label}</span>
                <span className="loadout__slot-name" title={first?.item.name}>
                  {first ? first.item.name : 'Vacío'}
                </span>
                {first && <span className="loadout__slot-rarity" style={{ color: first.rarity.color }}>
                  {first.rarity.label}
                </span>}
              </span>
              {first && (
                <span className="loadout__slot-actions">
                  {equipped.length > 1 && (
                    <span className="loadout__count" title={`${equipped.length} objetos equipados en esta ranura`}>
                      +{equipped.length - 1}
                    </span>
                  )}
                  <Icon name={first.rarity.icon} size={14} style={{ color: first.rarity.color }} />
                  {toggleEquip && (
                    <button
                      type="button"
                      onClick={() => toggleEquip(first.index)}
                      aria-label={`Desequipar ${first.item.name}`}
                      title={`Desequipar ${first.item.name}`}
                      className="loadout__unequip"
                    >
                      <Icon name="close" size={13} />
                    </button>
                  )}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
