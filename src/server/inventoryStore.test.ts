import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getSeedMedicines } from '../lib/seedData';
import { InventoryStore } from './inventoryStore';

test('inventory loads code-defined medicines and returns independent snapshots', () => {
  const store = new InventoryStore(getSeedMedicines(new Date('2026-01-01T00:00:00Z')).slice(0, 1));
  const snapshot = store.list();
  assert.equal(snapshot.length, 1);
  snapshot[0].quantity = 0;
  assert.notEqual(store.get(snapshot[0].id)?.quantity, 0);
});

test('inventory mutations update the in-memory catalog and can be reset from code', () => {
  const seeds = getSeedMedicines(new Date('2026-01-01T00:00:00Z')).slice(0, 1);
  const store = new InventoryStore(seeds);
  const medicine = store.get(seeds[0].id)!;

  assert.equal(store.update(medicine.id, { quantity: 12 })?.quantity, 12);
  assert.equal(store.delete(medicine.id), true);
  assert.equal(store.get(medicine.id), undefined);

  store.replaceAll(seeds);
  assert.equal(store.get(medicine.id)?.quantity, seeds[0].quantity);
});

test('inventory writes are serialized', async () => {
  const store = new InventoryStore([]);
  const order: number[] = [];
  await Promise.all([
    store.runExclusive(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      order.push(1);
    }),
    store.runExclusive(() => {
      order.push(2);
    }),
  ]);
  assert.deepEqual(order, [1, 2]);
});
