import crypto from 'node:crypto';

/**
 * In-memory implementation of the store contract used by tests and by the
 * `STORAGE=memory` developer mode. Mirrors the subset of MongoDB query
 * semantics the app relies on: equality, nested paths, `$in`, `$nin`, `$ne`,
 * `$gte`, `$lte`, `$gt`, `$lt`, `$exists`, `$regex`/`$options`, `$or`, `$and`,
 * sorting, skip and limit.
 */

function clone(value) {
  return structuredClone(value);
}

function getPath(value, path) {
  let current = value;
  for (const key of path.split('.')) {
    if (current === null || current === undefined) return undefined;
    current = current[key];
  }
  return current;
}

function setPath(target, path, value) {
  const keys = path.split('.');
  let current = target;

  for (let index = 0; index < keys.length - 1; index += 1) {
    const key = keys[index];
    if (current[key] === null || typeof current[key] !== 'object') {
      current[key] = {};
    }
    current = current[key];
  }

  current[keys[keys.length - 1]] = value;
}

function isOperatorObject(condition) {
  return (
    condition !== null &&
    typeof condition === 'object' &&
    !Array.isArray(condition) &&
    !(condition instanceof RegExp) &&
    !(condition instanceof Date)
  );
}

function comparable(left, right) {
  return (
    (typeof left === 'number' && typeof right === 'number') ||
    (typeof left === 'string' && typeof right === 'string')
  );
}

function matches(doc, filter) {
  if (!filter) return true;

  return Object.entries(filter).every(([key, condition]) => {
    if (key === '$and') return condition.every((sub) => matches(doc, sub));
    if (key === '$or') return condition.some((sub) => matches(doc, sub));

    const value = getPath(doc, key);

    if (condition instanceof RegExp) {
      return typeof value === 'string' && condition.test(value);
    }

    if (isOperatorObject(condition)) {
      return Object.entries(condition).every(([operator, operand]) => {
        switch (operator) {
          case '$eq':
            return value === operand;
          case '$ne':
            return value !== operand;
          case '$in':
            return Array.isArray(operand) && operand.includes(value);
          case '$nin':
            return Array.isArray(operand) && !operand.includes(value);
          case '$gte':
            return comparable(value, operand) && value >= operand;
          case '$lte':
            return comparable(value, operand) && value <= operand;
          case '$gt':
            return comparable(value, operand) && value > operand;
          case '$lt':
            return comparable(value, operand) && value < operand;
          case '$exists':
            return operand ? value !== undefined : value === undefined;
          case '$regex': {
            const pattern = operand instanceof RegExp ? operand : new RegExp(operand, condition.$options ?? '');
            return typeof value === 'string' && pattern.test(value);
          }
          case '$options':
            return true;
          default:
            return false;
        }
      });
    }

    if (Array.isArray(value)) return value.includes(condition);
    return value === condition;
  });
}

function compareDocs(left, right, sort) {
  for (const [field, direction] of Object.entries(sort)) {
    const multiplier = direction === -1 || direction === 'desc' ? -1 : 1;
    const leftValue = getPath(left, field);
    const rightValue = getPath(right, field);

    if (leftValue === rightValue) continue;
    if (leftValue === undefined || leftValue === null) return 1;
    if (rightValue === undefined || rightValue === null) return -1;
    if (leftValue < rightValue) return -1 * multiplier;
    if (leftValue > rightValue) return 1 * multiplier;
  }

  return 0;
}

function createMemoryStore(map) {
  return {
    async insert(doc) {
      const record = clone({ ...doc, _id: doc._id ?? crypto.randomUUID() });
      map.set(record._id, record);
      return clone(record);
    },

    async insertMany(docs) {
      const inserted = [];
      for (const doc of docs) {
        const record = clone({ ...doc, _id: doc._id ?? crypto.randomUUID() });
        map.set(record._id, record);
        inserted.push(clone(record));
      }
      return inserted;
    },

    async findById(id) {
      const doc = map.get(id);
      return doc ? clone(doc) : null;
    },

    async findOne(filter) {
      for (const doc of map.values()) {
        if (matches(doc, filter)) return clone(doc);
      }
      return null;
    },

    async findMany(filter = {}, options = {}) {
      let rows = [...map.values()].filter((doc) => matches(doc, filter));
      if (options.sort) rows.sort((left, right) => compareDocs(left, right, options.sort));
      if (options.skip) rows = rows.slice(options.skip);
      if (options.limit !== undefined) rows = rows.slice(0, options.limit);
      return rows.map(clone);
    },

    async update(id, patch) {
      const existing = map.get(id);
      if (!existing) return null;

      const next = clone(existing);
      for (const [key, value] of Object.entries(patch)) {
        setPath(next, key, clone(value));
      }
      map.set(id, next);
      return clone(next);
    },

    async updateWhere(filter, patch) {
      for (const [id, existing] of map.entries()) {
        if (!matches(existing, filter)) continue;

        const next = clone(existing);
        for (const [key, value] of Object.entries(patch)) {
          setPath(next, key, clone(value));
        }
        map.set(id, next);
        return clone(next);
      }
      return null;
    },

    async updateMany(filter, patch) {
      let updated = 0;
      for (const [id, existing] of map.entries()) {
        if (!matches(existing, filter)) continue;

        const next = clone(existing);
        for (const [key, value] of Object.entries(patch)) {
          setPath(next, key, clone(value));
        }
        map.set(id, next);
        updated += 1;
      }
      return updated;
    },

    async delete(id) {
      return map.delete(id);
    },

    async count(filter = {}) {
      let total = 0;
      for (const doc of map.values()) {
        if (matches(doc, filter)) total += 1;
      }
      return total;
    },
  };
}

/**
 * @returns {{ collection: (name: string) => object, close: () => Promise<void> }}
 */
export function createMemoryDatabase() {
  const collections = new Map();

  return {
    collection(name) {
      if (!collections.has(name)) collections.set(name, new Map());
      return createMemoryStore(collections.get(name));
    },
    async close() {},
  };
}
