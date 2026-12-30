import { useState } from 'react';
import Icon from '../Icon';
import { AnimatedValue } from '../GameArt';
import AppSelect from '../AppSelect';
import RarityBadge from '../RarityBadge';
import ItemIcon from './ItemIcon';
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
import { EQUIPMENT_CATALOG } from '../../data/equipmentCatalog';
import { filterInventory, needsRemovalConfirm, removalMessage } from '../../utils/inventoryFilter';
import ConfirmDialog from '../ConfirmDialog';
import { describeItem } from '../../data/itemInfo';
import CharacterLoadout from './CharacterLoadout';
import MechanicHelp from '../MechanicHelp';

const STATUS_CHIPS = [
  { id: 'all', label: 'Cualquier estado' },
  { id: 'equipped', label: 'Equipados' },
  { id: 'attuned', label: 'Sintonizados' },
];

const chipClass = (active) => `min-h-9 shrink-0 rounded-full border px-sm rounded-full border px-sm text-label-sm font-semibold ${
  active
    ? 'border-accent-gold bg-accent-gold/15 text-accent-gold'
    : 'border-outline/30 bg-surface-2 text-text-secondary hover:text-text-primary'
}`;

const CATALOG_OPTIONS = [
  { value: '', label: 'Usar objeto base (opcional)' },
  ...EQUIPMENT_CATALOG.map((entry) => ({ value: entry.name, label: entry.name })),
];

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
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [addOpen] = useState(() => !char.inventory?.length);
  const [itemToRemove, setItemToRemove] = useState(null);
  const visibleItems = filterInventory(inventoryItems, {
    category: categoryFilter,
    status: statusFilter,
    query,
  }).sort((a, b) => Number(Boolean(b.item.equipped)) - Number(Boolean(a.item.equipped)));
  const free = Math.round((capacity - weight) * 100) / 100;
  const clearFilters = () => {
    setCategoryFilter('all');
    setStatusFilter('all');
    setQuery('');
  };
  // Si la ficha cambia o se sincroniza, no borrar otro objeto que ocupe ese índice.
  const pending = itemToRemove
    && itemToRemove.charId === char.id
    && char.inventory?.[itemToRemove.index]?.name === itemToRemove.item.name
    ? itemToRemove
    : null;
  const requestRemove = (index, item) => {
    if (needsRemovalConfirm(item)) setItemToRemove({ index, item, charId: char.id });
    else removeItem(index);
  };
  const applyCatalogItem = (name) => {
    const base = EQUIPMENT_CATALOG.find((entry) => entry.name === name);
    if (!base) return;
    setFormError('');
    // Elegir un objeto del catálogo no borra la rareza que ya se eligió.
    const rarity = itemForm.rarity && itemForm.rarity !== 'comun' ? itemForm.rarity : base.rarity || 'comun';
    setItemForm({ quantity: itemForm.quantity ?? 1, ...base, rarity });
  };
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
    <section id="equipo" tabIndex={-1} aria-label="Equipo" className="sheet-print-inventory scroll-mt-4 bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
      <div className="flex flex-wrap items-center justify-between gap-xs">
        <div className="flex items-center gap-xs">
          <h2 className="epic-heading text-title-md text-accent-gold">Inventario</h2>
        </div>
        <div className="flex flex-wrap items-center gap-sm text-label-sm tabular-data">
          <span className="inline-flex items-center gap-1 text-semantic-magic font-semibold">
            Sintonizados {attunedCount}/3
            {[0, 1, 2].map((slot) => (
              <span key={slot} aria-hidden="true" className={`h-2.5 w-2.5 rotate-45 border border-semantic-magic ${slot < attunedCount ? 'bg-semantic-magic' : ''}`} />
            ))}
          </span>
        </div>
      </div>
      <div className="rounded bg-surface-2 p-sm">
        <div className="mb-xs flex items-baseline justify-between gap-sm tabular-data">
          <span className="text-title-md text-text-primary">{weight} <span className="text-label-sm text-text-muted">de {capacity} kg</span></span>
          <span className={`text-label-sm font-semibold ${free < 0 ? 'text-semantic-danger' : 'text-text-secondary'}`}>
            {free < 0 ? `Sobran ${-free} kg` : `Quedan ${free} kg libres`}
          </span>
        </div>
        <div className="sheet-print-hide h-3 w-full overflow-hidden rounded-full bg-surface-1">
          <div
            className={`h-full rounded-full ${free < 0 ? 'bg-semantic-danger' : 'bg-semantic-warning'}`}
            style={{ width: `${Math.min(100, Math.round((weight / capacity) * 100))}%` }}
          />
        </div>
      </div>
      <label className="sheet-print-hide inline-flex items-center justify-between text-label-sm text-text-secondary cursor-pointer">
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
      <div className="sheet-print-hide"><CharacterLoadout char={char} toggleEquip={toggleEquip} /></div>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Buscar por nombre o notas"
        aria-label="Buscar en el inventario"
        className="sheet-print-hide min-h-11 rounded bg-surface-2 border-subtle px-sm text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
      />
      <div className="sheet-print-hide flex gap-xs overflow-x-auto pb-1" role="group" aria-label="Filtrar inventario por categoría">
        <button
          type="button"
          aria-pressed={categoryFilter === 'all'}
          onClick={() => setCategoryFilter('all')}
          className={chipClass(categoryFilter === 'all')}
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
              className={chipClass(categoryFilter === cat.id)}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>
      <div className="sheet-print-hide flex gap-xs overflow-x-auto pb-1" role="group" aria-label="Filtrar inventario por estado">
        {STATUS_CHIPS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            aria-pressed={statusFilter === chip.id}
            onClick={() => setStatusFilter(chip.id)}
            className={chipClass(statusFilter === chip.id)}
          >
            {chip.label}
          </button>
        ))}
      </div>
      <ul className="sheet-print-hide flex flex-col gap-xs text-body-sm">
        {visibleItems.map(({ item, index, category, visual }) => {
          const equipable = item.equipped || canEquipItem(item);
          const categoryMeta = getCategoryMeta(category);
          const info = describeItem(item);
          return (
          <li key={`${item.name}-${index}`}>
            <details className={`group rounded-lg border bg-surface-2/50 ${item.equipped ? 'border-accent-gold/60' : 'border-outline/20'}`}>
              <summary className="grid min-h-16 cursor-pointer list-none grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-sm gap-y-1 rounded-lg p-sm">
                <span
                  className="row-span-3 flex h-11 w-11 shrink-0 items-center justify-center rounded border-2 bg-surface-1"
                  style={{ borderColor: visual.rarity.color, color: visual.rarity.color }}
                >
                  <ItemIcon name={item.name} category={category} size={26} />
                </span>
                <span className="col-start-2 row-start-1 min-w-0">
                  <span className={`block truncate ${item.equipped ? 'font-medium text-accent-gold' : 'text-text-primary'}`}>
                    {item.name}
                  </span>
                </span>
                <span className="col-start-3 row-start-1 max-w-24 truncate rounded-full bg-surface-1 px-xs py-1 text-label-sm font-semibold text-text-secondary tabular-data"
                  aria-label={`Cantidad ${item.quantity ?? 1}${item.maxUses ? `, cargas ${item.uses ?? item.maxUses} de ${item.maxUses}` : ''}`}
                  title={`Cantidad ${item.quantity ?? 1}${item.maxUses ? ` · ${item.uses ?? item.maxUses}/${item.maxUses} cargas` : ''}`}>
                  ×{item.quantity ?? 1}{item.maxUses ? ` · ${item.uses ?? item.maxUses}/${item.maxUses}` : ''}
                </span>
                <span className="col-start-2 row-start-2 flex min-w-0 flex-wrap items-center gap-1.5 text-label-sm">
                  {item.equipped && <span className="rounded-full bg-accent-gold/15 px-xs py-0.5 font-semibold text-accent-gold">Equipado</span>}
                  <RarityBadge rarity={visual.rarity} />
                  <span className="rounded-full bg-surface-1 px-xs py-0.5 text-text-muted">{categoryMeta.label}</span>
                  {item.attuned && (
                    <span className="rounded-full bg-semantic-magic/10 px-xs py-0.5 font-semibold text-semantic-magic">Sintonizado</span>
                  )}
                </span>
                <Icon name="expand_more" size={16} className="col-start-3 row-start-2 justify-self-end text-text-muted transition-transform group-open:rotate-180" />
                <span className="col-span-2 col-start-2 row-start-3 block truncate text-label-sm text-text-secondary">{info.effect}</span>
              </summary>
              <div className="grid grid-cols-2 gap-sm p-sm sm:grid-cols-4">
                <p className="col-span-2 rounded-md border-l-2 border-accent-gold/60 bg-surface-1 px-sm py-xs text-body-sm text-text-secondary sm:col-span-4">
                  {info.description} <strong className="text-text-primary">Qué aporta:</strong> {info.effect}
                </p>
                {updateItemMeta && (
                  <details className="sheet-print-hide order-last col-span-2 sm:col-span-4">
                  <summary className="flex min-h-11 cursor-pointer items-center text-label-sm font-semibold text-accent-gold">Editar detalles</summary>
                  <div className="grid grid-cols-2 gap-xs">
                  <label className="col-span-2 flex flex-col gap-1 text-label-sm text-text-secondary">
                    Cambiar lo que aporta {item.name}
                    <input
                      type="text"
                      maxLength={160}
                      value={item.effect || ''}
                      placeholder="Ej.: +1 a las salvaciones"
                      onChange={(event) => updateItemMeta(index, { effect: event.target.value })}
                      className="min-h-11 rounded bg-surface-1 px-xs text-body-sm text-text-primary"
                    />
                  </label>
                  <label className="col-span-2 flex flex-col gap-1 text-label-sm text-text-secondary">
                    Notas de {item.name}
                    <textarea
                      rows={2}
                      maxLength={240}
                      value={item.notes || ''}
                      onChange={(event) => updateItemMeta(index, { notes: event.target.value })}
                      className="rounded bg-surface-1 px-xs py-1 text-body-sm text-text-primary"
                    />
                  </label>
                    <div className="col-span-2">
                      <AppSelect
                        ariaLabel={`Categoría de ${item.name}`}
                        value={item.category || ''}
                        options={CATEGORY_OPTIONS}
                        onChange={(nextCategory) => updateItemMeta(index, { category: nextCategory })}
                      />
                    </div>
                    <AppSelect
                      ariaLabel={`Ranura de ${item.name}`}
                      value={item.slot || ''}
                      options={SLOT_OPTIONS}
                      onChange={(nextSlot) => updateItemMeta(index, { slot: nextSlot })}
                    />
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="flex items-center justify-between gap-xs text-label-sm text-text-secondary">
                        Rareza
                        <MechanicHelp ids={['item-rarity']} />
                      </span>
                      <AppSelect
                        ariaLabel={`Rareza de ${item.name}`}
                        value={item.rarity || visual.rarity.id}
                        options={RARITY_OPTIONS}
                        onChange={(nextRarity) => updateItemMeta(index, { rarity: nextRarity })}
                      />
                    </div>
                  </div>
                  </details>
                )}
                <section className="col-span-2 grid grid-cols-2 gap-xs rounded-lg border border-outline/20 bg-surface-1/50 p-xs sm:col-span-4 sm:grid-cols-4">
                  <div className="col-span-2 flex items-center justify-between gap-xs px-xs sm:col-span-4">
                    <h3 className="text-label-sm font-semibold uppercase tracking-wide text-accent-gold">Estado y cantidad</h3>
                    <MechanicHelp ids={['item-consumable']} />
                  </div>
                <button
                  type="button"
                  onClick={() => toggleEquip(index)}
                  disabled={!equipable}
                  aria-pressed={Boolean(item.equipped)}
                  title={!equipable ? 'Los consumibles no se equipan' : undefined}
                    className={`sheet-print-hide flex min-h-12 items-center justify-center gap-xs rounded-md border px-xs text-label-sm font-semibold transition-colors disabled:opacity-40 ${
                      item.equipped
                        ? 'border-accent-gold/50 bg-accent-gold/10 text-accent-gold'
                        : 'border-accent-gold bg-accent-gold text-on-accent-gold hover:brightness-110'
                    }`}
                >
                    <Icon name={item.equipped ? 'check' : 'shield'} size={17} />
                  {item.equipped ? 'Desequipar' : equipable ? 'Equipar' : 'Consumible'}
                </button>
                <label className={`sheet-print-hide flex min-h-12 items-center gap-xs rounded-md border px-sm text-label-sm transition-colors ${
                  item.consumable ? 'border-accent-gold/40 bg-accent-gold/5 text-text-primary' : 'border-outline/20 bg-surface-1 text-text-secondary'
                }`}>
                  <input
                    type="checkbox"
                    checked={Boolean(item.consumable)}
                    onChange={() => toggleConsumable(index)}
                  />
                  <span><strong className="block">Consumible</strong><small className="text-text-muted">Se gasta al usarlo</small></span>
                </label>
                <label className="flex min-h-12 items-center justify-between gap-xs rounded-md border border-outline/20 bg-surface-1 px-sm text-label-sm text-text-secondary">
                  <span><span className="block font-semibold text-text-primary">Peso</span><small className="text-text-muted">kg</small></span>
                  <input
                    type="number"
                    aria-label={`Peso de ${item.name}`}
                    value={item.weight}
                    min="0"
                    step="0.5"
                    onChange={(event) => setItemWeight(index, event.target.value)}
                    className="h-9 w-16 rounded-md border border-outline/20 bg-surface-2 px-xs text-right text-label-sm font-semibold text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                  />
                </label>
                <label className="flex min-h-12 items-center justify-between gap-xs rounded-md border border-outline/20 bg-surface-1 px-sm text-label-sm text-text-secondary">
                  <span><span className="block font-semibold text-text-primary">Cantidad</span><small className="text-text-muted">En mochila</small></span>
                  <input
                    type="number"
                    aria-label={`Cantidad de ${item.name}`}
                    value={item.quantity ?? 1}
                    min="1"
                    step="1"
                    onChange={(event) => setItemQuantity(index, event.target.value)}
                    className="h-9 w-16 rounded-md border border-outline/20 bg-surface-2 px-xs text-center text-label-sm font-semibold text-accent-gold tabular-data focus:border-accent-gold focus:outline-none"
                  />
                </label>
                </section>
                <section className="sheet-print-hide col-span-2 grid grid-cols-2 gap-xs border-t border-outline/20 pt-sm sm:col-span-4 sm:grid-cols-3">
                  <div className="col-span-2 flex items-center justify-between gap-xs px-xs sm:col-span-3">
                    <h3 className="text-label-sm font-semibold uppercase tracking-wide text-text-secondary">Acciones del objeto</h3>
                    <MechanicHelp ids={['item-use', 'item-charges', 'item-attunement']} />
                  </div>
                {(item.consumable || Number(item.maxUses) > 0) && (
                  <button
                    type="button"
                    onClick={() => onUseItem(index)}
                    disabled={Number(item.maxUses) > 0 && Number(item.uses ?? item.maxUses) <= 0}
                    className="flex min-h-12 items-center justify-center gap-xs rounded-md border border-semantic-hp/40 bg-semantic-hp/10 px-xs text-label-sm font-semibold text-semantic-hp hover:bg-semantic-hp/15 disabled:opacity-40"
                  >
                    <Icon name="bolt" size={17} />
                    Usar ahora
                  </button>
                )}
                {item.maxUses ? (
                  <div className="flex min-h-12 items-center justify-between gap-xs rounded-md border border-outline/20 bg-surface-1 px-xs text-label-sm tabular-data">
                    <span className="text-text-secondary">Cargas</span>
                    <button
                      type="button"
                      aria-label={`Gastar carga de ${item.name}`}
                      onClick={() => adjustItemUses(index, -1)}
                      className="min-h-11 min-w-11 rounded bg-surface-2 text-text-primary"
                    >
                      −
                    </button>
                    <span className="text-accent-gold font-semibold tabular-data">
                      <AnimatedValue value={Number(item.uses ?? item.maxUses)}>{item.uses ?? item.maxUses}</AnimatedValue>/{item.maxUses}
                    </span>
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
                    className="flex min-h-12 items-center justify-center gap-xs rounded-md border border-outline/20 bg-surface-1 px-xs text-label-sm text-text-secondary transition-colors hover:border-accent-gold/40 hover:text-accent-gold"
                  >
                    <Icon name="add_circle" size={17} />
                    Añadir cargas
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleAttune(index)}
                  aria-pressed={Boolean(item.attuned)}
                  className={`flex min-h-12 items-center justify-center gap-xs rounded-md border px-xs text-label-sm transition-colors ${
                    item.attuned ? 'border-semantic-magic/50 bg-semantic-magic/10 text-semantic-magic' : 'border-outline/20 bg-surface-1 text-text-secondary hover:border-semantic-magic/40 hover:text-semantic-magic'
                  }`}
                >
                  <Icon name="auto_awesome" size={16} />
                  {item.attuned ? 'Desintonizar' : 'Sintonizar'}
                </button>
                <button
                  type="button"
                  onClick={() => requestRemove(index, item)}
                  className="flex min-h-12 items-center justify-center gap-xs rounded-md border border-semantic-danger/25 bg-semantic-danger/5 px-xs text-label-sm text-semantic-danger transition-colors hover:border-semantic-danger/50 hover:bg-semantic-danger/10"
                >
                  <Icon name="delete" size={16} />
                  Eliminar objeto
                </button>
                </section>
              </div>
            </details>
          </li>
          );
        })}
        {visibleItems.length === 0 && (
          <li className="flex flex-wrap items-center gap-sm py-sm text-label-sm text-text-muted">
            {inventoryItems.length === 0 ? 'Tu mochila está vacía. Añade el primer objeto abajo.' : (
              <>
                Sin coincidencias
                <button type="button" onClick={clearFilters} className="min-h-11 rounded bg-surface-2 px-sm text-text-primary">
                  Limpiar filtros
                </button>
              </>
            )}
          </li>
        )}
      </ul>
      <ul className="sheet-print-only sheet-print-inventory-list text-body-sm" aria-label="Objetos del inventario">
        {inventoryItems.length ? inventoryItems.map(({ item, category, visual }, index) => {
          const categoryMeta = getCategoryMeta(category);
          const info = describeItem(item);
          return (
            <li key={`print-${item.name}-${index}`}>
              <div>
                <strong>{item.name}</strong>
                <span> ×{item.quantity ?? 1}{item.maxUses ? ` · Cargas ${item.uses ?? item.maxUses}/${item.maxUses}` : ''}</span>
                <span>{Number(item.weight) || 0} kg</span>
              </div>
              <p>
                {item.equipped ? 'Equipado · ' : ''}{categoryMeta.label} · {visual.rarity?.label || 'Común'}
                {item.attuned ? ' · Sintonizado' : ''}
                {item.consumable ? ' · Consumible' : ''}
              </p>
              {(info.description || info.effect) && <p>{info.description} {info.effect ? `Aporta: ${info.effect}` : ''}</p>}
              {item.notes && <p>Notas: {item.notes}</p>}
            </li>
          );
        }) : <li>Sin objetos registrados.</li>}
      </ul>
      <details className="sheet-print-hide rounded-lg border border-dashed border-accent-gold/40" open={addOpen}>
      <summary className="flex min-h-11 cursor-pointer items-center justify-center text-label-sm font-semibold text-accent-gold">Añadir objeto</summary>
      <form onSubmit={handleAddSubmit} className="flex flex-col gap-xs p-sm">
        <div className="flex flex-col gap-1">
          <span className="text-label-sm font-semibold text-text-secondary">Objeto del catálogo <span className="font-normal text-text-muted">· opcional</span></span>
          <AppSelect
            ariaLabel="Usar objeto base (opcional)"
            value=""
            options={CATALOG_OPTIONS}
            onChange={applyCatalogItem}
          />
        </div>
        <section className="rounded-lg border border-outline/20 bg-surface-1/50 p-sm">
          <h3 className="mb-xs text-label-sm font-semibold uppercase tracking-wide text-accent-gold">Datos del objeto</h3>
          <div className="grid grid-cols-4 gap-xs">
            <label className="col-span-4 flex flex-col gap-1 text-label-sm text-text-secondary sm:col-span-2">
              Nombre
              <input
                type="text"
                value={itemForm.name}
                onChange={(e) => { setFormError(''); setItemForm({ ...itemForm, name: e.target.value }); }}
                placeholder="Ej.: Espada de plata"
                aria-label="Nombre del nuevo objeto"
                className="min-h-11 w-full rounded-md border border-outline/20 bg-surface-2 px-sm text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
              />
            </label>
            <label className="col-span-2 flex flex-col gap-1 text-label-sm text-text-secondary sm:col-span-1">
              Cantidad
              <input
                type="number"
                value={itemForm.quantity ?? 1}
                min="1"
                step="1"
                onChange={(e) => { setFormError(''); setItemForm({ ...itemForm, quantity: e.target.value }); }}
                aria-label="Cantidad del nuevo objeto"
                className="min-h-11 w-full rounded-md border border-outline/20 bg-surface-2 px-sm text-body-sm text-accent-gold tabular-data focus:border-accent-gold focus:outline-none"
              />
            </label>
            <label className="col-span-2 flex flex-col gap-1 text-label-sm text-text-secondary sm:col-span-1">
              Peso · kg
              <input
                type="number"
                value={itemForm.weight}
                min="0"
                step="0.5"
                onChange={(e) => { setFormError(''); setItemForm({ ...itemForm, weight: e.target.value }); }}
                aria-label="Peso del nuevo objeto"
                className="min-h-11 w-full rounded-md border border-outline/20 bg-surface-2 px-sm text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
              />
            </label>
          </div>
        </section>
        <section className="rounded-lg border border-outline/20 bg-surface-1/50 p-sm">
          <h3 className="mb-xs text-label-sm font-semibold uppercase tracking-wide text-text-secondary">Clasificación</h3>
          <div className="grid grid-cols-1 gap-xs sm:grid-cols-3">
            <div className="flex flex-col gap-1 text-label-sm text-text-secondary">
              <span>Categoría</span>
              <AppSelect
                ariaLabel="Categoría del nuevo objeto"
                value={itemForm.category || ''}
                options={CATEGORY_OPTIONS}
                onChange={(category) => { setFormError(''); setItemForm({ ...itemForm, category, consumable: category === 'consumable' }); }}
              />
            </div>
            <div className="flex flex-col gap-1 text-label-sm text-text-secondary">
              <span>Ranura</span>
              <AppSelect
                ariaLabel="Ranura del nuevo objeto"
                value={itemForm.slot || ''}
                options={SLOT_OPTIONS}
                onChange={(slot) => { setFormError(''); setItemForm({ ...itemForm, slot }); }}
              />
            </div>
            <div className="flex flex-col gap-1 text-label-sm text-text-secondary">
              <span className="flex items-center justify-between gap-xs">
                Rareza
                <MechanicHelp ids={['item-rarity']} />
              </span>
              <AppSelect
                ariaLabel="Rareza del nuevo objeto"
                value={itemForm.rarity || 'comun'}
                options={RARITY_OPTIONS}
                onChange={(rarity) => { setFormError(''); setItemForm({ ...itemForm, rarity }); }}
              />
            </div>
          </div>
        </section>
        <label className="flex flex-col gap-1 text-label-sm text-text-secondary">
          Notas <span className="font-normal text-text-muted">· opcional</span>
          <textarea
            rows={2}
            maxLength={240}
            value={itemForm.notes || ''}
            onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })}
            placeholder="Detalles adicionales del objeto"
            aria-label="Notas del nuevo objeto"
            className="rounded-md border border-outline/20 bg-surface-2 px-sm py-xs text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
          />
        </label>
        {formError && (
          <p role="alert" className="text-label-sm text-semantic-danger">
            {formError}
          </p>
        )}
        <button
          type="submit"
          className="col-span-4 flex min-h-11 items-center justify-center gap-xs rounded-md bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold sm:col-span-4"
        >
          <Icon name="add" size={17} />
          Añadir objeto
        </button>
      </form>
      </details>
      <ConfirmDialog
        open={Boolean(pending)}
        title="¿Eliminar objeto?"
        message={pending ? removalMessage(pending.item) : ''}
        onConfirm={() => {
          removeItem(pending.index);
          setItemToRemove(null);
        }}
        onCancel={() => setItemToRemove(null)}
      />
    </section>
  );
}
