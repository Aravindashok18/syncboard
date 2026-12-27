// Stand-in for mongoose: the queries and updates SyncBoard uses, on documents held in memory.
class ObjectId {
  constructor(hex) { this.hex = hex || Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join(""); }
  toString() { return this.hex; }
  toJSON() { return this.hex; }
}
const isValidObjectId = (v) => v instanceof ObjectId || (typeof v === "string" && /^[a-f0-9]{24}$/i.test(v));
const key = (v) => (v instanceof ObjectId ? v.hex : v);

// Gives other requests a turn between database calls, as a real database round trip does.
const channel = new MessageChannel();
const waiting = [];
channel.port1.onmessage = () => waiting.shift()();
const turn = () => new Promise((resolve) => { waiting.push(resolve); channel.port2.postMessage(0); });
channel.port1.unref?.();

const OPS = { $ne: (a, b) => a !== b, $gt: (a, b) => a > b, $lt: (a, b) => a < b };
function matches(doc, filter) {
  return Object.entries(filter).every(([field, want]) => {
    const have = key(doc[field]);
    if (want && typeof want === "object" && !(want instanceof ObjectId)) return Object.entries(want).every(([op, v]) => OPS[op](have, key(v)));
    return have === key(want);
  });
}
function apply(doc, { $set = {}, $inc = {} }) {
  Object.assign(doc, $set);
  for (const [field, by] of Object.entries($inc)) doc[field] += by;
  doc.updatedAt = new Date();
}

class Schema {
  constructor(fields) { this.fields = fields; this.methods = {}; }
  index() {}
}
Schema.Types = { ObjectId };

class Query {
  constructor(run) { this.run = run; }
  sort(by) { this.by = Object.entries(by); return this; }
  limit(n) { this.max = n; return this; }
  lean() { this.plain = true; return this; }
  async exec() { await turn(); return this.run(this); }
  then(ok, no) { return this.exec().then(ok, no); }
}

function model(name, schema) {
  const docs = new Map();
  function Doc(row) { Object.assign(this, row); }
  Object.assign(Doc.prototype, schema.methods);
  const give = (row, plain) => (row ? (plain ? { ...row } : new Doc(row)) : null);
  const pick = (filter, { by = [], max = Infinity } = {}) =>
    [...docs.values()]
      .filter((d) => matches(d, filter))
      .sort((a, b) => { for (const [f, dir] of by) { const x = key(a[f]), y = key(b[f]); if (x !== y) return (x < y ? -1 : 1) * dir; } return 0; })
      .slice(0, max);
  function insert(data) {
    const row = { _id: new ObjectId(), createdAt: new Date(), updatedAt: new Date() };
    for (const [field, rule] of Object.entries(schema.fields)) {
      const value = data[field] === undefined ? rule.default : data[field];
      if (rule.required && (value === undefined || value === null || value === "")) throw new Error(`${name}: ${field} is required`);
      row[field] = value;
    }
    docs.set(row._id.hex, row);
    return row;
  }
  const findOne = (filter) => new Query((q) => give(pick(filter, { by: q.by, max: 1 })[0], q.plain));
  return {
    create: async (data) => { await turn(); return give(insert(data)); },
    insertMany: async (list) => { await turn(); return list.map((d) => give(insert(d))); },
    find: (filter = {}) => new Query((q) => pick(filter, q).map((d) => give(d, q.plain))),
    findOne,
    findById: (id) => findOne({ _id: id }),
    // The match and the write are one step, as they are for a single document in MongoDB.
    findOneAndUpdate: (filter, update) => new Query((q) => { const row = pick(filter, { max: 1 })[0]; if (row) apply(row, update); return give(row, q.plain); }),
    deleteOne: (filter) => new Query(() => { const row = pick(filter, { max: 1 })[0]; return { deletedCount: row && docs.delete(row._id.hex) ? 1 : 0 }; }),
    deleteMany: (filter = {}) => new Query(() => { const rows = pick(filter); rows.forEach((r) => docs.delete(r._id.hex)); return { deletedCount: rows.length }; }),
    bulkWrite: async (ops) => { await turn(); for (const { updateOne: o } of ops) { const row = pick(o.filter, { max: 1 })[0]; if (row) apply(row, o.update); } },
  };
}

export default { Schema, model, isValidObjectId, Types: { ObjectId }, connect: async () => {}, disconnect: async () => {} };
