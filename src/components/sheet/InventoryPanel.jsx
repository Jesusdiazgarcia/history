import { useState } from 'react';
import Icon from '../Icon';
import AppSelect from '../AppSelect';
import { coinsWeight } from '../../utils/character';
import {
  CATEGORY_OPTIONS,
  ITEM_CATEGORIES,
  RARITY_OPTIONS,
  SLOT_OPTIONS,
  canEquipItem,
  getCategoryMeta,
  inferItemCategory,
  itemVisual,
} from '../../utils/inventoryVisual';
import { validateInventoryDraft } from '../../utils/economy';
import CharacterLoadout from './CharacterLoadout';
import MechanicHelp from '../MechanicHelp';

export default function InventoryPanel({
  char,
  weight,
  capacity,
  attunedCount,
  toggleEquip,
  toggleAttune,
  toggleConsumable,
  setItemWeight,
  setItemQuantity,
  updateItemMeta,
  removeItem,
  itemForm,
  setItemForm,
  addItem,
  toggleCoinWeight,
  adjustItemUses,
  enableItemUses,
  onUseItem,
}) {
  const coinWeightKg = coinsWeight(char);
  const [formError, setFormError] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const inventoryItems = (char.inventory || []).map((item, index) => ({
    item,
    index,
    category: inferItemCategory(item),
    visual: itemVisual(item),
  }));
  const visibleItems = categoryFilter === 'all'
    ? inventoryItems
    : inventoryItems.filter((entry) => entry.category === categoryFilter);
  const handleAddSubmit = (event) => {
    event.preventDefault();
    const check = validateInventoryDraft(itemForm);
    if (!check.valid) {
      setFormError(check.error);
      return;
    }
    setFormError('');
    addItem(event);
  };

  return (
    <section className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
      <div className="flex flex-wrap items-center justify-between gap-xs">
        <div className="flex items-center gap-xs">
          <h2 className="epic-heading text-title-md text-accent-gold">Inventario</h2>
          <MechanicHelp ids={['item-use']}/>
        </div>
        <div className="flex flex-wrap items-center gap-sm text-label-sm tabular-data">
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
      <CharacterLoadout char={char} toggleEquip={toggleEquip} />
      <div className="flex flex-wrap gap-xs" role="group" aria-label="Filtrar inventario por categoría">
        <button
          type="button"
          aria-pressed={categoryFilter === 'all'}
          onClick={() => setCategoryFilter('all')}
          className={`min-h-9 rounded-full border px-sm text-label-sm font-semibold ${
            categoryFilter === 'all'
              ? 'border-accent-gold bg-accent-gold/15 text-accent-gold'
              : 'border-outline/30 bg-surface-2 text-text-secondary hover:text-text-primary'
          }`}
        >
          Todas ({inventoryItems.length})
        </button>
        {ITEM_CATEGORIES.map((cat) => {
          const count = inventoryItems.filter((entry) => entry.category === cat.id).length;
          if (!count && categoryFilter !== cat.id) return null;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={categoryFilter === cat.id}
              onClick={() => setCategoryFilter(cat.id)}
              className={`min-h-9 rounded-full border px-sm text-label-sm font-semibold ${
                categoryFilter === cat.id
                  ? 'border-accent-gold bg-accent-gold/15 text-accent-gold'
                  : 'border-outline/30 bg-surface-2 text-text-secondary hover:text-text-primary'
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>
      <ul className="divide-y divide-outline/20 text-body-sm">
        {visibleItems.map(({ item, index, category, visual }) => {
          const equipable = item.equipped || canEquipItem(item);
          const categoryMeta = getCategoryMeta(category);
          return (
          <li key={`${item.name}-${index}`} className="py-xs">
            <details className="group rounded bg-surface-2/50">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-sm rounded px-sm">
                <Icon
                  name={item.equipped ? 'check_circle' : 'inventory_2'}
                  size={18}
                  className={item.equipped ? 'text-accent-gold' : 'text-text-muted'}
                />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate ${item.equipped ? 'font-medium text-accent-gold' : 'text-text-primary'}`}>
                    {item.name}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-label-sm">
                    <span className="inline-flex items-center gap-1" style={{ color: visual.rarity.color }}>
                      <Icon name={visual.rarity.icon} size={12} />
                      {visual.rarity.label}
                    </span>
                    <span className="text-text-muted">{categoryMeta.label}</span>
                    {item.attuned && (
                      <span className="text-semantic-magic font-semibold">Sintonizado</span>
                    )}
                  </span>
                </span>
                <span className="shrink-0 text-label-sm text-text-secondary">
                  ×{item.quantity ?? 1}{item.maxUses ? ` · ${item.uses ?? item.maxUses}/${item.maxUses}` : ''}
                </span>
                <Icon name="expand_more" size={16} className="text-text-muted transition-transform group-open:rotate-180" />
              </summary>
              <div className="grid grid-cols-2 gap-xs p-sm sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => toggleEquip(index)}
                  disabled={!equipable}
                  aria-pressed={Boolean(item.equipped)}
                  title={!equipable ? 'Los consumibles no se equipan' : undefined}
                  className="min-h-11 rounded bg-surface-1 px-xs text-label-sm text-text-primary disabled:opacity-40"
                >
                  {item.equipped ? 'Desequipar' : equipable ? 'Equipar' : 'Consumible'}
                </button>
                {updateItemMeta && (
                  <>
                    <div className="col-span-2 sm:col-span-2">
                      <AppSelect
                        ariaLabel={`Categoría de ${item.name}`}
                        value={item.category || ''}
                        options={CATEGORY_OPTIONS}
                        onChange={(nextCategory) => updateItemMeta(index, { category: nextCategory })}
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-1">
                      <AppSelect
                        ariaLabel={`Ranura de ${item.name}`}
                        value={item.slot || ''}
                        options={SLOT_OPTIONS}
                        onChange={(nextSlot) => updateItemMeta(index, { slot: nextSlot })}
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-1">
                      <AppSelect
                        ariaLabel={`Rareza de ${item.name}`}
                        value={item.rarity || visual.rarity.id}
                        options={RARITY_OPTIONS}
                        onChange={(nextRarity) => updateItemMeta(index, { rarity: nextRarity })}
                      />
                    </div>
                  </>
                )}
                <label className="flex min-h-11 items-center gap-xs rounded bg-surface-1 px-xs text-label-sm text-text-secondary">
                  <input
                    type="checkbox"
                    checked={Boolean(item.consumable)}
                    onChange={() => toggleConsumable(index)}
                  />
                  Consumible
                </label>
                {(item.consumable || Number(item.maxUses) > 0) && (
                  <button
                    type="button"
                    onClick={() => onUseItem(index)}
                    disabled={Number(item.maxUses) > 0 && Number(item.uses ?? item.maxUses) <= 0}
                    className="min-h-11 rounded bg-accent-gold px-xs text-label-sm font-semibold text-on-accent-gold disabled:opacity-40"
                  >
                    Usar ahora
                  </button>
                )}
                <label className="flex min-h-11 items-center justify-between gap-xs rounded bg-surface-1 px-xs text-label-sm text-text-secondary">
                  Peso kg
                  <input
                    type="number"
                    aria-label={`Peso de ${item.name}`}
                    value={item.weight}
                    min="0"
                    step="0.5"
                    onChange={(event) => setItemWeight(index, event.target.value)}
                    className="w-16 rounded bg-surface-2 px-xs text-right text-label-sm text-text-primary tabular-data"
                  />
                </label>
                <label className="flex min-h-11 items-center justify-between gap-xs rounded bg-surface-1 px-xs text-label-sm text-text-secondary">
                  Cantidad
                  <input
                    type="number"
                    aria-label={`Cantidad de ${item.name}`}
                    value={item.quantity ?? 1}
                    min="1"
                    step="1"
                    onChange={(event) => setItemQuantity(index, event.target.value)}
                    className="w-16 rounded bg-surface-2 px-xs text-center text-label-sm text-accent-gold tabular-data"
                  />
                </label>
                {item.maxUses ? (
                  <div className="flex min-h-11 items-center justify-between gap-xs rounded bg-surface-1 px-xs text-label-sm tabular-data">
                    <button
                      type="button"
                      aria-label={`Gastar carga de ${item.name}`}
                      onClick={() => adjustItemUses(index, -1)}
                      className="min-h-11 min-w-11 rounded bg-surface-2 text-text-primary"
                    >
                      −
                    </button>
                    <span className="text-accent-gold font-semibold">{item.uses ?? item.maxUses}/{item.maxUses}</span>
                    <button
                      type="button"
                      aria-label={`Recuperar carga de ${item.name}`}
                      onClick={() => adjustItemUses(index, 1)}
                      className="min-h-11 min-w-11 rounded bg-surface-2 text-text-primary"
                    >
                      +
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => enableItemUses(index)}
                    className="min-h-11 rounded bg-surface-1 text-label-sm text-text-secondary hover:text-accent-gold"
                  >
                    Añadir cargas
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleAttune(index)}
                  aria-pressed={Boolean(item.attuned)}
                  className="min-h-11 rounded bg-surface-1 px-xs text-label-sm text-semantic-magic"
                >
                  {item.attuned ? 'Desintonizar' : 'Sintonizar'}
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(index)}
                  className="min-h-11 rounded bg-surface-1 px-xs text-label-sm text-semantic-danger"
                >
                  Eliminar objeto
                </button>
              </div>
            </details>
          </li>
          );
        })}
        {visibleItems.length === 0 && (
          <li className="py-sm text-label-sm text-text-muted">
            {inventoryItems.length === 0
              ? 'Sin objetos. Añade el primero abajo.'
              : 'No hay objetos en esta categoría.'}
          </li>
        )}
      </ul>
      <form onSubmit={handleAddSubmit} className="flex flex-col gap-xs pt-xs">
        <div className="flex flex-wrap items-center gap-xs">
          <input
            type="text"
            value={itemForm.name}
            onChange={(e) => { setFormError(''); setItemForm({ ...itemForm, name: e.target.value }); }}
            placeholder="Nuevo objeto"
            aria-label="Nombre del nuevo objeto"
            className="min-h-11 flex-1 min-w-[9rem] px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
          />
          <input
            type="number"
            value={itemForm.quantity ?? 1}
            min="1"
            step="1"
            onChange={(e) => { setFormError(''); setItemForm({ ...itemForm, quantity: e.target.value }); }}
            aria-label="Cantidad del nuevo objeto"
            className="min-h-11 w-16 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-accent-gold tabular-data focus:border-accent-gold focus:outline-none"
          />
          <input
            type="number"
            value={itemForm.weight}
            min="0"
            step="0.5"
            onChange={(e) => { setFormError(''); setItemForm({ ...itemForm, weight: e.target.value }); }}
            aria-label="Peso del nuevo objeto"
            className="min-h-11 w-20 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
          />
          <button
            type="submit"
            className="min-h-11 px-md py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold hover:brightness-110"
          >
            Añadir
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-xs">
          <AppSelect
            ariaLabel="Categoría del nuevo objeto"
            value={itemForm.category || ''}
            options={CATEGORY_OPTIONS}
            onChange={(category) => { setFormError(''); setItemForm({ ...itemForm, category }); }}
          />
          <AppSelect
            ariaLabel="Ranura del nuevo objeto"
            value={itemForm.slot || ''}
            options={SLOT_OPTIONS}
            onChange={(slot) => { setFormError(''); setItemForm({ ...itemForm, slot }); }}
          />
          <AppSelect
            ariaLabel="Rareza del nuevo objeto"
            value={itemForm.rarity || 'comun'}
            options={RARITY_OPTIONS}
            onChange={(rarity) => { setFormError(''); setItemForm({ ...itemForm, rarity }); }}
          />
        </div>
        {formError && (
          <p role="alert" className="text-label-sm text-semantic-danger">
            {formError}
          </p>
        )}
      </form>
    </section>
  );
}
