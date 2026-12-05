import { getSeedMedicines, type SeedMedicineSpec } from '../lib/seedData';
import type { Medicine } from '../types/pharmacy';

function toMedicine(seed: SeedMedicineSpec, now: Date): Medicine {
  const { id, ...values } = seed;
  return {
    id,
    ...values,
    pharmacyBranch: 'main',
    createdBy: 'code-catalog',
    createdAt: now,
    updatedAt: now,
  };
}

export class InventoryStore {
  private readonly medicines = new Map<string, Medicine>();
  private queue: Promise<void> = Promise.resolve();

  constructor(seeds: SeedMedicineSpec[] = getSeedMedicines()) {
    this.replaceAll(seeds);
  }

  list(): Medicine[] {
    return [...this.medicines.values()]
      .map((medicine) => ({ ...medicine }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  get(id: string): Medicine | undefined {
    const medicine = this.medicines.get(id);
    return medicine ? { ...medicine } : undefined;
  }

  add(medicine: Medicine): void {
    this.medicines.set(medicine.id, { ...medicine });
  }

  update(id: string, updates: Partial<Medicine>): Medicine | undefined {
    const medicine = this.medicines.get(id);
    if (!medicine) return undefined;
    const updated = { ...medicine, ...updates, updatedAt: new Date() };
    this.medicines.set(id, updated);
    return { ...updated };
  }

  delete(id: string): boolean {
    return this.medicines.delete(id);
  }

  decreaseStock(id: string, quantity: number): void {
    const medicine = this.medicines.get(id);
    if (!medicine || quantity > medicine.quantity) {
      throw new Error('Inventory changed during checkout.');
    }
    this.medicines.set(id, {
      ...medicine,
      quantity: medicine.quantity - quantity,
      updatedAt: new Date(),
    });
  }

  replaceAll(seeds: SeedMedicineSpec[]): void {
    const now = new Date();
    this.medicines.clear();
    for (const seed of seeds) {
      this.medicines.set(seed.id, toMedicine(seed, now));
    }
  }

  async runExclusive<T>(operation: () => Promise<T> | T): Promise<T> {
    const previous = this.queue;
    let release!: () => void;
    this.queue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await operation();
    } finally {
      release();
    }
  }
}

export function createInventoryStore(seeds?: SeedMedicineSpec[]): InventoryStore {
  return new InventoryStore(seeds);
}
