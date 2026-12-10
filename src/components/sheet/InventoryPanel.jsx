import Icon from '../Icon';
import { coinsWeight } from '../../utils/character';

export default function InventoryPanel({
  char,
  weight,
  capacity,
  attunedCount,
  toggleEquip,
  toggleAttune,
  setItemWeight,
  setItemQuantity,
  removeItem,
  itemForm,
  setItemForm,
  addItem,
  toggleCoinWeight,
  adjustItemUses,
  enableItemUses,
}) {
  const coinWeightKg = coinsWeight(char);

  return (
    <section className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
      <div className="flex items-center justify-between">
        <h2 className="epic-heading text-title-md text-accent-gold">Inventario</h2>
        <div className="flex items-center gap-sm text-label-sm tabular-data">
          <span className="text-semantic-magic font-semibold">Sintonizados: {attunedCount}/3</span>
          <span
            className={`font-semibold ${
              weight > capacity ? 'text-semantic-danger' : 'text-semantic-warning'
            }`}
          >
            {weight} / {capacity} kg
          </span>
        </div>
      </div>
      <div className="w-full h-1.5 bg-surface-2 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${
            weight > capacity ? 'bg-semantic-danger' : 'bg-semantic-warning'
          }`}
          style={{ width: `${Math.min(100, Math.round((weight / capacity) * 100))}%` }}
        />
      </div>
      <label className="inline-flex items-center justify-between text-label-sm text-text-secondary cursor-pointer">
        <span>Incluir peso de monedas (50 = 0,45 kg)</span>
        <span className="inline-flex items-center gap-xs tabular-data">
          <span className="text-text-muted">({coinWeightKg} kg)</span>
          <input
            type="checkbox"
            checked={Boolean(char.trackCoinWeight)}
            onChange={toggleCoinWeight}
          />
        </span>
      </label>
      {weight > capacity && (
        <p className="text-label-sm text-semantic-danger font-semibold">
          Sobrecarga: excedes tu capacidad de {capacity} kg (−3 m velocidad).
        </p>
      )}
      <ul className="divide-y divide-outline/20 text-body-sm">
        {(char.inventory || []).map((item, index) => (
          <li key={`${item.name}-${index}`} className="py-sm flex items-center gap-sm">
            <button
              onClick={() => toggleEquip(index)}
              aria-label={`${item.equipped ? 'Desequipar' : 'Equipar'} ${item.name}`}
              aria-pressed={Boolean(item.equipped)}
              className={`w-6 h-6 rounded border flex items-center justify-center shrink-0 ${
                item.equipped
                  ? 'border-accent-gold bg-accent-gold/15 text-accent-gold'
                  : 'border-outline/60 text-text-muted'
              }`}
            >
              <Icon name="check" size={13} />
            </button>
            <span
              className={`flex-1 min-w-0 truncate ${
                item.equipped ? 'text-accent-gold font-medium' : 'text-text-primary'
              }`}
            >
              {item.name}
            </span>
            <input
              type="number"
              aria-label={`Peso de ${item.name}`}
              value={item.weight}
              min="0"
              step="0.5"
              onChange={(e) => setItemWeight(index, e.target.value)}
              className="inline-editable w-12 text-right text-label-sm text-text-secondary tabular-data p-0"
            />
            <span className="text-label-sm text-text-muted shrink-0">kg</span>
            <div className="flex items-center gap-xs shrink-0">
              <span className="text-label-sm text-text-muted">×</span>
              <input
                type="number"
                aria-label={`Cantidad de ${item.name}`}
                value={item.quantity ?? 1}
                min="1"
                step="1"
                onChange={(e) => setItemQuantity(index, e.target.value)}
                className="inline-editable w-10 text-center text-label-sm text-accent-gold tabular-data p-0"
              />
            </div>
            {item.maxUses ? (
              <div className="flex items-center gap-0.5 text-label-sm tabular-data shrink-0">
                <button
                  type="button"
                  onClick={() => adjustItemUses(index, -1)}
                  className="w-5 h-5 rounded bg-surface-2 border-subtle text-text-primary"
                >
                  −
                </button>
                <span className="px-1 text-accent-gold font-semibold">
                  {item.uses ?? item.maxUses}/{item.maxUses}
                </span>
                <button
                  type="button"
                  onClick={() => adjustItemUses(index, 1)}
                  className="w-5 h-5 rounded bg-surface-2 border-subtle text-text-primary"
                >
                  +
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => enableItemUses(index)}
                title="Añadir contador de cargas"
                className="text-label-sm text-text-muted hover:text-accent-gold shrink-0"
              >
                +C
              </button>
            )}
            <button
              type="button"
              onClick={() => toggleAttune(index)}
              aria-label={`${item.attuned ? 'Desintonizar' : 'Sintonizar'} ${item.name}`}
              title="Sintonización mágica (máx. 3)"
              className={`w-6 h-6 rounded border flex items-center justify-center shrink-0 ${
                item.attuned
                  ? 'border-semantic-magic bg-semantic-magic/20 text-semantic-magic'
                  : 'border-outline/40 text-text-muted hover:text-semantic-magic'
              }`}
            >
              <Icon name="auto_awesome" size={12} />
            </button>
            <button
              onClick={() => removeItem(index)}
              aria-label={`Eliminar ${item.name}`}
              className="w-6 h-6 rounded text-text-muted hover:text-semantic-danger flex items-center justify-center shrink-0"
            >
              <Icon name="close" size={14} />
            </button>
          </li>
        ))}
        {(char.inventory || []).length === 0 && (
          <li className="py-sm text-label-sm text-text-muted">
            Sin objetos. Añade el primero abajo.
          </li>
        )}
      </ul>
      <form onSubmit={addItem} className="flex items-center gap-xs pt-xs">
        <input
          type="text"
          value={itemForm.name}
          onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
          placeholder="Nuevo objeto"
          aria-label="Nombre del nuevo objeto"
          className="flex-1 min-w-0 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
        />
        <input
          type="number"
          value={itemForm.quantity ?? 1}
          min="1"
          step="1"
          onChange={(e) => setItemForm({ ...itemForm, quantity: e.target.value })}
          aria-label="Cantidad del nuevo objeto"
          className="w-14 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-accent-gold tabular-data focus:border-accent-gold focus:outline-none"
        />
        <input
          type="number"
          value={itemForm.weight}
          min="0"
          step="0.5"
          onChange={(e) => setItemForm({ ...itemForm, weight: e.target.value })}
          aria-label="Peso del nuevo objeto"
          className="w-16 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
        />
        <button
          type="submit"
          className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold hover:brightness-110"
        >
          Añadir
        </button>
      </form>
    </section>
  );
}
