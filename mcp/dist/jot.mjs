#!/usr/bin/env node
var __create = Object.create;
var { getPrototypeOf: __getProtoOf, defineProperty: __defProp, getOwnPropertyNames: __getOwnPropNames } = Object;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toESMCache_node, __toESMCache_esm, __toESM = (mod, isNodeMode, target) => {
  var canCache = mod != null && typeof mod === "object";
  if (canCache) {
    var cache = isNodeMode ? __toESMCache_node ??= /* @__PURE__ */ new WeakMap : __toESMCache_esm ??= /* @__PURE__ */ new WeakMap, cached = cache.get(mod);
    if (cached)
      return cached;
  }
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  let to = isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", { value: mod, enumerable: !0 }) : target;
  if (mod && typeof mod === "object" || typeof mod === "function") {
    for (let key of __getOwnPropNames(mod))
      if (!__hasOwnProp.call(to, key))
        __defProp(to, key, {
          get: __accessProp.bind(mod, key),
          enumerable: !0
        });
  }
  if (canCache)
    cache.set(mod, to);
  return to;
};
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);
var __esm = (fn, res, err) => () => {
  if (fn)
    try {
      res = fn(fn = 0);
    } catch (e) {
      err = [e];
    }
  if (err)
    throw err[0];
  return res;
};

// node_modules/zod/v4/core/util.js
function getEnumValues(entries) {
  let numericValues = Object.values(entries).filter((v) => typeof v === "number");
  return Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
}
function joinValues(array, separator = "|") {
  return array.map((val) => stringifyPrimitive(val)).join(separator);
}
function jsonStringifyReplacer(_, value) {
  if (typeof value === "bigint")
    return value.toString();
  return value;
}

class Cached {
  constructor(getter) {
    this._getter = getter, this._value = void 0;
  }
  get value() {
    let getter = this._getter;
    if (getter !== void 0)
      this._value = getter(), this._getter = void 0;
    return this._value;
  }
}
function cached(getter) {
  return new Cached(getter);
}
function nullish(input) {
  return input === null || input === void 0;
}
function cleanRegex(source) {
  let start = source.startsWith("^") ? 1 : 0, end = source.endsWith("$") ? source.length - 1 : source.length;
  return source.slice(start, end);
}
function floatSafeRemainder2(val, step) {
  let ratio = val / step, roundedRatio = Math.round(ratio), tolerance = 4 * Number.EPSILON * Math.max(Math.abs(ratio), 1);
  if (Math.abs(ratio - roundedRatio) < tolerance)
    return 0;
  return ratio - roundedRatio;
}
function assignProp(target, prop, value) {
  Object.defineProperty(target, prop, {
    value,
    writable: !0,
    enumerable: !0,
    configurable: !0
  });
}
function rawShape(def) {
  let desc = Object.getOwnPropertyDescriptor(def, "shape");
  return desc?.get ? desc.get.raw : desc?.value;
}
function sourceShape(schema) {
  return rawShape(schema._zod.def) ?? schema._zod.def.shape;
}
function deferProp(target, key, getter) {
  Object.defineProperty(target, key, {
    get() {
      let value = getter();
      return assignProp(this, key, value), value;
    },
    enumerable: !0,
    configurable: !0
  });
}
function putProp(target, key, value) {
  if (key in target)
    assignProp(target, key, value);
  else
    target[key] = value;
}
function mirrorShape(target, source, keys, wrap) {
  let raw = sourceShape(source);
  for (let key of keys) {
    let desc = Object.getOwnPropertyDescriptor(raw, key);
    if (!desc.enumerable)
      continue;
    if (desc.get)
      deferProp(target, key, () => {
        let value = source._zod.def.shape[key];
        return wrap ? wrap(value, key) : value;
      });
    else
      putProp(target, key, wrap ? wrap(desc.value, key) : desc.value);
  }
}
function mirrorProps(target, source) {
  for (let key of Reflect.ownKeys(source)) {
    let desc = Object.getOwnPropertyDescriptor(source, key);
    if (!desc.enumerable)
      continue;
    if (desc.get)
      deferProp(target, key, () => source[key]);
    else
      putProp(target, key, desc.value);
  }
}
function mergeDefs(...defs) {
  let mergedDescriptors = {};
  for (let def of defs) {
    let descriptors = Object.getOwnPropertyDescriptors(def);
    Object.assign(mergedDescriptors, descriptors);
  }
  return Object.defineProperties({}, mergedDescriptors);
}
function esc(str) {
  return JSON.stringify(str);
}
function slugify(input) {
  return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}
function isObject(data) {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}
function isPlainObject(o) {
  if (isObject(o) === !1)
    return !1;
  let ctor = o.constructor;
  if (ctor === void 0)
    return !0;
  if (typeof ctor !== "function")
    return !0;
  let prot = ctor.prototype;
  if (isObject(prot) === !1)
    return !1;
  if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === !1)
    return !1;
  return !0;
}
function shallowClone(o) {
  if (isPlainObject(o))
    return { ...o };
  if (Array.isArray(o))
    return [...o];
  if (o instanceof Map)
    return new Map(o);
  if (o instanceof Set)
    return new Set(o);
  return o;
}
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
  let cl = new inst._zod.constr(def ?? inst._zod.def);
  if (!def || params?.parent)
    cl._zod.parent = inst;
  return cl;
}
function normalizeParams(_params) {
  let params = _params;
  if (!params)
    return {};
  if (typeof params === "string")
    return { error: () => params };
  if (params?.message !== void 0) {
    if (params?.error !== void 0)
      throw Error("Cannot specify both `message` and `error` params");
    params.error = params.message;
  }
  if (delete params.message, typeof params.error === "string")
    return { ...params, error: () => params.error };
  return params;
}
function stringifyPrimitive(value) {
  if (typeof value === "bigint")
    return value.toString() + "n";
  if (typeof value === "string")
    return `"${value}"`;
  return `${value}`;
}
function optionalKeys(shape) {
  return Object.keys(shape).filter((k) => shape[k]._zod.optin !== void 0 && shape[k]._zod.optout === "optional");
}
function pick(schema, mask) {
  let currDef = schema._zod.def, checks = currDef.checks;
  if (checks && checks.length > 0)
    throw Error(".pick() cannot be used on object schemas containing refinements");
  let newShape = {};
  return mirrorShape(newShape, schema, maskedKeys(schema, mask)), clone(schema, mergeDefs(currDef, { shape: newShape, checks: [] }));
}
function maskedKeys(schema, mask) {
  let raw = sourceShape(schema), keys = [];
  for (let key of Reflect.ownKeys(mask)) {
    if (!Object.getOwnPropertyDescriptor(raw, key)?.enumerable)
      throw Error(`Unrecognized key: "${String(key)}"`);
    if (mask[key])
      keys.push(key);
  }
  return keys;
}
function omit(schema, mask) {
  let currDef = schema._zod.def, checks = currDef.checks;
  if (checks && checks.length > 0)
    throw Error(".omit() cannot be used on object schemas containing refinements");
  let omitted = new Set(maskedKeys(schema, mask)), newShape = {};
  return mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)).filter((key) => !omitted.has(key))), clone(schema, mergeDefs(currDef, { shape: newShape, checks: [] }));
}
function extend(schema, shape) {
  if (!isPlainObject(shape))
    throw Error("Invalid input to extend: expected a plain object");
  let checks = schema._zod.def.checks;
  if (checks && checks.length > 0) {
    let existingShape = sourceShape(schema);
    for (let key of Reflect.ownKeys(shape))
      if (Object.getOwnPropertyDescriptor(existingShape, key) !== void 0)
        throw Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
  }
  return clone(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
}
function extended(schema, shape) {
  let newShape = {};
  return mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema))), mirrorProps(newShape, shape), newShape;
}
function safeExtend(schema, shape) {
  if (!isPlainObject(shape))
    throw Error("Invalid input to safeExtend: expected a plain object");
  return clone(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
}
function merge(a, b) {
  if (!b?._zod?.def)
    throw Error("Invalid input to merge: expected an object schema. To merge a plain shape, use `.extend()`.");
  if (a._zod.def.checks?.length)
    throw Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");
  let newShape = {};
  mirrorShape(newShape, a, Reflect.ownKeys(sourceShape(a))), mirrorShape(newShape, b, Reflect.ownKeys(sourceShape(b)));
  let def = mergeDefs(a._zod.def, {
    shape: newShape,
    get catchall() {
      return b._zod.def.catchall;
    },
    checks: b._zod.def.checks ?? []
  });
  return clone(a, def);
}
function partial(Class, schema, mask, name = "partial") {
  let checks = schema._zod.def.checks;
  if (checks && checks.length > 0)
    throw Error(`.${name}() cannot be used on object schemas containing refinements`);
  let selected = mask ? new Set(maskedKeys(schema, mask)) : void 0, newShape = {};
  return mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), Class && ((value, key) => selected && !selected.has(key) ? value : new Class({ type: "optional", innerType: value }))), clone(schema, mergeDefs(schema._zod.def, { shape: newShape, checks: [] }));
}
function required(Class, schema, mask) {
  let selected = mask ? new Set(maskedKeys(schema, mask)) : void 0, newShape = {};
  return mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), (value, key) => selected && !selected.has(key) ? value : new Class({ type: "nonoptional", innerType: value })), clone(schema, mergeDefs(schema._zod.def, { shape: newShape }));
}
function aborted(x, startIndex = 0) {
  if (x.aborted === !0)
    return !0;
  for (let i = startIndex;i < x.issues.length; i++)
    if (x.issues[i]?.continue !== !0)
      return !0;
  return !1;
}
function explicitlyAborted(x, startIndex = 0) {
  if (x.aborted === !0)
    return !0;
  for (let i = startIndex;i < x.issues.length; i++)
    if (x.issues[i]?.continue === !1)
      return !0;
  return !1;
}
function prefixIssues(path, issues) {
  return issues.map((iss) => {
    var _a;
    return (_a = iss).path ?? (_a.path = []), iss.path.unshift(path), iss;
  });
}
function unwrapMessage(message) {
  return typeof message === "string" ? message : message?.message;
}
function sizeCaps(defChecks) {
  let caps = [];
  for (let ch of defChecks ?? []) {
    let d = ch._zod.def;
    if (!/_(length|size)$|_equals$/.test(d.check))
      break;
    let max = d.maximum ?? d.length ?? d.size;
    if (max >= 0)
      caps.push([max, ch]);
  }
  return caps;
}
function attachSchema(issues, start, inst) {
  var _a;
  for (let i = start;i < issues.length; i++)
    (_a = issues[i]).schema ?? (_a.schema = inst);
}
function finalizeIssue(iss, ctx, config) {
  var _a;
  let traits = iss.inst?._zod?.traits;
  if (traits?.has("$ZodType"))
    if (traits.has("$ZodCheck"))
      (_a = iss).schema ?? (_a.schema = iss.inst);
    else
      iss.schema = iss.inst;
  let schemaError = iss.schema !== iss.inst ? iss.schema?._zod.def?.error : void 0, message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(schemaError?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config.customError?.(iss)) ?? unwrapMessage(config.localeError?.(iss)) ?? "Invalid input", full = {};
  for (let k of Object.keys(iss)) {
    if (k === "inst" || k === "schema" || k === "continue" || k === "input" || k === "__proto__")
      continue;
    full[k] = iss[k];
  }
  if (full.path ?? (full.path = []), full.message = message, ctx?.reportInput)
    full.input = iss.input;
  return full;
}
function codePointLength(str) {
  let units = str.length;
  if (!highSurrogate.test(str))
    return units;
  let count = units;
  for (let i = 0;i < units - 1; i++)
    if ((str.charCodeAt(i) & 64512) === 55296 && (str.charCodeAt(i + 1) & 64512) === 56320)
      count--, i++;
  return count;
}
function getLengthableOrigin(input) {
  if (Array.isArray(input))
    return "array";
  if (typeof input === "string")
    return "string";
  return "unknown";
}
function parsedType(data) {
  let t = typeof data;
  switch (t) {
    case "number":
      return Number.isNaN(data) ? "nan" : "number";
    case "object": {
      if (data === null)
        return "null";
      if (Array.isArray(data))
        return "array";
      let obj = data;
      if (obj && Object.getPrototypeOf(obj) !== Object.prototype && "constructor" in obj && obj.constructor)
        return obj.constructor.name;
    }
  }
  return t;
}
function issue(...args) {
  let [iss, input, inst] = args;
  if (typeof iss === "string")
    return {
      message: iss,
      code: "custom",
      input,
      inst
    };
  return { ...iss };
}
function members(proto, table) {
  for (let key in table) {
    let desc = Object.getOwnPropertyDescriptor(table, key);
    if (desc.get)
      Object.defineProperty(proto, key, { ...desc, enumerable: !1 });
    else
      defineBound(proto, key, desc.value);
  }
}
function own(inst, key, value, enumerable = !0) {
  return Object.defineProperty(inst, key, { configurable: !0, writable: !0, enumerable, value }), value;
}
function hide(inst, key, value) {
  return own(inst, key, value, !1);
}
function derived(computes, table) {
  for (let key in computes) {
    let compute = computes[key];
    Object.defineProperty(table, key, {
      configurable: !0,
      enumerable: !0,
      get() {
        return own(this, key, compute(this));
      },
      set(value) {
        own(this, key, value);
      }
    });
  }
  return table;
}
function defineBound(proto, key, fn) {
  Object.defineProperty(proto, key, {
    configurable: !0,
    get() {
      return this == null ? fn : own(this, key, fn.bind(this));
    },
    set(value) {
      own(this, key, value);
    }
  });
}
function claim(inst, sentinel) {
  let proto = Object.getPrototypeOf(inst);
  return sentinel in proto ? void 0 : proto;
}
function defineLazyInternal(inst, key, compute) {
  let proto = Object.getPrototypeOf(inst._zod);
  if (key in proto && installing !== inst._zod) {
    installing = void 0;
    return;
  }
  installing = inst._zod, Object.defineProperty(proto, key, {
    configurable: !0,
    get() {
      Object.defineProperty(this, key, breaker);
      let outer = broke;
      broke = !1;
      try {
        let value = compute(this);
        if (broke)
          delete this[key];
        else
          Object.defineProperty(this, key, { configurable: !0, writable: !0, value });
        return broke = broke || outer, value;
      } catch (err) {
        throw delete this[key], broke = broke || outer, err;
      }
    },
    set(value) {
      Object.defineProperty(this, key, { configurable: !0, writable: !0, value });
    }
  });
}
function installLazyProp(inst, key, make, enumerable) {
  let proto = claim(inst, key);
  if (!proto)
    return;
  Object.defineProperty(proto, key, {
    configurable: !0,
    get() {
      let desc = { configurable: !0, writable: !0, enumerable, value: void 0 };
      return Object.defineProperty(this, key, desc), desc.value = make(this), Object.defineProperty(this, key, desc), desc.value;
    },
    set(value) {
      Object.defineProperty(this, key, { configurable: !0, writable: !0, enumerable, value });
    }
  });
}
function constantCatch(value) {
  let fn = () => value;
  return fn[CONSTANT_CATCH] = !0, fn;
}
var captureStackTrace, allowsEval, propertyKeyTypes, NUMBER_FORMAT_RANGES, BIGINT_FORMAT_RANGES, highSurrogate, installing, broke = !1, breaker, CONSTANT_CATCH = "~constantCatch";
var init_util = __esm(() => {
  init_core();
  captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {};
  allowsEval = /* @__PURE__ */ cached(() => {
    if (globalConfig.jitless)
      return !1;
    if (typeof navigator < "u" && navigator?.userAgent?.includes("Cloudflare"))
      return !1;
    try {
      return new Function(""), !0;
    } catch (_) {
      return !1;
    }
  });
  propertyKeyTypes = /* @__PURE__ */ new Set(["string", "number", "symbol"]);
  NUMBER_FORMAT_RANGES = /* @__PURE__ */ (() => ({
    safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
    int32: [-2147483648, 2147483647],
    uint32: [0, 4294967295],
    float32: [-340282346638528860000000000000000000000, 340282346638528860000000000000000000000],
    float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
  }))(), BIGINT_FORMAT_RANGES = {
    int64: [/* @__PURE__ */ BigInt("-9223372036854775808"), /* @__PURE__ */ BigInt("9223372036854775807")],
    uint64: [/* @__PURE__ */ BigInt(0), /* @__PURE__ */ BigInt("18446744073709551615")]
  };
  highSurrogate = /[\uD800-\uDBFF]/;
  breaker = {
    configurable: !0,
    get() {
      broke = !0;
      return;
    }
  };
});

// node_modules/zod/v4/core/core.js
function newError(Definition) {
  let E = _E;
  if (E) {
    let saved = E.stackTraceLimit;
    if (typeof saved === "number") {
      try {
        E.stackTraceLimit = 0;
      } catch {
        return _E = null, new Definition;
      }
      try {
        return new Definition;
      } finally {
        E.stackTraceLimit = saved;
      }
    }
  }
  return new Definition;
}
function $constructor(name, initializer, proto, params) {
  let zodProto = {};
  function Internals(def) {
    this.def = def, this.constr = _, this.traits = /* @__PURE__ */ new Set;
  }
  Internals.prototype = zodProto;
  let protoMembers = proto, initialized = protoMembers && /* @__PURE__ */ new WeakSet;
  function init(inst, def) {
    if (!inst._zod) {
      _zodDesc.value = new Internals(def);
      try {
        Object.defineProperty(inst, "_zod", _zodDesc);
      } finally {
        _zodDesc.value = void 0;
      }
    } else if (inst._zod.traits.has(name))
      return;
    if (inst._zod.traits.add(name), initializer(inst, def), initialized) {
      let own = Object.getPrototypeOf(inst), ctorProto = inst._zod.constr.prototype, up = own;
      while (up && up !== ctorProto)
        up = Object.getPrototypeOf(up);
      let target = up ?? own;
      if (!initialized.has(target))
        initialized.add(target), members(target, protoMembers);
    }
    let proto = _.prototype;
    for (let k in proto) {
      if (!Object.prototype.hasOwnProperty.call(proto, k))
        continue;
      if (!(k in inst))
        inst[k] = proto[k].bind(inst);
    }
  }
  let Parent = params?.Parent ?? Object;

  class Definition extends Parent {
  }
  Object.defineProperty(Definition, "name", { value: name });
  function _(def) {
    let inst = params?.Parent ? newError(Definition) : this;
    init(inst, def);
    let deferred = inst._zod.deferred;
    if (deferred) {
      for (let fn of deferred)
        fn();
      inst._zod.deferred = void 0;
    }
    let pp = globalThis.__zod_globalConfig?.postProcessor;
    if (pp)
      pp(inst);
    return inst;
  }
  return Object.defineProperty(_, "init", { value: init }), Object.defineProperty(_, Symbol.hasInstance, {
    value: (inst) => {
      if (params?.Parent && inst instanceof params.Parent)
        return !0;
      return inst?._zod?.traits?.has(name);
    }
  }), Object.defineProperty(_, "name", { value: name }), _;
}
function config(newConfig) {
  if (newConfig)
    Object.assign(globalConfig, newConfig);
  return globalConfig;
}
var _a, _zodDesc, _E, $ZodAsyncError, $ZodEncodeError, globalConfig;
var init_core = __esm(() => {
  init_util();
  _zodDesc = { value: void 0, enumerable: !1 }, _E = "captureStackTrace" in Error ? Error : null;
  $ZodAsyncError = class $ZodAsyncError extends Error {
    constructor() {
      super("Encountered Promise during synchronous parse. Use .parseAsync() instead.");
    }
  };
  $ZodEncodeError = class $ZodEncodeError extends Error {
    constructor(name) {
      super(`Encountered unidirectional transform during encode: ${name}`);
      this.name = "ZodEncodeError";
    }
  };
  (_a = globalThis).__zod_globalConfig ?? (_a.__zod_globalConfig = {});
  globalConfig = globalThis.__zod_globalConfig;
});

// node_modules/zod/v4/core/errors.js
function _getMessage() {
  let internals = this._zod;
  return internals.message ?? (internals.message = JSON.stringify(internals.def, jsonStringifyReplacer, 2)), internals.message;
}
function _setMessage(value) {
  this._zod.message = value;
}
function node(obj, key, make) {
  if (!Object.prototype.hasOwnProperty.call(obj, key))
    if (key === "__proto__")
      Object.defineProperty(obj, key, { value: make(), writable: !0, enumerable: !0, configurable: !0 });
    else
      obj[key] = make();
  return obj[key];
}
function flattenError(error, mapper = (issue) => issue.message) {
  let fieldErrors = {}, formErrors = [];
  for (let sub of error.issues)
    if (sub.path.length > 0)
      node(fieldErrors, sub.path[0], () => []).push(mapper(sub));
    else
      formErrors.push(mapper(sub));
  return { formErrors, fieldErrors };
}
function formatError(error, mapper = (issue) => issue.message) {
  let fieldErrors = { _errors: [] }, processError = (error, path = []) => {
    for (let issue of error.issues)
      if (issue.code === "invalid_union" && issue.errors.length)
        issue.errors.map((issues) => processError({ issues }, [...path, ...issue.path]));
      else if (issue.code === "invalid_key")
        processError({ issues: issue.issues }, [...path, ...issue.path]);
      else if (issue.code === "invalid_element")
        processError({ issues: issue.issues }, [...path, ...issue.path]);
      else {
        let fullpath = [...path, ...issue.path];
        if (fullpath.length === 0)
          fieldErrors._errors.push(mapper(issue));
        else {
          let curr = fieldErrors, i = 0;
          while (i < fullpath.length) {
            let el = fullpath[i], terminal = i === fullpath.length - 1;
            if (el === "_errors") {
              if (terminal)
                curr._errors.push(mapper(issue));
              i++;
              continue;
            }
            if (!Object.prototype.hasOwnProperty.call(curr, el))
              Object.defineProperty(curr, el, {
                value: { _errors: [] },
                enumerable: !0,
                writable: !0,
                configurable: !0
              });
            let node = curr[el];
            if (terminal)
              node._errors.push(mapper(issue));
            curr = node, i++;
          }
        }
      }
  };
  return processError(error), fieldErrors;
}
var _messageDesc, _issuesDesc, _installedToString, initializer = (inst, def) => {
  inst.name = "$ZodError", _issuesDesc.value = def, Object.defineProperty(inst, "issues", _issuesDesc), _issuesDesc.value = void 0, Object.defineProperty(inst, "message", _messageDesc);
  let proto = Object.getPrototypeOf(inst);
  if (!_installedToString.has(proto))
    _installedToString.add(proto), Object.defineProperty(proto, "toString", {
      configurable: !0,
      enumerable: !1,
      get() {
        let value = () => this.message;
        return Object.defineProperty(this, "toString", { value, configurable: !0, writable: !0 }), value;
      },
      set(value) {
        Object.defineProperty(this, "toString", { value, configurable: !0, writable: !0 });
      }
    });
}, $ZodError, $ZodRealError;
var init_errors = __esm(() => {
  init_core();
  init_util();
  _messageDesc = {
    get: _getMessage,
    set: _setMessage,
    enumerable: !0,
    configurable: !0
  }, _issuesDesc = { value: void 0, enumerable: !1 }, _installedToString = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]), $ZodError = $constructor("$ZodError", initializer), $ZodRealError = $constructor("$ZodError", initializer, void 0, {
    Parent: Error
  });
});

// node_modules/zod/v4/core/parse.js
function finalizeParams(callee, params) {
  return { callee: params?.callee ?? callee, Err: params?.Err };
}
function failure(Err, issues, ctx) {
  let error;
  return {
    success: !1,
    get error() {
      if (!error)
        error = new Err(issues.map((iss) => finalizeIssue(iss, ctx, config()))), issues = void 0, ctx = void 0;
      return error;
    },
    set error(e) {
      error = e, issues = void 0, ctx = void 0;
    }
  };
}
function validateFallback(schema, value, _ctx) {
  let ctx = _ctx ? { ..._ctx, async: !1, abortEarly: !0 } : { async: !1, abortEarly: !0 }, fallbackRun = schema._zod.bag.fallbackRun, result;
  if (fallbackRun)
    ctx[COMPILE_FALLBACK] = !0, result = fallbackRun({ value, issues: [] }, ctx);
  else
    result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    throw new $ZodAsyncError;
  return result.issues.length === 0;
}
var _parse = (_Err) => {
  let fn = (schema, value, _ctx, _params) => {
    let ctx = _ctx ? { ..._ctx, async: !1 } : { async: !1 }, result = schema._zod.run({ value, issues: [] }, ctx);
    if (result instanceof Promise)
      throw new $ZodAsyncError;
    if (result.issues.length) {
      let e = new (_params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
      throw captureStackTrace(e, _params?.callee ?? fn), e;
    }
    return result.value;
  };
  return fn;
}, parse2, _parseAsync = (_Err) => {
  let fn = async (schema, value, _ctx, params) => {
    let ctx = _ctx ? { ..._ctx, async: !0 } : { async: !0 }, result = schema._zod.run({ value, issues: [] }, ctx);
    if (result instanceof Promise)
      result = await result;
    if (result.issues.length) {
      let e = new (params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
      throw captureStackTrace(e, params?.callee ?? fn), e;
    }
    return result.value;
  };
  return fn;
}, parseAsync, _safeParse = (_Err) => (schema, value, _ctx) => {
  let ctx = _ctx ? { ..._ctx, async: !1 } : { async: !1 }, result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    throw new $ZodAsyncError;
  return result.issues.length ? failure(_Err, result.issues, ctx) : { success: !0, data: result.value };
}, safeParse, _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
  let ctx = _ctx ? { ..._ctx, async: !0 } : { async: !0 }, result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  return result.issues.length ? failure(_Err, result.issues, ctx) : { success: !0, data: result.value };
}, safeParseAsync, COMPILE_INVALID, COMPILE_FALLBACK, validate = (schema, value, _ctx) => {
  let validator = schema._zod.bag.validator;
  if (validator !== void 0) {
    if (validator(value) !== COMPILE_INVALID)
      return !0;
    if (validator.definite === !0 && _ctx === void 0)
      return !1;
  }
  return validateFallback(schema, value, _ctx);
}, validateAsync = async (schema, value, _ctx) => {
  let ctx = _ctx ? { ..._ctx, async: !0, abortEarly: !0 } : { async: !0, abortEarly: !0 }, result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  return result.issues.length === 0;
}, _encode = (_Err) => {
  let parse = _parse(_Err), fn = (schema, value, _ctx, _params) => {
    let ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
    return parse(schema, value, ctx, finalizeParams(fn, _params));
  };
  return fn;
}, _decode = (_Err) => {
  let parse = _parse(_Err), fn = (schema, value, _ctx, _params) => parse(schema, value, _ctx, finalizeParams(fn, _params));
  return fn;
}, _encodeAsync = (_Err) => {
  let parseAsync = _parseAsync(_Err), fn = async (schema, value, _ctx, _params) => {
    let ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
    return await parseAsync(schema, value, ctx, finalizeParams(fn, _params));
  };
  return fn;
}, _decodeAsync = (_Err) => {
  let parseAsync = _parseAsync(_Err), fn = async (schema, value, _ctx, _params) => await parseAsync(schema, value, _ctx, finalizeParams(fn, _params));
  return fn;
}, _safeEncode = (_Err) => (schema, value, _ctx) => {
  let ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _safeParse(_Err)(schema, value, ctx);
}, _safeDecode = (_Err) => (schema, value, _ctx) => _safeParse(_Err)(schema, value, _ctx), _safeEncodeAsync = (_Err) => async (schema, value, _ctx) => {
  let ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _safeParseAsync(_Err)(schema, value, ctx);
}, _safeDecodeAsync = (_Err) => async (schema, value, _ctx) => _safeParseAsync(_Err)(schema, value, _ctx);
var init_parse = __esm(() => {
  init_core();
  init_errors();
  init_util();
  parse2 = /* @__PURE__ */ _parse($ZodRealError), parseAsync = /* @__PURE__ */ _parseAsync($ZodRealError), safeParse = /* @__PURE__ */ _safeParse($ZodRealError);
  safeParseAsync = /* @__PURE__ */ _safeParseAsync($ZodRealError), COMPILE_INVALID = /* @__PURE__ */ Symbol.for("zod.compile.invalid"), COMPILE_FALLBACK = /* @__PURE__ */ Symbol.for("zod.compile.fallback");
});

// node_modules/zod/v4/core/regexes.js
function nanoidOfLength(length) {
  return new RegExp(`^[a-zA-Z0-9_-]{${length}}$`);
}
function emoji() {
  return new RegExp(_emoji, "u");
}
function anchor(source) {
  return new RegExp(`^${source}$`);
}
function timeSource(args) {
  return typeof args.precision === "number" ? args.precision === -1 ? "(?:[01]\\d|2[0-3]):[0-5]\\d" : args.precision === 0 ? "(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d" : `(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d\\.\\d{${args.precision}}` : args.seconds ? "(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(?:\\.\\d+)?" : "(?:[01]\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d(?:\\.\\d+)?)?";
}
function time(args) {
  return new RegExp(`^${timeSource(args)}$`);
}
function datetime(args) {
  let opts = ["Z"];
  if (args.offset)
    opts.push("([+-](?:[01]\\d|2[0-3]):[0-5]\\d)");
  let qualified = `${timeSource({ precision: args.precision, seconds: !0 })}(?:${opts.join("|")})`, timeRegex = args.local ? `${qualified}|${timeSource({ precision: args.precision })}` : qualified;
  return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
}
var cuid, cuid2, ulid, xid, ksuid, nanoid, duration, guid, uuid = (version) => {
  if (!version)
    return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
  return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
}, email, _emoji = "^(?=[\\s\\S]*[\\p{Extended_Pictographic}\\p{Regional_Indicator}\\u20E3])[\\p{Extended_Pictographic}\\p{Emoji_Component}]+$", ipv4, ipv6, cidrv4, cidrv6, base64, base64url, httpProtocol, e164, dateSource = "(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))", date, anyString, integer, number, boolean, _null, lowercase, uppercase;
var init_regexes = __esm(() => {
  cuid = /^[cC][0-9a-z]{6,}$/, cuid2 = /^[0-9a-z]+$/, ulid = /^[0-7][0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{25}$/, xid = /^[0-9a-vA-V]{20}$/, ksuid = /^[A-Za-z0-9]{27}$/, nanoid = /^[a-zA-Z0-9_-]{21}$/;
  duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/, guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/, email = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
  ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/, ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/, cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/, cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/, base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/, base64url = /^(?:[A-Za-z0-9_-]{4})*(?:[A-Za-z0-9_-]{2,3})?$/, httpProtocol = /^https?$/, e164 = /^\+[1-9]\d{6,14}$/;
  date = /* @__PURE__ */ anchor(dateSource);
  anyString = /^[\s\S]{0,}$/, integer = /^-?\d+$/, number = /^-?\d+(?:\.\d+)?$/, boolean = /^(?:true|false)$/i, _null = /^null$/i, lowercase = /^[^A-Z]*$/, uppercase = /^[^a-z]*$/;
});

// node_modules/zod/v4/core/checks.js
var $ZodCheck, _whenHasLength = (payload) => {
  let val = payload.value;
  return !nullish(val) && val.length !== void 0;
}, numericOriginMap, $ZodCheckLessThan, $ZodCheckGreaterThan, $ZodCheckMultipleOf, $ZodCheckNumberFormat, $ZodCheckMaxLength, $ZodCheckMinLength, $ZodCheckLengthEquals, $ZodCheckStringFormat, $ZodCheckRegex, $ZodCheckLowerCase, $ZodCheckUpperCase, $ZodCheckIncludes, $ZodCheckStartsWith, $ZodCheckEndsWith, $ZodCheckOverwrite;
var init_checks = __esm(() => {
  init_core();
  init_regexes();
  init_util();
  $ZodCheck = /* @__PURE__ */ $constructor("$ZodCheck", (inst, def) => {
    var _a;
    inst._zod ?? (inst._zod = {}), inst._zod.def = def, (_a = inst._zod).onattach ?? (_a.onattach = []);
  }), numericOriginMap = {
    number: "number",
    bigint: "bigint",
    object: "date"
  }, $ZodCheckLessThan = /* @__PURE__ */ $constructor("$ZodCheckLessThan", (inst, def) => {
    $ZodCheck.init(inst, def);
    let origin = numericOriginMap[typeof def.value];
    inst._zod.check = (payload) => {
      if (def.inclusive ? payload.value <= def.value : payload.value < def.value)
        return;
      payload.issues.push({
        origin: numericOriginMap[typeof payload.value] ?? origin,
        code: "too_big",
        maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
        input: payload.value,
        inclusive: def.inclusive,
        inst,
        continue: !def.abort
      });
    };
  }), $ZodCheckGreaterThan = /* @__PURE__ */ $constructor("$ZodCheckGreaterThan", (inst, def) => {
    $ZodCheck.init(inst, def);
    let origin = numericOriginMap[typeof def.value];
    inst._zod.check = (payload) => {
      if (def.inclusive ? payload.value >= def.value : payload.value > def.value)
        return;
      payload.issues.push({
        origin: numericOriginMap[typeof payload.value] ?? origin,
        code: "too_small",
        minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
        input: payload.value,
        inclusive: def.inclusive,
        inst,
        continue: !def.abort
      });
    };
  }), $ZodCheckMultipleOf = /* @__PURE__ */ $constructor("$ZodCheckMultipleOf", (inst, def) => {
    $ZodCheck.init(inst, def), inst._zod.check = (payload) => {
      if (typeof payload.value !== typeof def.value)
        throw Error("Cannot mix number and bigint in multiple_of check.");
      if (typeof payload.value === "bigint" ? def.value !== BigInt(0) && payload.value % def.value === BigInt(0) : floatSafeRemainder2(payload.value, def.value) === 0)
        return;
      payload.issues.push({
        origin: typeof payload.value,
        code: "not_multiple_of",
        divisor: def.value,
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  }), $ZodCheckNumberFormat = /* @__PURE__ */ $constructor("$ZodCheckNumberFormat", (inst, def) => {
    $ZodCheck.init(inst, def), def.format = def.format || "float64";
    let isInt = def.format?.includes("int"), origin = isInt ? "int" : "number", [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
    inst._zod.check = (payload) => {
      let input = payload.value;
      if (isInt) {
        if (!Number.isInteger(input)) {
          payload.issues.push({
            expected: origin,
            format: def.format,
            code: "invalid_type",
            continue: !1,
            input,
            inst
          });
          return;
        }
        if (!Number.isSafeInteger(input)) {
          if (input > 0)
            payload.issues.push({
              input,
              code: "too_big",
              maximum: Number.MAX_SAFE_INTEGER,
              note: "Integers must be within the safe integer range.",
              inst,
              origin,
              inclusive: !0,
              continue: !def.abort
            });
          else
            payload.issues.push({
              input,
              code: "too_small",
              minimum: Number.MIN_SAFE_INTEGER,
              note: "Integers must be within the safe integer range.",
              inst,
              origin,
              inclusive: !0,
              continue: !def.abort
            });
          return;
        }
      }
      if (input < minimum)
        payload.issues.push({
          origin: "number",
          input,
          code: "too_small",
          minimum,
          inclusive: !0,
          inst,
          continue: !def.abort
        });
      if (input > maximum)
        payload.issues.push({
          origin: "number",
          input,
          code: "too_big",
          maximum,
          inclusive: !0,
          inst,
          continue: !def.abort
        });
    };
  }), $ZodCheckMaxLength = /* @__PURE__ */ $constructor("$ZodCheckMaxLength", (inst, def) => {
    var _a;
    $ZodCheck.init(inst, def), (_a = inst._zod.def).when ?? (_a.when = _whenHasLength), inst._zod.check = (payload) => {
      let input = payload.value, units = input.length;
      if ((typeof input === "string" && units > def.maximum ? codePointLength(input) : units) <= def.maximum)
        return;
      let origin = getLengthableOrigin(input);
      payload.issues.push({
        origin,
        code: "too_big",
        maximum: def.maximum,
        inclusive: !0,
        input,
        inst,
        continue: !def.abort
      });
    };
  }), $ZodCheckMinLength = /* @__PURE__ */ $constructor("$ZodCheckMinLength", (inst, def) => {
    var _a;
    $ZodCheck.init(inst, def), (_a = inst._zod.def).when ?? (_a.when = _whenHasLength), inst._zod.check = (payload) => {
      let input = payload.value, units = input.length;
      if ((typeof input === "string" && units >= def.minimum && units < def.minimum * 2 ? codePointLength(input) : units) >= def.minimum)
        return;
      let origin = getLengthableOrigin(input);
      payload.issues.push({
        origin,
        code: "too_small",
        minimum: def.minimum,
        inclusive: !0,
        input,
        inst,
        continue: !def.abort
      });
    };
  }), $ZodCheckLengthEquals = /* @__PURE__ */ $constructor("$ZodCheckLengthEquals", (inst, def) => {
    var _a;
    $ZodCheck.init(inst, def), (_a = inst._zod.def).when ?? (_a.when = _whenHasLength), inst._zod.check = (payload) => {
      let input = payload.value, units = input.length, length = typeof input === "string" && units >= def.length && units <= def.length * 2 ? codePointLength(input) : units;
      if (length === def.length)
        return;
      let origin = getLengthableOrigin(input), tooBig = length > def.length;
      payload.issues.push({
        origin,
        ...tooBig ? { code: "too_big", maximum: def.length } : { code: "too_small", minimum: def.length },
        inclusive: !0,
        exact: !0,
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  }), $ZodCheckStringFormat = /* @__PURE__ */ $constructor("$ZodCheckStringFormat", (inst, def) => {
    var _a, _b;
    if ($ZodCheck.init(inst, def), def.pattern)
      (_a = inst._zod).check ?? (_a.check = (payload) => {
        if (def.pattern.lastIndex = 0, def.pattern.test(payload.value))
          return;
        payload.issues.push({
          origin: "string",
          code: "invalid_format",
          format: def.format,
          input: payload.value,
          ...def.pattern ? { pattern: def.pattern.toString() } : {},
          inst,
          continue: !def.abort
        });
      });
    else
      (_b = inst._zod).check ?? (_b.check = () => {});
  }), $ZodCheckRegex = /* @__PURE__ */ $constructor("$ZodCheckRegex", (inst, def) => {
    $ZodCheckStringFormat.init(inst, def), inst._zod.check = (payload) => {
      if (def.pattern.lastIndex = 0, def.pattern.test(payload.value))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: "regex",
        input: payload.value,
        pattern: def.pattern.toString(),
        inst,
        continue: !def.abort
      });
    };
  }), $ZodCheckLowerCase = /* @__PURE__ */ $constructor("$ZodCheckLowerCase", (inst, def) => {
    def.pattern ?? (def.pattern = lowercase), $ZodCheckStringFormat.init(inst, def);
  }), $ZodCheckUpperCase = /* @__PURE__ */ $constructor("$ZodCheckUpperCase", (inst, def) => {
    def.pattern ?? (def.pattern = uppercase), $ZodCheckStringFormat.init(inst, def);
  }), $ZodCheckIncludes = /* @__PURE__ */ $constructor("$ZodCheckIncludes", (inst, def) => {
    $ZodCheck.init(inst, def);
    let escapedRegex = escapeRegex(def.includes), pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position},}${escapedRegex}` : escapedRegex);
    def.pattern = pattern, inst._zod.check = (payload) => {
      if (payload.value.includes(def.includes, def.position))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: "includes",
        includes: def.includes,
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  }), $ZodCheckStartsWith = /* @__PURE__ */ $constructor("$ZodCheckStartsWith", (inst, def) => {
    $ZodCheck.init(inst, def);
    let pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
    def.pattern ?? (def.pattern = pattern), inst._zod.check = (payload) => {
      if (payload.value.startsWith(def.prefix))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: "starts_with",
        prefix: def.prefix,
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  }), $ZodCheckEndsWith = /* @__PURE__ */ $constructor("$ZodCheckEndsWith", (inst, def) => {
    $ZodCheck.init(inst, def);
    let pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
    def.pattern ?? (def.pattern = pattern), inst._zod.check = (payload) => {
      if (payload.value.endsWith(def.suffix))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: "ends_with",
        suffix: def.suffix,
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  }), $ZodCheckOverwrite = /* @__PURE__ */ $constructor("$ZodCheckOverwrite", (inst, def) => {
    $ZodCheck.init(inst, def), inst._zod.check = (payload) => {
      payload.value = def.tx(payload.value);
    };
  });
});

// node_modules/zod/v4/core/doc.js
class Doc {
  constructor(args = [], closed = {}) {
    this.content = [], this.indent = 0, this.args = args, this.closed = closed;
  }
  indented(fn) {
    this.indent += 1;
    try {
      fn(this);
    } finally {
      this.indent -= 1;
    }
  }
  write(arg) {
    if (typeof arg === "function") {
      arg(this, { execution: "sync" }), arg(this, { execution: "async" });
      return;
    }
    let lines = arg.split(`
`).filter((x) => x), minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length)), dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
    for (let line of dedented)
      this.content.push(line);
  }
  compile() {
    let F = Function, content = this?.content ?? [""];
    return new F(...Object.keys(this.closed), `return function (${this.args.join(", ")}) {
${content.join(`
`)}
};`)(...Object.values(this.closed));
  }
}

// node_modules/zod/v4/core/versions.js
var version;
var init_versions = __esm(() => {
  version = {
    major: 4,
    minor: 6,
    patch: 7
  };
});

// node_modules/zod/v4/core/schemas.js
async function validateAsync2(inst, value) {
  let ctx = { async: !0 };
  return toStandardResult(await inst._zod.run({ value, issues: [] }, ctx), ctx);
}
function standardProps(inst) {
  return {
    validate: (value) => {
      let ctx = { async: !1 };
      try {
        let r = inst._zod.run({ value, issues: [] }, ctx);
        if (!(r instanceof Promise))
          return toStandardResult(r, ctx);
      } catch (_) {}
      return validateAsync2(inst, value);
    },
    vendor: "zod",
    version: 1
  };
}
function canParseURL(input) {
  try {
    if (typeof URL < "u" && typeof URL.canParse === "function")
      return URL.canParse(input);
    return new URL(input), !0;
  } catch {
    return !1;
  }
}
function validateURL(trimmed, def) {
  if (!("normalize" in def) && !("hostname" in def) && !("protocol" in def))
    return canParseURL(trimmed) || URL_UNPARSEABLE;
  return parseURLObject(trimmed, def);
}
function parseURLObject(trimmed, def) {
  if (!def.normalize && def.protocol?.source === httpProtocol.source && !/^https?:\/\//i.test(trimmed))
    return URL_BAD_FORMAT;
  try {
    if (typeof URL < "u") {
      let URLStatic = URL;
      if (typeof URLStatic.parse === "function")
        return URLStatic.parse(trimmed) ?? URL_UNPARSEABLE;
    }
    return new URL(trimmed);
  } catch {
    return URL_UNPARSEABLE;
  }
}
function stripTabAndNewline(value) {
  return value.replace(asciiTabOrNewline, "");
}
function urlHostnameOk(url, hostname) {
  return hostname.lastIndex = 0, hostname.test(url.hostname);
}
function urlProtocolOk(url, protocol) {
  return protocol.lastIndex = 0, protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol);
}
function isValidIPv6(value) {
  if (!ipv6Alphabet.test(value))
    return !1;
  return canParseURL(`http://[${value}]`);
}
function isValidCIDRv6(value) {
  let parts = value.split("/");
  if (parts.length !== 2)
    return !1;
  let [address, prefix] = parts;
  if (!prefix)
    return !1;
  let prefixNum = Number(prefix);
  if (`${prefixNum}` !== prefix)
    return !1;
  if (prefixNum < 0 || prefixNum > 128)
    return !1;
  return isValidIPv6(address);
}
function isValidBase64(data) {
  if (data === "")
    return !0;
  if (/\s/.test(data))
    return !1;
  if (data.length % 4 !== 0)
    return !1;
  try {
    return atob(data), !0;
  } catch {
    return !1;
  }
}
function isValidBase64URL(data) {
  if (!base64urlCharset.test(data))
    return !1;
  let base64 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/"), padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  return isValidBase64(padded);
}
function isValidJWT2(token, algorithm = null) {
  try {
    let tokensParts = token.split(".");
    if (tokensParts.length !== 3)
      return !1;
    let [header] = tokensParts;
    if (!header)
      return !1;
    let parsedHeader = JSON.parse(atob(header));
    if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT")
      return !1;
    if (!parsedHeader.alg)
      return !1;
    if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm))
      return !1;
    return !0;
  } catch {
    return !1;
  }
}
function capSize(inst, size) {
  let caps = sizeCaps(inst._zod.def.checks);
  if (!caps.length)
    return;
  let cap = Math.min(...caps.map((c) => c[0])), parse = inst._zod.parse;
  inst._zod.parse = (payload, ctx) => {
    let n = size(payload.value);
    if (n > cap && !ctx?.skipChecks && ctx?.direction !== "backward") {
      for (let [max, ch] of sizeCaps(inst._zod.def.checks))
        if (n > max && ch._zod.def.when(payload)) {
          let start = payload.issues.length;
          return ch._zod.check(payload), payload.issues[start].continue = !1, attachSchema(payload.issues, start, inst), payload;
        }
    }
    return parse(payload, ctx);
  };
}
function handleArrayResult(result, final, index) {
  if (result.issues.length)
    final.issues.push(...prefixIssues(index, result.issues));
  final.value[index] = result.value;
}
function handlePropertyResult(result, final, key, input, optin, optout) {
  let isPresent = key in input, isOptionalOut = optout === "optional";
  if (!isPresent && isOptionalOut && optin === "optional")
    return;
  if (result.issues.length) {
    if (optin !== void 0 && isOptionalOut && !isPresent)
      return;
    final.issues.push(...prefixIssues(key, result.issues));
  }
  if (!isPresent && optin === void 0) {
    if (!result.issues.length)
      final.issues.push({
        code: "invalid_type",
        expected: "nonoptional",
        input: void 0,
        path: [key]
      });
    return;
  }
  if (result.value === void 0) {
    if (isPresent || optin === "defaulted" && !isOptionalOut)
      final.value[key] = void 0;
  } else
    final.value[key] = result.value;
}
function normalizeDef(def) {
  let keys = Object.keys(def.shape), ownSymbols = Object.getOwnPropertySymbols(def.shape), symbolKeys = ownSymbols.length ? ownSymbols : NO_SYMBOL_KEYS, allKeys = symbolKeys.length ? [...keys, ...symbolKeys] : keys;
  for (let k of allKeys)
    if (!def.shape?.[k]?._zod?.traits?.has("$ZodType"))
      throw Error(`Invalid element at key "${String(k)}": expected a Zod schema`);
  let okeys = optionalKeys(def.shape);
  return {
    ...def,
    allKeys,
    symbolKeys,
    keySet: new Set(keys),
    numKeys: keys.length,
    optionalKeys: new Set(okeys)
  };
}
function handleCatchall(proms, input, payload, ctx, def, inst, abortEarly) {
  let unrecognized = [], keySet = def.keySet, _catchall = def.catchall._zod, t = _catchall.def.type, { optin, optout } = _catchall, seen = 0;
  for (let key in input) {
    if (abortEarly && payload.issues.length !== seen) {
      if (aborted(payload, seen))
        break;
      seen = payload.issues.length;
    }
    if (keySet.has(key))
      continue;
    if (key === "__proto__") {
      if (t === "never")
        unrecognized.push(key);
      continue;
    }
    if (t === "never") {
      unrecognized.push(key);
      continue;
    }
    let r = _catchall.run({ value: input[key], issues: [] }, ctx);
    if (r instanceof Promise)
      proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
    else
      handlePropertyResult(r, payload, key, input, optin, optout);
  }
  if (unrecognized.length)
    payload.issues.push({
      code: "unrecognized_keys",
      keys: unrecognized,
      input,
      inst,
      continue: !0
    });
  if (!proms.length)
    return payload;
  return Promise.all(proms).then(() => payload);
}
function handleUnionResults(results, final, inst, ctx) {
  for (let result of results)
    if (result.issues.length === 0)
      return final.value = result.value, final;
  let nonaborted = results.filter((r) => !aborted(r));
  if (nonaborted.length === 1)
    return final.value = nonaborted[0].value, nonaborted[0];
  return final.issues.push({
    code: "invalid_union",
    input: final.value,
    inst,
    errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  }), final;
}
function discriminatorMap(def) {
  let map = /* @__PURE__ */ new Map;
  for (let option of def.options) {
    let values = option._zod.propValues?.[def.discriminator];
    if (!values || values.size === 0)
      throw Error(`Invalid discriminated union option at index "${def.options.indexOf(option)}"`);
    for (let value of values)
      if (map.has(value)) {
        if (value !== void 0)
          throw Error(`Duplicate discriminator value "${String(value)}"`);
        map.set(value, null);
      } else
        map.set(value, option);
  }
  return map;
}
function mergeValues2(a, b) {
  if (a === b)
    return { valid: !0, data: a };
  if (a instanceof Date && b instanceof Date && +a === +b)
    return { valid: !0, data: a };
  if (isPlainObject(a) && isPlainObject(b)) {
    let bKeys = Object.keys(b), sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1), newObj = { ...a, ...b };
    if (Object.prototype.hasOwnProperty.call(newObj, "__proto__"))
      delete newObj.__proto__;
    for (let key of sharedKeys) {
      if (key === "__proto__")
        continue;
      let sharedValue = mergeValues2(a[key], b[key]);
      if (!sharedValue.valid)
        return {
          valid: !1,
          mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
        };
      newObj[key] = sharedValue.data;
    }
    return { valid: !0, data: newObj };
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length)
      return { valid: !1, mergeErrorPath: [] };
    let newArray = [];
    for (let index = 0;index < a.length; index++) {
      let itemA = a[index], itemB = b[index], sharedValue = mergeValues2(itemA, itemB);
      if (!sharedValue.valid)
        return {
          valid: !1,
          mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
        };
      newArray.push(sharedValue.data);
    }
    return { valid: !0, data: newArray };
  }
  return { valid: !1, mergeErrorPath: [] };
}
function handleIntersectionResults(result, left, right) {
  let unrecKeys = /* @__PURE__ */ new Map, unrecIssue, keyIssues = /* @__PURE__ */ new Map, collect = (iss, side) => {
    let keys;
    if (iss.code === "unrecognized_keys" && !iss.path?.length)
      unrecIssue ?? (unrecIssue = iss), keys = iss.keys;
    else if (iss.code === "invalid_key" && iss.origin === "record" && iss.path?.length === 1) {
      let k = String(iss.path[0]);
      if (!keyIssues.has(k))
        keyIssues.set(k, iss);
      keys = [k];
    } else
      return !1;
    for (let k of keys) {
      if (!unrecKeys.has(k))
        unrecKeys.set(k, {});
      unrecKeys.get(k)[side] = !0;
    }
    return !0;
  };
  for (let iss of left.issues)
    if (!collect(iss, "l"))
      result.issues.push(iss);
  for (let iss of right.issues)
    if (!collect(iss, "r"))
      result.issues.push(iss);
  let bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
  if (bothKeys.length) {
    let aggregated = unrecIssue ? bothKeys.filter((k) => unrecIssue.keys.includes(k)) : [];
    if (aggregated.length)
      result.issues.push({ ...unrecIssue, keys: aggregated });
    for (let k of bothKeys)
      if (!aggregated.includes(k) && keyIssues.has(k))
        result.issues.push(keyIssues.get(k));
  }
  let merged = mergeValues2(left.value, right.value);
  if (!merged.valid) {
    if (aborted(result))
      return result;
    throw Error(`Unmergable intersection. Error path: ${JSON.stringify(merged.mergeErrorPath)}`);
  }
  return result.value = merged.data, result;
}
function handleOptionalResult(payload, result) {
  return payload.value = result.issues.length ? void 0 : result.value, payload;
}
function handleDefaultResult(payload, def) {
  if (payload.value === void 0)
    payload.value = def.defaultValue;
  return payload;
}
function handleNonOptionalResult(payload, inst) {
  if (!payload.issues.length && payload.value === void 0)
    payload.issues.push({
      code: "invalid_type",
      expected: "nonoptional",
      input: payload.value,
      inst
    });
  return payload;
}
function handleCatchResult(payload, result, def, ctx) {
  if (!result.issues.length) {
    if (payload.value = result.value, result.memo)
      payload.memo = !0;
    return payload;
  }
  return payload.value = def.catchValue({
    ...result,
    value: payload.value,
    error: {
      issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
    },
    input: payload.value
  }), payload;
}
function handlePipeResult(left, next, ctx) {
  if (left.issues.some((iss) => iss.code !== "unrecognized_keys"))
    return left.aborted = !0, left;
  return next._zod.run({ value: left.value, issues: left.issues }, ctx);
}
function handleReadonlyResult(payload) {
  if (!payload.memo)
    payload.value = Object.freeze(payload.value);
  return payload;
}
function handleRefineResult(result, payload, input, inst) {
  if (!result) {
    let _iss = {
      code: "custom",
      input,
      inst,
      path: [...inst._zod.def.path ?? []],
      continue: !inst._zod.def.abort
    };
    if (inst._zod.def.params)
      _iss.params = inst._zod.def.params;
    payload.issues.push(issue(_iss));
  }
}
var $ZodType, toStandardResult = (r, ctx) => r.issues.length ? { issues: r.issues.map((iss) => finalizeIssue(iss, ctx, config())) } : { value: r.value }, $ZodString, $ZodStringFormat, $ZodGUID, $ZodUUID, $ZodEmail, URL_BAD_FORMAT = 1, URL_UNPARSEABLE = 2, asciiTabOrNewline, $ZodURL, $ZodEmoji, $ZodNanoID, $ZodCUID, $ZodCUID2, $ZodULID, $ZodXID, $ZodKSUID, $ZodISODateTime, $ZodISODate, $ZodISOTime, $ZodISODuration, $ZodIPv4, ipv6Alphabet, $ZodIPv6, $ZodCIDRv4, $ZodCIDRv6, base64Charset, $ZodBase64, base64urlCharset, $ZodBase64URL, $ZodE164, $ZodJWT, $ZodNumber, $ZodNumberFormat, $ZodBoolean, $ZodNull, $ZodAny, $ZodUnknown, $ZodNever, arraySize = (input) => Array.isArray(input) ? input.length : -1, $ZodArray, NO_SYMBOL_KEYS, $ZodObject, $ZodObjectJIT, $ZodUnion, $ZodDiscriminatedUnion, $ZodIntersection, $ZodRecord, $ZodEnum, $ZodLiteral, $ZodTransform, $ZodOptional, $ZodExactOptional, $ZodNullable, $ZodDefault, $ZodPrefault, $ZodNonOptional, $ZodCatch, $ZodPipe, $ZodPreprocess, $ZodReadonly, $ZodCustom;
var init_schemas = __esm(() => {
  init_checks();
  init_core();
  init_regexes();
  init_util();
  init_versions();
  init_util();
  $ZodType = /* @__PURE__ */ $constructor("$ZodType", (inst, def) => {
    var _a;
    inst ?? (inst = {}), inst._zod.def = def, inst._zod.bag = inst._zod.bag || {}, inst._zod.version = version;
    let defChecks = inst._zod.def.checks, checks = inst._zod.traits.has("$ZodCheck") ? [inst, ...defChecks ?? []] : defChecks?.length ? [...defChecks] : [];
    for (let ch of checks)
      for (let fn of ch._zod.onattach)
        fn(inst);
    if (checks.length === 0)
      (_a = inst._zod).deferred ?? (_a.deferred = []), inst._zod.deferred?.push(() => {
        inst._zod.run = inst._zod.parse;
      });
    else {
      let runChecks = (payload, checks, ctx) => {
        if (payload.memo)
          return payload;
        let isAborted = aborted(payload), asyncResult;
        for (let ch of checks) {
          if (ch._zod.def.when) {
            if (explicitlyAborted(payload))
              continue;
            if (!ch._zod.def.when(payload))
              continue;
          } else if (isAborted)
            continue;
          let currLen = payload.issues.length, _ = ch._zod.check(payload);
          if (_ instanceof Promise && ctx?.async === !1)
            throw new $ZodAsyncError;
          if (asyncResult || _ instanceof Promise)
            asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
              if (await _, payload.issues.length === currLen)
                return;
              if (attachSchema(payload.issues, currLen, inst), !isAborted)
                isAborted = aborted(payload, currLen);
            });
          else {
            if (payload.issues.length === currLen)
              continue;
            if (attachSchema(payload.issues, currLen, inst), !isAborted)
              isAborted = aborted(payload, currLen);
          }
        }
        if (asyncResult)
          return asyncResult.then(() => payload);
        return payload;
      }, handleCanaryResult = (canary, payload, ctx) => {
        if (aborted(canary))
          return canary.aborted = !0, canary;
        let checkResult = runChecks(payload, checks, ctx);
        if (checkResult instanceof Promise) {
          if (ctx.async === !1)
            throw new $ZodAsyncError;
          return checkResult.then((checkResult) => inst._zod.parse(checkResult, ctx));
        }
        return inst._zod.parse(checkResult, ctx);
      };
      inst._zod.run = (payload, ctx) => {
        if (ctx.skipChecks)
          return inst._zod.parse(payload, ctx);
        if (ctx.direction === "backward") {
          let canary = inst._zod.parse({ value: payload.value, issues: [] }, { ...ctx, skipChecks: !0 });
          if (canary instanceof Promise)
            return canary.then((canary) => handleCanaryResult(canary, payload, ctx));
          return handleCanaryResult(canary, payload, ctx);
        }
        let result = inst._zod.parse(payload, ctx);
        if (result instanceof Promise) {
          if (ctx.async === !1)
            throw new $ZodAsyncError;
          return result.then((result) => runChecks(result, checks, ctx));
        }
        return runChecks(result, checks, ctx);
      };
    }
  }, {
    get "~standard"() {
      return hide(this, "~standard", standardProps(this));
    },
    set "~standard"(value) {
      own(this, "~standard", value);
    }
  });
  $ZodString = /* @__PURE__ */ $constructor("$ZodString", (inst, def) => {
    $ZodType.init(inst, def), inst._zod.pattern = def.pattern ?? anyString, inst._zod.parse = (payload, _) => {
      if (def.coerce)
        try {
          payload.value = String(payload.value);
        } catch (_) {}
      if (typeof payload.value === "string")
        return payload;
      return payload.issues.push({
        expected: "string",
        code: "invalid_type",
        input: payload.value,
        inst
      }), payload;
    };
  }), $ZodStringFormat = /* @__PURE__ */ $constructor("$ZodStringFormat", (inst, def) => {
    $ZodCheckStringFormat.init(inst, def), $ZodString.init(inst, def);
  }), $ZodGUID = /* @__PURE__ */ $constructor("$ZodGUID", (inst, def) => {
    def.pattern ?? (def.pattern = guid), $ZodStringFormat.init(inst, def);
  }), $ZodUUID = /* @__PURE__ */ $constructor("$ZodUUID", (inst, def) => {
    if (def.version) {
      let v = {
        v1: 1,
        v2: 2,
        v3: 3,
        v4: 4,
        v5: 5,
        v6: 6,
        v7: 7,
        v8: 8
      }[def.version];
      if (v === void 0)
        throw Error(`Invalid UUID version: "${def.version}"`);
      def.pattern ?? (def.pattern = uuid(v));
    } else
      def.pattern ?? (def.pattern = uuid());
    $ZodStringFormat.init(inst, def);
  }), $ZodEmail = /* @__PURE__ */ $constructor("$ZodEmail", (inst, def) => {
    def.pattern ?? (def.pattern = email), $ZodStringFormat.init(inst, def);
  });
  asciiTabOrNewline = /[\t\n\r]/g;
  $ZodURL = /* @__PURE__ */ $constructor("$ZodURL", (inst, def) => {
    $ZodStringFormat.init(inst, def), inst._zod.check = (payload) => {
      try {
        let trimmed = payload.value.trim(), url = validateURL(trimmed, def);
        if (url === URL_BAD_FORMAT) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid URL format",
            input: payload.value,
            inst,
            continue: !def.abort
          });
          return;
        }
        if (url === URL_UNPARSEABLE) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            input: payload.value,
            inst,
            continue: !def.abort
          });
          return;
        }
        if (url === !0) {
          payload.value = stripTabAndNewline(trimmed);
          return;
        }
        if (def.hostname && !urlHostnameOk(url, def.hostname))
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid hostname",
            pattern: def.hostname.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        if (def.protocol && !urlProtocolOk(url, def.protocol))
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid protocol",
            pattern: def.protocol.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        payload.value = def.normalize ? url.href : stripTabAndNewline(trimmed);
        return;
      } catch (_) {
        payload.issues.push({
          code: "invalid_format",
          format: "url",
          input: payload.value,
          inst,
          continue: !def.abort
        });
      }
    };
  }), $ZodEmoji = /* @__PURE__ */ $constructor("$ZodEmoji", (inst, def) => {
    def.pattern ?? (def.pattern = emoji()), $ZodStringFormat.init(inst, def);
  }), $ZodNanoID = /* @__PURE__ */ $constructor("$ZodNanoID", (inst, def) => {
    if (def.length !== void 0 && (!Number.isInteger(def.length) || def.length < 1))
      throw Error(`Invalid nanoid length: ${def.length}`);
    def.pattern ?? (def.pattern = def.length === void 0 ? nanoid : nanoidOfLength(def.length)), $ZodStringFormat.init(inst, def);
  }), $ZodCUID = /* @__PURE__ */ $constructor("$ZodCUID", (inst, def) => {
    def.pattern ?? (def.pattern = cuid), $ZodStringFormat.init(inst, def);
  }), $ZodCUID2 = /* @__PURE__ */ $constructor("$ZodCUID2", (inst, def) => {
    def.pattern ?? (def.pattern = cuid2), $ZodStringFormat.init(inst, def);
  }), $ZodULID = /* @__PURE__ */ $constructor("$ZodULID", (inst, def) => {
    def.pattern ?? (def.pattern = ulid), $ZodStringFormat.init(inst, def);
  }), $ZodXID = /* @__PURE__ */ $constructor("$ZodXID", (inst, def) => {
    def.pattern ?? (def.pattern = xid), $ZodStringFormat.init(inst, def);
  }), $ZodKSUID = /* @__PURE__ */ $constructor("$ZodKSUID", (inst, def) => {
    def.pattern ?? (def.pattern = ksuid), $ZodStringFormat.init(inst, def);
  }), $ZodISODateTime = /* @__PURE__ */ $constructor("$ZodISODateTime", (inst, def) => {
    def.pattern ?? (def.pattern = datetime(def)), $ZodStringFormat.init(inst, def);
  }), $ZodISODate = /* @__PURE__ */ $constructor("$ZodISODate", (inst, def) => {
    def.pattern ?? (def.pattern = date), $ZodStringFormat.init(inst, def);
  }), $ZodISOTime = /* @__PURE__ */ $constructor("$ZodISOTime", (inst, def) => {
    def.pattern ?? (def.pattern = time(def)), $ZodStringFormat.init(inst, def);
  }), $ZodISODuration = /* @__PURE__ */ $constructor("$ZodISODuration", (inst, def) => {
    def.pattern ?? (def.pattern = duration), $ZodStringFormat.init(inst, def);
  }), $ZodIPv4 = /* @__PURE__ */ $constructor("$ZodIPv4", (inst, def) => {
    def.pattern ?? (def.pattern = ipv4), $ZodStringFormat.init(inst, def);
  }), ipv6Alphabet = /^[0-9a-fA-F:.]+$/;
  $ZodIPv6 = /* @__PURE__ */ $constructor("$ZodIPv6", (inst, def) => {
    def.pattern ?? (def.pattern = ipv6), $ZodStringFormat.init(inst, def), inst._zod.check = (payload) => {
      if (!isValidIPv6(payload.value))
        payload.issues.push({
          code: "invalid_format",
          format: "ipv6",
          input: payload.value,
          inst,
          continue: !def.abort
        });
    };
  }), $ZodCIDRv4 = /* @__PURE__ */ $constructor("$ZodCIDRv4", (inst, def) => {
    def.pattern ?? (def.pattern = cidrv4), $ZodStringFormat.init(inst, def);
  });
  $ZodCIDRv6 = /* @__PURE__ */ $constructor("$ZodCIDRv6", (inst, def) => {
    def.pattern ?? (def.pattern = cidrv6), $ZodStringFormat.init(inst, def), inst._zod.check = (payload) => {
      if (!isValidCIDRv6(payload.value))
        payload.issues.push({
          code: "invalid_format",
          format: "cidrv6",
          input: payload.value,
          inst,
          continue: !def.abort
        });
    };
  });
  base64Charset = /^[0-9a-zA-Z+/]*={0,2}$/, $ZodBase64 = /* @__PURE__ */ $constructor("$ZodBase64", (inst, def) => {
    def.pattern ?? (def.pattern = base64Charset), $ZodStringFormat.init(inst, def), inst._zod.check = (payload) => {
      if (isValidBase64(payload.value))
        return;
      payload.issues.push({
        code: "invalid_format",
        format: "base64",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  }), base64urlCharset = /^[A-Za-z0-9_-]*$/;
  $ZodBase64URL = /* @__PURE__ */ $constructor("$ZodBase64URL", (inst, def) => {
    def.pattern ?? (def.pattern = base64urlCharset), $ZodStringFormat.init(inst, def), inst._zod.check = (payload) => {
      if (isValidBase64URL(payload.value))
        return;
      payload.issues.push({
        code: "invalid_format",
        format: "base64url",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  }), $ZodE164 = /* @__PURE__ */ $constructor("$ZodE164", (inst, def) => {
    def.pattern ?? (def.pattern = e164), $ZodStringFormat.init(inst, def);
  });
  $ZodJWT = /* @__PURE__ */ $constructor("$ZodJWT", (inst, def) => {
    $ZodStringFormat.init(inst, def), inst._zod.check = (payload) => {
      if (isValidJWT2(payload.value, def.alg))
        return;
      payload.issues.push({
        code: "invalid_format",
        format: "jwt",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    };
  }), $ZodNumber = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
    $ZodType.init(inst, def), inst._zod.pattern = number, inst._zod.parse = (payload, _ctx) => {
      if (def.coerce)
        try {
          payload.value = Number(payload.value);
        } catch (_) {}
      let input = payload.value;
      if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input))
        return payload;
      let received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? String(input) : void 0 : void 0;
      return payload.issues.push({
        expected: "number",
        code: "invalid_type",
        input,
        inst,
        ...received ? { received } : {}
      }), payload;
    };
  }), $ZodNumberFormat = /* @__PURE__ */ $constructor("$ZodNumberFormat", (inst, def) => {
    $ZodCheckNumberFormat.init(inst, def), $ZodNumber.init(inst, def);
  }), $ZodBoolean = /* @__PURE__ */ $constructor("$ZodBoolean", (inst, def) => {
    $ZodType.init(inst, def), inst._zod.pattern = boolean, inst._zod.parse = (payload, _ctx) => {
      if (def.coerce)
        try {
          payload.value = Boolean(payload.value);
        } catch (_) {}
      let input = payload.value;
      if (typeof input === "boolean")
        return payload;
      return payload.issues.push({
        expected: "boolean",
        code: "invalid_type",
        input,
        inst
      }), payload;
    };
  }), $ZodNull = /* @__PURE__ */ $constructor("$ZodNull", (inst, def) => {
    $ZodType.init(inst, def), inst._zod.pattern = _null, inst._zod.values = /* @__PURE__ */ new Set([null]), inst._zod.parse = (payload, _ctx) => {
      let input = payload.value;
      if (input === null)
        return payload;
      return payload.issues.push({
        expected: "null",
        code: "invalid_type",
        input,
        inst
      }), payload;
    };
  }), $ZodAny = /* @__PURE__ */ $constructor("$ZodAny", (inst, def) => {
    $ZodType.init(inst, def), inst._zod.parse = (payload) => payload;
  }), $ZodUnknown = /* @__PURE__ */ $constructor("$ZodUnknown", (inst, def) => {
    $ZodType.init(inst, def), inst._zod.parse = (payload) => payload;
  }), $ZodNever = /* @__PURE__ */ $constructor("$ZodNever", (inst, def) => {
    $ZodType.init(inst, def), inst._zod.parse = (payload, _ctx) => (payload.issues.push({
      expected: "never",
      code: "invalid_type",
      input: payload.value,
      inst
    }), payload);
  });
  $ZodArray = /* @__PURE__ */ $constructor("$ZodArray", (inst, def) => {
    $ZodType.init(inst, def);
    let memo = globalConfig.memoizer;
    memo?.attach(inst), inst._zod.parse = (payload, ctx) => {
      let input = payload.value;
      if (!Array.isArray(input))
        return payload.issues.push({
          expected: "array",
          code: "invalid_type",
          input,
          inst
        }), payload;
      payload.value = memo ? memo.alloc(inst, payload, Array(input.length), ctx) : Array(input.length);
      let proms = [], abortEarly = ctx?.abortEarly;
      for (let i = 0;i < input.length; i++) {
        let item = input[i], result = def.element._zod.run({
          value: item,
          issues: []
        }, ctx);
        if (result instanceof Promise)
          proms.push(result.then((result) => handleArrayResult(result, payload, i)));
        else if (handleArrayResult(result, payload, i), abortEarly && result.issues.length !== 0 && aborted(result))
          break;
      }
      if (proms.length)
        return Promise.all(proms).then(() => payload);
      return payload;
    }, capSize(inst, arraySize);
  });
  NO_SYMBOL_KEYS = [];
  $ZodObject = /* @__PURE__ */ $constructor("$ZodObject", (inst, def) => {
    $ZodType.init(inst, def);
    let desc = Object.getOwnPropertyDescriptor(def, "shape"), sh = desc?.get ? desc.get.raw : def.shape ?? {};
    if (sh) {
      let get = () => {
        let newSh = { ...sh };
        return Object.defineProperty(def, "shape", { value: newSh }), get.raw = newSh, newSh;
      };
      get.raw = sh, Object.defineProperty(def, "shape", { get });
    }
    let _normalized = cached(() => normalizeDef(def));
    defineLazyInternal(inst, "propValues", (zod) => {
      let shape = zod.def.shape, propValues = {};
      for (let key in shape) {
        let field = shape[key]._zod;
        if (field.values) {
          if (!Object.prototype.hasOwnProperty.call(propValues, key))
            assignProp(propValues, key, /* @__PURE__ */ new Set);
          for (let v of field.values)
            propValues[key].add(v);
          if (field.optin !== void 0)
            propValues[key].add(void 0);
        }
      }
      return propValues;
    });
    let isObject2 = isObject, catchall = def.catchall, value, memo = globalConfig.memoizer;
    memo?.attach(inst), inst._zod.parse = (payload, ctx) => {
      value ?? (value = _normalized.value);
      let input = payload.value;
      if (!isObject2(input))
        return payload.issues.push({
          expected: "object",
          code: "invalid_type",
          input,
          inst
        }), payload;
      payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
      let proms = [], shape = value.shape, abortEarly = ctx?.abortEarly, seen = payload.issues.length;
      for (let key of value.allKeys) {
        if (abortEarly && payload.issues.length !== seen) {
          if (aborted(payload, seen))
            break;
          seen = payload.issues.length;
        }
        if (key === "__proto__")
          continue;
        let el = shape[key], optin = el._zod.optin, optout = el._zod.optout, r = el._zod.run({ value: input[key], issues: [] }, ctx);
        if (r instanceof Promise)
          proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
        else
          handlePropertyResult(r, payload, key, input, optin, optout);
      }
      if (!catchall)
        return proms.length ? Promise.all(proms).then(() => payload) : payload;
      return handleCatchall(proms, input, payload, ctx, _normalized.value, inst, abortEarly === !0);
    };
  }), $ZodObjectJIT = /* @__PURE__ */ $constructor("$ZodObjectJIT", (inst, def) => {
    $ZodObject.init(inst, def);
    let superParse = inst._zod.parse, _normalized = cached(() => normalizeDef(def)), memo = globalConfig.memoizer, generateFastpass = (shape) => {
      let normalized = _normalized.value, syms = normalized.symbolKeys, doc = new Doc(["payload", "ctx"], { shape, inst, memo, syms }), parseStr = (k) => `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`, prefixStr = (id, k) => `
          let ${id}_ab = false;
          for (let i = 0; i < ${id}.issues.length; i++) {
            const iss = ${id}.issues[i];
            iss.path = iss.path ? [${k}, ...iss.path] : [${k}];
            payload.issues.push(iss);
            if (iss.continue !== true) ${id}_ab = true;
          }
          if (${id}_ab && ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }`;
      doc.write("const input = payload.value;");
      let ids = Object.create(null), counter = 0;
      for (let key of normalized.allKeys)
        ids[key] = `key_${counter++}`;
      doc.write(memo ? "const newResult = memo.alloc(inst, payload, {}, ctx);" : "const newResult = {};");
      for (let key of normalized.allKeys) {
        if (key === "__proto__")
          continue;
        let id = ids[key], k = typeof key === "symbol" ? `syms[${syms.indexOf(key)}]` : esc(key), isPresent = `${k} in input`, schema = shape[key], optin = schema?._zod?.optin, isOptionalIn = optin !== void 0, isOptionalOut = schema?._zod?.optout === "optional";
        if (doc.write(`const ${id} = ${parseStr(k)};`), isOptionalIn && isOptionalOut) {
          let assign = optin === "optional" ? `${id}_present` : `${id}.value !== undefined || ${id}_present`;
          doc.write(`
        const ${id}_present = ${isPresent};
        if (!${id}.issues.length || ${id}_present) {
          if (${id}.issues.length) {${prefixStr(id, k)}
          }

          if (${assign}) {
            newResult[${k}] = ${id}.value;
          }
        }

      `);
        } else if (!isOptionalIn)
          doc.write(`
        const ${id}_present = ${isPresent};
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
        if (!${id}_present && !${id}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${k}]
          });
          if (ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }
        }

        if (${id}_present) {
          newResult[${k}] = ${id}.value;
        }

      `);
        else if (doc.write(`
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
      `), optin === "defaulted")
          doc.write(`newResult[${k}] = ${id}.value;`);
        else
          doc.write(`
        if (${id}.value !== undefined || ${isPresent}) {
          newResult[${k}] = ${id}.value;
        }
      `);
      }
      return doc.write("payload.value = newResult;"), doc.write("return payload;"), doc.compile();
    }, fastpass, isObject2 = isObject, jit = !globalConfig.jitless, fastEnabled = jit && allowsEval.value, catchall = def.catchall, value;
    inst._zod.parse = (payload, ctx) => {
      value ?? (value = _normalized.value);
      let input = payload.value;
      if (!isObject2(input))
        return payload.issues.push({
          expected: "object",
          code: "invalid_type",
          input,
          inst
        }), payload;
      if (jit && fastEnabled && ctx?.async === !1 && ctx.jitless !== !0) {
        if (!fastpass)
          fastpass = generateFastpass(def.shape);
        if (payload = fastpass(payload, ctx), !catchall)
          return payload;
        return handleCatchall([], input, payload, ctx, value, inst, ctx?.abortEarly === !0);
      }
      return superParse(payload, ctx);
    };
  });
  $ZodUnion = /* @__PURE__ */ $constructor("$ZodUnion", (inst, def) => {
    $ZodType.init(inst, def), defineLazyInternal(inst, "optin", (zod) => zod.def.options.some((o) => o._zod.optin === "defaulted") ? "defaulted" : zod.def.options.some((o) => o._zod.optin !== void 0) ? "optional" : void 0), defineLazyInternal(inst, "optout", (zod) => zod.def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0), defineLazyInternal(inst, "values", (zod) => {
      if (zod.def.options.every((o) => o._zod.values))
        return new Set(zod.def.options.flatMap((option) => Array.from(option._zod.values)));
      return;
    }), defineLazyInternal(inst, "pattern", (zod) => {
      if (zod.def.options.every((o) => o._zod.pattern)) {
        let patterns = zod.def.options.map((o) => o._zod.pattern);
        return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
      }
      return;
    });
    let first = def.options.length === 1 ? def.options[0]._zod.run : null;
    inst._zod.parse = (payload, ctx) => {
      if (first)
        return first(payload, ctx);
      let async = !1, results = [];
      for (let option of def.options) {
        let result = option._zod.run({
          value: payload.value,
          issues: []
        }, ctx);
        if (result instanceof Promise)
          results.push(result), async = !0;
        else {
          if (result.issues.length === 0)
            return result;
          results.push(result);
        }
      }
      if (!async)
        return handleUnionResults(results, payload, inst, ctx);
      return Promise.all(results).then((results) => handleUnionResults(results, payload, inst, ctx));
    };
  });
  $ZodDiscriminatedUnion = /* @__PURE__ */ $constructor("$ZodDiscriminatedUnion", (inst, def) => {
    def.inclusive = !1, $ZodUnion.init(inst, def);
    let _super = inst._zod.parse;
    defineLazyInternal(inst, "propValues", (zod) => {
      let propValues = {}, undefinedCount = 0;
      for (let option of zod.def.options) {
        let pv = option._zod.propValues;
        if (!pv || Object.keys(pv).length === 0)
          throw Error(`Invalid discriminated union option at index "${zod.def.options.indexOf(option)}"`);
        if (pv[zod.def.discriminator]?.has(void 0))
          undefinedCount++;
        for (let [k, v] of Object.entries(pv)) {
          if (!Object.prototype.hasOwnProperty.call(propValues, k))
            assignProp(propValues, k, /* @__PURE__ */ new Set);
          for (let val of v)
            propValues[k].add(val);
        }
      }
      if (!zod.def.unionFallback && undefinedCount > 1)
        propValues[zod.def.discriminator]?.delete(void 0);
      return propValues;
    }), def.options.forEach((option, i) => {
      let propShape = rawShape(option._zod.def);
      if (propShape && !Object.prototype.hasOwnProperty.call(propShape, def.discriminator))
        throw Error(`Invalid discriminated union option at index "${i}"`);
    });
    let disc = cached(() => discriminatorMap(def));
    inst._zod.parse = (payload, ctx) => {
      let input = payload.value;
      if (!isObject(input))
        return payload.issues.push({
          code: "invalid_type",
          expected: "object",
          input,
          inst
        }), payload;
      let value = input?.[def.discriminator], opt = disc.value.get(value);
      if (opt && (value !== void 0 || ctx.direction !== "backward"))
        return opt._zod.run(payload, ctx);
      if (def.unionFallback || ctx.direction === "backward")
        return _super(payload, ctx);
      return payload.issues.push({
        code: "invalid_union",
        errors: [],
        note: "No matching discriminator",
        discriminator: def.discriminator,
        options: Array.from(disc.value.keys()).filter((value) => disc.value.get(value) !== null),
        input,
        path: [def.discriminator],
        inst
      }), payload;
    };
  }), $ZodIntersection = /* @__PURE__ */ $constructor("$ZodIntersection", (inst, def) => {
    $ZodType.init(inst, def), inst._zod.parse = (payload, ctx) => {
      let input = payload.value, left = def.left._zod.run({ value: input, issues: [] }, ctx), right = def.right._zod.run({ value: input, issues: [] }, ctx);
      if (left instanceof Promise || right instanceof Promise)
        return Promise.all([left, right]).then(([left, right]) => handleIntersectionResults(payload, left, right));
      return handleIntersectionResults(payload, left, right);
    };
  });
  $ZodRecord = /* @__PURE__ */ $constructor("$ZodRecord", (inst, def) => {
    $ZodType.init(inst, def);
    let memo = globalConfig.memoizer;
    memo?.attach(inst), inst._zod.parse = (payload, ctx) => {
      let input = payload.value;
      if (!isPlainObject(input))
        return payload.issues.push({
          expected: "record",
          code: "invalid_type",
          input,
          inst
        }), payload;
      let proms = [], values = def.keyType._zod.values;
      if (values && !def.partial) {
        payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
        let recordKeys = /* @__PURE__ */ new Set;
        for (let key of values)
          if (typeof key === "string" || typeof key === "number" || typeof key === "symbol") {
            if (recordKeys.add(typeof key === "number" ? key.toString() : key), key === "__proto__")
              continue;
            let keyResult = def.keyType._zod.run({ value: key, issues: [] }, ctx);
            if (keyResult instanceof Promise)
              throw Error("Async schemas not supported in object keys currently");
            if (keyResult.issues.length) {
              payload.issues.push({
                code: "invalid_key",
                origin: "record",
                issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
                input: key,
                path: [key],
                inst
              });
              continue;
            }
            let outKey = keyResult.value;
            if (outKey === "__proto__")
              continue;
            let result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
            if (result instanceof Promise)
              proms.push(result.then((result) => {
                if (result.issues.length)
                  payload.issues.push(...prefixIssues(key, result.issues));
                payload.value[outKey] = result.value;
              }));
            else {
              if (result.issues.length)
                payload.issues.push(...prefixIssues(key, result.issues));
              payload.value[outKey] = result.value;
            }
          }
        let unrecognized;
        for (let key in input)
          if (!recordKeys.has(key))
            if (def.mode === "loose") {
              if (key === "__proto__")
                continue;
              payload.value[key] = input[key];
            } else
              unrecognized = unrecognized ?? [], unrecognized.push(key);
        if (unrecognized && unrecognized.length > 0)
          payload.issues.push({
            code: "unrecognized_keys",
            input,
            inst,
            keys: unrecognized,
            continue: !0
          });
      } else {
        payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
        let unrecognized;
        for (let key of Reflect.ownKeys(input)) {
          if (key === "__proto__")
            continue;
          if (!Object.prototype.propertyIsEnumerable.call(input, key))
            continue;
          let keyResult = def.keyType._zod.run({ value: key, issues: [] }, ctx);
          if (keyResult instanceof Promise)
            throw Error("Async schemas not supported in object keys currently");
          if (typeof key === "string" && number.test(key) && keyResult.issues.length) {
            let retryResult = def.keyType._zod.run({ value: Number(key), issues: [] }, ctx);
            if (retryResult instanceof Promise)
              throw Error("Async schemas not supported in object keys currently");
            if (retryResult.issues.length === 0)
              keyResult = retryResult;
          }
          if (keyResult.issues.length) {
            if (def.mode === "loose")
              payload.value[key] = input[key];
            else if (values)
              unrecognized = unrecognized ?? [], unrecognized.push(key);
            else
              payload.issues.push({
                code: "invalid_key",
                origin: "record",
                issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
                input: key,
                path: [key],
                inst
              });
            continue;
          }
          let outKey = keyResult.value;
          if (outKey === "__proto__")
            continue;
          let result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
          if (result instanceof Promise)
            proms.push(result.then((result) => {
              if (result.issues.length)
                payload.issues.push(...prefixIssues(key, result.issues));
              payload.value[outKey] = result.value;
            }));
          else {
            if (result.issues.length)
              payload.issues.push(...prefixIssues(key, result.issues));
            payload.value[outKey] = result.value;
          }
        }
        if (unrecognized && unrecognized.length > 0)
          payload.issues.push({
            code: "unrecognized_keys",
            input,
            inst,
            keys: unrecognized,
            continue: !0
          });
      }
      if (proms.length)
        return Promise.all(proms).then(() => payload);
      return payload;
    };
  }), $ZodEnum = /* @__PURE__ */ $constructor("$ZodEnum", (inst, def) => {
    $ZodType.init(inst, def);
    let values = getEnumValues(def.entries), valuesSet = new Set(values);
    inst._zod.values = valuesSet, defineLazyInternal(inst, "pattern", (zod) => {
      let patternValues = getEnumValues(zod.def.entries).filter((k) => propertyKeyTypes.has(typeof k));
      return new RegExp(patternValues.length ? `^(${patternValues.map((o) => escapeRegex(o.toString())).join("|")})$` : "^[^\\s\\S]$");
    }), inst._zod.parse = (payload, _ctx) => {
      let input = payload.value;
      if (valuesSet.has(input))
        return payload;
      return payload.issues.push({
        code: "invalid_value",
        values,
        input,
        inst
      }), payload;
    };
  }), $ZodLiteral = /* @__PURE__ */ $constructor("$ZodLiteral", (inst, def) => {
    $ZodType.init(inst, def);
    let values = new Set(def.values);
    inst._zod.values = values, defineLazyInternal(inst, "pattern", (zod) => {
      let vals = zod.def.values;
      return new RegExp(vals.length ? `^(${vals.map((o) => typeof o === "string" ? escapeRegex(o) : o ? escapeRegex(o.toString()) : String(o)).join("|")})$` : "^[^\\s\\S]$");
    }), inst._zod.parse = (payload, _ctx) => {
      let input = payload.value;
      if (values.has(input))
        return payload;
      return payload.issues.push({
        code: "invalid_value",
        values: def.values,
        input,
        inst
      }), payload;
    };
  }), $ZodTransform = /* @__PURE__ */ $constructor("$ZodTransform", (inst, def) => {
    $ZodType.init(inst, def), inst._zod.optin = "optional", globalConfig.memoizer?.guard(inst), inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward")
        throw new $ZodEncodeError(inst.constructor.name);
      let _out = def.transform(payload.value, payload);
      if (ctx.async)
        return (_out instanceof Promise ? _out : Promise.resolve(_out)).then((output) => (payload.value = output, payload));
      if (_out instanceof Promise)
        throw new $ZodAsyncError;
      return payload.value = _out, payload;
    };
  });
  $ZodOptional = /* @__PURE__ */ $constructor("$ZodOptional", (inst, def) => {
    $ZodType.init(inst, def), defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional"), inst._zod.optout = "optional", defineLazyInternal(inst, "values", (zod) => {
      let values = zod.def.innerType._zod.values;
      return values ? /* @__PURE__ */ new Set([...values, void 0]) : void 0;
    }), defineLazyInternal(inst, "pattern", (zod) => {
      let pattern = zod.def.innerType._zod.pattern;
      return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
    }), inst._zod.parse = (payload, ctx) => {
      if (payload.value === void 0) {
        if (def.innerType._zod.optin !== "defaulted")
          return payload;
        let result = def.innerType._zod.run({ value: payload.value, issues: [] }, ctx);
        if (result instanceof Promise)
          return result.then((result) => handleOptionalResult(payload, result));
        return handleOptionalResult(payload, result);
      }
      return def.innerType._zod.run(payload, ctx);
    };
  }), $ZodExactOptional = /* @__PURE__ */ $constructor("$ZodExactOptional", (inst, def) => {
    $ZodOptional.init(inst, def), defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values), defineLazyInternal(inst, "pattern", (zod) => zod.def.innerType._zod.pattern), inst._zod.parse = (payload, ctx) => def.innerType._zod.run(payload, ctx);
  }), $ZodNullable = /* @__PURE__ */ $constructor("$ZodNullable", (inst, def) => {
    $ZodType.init(inst, def), defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin), defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout), defineLazyInternal(inst, "pattern", (zod) => {
      let pattern = zod.def.innerType._zod.pattern;
      return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
    }), defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values ? /* @__PURE__ */ new Set([...zod.def.innerType._zod.values, null]) : void 0), inst._zod.parse = (payload, ctx) => {
      if (payload.value === null)
        return payload;
      return def.innerType._zod.run(payload, ctx);
    };
  }), $ZodDefault = /* @__PURE__ */ $constructor("$ZodDefault", (inst, def) => {
    $ZodType.init(inst, def), inst._zod.optin = "defaulted", defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values), inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward")
        return def.innerType._zod.run(payload, ctx);
      if (payload.value === void 0)
        return payload.value = def.defaultValue, payload;
      let result = def.innerType._zod.run(payload, ctx);
      if (result instanceof Promise)
        return result.then((result) => handleDefaultResult(result, def));
      return handleDefaultResult(result, def);
    };
  });
  $ZodPrefault = /* @__PURE__ */ $constructor("$ZodPrefault", (inst, def) => {
    $ZodType.init(inst, def), inst._zod.optin = "defaulted", defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values), inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward")
        return def.innerType._zod.run(payload, ctx);
      if (payload.value === void 0)
        payload.value = def.defaultValue;
      return def.innerType._zod.run(payload, ctx);
    };
  }), $ZodNonOptional = /* @__PURE__ */ $constructor("$ZodNonOptional", (inst, def) => {
    $ZodType.init(inst, def), defineLazyInternal(inst, "values", (zod) => {
      let v = zod.def.innerType._zod.values;
      return v ? new Set([...v].filter((x) => x !== void 0)) : void 0;
    }), inst._zod.parse = (payload, ctx) => {
      let result = def.innerType._zod.run(payload, ctx);
      if (result instanceof Promise)
        return result.then((result) => handleNonOptionalResult(result, inst));
      return handleNonOptionalResult(result, inst);
    };
  });
  $ZodCatch = /* @__PURE__ */ $constructor("$ZodCatch", (inst, def) => {
    $ZodType.init(inst, def), defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional"), defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout), defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values), inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward")
        return def.innerType._zod.run(payload, ctx);
      let result = def.innerType._zod.run({ value: payload.value, issues: [] }, ctx);
      if (result instanceof Promise)
        return result.then((result) => handleCatchResult(payload, result, def, ctx));
      return handleCatchResult(payload, result, def, ctx);
    };
  }), $ZodPipe = /* @__PURE__ */ $constructor("$ZodPipe", (inst, def) => {
    $ZodType.init(inst, def), defineLazyInternal(inst, "values", (zod) => zod.def.in._zod.values), defineLazyInternal(inst, "optin", (zod) => zod.def.in._zod.optin), defineLazyInternal(inst, "optout", (zod) => zod.def.out._zod.optout), defineLazyInternal(inst, "propValues", (zod) => zod.def.in._zod.propValues), inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward") {
        let right = def.out._zod.run(payload, ctx);
        if (right instanceof Promise)
          return right.then((right) => handlePipeResult(right, def.in, ctx));
        return handlePipeResult(right, def.in, ctx);
      }
      let left = def.in._zod.run(payload, ctx);
      if (left instanceof Promise)
        return left.then((left) => handlePipeResult(left, def.out, ctx));
      return handlePipeResult(left, def.out, ctx);
    };
  });
  $ZodPreprocess = /* @__PURE__ */ $constructor("$ZodPreprocess", (inst, def) => {
    $ZodPipe.init(inst, def);
  }), $ZodReadonly = /* @__PURE__ */ $constructor("$ZodReadonly", (inst, def) => {
    $ZodType.init(inst, def), defineLazyInternal(inst, "propValues", (zod) => zod.def.innerType._zod.propValues), defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values), defineLazyInternal(inst, "optin", (zod) => zod.def.innerType?._zod?.optin), defineLazyInternal(inst, "optout", (zod) => zod.def.innerType?._zod?.optout), inst._zod.parse = (payload, ctx) => {
      if (ctx.direction === "backward")
        return def.innerType._zod.run(payload, ctx);
      let result = def.innerType._zod.run(payload, ctx);
      if (result instanceof Promise)
        return result.then(handleReadonlyResult);
      return handleReadonlyResult(result);
    };
  });
  $ZodCustom = /* @__PURE__ */ $constructor("$ZodCustom", (inst, def) => {
    $ZodCheck.init(inst, def), $ZodType.init(inst, def), inst._zod.parse = (payload, _) => payload, inst._zod.check = (payload) => {
      let input = payload.value, r = def.fn(input);
      if (r instanceof Promise)
        return r.then((r) => handleRefineResult(r, payload, input, inst));
      handleRefineResult(r, payload, input, inst);
      return;
    };
  });
});

// node_modules/zod/v4/core/memoizer.js
function isRef(value) {
  return value !== null && typeof value === "object";
}
function cloneIssues(issues) {
  return issues.map((iss) => iss.path ? { ...iss, path: iss.path.slice() } : { ...iss });
}
function isRecursive(inst, stack, resolve) {
  let cached = recursive.get(inst);
  if (cached !== void 0)
    return cached ? PROVEN : NONE;
  if (stack.has(inst))
    return PROVEN;
  stack.add(inst);
  let result = NONE, check = (child) => {
    if (result !== PROVEN && child?._zod) {
      let answer = isRecursive(child, stack, resolve);
      if (answer > result)
        result = answer;
    }
  }, shape = (sh, spread) => {
    let answer = NONE;
    for (let key of Reflect.ownKeys(sh)) {
      let desc = Object.getOwnPropertyDescriptor(sh, key);
      if (spread && !desc.enumerable)
        continue;
      let child = desc.get ? ASSUMED : desc.value?._zod ? isRecursive(desc.value, stack, resolve) : NONE;
      if (child > answer)
        answer = child;
    }
    return answer;
  }, merge = (answer) => {
    if (answer > result)
      result = answer;
  }, def = inst._zod.def, kind = def.type;
  switch (kind) {
    case "object": {
      let raw = rawShape(def);
      merge(raw ? shape(raw, !0) : ASSUMED), check(def.catchall);
      break;
    }
    case "array":
      check(def.element);
      break;
    case "tuple":
      for (let el of def.items)
        check(el);
      check(def.rest);
      break;
    case "record":
    case "map":
      check(def.keyType), check(def.valueType);
      break;
    case "set":
      check(def.valueType);
      break;
    case "union":
      for (let el of def.options)
        check(el);
      break;
    case "intersection":
      check(def.left), check(def.right);
      break;
    case "optional":
    case "nullable":
    case "default":
    case "prefault":
    case "catch":
    case "readonly":
    case "nonoptional":
    case "promise":
    case "success":
      check(def.innerType);
      break;
    case "pipe":
      check(def.in), check(def.out);
      break;
    case "function":
      check(def.input), check(def.output);
      break;
    case "lazy": {
      let inner = def._cachedInner ?? (resolve ? inst._zod.innerType : void 0);
      merge(inner ? isRecursive(inner, stack, !1) : ASSUMED);
      break;
    }
    case "template_literal":
    case "string":
    case "number":
    case "int":
    case "boolean":
    case "bigint":
    case "symbol":
    case "undefined":
    case "null":
    case "void":
    case "never":
    case "any":
    case "unknown":
    case "date":
    case "nan":
    case "enum":
    case "literal":
    case "file":
    case "transform":
    case "custom":
      break;
    default:
      for (let key in def) {
        let desc = Object.getOwnPropertyDescriptor(def, key);
        if (!desc || desc.get)
          continue;
        let value = desc.value;
        if (!value || typeof value !== "object")
          continue;
        if (value._zod)
          check(value);
        else if (Array.isArray(value))
          for (let el of value)
            check(el);
      }
  }
  return stack.delete(inst), settle(inst, result);
}
function settle(inst, answer) {
  if (answer !== ASSUMED)
    recursive.set(inst, answer === PROVEN);
  return answer;
}
function bucketFor(state, inst) {
  let bucket = state.buckets.get(inst);
  if (!bucket)
    bucket = /* @__PURE__ */ new WeakMap, state.buckets.set(inst, bucket);
  return bucket;
}
function memoizer() {
  return memo;
}
function isBackEdge(ctx, value) {
  let backEdges = ctx[STATE]?.backEdges;
  return backEdges !== void 0 && isRef(value) && backEdges.has(value);
}
var $ZodCyclicError, STATE = "~memo", NO_ISSUES, recursive, NONE = 0, ASSUMED = 1, PROVEN = 2, handoff, open, memo;
var init_memoizer = __esm(() => {
  init_util();
  $ZodCyclicError = class $ZodCyclicError extends Error {
    constructor() {
      super("Cannot parse a reference cycle that closes through a transform");
      this.name = "ZodCyclicError";
    }
  };
  NO_ISSUES = [];
  recursive = /* @__PURE__ */ new WeakMap;
  open = [], memo = {
    alloc(_inst, payload, empty) {
      let bucket = handoff;
      if (!bucket)
        return empty;
      handoff = void 0;
      let entry = { value: empty, issues: null };
      return bucket.set(payload.value, entry), open.push(entry), empty;
    },
    guard(inst) {
      var _a;
      (_a = inst._zod).deferred ?? (_a.deferred = []), inst._zod.deferred.push(() => {
        let base = inst._zod.parse, wrapped = (payload, ctx) => {
          if (ctx.direction !== "backward" && isBackEdge(ctx, payload.value))
            throw new $ZodCyclicError;
          return base(payload, ctx);
        };
        if (inst._zod.parse = wrapped, inst._zod.run === base)
          inst._zod.run = wrapped;
      });
    },
    attach(inst) {
      var _a;
      let isRecursiveInst, rechecked = !1, lastCtx, lastBucket;
      (_a = inst._zod).deferred ?? (_a.deferred = []), inst._zod.deferred.push(() => {
        let base = inst._zod.parse, wrapped = (payload, ctx) => {
          if (isRecursiveInst === void 0) {
            let walked = isRecursive(inst, /* @__PURE__ */ new Set, !1);
            if (walked === NONE) {
              if (inst._zod.parse = base, inst._zod.run === wrapped)
                inst._zod.run = base;
              return base(payload, ctx);
            }
            if (walked === PROVEN || rechecked)
              isRecursiveInst = !0;
            else
              rechecked = !0;
          }
          let input = payload.value;
          if (!isRef(input))
            return base(payload, ctx);
          let state = ctx[STATE];
          if (!state)
            state = { buckets: /* @__PURE__ */ new WeakMap, backEdges: void 0 }, ctx[STATE] = state;
          let bucket;
          if (lastCtx === ctx)
            bucket = lastBucket;
          else
            bucket = bucketFor(state, inst), lastCtx = ctx, lastBucket = bucket;
          let hit = bucket.get(input);
          if (hit) {
            if (payload.value = hit.value, hit.issues) {
              if (hit.issues.length)
                payload.issues.push(...cloneIssues(hit.issues));
            } else
              payload.memo = !0, state.backEdges ?? (state.backEdges = /* @__PURE__ */ new WeakSet), state.backEdges.add(hit.value);
            return payload;
          }
          handoff = bucket;
          let depth = open.length, result = base(payload, ctx);
          handoff = void 0;
          let entry = open.length > depth ? open.pop() : void 0;
          if (result instanceof Promise)
            return result.then((r) => {
              if (entry)
                entry.issues = r.issues.length ? cloneIssues(r.issues) : NO_ISSUES;
              return r;
            });
          if (entry)
            entry.issues = result.issues.length ? cloneIssues(result.issues) : NO_ISSUES;
          return result;
        };
        if (inst._zod.parse = wrapped, inst._zod.run === base)
          inst._zod.run = wrapped;
      });
    }
  };
});

// node_modules/zod/v4/locales/en.js
function en_default2() {
  return {
    localeError: error()
  };
}
var error = () => {
  let Sizable = {
    string: { unit: "characters", verb: "to have" },
    file: { unit: "bytes", verb: "to have" },
    array: { unit: "items", verb: "to have" },
    set: { unit: "items", verb: "to have" },
    map: { unit: "entries", verb: "to have" }
  };
  function getSizing(origin) {
    return Sizable[origin] ?? null;
  }
  let FormatDictionary = {
    regex: "input",
    email: "email address",
    url: "URL",
    emoji: "emoji",
    uuid: "UUID",
    uuidv4: "UUIDv4",
    uuidv6: "UUIDv6",
    nanoid: "nanoid",
    guid: "GUID",
    cuid: "cuid",
    cuid2: "cuid2",
    ulid: "ULID",
    xid: "XID",
    ksuid: "KSUID",
    datetime: "ISO datetime",
    date: "ISO date",
    time: "ISO time",
    duration: "ISO duration",
    ipv4: "IPv4 address",
    ipv6: "IPv6 address",
    mac: "MAC address",
    cidrv4: "IPv4 range",
    cidrv6: "IPv6 range",
    base64: "base64-encoded string",
    base64url: "base64url-encoded string",
    json_string: "JSON string",
    e164: "E.164 number",
    currency_code: "currency code",
    credit_card: "credit card number",
    iban: "IBAN",
    jwt: "JWT",
    template_literal: "input"
  }, TypeDictionary = {
    nan: "NaN"
  };
  function getTypeName(type, input) {
    if (type === "number" && typeof input === "number" && !Number.isFinite(input))
      return String(input);
    return TypeDictionary[type] ?? type;
  }
  return (issue) => {
    switch (issue.code) {
      case "invalid_type": {
        let expected = getTypeName(issue.expected), receivedType = parsedType(issue.input), received = getTypeName(receivedType, issue.input);
        return `Invalid input: expected ${expected}, received ${received}`;
      }
      case "invalid_value":
        if (issue.values.length === 1)
          return `Invalid input: expected ${stringifyPrimitive(issue.values[0])}`;
        return `Invalid option: expected one of ${joinValues(issue.values, "|")}`;
      case "too_big": {
        let adj = issue.exact ? "exactly " : issue.inclusive ? "<=" : "<", sizing = getSizing(issue.origin);
        if (sizing)
          return `Too big: expected ${issue.origin ?? "value"} to have ${adj}${issue.maximum.toString()} ${sizing.unit ?? "elements"}`;
        return `Too big: expected ${issue.origin ?? "value"} to be ${adj}${issue.maximum.toString()}`;
      }
      case "too_small": {
        let adj = issue.exact ? "exactly " : issue.inclusive ? ">=" : ">", sizing = getSizing(issue.origin);
        if (sizing)
          return `Too small: expected ${issue.origin} to have ${adj}${issue.minimum.toString()} ${sizing.unit}`;
        return `Too small: expected ${issue.origin} to be ${adj}${issue.minimum.toString()}`;
      }
      case "invalid_format": {
        let _issue = issue;
        if (_issue.format === "starts_with")
          return `Invalid string: must start with "${_issue.prefix}"`;
        if (_issue.format === "ends_with")
          return `Invalid string: must end with "${_issue.suffix}"`;
        if (_issue.format === "includes")
          return `Invalid string: must include "${_issue.includes}"`;
        if (_issue.format === "regex")
          return `Invalid string: must match pattern ${_issue.pattern}`;
        return `Invalid ${FormatDictionary[_issue.format] ?? issue.format}`;
      }
      case "not_multiple_of":
        return `Invalid number: must be a multiple of ${issue.divisor}`;
      case "unrecognized_keys":
        return `Unrecognized key${issue.keys.length > 1 ? "s" : ""}: ${joinValues(issue.keys, ", ")}`;
      case "invalid_key":
        return `Invalid key in ${issue.origin}`;
      case "invalid_union":
        if (issue.options && Array.isArray(issue.options) && issue.options.length > 0)
          return `Invalid discriminator value. Expected ${issue.options.map((o) => `'${o}'`).join(" | ")}`;
        if (issue.inclusive === !1)
          return "Invalid input: more than one option matched";
        return "Invalid input";
      case "invalid_element":
        return `Invalid value in ${issue.origin}`;
      default:
        return "Invalid input";
    }
  };
};
var init_en = __esm(() => {
  init_util();
});

// node_modules/zod/v4/locales/index.js
var init_locales = () => {};

// node_modules/zod/v4/core/registries.js
class $ZodRegistry {
  constructor() {
    this._map = /* @__PURE__ */ new WeakMap, this._idmap = /* @__PURE__ */ new Map;
  }
  add(schema, ..._meta) {
    let meta = _meta[0];
    if (this._map.set(schema, meta), meta && typeof meta === "object" && "id" in meta)
      this._idmap.set(meta.id, schema);
    return this;
  }
  clear() {
    return this._map = /* @__PURE__ */ new WeakMap, this._idmap = /* @__PURE__ */ new Map, this;
  }
  remove(schema) {
    let meta = this._map.get(schema);
    if (meta && typeof meta === "object" && "id" in meta)
      this._idmap.delete(meta.id);
    return this._map.delete(schema), this;
  }
  get(schema) {
    let p = schema._zod.parent;
    if (p) {
      let pm = { ...this.get(p) ?? {} };
      delete pm.id;
      let f = { ...pm, ...this._map.get(schema) };
      return Object.keys(f).length ? f : void 0;
    }
    return this._map.get(schema);
  }
  has(schema) {
    return this._map.has(schema);
  }
}
function registry() {
  return new $ZodRegistry;
}
var _a2, globalRegistry;
var init_registries = __esm(() => {
  (_a2 = globalThis).__zod_globalRegistry ?? (_a2.__zod_globalRegistry = registry());
  globalRegistry = globalThis.__zod_globalRegistry;
});

// node_modules/zod/v4/core/compile.js
var init_compile = () => {};

// node_modules/zod/v4/core/api.js
function snapshotChecks(def) {
  if (def.checks)
    def.checks = [...def.checks];
  return def;
}
function _string(Class, params) {
  return new Class(snapshotChecks({ type: "string", ...normalizeParams(params) }));
}
function _email(Class, params) {
  return new Class({
    type: "string",
    format: "email",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _guid(Class, params) {
  return new Class({
    type: "string",
    format: "guid",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _uuid(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _uuidv4(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: !1,
    version: "v4",
    ...normalizeParams(params)
  });
}
function _uuidv6(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: !1,
    version: "v6",
    ...normalizeParams(params)
  });
}
function _uuidv7(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: !1,
    version: "v7",
    ...normalizeParams(params)
  });
}
function _url(Class, params) {
  return new Class({
    type: "string",
    format: "url",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _emoji2(Class, params) {
  return new Class({
    type: "string",
    format: "emoji",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _nanoid(Class, params) {
  return new Class({
    type: "string",
    format: "nanoid",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _cuid(Class, params) {
  return new Class({
    type: "string",
    format: "cuid",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _cuid2(Class, params) {
  return new Class({
    type: "string",
    format: "cuid2",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _ulid(Class, params) {
  return new Class({
    type: "string",
    format: "ulid",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _xid(Class, params) {
  return new Class({
    type: "string",
    format: "xid",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _ksuid(Class, params) {
  return new Class({
    type: "string",
    format: "ksuid",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _ipv4(Class, params) {
  return new Class({
    type: "string",
    format: "ipv4",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _ipv6(Class, params) {
  return new Class({
    type: "string",
    format: "ipv6",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _cidrv4(Class, params) {
  return new Class({
    type: "string",
    format: "cidrv4",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _cidrv6(Class, params) {
  return new Class({
    type: "string",
    format: "cidrv6",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _base64(Class, params) {
  return new Class({
    type: "string",
    format: "base64",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _base64url(Class, params) {
  return new Class({
    type: "string",
    format: "base64url",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _e164(Class, params) {
  return new Class({
    type: "string",
    format: "e164",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _jwt(Class, params) {
  return new Class({
    type: "string",
    format: "jwt",
    check: "string_format",
    abort: !1,
    ...normalizeParams(params)
  });
}
function _isoDateTime(Class, params) {
  return new Class({
    type: "string",
    format: "datetime",
    check: "string_format",
    offset: !1,
    local: !1,
    precision: null,
    ...normalizeParams(params)
  });
}
function _isoDate(Class, params) {
  return new Class({
    type: "string",
    format: "date",
    check: "string_format",
    ...normalizeParams(params)
  });
}
function _isoTime(Class, params) {
  return new Class({
    type: "string",
    format: "time",
    check: "string_format",
    precision: null,
    ...normalizeParams(params)
  });
}
function _isoDuration(Class, params) {
  return new Class({
    type: "string",
    format: "duration",
    check: "string_format",
    ...normalizeParams(params)
  });
}
function _number(Class, params) {
  return new Class(snapshotChecks({ type: "number", checks: [], ...normalizeParams(params) }));
}
function _int(Class, params) {
  return new Class({
    type: "number",
    check: "number_format",
    abort: !1,
    format: "safeint",
    ...normalizeParams(params)
  });
}
function _boolean(Class, params) {
  return new Class({
    type: "boolean",
    ...normalizeParams(params)
  });
}
function _null2(Class, params) {
  return new Class({
    type: "null",
    ...normalizeParams(params)
  });
}
function _any(Class) {
  return new Class({
    type: "any"
  });
}
function _unknown(Class) {
  return new Class({
    type: "unknown"
  });
}
function _never(Class, params) {
  return new Class({
    type: "never",
    ...normalizeParams(params)
  });
}
function _lt(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: !1
  });
}
function _lte(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: !0
  });
}
function _gt(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: !1
  });
}
function _gte(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: !0
  });
}
function _multipleOf(value, params) {
  return new $ZodCheckMultipleOf({
    check: "multiple_of",
    ...normalizeParams(params),
    value
  });
}
function _maxLength(maximum, params) {
  return new $ZodCheckMaxLength({
    check: "max_length",
    ...normalizeParams(params),
    maximum
  });
}
function _minLength(minimum, params) {
  return new $ZodCheckMinLength({
    check: "min_length",
    ...normalizeParams(params),
    minimum
  });
}
function _length(length, params) {
  return new $ZodCheckLengthEquals({
    check: "length_equals",
    ...normalizeParams(params),
    length
  });
}
function _regex(pattern, params) {
  return new $ZodCheckRegex({
    check: "string_format",
    format: "regex",
    ...normalizeParams(params),
    pattern
  });
}
function _lowercase(params) {
  return new $ZodCheckLowerCase({
    check: "string_format",
    format: "lowercase",
    ...normalizeParams(params)
  });
}
function _uppercase(params) {
  return new $ZodCheckUpperCase({
    check: "string_format",
    format: "uppercase",
    ...normalizeParams(params)
  });
}
function _includes(includes, params) {
  return new $ZodCheckIncludes({
    check: "string_format",
    format: "includes",
    ...normalizeParams(params),
    includes
  });
}
function _startsWith(prefix, params) {
  return new $ZodCheckStartsWith({
    check: "string_format",
    format: "starts_with",
    ...normalizeParams(params),
    prefix
  });
}
function _endsWith(suffix, params) {
  return new $ZodCheckEndsWith({
    check: "string_format",
    format: "ends_with",
    ...normalizeParams(params),
    suffix
  });
}
function _overwrite(tx) {
  return new $ZodCheckOverwrite({
    check: "overwrite",
    tx
  });
}
function _normalize(form) {
  return _overwrite((input) => input.normalize(form));
}
function _trim() {
  return _overwrite((input) => input.trim());
}
function _toLowerCase() {
  return _overwrite((input) => input.toLowerCase());
}
function _toUpperCase() {
  return _overwrite((input) => input.toUpperCase());
}
function _slugify() {
  return _overwrite((input) => slugify(input));
}
function _array(Class, element, params) {
  return new Class({
    type: "array",
    element,
    ...normalizeParams(params)
  });
}
function _custom(Class, fn, _params) {
  let norm = normalizeParams(_params);
  return norm.abort ?? (norm.abort = !0), new Class({
    type: "custom",
    check: "custom",
    fn,
    ...norm
  });
}
function _refine(Class, fn, _params) {
  return new Class({
    type: "custom",
    check: "custom",
    fn,
    ...normalizeParams(_params)
  });
}
function _superRefine(fn, params) {
  let ch = _check((payload) => (payload.addIssue = (issue2) => {
    if (typeof issue2 === "string")
      payload.issues.push(issue(issue2, payload.value, ch._zod.def));
    else {
      let _issue = issue2;
      if (_issue.fatal)
        _issue.continue = !1;
      if (_issue.code ?? (_issue.code = "custom"), !("input" in _issue))
        _issue.input = payload.value;
      _issue.inst ?? (_issue.inst = ch), _issue.continue ?? (_issue.continue = !ch._zod.def.abort), payload.issues.push(issue(_issue));
    }
  }, fn(payload.value, payload)), params);
  return ch;
}
function _check(fn, params) {
  let ch = new $ZodCheck({
    check: "custom",
    ...normalizeParams(params)
  });
  return ch._zod.check = fn, ch;
}
var init_api = __esm(() => {
  init_checks();
  init_util();
});

// node_modules/zod/v4/core/to-json-schema.js
function assignProps(target, ...sources) {
  for (let source of sources)
    for (let key of Reflect.ownKeys(source))
      if (Object.prototype.propertyIsEnumerable.call(source, key))
        assignProp(target, key, source[key]);
  return target;
}
function initializeContext(params) {
  let target = params?.target ?? "draft-2020-12";
  if (target === "draft-4")
    target = "draft-04";
  if (target === "draft-7")
    target = "draft-07";
  return {
    processors: params.processors ?? {},
    metadataRegistry: params?.metadata ?? globalRegistry,
    target,
    unrepresentable: params?.unrepresentable ?? "throw",
    override: params?.override ?? (() => {}),
    io: params?.io ?? "output",
    counter: 0,
    seen: /* @__PURE__ */ new Map,
    sharedDefsExtractedFor: void 0,
    sharedEmitDoneFor: void 0,
    cycles: params?.cycles ?? "ref",
    reused: params?.reused ?? "inline",
    intersections: [],
    deferred: [],
    external: params?.external ?? void 0
  };
}
function handleUnrepresentable(schema, ctx, json, params, message) {
  let result = typeof ctx.unrepresentable === "function" ? ctx.unrepresentable({ zodSchema: schema, path: params.path, message }) : ctx.unrepresentable;
  if (result === "any")
    return !1;
  if (result === void 0 || result === "throw")
    throw Error(message);
  return Object.assign(json, result), !0;
}
function processSchema(schema, ctx, _params = { path: [], schemaPath: [] }) {
  var _a;
  let def = schema._zod.def, seen = ctx.seen.get(schema);
  if (seen) {
    if (seen.count++, _params.schemaPath.includes(schema))
      seen.cycle = _params.path;
    return seen.schema;
  }
  let result = { schema: {}, count: 1, cycle: void 0, path: _params.path };
  ctx.seen.set(schema, result), ctx.sharedDefsExtractedFor = void 0, ctx.sharedEmitDoneFor = void 0;
  let overrideSchema = schema._zod.toJSONSchema?.();
  if (overrideSchema)
    result.schema = overrideSchema;
  else {
    let params = {
      ..._params,
      schemaPath: [..._params.schemaPath, schema],
      path: _params.path
    };
    if (schema._zod.processJSONSchema)
      schema._zod.processJSONSchema(ctx, result.schema, params);
    else {
      let _json = result.schema, processor = ctx.processors[def.type];
      if (!processor)
        throw Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
      processor(schema, ctx, _json, params);
    }
    let parent = schema._zod.parent;
    if (parent) {
      if (!result.ref)
        result.ref = parent;
      processSchema(parent, ctx, params), ctx.seen.get(parent).isParent = !0;
    }
  }
  let meta = ctx.metadataRegistry.get(schema);
  if (meta)
    assignProps(result.schema, meta);
  if (ctx.io === "input" && isTransforming(schema))
    delete result.schema.examples, delete result.schema.default;
  if (ctx.io === "input" && "_prefault" in result.schema)
    (_a = result.schema).default ?? (_a.default = result.schema._prefault);
  return delete result.schema._prefault, ctx.seen.get(schema).schema;
}
function encodeJSONPointerSegment(segment) {
  return segment.replace(/~/g, "~0").replace(/\//g, "~1");
}
function extractDefs(ctx, schema) {
  let root = ctx.seen.get(schema);
  if (!root)
    throw Error("Unprocessed schema. This is a bug in Zod.");
  if (ctx.external && ctx.sharedDefsExtractedFor === ctx.external)
    return;
  let idToSchema = /* @__PURE__ */ new Map;
  for (let entry of ctx.seen.entries()) {
    let id = ctx.metadataRegistry.get(entry[0])?.id;
    if (id) {
      let existing = idToSchema.get(id);
      if (existing && existing !== entry[0])
        throw Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
      idToSchema.set(id, entry[0]);
    }
  }
  let makeURI = (entry) => {
    let defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
    if (ctx.external) {
      let externalId = ctx.external.registry.get(entry[0])?.id, uriGenerator = ctx.external.uri ?? ((id) => id);
      if (externalId)
        return { ref: uriGenerator(externalId) };
      let id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
      return entry[1].defId = id, { defId: id, ref: `${uriGenerator("__shared")}#/${defsSegment}/${encodeJSONPointerSegment(id)}` };
    }
    let uriPrefix = "#", defUriPrefix = `${uriPrefix}/${defsSegment}/`;
    if (entry[1] === root && !entry[1].schema.id)
      return { ref: uriPrefix };
    let defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
    return { defId, ref: defUriPrefix + encodeJSONPointerSegment(defId) };
  }, extractToDef = (entry) => {
    if (entry[1].schema.$ref)
      return;
    let seen = entry[1], { ref, defId } = makeURI(entry);
    if (seen.def = { ...seen.schema }, defId)
      seen.defId = defId;
    let schema = seen.schema;
    for (let key in schema)
      delete schema[key];
    schema.$ref = ref;
  };
  if (ctx.cycles === "throw")
    for (let entry of ctx.seen.entries()) {
      let seen = entry[1];
      if (seen.cycle)
        throw Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
    }
  for (let entry of ctx.seen.entries()) {
    let seen = entry[1];
    if (schema === entry[0]) {
      extractToDef(entry);
      continue;
    }
    if (ctx.external) {
      let ext = ctx.external.registry.get(entry[0])?.id;
      if (schema !== entry[0] && ext) {
        extractToDef(entry);
        continue;
      }
    }
    if (ctx.metadataRegistry.get(entry[0])?.id) {
      extractToDef(entry);
      continue;
    }
    if (seen.cycle) {
      extractToDef(entry);
      continue;
    }
    if (seen.count > 1) {
      if (ctx.reused === "ref")
        extractToDef(entry);
    }
  }
  if (ctx.external)
    ctx.sharedDefsExtractedFor = ctx.external;
}
function compactTypeUnion(schema) {
  let options = schema.anyOf;
  if (!Array.isArray(options) || options.length === 0 || schema.type !== void 0)
    return;
  let types = [];
  for (let option of options) {
    if (!option || typeof option !== "object")
      return;
    compactTypeUnion(option);
    let keys = Object.keys(option);
    if (keys.length !== 1 || keys[0] !== "type")
      return;
    let type = option.type;
    for (let member of Array.isArray(type) ? type : [type]) {
      if (typeof member !== "string")
        return;
      if (!types.includes(member))
        types.push(member);
    }
  }
  delete schema.anyOf, schema.type = types.length === 1 ? types[0] : types;
}
function undeclaredConstraint(member) {
  let extra = member.additionalProperties;
  if (extra === void 0 || extra === !1 || typeof extra !== "object" || extra === null)
    return null;
  return Object.keys(extra).length ? extra : null;
}
function foldObjects(members) {
  let objects = [];
  for (let member of members) {
    if (typeof member !== "object" || member.type !== "object")
      return null;
    for (let key in member)
      if (!FOLDABLE_KEYS.has(key))
        return null;
    objects.push(member);
  }
  let properties = {}, required = /* @__PURE__ */ new Set;
  for (let object of objects) {
    for (let key in object.properties) {
      if (Object.prototype.hasOwnProperty.call(properties, key))
        continue;
      let parts = [];
      for (let other of objects) {
        let part = other.properties?.[key] ?? undeclaredConstraint(other);
        if (part === null || part === void 0)
          continue;
        if (!parts.some((seen) => JSON.stringify(seen) === JSON.stringify(part)))
          parts.push(part);
      }
      let merged = parts.length === 1 ? parts[0] : foldObjects(parts) ?? { allOf: parts };
      assignProp(properties, key, merged);
    }
    for (let key of object.required ?? [])
      required.add(key);
  }
  let folded = { type: "object", properties };
  if (required.size)
    folded.required = [...required];
  if (objects.every((object) => object.additionalProperties === !1))
    folded.additionalProperties = !1;
  else {
    let constraints = [];
    for (let object of objects) {
      let constraint = undeclaredConstraint(object);
      if (constraint && !constraints.some((seen) => JSON.stringify(seen) === JSON.stringify(constraint)))
        constraints.push(constraint);
    }
    if (constraints.length === 1)
      folded.additionalProperties = constraints[0];
    else if (constraints.length > 1)
      folded.additionalProperties = { allOf: constraints };
  }
  return folded;
}
function foldIntersection(json) {
  let allOf = json.allOf;
  if (!Array.isArray(allOf) || allOf.length < 2)
    return;
  for (let key of FOLDABLE_KEYS)
    if (key in json)
      return;
  let unions = allOf.filter((m) => UNION_KEYS.some((k) => Array.isArray(m[k]))), folded = null;
  if (!unions.length)
    folded = foldObjects(allOf);
  else {
    let union = unions[0], keyword = UNION_KEYS.find((k) => Array.isArray(union[k]));
    if (Object.keys(union).length !== 1)
      return;
    let rest = allOf.filter((m) => m !== union), branches = union[keyword].map((branch) => foldObjects([...rest, branch]));
    if (branches.some((b) => !b))
      return;
    folded = { [keyword]: branches };
  }
  if (!folded)
    return;
  delete json.allOf, assignProps(json, folded);
}
function finalize(ctx, schema) {
  let root = ctx.seen.get(schema);
  if (!root)
    throw Error("Unprocessed schema. This is a bug in Zod.");
  let flattenRef = (zodSchema) => {
    let seen = ctx.seen.get(zodSchema);
    if (seen.ref === null)
      return;
    let schema = seen.def ?? seen.schema, _cached = { ...schema }, ref = seen.ref;
    if (seen.ref = null, ref) {
      flattenRef(ref);
      let refSeen = ctx.seen.get(ref), refSchema = refSeen.schema;
      if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0"))
        schema.allOf = schema.allOf ?? [], schema.allOf.push(refSchema);
      else
        assignProps(schema, refSchema);
      if (assignProps(schema, _cached), zodSchema._zod.parent === ref)
        for (let key in schema) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (!(key in _cached))
            delete schema[key];
        }
      if (refSchema.$ref && refSeen.def)
        for (let key in schema) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (key in refSeen.def && JSON.stringify(schema[key]) === JSON.stringify(refSeen.def[key]))
            delete schema[key];
        }
    }
    let parent = zodSchema._zod.parent;
    if (parent && parent !== ref) {
      flattenRef(parent);
      let parentSeen = ctx.seen.get(parent);
      if (parentSeen?.schema.$ref) {
        if (schema.$ref = parentSeen.schema.$ref, parentSeen.def)
          for (let key in schema) {
            if (key === "$ref" || key === "allOf")
              continue;
            if (key in parentSeen.def && JSON.stringify(schema[key]) === JSON.stringify(parentSeen.def[key]))
              delete schema[key];
          }
      }
    }
    ctx.override({
      zodSchema,
      jsonSchema: schema,
      path: seen.path ?? []
    });
  };
  if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) {
    for (let entry of [...ctx.seen.entries()].reverse())
      flattenRef(entry[0]);
    if (ctx.target !== "openapi-3.0")
      for (let entry of ctx.seen.entries())
        compactTypeUnion(entry[1].def ?? entry[1].schema);
    for (let rewrite of ctx.deferred)
      rewrite();
    if (ctx.intersections.length) {
      let carriers = /* @__PURE__ */ new Map;
      for (let seen of ctx.seen.values())
        for (let json of [seen.schema, seen.def]) {
          let allOf = json?.allOf;
          if (!Array.isArray(allOf))
            continue;
          let existing = carriers.get(allOf);
          if (existing)
            existing.push(json);
          else
            carriers.set(allOf, [json]);
        }
      for (let allOf of ctx.intersections)
        for (let json of carriers.get(allOf) ?? [])
          foldIntersection(json);
    }
  }
  let result = {};
  if (ctx.target === "draft-2020-12")
    result.$schema = "https://json-schema.org/draft/2020-12/schema";
  else if (ctx.target === "draft-07")
    result.$schema = "http://json-schema.org/draft-07/schema#";
  else if (ctx.target === "draft-04")
    result.$schema = "http://json-schema.org/draft-04/schema#";
  else if (ctx.target === "openapi-3.0")
    ;
  if (ctx.external?.uri) {
    let id = ctx.external.registry.get(schema)?.id;
    if (!id)
      throw Error("Schema is missing an `id` property");
    result.$id = ctx.external.uri(id);
  }
  assignProps(result, root.defId ? root.schema : root.def ?? root.schema);
  let rootMetaId = ctx.metadataRegistry.get(schema)?.id;
  if (rootMetaId !== void 0 && result.id === rootMetaId)
    delete result.id;
  let defs = ctx.external?.defs ?? {};
  if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external)
    for (let entry of ctx.seen.entries()) {
      let seen = entry[1];
      if (seen.def && seen.defId) {
        if (seen.def.id === seen.defId)
          delete seen.def.id;
        assignProp(defs, seen.defId, seen.def);
      }
    }
  if (ctx.external)
    ctx.sharedEmitDoneFor = ctx.external;
  if (ctx.external)
    ;
  else if (Object.keys(defs).length > 0)
    if (ctx.target === "draft-2020-12")
      result.$defs = defs;
    else
      result.definitions = defs;
  try {
    let finalized = JSON.parse(JSON.stringify(result));
    return Object.defineProperty(finalized, "~standard", {
      value: {
        ...schema["~standard"],
        jsonSchema: {
          input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
          output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
        }
      },
      enumerable: !1,
      writable: !1
    }), finalized;
  } catch (_err) {
    throw Error("Error converting schema to JSON.");
  }
}
function isTransforming(_schema, _ctx) {
  let ctx = _ctx ?? { seen: /* @__PURE__ */ new Set };
  if (ctx.seen.has(_schema))
    return !1;
  ctx.seen.add(_schema);
  let def = _schema._zod.def;
  if (def.type === "transform")
    return !0;
  if (def.type === "array")
    return isTransforming(def.element, ctx);
  if (def.type === "set")
    return isTransforming(def.valueType, ctx);
  if (def.type === "lazy")
    return isTransforming(def.getter(), ctx);
  if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault" || def.type === "catch")
    return isTransforming(def.innerType, ctx);
  if (def.type === "intersection")
    return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
  if (def.type === "record" || def.type === "map")
    return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
  if (def.type === "pipe") {
    if (_schema._zod.traits.has("$ZodCodec"))
      return !0;
    return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
  }
  if (def.type === "object") {
    for (let key in def.shape)
      if (isTransforming(def.shape[key], ctx))
        return !0;
    return !1;
  }
  if (def.type === "union") {
    for (let option of def.options)
      if (isTransforming(option, ctx))
        return !0;
    return !1;
  }
  if (def.type === "tuple") {
    for (let item of def.items)
      if (isTransforming(item, ctx))
        return !0;
    if (def.rest && isTransforming(def.rest, ctx))
      return !0;
    return !1;
  }
  return !1;
}
var FOLDABLE_KEYS, UNION_KEYS, createToJSONSchemaMethod = (schema, processors = {}) => (params) => {
  let ctx = initializeContext({ ...params, processors });
  return processSchema(schema, ctx), extractDefs(ctx, schema), finalize(ctx, schema);
}, createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
  let { libraryOptions, target } = params ?? {}, ctx = initializeContext({ ...libraryOptions ?? {}, target, io, processors });
  return processSchema(schema, ctx), extractDefs(ctx, schema), finalize(ctx, schema);
};
var init_to_json_schema = __esm(() => {
  init_registries();
  init_util();
  FOLDABLE_KEYS = /* @__PURE__ */ new Set(["type", "properties", "required", "additionalProperties"]), UNION_KEYS = ["oneOf", "anyOf"];
});

// node_modules/zod/v4/core/json-schema-processors.js
function aggregateChecks(schema) {
  let agg = {}, def = schema._zod.def, list = schema._zod.traits.has("$ZodCheck") ? [schema, ...def.checks ?? []] : def.checks ?? [];
  for (let ch of list)
    contributors[ch._zod.def.check]?.(agg, ch._zod.def);
  let bag = schema._zod.bag;
  if (bag.minimum !== void 0)
    narrowMin(agg, "minimum", bag.minimum);
  if (bag.exclusiveMinimum !== void 0)
    narrowMin(agg, "exclusiveMinimum", bag.exclusiveMinimum);
  if (bag.maximum !== void 0)
    narrowMax(agg, "maximum", bag.maximum);
  if (bag.exclusiveMaximum !== void 0)
    narrowMax(agg, "exclusiveMaximum", bag.exclusiveMaximum);
  if (bag.multipleOf !== void 0)
    addDivisor(agg, bag.multipleOf);
  if (bag.format !== void 0) {
    if (agg.format ?? (agg.format = bag.format), bag.format.includes("int"))
      agg.isInt = !0;
  }
  if (bag.mime)
    intersectMime(agg, bag.mime);
  for (let pattern of bag.patterns ?? [])
    addPattern(agg, pattern);
  return agg;
}
function inputOptin(schema) {
  let def = schema._zod.def;
  if (def.type === "pipe" && def.in._zod.traits.has("$ZodTransform"))
    return inputOptin(def.out);
  if (def.type === "catch")
    return inputOptin(def.innerType);
  return schema._zod.optin;
}
function stringifyKeyNames(bySchema, json, visited) {
  if (json.$ref) {
    if (visited.has(json))
      return json;
    visited.add(json);
    let def = bySchema.get(json)?.def;
    if (!def)
      return json;
    let inlined = stringifyKeyNames(bySchema, def, visited);
    return inlined === def ? json : inlined;
  }
  for (let keyword of ["anyOf", "oneOf"]) {
    let branches = json[keyword];
    if (!Array.isArray(branches))
      continue;
    let mapped = branches.map((branch) => stringifyKeyNames(bySchema, branch, visited));
    if (mapped.some((branch, i) => branch !== branches[i]))
      json = { ...json, [keyword]: mapped };
  }
  let types = Array.isArray(json.type) ? json.type : [json.type], numericType = !types.includes("string") && types.some((t) => t === "number" || t === "integer"), values = json.enum ?? (json.const !== void 0 ? [json.const] : void 0);
  if (!numericType && !values?.some((v) => typeof v === "number"))
    return json;
  let { minimum, maximum, exclusiveMinimum, exclusiveMaximum, multipleOf, format, id, ...rest } = json;
  if (rest.enum)
    rest.enum = rest.enum.map((v) => typeof v === "number" ? String(v) : v);
  else if (typeof rest.const === "number")
    rest.const = String(rest.const);
  if (!numericType)
    return rest;
  if (rest.type = "string", !values)
    rest.pattern = (types.includes("number") ? number : integer).source;
  return rest;
}
function rewriteKeyNames(ctx) {
  let bySchema = /* @__PURE__ */ new Map;
  for (let entry of ctx.seen.values())
    if (entry.def && !bySchema.has(entry.schema))
      bySchema.set(entry.schema, entry);
  let rewrites = /* @__PURE__ */ new Map;
  for (let record of pendingRecords.get(ctx) ?? []) {
    let seen = ctx.seen.get(record), names = (seen?.def ?? seen?.schema)?.propertyNames;
    if (!names || names === !0 || rewrites.has(names))
      continue;
    let rewritten = stringifyKeyNames(bySchema, names, /* @__PURE__ */ new Set);
    if (rewritten !== names)
      rewrites.set(names, rewritten);
  }
  if (!rewrites.size)
    return;
  for (let entry of ctx.seen.values())
    for (let carrier of [entry.schema, entry.def]) {
      let rewritten = carrier && rewrites.get(carrier.propertyNames);
      if (rewritten)
        carrier.propertyNames = rewritten;
    }
}
function serializeDefaultValue(value, schema, ctx, json, params) {
  let unrepresentable = !1, serialized = JSON.stringify(value, (_, val) => {
    if (typeof val !== "bigint")
      return val;
    return unrepresentable = !0, null;
  });
  if (!unrepresentable)
    return JSON.parse(serialized);
  return handleUnrepresentable(schema, ctx, json, params, "BigInt defaults cannot be represented in JSON Schema"), UNREPRESENTABLE_DEFAULT;
}
function toJSONSchema(input, params) {
  if ("_idmap" in input) {
    let registry = input, ctx = initializeContext({ ...params, processors: allProcessors }), defs = {};
    for (let entry of registry._idmap.entries()) {
      let [_, schema] = entry;
      processSchema(schema, ctx);
    }
    let schemas = {}, external = {
      registry,
      uri: params?.uri,
      defs
    };
    ctx.external = external;
    for (let entry of registry._idmap.entries()) {
      let [key, schema] = entry;
      extractDefs(ctx, schema), assignProp(schemas, key, finalize(ctx, schema));
    }
    if (Object.keys(defs).length > 0) {
      let defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
      schemas.__shared = {
        [defsSegment]: defs
      };
    }
    return { schemas };
  }
  let ctx = initializeContext({ ...params, processors: allProcessors });
  return processSchema(input, ctx), extractDefs(ctx, input), finalize(ctx, input);
}
var narrowMin = (agg, key, value) => {
  if (agg[key] === void 0 || value > agg[key])
    agg[key] = value;
}, narrowMax = (agg, key, value) => {
  if (agg[key] === void 0 || value < agg[key])
    agg[key] = value;
}, narrowBoth = (agg, value) => {
  narrowMin(agg, "minimum", value), narrowMax(agg, "maximum", value);
}, addDivisor = (agg, value) => {
  if (agg.multipleOf ?? (agg.multipleOf = []), !agg.multipleOf.includes(value))
    agg.multipleOf.push(value);
}, addPattern = (agg, pattern) => {
  agg.patterns ?? (agg.patterns = /* @__PURE__ */ new Set), agg.patterns.add(pattern);
}, intersectMime = (agg, mime) => {
  agg.mime = agg.mime ? agg.mime.filter((m) => mime.includes(m)) : [...mime];
}, setFormat = (agg, format) => {
  if (agg.format = format, format.includes("int"))
    agg.isInt = !0;
}, minContributor = (agg, def) => narrowMin(agg, "minimum", def.minimum), maxContributor = (agg, def) => narrowMax(agg, "maximum", def.maximum), formatContributor = (ranges) => (agg, def) => {
  setFormat(agg, def.format);
  let [minimum, maximum] = ranges[def.format];
  narrowMin(agg, "minimum", minimum), narrowMax(agg, "maximum", maximum);
}, contributors, formatMap, exactPatterns, exactPattern = (p) => exactPatterns.get(p) ?? p, stringProcessor = (schema, ctx, _json, _params) => {
  let json = _json;
  json.type = "string";
  let { minimum, maximum, format, patterns, contentEncoding, laxFormat } = aggregateChecks(schema);
  if (typeof minimum === "number")
    json.minLength = minimum;
  if (typeof maximum === "number")
    json.maxLength = maximum;
  if (format) {
    if (json.format = formatMap[format] ?? format, json.format === "")
      delete json.format;
    if (format === "time" || laxFormat)
      delete json.format;
  }
  if (contentEncoding)
    json.contentEncoding = contentEncoding;
  if (patterns && patterns.size > 0) {
    let patternList = [...patterns].map(exactPattern);
    if (patternList.length === 1)
      json.pattern = patternList[0].source;
    else if (patternList.length > 1)
      json.allOf = [
        ...patternList.map((regex) => ({
          ...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
          pattern: regex.source
        }))
      ];
  }
}, numberProcessor = (schema, ctx, _json, params) => {
  let json = _json, { minimum, maximum, multipleOf, exclusiveMaximum, exclusiveMinimum, isInt } = aggregateChecks(schema);
  json.type = isInt ? "integer" : "number";
  let exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY), exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY), legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
  if (exMin)
    if (legacy)
      json.minimum = exclusiveMinimum, json.exclusiveMinimum = !0;
    else
      json.exclusiveMinimum = exclusiveMinimum;
  else if (typeof minimum === "number")
    json.minimum = minimum;
  if (exMax)
    if (legacy)
      json.maximum = exclusiveMaximum, json.exclusiveMaximum = !0;
    else
      json.exclusiveMaximum = exclusiveMaximum;
  else if (typeof maximum === "number")
    json.maximum = maximum;
  if (multipleOf) {
    let divisors = /* @__PURE__ */ new Set;
    for (let divisor of multipleOf)
      if (Number.isFinite(divisor) && divisor !== 0)
        divisors.add(Math.abs(divisor));
      else
        handleUnrepresentable(schema, ctx, json, params, `A multipleOf divisor of ${divisor} cannot be represented in JSON Schema`);
    let [first, ...rest] = divisors;
    if (first !== void 0)
      json.multipleOf = first;
    if (rest.length)
      json.allOf = [...json.allOf ?? [], ...rest.map((m) => ({ multipleOf: m }))];
  }
}, booleanProcessor = (_schema, _ctx, json, _params) => {
  json.type = "boolean";
}, bigintProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "BigInt cannot be represented in JSON Schema");
}, symbolProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Symbols cannot be represented in JSON Schema");
}, nullProcessor = (_schema, ctx, json, _params) => {
  if (ctx.target === "openapi-3.0")
    json.type = "string", json.nullable = !0, json.enum = [null];
  else
    json.type = "null";
}, undefinedProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Undefined cannot be represented in JSON Schema");
}, voidProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Void cannot be represented in JSON Schema");
}, neverProcessor = (_schema, _ctx, json, _params) => {
  json.not = {};
}, anyProcessor = (_schema, _ctx, _json, _params) => {}, unknownProcessor = (_schema, _ctx, _json, _params) => {}, dateProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Date cannot be represented in JSON Schema");
}, enumProcessor = (schema, _ctx, json, _params) => {
  let def = schema._zod.def, values = getEnumValues(def.entries);
  if (values.length === 0) {
    json.not = {};
    return;
  }
  if (values.every((v) => typeof v === "number"))
    json.type = "number";
  if (values.every((v) => typeof v === "string"))
    json.type = "string";
  json.enum = values;
}, literalProcessor = (schema, ctx, json, params) => {
  let def = schema._zod.def;
  if (def.values.length === 0) {
    json.not = {};
    return;
  }
  let vals = [];
  for (let val of def.values)
    if (val === void 0) {
      if (handleUnrepresentable(schema, ctx, json, params, "Literal `undefined` cannot be represented in JSON Schema"))
        return;
    } else if (typeof val === "bigint") {
      if (handleUnrepresentable(schema, ctx, json, params, "BigInt literals cannot be represented in JSON Schema"))
        return;
      vals.push(Number(val));
    } else
      vals.push(val);
  if (vals.length === 0)
    ;
  else if (vals.length === 1) {
    let val = vals[0];
    if (json.type = val === null ? "null" : typeof val, ctx.target === "draft-04" || ctx.target === "openapi-3.0")
      json.enum = [val];
    else
      json.const = val;
  } else {
    if (vals.every((v) => typeof v === "number"))
      json.type = "number";
    if (vals.every((v) => typeof v === "string"))
      json.type = "string";
    if (vals.every((v) => typeof v === "boolean"))
      json.type = "boolean";
    if (vals.every((v) => v === null))
      json.type = "null";
    json.enum = vals;
  }
}, nanProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "NaN cannot be represented in JSON Schema");
}, templateLiteralProcessor = (schema, _ctx, json, _params) => {
  let _json = json, pattern = schema._zod.pattern;
  if (!pattern)
    throw Error("Pattern not found in template literal");
  _json.type = "string", _json.pattern = pattern.source;
}, fileProcessor = (schema, _ctx, json, _params) => {
  let _json = json;
  _json.type = "string", _json.format = "binary", _json.contentEncoding = "binary";
  let { minimum, maximum, mime } = aggregateChecks(schema);
  if (minimum !== void 0)
    _json.minLength = minimum;
  if (maximum !== void 0)
    _json.maxLength = maximum;
  if (!mime)
    return;
  if (mime.length === 0)
    _json.not = {};
  else if (mime.length === 1)
    _json.contentMediaType = mime[0];
  else
    _json.anyOf = mime.map((m) => ({ contentMediaType: m }));
}, successProcessor = (_schema, _ctx, json, _params) => {
  json.type = "boolean";
}, customProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Custom types cannot be represented in JSON Schema");
}, functionProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Function types cannot be represented in JSON Schema");
}, transformProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Transforms cannot be represented in JSON Schema");
}, mapProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Map cannot be represented in JSON Schema");
}, setProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Set cannot be represented in JSON Schema");
}, arrayProcessor = (schema, ctx, _json, params) => {
  let json = _json, def = schema._zod.def, { minimum, maximum } = aggregateChecks(schema);
  if (typeof minimum === "number")
    json.minItems = minimum;
  if (typeof maximum === "number")
    json.maxItems = maximum;
  json.type = "array", json.items = processSchema(def.element, ctx, {
    ...params,
    path: [...params.path, "items"]
  });
}, objectProcessor = (schema, ctx, _json, params) => {
  let json = _json, def = schema._zod.def, shape = def.shape;
  if (Object.getOwnPropertySymbols(shape).length && handleUnrepresentable(schema, ctx, json, params, "Symbol keys cannot be represented in JSON Schema"))
    return;
  json.type = "object", json.properties = {};
  for (let key in shape)
    assignProp(json.properties, key, processSchema(shape[key], ctx, {
      ...params,
      path: [...params.path, "properties", key]
    }));
  let requiredKeys = [];
  for (let key of Object.keys(shape)) {
    let field = def.shape[key];
    if (ctx.io === "input" ? inputOptin(field) === void 0 : field._zod.optout === void 0)
      requiredKeys.push(key);
  }
  if (requiredKeys.length > 0)
    json.required = requiredKeys;
  if (def.catchall?._zod.def.type === "never")
    json.additionalProperties = !1;
  else if (!def.catchall) {
    if (ctx.io === "output")
      json.additionalProperties = !1;
  } else if (def.catchall)
    json.additionalProperties = processSchema(def.catchall, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
}, unionProcessor = (schema, ctx, json, params) => {
  let def = schema._zod.def, isExclusive = def.inclusive === !1, options = def.options.map((x, i) => processSchema(x, ctx, {
    ...params,
    path: [...params.path, isExclusive ? "oneOf" : "anyOf", i]
  }));
  if (isExclusive)
    json.oneOf = options;
  else
    json.anyOf = options;
}, intersectionProcessor = (schema, ctx, json, params) => {
  let def = schema._zod.def, a = processSchema(def.left, ctx, {
    ...params,
    path: [...params.path, "allOf", 0]
  }), b = processSchema(def.right, ctx, {
    ...params,
    path: [...params.path, "allOf", 1]
  }), isSimpleIntersection = (val) => ("allOf" in val) && Object.keys(val).length === 1, allOf = [
    ...isSimpleIntersection(a) ? a.allOf : [a],
    ...isSimpleIntersection(b) ? b.allOf : [b]
  ];
  json.allOf = allOf, ctx.intersections.push(allOf);
}, tupleProcessor = (schema, ctx, _json, params) => {
  let json = _json, def = schema._zod.def;
  json.type = "array";
  let prefixPath = ctx.target === "draft-2020-12" ? "prefixItems" : "items", restPath = ctx.target === "draft-2020-12" ? "items" : ctx.target === "openapi-3.0" ? "items" : "additionalItems", prefixItems = def.items.map((x, i) => processSchema(x, ctx, {
    ...params,
    path: [...params.path, prefixPath, i]
  })), rest = def.rest ? processSchema(def.rest, ctx, {
    ...params,
    path: [...params.path, restPath, ...ctx.target === "openapi-3.0" ? [def.items.length] : []]
  }) : null, minItems = def.items.length;
  while (minItems > 0) {
    let item = def.items[minItems - 1];
    if (!(ctx.io === "input" ? inputOptin(item) !== void 0 : item._zod.optout === "optional"))
      break;
    minItems--;
  }
  let maxItems = def.items.length, isClosed = !def.rest;
  if (ctx.target === "draft-2020-12") {
    if (json.prefixItems = prefixItems, isClosed)
      json.items = !1;
    else if (rest)
      json.items = rest;
    if (minItems > 0)
      json.minItems = minItems;
    if (isClosed)
      json.maxItems = maxItems;
  } else if (ctx.target === "openapi-3.0") {
    if (json.items = {
      anyOf: prefixItems
    }, rest)
      json.items.anyOf.push(rest);
    if (minItems > 0)
      json.minItems = minItems;
    if (isClosed)
      json.maxItems = maxItems;
  } else {
    if (json.items = prefixItems, isClosed)
      json.additionalItems = !1;
    else if (rest)
      json.additionalItems = rest;
    if (minItems > 0)
      json.minItems = minItems;
    if (isClosed)
      json.maxItems = maxItems;
  }
  let { minimum, maximum } = aggregateChecks(schema);
  if (typeof minimum === "number")
    json.minItems = minimum;
  if (typeof maximum === "number")
    json.maxItems = maximum;
}, pendingRecords, recordProcessor = (schema, ctx, _json, params) => {
  let json = _json, def = schema._zod.def;
  json.type = "object";
  let keyType = def.keyType, patterns = aggregateChecks(keyType).patterns;
  if (def.mode === "loose" && patterns && patterns.size > 0) {
    let valueSchema = processSchema(def.valueType, ctx, {
      ...params,
      path: [...params.path, "patternProperties", "*"]
    });
    json.patternProperties = {};
    for (let pattern of patterns)
      assignProp(json.patternProperties, exactPattern(pattern).source, valueSchema);
  } else {
    if (ctx.target === "draft-07" || ctx.target === "draft-2020-12") {
      json.propertyNames = processSchema(def.keyType, ctx, {
        ...params,
        path: [...params.path, "propertyNames"]
      });
      let pending = pendingRecords.get(ctx);
      if (!pending)
        pending = [], pendingRecords.set(ctx, pending), ctx.deferred.push(() => rewriteKeyNames(ctx));
      pending.push(schema);
    }
    json.additionalProperties = processSchema(def.valueType, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
  }
  let keyValues = keyType._zod.values, omittableOnInput = ctx.io === "input" && inputOptin(def.valueType) !== void 0;
  if (keyValues && !def.partial && !omittableOnInput) {
    let validKeyValues = [...keyValues].filter((v) => typeof v === "string" || typeof v === "number");
    if (validKeyValues.length > 0)
      json.required = validKeyValues.map(String);
  }
}, nullableProcessor = (schema, ctx, json, params) => {
  let def = schema._zod.def, inner = processSchema(def.innerType, ctx, params), seen = ctx.seen.get(schema);
  if (ctx.target === "openapi-3.0")
    seen.ref = def.innerType, json.nullable = !0;
  else
    json.anyOf = [inner, { type: "null" }];
}, nonoptionalProcessor = (schema, ctx, _json, params) => {
  let def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  let seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
}, UNREPRESENTABLE_DEFAULT, defaultProcessor = (schema, ctx, json, params) => {
  let def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  let seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  let value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
  if (value !== UNREPRESENTABLE_DEFAULT)
    json.default = value;
}, prefaultProcessor = (schema, ctx, json, params) => {
  let def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  let seen = ctx.seen.get(schema);
  if (seen.ref = def.innerType, ctx.io !== "input")
    return;
  let value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
  if (value !== UNREPRESENTABLE_DEFAULT)
    json._prefault = value;
}, catchProcessor = (schema, ctx, json, params) => {
  let def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  let seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  let catchValue;
  try {
    catchValue = def.catchValue(void 0);
  } catch {
    handleUnrepresentable(schema, ctx, json, params, "Dynamic catch values are not supported in JSON Schema");
    return;
  }
  json.default = catchValue;
}, pipeProcessor = (schema, ctx, _json, params) => {
  let def = schema._zod.def, inIsTransform = def.in._zod.traits.has("$ZodTransform"), innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
  processSchema(innerType, ctx, params);
  let seen = ctx.seen.get(schema);
  seen.ref = innerType;
}, readonlyProcessor = (schema, ctx, json, params) => {
  let def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  let seen = ctx.seen.get(schema);
  seen.ref = def.innerType, json.readOnly = !0;
}, promiseProcessor = (schema, ctx, _json, params) => {
  let def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  let seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
}, optionalProcessor = (schema, ctx, _json, params) => {
  let def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  let seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
}, lazyProcessor = (schema, ctx, _json, params) => {
  let innerType = schema._zod.innerType;
  processSchema(innerType, ctx, params);
  let seen = ctx.seen.get(schema);
  seen.ref = innerType;
}, allProcessors;
var init_json_schema_processors = __esm(() => {
  init_regexes();
  init_schemas();
  init_to_json_schema();
  init_util();
  contributors = {
    greater_than: (agg, def) => narrowMin(agg, def.inclusive ? "minimum" : "exclusiveMinimum", def.value),
    less_than: (agg, def) => narrowMax(agg, def.inclusive ? "maximum" : "exclusiveMaximum", def.value),
    multiple_of: (agg, def) => addDivisor(agg, def.value),
    number_format: formatContributor(NUMBER_FORMAT_RANGES),
    bigint_format: formatContributor(BIGINT_FORMAT_RANGES),
    min_length: minContributor,
    max_length: maxContributor,
    length_equals: (agg, def) => narrowBoth(agg, def.length),
    min_size: minContributor,
    max_size: maxContributor,
    size_equals: (agg, def) => narrowBoth(agg, def.size),
    string_format: (agg, def) => {
      if (setFormat(agg, def.format), def.pattern)
        addPattern(agg, def.pattern);
      if (def.format === "base64" || def.format === "base64url")
        agg.contentEncoding = def.format;
      if (def.local || def.precision === -1)
        agg.laxFormat = !0;
    },
    mime_type: (agg, def) => intersectMime(agg, def.mime)
  };
  formatMap = {
    guid: "uuid",
    url: "uri",
    datetime: "date-time",
    json_string: "json-string",
    regex: ""
  }, exactPatterns = /* @__PURE__ */ new Map([
    [base64Charset, base64],
    [base64urlCharset, base64url]
  ]);
  pendingRecords = /* @__PURE__ */ new WeakMap;
  UNREPRESENTABLE_DEFAULT = Symbol();
  allProcessors = {
    string: stringProcessor,
    number: numberProcessor,
    boolean: booleanProcessor,
    bigint: bigintProcessor,
    symbol: symbolProcessor,
    null: nullProcessor,
    undefined: undefinedProcessor,
    void: voidProcessor,
    never: neverProcessor,
    any: anyProcessor,
    unknown: unknownProcessor,
    date: dateProcessor,
    enum: enumProcessor,
    literal: literalProcessor,
    nan: nanProcessor,
    template_literal: templateLiteralProcessor,
    file: fileProcessor,
    success: successProcessor,
    custom: customProcessor,
    function: functionProcessor,
    transform: transformProcessor,
    map: mapProcessor,
    set: setProcessor,
    array: arrayProcessor,
    object: objectProcessor,
    union: unionProcessor,
    intersection: intersectionProcessor,
    tuple: tupleProcessor,
    record: recordProcessor,
    nullable: nullableProcessor,
    nonoptional: nonoptionalProcessor,
    default: defaultProcessor,
    prefault: prefaultProcessor,
    catch: catchProcessor,
    pipe: pipeProcessor,
    readonly: readonlyProcessor,
    promise: promiseProcessor,
    optional: optionalProcessor,
    lazy: lazyProcessor
  };
});

// node_modules/zod/v4/core/json-schema.js
var init_json_schema = () => {};

// node_modules/zod/v4/core/index.js
var init_core2 = __esm(() => {
  init_util();
  init_regexes();
  init_locales();
  init_json_schema();
  init_core();
  init_parse();
  init_errors();
  init_schemas();
  init_memoizer();
  init_checks();
  init_versions();
  init_registries();
  init_compile();
  init_api();
  init_to_json_schema();
});

// node_modules/zod/v4/classic/checks.js
var init_checks2 = __esm(() => {
  init_core2();
});

// node_modules/zod/v4/classic/errors.js
function _lazyMethod(proto, key, make) {
  Object.defineProperty(proto, key, {
    configurable: !0,
    enumerable: !1,
    get() {
      let value = make(this);
      return Object.defineProperty(this, key, { value, configurable: !0, writable: !0 }), value;
    },
    set(value) {
      Object.defineProperty(this, key, { value, configurable: !0, writable: !0 });
    }
  });
}
var _installedErrorProtos, initializer2 = (inst, issues) => {
  $ZodError.init(inst, issues), inst.name = "ZodError";
  let proto = Object.getPrototypeOf(inst);
  if (_installedErrorProtos.has(proto))
    return;
  _installedErrorProtos.add(proto), _lazyMethod(proto, "format", (self) => (mapper) => formatError(self, mapper)), _lazyMethod(proto, "flatten", (self) => (mapper) => flattenError(self, mapper)), _lazyMethod(proto, "addIssue", (self) => (issue) => {
    self.issues.push(issue), self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
  }), _lazyMethod(proto, "addIssues", (self) => (issues) => {
    self.issues.push(...issues), self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
  }), Object.defineProperty(proto, "isEmpty", {
    configurable: !0,
    enumerable: !1,
    get() {
      return this.issues.length === 0;
    }
  });
}, ZodRealError;
var init_errors2 = __esm(() => {
  init_core2();
  init_core2();
  init_util();
  _installedErrorProtos = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
  ZodRealError = /* @__PURE__ */ $constructor("ZodError", initializer2, void 0, {
    Parent: Error
  });
});

// node_modules/zod/v4/classic/parse.js
var parse5, parseAsync2, safeParse3, safeParseAsync3, encode2, decode2, encodeAsync2, decodeAsync2, safeEncode2, safeDecode2, safeEncodeAsync2, safeDecodeAsync2;
var init_parse2 = __esm(() => {
  init_core2();
  init_errors2();
  init_core2();
  parse5 = /* @__PURE__ */ _parse(ZodRealError), parseAsync2 = /* @__PURE__ */ _parseAsync(ZodRealError), safeParse3 = /* @__PURE__ */ _safeParse(ZodRealError), safeParseAsync3 = /* @__PURE__ */ _safeParseAsync(ZodRealError), encode2 = /* @__PURE__ */ _encode(ZodRealError), decode2 = /* @__PURE__ */ _decode(ZodRealError), encodeAsync2 = /* @__PURE__ */ _encodeAsync(ZodRealError), decodeAsync2 = /* @__PURE__ */ _decodeAsync(ZodRealError), safeEncode2 = /* @__PURE__ */ _safeEncode(ZodRealError), safeDecode2 = /* @__PURE__ */ _safeDecode(ZodRealError), safeEncodeAsync2 = /* @__PURE__ */ _safeEncodeAsync(ZodRealError), safeDecodeAsync2 = /* @__PURE__ */ _safeDecodeAsync(ZodRealError);
});

// node_modules/zod/v4/classic/schemas.js
function _ensureDefaultLocale() {
  if (!globalConfig.localeError)
    config(en_default2());
}
function _ensureDefaultMemoizer() {
  if (!globalConfig.memoizer)
    config({ memoizer: memoizer() });
}
function string2(params) {
  return _string(ZodString2, params);
}
function number2(params) {
  return _number(ZodNumber2, params);
}
function int(params) {
  return _int(ZodNumberFormat, params);
}
function boolean2(params) {
  return _boolean(ZodBoolean2, params);
}
function _null3(params) {
  return _null2(ZodNull2, params);
}
function any() {
  return _any(ZodAny2);
}
function unknown() {
  return _unknown(ZodUnknown2);
}
function never(params) {
  return _never(ZodNever2, params);
}
function array(element, params) {
  return _array(ZodArray2, element, params);
}
function object2(shape, params) {
  let def = {
    type: "object",
    shape: shape ?? {},
    ...normalizeParams(params)
  };
  return new ZodObject2(def);
}
function looseObject(shape, params) {
  return new ZodObject2({
    type: "object",
    shape,
    catchall: unknown(),
    ...normalizeParams(params)
  });
}
function union(options, params) {
  return new ZodUnion2({
    type: "union",
    options,
    ...normalizeParams(params)
  });
}
function discriminatedUnion(discriminator, options, params) {
  return new ZodDiscriminatedUnion2({
    type: "union",
    options,
    discriminator,
    ...normalizeParams(params)
  });
}
function intersection(left, right) {
  return new ZodIntersection2({
    type: "intersection",
    left,
    right
  });
}
function record(keyType, valueType, params) {
  if (!valueType || !valueType._zod)
    return new ZodRecord2({
      type: "record",
      keyType: string2(),
      valueType: keyType,
      ...normalizeParams(valueType)
    });
  return new ZodRecord2({
    type: "record",
    keyType,
    valueType,
    ...normalizeParams(params)
  });
}
function _enum(values, params) {
  let entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
  return new ZodEnum2({
    type: "enum",
    entries,
    ...normalizeParams(params)
  });
}
function literal(value, params) {
  return new ZodLiteral2({
    type: "literal",
    values: Array.isArray(value) ? value : [value],
    ...normalizeParams(params)
  });
}
function transform(fn) {
  return new ZodTransform({
    type: "transform",
    transform: fn
  });
}
function optional(innerType) {
  return new ZodOptional2({
    type: "optional",
    innerType
  });
}
function exactOptional(innerType) {
  return new ZodExactOptional({
    type: "optional",
    innerType
  });
}
function nullable(innerType) {
  return new ZodNullable2({
    type: "nullable",
    innerType
  });
}
function _default(innerType, defaultValue) {
  return new ZodDefault2({
    type: "default",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
    }
  });
}
function prefault(innerType, defaultValue) {
  return new ZodPrefault({
    type: "prefault",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
    }
  });
}
function nonoptional(innerType, params) {
  return new ZodNonOptional({
    type: "nonoptional",
    innerType,
    ...normalizeParams(params)
  });
}
function _catch(innerType, catchValue) {
  return new ZodCatch2({
    type: "catch",
    innerType,
    catchValue: typeof catchValue === "function" ? catchValue : constantCatch(catchValue)
  });
}
function pipe(in_, out) {
  return new ZodPipe({
    type: "pipe",
    in: in_,
    out
  });
}
function readonly(innerType) {
  return new ZodReadonly2({
    type: "readonly",
    innerType
  });
}
function custom(fn, _params) {
  return _custom(ZodCustom, fn ?? (() => !0), _params);
}
function refine(fn, _params = {}) {
  return _refine(ZodCustom, fn, _params);
}
function superRefine(fn, params) {
  return _superRefine(fn, params);
}
function preprocess(fn, schema) {
  return new ZodPreprocess({
    type: "pipe",
    in: transform(fn),
    out: schema
  });
}
var ZodType2, _ZodString, ZodString2, ZodStringFormat, ZodISODateTime, ZodISODate, ZodISOTime, ZodISODuration, ZodEmail, ZodGUID, ZodUUID, ZodURL, ZodEmoji, ZodNanoID, ZodCUID, ZodCUID2, ZodULID, ZodXID, ZodKSUID, ZodIPv4, ZodIPv6, ZodCIDRv4, ZodCIDRv6, ZodBase64, ZodBase64URL, ZodE164, ZodJWT, ZodNumber2, ZodNumberFormat, ZodBoolean2, ZodNull2, ZodAny2, ZodUnknown2, ZodNever2, ZodArray2, ZodObject2, ZodUnion2, ZodDiscriminatedUnion2, ZodIntersection2, ZodRecord2, ZodEnum2, ZodLiteral2, ZodTransform, ZodOptional2, ZodExactOptional, ZodNullable2, ZodDefault2, ZodPrefault, ZodNonOptional, ZodCatch2, ZodPipe, ZodPreprocess, ZodReadonly2, ZodCustom;
var init_schemas2 = __esm(() => {
  init_core2();
  init_core2();
  init_json_schema_processors();
  init_to_json_schema();
  init_en();
  init_checks2();
  init_parse2();
  ZodType2 = /* @__PURE__ */ $constructor("ZodType", (inst, def) => (_ensureDefaultLocale(), $ZodType.init(inst, def), inst.def = def, inst.type = def.type, inst), {
    check(...chks) {
      let def = this.def;
      return this.clone(mergeDefs(def, {
        checks: [
          ...def.checks ?? [],
          ...chks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
        ]
      }), { parent: !0 });
    },
    with(...chks) {
      return this.check(...chks);
    },
    clone(def, params) {
      return clone(this, def, params);
    },
    brand() {
      return this;
    },
    register(reg, meta) {
      return reg.add(this, meta), this;
    },
    refine(check, params) {
      return this.check(refine(check, params));
    },
    superRefine(refinement, params) {
      return this.check(superRefine(refinement, params));
    },
    overwrite(fn) {
      return this.check(_overwrite(fn));
    },
    optional() {
      return optional(this);
    },
    exactOptional() {
      return exactOptional(this);
    },
    nullable() {
      return nullable(this);
    },
    nullish() {
      return optional(nullable(this));
    },
    nonoptional(params) {
      return nonoptional(this, params);
    },
    array() {
      return array(this);
    },
    or(arg) {
      return union([this, arg]);
    },
    and(arg) {
      return intersection(this, arg);
    },
    transform(tx) {
      return pipe(this, transform(tx));
    },
    default(d) {
      return _default(this, d);
    },
    prefault(d) {
      return prefault(this, d);
    },
    catch(params) {
      return _catch(this, params);
    },
    pipe(target) {
      return pipe(this, target);
    },
    readonly() {
      return readonly(this);
    },
    describe(description) {
      let cl = this.clone();
      return globalRegistry.add(cl, { description }), cl;
    },
    meta(...args) {
      if (args.length === 0)
        return globalRegistry.get(this);
      let cl = this.clone();
      return globalRegistry.add(cl, args[0]), cl;
    },
    isOptional() {
      return this.safeParse(void 0).success;
    },
    isNullable() {
      return this.safeParse(null).success;
    },
    apply(fn, ...args) {
      return args.length === 0 ? fn(this) : fn(this, ...args);
    },
    get "~standard"() {
      return hide(this, "~standard", {
        ...standardProps(this),
        jsonSchema: {
          input: createStandardJSONSchemaMethod(this, "input"),
          output: createStandardJSONSchemaMethod(this, "output")
        }
      });
    },
    set "~standard"(value) {
      own(this, "~standard", value);
    },
    parse: function _parse(data, params) {
      return parse5(this, data, params, { callee: _parse });
    },
    parseAsync: async function _parseAsync(data, params) {
      return await parseAsync2(this, data, params, { callee: _parseAsync });
    },
    safeParse(data, params) {
      return safeParse3(this, data, params);
    },
    async safeParseAsync(data, params) {
      return safeParseAsync3(this, data, params);
    },
    get spa() {
      return this?.safeParseAsync;
    },
    set spa(value) {
      own(this, "spa", value);
    },
    validate(data, params) {
      return validate(this, data, params);
    },
    validateAsync(data, params) {
      return validateAsync(this, data, params);
    },
    encode: function _encode(data, params) {
      return encode2(this, data, params, { callee: _encode });
    },
    decode: function _decode(data, params) {
      return decode2(this, data, params, { callee: _decode });
    },
    encodeAsync: async function _encodeAsync(data, params) {
      return await encodeAsync2(this, data, params, { callee: _encodeAsync });
    },
    decodeAsync: async function _decodeAsync(data, params) {
      return await decodeAsync2(this, data, params, { callee: _decodeAsync });
    },
    safeEncode(data, params) {
      return safeEncode2(this, data, params);
    },
    safeDecode(data, params) {
      return safeDecode2(this, data, params);
    },
    async safeEncodeAsync(data, params) {
      return safeEncodeAsync2(this, data, params);
    },
    async safeDecodeAsync(data, params) {
      return safeDecodeAsync2(this, data, params);
    },
    toJSONSchema(params) {
      return createToJSONSchemaMethod(this, {})(params);
    },
    get description() {
      return globalRegistry.get(this)?.description;
    },
    get _def() {
      return this._zod.def;
    }
  }), _ZodString = /* @__PURE__ */ $constructor("_ZodString", (inst, def) => {
    $ZodString.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
  }, /* @__PURE__ */ derived({
    format: (inst) => aggregateChecks(inst).format ?? null,
    minLength: (inst) => aggregateChecks(inst).minimum ?? null,
    maxLength: (inst) => aggregateChecks(inst).maximum ?? null
  }, {
    regex(...args) {
      return this.check(_regex(...args));
    },
    includes(...args) {
      return this.check(_includes(...args));
    },
    startsWith(...args) {
      return this.check(_startsWith(...args));
    },
    endsWith(...args) {
      return this.check(_endsWith(...args));
    },
    min(...args) {
      return this.check(_minLength(...args));
    },
    max(...args) {
      return this.check(_maxLength(...args));
    },
    length(...args) {
      return this.check(_length(...args));
    },
    nonempty(...args) {
      return this.check(_minLength(1, ...args));
    },
    lowercase(params) {
      return this.check(_lowercase(params));
    },
    uppercase(params) {
      return this.check(_uppercase(params));
    },
    trim() {
      return this.check(_trim());
    },
    normalize(...args) {
      return this.check(_normalize(...args));
    },
    toLowerCase() {
      return this.check(_toLowerCase());
    },
    toUpperCase() {
      return this.check(_toUpperCase());
    },
    slugify() {
      return this.check(_slugify());
    }
  })), ZodString2 = /* @__PURE__ */ $constructor("ZodString", (inst, def) => {
    $ZodString.init(inst, def), _ZodString.init(inst, def);
  }, {
    email(params) {
      return this.check(_email(ZodEmail, params));
    },
    url(params) {
      return this.check(_url(ZodURL, params));
    },
    jwt(params) {
      return this.check(_jwt(ZodJWT, params));
    },
    emoji(params) {
      return this.check(_emoji2(ZodEmoji, params));
    },
    guid(params) {
      return this.check(_guid(ZodGUID, params));
    },
    uuid(params) {
      return this.check(_uuid(ZodUUID, params));
    },
    uuidv4(params) {
      return this.check(_uuidv4(ZodUUID, params));
    },
    uuidv6(params) {
      return this.check(_uuidv6(ZodUUID, params));
    },
    uuidv7(params) {
      return this.check(_uuidv7(ZodUUID, params));
    },
    nanoid(params) {
      return this.check(_nanoid(ZodNanoID, params));
    },
    cuid(params) {
      return this.check(_cuid(ZodCUID, params));
    },
    cuid2(params) {
      return this.check(_cuid2(ZodCUID2, params));
    },
    ulid(params) {
      return this.check(_ulid(ZodULID, params));
    },
    base64(params) {
      return this.check(_base64(ZodBase64, params));
    },
    base64url(params) {
      return this.check(_base64url(ZodBase64URL, params));
    },
    xid(params) {
      return this.check(_xid(ZodXID, params));
    },
    ksuid(params) {
      return this.check(_ksuid(ZodKSUID, params));
    },
    ipv4(params) {
      return this.check(_ipv4(ZodIPv4, params));
    },
    ipv6(params) {
      return this.check(_ipv6(ZodIPv6, params));
    },
    cidrv4(params) {
      return this.check(_cidrv4(ZodCIDRv4, params));
    },
    cidrv6(params) {
      return this.check(_cidrv6(ZodCIDRv6, params));
    },
    e164(params) {
      return this.check(_e164(ZodE164, params));
    },
    datetime(params) {
      return this.check(_isoDateTime(ZodISODateTime, params));
    },
    date(params) {
      return this.check(_isoDate(ZodISODate, params));
    },
    time(params) {
      return this.check(_isoTime(ZodISOTime, params));
    },
    duration(params) {
      return this.check(_isoDuration(ZodISODuration, params));
    }
  });
  ZodStringFormat = /* @__PURE__ */ $constructor("ZodStringFormat", (inst, def) => {
    $ZodStringFormat.init(inst, def), _ZodString.init(inst, def);
  }), ZodISODateTime = /* @__PURE__ */ $constructor("ZodISODateTime", (inst, def) => {
    $ZodISODateTime.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodISODate = /* @__PURE__ */ $constructor("ZodISODate", (inst, def) => {
    $ZodISODate.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodISOTime = /* @__PURE__ */ $constructor("ZodISOTime", (inst, def) => {
    $ZodISOTime.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodISODuration = /* @__PURE__ */ $constructor("ZodISODuration", (inst, def) => {
    $ZodISODuration.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodEmail = /* @__PURE__ */ $constructor("ZodEmail", (inst, def) => {
    $ZodEmail.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodGUID = /* @__PURE__ */ $constructor("ZodGUID", (inst, def) => {
    $ZodGUID.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodUUID = /* @__PURE__ */ $constructor("ZodUUID", (inst, def) => {
    $ZodUUID.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodURL = /* @__PURE__ */ $constructor("ZodURL", (inst, def) => {
    $ZodURL.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodEmoji = /* @__PURE__ */ $constructor("ZodEmoji", (inst, def) => {
    $ZodEmoji.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodNanoID = /* @__PURE__ */ $constructor("ZodNanoID", (inst, def) => {
    $ZodNanoID.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodCUID = /* @__PURE__ */ $constructor("ZodCUID", (inst, def) => {
    $ZodCUID.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodCUID2 = /* @__PURE__ */ $constructor("ZodCUID2", (inst, def) => {
    $ZodCUID2.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodULID = /* @__PURE__ */ $constructor("ZodULID", (inst, def) => {
    $ZodULID.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodXID = /* @__PURE__ */ $constructor("ZodXID", (inst, def) => {
    $ZodXID.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodKSUID = /* @__PURE__ */ $constructor("ZodKSUID", (inst, def) => {
    $ZodKSUID.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodIPv4 = /* @__PURE__ */ $constructor("ZodIPv4", (inst, def) => {
    $ZodIPv4.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodIPv6 = /* @__PURE__ */ $constructor("ZodIPv6", (inst, def) => {
    $ZodIPv6.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodCIDRv4 = /* @__PURE__ */ $constructor("ZodCIDRv4", (inst, def) => {
    $ZodCIDRv4.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodCIDRv6 = /* @__PURE__ */ $constructor("ZodCIDRv6", (inst, def) => {
    $ZodCIDRv6.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodBase64 = /* @__PURE__ */ $constructor("ZodBase64", (inst, def) => {
    $ZodBase64.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodBase64URL = /* @__PURE__ */ $constructor("ZodBase64URL", (inst, def) => {
    $ZodBase64URL.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodE164 = /* @__PURE__ */ $constructor("ZodE164", (inst, def) => {
    $ZodE164.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodJWT = /* @__PURE__ */ $constructor("ZodJWT", (inst, def) => {
    $ZodJWT.init(inst, def), ZodStringFormat.init(inst, def);
  }), ZodNumber2 = /* @__PURE__ */ $constructor("ZodNumber", (inst, def) => {
    $ZodNumber.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params), inst.isFinite = !0;
  }, /* @__PURE__ */ derived({
    minValue: (inst) => {
      let { minimum, exclusiveMinimum } = aggregateChecks(inst);
      return Math.max(minimum ?? Number.NEGATIVE_INFINITY, exclusiveMinimum ?? Number.NEGATIVE_INFINITY);
    },
    maxValue: (inst) => {
      let { maximum, exclusiveMaximum } = aggregateChecks(inst);
      return Math.min(maximum ?? Number.POSITIVE_INFINITY, exclusiveMaximum ?? Number.POSITIVE_INFINITY);
    },
    isInt: (inst) => {
      let { isInt, multipleOf } = aggregateChecks(inst);
      return !!isInt || !!multipleOf?.some(Number.isSafeInteger);
    },
    format: (inst) => aggregateChecks(inst).format ?? null
  }, {
    gt(value, params) {
      return this.check(_gt(value, params));
    },
    gte(value, params) {
      return this.check(_gte(value, params));
    },
    min(value, params) {
      return this.check(_gte(value, params));
    },
    lt(value, params) {
      return this.check(_lt(value, params));
    },
    lte(value, params) {
      return this.check(_lte(value, params));
    },
    max(value, params) {
      return this.check(_lte(value, params));
    },
    int(params) {
      return this.check(int(params));
    },
    safe(params) {
      return this.check(int(params));
    },
    positive(params) {
      return this.check(_gt(0, params));
    },
    nonnegative(params) {
      return this.check(_gte(0, params));
    },
    negative(params) {
      return this.check(_lt(0, params));
    },
    nonpositive(params) {
      return this.check(_lte(0, params));
    },
    multipleOf(value, params) {
      return this.check(_multipleOf(value, params));
    },
    step(value, params) {
      return this.check(_multipleOf(value, params));
    },
    finite() {
      return this;
    }
  }));
  ZodNumberFormat = /* @__PURE__ */ $constructor("ZodNumberFormat", (inst, def) => {
    $ZodNumberFormat.init(inst, def), ZodNumber2.init(inst, def);
  });
  ZodBoolean2 = /* @__PURE__ */ $constructor("ZodBoolean", (inst, def) => {
    $ZodBoolean.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => booleanProcessor(inst, ctx, json, params);
  });
  ZodNull2 = /* @__PURE__ */ $constructor("ZodNull", (inst, def) => {
    $ZodNull.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => nullProcessor(inst, ctx, json, params);
  });
  ZodAny2 = /* @__PURE__ */ $constructor("ZodAny", (inst, def) => {
    $ZodAny.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => anyProcessor(inst, ctx, json, params);
  });
  ZodUnknown2 = /* @__PURE__ */ $constructor("ZodUnknown", (inst, def) => {
    $ZodUnknown.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => unknownProcessor(inst, ctx, json, params);
  });
  ZodNever2 = /* @__PURE__ */ $constructor("ZodNever", (inst, def) => {
    $ZodNever.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
  });
  ZodArray2 = /* @__PURE__ */ $constructor("ZodArray", (inst, def) => {
    _ensureDefaultMemoizer(), $ZodArray.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params), inst.element = def.element;
  }, {
    min(n, params) {
      return this.check(_minLength(n, params));
    },
    nonempty(params) {
      return this.check(_minLength(1, params));
    },
    max(n, params) {
      return this.check(_maxLength(n, params));
    },
    length(n, params) {
      return this.check(_length(n, params));
    },
    unwrap() {
      return this.element;
    }
  });
  ZodObject2 = /* @__PURE__ */ $constructor("ZodObject", (inst, def) => {
    _ensureDefaultMemoizer(), $ZodObjectJIT.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params), installLazyProp(inst, "shape", (self) => self._zod.def.shape, !1);
  }, {
    keyof() {
      return _enum(Object.keys(this._zod.def.shape));
    },
    catchall(catchall) {
      return this.clone(mergeDefs(this._zod.def, { catchall }));
    },
    passthrough() {
      return this.clone(mergeDefs(this._zod.def, { catchall: unknown() }));
    },
    loose() {
      return this.clone(mergeDefs(this._zod.def, { catchall: unknown() }));
    },
    strict() {
      return this.clone(mergeDefs(this._zod.def, { catchall: never() }));
    },
    strip() {
      return this.clone(mergeDefs(this._zod.def, { catchall: void 0 }));
    },
    extend(incoming) {
      return extend(this, incoming);
    },
    safeExtend(incoming) {
      return safeExtend(this, incoming);
    },
    merge(other) {
      return merge(this, other);
    },
    pick(mask) {
      return pick(this, mask);
    },
    omit(mask) {
      return omit(this, mask);
    },
    partial(...args) {
      return partial(ZodOptional2, this, args[0]);
    },
    exactPartial(...args) {
      return partial(ZodExactOptional, this, args[0], "exactPartial");
    },
    required(...args) {
      return required(ZodNonOptional, this, args[0]);
    }
  });
  ZodUnion2 = /* @__PURE__ */ $constructor("ZodUnion", (inst, def) => {
    $ZodUnion.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params), inst.options = def.options;
  });
  ZodDiscriminatedUnion2 = /* @__PURE__ */ $constructor("ZodDiscriminatedUnion", (inst, def) => {
    ZodUnion2.init(inst, def), $ZodDiscriminatedUnion.init(inst, def);
  });
  ZodIntersection2 = /* @__PURE__ */ $constructor("ZodIntersection", (inst, def) => {
    $ZodIntersection.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
  });
  ZodRecord2 = /* @__PURE__ */ $constructor("ZodRecord", (inst, def) => {
    _ensureDefaultMemoizer(), $ZodRecord.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => recordProcessor(inst, ctx, json, params), inst.keyType = def.keyType, inst.valueType = def.valueType;
  });
  ZodEnum2 = /* @__PURE__ */ $constructor("ZodEnum", (inst, def) => {
    $ZodEnum.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params), inst.enum = def.entries, inst.options = [...inst._zod.values];
    let keys = new Set(Object.keys(def.entries));
    inst.extract = (values, params) => {
      let newEntries = {};
      for (let value of values)
        if (keys.has(value))
          newEntries[value] = def.entries[value];
        else
          throw Error(`Key ${value} not found in enum`);
      return new ZodEnum2({
        ...def,
        checks: [],
        ...normalizeParams(params),
        entries: newEntries
      });
    }, inst.exclude = (values, params) => {
      let newEntries = { ...def.entries };
      for (let value of values)
        if (keys.has(value))
          delete newEntries[value];
        else
          throw Error(`Key ${value} not found in enum`);
      return new ZodEnum2({
        ...def,
        checks: [],
        ...normalizeParams(params),
        entries: newEntries
      });
    };
  });
  ZodLiteral2 = /* @__PURE__ */ $constructor("ZodLiteral", (inst, def) => {
    $ZodLiteral.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => literalProcessor(inst, ctx, json, params), inst.values = new Set(def.values), Object.defineProperty(inst, "value", {
      get() {
        if (def.values.length > 1)
          throw Error("This schema contains multiple valid literal values. Use `.values` instead.");
        return def.values[0];
      }
    });
  });
  ZodTransform = /* @__PURE__ */ $constructor("ZodTransform", (inst, def) => {
    _ensureDefaultMemoizer(), $ZodTransform.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params), inst._zod.parse = (payload, _ctx) => {
      if (_ctx.direction === "backward")
        throw new $ZodEncodeError(inst.constructor.name);
      payload.addIssue = (issue2) => {
        if (typeof issue2 === "string")
          payload.issues.push(issue(issue2, payload.value, def));
        else {
          let _issue = issue2;
          if (_issue.fatal)
            _issue.continue = !1;
          if (_issue.code ?? (_issue.code = "custom"), !("input" in _issue))
            _issue.input = payload.value;
          _issue.inst ?? (_issue.inst = inst), payload.issues.push(issue(_issue));
        }
      };
      let output = def.transform(payload.value, payload);
      if (output instanceof Promise)
        return output.then((output) => (payload.value = output, payload));
      return payload.value = output, payload;
    };
  });
  ZodOptional2 = /* @__PURE__ */ $constructor("ZodOptional", (inst, def) => {
    $ZodOptional.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params), inst.unwrap = () => inst._zod.def.innerType;
  });
  ZodExactOptional = /* @__PURE__ */ $constructor("ZodExactOptional", (inst, def) => {
    $ZodExactOptional.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params), inst.unwrap = () => inst._zod.def.innerType;
  });
  ZodNullable2 = /* @__PURE__ */ $constructor("ZodNullable", (inst, def) => {
    $ZodNullable.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params), inst.unwrap = () => inst._zod.def.innerType;
  });
  ZodDefault2 = /* @__PURE__ */ $constructor("ZodDefault", (inst, def) => {
    $ZodDefault.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params), inst.unwrap = () => inst._zod.def.innerType, inst.removeDefault = inst.unwrap;
  });
  ZodPrefault = /* @__PURE__ */ $constructor("ZodPrefault", (inst, def) => {
    $ZodPrefault.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params), inst.unwrap = () => inst._zod.def.innerType;
  });
  ZodNonOptional = /* @__PURE__ */ $constructor("ZodNonOptional", (inst, def) => {
    $ZodNonOptional.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params), inst.unwrap = () => inst._zod.def.innerType;
  });
  ZodCatch2 = /* @__PURE__ */ $constructor("ZodCatch", (inst, def) => {
    $ZodCatch.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params), inst.unwrap = () => inst._zod.def.innerType, inst.removeCatch = inst.unwrap;
  });
  ZodPipe = /* @__PURE__ */ $constructor("ZodPipe", (inst, def) => {
    $ZodPipe.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params), inst.in = def.in, inst.out = def.out;
  });
  ZodPreprocess = /* @__PURE__ */ $constructor("ZodPreprocess", (inst, def) => {
    ZodPipe.init(inst, def), $ZodPreprocess.init(inst, def);
  }), ZodReadonly2 = /* @__PURE__ */ $constructor("ZodReadonly", (inst, def) => {
    $ZodReadonly.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params), inst.unwrap = () => inst._zod.def.innerType;
  });
  ZodCustom = /* @__PURE__ */ $constructor("ZodCustom", (inst, def) => {
    $ZodCustom.init(inst, def), ZodType2.init(inst, def), inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
  });
});

// node_modules/zod/v4/classic/compat.js
var ZodFirstPartyTypeKind2;
var init_compat = __esm(() => {
  (function(ZodFirstPartyTypeKind) {})(ZodFirstPartyTypeKind2 || (ZodFirstPartyTypeKind2 = {}));
});

// node_modules/zod/v4/classic/iso.js
function datetime2(params) {
  return _isoDateTime(ZodISODateTime, params);
}
var init_iso = __esm(() => {
  init_core2();
  init_schemas2();
});

// node_modules/zod/v4/classic/coerce.js
var init_coerce = () => {};

// node_modules/zod/v4/classic/external.js
var init_external = __esm(() => {
  init_core2();
  init_core2();
  init_locales();
  init_iso();
  init_coerce();
  init_schemas2();
  init_checks2();
  init_errors2();
  init_parse2();
  init_compat();
});

// node_modules/zod/v4/classic/index.js
var init_classic = __esm(() => {
  init_external();
});

// node_modules/zod/v4/index.js
var init_v4 = __esm(() => {
  init_classic();
});

// node_modules/@modelcontextprotocol/sdk/dist/esm/types.js
function limitIssues(schema) {
  let count = 0, limited;
  function build() {
    let def = schema._zod.def, item = def.type === "array" ? def.element : def.valueType, counted = clone(item);
    return counted._zod.run = (payload, ctx) => {
      if (count >= MAX_ISSUES)
        return payload;
      let result = item._zod.run(payload, ctx);
      return count += result.issues.length, result;
    }, clone(schema, { ...def, [def.type === "array" ? "element" : "valueType"]: counted });
  }
  return schema._zod.run = (payload, ctx) => {
    let outer = count;
    count = 0;
    try {
      let result = (limited ?? (limited = build()))._zod.run(payload, ctx);
      if (count >= MAX_ISSUES) {
        if (result.issues.length === 0)
          result.issues.push({ code: "custom", input: payload.value });
        for (let issue of result.issues)
          Object.assign(issue, { continue: !1 });
      }
      return result;
    } finally {
      count = outer;
    }
  }, schema;
}
function arrayOf(item) {
  return limitIssues(array(item));
}
function recordOf(value) {
  return limitIssues(record(string2(), value));
}
function assertCompleteRequestPrompt(request) {
  if (request.params.ref.type !== "ref/prompt")
    throw TypeError(`Expected CompleteRequestPrompt, but got ${request.params.ref.type}`);
}
function assertCompleteRequestResourceTemplate(request) {
  if (request.params.ref.type !== "ref/resource")
    throw TypeError(`Expected CompleteRequestResourceTemplate, but got ${request.params.ref.type}`);
}
var MAX_ISSUES = 10, LATEST_PROTOCOL_VERSION = "2025-11-25", DEFAULT_NEGOTIATED_PROTOCOL_VERSION = "2025-03-26", SUPPORTED_PROTOCOL_VERSIONS, RELATED_TASK_META_KEY = "io.modelcontextprotocol/related-task", JSONRPC_VERSION = "2.0", AssertObjectSchema, ProgressTokenSchema, CursorSchema, TaskCreationParamsSchema, TaskMetadataSchema, RelatedTaskMetadataSchema, RequestMetaSchema, BaseRequestParamsSchema, TaskAugmentedRequestParamsSchema, isTaskAugmentedRequestParams = (value) => TaskAugmentedRequestParamsSchema.safeParse(value).success, RequestSchema, NotificationsParamsSchema, NotificationSchema, ResultSchema, RequestIdSchema, JSONRPCRequestSchema, isJSONRPCRequest = (value) => JSONRPCRequestSchema.safeParse(value).success, JSONRPCNotificationSchema, isJSONRPCNotification = (value) => JSONRPCNotificationSchema.safeParse(value).success, JSONRPCResultResponseSchema, isJSONRPCResultResponse = (value) => JSONRPCResultResponseSchema.safeParse(value).success, ErrorCode, JSONRPCErrorResponseSchema, isJSONRPCErrorResponse = (value) => JSONRPCErrorResponseSchema.safeParse(value).success, JSONRPCMessageSchema, JSONRPCResponseSchema, EmptyResultSchema, CancelledNotificationParamsSchema, CancelledNotificationSchema, IconSchema, IconsSchema, BaseMetadataSchema, ImplementationSchema, FormElicitationCapabilitySchema, ElicitationCapabilitySchema, ClientTasksCapabilitySchema, ServerTasksCapabilitySchema, ClientCapabilitiesSchema, InitializeRequestParamsSchema, InitializeRequestSchema, isInitializeRequest = (value) => InitializeRequestSchema.safeParse(value).success, ServerCapabilitiesSchema, InitializeResultSchema, InitializedNotificationSchema, PingRequestSchema, ProgressSchema, ProgressNotificationParamsSchema, ProgressNotificationSchema, PaginatedRequestParamsSchema, PaginatedRequestSchema, PaginatedResultSchema, TaskStatusSchema, TaskSchema, CreateTaskResultSchema, TaskStatusNotificationParamsSchema, TaskStatusNotificationSchema, GetTaskRequestSchema, GetTaskResultSchema, GetTaskPayloadRequestSchema, GetTaskPayloadResultSchema, ListTasksRequestSchema, ListTasksResultSchema, CancelTaskRequestSchema, CancelTaskResultSchema, ResourceContentsSchema, TextResourceContentsSchema, Base64Schema, BlobResourceContentsSchema, RoleSchema, AnnotationsSchema, ResourceSchema, ResourceTemplateSchema, ListResourcesRequestSchema, ListResourcesResultSchema, ListResourceTemplatesRequestSchema, ListResourceTemplatesResultSchema, ResourceRequestParamsSchema, ReadResourceRequestParamsSchema, ReadResourceRequestSchema, ReadResourceResultSchema, ResourceListChangedNotificationSchema, SubscribeRequestParamsSchema, SubscribeRequestSchema, UnsubscribeRequestParamsSchema, UnsubscribeRequestSchema, ResourceUpdatedNotificationParamsSchema, ResourceUpdatedNotificationSchema, PromptArgumentSchema, PromptSchema, ListPromptsRequestSchema, ListPromptsResultSchema, GetPromptRequestParamsSchema, GetPromptRequestSchema, TextContentSchema, ImageContentSchema, AudioContentSchema, ToolUseContentSchema, EmbeddedResourceSchema, ResourceLinkSchema, ContentBlockSchema, PromptMessageSchema, GetPromptResultSchema, PromptListChangedNotificationSchema, ToolAnnotationsSchema, ToolExecutionSchema, ToolSchema, ListToolsRequestSchema, ListToolsResultSchema, CallToolResultSchema, CompatibilityCallToolResultSchema, CallToolRequestParamsSchema, CallToolRequestSchema, ToolListChangedNotificationSchema, ListChangedOptionsBaseSchema, LoggingLevelSchema, SetLevelRequestParamsSchema, SetLevelRequestSchema, LoggingMessageNotificationParamsSchema, LoggingMessageNotificationSchema, ModelHintSchema, ModelPreferencesSchema, ToolChoiceSchema, ToolResultContentSchema, SamplingContentSchema, SamplingMessageContentBlockSchema, SamplingMessageSchema, CreateMessageRequestParamsSchema, CreateMessageRequestSchema, CreateMessageResultSchema, CreateMessageResultWithToolsSchema, BooleanSchemaSchema, StringSchemaSchema, NumberSchemaSchema, UntitledSingleSelectEnumSchemaSchema, TitledSingleSelectEnumSchemaSchema, LegacyTitledEnumSchemaSchema, SingleSelectEnumSchemaSchema, UntitledMultiSelectEnumSchemaSchema, TitledMultiSelectEnumSchemaSchema, MultiSelectEnumSchemaSchema, EnumSchemaSchema, PrimitiveSchemaDefinitionSchema, ElicitRequestFormParamsSchema, ElicitRequestURLParamsSchema, ElicitRequestParamsSchema, ElicitRequestSchema, ElicitationCompleteNotificationParamsSchema, ElicitationCompleteNotificationSchema, ElicitResultSchema, ResourceTemplateReferenceSchema, PromptReferenceSchema, CompleteRequestParamsSchema, CompleteRequestSchema, CompleteResultSchema, RootSchema, ListRootsRequestSchema, ListRootsResultSchema, RootsListChangedNotificationSchema, ClientRequestSchema, ClientNotificationSchema, ClientResultSchema, ServerRequestSchema, ServerNotificationSchema, ServerResultSchema, McpError, UrlElicitationRequiredError;
var init_types = __esm(() => {
  init_v4();
  SUPPORTED_PROTOCOL_VERSIONS = [LATEST_PROTOCOL_VERSION, "2025-06-18", "2025-03-26", "2024-11-05", "2024-10-07"], AssertObjectSchema = custom((v) => v !== null && (typeof v === "object" || typeof v === "function")), ProgressTokenSchema = union([string2(), number2().int()]), CursorSchema = string2(), TaskCreationParamsSchema = looseObject({
    ttl: number2().optional(),
    pollInterval: number2().optional()
  }), TaskMetadataSchema = object2({
    ttl: number2().optional()
  }), RelatedTaskMetadataSchema = object2({
    taskId: string2()
  }), RequestMetaSchema = looseObject({
    progressToken: ProgressTokenSchema.optional(),
    [RELATED_TASK_META_KEY]: RelatedTaskMetadataSchema.optional()
  }), BaseRequestParamsSchema = object2({
    _meta: RequestMetaSchema.optional()
  }), TaskAugmentedRequestParamsSchema = BaseRequestParamsSchema.extend({
    task: TaskMetadataSchema.optional()
  }), RequestSchema = object2({
    method: string2(),
    params: BaseRequestParamsSchema.loose().optional()
  }), NotificationsParamsSchema = object2({
    _meta: RequestMetaSchema.optional()
  }), NotificationSchema = object2({
    method: string2(),
    params: NotificationsParamsSchema.loose().optional()
  }), ResultSchema = looseObject({
    _meta: RequestMetaSchema.optional()
  }), RequestIdSchema = union([string2(), number2().int()]), JSONRPCRequestSchema = object2({
    jsonrpc: literal(JSONRPC_VERSION),
    id: RequestIdSchema,
    ...RequestSchema.shape
  }).strict(), JSONRPCNotificationSchema = object2({
    jsonrpc: literal(JSONRPC_VERSION),
    ...NotificationSchema.shape
  }).strict(), JSONRPCResultResponseSchema = object2({
    jsonrpc: literal(JSONRPC_VERSION),
    id: RequestIdSchema,
    result: ResultSchema
  }).strict();
  (function(ErrorCode) {
    ErrorCode[ErrorCode.ConnectionClosed = -32000] = "ConnectionClosed", ErrorCode[ErrorCode.RequestTimeout = -32001] = "RequestTimeout", ErrorCode[ErrorCode.ParseError = -32700] = "ParseError", ErrorCode[ErrorCode.InvalidRequest = -32600] = "InvalidRequest", ErrorCode[ErrorCode.MethodNotFound = -32601] = "MethodNotFound", ErrorCode[ErrorCode.InvalidParams = -32602] = "InvalidParams", ErrorCode[ErrorCode.InternalError = -32603] = "InternalError", ErrorCode[ErrorCode.UrlElicitationRequired = -32042] = "UrlElicitationRequired";
  })(ErrorCode || (ErrorCode = {}));
  JSONRPCErrorResponseSchema = object2({
    jsonrpc: literal(JSONRPC_VERSION),
    id: RequestIdSchema.optional(),
    error: object2({
      code: number2().int(),
      message: string2(),
      data: unknown().optional()
    })
  }).strict(), JSONRPCMessageSchema = union([
    JSONRPCRequestSchema,
    JSONRPCNotificationSchema,
    JSONRPCResultResponseSchema,
    JSONRPCErrorResponseSchema
  ]), JSONRPCResponseSchema = union([JSONRPCResultResponseSchema, JSONRPCErrorResponseSchema]), EmptyResultSchema = ResultSchema.strict(), CancelledNotificationParamsSchema = NotificationsParamsSchema.extend({
    requestId: RequestIdSchema.optional(),
    reason: string2().optional()
  }), CancelledNotificationSchema = NotificationSchema.extend({
    method: literal("notifications/cancelled"),
    params: CancelledNotificationParamsSchema
  }), IconSchema = object2({
    src: string2(),
    mimeType: string2().optional(),
    sizes: arrayOf(string2()).optional(),
    theme: _enum(["light", "dark"]).optional()
  }), IconsSchema = object2({
    icons: arrayOf(IconSchema).optional()
  }), BaseMetadataSchema = object2({
    name: string2(),
    title: string2().optional()
  }), ImplementationSchema = BaseMetadataSchema.extend({
    ...BaseMetadataSchema.shape,
    ...IconsSchema.shape,
    version: string2(),
    websiteUrl: string2().optional(),
    description: string2().optional()
  }), FormElicitationCapabilitySchema = intersection(object2({
    applyDefaults: boolean2().optional()
  }), record(string2(), unknown())), ElicitationCapabilitySchema = preprocess((value) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      if (Object.keys(value).length === 0)
        return { form: {} };
    }
    return value;
  }, intersection(object2({
    form: FormElicitationCapabilitySchema.optional(),
    url: AssertObjectSchema.optional()
  }), record(string2(), unknown()).overwrite(({ form: _form, ...rest }) => rest).optional())), ClientTasksCapabilitySchema = looseObject({
    list: AssertObjectSchema.optional(),
    cancel: AssertObjectSchema.optional(),
    requests: looseObject({
      sampling: looseObject({
        createMessage: AssertObjectSchema.optional()
      }).optional(),
      elicitation: looseObject({
        create: AssertObjectSchema.optional()
      }).optional()
    }).optional()
  }), ServerTasksCapabilitySchema = looseObject({
    list: AssertObjectSchema.optional(),
    cancel: AssertObjectSchema.optional(),
    requests: looseObject({
      tools: looseObject({
        call: AssertObjectSchema.optional()
      }).optional()
    }).optional()
  }), ClientCapabilitiesSchema = object2({
    experimental: recordOf(AssertObjectSchema).optional(),
    sampling: object2({
      context: AssertObjectSchema.optional(),
      tools: AssertObjectSchema.optional()
    }).optional(),
    elicitation: ElicitationCapabilitySchema.optional(),
    roots: object2({
      listChanged: boolean2().optional()
    }).optional(),
    tasks: ClientTasksCapabilitySchema.optional(),
    extensions: recordOf(AssertObjectSchema).optional()
  }), InitializeRequestParamsSchema = BaseRequestParamsSchema.extend({
    protocolVersion: string2(),
    capabilities: ClientCapabilitiesSchema,
    clientInfo: ImplementationSchema
  }), InitializeRequestSchema = RequestSchema.extend({
    method: literal("initialize"),
    params: InitializeRequestParamsSchema
  }), ServerCapabilitiesSchema = object2({
    experimental: recordOf(AssertObjectSchema).optional(),
    logging: AssertObjectSchema.optional(),
    completions: AssertObjectSchema.optional(),
    prompts: object2({
      listChanged: boolean2().optional()
    }).optional(),
    resources: object2({
      subscribe: boolean2().optional(),
      listChanged: boolean2().optional()
    }).optional(),
    tools: object2({
      listChanged: boolean2().optional()
    }).optional(),
    tasks: ServerTasksCapabilitySchema.optional(),
    extensions: recordOf(AssertObjectSchema).optional()
  }), InitializeResultSchema = ResultSchema.extend({
    protocolVersion: string2(),
    capabilities: ServerCapabilitiesSchema,
    serverInfo: ImplementationSchema,
    instructions: string2().optional()
  }), InitializedNotificationSchema = NotificationSchema.extend({
    method: literal("notifications/initialized"),
    params: NotificationsParamsSchema.optional()
  }), PingRequestSchema = RequestSchema.extend({
    method: literal("ping"),
    params: BaseRequestParamsSchema.optional()
  }), ProgressSchema = object2({
    progress: number2(),
    total: optional(number2()),
    message: optional(string2())
  }), ProgressNotificationParamsSchema = object2({
    ...NotificationsParamsSchema.shape,
    ...ProgressSchema.shape,
    progressToken: ProgressTokenSchema
  }), ProgressNotificationSchema = NotificationSchema.extend({
    method: literal("notifications/progress"),
    params: ProgressNotificationParamsSchema
  }), PaginatedRequestParamsSchema = BaseRequestParamsSchema.extend({
    cursor: CursorSchema.optional()
  }), PaginatedRequestSchema = RequestSchema.extend({
    params: PaginatedRequestParamsSchema.optional()
  }), PaginatedResultSchema = ResultSchema.extend({
    nextCursor: CursorSchema.optional()
  }), TaskStatusSchema = _enum(["working", "input_required", "completed", "failed", "cancelled"]), TaskSchema = object2({
    taskId: string2(),
    status: TaskStatusSchema,
    ttl: union([number2(), _null3()]),
    createdAt: string2(),
    lastUpdatedAt: string2(),
    pollInterval: optional(number2()),
    statusMessage: optional(string2())
  }), CreateTaskResultSchema = ResultSchema.extend({
    task: TaskSchema
  }), TaskStatusNotificationParamsSchema = NotificationsParamsSchema.merge(TaskSchema), TaskStatusNotificationSchema = NotificationSchema.extend({
    method: literal("notifications/tasks/status"),
    params: TaskStatusNotificationParamsSchema
  }), GetTaskRequestSchema = RequestSchema.extend({
    method: literal("tasks/get"),
    params: BaseRequestParamsSchema.extend({
      taskId: string2()
    })
  }), GetTaskResultSchema = ResultSchema.merge(TaskSchema), GetTaskPayloadRequestSchema = RequestSchema.extend({
    method: literal("tasks/result"),
    params: BaseRequestParamsSchema.extend({
      taskId: string2()
    })
  }), GetTaskPayloadResultSchema = ResultSchema.loose(), ListTasksRequestSchema = PaginatedRequestSchema.extend({
    method: literal("tasks/list")
  }), ListTasksResultSchema = PaginatedResultSchema.extend({
    tasks: arrayOf(TaskSchema)
  }), CancelTaskRequestSchema = RequestSchema.extend({
    method: literal("tasks/cancel"),
    params: BaseRequestParamsSchema.extend({
      taskId: string2()
    })
  }), CancelTaskResultSchema = ResultSchema.merge(TaskSchema), ResourceContentsSchema = object2({
    uri: string2(),
    mimeType: optional(string2()),
    _meta: record(string2(), unknown()).optional()
  }), TextResourceContentsSchema = ResourceContentsSchema.extend({
    text: string2()
  }), Base64Schema = string2().refine((val) => {
    try {
      return atob(val), !0;
    } catch {
      return !1;
    }
  }, { message: "Invalid Base64 string" }), BlobResourceContentsSchema = ResourceContentsSchema.extend({
    blob: Base64Schema
  }), RoleSchema = _enum(["user", "assistant"]), AnnotationsSchema = object2({
    audience: arrayOf(RoleSchema).optional(),
    priority: number2().min(0).max(1).optional(),
    lastModified: datetime2({ offset: !0 }).optional()
  }), ResourceSchema = object2({
    ...BaseMetadataSchema.shape,
    ...IconsSchema.shape,
    uri: string2(),
    description: optional(string2()),
    mimeType: optional(string2()),
    size: optional(number2()),
    annotations: AnnotationsSchema.optional(),
    _meta: optional(looseObject({}))
  }), ResourceTemplateSchema = object2({
    ...BaseMetadataSchema.shape,
    ...IconsSchema.shape,
    uriTemplate: string2(),
    description: optional(string2()),
    mimeType: optional(string2()),
    annotations: AnnotationsSchema.optional(),
    _meta: optional(looseObject({}))
  }), ListResourcesRequestSchema = PaginatedRequestSchema.extend({
    method: literal("resources/list")
  }), ListResourcesResultSchema = PaginatedResultSchema.extend({
    resources: arrayOf(ResourceSchema)
  }), ListResourceTemplatesRequestSchema = PaginatedRequestSchema.extend({
    method: literal("resources/templates/list")
  }), ListResourceTemplatesResultSchema = PaginatedResultSchema.extend({
    resourceTemplates: arrayOf(ResourceTemplateSchema)
  }), ResourceRequestParamsSchema = BaseRequestParamsSchema.extend({
    uri: string2()
  }), ReadResourceRequestParamsSchema = ResourceRequestParamsSchema, ReadResourceRequestSchema = RequestSchema.extend({
    method: literal("resources/read"),
    params: ReadResourceRequestParamsSchema
  }), ReadResourceResultSchema = ResultSchema.extend({
    contents: arrayOf(union([TextResourceContentsSchema, BlobResourceContentsSchema]))
  }), ResourceListChangedNotificationSchema = NotificationSchema.extend({
    method: literal("notifications/resources/list_changed"),
    params: NotificationsParamsSchema.optional()
  }), SubscribeRequestParamsSchema = ResourceRequestParamsSchema, SubscribeRequestSchema = RequestSchema.extend({
    method: literal("resources/subscribe"),
    params: SubscribeRequestParamsSchema
  }), UnsubscribeRequestParamsSchema = ResourceRequestParamsSchema, UnsubscribeRequestSchema = RequestSchema.extend({
    method: literal("resources/unsubscribe"),
    params: UnsubscribeRequestParamsSchema
  }), ResourceUpdatedNotificationParamsSchema = NotificationsParamsSchema.extend({
    uri: string2()
  }), ResourceUpdatedNotificationSchema = NotificationSchema.extend({
    method: literal("notifications/resources/updated"),
    params: ResourceUpdatedNotificationParamsSchema
  }), PromptArgumentSchema = object2({
    name: string2(),
    description: optional(string2()),
    required: optional(boolean2())
  }), PromptSchema = object2({
    ...BaseMetadataSchema.shape,
    ...IconsSchema.shape,
    description: optional(string2()),
    arguments: optional(arrayOf(PromptArgumentSchema)),
    _meta: optional(looseObject({}))
  }), ListPromptsRequestSchema = PaginatedRequestSchema.extend({
    method: literal("prompts/list")
  }), ListPromptsResultSchema = PaginatedResultSchema.extend({
    prompts: arrayOf(PromptSchema)
  }), GetPromptRequestParamsSchema = BaseRequestParamsSchema.extend({
    name: string2(),
    arguments: recordOf(string2()).optional()
  }), GetPromptRequestSchema = RequestSchema.extend({
    method: literal("prompts/get"),
    params: GetPromptRequestParamsSchema
  }), TextContentSchema = object2({
    type: literal("text"),
    text: string2(),
    annotations: AnnotationsSchema.optional(),
    _meta: record(string2(), unknown()).optional()
  }), ImageContentSchema = object2({
    type: literal("image"),
    data: Base64Schema,
    mimeType: string2(),
    annotations: AnnotationsSchema.optional(),
    _meta: record(string2(), unknown()).optional()
  }), AudioContentSchema = object2({
    type: literal("audio"),
    data: Base64Schema,
    mimeType: string2(),
    annotations: AnnotationsSchema.optional(),
    _meta: record(string2(), unknown()).optional()
  }), ToolUseContentSchema = object2({
    type: literal("tool_use"),
    name: string2(),
    id: string2(),
    input: record(string2(), unknown()),
    _meta: record(string2(), unknown()).optional()
  }), EmbeddedResourceSchema = object2({
    type: literal("resource"),
    resource: union([TextResourceContentsSchema, BlobResourceContentsSchema]),
    annotations: AnnotationsSchema.optional(),
    _meta: record(string2(), unknown()).optional()
  }), ResourceLinkSchema = ResourceSchema.extend({
    type: literal("resource_link")
  }), ContentBlockSchema = union([
    TextContentSchema,
    ImageContentSchema,
    AudioContentSchema,
    ResourceLinkSchema,
    EmbeddedResourceSchema
  ]), PromptMessageSchema = object2({
    role: RoleSchema,
    content: ContentBlockSchema
  }), GetPromptResultSchema = ResultSchema.extend({
    description: string2().optional(),
    messages: arrayOf(PromptMessageSchema)
  }), PromptListChangedNotificationSchema = NotificationSchema.extend({
    method: literal("notifications/prompts/list_changed"),
    params: NotificationsParamsSchema.optional()
  }), ToolAnnotationsSchema = object2({
    title: string2().optional(),
    readOnlyHint: boolean2().optional(),
    destructiveHint: boolean2().optional(),
    idempotentHint: boolean2().optional(),
    openWorldHint: boolean2().optional()
  }), ToolExecutionSchema = object2({
    taskSupport: _enum(["required", "optional", "forbidden"]).optional()
  }), ToolSchema = object2({
    ...BaseMetadataSchema.shape,
    ...IconsSchema.shape,
    description: string2().optional(),
    inputSchema: object2({
      type: literal("object"),
      properties: recordOf(AssertObjectSchema).optional(),
      required: arrayOf(string2()).optional()
    }).catchall(unknown()),
    outputSchema: object2({
      type: literal("object"),
      properties: recordOf(AssertObjectSchema).optional(),
      required: arrayOf(string2()).optional()
    }).catchall(unknown()).optional(),
    annotations: ToolAnnotationsSchema.optional(),
    execution: ToolExecutionSchema.optional(),
    _meta: record(string2(), unknown()).optional()
  }), ListToolsRequestSchema = PaginatedRequestSchema.extend({
    method: literal("tools/list")
  }), ListToolsResultSchema = PaginatedResultSchema.extend({
    tools: arrayOf(ToolSchema)
  }), CallToolResultSchema = ResultSchema.extend({
    content: arrayOf(ContentBlockSchema).default([]),
    structuredContent: record(string2(), unknown()).optional(),
    isError: boolean2().optional()
  }), CompatibilityCallToolResultSchema = CallToolResultSchema.or(ResultSchema.extend({
    toolResult: unknown()
  })), CallToolRequestParamsSchema = TaskAugmentedRequestParamsSchema.extend({
    name: string2(),
    arguments: record(string2(), unknown()).optional()
  }), CallToolRequestSchema = RequestSchema.extend({
    method: literal("tools/call"),
    params: CallToolRequestParamsSchema
  }), ToolListChangedNotificationSchema = NotificationSchema.extend({
    method: literal("notifications/tools/list_changed"),
    params: NotificationsParamsSchema.optional()
  }), ListChangedOptionsBaseSchema = object2({
    autoRefresh: boolean2().default(!0),
    debounceMs: number2().int().nonnegative().default(300)
  }), LoggingLevelSchema = _enum(["debug", "info", "notice", "warning", "error", "critical", "alert", "emergency"]), SetLevelRequestParamsSchema = BaseRequestParamsSchema.extend({
    level: LoggingLevelSchema
  }), SetLevelRequestSchema = RequestSchema.extend({
    method: literal("logging/setLevel"),
    params: SetLevelRequestParamsSchema
  }), LoggingMessageNotificationParamsSchema = NotificationsParamsSchema.extend({
    level: LoggingLevelSchema,
    logger: string2().optional(),
    data: unknown()
  }), LoggingMessageNotificationSchema = NotificationSchema.extend({
    method: literal("notifications/message"),
    params: LoggingMessageNotificationParamsSchema
  }), ModelHintSchema = object2({
    name: string2().optional()
  }), ModelPreferencesSchema = object2({
    hints: arrayOf(ModelHintSchema).optional(),
    costPriority: number2().min(0).max(1).optional(),
    speedPriority: number2().min(0).max(1).optional(),
    intelligencePriority: number2().min(0).max(1).optional()
  }), ToolChoiceSchema = object2({
    mode: _enum(["auto", "required", "none"]).optional()
  }), ToolResultContentSchema = object2({
    type: literal("tool_result"),
    toolUseId: string2().describe("The unique identifier for the corresponding tool call."),
    content: arrayOf(ContentBlockSchema).default([]),
    structuredContent: object2({}).loose().optional(),
    isError: boolean2().optional(),
    _meta: record(string2(), unknown()).optional()
  }), SamplingContentSchema = discriminatedUnion("type", [TextContentSchema, ImageContentSchema, AudioContentSchema]), SamplingMessageContentBlockSchema = discriminatedUnion("type", [
    TextContentSchema,
    ImageContentSchema,
    AudioContentSchema,
    ToolUseContentSchema,
    ToolResultContentSchema
  ]), SamplingMessageSchema = object2({
    role: RoleSchema,
    content: union([SamplingMessageContentBlockSchema, arrayOf(SamplingMessageContentBlockSchema)]),
    _meta: record(string2(), unknown()).optional()
  }), CreateMessageRequestParamsSchema = TaskAugmentedRequestParamsSchema.extend({
    messages: arrayOf(SamplingMessageSchema),
    modelPreferences: ModelPreferencesSchema.optional(),
    systemPrompt: string2().optional(),
    includeContext: _enum(["none", "thisServer", "allServers"]).optional(),
    temperature: number2().optional(),
    maxTokens: number2().int(),
    stopSequences: arrayOf(string2()).optional(),
    metadata: AssertObjectSchema.optional(),
    tools: arrayOf(ToolSchema).optional(),
    toolChoice: ToolChoiceSchema.optional()
  }), CreateMessageRequestSchema = RequestSchema.extend({
    method: literal("sampling/createMessage"),
    params: CreateMessageRequestParamsSchema
  }), CreateMessageResultSchema = ResultSchema.extend({
    model: string2(),
    stopReason: optional(_enum(["endTurn", "stopSequence", "maxTokens"]).or(string2())),
    role: RoleSchema,
    content: SamplingContentSchema
  }), CreateMessageResultWithToolsSchema = ResultSchema.extend({
    model: string2(),
    stopReason: optional(_enum(["endTurn", "stopSequence", "maxTokens", "toolUse"]).or(string2())),
    role: RoleSchema,
    content: union([SamplingMessageContentBlockSchema, arrayOf(SamplingMessageContentBlockSchema)])
  }), BooleanSchemaSchema = object2({
    type: literal("boolean"),
    title: string2().optional(),
    description: string2().optional(),
    default: boolean2().optional()
  }), StringSchemaSchema = object2({
    type: literal("string"),
    title: string2().optional(),
    description: string2().optional(),
    minLength: number2().optional(),
    maxLength: number2().optional(),
    format: _enum(["email", "uri", "date", "date-time"]).optional(),
    default: string2().optional()
  }), NumberSchemaSchema = object2({
    type: _enum(["number", "integer"]),
    title: string2().optional(),
    description: string2().optional(),
    minimum: number2().optional(),
    maximum: number2().optional(),
    default: number2().optional()
  }), UntitledSingleSelectEnumSchemaSchema = object2({
    type: literal("string"),
    title: string2().optional(),
    description: string2().optional(),
    enum: arrayOf(string2()),
    default: string2().optional()
  }), TitledSingleSelectEnumSchemaSchema = object2({
    type: literal("string"),
    title: string2().optional(),
    description: string2().optional(),
    oneOf: arrayOf(object2({
      const: string2(),
      title: string2()
    })),
    default: string2().optional()
  }), LegacyTitledEnumSchemaSchema = object2({
    type: literal("string"),
    title: string2().optional(),
    description: string2().optional(),
    enum: arrayOf(string2()),
    enumNames: arrayOf(string2()).optional(),
    default: string2().optional()
  }), SingleSelectEnumSchemaSchema = union([UntitledSingleSelectEnumSchemaSchema, TitledSingleSelectEnumSchemaSchema]), UntitledMultiSelectEnumSchemaSchema = object2({
    type: literal("array"),
    title: string2().optional(),
    description: string2().optional(),
    minItems: number2().optional(),
    maxItems: number2().optional(),
    items: object2({
      type: literal("string"),
      enum: arrayOf(string2())
    }),
    default: arrayOf(string2()).optional()
  }), TitledMultiSelectEnumSchemaSchema = object2({
    type: literal("array"),
    title: string2().optional(),
    description: string2().optional(),
    minItems: number2().optional(),
    maxItems: number2().optional(),
    items: object2({
      anyOf: arrayOf(object2({
        const: string2(),
        title: string2()
      }))
    }),
    default: arrayOf(string2()).optional()
  }), MultiSelectEnumSchemaSchema = union([UntitledMultiSelectEnumSchemaSchema, TitledMultiSelectEnumSchemaSchema]), EnumSchemaSchema = union([LegacyTitledEnumSchemaSchema, SingleSelectEnumSchemaSchema, MultiSelectEnumSchemaSchema]), PrimitiveSchemaDefinitionSchema = union([EnumSchemaSchema, BooleanSchemaSchema, StringSchemaSchema, NumberSchemaSchema]), ElicitRequestFormParamsSchema = TaskAugmentedRequestParamsSchema.extend({
    mode: literal("form").optional(),
    message: string2(),
    requestedSchema: object2({
      type: literal("object"),
      properties: recordOf(PrimitiveSchemaDefinitionSchema),
      required: arrayOf(string2()).optional()
    })
  }), ElicitRequestURLParamsSchema = TaskAugmentedRequestParamsSchema.extend({
    mode: literal("url"),
    message: string2(),
    elicitationId: string2(),
    url: string2().url()
  }), ElicitRequestParamsSchema = union([ElicitRequestFormParamsSchema, ElicitRequestURLParamsSchema]), ElicitRequestSchema = RequestSchema.extend({
    method: literal("elicitation/create"),
    params: ElicitRequestParamsSchema
  }), ElicitationCompleteNotificationParamsSchema = NotificationsParamsSchema.extend({
    elicitationId: string2()
  }), ElicitationCompleteNotificationSchema = NotificationSchema.extend({
    method: literal("notifications/elicitation/complete"),
    params: ElicitationCompleteNotificationParamsSchema
  }), ElicitResultSchema = ResultSchema.extend({
    action: _enum(["accept", "decline", "cancel"]),
    content: preprocess((val) => val === null ? void 0 : val, recordOf(union([string2(), number2(), boolean2(), arrayOf(string2())])).optional())
  }), ResourceTemplateReferenceSchema = object2({
    type: literal("ref/resource"),
    uri: string2()
  }), PromptReferenceSchema = object2({
    type: literal("ref/prompt"),
    name: string2()
  }), CompleteRequestParamsSchema = BaseRequestParamsSchema.extend({
    ref: union([PromptReferenceSchema, ResourceTemplateReferenceSchema]),
    argument: object2({
      name: string2(),
      value: string2()
    }),
    context: object2({
      arguments: recordOf(string2()).optional()
    }).optional()
  }), CompleteRequestSchema = RequestSchema.extend({
    method: literal("completion/complete"),
    params: CompleteRequestParamsSchema
  });
  CompleteResultSchema = ResultSchema.extend({
    completion: looseObject({
      values: limitIssues(array(string2()).max(100)),
      total: optional(number2().int()),
      hasMore: optional(boolean2())
    })
  }), RootSchema = object2({
    uri: string2().startsWith("file://"),
    name: string2().optional(),
    _meta: record(string2(), unknown()).optional()
  }), ListRootsRequestSchema = RequestSchema.extend({
    method: literal("roots/list"),
    params: BaseRequestParamsSchema.optional()
  }), ListRootsResultSchema = ResultSchema.extend({
    roots: arrayOf(RootSchema)
  }), RootsListChangedNotificationSchema = NotificationSchema.extend({
    method: literal("notifications/roots/list_changed"),
    params: NotificationsParamsSchema.optional()
  }), ClientRequestSchema = union([
    PingRequestSchema,
    InitializeRequestSchema,
    CompleteRequestSchema,
    SetLevelRequestSchema,
    GetPromptRequestSchema,
    ListPromptsRequestSchema,
    ListResourcesRequestSchema,
    ListResourceTemplatesRequestSchema,
    ReadResourceRequestSchema,
    SubscribeRequestSchema,
    UnsubscribeRequestSchema,
    CallToolRequestSchema,
    ListToolsRequestSchema,
    GetTaskRequestSchema,
    GetTaskPayloadRequestSchema,
    ListTasksRequestSchema,
    CancelTaskRequestSchema
  ]), ClientNotificationSchema = union([
    CancelledNotificationSchema,
    ProgressNotificationSchema,
    InitializedNotificationSchema,
    RootsListChangedNotificationSchema,
    TaskStatusNotificationSchema
  ]), ClientResultSchema = union([
    EmptyResultSchema,
    CreateMessageResultSchema,
    CreateMessageResultWithToolsSchema,
    ElicitResultSchema,
    ListRootsResultSchema,
    GetTaskResultSchema,
    ListTasksResultSchema,
    CreateTaskResultSchema
  ]), ServerRequestSchema = union([
    PingRequestSchema,
    CreateMessageRequestSchema,
    ElicitRequestSchema,
    ListRootsRequestSchema,
    GetTaskRequestSchema,
    GetTaskPayloadRequestSchema,
    ListTasksRequestSchema,
    CancelTaskRequestSchema
  ]), ServerNotificationSchema = union([
    CancelledNotificationSchema,
    ProgressNotificationSchema,
    LoggingMessageNotificationSchema,
    ResourceUpdatedNotificationSchema,
    ResourceListChangedNotificationSchema,
    ToolListChangedNotificationSchema,
    PromptListChangedNotificationSchema,
    TaskStatusNotificationSchema,
    ElicitationCompleteNotificationSchema
  ]), ServerResultSchema = union([
    EmptyResultSchema,
    InitializeResultSchema,
    CompleteResultSchema,
    GetPromptResultSchema,
    ListPromptsResultSchema,
    ListResourcesResultSchema,
    ListResourceTemplatesResultSchema,
    ReadResourceResultSchema,
    CallToolResultSchema,
    ListToolsResultSchema,
    GetTaskResultSchema,
    ListTasksResultSchema,
    CreateTaskResultSchema
  ]);
  McpError = class McpError extends Error {
    constructor(code, message, data) {
      super(`MCP error ${code}: ${message}`);
      this.code = code, this.data = data, this.name = "McpError";
    }
    static fromError(code, message, data) {
      if (code === ErrorCode.UrlElicitationRequired && data) {
        let errorData = data;
        if (errorData.elicitations)
          return new UrlElicitationRequiredError(errorData.elicitations, message);
      }
      return new McpError(code, message, data);
    }
  };
  UrlElicitationRequiredError = class UrlElicitationRequiredError extends McpError {
    constructor(elicitations, message = `URL elicitation${elicitations.length > 1 ? "s" : ""} required`) {
      super(ErrorCode.UrlElicitationRequired, message, {
        elicitations
      });
    }
    get elicitations() {
      return this.data?.elicitations ?? [];
    }
  };
});

// node_modules/ajv/dist/compile/codegen/code.js
var require_code = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.regexpCode = exports.getEsmExportName = exports.getProperty = exports.safeStringify = exports.stringify = exports.strConcat = exports.addCodeArg = exports.str = exports._ = exports.nil = exports._Code = exports.Name = exports.IDENTIFIER = exports._CodeOrName = void 0;

  class _CodeOrName {
  }
  exports._CodeOrName = _CodeOrName;
  exports.IDENTIFIER = /^[a-z$_][a-z$_0-9]*$/i;

  class Name extends _CodeOrName {
    constructor(s) {
      super();
      if (!exports.IDENTIFIER.test(s))
        throw Error("CodeGen: name must be a valid identifier");
      this.str = s;
    }
    toString() {
      return this.str;
    }
    emptyStr() {
      return !1;
    }
    get names() {
      return { [this.str]: 1 };
    }
  }
  exports.Name = Name;

  class _Code extends _CodeOrName {
    constructor(code) {
      super();
      this._items = typeof code === "string" ? [code] : code;
    }
    toString() {
      return this.str;
    }
    emptyStr() {
      if (this._items.length > 1)
        return !1;
      let item = this._items[0];
      return item === "" || item === '""';
    }
    get str() {
      var _a;
      return (_a = this._str) !== null && _a !== void 0 ? _a : this._str = this._items.reduce((s, c) => `${s}${c}`, "");
    }
    get names() {
      var _a;
      return (_a = this._names) !== null && _a !== void 0 ? _a : this._names = this._items.reduce((names, c) => {
        if (c instanceof Name)
          names[c.str] = (names[c.str] || 0) + 1;
        return names;
      }, {});
    }
  }
  exports._Code = _Code;
  exports.nil = new _Code("");
  function _(strs, ...args) {
    let code = [strs[0]], i = 0;
    while (i < args.length)
      addCodeArg(code, args[i]), code.push(strs[++i]);
    return new _Code(code);
  }
  exports._ = _;
  var plus = new _Code("+");
  function str(strs, ...args) {
    let expr = [safeStringify(strs[0])], i = 0;
    while (i < args.length)
      expr.push(plus), addCodeArg(expr, args[i]), expr.push(plus, safeStringify(strs[++i]));
    return optimize(expr), new _Code(expr);
  }
  exports.str = str;
  function addCodeArg(code, arg) {
    if (arg instanceof _Code)
      code.push(...arg._items);
    else if (arg instanceof Name)
      code.push(arg);
    else
      code.push(interpolate(arg));
  }
  exports.addCodeArg = addCodeArg;
  function optimize(expr) {
    let i = 1;
    while (i < expr.length - 1) {
      if (expr[i] === plus) {
        let res = mergeExprItems(expr[i - 1], expr[i + 1]);
        if (res !== void 0) {
          expr.splice(i - 1, 3, res);
          continue;
        }
        expr[i++] = "+";
      }
      i++;
    }
  }
  function mergeExprItems(a, b) {
    if (b === '""')
      return a;
    if (a === '""')
      return b;
    if (typeof a == "string") {
      if (b instanceof Name || a[a.length - 1] !== '"')
        return;
      if (typeof b != "string")
        return `${a.slice(0, -1)}${b}"`;
      if (b[0] === '"')
        return a.slice(0, -1) + b.slice(1);
      return;
    }
    if (typeof b == "string" && b[0] === '"' && !(a instanceof Name))
      return `"${a}${b.slice(1)}`;
    return;
  }
  function strConcat(c1, c2) {
    return c2.emptyStr() ? c1 : c1.emptyStr() ? c2 : str`${c1}${c2}`;
  }
  exports.strConcat = strConcat;
  function interpolate(x) {
    return typeof x == "number" || typeof x == "boolean" || x === null ? x : safeStringify(Array.isArray(x) ? x.join(",") : x);
  }
  function stringify(x) {
    return new _Code(safeStringify(x));
  }
  exports.stringify = stringify;
  function safeStringify(x) {
    return JSON.stringify(x).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  }
  exports.safeStringify = safeStringify;
  function getProperty(key) {
    return typeof key == "string" && exports.IDENTIFIER.test(key) ? new _Code(`.${key}`) : _`[${key}]`;
  }
  exports.getProperty = getProperty;
  function getEsmExportName(key) {
    if (typeof key == "string" && exports.IDENTIFIER.test(key))
      return new _Code(`${key}`);
    throw Error(`CodeGen: invalid export name: ${key}, use explicit $id name mapping`);
  }
  exports.getEsmExportName = getEsmExportName;
  function regexpCode(rx) {
    return new _Code(rx.toString());
  }
  exports.regexpCode = regexpCode;
});

// node_modules/ajv/dist/compile/codegen/scope.js
var require_scope = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.ValueScope = exports.ValueScopeName = exports.Scope = exports.varKinds = exports.UsedValueState = void 0;
  var code_1 = require_code();

  class ValueError extends Error {
    constructor(name) {
      super(`CodeGen: "code" for ${name} not defined`);
      this.value = name.value;
    }
  }
  var UsedValueState;
  (function(UsedValueState) {
    UsedValueState[UsedValueState.Started = 0] = "Started", UsedValueState[UsedValueState.Completed = 1] = "Completed";
  })(UsedValueState || (exports.UsedValueState = UsedValueState = {}));
  exports.varKinds = {
    const: new code_1.Name("const"),
    let: new code_1.Name("let"),
    var: new code_1.Name("var")
  };

  class Scope {
    constructor({ prefixes, parent } = {}) {
      this._names = {}, this._prefixes = prefixes, this._parent = parent;
    }
    toName(nameOrPrefix) {
      return nameOrPrefix instanceof code_1.Name ? nameOrPrefix : this.name(nameOrPrefix);
    }
    name(prefix) {
      return new code_1.Name(this._newName(prefix));
    }
    _newName(prefix) {
      let ng = this._names[prefix] || this._nameGroup(prefix);
      return `${prefix}${ng.index++}`;
    }
    _nameGroup(prefix) {
      var _a, _b;
      if (((_b = (_a = this._parent) === null || _a === void 0 ? void 0 : _a._prefixes) === null || _b === void 0 ? void 0 : _b.has(prefix)) || this._prefixes && !this._prefixes.has(prefix))
        throw Error(`CodeGen: prefix "${prefix}" is not allowed in this scope`);
      return this._names[prefix] = { prefix, index: 0 };
    }
  }
  exports.Scope = Scope;

  class ValueScopeName extends code_1.Name {
    constructor(prefix, nameStr) {
      super(nameStr);
      this.prefix = prefix;
    }
    setValue(value, { property, itemIndex }) {
      this.value = value, this.scopePath = code_1._`.${new code_1.Name(property)}[${itemIndex}]`;
    }
  }
  exports.ValueScopeName = ValueScopeName;
  var line = code_1._`\n`;

  class ValueScope extends Scope {
    constructor(opts) {
      super(opts);
      this._values = {}, this._scope = opts.scope, this.opts = { ...opts, _n: opts.lines ? line : code_1.nil };
    }
    get() {
      return this._scope;
    }
    name(prefix) {
      return new ValueScopeName(prefix, this._newName(prefix));
    }
    value(nameOrPrefix, value) {
      var _a;
      if (value.ref === void 0)
        throw Error("CodeGen: ref must be passed in value");
      let name = this.toName(nameOrPrefix), { prefix } = name, valueKey = (_a = value.key) !== null && _a !== void 0 ? _a : value.ref, vs = this._values[prefix];
      if (vs) {
        let _name = vs.get(valueKey);
        if (_name)
          return _name;
      } else
        vs = this._values[prefix] = /* @__PURE__ */ new Map;
      vs.set(valueKey, name);
      let s = this._scope[prefix] || (this._scope[prefix] = []), itemIndex = s.length;
      return s[itemIndex] = value.ref, name.setValue(value, { property: prefix, itemIndex }), name;
    }
    getValue(prefix, keyOrRef) {
      let vs = this._values[prefix];
      if (!vs)
        return;
      return vs.get(keyOrRef);
    }
    scopeRefs(scopeName, values = this._values) {
      return this._reduceValues(values, (name) => {
        if (name.scopePath === void 0)
          throw Error(`CodeGen: name "${name}" has no value`);
        return code_1._`${scopeName}${name.scopePath}`;
      });
    }
    scopeCode(values = this._values, usedValues, getCode) {
      return this._reduceValues(values, (name) => {
        if (name.value === void 0)
          throw Error(`CodeGen: name "${name}" has no value`);
        return name.value.code;
      }, usedValues, getCode);
    }
    _reduceValues(values, valueCode, usedValues = {}, getCode) {
      let code = code_1.nil;
      for (let prefix in values) {
        let vs = values[prefix];
        if (!vs)
          continue;
        let nameSet = usedValues[prefix] = usedValues[prefix] || /* @__PURE__ */ new Map;
        vs.forEach((name) => {
          if (nameSet.has(name))
            return;
          nameSet.set(name, UsedValueState.Started);
          let c = valueCode(name);
          if (c) {
            let def = this.opts.es5 ? exports.varKinds.var : exports.varKinds.const;
            code = code_1._`${code}${def} ${name} = ${c};${this.opts._n}`;
          } else if (c = getCode === null || getCode === void 0 ? void 0 : getCode(name))
            code = code_1._`${code}${c}${this.opts._n}`;
          else
            throw new ValueError(name);
          nameSet.set(name, UsedValueState.Completed);
        });
      }
      return code;
    }
  }
  exports.ValueScope = ValueScope;
});

// node_modules/ajv/dist/compile/codegen/index.js
var require_codegen = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.or = exports.and = exports.not = exports.CodeGen = exports.operators = exports.varKinds = exports.ValueScopeName = exports.ValueScope = exports.Scope = exports.Name = exports.regexpCode = exports.stringify = exports.getProperty = exports.nil = exports.strConcat = exports.str = exports._ = void 0;
  var code_1 = require_code(), scope_1 = require_scope(), code_2 = require_code();
  Object.defineProperty(exports, "_", { enumerable: !0, get: function() {
    return code_2._;
  } });
  Object.defineProperty(exports, "str", { enumerable: !0, get: function() {
    return code_2.str;
  } });
  Object.defineProperty(exports, "strConcat", { enumerable: !0, get: function() {
    return code_2.strConcat;
  } });
  Object.defineProperty(exports, "nil", { enumerable: !0, get: function() {
    return code_2.nil;
  } });
  Object.defineProperty(exports, "getProperty", { enumerable: !0, get: function() {
    return code_2.getProperty;
  } });
  Object.defineProperty(exports, "stringify", { enumerable: !0, get: function() {
    return code_2.stringify;
  } });
  Object.defineProperty(exports, "regexpCode", { enumerable: !0, get: function() {
    return code_2.regexpCode;
  } });
  Object.defineProperty(exports, "Name", { enumerable: !0, get: function() {
    return code_2.Name;
  } });
  var scope_2 = require_scope();
  Object.defineProperty(exports, "Scope", { enumerable: !0, get: function() {
    return scope_2.Scope;
  } });
  Object.defineProperty(exports, "ValueScope", { enumerable: !0, get: function() {
    return scope_2.ValueScope;
  } });
  Object.defineProperty(exports, "ValueScopeName", { enumerable: !0, get: function() {
    return scope_2.ValueScopeName;
  } });
  Object.defineProperty(exports, "varKinds", { enumerable: !0, get: function() {
    return scope_2.varKinds;
  } });
  exports.operators = {
    GT: new code_1._Code(">"),
    GTE: new code_1._Code(">="),
    LT: new code_1._Code("<"),
    LTE: new code_1._Code("<="),
    EQ: new code_1._Code("==="),
    NEQ: new code_1._Code("!=="),
    NOT: new code_1._Code("!"),
    OR: new code_1._Code("||"),
    AND: new code_1._Code("&&"),
    ADD: new code_1._Code("+")
  };

  class Node {
    optimizeNodes() {
      return this;
    }
    optimizeNames(_names, _constants) {
      return this;
    }
  }

  class Def extends Node {
    constructor(varKind, name, rhs) {
      super();
      this.varKind = varKind, this.name = name, this.rhs = rhs;
    }
    render({ es5, _n }) {
      let varKind = es5 ? scope_1.varKinds.var : this.varKind, rhs = this.rhs === void 0 ? "" : ` = ${this.rhs}`;
      return `${varKind} ${this.name}${rhs};` + _n;
    }
    optimizeNames(names, constants) {
      if (!names[this.name.str])
        return;
      if (this.rhs)
        this.rhs = optimizeExpr(this.rhs, names, constants);
      return this;
    }
    get names() {
      return this.rhs instanceof code_1._CodeOrName ? this.rhs.names : {};
    }
  }

  class Assign extends Node {
    constructor(lhs, rhs, sideEffects) {
      super();
      this.lhs = lhs, this.rhs = rhs, this.sideEffects = sideEffects;
    }
    render({ _n }) {
      return `${this.lhs} = ${this.rhs};` + _n;
    }
    optimizeNames(names, constants) {
      if (this.lhs instanceof code_1.Name && !names[this.lhs.str] && !this.sideEffects)
        return;
      return this.rhs = optimizeExpr(this.rhs, names, constants), this;
    }
    get names() {
      let names = this.lhs instanceof code_1.Name ? {} : { ...this.lhs.names };
      return addExprNames(names, this.rhs);
    }
  }

  class AssignOp extends Assign {
    constructor(lhs, op, rhs, sideEffects) {
      super(lhs, rhs, sideEffects);
      this.op = op;
    }
    render({ _n }) {
      return `${this.lhs} ${this.op}= ${this.rhs};` + _n;
    }
  }

  class Label extends Node {
    constructor(label) {
      super();
      this.label = label, this.names = {};
    }
    render({ _n }) {
      return `${this.label}:` + _n;
    }
  }

  class Break extends Node {
    constructor(label) {
      super();
      this.label = label, this.names = {};
    }
    render({ _n }) {
      return `break${this.label ? ` ${this.label}` : ""};` + _n;
    }
  }

  class Throw extends Node {
    constructor(error) {
      super();
      this.error = error;
    }
    render({ _n }) {
      return `throw ${this.error};` + _n;
    }
    get names() {
      return this.error.names;
    }
  }

  class AnyCode extends Node {
    constructor(code) {
      super();
      this.code = code;
    }
    render({ _n }) {
      return `${this.code};` + _n;
    }
    optimizeNodes() {
      return `${this.code}` ? this : void 0;
    }
    optimizeNames(names, constants) {
      return this.code = optimizeExpr(this.code, names, constants), this;
    }
    get names() {
      return this.code instanceof code_1._CodeOrName ? this.code.names : {};
    }
  }

  class ParentNode extends Node {
    constructor(nodes = []) {
      super();
      this.nodes = nodes;
    }
    render(opts) {
      return this.nodes.reduce((code, n) => code + n.render(opts), "");
    }
    optimizeNodes() {
      let { nodes } = this, i = nodes.length;
      while (i--) {
        let n = nodes[i].optimizeNodes();
        if (Array.isArray(n))
          nodes.splice(i, 1, ...n);
        else if (n)
          nodes[i] = n;
        else
          nodes.splice(i, 1);
      }
      return nodes.length > 0 ? this : void 0;
    }
    optimizeNames(names, constants) {
      let { nodes } = this, i = nodes.length;
      while (i--) {
        let n = nodes[i];
        if (n.optimizeNames(names, constants))
          continue;
        subtractNames(names, n.names), nodes.splice(i, 1);
      }
      return nodes.length > 0 ? this : void 0;
    }
    get names() {
      return this.nodes.reduce((names, n) => addNames(names, n.names), {});
    }
  }

  class BlockNode extends ParentNode {
    render(opts) {
      return "{" + opts._n + super.render(opts) + "}" + opts._n;
    }
  }

  class Root extends ParentNode {
  }

  class Else extends BlockNode {
  }
  Else.kind = "else";

  class If extends BlockNode {
    constructor(condition, nodes) {
      super(nodes);
      this.condition = condition;
    }
    render(opts) {
      let code = `if(${this.condition})` + super.render(opts);
      if (this.else)
        code += "else " + this.else.render(opts);
      return code;
    }
    optimizeNodes() {
      super.optimizeNodes();
      let cond = this.condition;
      if (cond === !0)
        return this.nodes;
      let e = this.else;
      if (e) {
        let ns = e.optimizeNodes();
        e = this.else = Array.isArray(ns) ? new Else(ns) : ns;
      }
      if (e) {
        if (cond === !1)
          return e instanceof If ? e : e.nodes;
        if (this.nodes.length)
          return this;
        return new If(not(cond), e instanceof If ? [e] : e.nodes);
      }
      if (cond === !1 || !this.nodes.length)
        return;
      return this;
    }
    optimizeNames(names, constants) {
      var _a;
      if (this.else = (_a = this.else) === null || _a === void 0 ? void 0 : _a.optimizeNames(names, constants), !(super.optimizeNames(names, constants) || this.else))
        return;
      return this.condition = optimizeExpr(this.condition, names, constants), this;
    }
    get names() {
      let names = super.names;
      if (addExprNames(names, this.condition), this.else)
        addNames(names, this.else.names);
      return names;
    }
  }
  If.kind = "if";

  class For extends BlockNode {
  }
  For.kind = "for";

  class ForLoop extends For {
    constructor(iteration) {
      super();
      this.iteration = iteration;
    }
    render(opts) {
      return `for(${this.iteration})` + super.render(opts);
    }
    optimizeNames(names, constants) {
      if (!super.optimizeNames(names, constants))
        return;
      return this.iteration = optimizeExpr(this.iteration, names, constants), this;
    }
    get names() {
      return addNames(super.names, this.iteration.names);
    }
  }

  class ForRange extends For {
    constructor(varKind, name, from, to) {
      super();
      this.varKind = varKind, this.name = name, this.from = from, this.to = to;
    }
    render(opts) {
      let varKind = opts.es5 ? scope_1.varKinds.var : this.varKind, { name, from, to } = this;
      return `for(${varKind} ${name}=${from}; ${name}<${to}; ${name}++)` + super.render(opts);
    }
    get names() {
      let names = addExprNames(super.names, this.from);
      return addExprNames(names, this.to);
    }
  }

  class ForIter extends For {
    constructor(loop, varKind, name, iterable) {
      super();
      this.loop = loop, this.varKind = varKind, this.name = name, this.iterable = iterable;
    }
    render(opts) {
      return `for(${this.varKind} ${this.name} ${this.loop} ${this.iterable})` + super.render(opts);
    }
    optimizeNames(names, constants) {
      if (!super.optimizeNames(names, constants))
        return;
      return this.iterable = optimizeExpr(this.iterable, names, constants), this;
    }
    get names() {
      return addNames(super.names, this.iterable.names);
    }
  }

  class Func extends BlockNode {
    constructor(name, args, async) {
      super();
      this.name = name, this.args = args, this.async = async;
    }
    render(opts) {
      return `${this.async ? "async " : ""}function ${this.name}(${this.args})` + super.render(opts);
    }
  }
  Func.kind = "func";

  class Return extends ParentNode {
    render(opts) {
      return "return " + super.render(opts);
    }
  }
  Return.kind = "return";

  class Try extends BlockNode {
    render(opts) {
      let code = "try" + super.render(opts);
      if (this.catch)
        code += this.catch.render(opts);
      if (this.finally)
        code += this.finally.render(opts);
      return code;
    }
    optimizeNodes() {
      var _a, _b;
      return super.optimizeNodes(), (_a = this.catch) === null || _a === void 0 || _a.optimizeNodes(), (_b = this.finally) === null || _b === void 0 || _b.optimizeNodes(), this;
    }
    optimizeNames(names, constants) {
      var _a, _b;
      return super.optimizeNames(names, constants), (_a = this.catch) === null || _a === void 0 || _a.optimizeNames(names, constants), (_b = this.finally) === null || _b === void 0 || _b.optimizeNames(names, constants), this;
    }
    get names() {
      let names = super.names;
      if (this.catch)
        addNames(names, this.catch.names);
      if (this.finally)
        addNames(names, this.finally.names);
      return names;
    }
  }

  class Catch extends BlockNode {
    constructor(error) {
      super();
      this.error = error;
    }
    render(opts) {
      return `catch(${this.error})` + super.render(opts);
    }
  }
  Catch.kind = "catch";

  class Finally extends BlockNode {
    render(opts) {
      return "finally" + super.render(opts);
    }
  }
  Finally.kind = "finally";

  class CodeGen {
    constructor(extScope, opts = {}) {
      this._values = {}, this._blockStarts = [], this._constants = {}, this.opts = { ...opts, _n: opts.lines ? `
` : "" }, this._extScope = extScope, this._scope = new scope_1.Scope({ parent: extScope }), this._nodes = [new Root];
    }
    toString() {
      return this._root.render(this.opts);
    }
    name(prefix) {
      return this._scope.name(prefix);
    }
    scopeName(prefix) {
      return this._extScope.name(prefix);
    }
    scopeValue(prefixOrName, value) {
      let name = this._extScope.value(prefixOrName, value);
      return (this._values[name.prefix] || (this._values[name.prefix] = /* @__PURE__ */ new Set)).add(name), name;
    }
    getScopeValue(prefix, keyOrRef) {
      return this._extScope.getValue(prefix, keyOrRef);
    }
    scopeRefs(scopeName) {
      return this._extScope.scopeRefs(scopeName, this._values);
    }
    scopeCode() {
      return this._extScope.scopeCode(this._values);
    }
    _def(varKind, nameOrPrefix, rhs, constant) {
      let name = this._scope.toName(nameOrPrefix);
      if (rhs !== void 0 && constant)
        this._constants[name.str] = rhs;
      return this._leafNode(new Def(varKind, name, rhs)), name;
    }
    const(nameOrPrefix, rhs, _constant) {
      return this._def(scope_1.varKinds.const, nameOrPrefix, rhs, _constant);
    }
    let(nameOrPrefix, rhs, _constant) {
      return this._def(scope_1.varKinds.let, nameOrPrefix, rhs, _constant);
    }
    var(nameOrPrefix, rhs, _constant) {
      return this._def(scope_1.varKinds.var, nameOrPrefix, rhs, _constant);
    }
    assign(lhs, rhs, sideEffects) {
      return this._leafNode(new Assign(lhs, rhs, sideEffects));
    }
    add(lhs, rhs) {
      return this._leafNode(new AssignOp(lhs, exports.operators.ADD, rhs));
    }
    code(c) {
      if (typeof c == "function")
        c();
      else if (c !== code_1.nil)
        this._leafNode(new AnyCode(c));
      return this;
    }
    object(...keyValues) {
      let code = ["{"];
      for (let [key, value] of keyValues) {
        if (code.length > 1)
          code.push(",");
        if (code.push(key), key !== value || this.opts.es5)
          code.push(":"), code_1.addCodeArg(code, value);
      }
      return code.push("}"), new code_1._Code(code);
    }
    if(condition, thenBody, elseBody) {
      if (this._blockNode(new If(condition)), thenBody && elseBody)
        this.code(thenBody).else().code(elseBody).endIf();
      else if (thenBody)
        this.code(thenBody).endIf();
      else if (elseBody)
        throw Error('CodeGen: "else" body without "then" body');
      return this;
    }
    elseIf(condition) {
      return this._elseNode(new If(condition));
    }
    else() {
      return this._elseNode(new Else);
    }
    endIf() {
      return this._endBlockNode(If, Else);
    }
    _for(node, forBody) {
      if (this._blockNode(node), forBody)
        this.code(forBody).endFor();
      return this;
    }
    for(iteration, forBody) {
      return this._for(new ForLoop(iteration), forBody);
    }
    forRange(nameOrPrefix, from, to, forBody, varKind = this.opts.es5 ? scope_1.varKinds.var : scope_1.varKinds.let) {
      let name = this._scope.toName(nameOrPrefix);
      return this._for(new ForRange(varKind, name, from, to), () => forBody(name));
    }
    forOf(nameOrPrefix, iterable, forBody, varKind = scope_1.varKinds.const) {
      let name = this._scope.toName(nameOrPrefix);
      if (this.opts.es5) {
        let arr = iterable instanceof code_1.Name ? iterable : this.var("_arr", iterable);
        return this.forRange("_i", 0, code_1._`${arr}.length`, (i) => {
          this.var(name, code_1._`${arr}[${i}]`), forBody(name);
        });
      }
      return this._for(new ForIter("of", varKind, name, iterable), () => forBody(name));
    }
    forIn(nameOrPrefix, obj, forBody, varKind = this.opts.es5 ? scope_1.varKinds.var : scope_1.varKinds.const) {
      if (this.opts.ownProperties)
        return this.forOf(nameOrPrefix, code_1._`Object.keys(${obj})`, forBody);
      let name = this._scope.toName(nameOrPrefix);
      return this._for(new ForIter("in", varKind, name, obj), () => forBody(name));
    }
    endFor() {
      return this._endBlockNode(For);
    }
    label(label) {
      return this._leafNode(new Label(label));
    }
    break(label) {
      return this._leafNode(new Break(label));
    }
    return(value) {
      let node = new Return;
      if (this._blockNode(node), this.code(value), node.nodes.length !== 1)
        throw Error('CodeGen: "return" should have one node');
      return this._endBlockNode(Return);
    }
    try(tryBody, catchCode, finallyCode) {
      if (!catchCode && !finallyCode)
        throw Error('CodeGen: "try" without "catch" and "finally"');
      let node = new Try;
      if (this._blockNode(node), this.code(tryBody), catchCode) {
        let error = this.name("e");
        this._currNode = node.catch = new Catch(error), catchCode(error);
      }
      if (finallyCode)
        this._currNode = node.finally = new Finally, this.code(finallyCode);
      return this._endBlockNode(Catch, Finally);
    }
    throw(error) {
      return this._leafNode(new Throw(error));
    }
    block(body, nodeCount) {
      if (this._blockStarts.push(this._nodes.length), body)
        this.code(body).endBlock(nodeCount);
      return this;
    }
    endBlock(nodeCount) {
      let len = this._blockStarts.pop();
      if (len === void 0)
        throw Error("CodeGen: not in self-balancing block");
      let toClose = this._nodes.length - len;
      if (toClose < 0 || nodeCount !== void 0 && toClose !== nodeCount)
        throw Error(`CodeGen: wrong number of nodes: ${toClose} vs ${nodeCount} expected`);
      return this._nodes.length = len, this;
    }
    func(name, args = code_1.nil, async, funcBody) {
      if (this._blockNode(new Func(name, args, async)), funcBody)
        this.code(funcBody).endFunc();
      return this;
    }
    endFunc() {
      return this._endBlockNode(Func);
    }
    optimize(n = 1) {
      while (n-- > 0)
        this._root.optimizeNodes(), this._root.optimizeNames(this._root.names, this._constants);
    }
    _leafNode(node) {
      return this._currNode.nodes.push(node), this;
    }
    _blockNode(node) {
      this._currNode.nodes.push(node), this._nodes.push(node);
    }
    _endBlockNode(N1, N2) {
      let n = this._currNode;
      if (n instanceof N1 || N2 && n instanceof N2)
        return this._nodes.pop(), this;
      throw Error(`CodeGen: not in block "${N2 ? `${N1.kind}/${N2.kind}` : N1.kind}"`);
    }
    _elseNode(node) {
      let n = this._currNode;
      if (!(n instanceof If))
        throw Error('CodeGen: "else" without "if"');
      return this._currNode = n.else = node, this;
    }
    get _root() {
      return this._nodes[0];
    }
    get _currNode() {
      let ns = this._nodes;
      return ns[ns.length - 1];
    }
    set _currNode(node) {
      let ns = this._nodes;
      ns[ns.length - 1] = node;
    }
  }
  exports.CodeGen = CodeGen;
  function addNames(names, from) {
    for (let n in from)
      names[n] = (names[n] || 0) + (from[n] || 0);
    return names;
  }
  function addExprNames(names, from) {
    return from instanceof code_1._CodeOrName ? addNames(names, from.names) : names;
  }
  function optimizeExpr(expr, names, constants) {
    if (expr instanceof code_1.Name)
      return replaceName(expr);
    if (!canOptimize(expr))
      return expr;
    return new code_1._Code(expr._items.reduce((items, c) => {
      if (c instanceof code_1.Name)
        c = replaceName(c);
      if (c instanceof code_1._Code)
        items.push(...c._items);
      else
        items.push(c);
      return items;
    }, []));
    function replaceName(n) {
      let c = constants[n.str];
      if (c === void 0 || names[n.str] !== 1)
        return n;
      return delete names[n.str], c;
    }
    function canOptimize(e) {
      return e instanceof code_1._Code && e._items.some((c) => c instanceof code_1.Name && names[c.str] === 1 && constants[c.str] !== void 0);
    }
  }
  function subtractNames(names, from) {
    for (let n in from)
      names[n] = (names[n] || 0) - (from[n] || 0);
  }
  function not(x) {
    return typeof x == "boolean" || typeof x == "number" || x === null ? !x : code_1._`!${par(x)}`;
  }
  exports.not = not;
  var andCode = mappend(exports.operators.AND);
  function and(...args) {
    return args.reduce(andCode);
  }
  exports.and = and;
  var orCode = mappend(exports.operators.OR);
  function or(...args) {
    return args.reduce(orCode);
  }
  exports.or = or;
  function mappend(op) {
    return (x, y) => x === code_1.nil ? y : y === code_1.nil ? x : code_1._`${par(x)} ${op} ${par(y)}`;
  }
  function par(x) {
    return x instanceof code_1.Name ? x : code_1._`(${x})`;
  }
});

// node_modules/ajv/dist/compile/util.js
var require_util = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.checkStrictMode = exports.getErrorPath = exports.Type = exports.useFunc = exports.setEvaluated = exports.evaluatedPropsToName = exports.mergeEvaluated = exports.eachItem = exports.unescapeJsonPointer = exports.escapeJsonPointer = exports.escapeFragment = exports.unescapeFragment = exports.schemaRefOrVal = exports.schemaHasRulesButRef = exports.schemaHasRules = exports.checkUnknownRules = exports.alwaysValidSchema = exports.toHash = void 0;
  var codegen_1 = require_codegen(), code_1 = require_code();
  function toHash(arr) {
    let hash = {};
    for (let item of arr)
      hash[item] = !0;
    return hash;
  }
  exports.toHash = toHash;
  function alwaysValidSchema(it, schema) {
    if (typeof schema == "boolean")
      return schema;
    if (Object.keys(schema).length === 0)
      return !0;
    return checkUnknownRules(it, schema), !schemaHasRules(schema, it.self.RULES.all);
  }
  exports.alwaysValidSchema = alwaysValidSchema;
  function checkUnknownRules(it, schema = it.schema) {
    let { opts, self } = it;
    if (!opts.strictSchema)
      return;
    if (typeof schema === "boolean")
      return;
    let rules = self.RULES.keywords;
    for (let key in schema)
      if (!rules[key])
        checkStrictMode(it, `unknown keyword: "${key}"`);
  }
  exports.checkUnknownRules = checkUnknownRules;
  function schemaHasRules(schema, rules) {
    if (typeof schema == "boolean")
      return !schema;
    for (let key in schema)
      if (rules[key])
        return !0;
    return !1;
  }
  exports.schemaHasRules = schemaHasRules;
  function schemaHasRulesButRef(schema, RULES) {
    if (typeof schema == "boolean")
      return !schema;
    for (let key in schema)
      if (key !== "$ref" && RULES.all[key])
        return !0;
    return !1;
  }
  exports.schemaHasRulesButRef = schemaHasRulesButRef;
  function schemaRefOrVal({ topSchemaRef, schemaPath }, schema, keyword, $data) {
    if (!$data) {
      if (typeof schema == "number" || typeof schema == "boolean")
        return schema;
      if (typeof schema == "string")
        return codegen_1._`${schema}`;
    }
    return codegen_1._`${topSchemaRef}${schemaPath}${codegen_1.getProperty(keyword)}`;
  }
  exports.schemaRefOrVal = schemaRefOrVal;
  function unescapeFragment(str) {
    return unescapeJsonPointer(decodeURIComponent(str));
  }
  exports.unescapeFragment = unescapeFragment;
  function escapeFragment(str) {
    return encodeURIComponent(escapeJsonPointer(str));
  }
  exports.escapeFragment = escapeFragment;
  function escapeJsonPointer(str) {
    if (typeof str == "number")
      return `${str}`;
    return str.replace(/~/g, "~0").replace(/\//g, "~1");
  }
  exports.escapeJsonPointer = escapeJsonPointer;
  function unescapeJsonPointer(str) {
    return str.replace(/~1/g, "/").replace(/~0/g, "~");
  }
  exports.unescapeJsonPointer = unescapeJsonPointer;
  function eachItem(xs, f) {
    if (Array.isArray(xs))
      for (let x of xs)
        f(x);
    else
      f(xs);
  }
  exports.eachItem = eachItem;
  function makeMergeEvaluated({ mergeNames, mergeToName, mergeValues, resultToName }) {
    return (gen, from, to, toName) => {
      let res = to === void 0 ? from : to instanceof codegen_1.Name ? (from instanceof codegen_1.Name ? mergeNames(gen, from, to) : mergeToName(gen, from, to), to) : from instanceof codegen_1.Name ? (mergeToName(gen, to, from), from) : mergeValues(from, to);
      return toName === codegen_1.Name && !(res instanceof codegen_1.Name) ? resultToName(gen, res) : res;
    };
  }
  exports.mergeEvaluated = {
    props: makeMergeEvaluated({
      mergeNames: (gen, from, to) => gen.if(codegen_1._`${to} !== true && ${from} !== undefined`, () => {
        gen.if(codegen_1._`${from} === true`, () => gen.assign(to, !0), () => gen.assign(to, codegen_1._`${to} || {}`).code(codegen_1._`Object.assign(${to}, ${from})`));
      }),
      mergeToName: (gen, from, to) => gen.if(codegen_1._`${to} !== true`, () => {
        if (from === !0)
          gen.assign(to, !0);
        else
          gen.assign(to, codegen_1._`${to} || {}`), setEvaluated(gen, to, from);
      }),
      mergeValues: (from, to) => from === !0 ? !0 : { ...from, ...to },
      resultToName: evaluatedPropsToName
    }),
    items: makeMergeEvaluated({
      mergeNames: (gen, from, to) => gen.if(codegen_1._`${to} !== true && ${from} !== undefined`, () => gen.assign(to, codegen_1._`${from} === true ? true : ${to} > ${from} ? ${to} : ${from}`)),
      mergeToName: (gen, from, to) => gen.if(codegen_1._`${to} !== true`, () => gen.assign(to, from === !0 ? !0 : codegen_1._`${to} > ${from} ? ${to} : ${from}`)),
      mergeValues: (from, to) => from === !0 ? !0 : Math.max(from, to),
      resultToName: (gen, items) => gen.var("items", items)
    })
  };
  function evaluatedPropsToName(gen, ps) {
    if (ps === !0)
      return gen.var("props", !0);
    let props = gen.var("props", codegen_1._`{}`);
    if (ps !== void 0)
      setEvaluated(gen, props, ps);
    return props;
  }
  exports.evaluatedPropsToName = evaluatedPropsToName;
  function setEvaluated(gen, props, ps) {
    Object.keys(ps).forEach((p) => gen.assign(codegen_1._`${props}${codegen_1.getProperty(p)}`, !0));
  }
  exports.setEvaluated = setEvaluated;
  var snippets = {};
  function useFunc(gen, f) {
    return gen.scopeValue("func", {
      ref: f,
      code: snippets[f.code] || (snippets[f.code] = new code_1._Code(f.code))
    });
  }
  exports.useFunc = useFunc;
  var Type;
  (function(Type) {
    Type[Type.Num = 0] = "Num", Type[Type.Str = 1] = "Str";
  })(Type || (exports.Type = Type = {}));
  function getErrorPath(dataProp, dataPropType, jsPropertySyntax) {
    if (dataProp instanceof codegen_1.Name) {
      let isNumber = dataPropType === Type.Num;
      return jsPropertySyntax ? isNumber ? codegen_1._`"[" + ${dataProp} + "]"` : codegen_1._`"['" + ${dataProp} + "']"` : isNumber ? codegen_1._`"/" + ${dataProp}` : codegen_1._`"/" + ${dataProp}.replace(/~/g, "~0").replace(/\\//g, "~1")`;
    }
    return jsPropertySyntax ? codegen_1.getProperty(dataProp).toString() : "/" + escapeJsonPointer(dataProp);
  }
  exports.getErrorPath = getErrorPath;
  function checkStrictMode(it, msg, mode = it.opts.strictSchema) {
    if (!mode)
      return;
    if (msg = `strict mode: ${msg}`, mode === !0)
      throw Error(msg);
    it.self.logger.warn(msg);
  }
  exports.checkStrictMode = checkStrictMode;
});

// node_modules/ajv/dist/compile/names.js
var require_names = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), names = {
    data: new codegen_1.Name("data"),
    valCxt: new codegen_1.Name("valCxt"),
    instancePath: new codegen_1.Name("instancePath"),
    parentData: new codegen_1.Name("parentData"),
    parentDataProperty: new codegen_1.Name("parentDataProperty"),
    rootData: new codegen_1.Name("rootData"),
    dynamicAnchors: new codegen_1.Name("dynamicAnchors"),
    vErrors: new codegen_1.Name("vErrors"),
    errors: new codegen_1.Name("errors"),
    this: new codegen_1.Name("this"),
    self: new codegen_1.Name("self"),
    scope: new codegen_1.Name("scope"),
    json: new codegen_1.Name("json"),
    jsonPos: new codegen_1.Name("jsonPos"),
    jsonLen: new codegen_1.Name("jsonLen"),
    jsonPart: new codegen_1.Name("jsonPart")
  };
  exports.default = names;
});

// node_modules/ajv/dist/compile/errors.js
var require_errors = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.extendErrors = exports.resetErrorsCount = exports.reportExtraError = exports.reportError = exports.keyword$DataError = exports.keywordError = void 0;
  var codegen_1 = require_codegen(), util_1 = require_util(), names_1 = require_names();
  exports.keywordError = {
    message: ({ keyword }) => codegen_1.str`must pass "${keyword}" keyword validation`
  };
  exports.keyword$DataError = {
    message: ({ keyword, schemaType }) => schemaType ? codegen_1.str`"${keyword}" keyword must be ${schemaType} ($data)` : codegen_1.str`"${keyword}" keyword is invalid ($data)`
  };
  function reportError(cxt, error = exports.keywordError, errorPaths, overrideAllErrors) {
    let { it } = cxt, { gen, compositeRule, allErrors } = it, errObj = errorObjectCode(cxt, error, errorPaths);
    if (overrideAllErrors !== null && overrideAllErrors !== void 0 ? overrideAllErrors : compositeRule || allErrors)
      addError(gen, errObj);
    else
      returnErrors(it, codegen_1._`[${errObj}]`);
  }
  exports.reportError = reportError;
  function reportExtraError(cxt, error = exports.keywordError, errorPaths) {
    let { it } = cxt, { gen, compositeRule, allErrors } = it, errObj = errorObjectCode(cxt, error, errorPaths);
    if (addError(gen, errObj), !(compositeRule || allErrors))
      returnErrors(it, names_1.default.vErrors);
  }
  exports.reportExtraError = reportExtraError;
  function resetErrorsCount(gen, errsCount) {
    gen.assign(names_1.default.errors, errsCount), gen.if(codegen_1._`${names_1.default.vErrors} !== null`, () => gen.if(errsCount, () => gen.assign(codegen_1._`${names_1.default.vErrors}.length`, errsCount), () => gen.assign(names_1.default.vErrors, null)));
  }
  exports.resetErrorsCount = resetErrorsCount;
  function extendErrors({ gen, keyword, schemaValue, data, errsCount, it }) {
    if (errsCount === void 0)
      throw Error("ajv implementation error");
    let err = gen.name("err");
    gen.forRange("i", errsCount, names_1.default.errors, (i) => {
      if (gen.const(err, codegen_1._`${names_1.default.vErrors}[${i}]`), gen.if(codegen_1._`${err}.instancePath === undefined`, () => gen.assign(codegen_1._`${err}.instancePath`, codegen_1.strConcat(names_1.default.instancePath, it.errorPath))), gen.assign(codegen_1._`${err}.schemaPath`, codegen_1.str`${it.errSchemaPath}/${keyword}`), it.opts.verbose)
        gen.assign(codegen_1._`${err}.schema`, schemaValue), gen.assign(codegen_1._`${err}.data`, data);
    });
  }
  exports.extendErrors = extendErrors;
  function addError(gen, errObj) {
    let err = gen.const("err", errObj);
    gen.if(codegen_1._`${names_1.default.vErrors} === null`, () => gen.assign(names_1.default.vErrors, codegen_1._`[${err}]`), codegen_1._`${names_1.default.vErrors}.push(${err})`), gen.code(codegen_1._`${names_1.default.errors}++`);
  }
  function returnErrors(it, errs) {
    let { gen, validateName, schemaEnv } = it;
    if (schemaEnv.$async)
      gen.throw(codegen_1._`new ${it.ValidationError}(${errs})`);
    else
      gen.assign(codegen_1._`${validateName}.errors`, errs), gen.return(!1);
  }
  var E = {
    keyword: new codegen_1.Name("keyword"),
    schemaPath: new codegen_1.Name("schemaPath"),
    params: new codegen_1.Name("params"),
    propertyName: new codegen_1.Name("propertyName"),
    message: new codegen_1.Name("message"),
    schema: new codegen_1.Name("schema"),
    parentSchema: new codegen_1.Name("parentSchema")
  };
  function errorObjectCode(cxt, error, errorPaths) {
    let { createErrors } = cxt.it;
    if (createErrors === !1)
      return codegen_1._`{}`;
    return errorObject(cxt, error, errorPaths);
  }
  function errorObject(cxt, error, errorPaths = {}) {
    let { gen, it } = cxt, keyValues = [
      errorInstancePath(it, errorPaths),
      errorSchemaPath(cxt, errorPaths)
    ];
    return extraErrorProps(cxt, error, keyValues), gen.object(...keyValues);
  }
  function errorInstancePath({ errorPath }, { instancePath }) {
    let instPath = instancePath ? codegen_1.str`${errorPath}${util_1.getErrorPath(instancePath, util_1.Type.Str)}` : errorPath;
    return [names_1.default.instancePath, codegen_1.strConcat(names_1.default.instancePath, instPath)];
  }
  function errorSchemaPath({ keyword, it: { errSchemaPath } }, { schemaPath, parentSchema }) {
    let schPath = parentSchema ? errSchemaPath : codegen_1.str`${errSchemaPath}/${keyword}`;
    if (schemaPath)
      schPath = codegen_1.str`${schPath}${util_1.getErrorPath(schemaPath, util_1.Type.Str)}`;
    return [E.schemaPath, schPath];
  }
  function extraErrorProps(cxt, { params, message }, keyValues) {
    let { keyword, data, schemaValue, it } = cxt, { opts, propertyName, topSchemaRef, schemaPath } = it;
    if (keyValues.push([E.keyword, keyword], [E.params, typeof params == "function" ? params(cxt) : params || codegen_1._`{}`]), opts.messages)
      keyValues.push([E.message, typeof message == "function" ? message(cxt) : message]);
    if (opts.verbose)
      keyValues.push([E.schema, schemaValue], [E.parentSchema, codegen_1._`${topSchemaRef}${schemaPath}`], [names_1.default.data, data]);
    if (propertyName)
      keyValues.push([E.propertyName, propertyName]);
  }
});

// node_modules/ajv/dist/compile/validate/boolSchema.js
var require_boolSchema = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.boolOrEmptySchema = exports.topBoolOrEmptySchema = void 0;
  var errors_1 = require_errors(), codegen_1 = require_codegen(), names_1 = require_names(), boolError = {
    message: "boolean schema is false"
  };
  function topBoolOrEmptySchema(it) {
    let { gen, schema, validateName } = it;
    if (schema === !1)
      falseSchemaError(it, !1);
    else if (typeof schema == "object" && schema.$async === !0)
      gen.return(names_1.default.data);
    else
      gen.assign(codegen_1._`${validateName}.errors`, null), gen.return(!0);
  }
  exports.topBoolOrEmptySchema = topBoolOrEmptySchema;
  function boolOrEmptySchema(it, valid) {
    let { gen, schema } = it;
    if (schema === !1)
      gen.var(valid, !1), falseSchemaError(it);
    else
      gen.var(valid, !0);
  }
  exports.boolOrEmptySchema = boolOrEmptySchema;
  function falseSchemaError(it, overrideAllErrors) {
    let { gen, data } = it;
    errors_1.reportError({
      gen,
      keyword: "false schema",
      data,
      schema: !1,
      schemaCode: !1,
      schemaValue: !1,
      params: {},
      it
    }, boolError, void 0, overrideAllErrors);
  }
});

// node_modules/ajv/dist/compile/rules.js
var require_rules = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.getRules = exports.isJSONType = void 0;
  var _jsonTypes = ["string", "number", "integer", "boolean", "null", "object", "array"], jsonTypes = new Set(_jsonTypes);
  function isJSONType(x) {
    return typeof x == "string" && jsonTypes.has(x);
  }
  exports.isJSONType = isJSONType;
  function getRules() {
    let groups = {
      number: { type: "number", rules: [] },
      string: { type: "string", rules: [] },
      array: { type: "array", rules: [] },
      object: { type: "object", rules: [] }
    };
    return {
      types: { ...groups, integer: !0, boolean: !0, null: !0 },
      rules: [{ rules: [] }, groups.number, groups.string, groups.array, groups.object],
      post: { rules: [] },
      all: {},
      keywords: {}
    };
  }
  exports.getRules = getRules;
});

// node_modules/ajv/dist/compile/validate/applicability.js
var require_applicability = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.shouldUseRule = exports.shouldUseGroup = exports.schemaHasRulesForType = void 0;
  function schemaHasRulesForType({ schema, self }, type) {
    let group = self.RULES.types[type];
    return group && group !== !0 && shouldUseGroup(schema, group);
  }
  exports.schemaHasRulesForType = schemaHasRulesForType;
  function shouldUseGroup(schema, group) {
    return group.rules.some((rule) => shouldUseRule(schema, rule));
  }
  exports.shouldUseGroup = shouldUseGroup;
  function shouldUseRule(schema, rule) {
    var _a;
    return schema[rule.keyword] !== void 0 || ((_a = rule.definition.implements) === null || _a === void 0 ? void 0 : _a.some((kwd) => schema[kwd] !== void 0));
  }
  exports.shouldUseRule = shouldUseRule;
});

// node_modules/ajv/dist/compile/validate/dataType.js
var require_dataType = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.reportTypeError = exports.checkDataTypes = exports.checkDataType = exports.coerceAndCheckDataType = exports.getJSONTypes = exports.getSchemaTypes = exports.DataType = void 0;
  var rules_1 = require_rules(), applicability_1 = require_applicability(), errors_1 = require_errors(), codegen_1 = require_codegen(), util_1 = require_util(), DataType;
  (function(DataType) {
    DataType[DataType.Correct = 0] = "Correct", DataType[DataType.Wrong = 1] = "Wrong";
  })(DataType || (exports.DataType = DataType = {}));
  function getSchemaTypes(schema) {
    let types = getJSONTypes(schema.type);
    if (types.includes("null")) {
      if (schema.nullable === !1)
        throw Error("type: null contradicts nullable: false");
    } else {
      if (!types.length && schema.nullable !== void 0)
        throw Error('"nullable" cannot be used without "type"');
      if (schema.nullable === !0)
        types.push("null");
    }
    return types;
  }
  exports.getSchemaTypes = getSchemaTypes;
  function getJSONTypes(ts) {
    let types = Array.isArray(ts) ? ts : ts ? [ts] : [];
    if (types.every(rules_1.isJSONType))
      return types;
    throw Error("type must be JSONType or JSONType[]: " + types.join(","));
  }
  exports.getJSONTypes = getJSONTypes;
  function coerceAndCheckDataType(it, types) {
    let { gen, data, opts } = it, coerceTo = coerceToTypes(types, opts.coerceTypes), checkTypes = types.length > 0 && !(coerceTo.length === 0 && types.length === 1 && applicability_1.schemaHasRulesForType(it, types[0]));
    if (checkTypes) {
      let wrongType = checkDataTypes(types, data, opts.strictNumbers, DataType.Wrong);
      gen.if(wrongType, () => {
        if (coerceTo.length)
          coerceData(it, types, coerceTo);
        else
          reportTypeError(it);
      });
    }
    return checkTypes;
  }
  exports.coerceAndCheckDataType = coerceAndCheckDataType;
  var COERCIBLE = /* @__PURE__ */ new Set(["string", "number", "integer", "boolean", "null"]);
  function coerceToTypes(types, coerceTypes) {
    return coerceTypes ? types.filter((t) => COERCIBLE.has(t) || coerceTypes === "array" && t === "array") : [];
  }
  function coerceData(it, types, coerceTo) {
    let { gen, data, opts } = it, dataType = gen.let("dataType", codegen_1._`typeof ${data}`), coerced = gen.let("coerced", codegen_1._`undefined`);
    if (opts.coerceTypes === "array")
      gen.if(codegen_1._`${dataType} == 'object' && Array.isArray(${data}) && ${data}.length == 1`, () => gen.assign(data, codegen_1._`${data}[0]`).assign(dataType, codegen_1._`typeof ${data}`).if(checkDataTypes(types, data, opts.strictNumbers), () => gen.assign(coerced, data)));
    gen.if(codegen_1._`${coerced} !== undefined`);
    for (let t of coerceTo)
      if (COERCIBLE.has(t) || t === "array" && opts.coerceTypes === "array")
        coerceSpecificType(t);
    gen.else(), reportTypeError(it), gen.endIf(), gen.if(codegen_1._`${coerced} !== undefined`, () => {
      gen.assign(data, coerced), assignParentData(it, coerced);
    });
    function coerceSpecificType(t) {
      switch (t) {
        case "string":
          gen.elseIf(codegen_1._`${dataType} == "number" || ${dataType} == "boolean"`).assign(coerced, codegen_1._`"" + ${data}`).elseIf(codegen_1._`${data} === null`).assign(coerced, codegen_1._`""`);
          return;
        case "number":
          gen.elseIf(codegen_1._`${dataType} == "boolean" || ${data} === null
              || (${dataType} == "string" && ${data} && ${data} == +${data})`).assign(coerced, codegen_1._`+${data}`);
          return;
        case "integer":
          gen.elseIf(codegen_1._`${dataType} === "boolean" || ${data} === null
              || (${dataType} === "string" && ${data} && ${data} == +${data} && !(${data} % 1))`).assign(coerced, codegen_1._`+${data}`);
          return;
        case "boolean":
          gen.elseIf(codegen_1._`${data} === "false" || ${data} === 0 || ${data} === null`).assign(coerced, !1).elseIf(codegen_1._`${data} === "true" || ${data} === 1`).assign(coerced, !0);
          return;
        case "null":
          gen.elseIf(codegen_1._`${data} === "" || ${data} === 0 || ${data} === false`), gen.assign(coerced, null);
          return;
        case "array":
          gen.elseIf(codegen_1._`${dataType} === "string" || ${dataType} === "number"
              || ${dataType} === "boolean" || ${data} === null`).assign(coerced, codegen_1._`[${data}]`);
      }
    }
  }
  function assignParentData({ gen, parentData, parentDataProperty }, expr) {
    gen.if(codegen_1._`${parentData} !== undefined`, () => gen.assign(codegen_1._`${parentData}[${parentDataProperty}]`, expr));
  }
  function checkDataType(dataType, data, strictNums, correct = DataType.Correct) {
    let EQ = correct === DataType.Correct ? codegen_1.operators.EQ : codegen_1.operators.NEQ, cond;
    switch (dataType) {
      case "null":
        return codegen_1._`${data} ${EQ} null`;
      case "array":
        cond = codegen_1._`Array.isArray(${data})`;
        break;
      case "object":
        cond = codegen_1._`${data} && typeof ${data} == "object" && !Array.isArray(${data})`;
        break;
      case "integer":
        cond = numCond(codegen_1._`!(${data} % 1) && !isNaN(${data})`);
        break;
      case "number":
        cond = numCond();
        break;
      default:
        return codegen_1._`typeof ${data} ${EQ} ${dataType}`;
    }
    return correct === DataType.Correct ? cond : codegen_1.not(cond);
    function numCond(_cond = codegen_1.nil) {
      return codegen_1.and(codegen_1._`typeof ${data} == "number"`, _cond, strictNums ? codegen_1._`isFinite(${data})` : codegen_1.nil);
    }
  }
  exports.checkDataType = checkDataType;
  function checkDataTypes(dataTypes, data, strictNums, correct) {
    if (dataTypes.length === 1)
      return checkDataType(dataTypes[0], data, strictNums, correct);
    let cond, types = util_1.toHash(dataTypes);
    if (types.array && types.object) {
      let notObj = codegen_1._`typeof ${data} != "object"`;
      cond = types.null ? notObj : codegen_1._`!${data} || ${notObj}`, delete types.null, delete types.array, delete types.object;
    } else
      cond = codegen_1.nil;
    if (types.number)
      delete types.integer;
    for (let t in types)
      cond = codegen_1.and(cond, checkDataType(t, data, strictNums, correct));
    return cond;
  }
  exports.checkDataTypes = checkDataTypes;
  var typeError = {
    message: ({ schema }) => `must be ${schema}`,
    params: ({ schema, schemaValue }) => typeof schema == "string" ? codegen_1._`{type: ${schema}}` : codegen_1._`{type: ${schemaValue}}`
  };
  function reportTypeError(it) {
    let cxt = getTypeErrorContext(it);
    errors_1.reportError(cxt, typeError);
  }
  exports.reportTypeError = reportTypeError;
  function getTypeErrorContext(it) {
    let { gen, data, schema } = it, schemaCode = util_1.schemaRefOrVal(it, schema, "type");
    return {
      gen,
      keyword: "type",
      data,
      schema: schema.type,
      schemaCode,
      schemaValue: schemaCode,
      parentSchema: schema,
      params: {},
      it
    };
  }
});

// node_modules/ajv/dist/compile/validate/defaults.js
var require_defaults = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.assignDefaults = void 0;
  var codegen_1 = require_codegen(), util_1 = require_util();
  function assignDefaults(it, ty) {
    let { properties, items } = it.schema;
    if (ty === "object" && properties)
      for (let key in properties)
        assignDefault(it, key, properties[key].default);
    else if (ty === "array" && Array.isArray(items))
      items.forEach((sch, i) => assignDefault(it, i, sch.default));
  }
  exports.assignDefaults = assignDefaults;
  function assignDefault(it, prop, defaultValue) {
    let { gen, compositeRule, data, opts } = it;
    if (defaultValue === void 0)
      return;
    let childData = codegen_1._`${data}${codegen_1.getProperty(prop)}`;
    if (compositeRule) {
      util_1.checkStrictMode(it, `default is ignored for: ${childData}`);
      return;
    }
    let condition = codegen_1._`${childData} === undefined`;
    if (opts.useDefaults === "empty")
      condition = codegen_1._`${condition} || ${childData} === null || ${childData} === ""`;
    gen.if(condition, codegen_1._`${childData} = ${codegen_1.stringify(defaultValue)}`);
  }
});

// node_modules/ajv/dist/vocabularies/code.js
var require_code2 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.validateUnion = exports.validateArray = exports.usePattern = exports.callValidateCode = exports.schemaProperties = exports.allSchemaProperties = exports.noPropertyInData = exports.propertyInData = exports.isOwnProperty = exports.hasPropFunc = exports.reportMissingProp = exports.checkMissingProp = exports.checkReportMissingProp = void 0;
  var codegen_1 = require_codegen(), util_1 = require_util(), names_1 = require_names(), util_2 = require_util();
  function checkReportMissingProp(cxt, prop) {
    let { gen, data, it } = cxt;
    gen.if(noPropertyInData(gen, data, prop, it.opts.ownProperties), () => {
      cxt.setParams({ missingProperty: codegen_1._`${prop}` }, !0), cxt.error();
    });
  }
  exports.checkReportMissingProp = checkReportMissingProp;
  function checkMissingProp({ gen, data, it: { opts } }, properties, missing) {
    return codegen_1.or(...properties.map((prop) => codegen_1.and(noPropertyInData(gen, data, prop, opts.ownProperties), codegen_1._`${missing} = ${prop}`)));
  }
  exports.checkMissingProp = checkMissingProp;
  function reportMissingProp(cxt, missing) {
    cxt.setParams({ missingProperty: missing }, !0), cxt.error();
  }
  exports.reportMissingProp = reportMissingProp;
  function hasPropFunc(gen) {
    return gen.scopeValue("func", {
      ref: Object.prototype.hasOwnProperty,
      code: codegen_1._`Object.prototype.hasOwnProperty`
    });
  }
  exports.hasPropFunc = hasPropFunc;
  function isOwnProperty(gen, data, property) {
    return codegen_1._`${hasPropFunc(gen)}.call(${data}, ${property})`;
  }
  exports.isOwnProperty = isOwnProperty;
  function propertyInData(gen, data, property, ownProperties) {
    let cond = codegen_1._`${data}${codegen_1.getProperty(property)} !== undefined`;
    return ownProperties ? codegen_1._`${cond} && ${isOwnProperty(gen, data, property)}` : cond;
  }
  exports.propertyInData = propertyInData;
  function noPropertyInData(gen, data, property, ownProperties) {
    let cond = codegen_1._`${data}${codegen_1.getProperty(property)} === undefined`;
    return ownProperties ? codegen_1.or(cond, codegen_1.not(isOwnProperty(gen, data, property))) : cond;
  }
  exports.noPropertyInData = noPropertyInData;
  function allSchemaProperties(schemaMap) {
    return schemaMap ? Object.keys(schemaMap).filter((p) => p !== "__proto__") : [];
  }
  exports.allSchemaProperties = allSchemaProperties;
  function schemaProperties(it, schemaMap) {
    return allSchemaProperties(schemaMap).filter((p) => !util_1.alwaysValidSchema(it, schemaMap[p]));
  }
  exports.schemaProperties = schemaProperties;
  function callValidateCode({ schemaCode, data, it: { gen, topSchemaRef, schemaPath, errorPath }, it }, func, context, passSchema) {
    let dataAndSchema = passSchema ? codegen_1._`${schemaCode}, ${data}, ${topSchemaRef}${schemaPath}` : data, valCxt = [
      [names_1.default.instancePath, codegen_1.strConcat(names_1.default.instancePath, errorPath)],
      [names_1.default.parentData, it.parentData],
      [names_1.default.parentDataProperty, it.parentDataProperty],
      [names_1.default.rootData, names_1.default.rootData]
    ];
    if (it.opts.dynamicRef)
      valCxt.push([names_1.default.dynamicAnchors, names_1.default.dynamicAnchors]);
    let args = codegen_1._`${dataAndSchema}, ${gen.object(...valCxt)}`;
    return context !== codegen_1.nil ? codegen_1._`${func}.call(${context}, ${args})` : codegen_1._`${func}(${args})`;
  }
  exports.callValidateCode = callValidateCode;
  var newRegExp = codegen_1._`new RegExp`;
  function usePattern({ gen, it: { opts } }, pattern) {
    let u = opts.unicodeRegExp ? "u" : "", { regExp } = opts.code, rx = regExp(pattern, u);
    return gen.scopeValue("pattern", {
      key: rx.toString(),
      ref: rx,
      code: codegen_1._`${regExp.code === "new RegExp" ? newRegExp : util_2.useFunc(gen, regExp)}(${pattern}, ${u})`
    });
  }
  exports.usePattern = usePattern;
  function validateArray(cxt) {
    let { gen, data, keyword, it } = cxt, valid = gen.name("valid");
    if (it.allErrors) {
      let validArr = gen.let("valid", !0);
      return validateItems(() => gen.assign(validArr, !1)), validArr;
    }
    return gen.var(valid, !0), validateItems(() => gen.break()), valid;
    function validateItems(notValid) {
      let len = gen.const("len", codegen_1._`${data}.length`);
      gen.forRange("i", 0, len, (i) => {
        cxt.subschema({
          keyword,
          dataProp: i,
          dataPropType: util_1.Type.Num
        }, valid), gen.if(codegen_1.not(valid), notValid);
      });
    }
  }
  exports.validateArray = validateArray;
  function validateUnion(cxt) {
    let { gen, schema, keyword, it } = cxt;
    if (!Array.isArray(schema))
      throw Error("ajv implementation error");
    if (schema.some((sch) => util_1.alwaysValidSchema(it, sch)) && !it.opts.unevaluated)
      return;
    let valid = gen.let("valid", !1), schValid = gen.name("_valid");
    gen.block(() => schema.forEach((_sch, i) => {
      let schCxt = cxt.subschema({
        keyword,
        schemaProp: i,
        compositeRule: !0
      }, schValid);
      if (gen.assign(valid, codegen_1._`${valid} || ${schValid}`), !cxt.mergeValidEvaluated(schCxt, schValid))
        gen.if(codegen_1.not(valid));
    })), cxt.result(valid, () => cxt.reset(), () => cxt.error(!0));
  }
  exports.validateUnion = validateUnion;
});

// node_modules/ajv/dist/compile/validate/keyword.js
var require_keyword = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.validateKeywordUsage = exports.validSchemaType = exports.funcKeywordCode = exports.macroKeywordCode = void 0;
  var codegen_1 = require_codegen(), names_1 = require_names(), code_1 = require_code2(), errors_1 = require_errors();
  function macroKeywordCode(cxt, def) {
    let { gen, keyword, schema, parentSchema, it } = cxt, macroSchema = def.macro.call(it.self, schema, parentSchema, it), schemaRef = useKeyword(gen, keyword, macroSchema);
    if (it.opts.validateSchema !== !1)
      it.self.validateSchema(macroSchema, !0);
    let valid = gen.name("valid");
    cxt.subschema({
      schema: macroSchema,
      schemaPath: codegen_1.nil,
      errSchemaPath: `${it.errSchemaPath}/${keyword}`,
      topSchemaRef: schemaRef,
      compositeRule: !0
    }, valid), cxt.pass(valid, () => cxt.error(!0));
  }
  exports.macroKeywordCode = macroKeywordCode;
  function funcKeywordCode(cxt, def) {
    var _a;
    let { gen, keyword, schema, parentSchema, $data, it } = cxt;
    checkAsyncKeyword(it, def);
    let validate = !$data && def.compile ? def.compile.call(it.self, schema, parentSchema, it) : def.validate, validateRef = useKeyword(gen, keyword, validate), valid = gen.let("valid");
    cxt.block$data(valid, validateKeyword), cxt.ok((_a = def.valid) !== null && _a !== void 0 ? _a : valid);
    function validateKeyword() {
      if (def.errors === !1) {
        if (assignValid(), def.modifying)
          modifyData(cxt);
        reportErrs(() => cxt.error());
      } else {
        let ruleErrs = def.async ? validateAsync() : validateSync();
        if (def.modifying)
          modifyData(cxt);
        reportErrs(() => addErrs(cxt, ruleErrs));
      }
    }
    function validateAsync() {
      let ruleErrs = gen.let("ruleErrs", null);
      return gen.try(() => assignValid(codegen_1._`await `), (e) => gen.assign(valid, !1).if(codegen_1._`${e} instanceof ${it.ValidationError}`, () => gen.assign(ruleErrs, codegen_1._`${e}.errors`), () => gen.throw(e))), ruleErrs;
    }
    function validateSync() {
      let validateErrs = codegen_1._`${validateRef}.errors`;
      return gen.assign(validateErrs, null), assignValid(codegen_1.nil), validateErrs;
    }
    function assignValid(_await = def.async ? codegen_1._`await ` : codegen_1.nil) {
      let passCxt = it.opts.passContext ? names_1.default.this : names_1.default.self, passSchema = !(("compile" in def) && !$data || def.schema === !1);
      gen.assign(valid, codegen_1._`${_await}${code_1.callValidateCode(cxt, validateRef, passCxt, passSchema)}`, def.modifying);
    }
    function reportErrs(errors) {
      var _a;
      gen.if(codegen_1.not((_a = def.valid) !== null && _a !== void 0 ? _a : valid), errors);
    }
  }
  exports.funcKeywordCode = funcKeywordCode;
  function modifyData(cxt) {
    let { gen, data, it } = cxt;
    gen.if(it.parentData, () => gen.assign(data, codegen_1._`${it.parentData}[${it.parentDataProperty}]`));
  }
  function addErrs(cxt, errs) {
    let { gen } = cxt;
    gen.if(codegen_1._`Array.isArray(${errs})`, () => {
      gen.assign(names_1.default.vErrors, codegen_1._`${names_1.default.vErrors} === null ? ${errs} : ${names_1.default.vErrors}.concat(${errs})`).assign(names_1.default.errors, codegen_1._`${names_1.default.vErrors}.length`), errors_1.extendErrors(cxt);
    }, () => cxt.error());
  }
  function checkAsyncKeyword({ schemaEnv }, def) {
    if (def.async && !schemaEnv.$async)
      throw Error("async keyword in sync schema");
  }
  function useKeyword(gen, keyword, result) {
    if (result === void 0)
      throw Error(`keyword "${keyword}" failed to compile`);
    return gen.scopeValue("keyword", typeof result == "function" ? { ref: result } : { ref: result, code: codegen_1.stringify(result) });
  }
  function validSchemaType(schema, schemaType, allowUndefined = !1) {
    return !schemaType.length || schemaType.some((st) => st === "array" ? Array.isArray(schema) : st === "object" ? schema && typeof schema == "object" && !Array.isArray(schema) : typeof schema == st || allowUndefined && typeof schema > "u");
  }
  exports.validSchemaType = validSchemaType;
  function validateKeywordUsage({ schema, opts, self, errSchemaPath }, def, keyword) {
    if (Array.isArray(def.keyword) ? !def.keyword.includes(keyword) : def.keyword !== keyword)
      throw Error("ajv implementation error");
    let deps = def.dependencies;
    if (deps === null || deps === void 0 ? void 0 : deps.some((kwd) => !Object.prototype.hasOwnProperty.call(schema, kwd)))
      throw Error(`parent schema must have dependencies of ${keyword}: ${deps.join(",")}`);
    if (def.validateSchema) {
      if (!def.validateSchema(schema[keyword])) {
        let msg = `keyword "${keyword}" value is invalid at path "${errSchemaPath}": ` + self.errorsText(def.validateSchema.errors);
        if (opts.validateSchema === "log")
          self.logger.error(msg);
        else
          throw Error(msg);
      }
    }
  }
  exports.validateKeywordUsage = validateKeywordUsage;
});

// node_modules/ajv/dist/compile/validate/subschema.js
var require_subschema = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.extendSubschemaMode = exports.extendSubschemaData = exports.getSubschema = void 0;
  var codegen_1 = require_codegen(), util_1 = require_util();
  function getSubschema(it, { keyword, schemaProp, schema, schemaPath, errSchemaPath, topSchemaRef }) {
    if (keyword !== void 0 && schema !== void 0)
      throw Error('both "keyword" and "schema" passed, only one allowed');
    if (keyword !== void 0) {
      let sch = it.schema[keyword];
      return schemaProp === void 0 ? {
        schema: sch,
        schemaPath: codegen_1._`${it.schemaPath}${codegen_1.getProperty(keyword)}`,
        errSchemaPath: `${it.errSchemaPath}/${keyword}`
      } : {
        schema: sch[schemaProp],
        schemaPath: codegen_1._`${it.schemaPath}${codegen_1.getProperty(keyword)}${codegen_1.getProperty(schemaProp)}`,
        errSchemaPath: `${it.errSchemaPath}/${keyword}/${util_1.escapeFragment(schemaProp)}`
      };
    }
    if (schema !== void 0) {
      if (schemaPath === void 0 || errSchemaPath === void 0 || topSchemaRef === void 0)
        throw Error('"schemaPath", "errSchemaPath" and "topSchemaRef" are required with "schema"');
      return {
        schema,
        schemaPath,
        topSchemaRef,
        errSchemaPath
      };
    }
    throw Error('either "keyword" or "schema" must be passed');
  }
  exports.getSubschema = getSubschema;
  function extendSubschemaData(subschema, it, { dataProp, dataPropType: dpType, data, dataTypes, propertyName }) {
    if (data !== void 0 && dataProp !== void 0)
      throw Error('both "data" and "dataProp" passed, only one allowed');
    let { gen } = it;
    if (dataProp !== void 0) {
      let { errorPath, dataPathArr, opts } = it, nextData = gen.let("data", codegen_1._`${it.data}${codegen_1.getProperty(dataProp)}`, !0);
      dataContextProps(nextData), subschema.errorPath = codegen_1.str`${errorPath}${util_1.getErrorPath(dataProp, dpType, opts.jsPropertySyntax)}`, subschema.parentDataProperty = codegen_1._`${dataProp}`, subschema.dataPathArr = [...dataPathArr, subschema.parentDataProperty];
    }
    if (data !== void 0) {
      let nextData = data instanceof codegen_1.Name ? data : gen.let("data", data, !0);
      if (dataContextProps(nextData), propertyName !== void 0)
        subschema.propertyName = propertyName;
    }
    if (dataTypes)
      subschema.dataTypes = dataTypes;
    function dataContextProps(_nextData) {
      subschema.data = _nextData, subschema.dataLevel = it.dataLevel + 1, subschema.dataTypes = [], it.definedProperties = /* @__PURE__ */ new Set, subschema.parentData = it.data, subschema.dataNames = [...it.dataNames, _nextData];
    }
  }
  exports.extendSubschemaData = extendSubschemaData;
  function extendSubschemaMode(subschema, { jtdDiscriminator, jtdMetadata, compositeRule, createErrors, allErrors }) {
    if (compositeRule !== void 0)
      subschema.compositeRule = compositeRule;
    if (createErrors !== void 0)
      subschema.createErrors = createErrors;
    if (allErrors !== void 0)
      subschema.allErrors = allErrors;
    subschema.jtdDiscriminator = jtdDiscriminator, subschema.jtdMetadata = jtdMetadata;
  }
  exports.extendSubschemaMode = extendSubschemaMode;
});

// node_modules/fast-deep-equal/index.js
var require_fast_deep_equal = __commonJS(function(exports, module) {
  module.exports = function equal(a, b) {
    if (a === b)
      return !0;
    if (a && b && typeof a == "object" && typeof b == "object") {
      if (a.constructor !== b.constructor)
        return !1;
      var length, i, keys;
      if (Array.isArray(a)) {
        if (length = a.length, length != b.length)
          return !1;
        for (i = length;i-- !== 0; )
          if (!equal(a[i], b[i]))
            return !1;
        return !0;
      }
      if (a.constructor === RegExp)
        return a.source === b.source && a.flags === b.flags;
      if (a.valueOf !== Object.prototype.valueOf)
        return a.valueOf() === b.valueOf();
      if (a.toString !== Object.prototype.toString)
        return a.toString() === b.toString();
      if (keys = Object.keys(a), length = keys.length, length !== Object.keys(b).length)
        return !1;
      for (i = length;i-- !== 0; )
        if (!Object.prototype.hasOwnProperty.call(b, keys[i]))
          return !1;
      for (i = length;i-- !== 0; ) {
        var key = keys[i];
        if (!equal(a[key], b[key]))
          return !1;
      }
      return !0;
    }
    return a !== a && b !== b;
  };
});

// node_modules/json-schema-traverse/index.js
var require_json_schema_traverse = __commonJS(function(exports, module) {
  var traverse = module.exports = function(schema, opts, cb) {
    if (typeof opts == "function")
      cb = opts, opts = {};
    cb = opts.cb || cb;
    var pre = typeof cb == "function" ? cb : cb.pre || function() {}, post = cb.post || function() {};
    _traverse(opts, pre, post, schema, "", schema);
  };
  traverse.keywords = {
    additionalItems: !0,
    items: !0,
    contains: !0,
    additionalProperties: !0,
    propertyNames: !0,
    not: !0,
    if: !0,
    then: !0,
    else: !0
  };
  traverse.arrayKeywords = {
    items: !0,
    allOf: !0,
    anyOf: !0,
    oneOf: !0
  };
  traverse.propsKeywords = {
    $defs: !0,
    definitions: !0,
    properties: !0,
    patternProperties: !0,
    dependencies: !0
  };
  traverse.skipKeywords = {
    default: !0,
    enum: !0,
    const: !0,
    required: !0,
    maximum: !0,
    minimum: !0,
    exclusiveMaximum: !0,
    exclusiveMinimum: !0,
    multipleOf: !0,
    maxLength: !0,
    minLength: !0,
    pattern: !0,
    format: !0,
    maxItems: !0,
    minItems: !0,
    uniqueItems: !0,
    maxProperties: !0,
    minProperties: !0
  };
  function _traverse(opts, pre, post, schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex) {
    if (schema && typeof schema == "object" && !Array.isArray(schema)) {
      pre(schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex);
      for (var key in schema) {
        var sch = schema[key];
        if (Array.isArray(sch)) {
          if (key in traverse.arrayKeywords)
            for (var i = 0;i < sch.length; i++)
              _traverse(opts, pre, post, sch[i], jsonPtr + "/" + key + "/" + i, rootSchema, jsonPtr, key, schema, i);
        } else if (key in traverse.propsKeywords) {
          if (sch && typeof sch == "object")
            for (var prop in sch)
              _traverse(opts, pre, post, sch[prop], jsonPtr + "/" + key + "/" + escapeJsonPtr(prop), rootSchema, jsonPtr, key, schema, prop);
        } else if (key in traverse.keywords || opts.allKeys && !(key in traverse.skipKeywords))
          _traverse(opts, pre, post, sch, jsonPtr + "/" + key, rootSchema, jsonPtr, key, schema);
      }
      post(schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex);
    }
  }
  function escapeJsonPtr(str) {
    return str.replace(/~/g, "~0").replace(/\//g, "~1");
  }
});

// node_modules/ajv/dist/compile/resolve.js
var require_resolve = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.getSchemaRefs = exports.resolveUrl = exports.normalizeId = exports._getFullPath = exports.getFullPath = exports.inlineRef = void 0;
  var util_1 = require_util(), equal = require_fast_deep_equal(), traverse = require_json_schema_traverse(), SIMPLE_INLINED = /* @__PURE__ */ new Set([
    "type",
    "format",
    "pattern",
    "maxLength",
    "minLength",
    "maxProperties",
    "minProperties",
    "maxItems",
    "minItems",
    "maximum",
    "minimum",
    "uniqueItems",
    "multipleOf",
    "required",
    "enum",
    "const"
  ]);
  function inlineRef(schema, limit = !0) {
    if (typeof schema == "boolean")
      return !0;
    if (limit === !0)
      return !hasRef(schema);
    if (!limit)
      return !1;
    return countKeys(schema) <= limit;
  }
  exports.inlineRef = inlineRef;
  var REF_KEYWORDS = /* @__PURE__ */ new Set([
    "$ref",
    "$recursiveRef",
    "$recursiveAnchor",
    "$dynamicRef",
    "$dynamicAnchor"
  ]);
  function hasRef(schema) {
    for (let key in schema) {
      if (REF_KEYWORDS.has(key))
        return !0;
      let sch = schema[key];
      if (Array.isArray(sch) && sch.some(hasRef))
        return !0;
      if (typeof sch == "object" && hasRef(sch))
        return !0;
    }
    return !1;
  }
  function countKeys(schema) {
    let count = 0;
    for (let key in schema) {
      if (key === "$ref")
        return 1 / 0;
      if (count++, SIMPLE_INLINED.has(key))
        continue;
      if (typeof schema[key] == "object")
        util_1.eachItem(schema[key], (sch) => count += countKeys(sch));
      if (count === 1 / 0)
        return 1 / 0;
    }
    return count;
  }
  function getFullPath(resolver, id = "", normalize) {
    if (normalize !== !1)
      id = normalizeId(id);
    let p = resolver.parse(id);
    return _getFullPath(resolver, p);
  }
  exports.getFullPath = getFullPath;
  function _getFullPath(resolver, p) {
    return resolver.serialize(p).split("#")[0] + "#";
  }
  exports._getFullPath = _getFullPath;
  var TRAILING_SLASH_HASH = /#\/?$/;
  function normalizeId(id) {
    return id ? id.replace(TRAILING_SLASH_HASH, "") : "";
  }
  exports.normalizeId = normalizeId;
  function resolveUrl(resolver, baseId, id) {
    return id = normalizeId(id), resolver.resolve(baseId, id);
  }
  exports.resolveUrl = resolveUrl;
  var ANCHOR = /^[a-z_][-a-z0-9._]*$/i;
  function getSchemaRefs(schema, baseId) {
    if (typeof schema == "boolean")
      return {};
    let { schemaId, uriResolver } = this.opts, schId = normalizeId(schema[schemaId] || baseId), baseIds = { "": schId }, pathPrefix = getFullPath(uriResolver, schId, !1), localRefs = {}, schemaRefs = /* @__PURE__ */ new Set;
    return traverse(schema, { allKeys: !0 }, (sch, jsonPtr, _, parentJsonPtr) => {
      if (parentJsonPtr === void 0)
        return;
      let fullPath = pathPrefix + jsonPtr, innerBaseId = baseIds[parentJsonPtr];
      if (typeof sch[schemaId] == "string")
        innerBaseId = addRef.call(this, sch[schemaId]);
      addAnchor.call(this, sch.$anchor), addAnchor.call(this, sch.$dynamicAnchor), baseIds[jsonPtr] = innerBaseId;
      function addRef(ref) {
        let _resolve = this.opts.uriResolver.resolve;
        if (ref = normalizeId(innerBaseId ? _resolve(innerBaseId, ref) : ref), schemaRefs.has(ref))
          throw ambiguos(ref);
        schemaRefs.add(ref);
        let schOrRef = this.refs[ref];
        if (typeof schOrRef == "string")
          schOrRef = this.refs[schOrRef];
        if (typeof schOrRef == "object")
          checkAmbiguosRef(sch, schOrRef.schema, ref);
        else if (ref !== normalizeId(fullPath))
          if (ref[0] === "#")
            checkAmbiguosRef(sch, localRefs[ref], ref), localRefs[ref] = sch;
          else
            this.refs[ref] = fullPath;
        return ref;
      }
      function addAnchor(anchor) {
        if (typeof anchor == "string") {
          if (!ANCHOR.test(anchor))
            throw Error(`invalid anchor "${anchor}"`);
          addRef.call(this, `#${anchor}`);
        }
      }
    }), localRefs;
    function checkAmbiguosRef(sch1, sch2, ref) {
      if (sch2 !== void 0 && !equal(sch1, sch2))
        throw ambiguos(ref);
    }
    function ambiguos(ref) {
      return Error(`reference "${ref}" resolves to more than one schema`);
    }
  }
  exports.getSchemaRefs = getSchemaRefs;
});

// node_modules/ajv/dist/compile/validate/index.js
var require_validate = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.getData = exports.KeywordCxt = exports.validateFunctionCode = void 0;
  var boolSchema_1 = require_boolSchema(), dataType_1 = require_dataType(), applicability_1 = require_applicability(), dataType_2 = require_dataType(), defaults_1 = require_defaults(), keyword_1 = require_keyword(), subschema_1 = require_subschema(), codegen_1 = require_codegen(), names_1 = require_names(), resolve_1 = require_resolve(), util_1 = require_util(), errors_1 = require_errors();
  function validateFunctionCode(it) {
    if (isSchemaObj(it)) {
      if (checkKeywords(it), schemaCxtHasRules(it)) {
        topSchemaObjCode(it);
        return;
      }
    }
    validateFunction(it, () => boolSchema_1.topBoolOrEmptySchema(it));
  }
  exports.validateFunctionCode = validateFunctionCode;
  function validateFunction({ gen, validateName, schema, schemaEnv, opts }, body) {
    if (opts.code.es5)
      gen.func(validateName, codegen_1._`${names_1.default.data}, ${names_1.default.valCxt}`, schemaEnv.$async, () => {
        gen.code(codegen_1._`"use strict"; ${funcSourceUrl(schema, opts)}`), destructureValCxtES5(gen, opts), gen.code(body);
      });
    else
      gen.func(validateName, codegen_1._`${names_1.default.data}, ${destructureValCxt(opts)}`, schemaEnv.$async, () => gen.code(funcSourceUrl(schema, opts)).code(body));
  }
  function destructureValCxt(opts) {
    return codegen_1._`{${names_1.default.instancePath}="", ${names_1.default.parentData}, ${names_1.default.parentDataProperty}, ${names_1.default.rootData}=${names_1.default.data}${opts.dynamicRef ? codegen_1._`, ${names_1.default.dynamicAnchors}={}` : codegen_1.nil}}={}`;
  }
  function destructureValCxtES5(gen, opts) {
    gen.if(names_1.default.valCxt, () => {
      if (gen.var(names_1.default.instancePath, codegen_1._`${names_1.default.valCxt}.${names_1.default.instancePath}`), gen.var(names_1.default.parentData, codegen_1._`${names_1.default.valCxt}.${names_1.default.parentData}`), gen.var(names_1.default.parentDataProperty, codegen_1._`${names_1.default.valCxt}.${names_1.default.parentDataProperty}`), gen.var(names_1.default.rootData, codegen_1._`${names_1.default.valCxt}.${names_1.default.rootData}`), opts.dynamicRef)
        gen.var(names_1.default.dynamicAnchors, codegen_1._`${names_1.default.valCxt}.${names_1.default.dynamicAnchors}`);
    }, () => {
      if (gen.var(names_1.default.instancePath, codegen_1._`""`), gen.var(names_1.default.parentData, codegen_1._`undefined`), gen.var(names_1.default.parentDataProperty, codegen_1._`undefined`), gen.var(names_1.default.rootData, names_1.default.data), opts.dynamicRef)
        gen.var(names_1.default.dynamicAnchors, codegen_1._`{}`);
    });
  }
  function topSchemaObjCode(it) {
    let { schema, opts, gen } = it;
    validateFunction(it, () => {
      if (opts.$comment && schema.$comment)
        commentKeyword(it);
      if (checkNoDefault(it), gen.let(names_1.default.vErrors, null), gen.let(names_1.default.errors, 0), opts.unevaluated)
        resetEvaluated(it);
      typeAndKeywords(it), returnResults(it);
    });
    return;
  }
  function resetEvaluated(it) {
    let { gen, validateName } = it;
    it.evaluated = gen.const("evaluated", codegen_1._`${validateName}.evaluated`), gen.if(codegen_1._`${it.evaluated}.dynamicProps`, () => gen.assign(codegen_1._`${it.evaluated}.props`, codegen_1._`undefined`)), gen.if(codegen_1._`${it.evaluated}.dynamicItems`, () => gen.assign(codegen_1._`${it.evaluated}.items`, codegen_1._`undefined`));
  }
  function funcSourceUrl(schema, opts) {
    let schId = typeof schema == "object" && schema[opts.schemaId];
    return schId && (opts.code.source || opts.code.process) ? codegen_1._`/*# sourceURL=${schId} */` : codegen_1.nil;
  }
  function subschemaCode(it, valid) {
    if (isSchemaObj(it)) {
      if (checkKeywords(it), schemaCxtHasRules(it)) {
        subSchemaObjCode(it, valid);
        return;
      }
    }
    boolSchema_1.boolOrEmptySchema(it, valid);
  }
  function schemaCxtHasRules({ schema, self }) {
    if (typeof schema == "boolean")
      return !schema;
    for (let key in schema)
      if (self.RULES.all[key])
        return !0;
    return !1;
  }
  function isSchemaObj(it) {
    return typeof it.schema != "boolean";
  }
  function subSchemaObjCode(it, valid) {
    let { schema, gen, opts } = it;
    if (opts.$comment && schema.$comment)
      commentKeyword(it);
    updateContext(it), checkAsyncSchema(it);
    let errsCount = gen.const("_errs", names_1.default.errors);
    typeAndKeywords(it, errsCount), gen.var(valid, codegen_1._`${errsCount} === ${names_1.default.errors}`);
  }
  function checkKeywords(it) {
    util_1.checkUnknownRules(it), checkRefsAndKeywords(it);
  }
  function typeAndKeywords(it, errsCount) {
    if (it.opts.jtd)
      return schemaKeywords(it, [], !1, errsCount);
    let types = dataType_1.getSchemaTypes(it.schema), checkedTypes = dataType_1.coerceAndCheckDataType(it, types);
    schemaKeywords(it, types, !checkedTypes, errsCount);
  }
  function checkRefsAndKeywords(it) {
    let { schema, errSchemaPath, opts, self } = it;
    if (schema.$ref && opts.ignoreKeywordsWithRef && util_1.schemaHasRulesButRef(schema, self.RULES))
      self.logger.warn(`$ref: keywords ignored in schema at path "${errSchemaPath}"`);
  }
  function checkNoDefault(it) {
    let { schema, opts } = it;
    if (schema.default !== void 0 && opts.useDefaults && opts.strictSchema)
      util_1.checkStrictMode(it, "default is ignored in the schema root");
  }
  function updateContext(it) {
    let schId = it.schema[it.opts.schemaId];
    if (schId)
      it.baseId = resolve_1.resolveUrl(it.opts.uriResolver, it.baseId, schId);
  }
  function checkAsyncSchema(it) {
    if (it.schema.$async && !it.schemaEnv.$async)
      throw Error("async schema in sync schema");
  }
  function commentKeyword({ gen, schemaEnv, schema, errSchemaPath, opts }) {
    let msg = schema.$comment;
    if (opts.$comment === !0)
      gen.code(codegen_1._`${names_1.default.self}.logger.log(${msg})`);
    else if (typeof opts.$comment == "function") {
      let schemaPath = codegen_1.str`${errSchemaPath}/$comment`, rootName = gen.scopeValue("root", { ref: schemaEnv.root });
      gen.code(codegen_1._`${names_1.default.self}.opts.$comment(${msg}, ${schemaPath}, ${rootName}.schema)`);
    }
  }
  function returnResults(it) {
    let { gen, schemaEnv, validateName, ValidationError, opts } = it;
    if (schemaEnv.$async)
      gen.if(codegen_1._`${names_1.default.errors} === 0`, () => gen.return(names_1.default.data), () => gen.throw(codegen_1._`new ${ValidationError}(${names_1.default.vErrors})`));
    else {
      if (gen.assign(codegen_1._`${validateName}.errors`, names_1.default.vErrors), opts.unevaluated)
        assignEvaluated(it);
      gen.return(codegen_1._`${names_1.default.errors} === 0`);
    }
  }
  function assignEvaluated({ gen, evaluated, props, items }) {
    if (props instanceof codegen_1.Name)
      gen.assign(codegen_1._`${evaluated}.props`, props);
    if (items instanceof codegen_1.Name)
      gen.assign(codegen_1._`${evaluated}.items`, items);
  }
  function schemaKeywords(it, types, typeErrors, errsCount) {
    let { gen, schema, data, allErrors, opts, self } = it, { RULES } = self;
    if (schema.$ref && (opts.ignoreKeywordsWithRef || !util_1.schemaHasRulesButRef(schema, RULES))) {
      gen.block(() => keywordCode(it, "$ref", RULES.all.$ref.definition));
      return;
    }
    if (!opts.jtd)
      checkStrictTypes(it, types);
    gen.block(() => {
      for (let group of RULES.rules)
        groupKeywords(group);
      groupKeywords(RULES.post);
    });
    function groupKeywords(group) {
      if (!applicability_1.shouldUseGroup(schema, group))
        return;
      if (group.type) {
        if (gen.if(dataType_2.checkDataType(group.type, data, opts.strictNumbers)), iterateKeywords(it, group), types.length === 1 && types[0] === group.type && typeErrors)
          gen.else(), dataType_2.reportTypeError(it);
        gen.endIf();
      } else
        iterateKeywords(it, group);
      if (!allErrors)
        gen.if(codegen_1._`${names_1.default.errors} === ${errsCount || 0}`);
    }
  }
  function iterateKeywords(it, group) {
    let { gen, schema, opts: { useDefaults } } = it;
    if (useDefaults)
      defaults_1.assignDefaults(it, group.type);
    gen.block(() => {
      for (let rule of group.rules)
        if (applicability_1.shouldUseRule(schema, rule))
          keywordCode(it, rule.keyword, rule.definition, group.type);
    });
  }
  function checkStrictTypes(it, types) {
    if (it.schemaEnv.meta || !it.opts.strictTypes)
      return;
    if (checkContextTypes(it, types), !it.opts.allowUnionTypes)
      checkMultipleTypes(it, types);
    checkKeywordTypes(it, it.dataTypes);
  }
  function checkContextTypes(it, types) {
    if (!types.length)
      return;
    if (!it.dataTypes.length) {
      it.dataTypes = types;
      return;
    }
    types.forEach((t) => {
      if (!includesType(it.dataTypes, t))
        strictTypesError(it, `type "${t}" not allowed by context "${it.dataTypes.join(",")}"`);
    }), narrowSchemaTypes(it, types);
  }
  function checkMultipleTypes(it, ts) {
    if (ts.length > 1 && !(ts.length === 2 && ts.includes("null")))
      strictTypesError(it, "use allowUnionTypes to allow union type keyword");
  }
  function checkKeywordTypes(it, ts) {
    let rules = it.self.RULES.all;
    for (let keyword in rules) {
      let rule = rules[keyword];
      if (typeof rule == "object" && applicability_1.shouldUseRule(it.schema, rule)) {
        let { type } = rule.definition;
        if (type.length && !type.some((t) => hasApplicableType(ts, t)))
          strictTypesError(it, `missing type "${type.join(",")}" for keyword "${keyword}"`);
      }
    }
  }
  function hasApplicableType(schTs, kwdT) {
    return schTs.includes(kwdT) || kwdT === "number" && schTs.includes("integer");
  }
  function includesType(ts, t) {
    return ts.includes(t) || t === "integer" && ts.includes("number");
  }
  function narrowSchemaTypes(it, withTypes) {
    let ts = [];
    for (let t of it.dataTypes)
      if (includesType(withTypes, t))
        ts.push(t);
      else if (withTypes.includes("integer") && t === "number")
        ts.push("integer");
    it.dataTypes = ts;
  }
  function strictTypesError(it, msg) {
    let schemaPath = it.schemaEnv.baseId + it.errSchemaPath;
    msg += ` at "${schemaPath}" (strictTypes)`, util_1.checkStrictMode(it, msg, it.opts.strictTypes);
  }

  class KeywordCxt {
    constructor(it, def, keyword) {
      if (keyword_1.validateKeywordUsage(it, def, keyword), this.gen = it.gen, this.allErrors = it.allErrors, this.keyword = keyword, this.data = it.data, this.schema = it.schema[keyword], this.$data = def.$data && it.opts.$data && this.schema && this.schema.$data, this.schemaValue = util_1.schemaRefOrVal(it, this.schema, keyword, this.$data), this.schemaType = def.schemaType, this.parentSchema = it.schema, this.params = {}, this.it = it, this.def = def, this.$data)
        this.schemaCode = it.gen.const("vSchema", getData(this.$data, it));
      else if (this.schemaCode = this.schemaValue, !keyword_1.validSchemaType(this.schema, def.schemaType, def.allowUndefined))
        throw Error(`${keyword} value must be ${JSON.stringify(def.schemaType)}`);
      if ("code" in def ? def.trackErrors : def.errors !== !1)
        this.errsCount = it.gen.const("_errs", names_1.default.errors);
    }
    result(condition, successAction, failAction) {
      this.failResult(codegen_1.not(condition), successAction, failAction);
    }
    failResult(condition, successAction, failAction) {
      if (this.gen.if(condition), failAction)
        failAction();
      else
        this.error();
      if (successAction) {
        if (this.gen.else(), successAction(), this.allErrors)
          this.gen.endIf();
      } else if (this.allErrors)
        this.gen.endIf();
      else
        this.gen.else();
    }
    pass(condition, failAction) {
      this.failResult(codegen_1.not(condition), void 0, failAction);
    }
    fail(condition) {
      if (condition === void 0) {
        if (this.error(), !this.allErrors)
          this.gen.if(!1);
        return;
      }
      if (this.gen.if(condition), this.error(), this.allErrors)
        this.gen.endIf();
      else
        this.gen.else();
    }
    fail$data(condition) {
      if (!this.$data)
        return this.fail(condition);
      let { schemaCode } = this;
      this.fail(codegen_1._`${schemaCode} !== undefined && (${codegen_1.or(this.invalid$data(), condition)})`);
    }
    error(append, errorParams, errorPaths) {
      if (errorParams) {
        this.setParams(errorParams), this._error(append, errorPaths), this.setParams({});
        return;
      }
      this._error(append, errorPaths);
    }
    _error(append, errorPaths) {
      (append ? errors_1.reportExtraError : errors_1.reportError)(this, this.def.error, errorPaths);
    }
    $dataError() {
      errors_1.reportError(this, this.def.$dataError || errors_1.keyword$DataError);
    }
    reset() {
      if (this.errsCount === void 0)
        throw Error('add "trackErrors" to keyword definition');
      errors_1.resetErrorsCount(this.gen, this.errsCount);
    }
    ok(cond) {
      if (!this.allErrors)
        this.gen.if(cond);
    }
    setParams(obj, assign) {
      if (assign)
        Object.assign(this.params, obj);
      else
        this.params = obj;
    }
    block$data(valid, codeBlock, $dataValid = codegen_1.nil) {
      this.gen.block(() => {
        this.check$data(valid, $dataValid), codeBlock();
      });
    }
    check$data(valid = codegen_1.nil, $dataValid = codegen_1.nil) {
      if (!this.$data)
        return;
      let { gen, schemaCode, schemaType, def } = this;
      if (gen.if(codegen_1.or(codegen_1._`${schemaCode} === undefined`, $dataValid)), valid !== codegen_1.nil)
        gen.assign(valid, !0);
      if (schemaType.length || def.validateSchema) {
        if (gen.elseIf(this.invalid$data()), this.$dataError(), valid !== codegen_1.nil)
          gen.assign(valid, !1);
      }
      gen.else();
    }
    invalid$data() {
      let { gen, schemaCode, schemaType, def, it } = this;
      return codegen_1.or(wrong$DataType(), invalid$DataSchema());
      function wrong$DataType() {
        if (schemaType.length) {
          if (!(schemaCode instanceof codegen_1.Name))
            throw Error("ajv implementation error");
          let st = Array.isArray(schemaType) ? schemaType : [schemaType];
          return codegen_1._`${dataType_2.checkDataTypes(st, schemaCode, it.opts.strictNumbers, dataType_2.DataType.Wrong)}`;
        }
        return codegen_1.nil;
      }
      function invalid$DataSchema() {
        if (def.validateSchema) {
          let validateSchemaRef = gen.scopeValue("validate$data", { ref: def.validateSchema });
          return codegen_1._`!${validateSchemaRef}(${schemaCode})`;
        }
        return codegen_1.nil;
      }
    }
    subschema(appl, valid) {
      let subschema = subschema_1.getSubschema(this.it, appl);
      subschema_1.extendSubschemaData(subschema, this.it, appl), subschema_1.extendSubschemaMode(subschema, appl);
      let nextContext = { ...this.it, ...subschema, items: void 0, props: void 0 };
      return subschemaCode(nextContext, valid), nextContext;
    }
    mergeEvaluated(schemaCxt, toName) {
      let { it, gen } = this;
      if (!it.opts.unevaluated)
        return;
      if (it.props !== !0 && schemaCxt.props !== void 0)
        it.props = util_1.mergeEvaluated.props(gen, schemaCxt.props, it.props, toName);
      if (it.items !== !0 && schemaCxt.items !== void 0)
        it.items = util_1.mergeEvaluated.items(gen, schemaCxt.items, it.items, toName);
    }
    mergeValidEvaluated(schemaCxt, valid) {
      let { it, gen } = this;
      if (it.opts.unevaluated && (it.props !== !0 || it.items !== !0))
        return gen.if(valid, () => this.mergeEvaluated(schemaCxt, codegen_1.Name)), !0;
    }
  }
  exports.KeywordCxt = KeywordCxt;
  function keywordCode(it, keyword, def, ruleType) {
    let cxt = new KeywordCxt(it, def, keyword);
    if ("code" in def)
      def.code(cxt, ruleType);
    else if (cxt.$data && def.validate)
      keyword_1.funcKeywordCode(cxt, def);
    else if ("macro" in def)
      keyword_1.macroKeywordCode(cxt, def);
    else if (def.compile || def.validate)
      keyword_1.funcKeywordCode(cxt, def);
  }
  var JSON_POINTER = /^\/(?:[^~]|~0|~1)*$/, RELATIVE_JSON_POINTER = /^([0-9]+)(#|\/(?:[^~]|~0|~1)*)?$/;
  function getData($data, { dataLevel, dataNames, dataPathArr }) {
    let jsonPointer, data;
    if ($data === "")
      return names_1.default.rootData;
    if ($data[0] === "/") {
      if (!JSON_POINTER.test($data))
        throw Error(`Invalid JSON-pointer: ${$data}`);
      jsonPointer = $data, data = names_1.default.rootData;
    } else {
      let matches = RELATIVE_JSON_POINTER.exec($data);
      if (!matches)
        throw Error(`Invalid JSON-pointer: ${$data}`);
      let up = +matches[1];
      if (jsonPointer = matches[2], jsonPointer === "#") {
        if (up >= dataLevel)
          throw Error(errorMsg("property/index", up));
        return dataPathArr[dataLevel - up];
      }
      if (up > dataLevel)
        throw Error(errorMsg("data", up));
      if (data = dataNames[dataLevel - up], !jsonPointer)
        return data;
    }
    let expr = data, segments = jsonPointer.split("/");
    for (let segment of segments)
      if (segment)
        data = codegen_1._`${data}${codegen_1.getProperty(util_1.unescapeJsonPointer(segment))}`, expr = codegen_1._`${expr} && ${data}`;
    return expr;
    function errorMsg(pointerType, up) {
      return `Cannot access ${pointerType} ${up} levels up, current level is ${dataLevel}`;
    }
  }
  exports.getData = getData;
});

// node_modules/ajv/dist/runtime/validation_error.js
var require_validation_error = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });

  class ValidationError extends Error {
    constructor(errors) {
      super("validation failed");
      this.errors = errors, this.ajv = this.validation = !0;
    }
  }
  exports.default = ValidationError;
});

// node_modules/ajv/dist/compile/ref_error.js
var require_ref_error = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var resolve_1 = require_resolve();

  class MissingRefError extends Error {
    constructor(resolver, baseId, ref, msg) {
      super(msg || `can't resolve reference ${ref} from id ${baseId}`);
      this.missingRef = resolve_1.resolveUrl(resolver, baseId, ref), this.missingSchema = resolve_1.normalizeId(resolve_1.getFullPath(resolver, this.missingRef));
    }
  }
  exports.default = MissingRefError;
});

// node_modules/ajv/dist/compile/index.js
var require_compile = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.resolveSchema = exports.getCompilingSchema = exports.resolveRef = exports.compileSchema = exports.SchemaEnv = void 0;
  var codegen_1 = require_codegen(), validation_error_1 = require_validation_error(), names_1 = require_names(), resolve_1 = require_resolve(), util_1 = require_util(), validate_1 = require_validate();

  class SchemaEnv {
    constructor(env) {
      var _a;
      this.refs = {}, this.dynamicAnchors = {};
      let schema;
      if (typeof env.schema == "object")
        schema = env.schema;
      this.schema = env.schema, this.schemaId = env.schemaId, this.root = env.root || this, this.baseId = (_a = env.baseId) !== null && _a !== void 0 ? _a : resolve_1.normalizeId(schema === null || schema === void 0 ? void 0 : schema[env.schemaId || "$id"]), this.schemaPath = env.schemaPath, this.localRefs = env.localRefs, this.meta = env.meta, this.$async = schema === null || schema === void 0 ? void 0 : schema.$async, this.refs = {};
    }
  }
  exports.SchemaEnv = SchemaEnv;
  function compileSchema(sch) {
    let _sch = getCompilingSchema.call(this, sch);
    if (_sch)
      return _sch;
    let rootId = resolve_1.getFullPath(this.opts.uriResolver, sch.root.baseId), { es5, lines } = this.opts.code, { ownProperties } = this.opts, gen = new codegen_1.CodeGen(this.scope, { es5, lines, ownProperties }), _ValidationError;
    if (sch.$async)
      _ValidationError = gen.scopeValue("Error", {
        ref: validation_error_1.default,
        code: codegen_1._`require("ajv/dist/runtime/validation_error").default`
      });
    let validateName = gen.scopeName("validate");
    sch.validateName = validateName;
    let schemaCxt = {
      gen,
      allErrors: this.opts.allErrors,
      data: names_1.default.data,
      parentData: names_1.default.parentData,
      parentDataProperty: names_1.default.parentDataProperty,
      dataNames: [names_1.default.data],
      dataPathArr: [codegen_1.nil],
      dataLevel: 0,
      dataTypes: [],
      definedProperties: /* @__PURE__ */ new Set,
      topSchemaRef: gen.scopeValue("schema", this.opts.code.source === !0 ? { ref: sch.schema, code: codegen_1.stringify(sch.schema) } : { ref: sch.schema }),
      validateName,
      ValidationError: _ValidationError,
      schema: sch.schema,
      schemaEnv: sch,
      rootId,
      baseId: sch.baseId || rootId,
      schemaPath: codegen_1.nil,
      errSchemaPath: sch.schemaPath || (this.opts.jtd ? "" : "#"),
      errorPath: codegen_1._`""`,
      opts: this.opts,
      self: this
    }, sourceCode;
    try {
      this._compilations.add(sch), validate_1.validateFunctionCode(schemaCxt), gen.optimize(this.opts.code.optimize);
      let validateCode = gen.toString();
      if (sourceCode = `${gen.scopeRefs(names_1.default.scope)}return ${validateCode}`, this.opts.code.process)
        sourceCode = this.opts.code.process(sourceCode, sch);
      let validate = Function(`${names_1.default.self}`, `${names_1.default.scope}`, sourceCode)(this, this.scope.get());
      if (this.scope.value(validateName, { ref: validate }), validate.errors = null, validate.schema = sch.schema, validate.schemaEnv = sch, sch.$async)
        validate.$async = !0;
      if (this.opts.code.source === !0)
        validate.source = { validateName, validateCode, scopeValues: gen._values };
      if (this.opts.unevaluated) {
        let { props, items } = schemaCxt;
        if (validate.evaluated = {
          props: props instanceof codegen_1.Name ? void 0 : props,
          items: items instanceof codegen_1.Name ? void 0 : items,
          dynamicProps: props instanceof codegen_1.Name,
          dynamicItems: items instanceof codegen_1.Name
        }, validate.source)
          validate.source.evaluated = codegen_1.stringify(validate.evaluated);
      }
      return sch.validate = validate, sch;
    } catch (e) {
      if (delete sch.validate, delete sch.validateName, sourceCode)
        this.logger.error("Error compiling schema, function code:", sourceCode);
      throw e;
    } finally {
      this._compilations.delete(sch);
    }
  }
  exports.compileSchema = compileSchema;
  function resolveRef(root, baseId, ref) {
    var _a;
    ref = resolve_1.resolveUrl(this.opts.uriResolver, baseId, ref);
    let schOrFunc = root.refs[ref];
    if (schOrFunc)
      return schOrFunc;
    let _sch = resolve.call(this, root, ref);
    if (_sch === void 0) {
      let schema = (_a = root.localRefs) === null || _a === void 0 ? void 0 : _a[ref], { schemaId } = this.opts;
      if (schema)
        _sch = new SchemaEnv({ schema, schemaId, root, baseId });
    }
    if (_sch === void 0)
      return;
    return root.refs[ref] = inlineOrCompile.call(this, _sch);
  }
  exports.resolveRef = resolveRef;
  function inlineOrCompile(sch) {
    if (resolve_1.inlineRef(sch.schema, this.opts.inlineRefs))
      return sch.schema;
    return sch.validate ? sch : compileSchema.call(this, sch);
  }
  function getCompilingSchema(schEnv) {
    for (let sch of this._compilations)
      if (sameSchemaEnv(sch, schEnv))
        return sch;
  }
  exports.getCompilingSchema = getCompilingSchema;
  function sameSchemaEnv(s1, s2) {
    return s1.schema === s2.schema && s1.root === s2.root && s1.baseId === s2.baseId;
  }
  function resolve(root, ref) {
    let sch;
    while (typeof (sch = this.refs[ref]) == "string")
      ref = sch;
    return sch || this.schemas[ref] || resolveSchema.call(this, root, ref);
  }
  function resolveSchema(root, ref) {
    let p = this.opts.uriResolver.parse(ref), refPath = resolve_1._getFullPath(this.opts.uriResolver, p), baseId = resolve_1.getFullPath(this.opts.uriResolver, root.baseId, void 0);
    if (Object.keys(root.schema).length > 0 && refPath === baseId)
      return getJsonPointer.call(this, p, root);
    let id = resolve_1.normalizeId(refPath), schOrRef = this.refs[id] || this.schemas[id];
    if (typeof schOrRef == "string") {
      let sch = resolveSchema.call(this, root, schOrRef);
      if (typeof (sch === null || sch === void 0 ? void 0 : sch.schema) !== "object")
        return;
      return getJsonPointer.call(this, p, sch);
    }
    if (typeof (schOrRef === null || schOrRef === void 0 ? void 0 : schOrRef.schema) !== "object")
      return;
    if (!schOrRef.validate)
      compileSchema.call(this, schOrRef);
    if (id === resolve_1.normalizeId(ref)) {
      let { schema } = schOrRef, { schemaId } = this.opts, schId = schema[schemaId];
      if (schId)
        baseId = resolve_1.resolveUrl(this.opts.uriResolver, baseId, schId);
      return new SchemaEnv({ schema, schemaId, root, baseId });
    }
    return getJsonPointer.call(this, p, schOrRef);
  }
  exports.resolveSchema = resolveSchema;
  var PREVENT_SCOPE_CHANGE = /* @__PURE__ */ new Set([
    "properties",
    "patternProperties",
    "enum",
    "dependencies",
    "definitions"
  ]);
  function getJsonPointer(parsedRef, { baseId, schema, root }) {
    var _a;
    if (((_a = parsedRef.fragment) === null || _a === void 0 ? void 0 : _a[0]) !== "/")
      return;
    for (let part of parsedRef.fragment.slice(1).split("/")) {
      if (typeof schema === "boolean")
        return;
      let partSchema = schema[util_1.unescapeFragment(part)];
      if (partSchema === void 0)
        return;
      schema = partSchema;
      let schId = typeof schema === "object" && schema[this.opts.schemaId];
      if (!PREVENT_SCOPE_CHANGE.has(part) && schId)
        baseId = resolve_1.resolveUrl(this.opts.uriResolver, baseId, schId);
    }
    let env;
    if (typeof schema != "boolean" && schema.$ref && !util_1.schemaHasRulesButRef(schema, this.RULES)) {
      let $ref = resolve_1.resolveUrl(this.opts.uriResolver, baseId, schema.$ref);
      env = resolveSchema.call(this, root, $ref);
    }
    let { schemaId } = this.opts;
    if (env = env || new SchemaEnv({ schema, schemaId, root, baseId }), env.schema !== env.root.schema)
      return env;
    return;
  }
});

// node_modules/ajv/dist/refs/data.json
var require_data = __commonJS(function(exports, module) {
  module.exports = {
    $id: "https://raw.githubusercontent.com/ajv-validator/ajv/master/lib/refs/data.json#",
    description: "Meta-schema for $data reference (JSON AnySchema extension proposal)",
    type: "object",
    required: ["$data"],
    properties: {
      $data: {
        type: "string",
        anyOf: [{ format: "relative-json-pointer" }, { format: "json-pointer" }]
      }
    },
    additionalProperties: !1
  };
});

// node_modules/fast-uri/lib/utils.js
var require_utils = __commonJS(function(exports, module) {
  var isUUID = RegExp.prototype.test.bind(/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu), isIPv4 = RegExp.prototype.test.bind(/^(?:(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]\d|\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]\d|\d)$/u), isPort = RegExp.prototype.test.bind(/^\d*$/u), isHexPair = RegExp.prototype.test.bind(/^[\da-f]{2}$/iu), isUnreserved = RegExp.prototype.test.bind(/^[\da-z\-._~]$/iu), isPathCharacter = RegExp.prototype.test.bind(/^[A-Za-z0-9\-._~!$&'()*+,;=:@/]$/u), isQueryFragmentCharacter = RegExp.prototype.test.bind(/^[A-Za-z0-9\-._~!$&'()*+,;=:@/?]$/u), isUserinfoCharacter = RegExp.prototype.test.bind(/^[A-Za-z0-9\-._~!$&'()*+,;=:]$/u), BYTE_HEX = Array(256);
  for (let i = 0;i < 256; i++)
    BYTE_HEX[i] = "%" + "0123456789ABCDEF"[i >> 4] + "0123456789ABCDEF"[i & 15];
  function percentEncodeNonAscii(cp) {
    if (cp < 2048)
      return BYTE_HEX[192 | cp >> 6] + BYTE_HEX[128 | cp & 63];
    if (cp < 65536)
      return BYTE_HEX[224 | cp >> 12] + BYTE_HEX[128 | cp >> 6 & 63] + BYTE_HEX[128 | cp & 63];
    return BYTE_HEX[240 | cp >> 18] + BYTE_HEX[128 | cp >> 12 & 63] + BYTE_HEX[128 | cp >> 6 & 63] + BYTE_HEX[128 | cp & 63];
  }
  function stringArrayToHexStripped(input) {
    let acc = "", code = 0, i = 0;
    for (i = 0;i < input.length; i++) {
      if (code = input[i].charCodeAt(0), code === 48)
        continue;
      if (!(code >= 48 && code <= 57 || code >= 65 && code <= 70 || code >= 97 && code <= 102))
        return "";
      acc += input[i];
      break;
    }
    for (i += 1;i < input.length; i++) {
      if (code = input[i].charCodeAt(0), !(code >= 48 && code <= 57 || code >= 65 && code <= 70 || code >= 97 && code <= 102))
        return "";
      acc += input[i];
    }
    return acc;
  }
  var isHextet = RegExp.prototype.test.bind(/^[\dA-Fa-f]{1,4}$/), isIPvFuture = RegExp.prototype.test.bind(/^[vV][\dA-Fa-f]+\.[A-Za-z\d\-._~!$&'()*+,;=:]+$/), isZoneCharacter = RegExp.prototype.test.bind(/^[A-Za-z\d\-._~]$/), nonSimpleDomain = RegExp.prototype.test.bind(/[^!"$&'()*+,\-.;=_`a-z{}~]/u);
  function isZoneIdentifier(zone) {
    if (zone.length === 0)
      return !1;
    for (let i = 0;i < zone.length; i++) {
      if (isZoneCharacter(zone[i]))
        continue;
      if (zone[i] === "%" && i + 2 < zone.length && isHexPair(zone.slice(i + 1, i + 3))) {
        i += 2;
        continue;
      }
      return !1;
    }
    return !0;
  }
  function compressIPv6ZeroRun(hextets) {
    let bestStart = -1, bestLength = 0, runStart = -1, runLength = 0;
    for (let i = 0;i < hextets.length; i++)
      if (hextets[i] === "0") {
        if (runStart === -1)
          runStart = i;
        if (runLength++, runLength > bestLength)
          bestLength = runLength, bestStart = runStart;
      } else
        runStart = -1, runLength = 0;
    if (bestLength < 2)
      return hextets.join(":");
    let head = hextets.slice(0, bestStart).join(":"), tail = hextets.slice(bestStart + bestLength).join(":");
    return head + "::" + tail;
  }
  function normalizeIPv6Address(input) {
    let compression = input.indexOf("::");
    if (compression !== -1 && input.indexOf("::", compression + 1) !== -1)
      return;
    let left = compression === -1 ? input.split(":") : input.slice(0, compression).split(":"), right = compression === -1 ? [] : input.slice(compression + 2).split(":");
    if (compression !== -1) {
      if (left.length === 1 && left[0] === "")
        left.length = 0;
      if (right.length === 1 && right[0] === "")
        right.length = 0;
    }
    let parts = left.concat(right), hextetCount = 0;
    for (let i = 0;i < parts.length; i++) {
      let part = parts[i];
      if (part === "")
        return;
      if (part.indexOf(".") !== -1) {
        if (i !== parts.length - 1 || compression !== -1 && right.length === 0 || !isIPv4(part))
          return;
        hextetCount += 2;
        continue;
      }
      if (!isHextet(part))
        return;
      parts[i] = parseInt(part, 16).toString(16), hextetCount++;
    }
    if (compression === -1) {
      if (hextetCount !== 8)
        return;
      return compressIPv6ZeroRun(parts);
    }
    if (hextetCount >= 8)
      return;
    let expanded = parts.slice(0, left.length);
    for (let i = hextetCount;i < 8; i++)
      expanded.push("0");
    for (let i = left.length;i < parts.length; i++)
      expanded.push(parts[i]);
    return compressIPv6ZeroRun(expanded);
  }
  function normalizeIPv6(host) {
    let bracketed = host[0] === "[" && host[host.length - 1] === "]";
    if ((host[0] === "[" || host[host.length - 1] === "]") && !bracketed)
      return { host, isIPV6: !1, error: !0 };
    let input = bracketed ? host.slice(1, -1) : host;
    if (bracketed && isIPvFuture(input))
      return input = input.toLowerCase(), { host: `[${input}]`, escapedHost: input, isIPV6: !1, isIPVFuture: !0 };
    if (findToken(input, ":") < 2)
      return { host, isIPV6: !1, error: bracketed };
    let zoneIdentifier = "", zoneSeparator = input.indexOf("%");
    if (zoneSeparator !== -1) {
      let separatorLength = input.slice(zoneSeparator, zoneSeparator + 3).toLowerCase() === "%25" ? 3 : 1;
      if (zoneIdentifier = input.slice(zoneSeparator + separatorLength), !isZoneIdentifier(zoneIdentifier))
        return { host, isIPV6: !1, error: !0 };
      input = input.slice(0, zoneSeparator);
    }
    let address = normalizeIPv6Address(input);
    if (address === void 0)
      return { host, isIPV6: !1, error: !0 };
    return {
      host: address + (zoneIdentifier ? "%" + zoneIdentifier : ""),
      escapedHost: address + (zoneIdentifier ? "%25" + zoneIdentifier : ""),
      isIPV6: !0
    };
  }
  function findToken(str, token) {
    let ind = 0;
    for (let i = 0;i < str.length; i++)
      if (str[i] === token)
        ind++;
    return ind;
  }
  function removeDotSegments(path) {
    let input = path, output = [], nextSlash = -1, len = 0;
    while (len = input.length) {
      if (len === 1)
        if (input === ".")
          break;
        else if (input === "/") {
          output.push("/");
          break;
        } else {
          output.push(input);
          break;
        }
      else if (len === 2) {
        if (input[0] === ".") {
          if (input[1] === ".")
            break;
          else if (input[1] === "/") {
            input = input.slice(2);
            continue;
          }
        } else if (input[0] === "/") {
          if (input[1] === "." || input[1] === "/") {
            output.push("/");
            break;
          }
        }
      } else if (len === 3) {
        if (input === "/..") {
          if (output.length !== 0)
            output.pop();
          output.push("/");
          break;
        }
      }
      if (input[0] === ".") {
        if (input[1] === ".") {
          if (input[2] === "/") {
            input = input.slice(3);
            continue;
          }
        } else if (input[1] === "/") {
          input = input.slice(2);
          continue;
        }
      } else if (input[0] === "/") {
        if (input[1] === ".") {
          if (input[2] === "/") {
            input = input.slice(2);
            continue;
          } else if (input[2] === ".") {
            if (input[3] === "/") {
              if (input = input.slice(3), output.length !== 0)
                output.pop();
              continue;
            }
          }
        }
      }
      if ((nextSlash = input.indexOf("/", 1)) === -1) {
        output.push(input);
        break;
      } else
        output.push(input.slice(0, nextSlash)), input = input.slice(nextSlash);
    }
    return output.join("");
  }
  function removeDotSegmentsRelative(path) {
    if (path === "" || path[0] === "/")
      return removeDotSegments(path);
    let segments = path.split("/"), last = segments.length - 1, output = [], trailingDirectory = !1;
    for (let i = 0;i <= last; i++) {
      let segment = segments[i];
      if (segment === "." || segment === "..") {
        if (segment === "..")
          if (output.length !== 0 && output[output.length - 1] !== "..")
            output.pop();
          else
            output.push("..");
        trailingDirectory = i === last;
      } else
        output.push(segment);
    }
    if (trailingDirectory && output[output.length - 1] !== "..")
      output.push("");
    if (output.length === 0 || output[0] === "" || output[0].includes(":"))
      output.unshift(".");
    return output.join("/");
  }
  var HOST_DELIMS = { "@": "%40", "/": "%2F", "?": "%3F", "#": "%23", ":": "%3A" }, HOST_DELIM_RE = /[@/?#:]/g, HOST_DELIM_NO_COLON_RE = /[@/?#]/g;
  function reescapeHostDelimiters(host, isIP) {
    let re = isIP ? HOST_DELIM_NO_COLON_RE : HOST_DELIM_RE;
    return re.lastIndex = 0, host.replace(re, (ch) => HOST_DELIMS[ch]);
  }
  function normalizePercentEncoding(input, decodeUnreserved = !1) {
    if (input.indexOf("%") === -1)
      return input;
    let output = "";
    for (let i = 0;i < input.length; i++) {
      if (input[i] === "%" && i + 2 < input.length) {
        let hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          let normalizedHex = hex.toUpperCase(), decoded = String.fromCharCode(parseInt(normalizedHex, 16));
          if (decodeUnreserved && isUnreserved(decoded))
            output += decoded;
          else
            output += "%" + normalizedHex;
          i += 2;
          continue;
        }
      }
      output += input[i];
    }
    return output;
  }
  function normalizePathEncoding(input) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      let ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        let hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          let normalizedHex = hex.toUpperCase(), decoded = String.fromCharCode(parseInt(normalizedHex, 16));
          if (decoded !== "." && isUnreserved(decoded))
            output += decoded;
          else
            output += "%" + normalizedHex;
          i += 2;
          continue;
        }
      }
      if (isPathCharacter(ch))
        output += ch;
      else {
        let code = input.charCodeAt(i);
        if (code < 128)
          output += isEscapeSafe(code) ? ch : BYTE_HEX[code];
        else if (code < 55296 || code > 57343)
          output += percentEncodeNonAscii(code);
        else if (code <= 56319 && i + 1 < input.length) {
          let low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343)
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320)), i++;
          else
            output += percentEncodeNonAscii(65533);
        } else
          output += percentEncodeNonAscii(65533);
      }
    }
    return output;
  }
  function serializePathEncoding(input, pathNoScheme = !1) {
    let output = "", firstSegment = pathNoScheme && input[0] !== "/";
    for (let i = 0;i < input.length; i++) {
      let ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        let hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          output += "%" + hex.toUpperCase(), i += 2;
          continue;
        }
      }
      if (ch === "/")
        firstSegment = !1;
      if (isPathCharacter(ch) && (ch !== ":" || !firstSegment))
        output += ch;
      else {
        let code = input.charCodeAt(i);
        if (code < 128)
          output += BYTE_HEX[code];
        else if (code < 55296 || code > 57343)
          output += percentEncodeNonAscii(code);
        else if (code <= 56319 && i + 1 < input.length) {
          let low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343)
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320)), i++;
          else
            output += percentEncodeNonAscii(65533);
        } else
          output += percentEncodeNonAscii(65533);
      }
    }
    return output;
  }
  function encodeComponent(input, isAllowed) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      let ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        let hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          output += "%" + hex.toUpperCase(), i += 2;
          continue;
        }
      }
      if (isAllowed(ch))
        output += ch;
      else {
        let code = input.charCodeAt(i);
        if (code < 128)
          output += BYTE_HEX[code];
        else if (code < 55296 || code > 57343)
          output += percentEncodeNonAscii(code);
        else if (code <= 56319 && i + 1 < input.length) {
          let low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343)
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320)), i++;
          else
            output += percentEncodeNonAscii(65533);
        } else
          output += percentEncodeNonAscii(65533);
      }
    }
    return output;
  }
  function encodeUserinfo(input) {
    return encodeComponent(input, isUserinfoCharacter);
  }
  function encodeQuery(input) {
    return encodeComponent(input, isQueryFragmentCharacter);
  }
  function encodeFragment(input) {
    return encodeComponent(input, isQueryFragmentCharacter);
  }
  function isEscapeSafe(cp) {
    return cp >= 48 && cp <= 57 || cp >= 65 && cp <= 90 || cp >= 97 && cp <= 122 || cp === 42 || cp === 43 || cp === 45 || cp === 46 || cp === 47 || cp === 64 || cp === 95;
  }
  function normalizeQueryFragmentEncoding(input) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      let ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        let hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          let normalizedHex = hex.toUpperCase(), decoded = String.fromCharCode(parseInt(normalizedHex, 16));
          if (isUnreserved(decoded))
            output += decoded;
          else
            output += "%" + normalizedHex;
          i += 2;
          continue;
        }
      }
      if (isQueryFragmentCharacter(ch))
        output += ch;
      else {
        let code = input.charCodeAt(i);
        if (code < 128)
          output += isEscapeSafe(code) ? ch : BYTE_HEX[code];
        else if (code < 55296 || code > 57343)
          output += percentEncodeNonAscii(code);
        else if (code <= 56319 && i + 1 < input.length) {
          let low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343)
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320)), i++;
          else
            output += percentEncodeNonAscii(65533);
        } else
          output += percentEncodeNonAscii(65533);
      }
    }
    return output;
  }
  function escapePreservingEscapes(input) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      if (input[i] === "%" && i + 2 < input.length) {
        let hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          output += "%" + hex.toUpperCase(), i += 2;
          continue;
        }
      }
      output += escape(input[i]);
    }
    return output;
  }
  function recomposeAuthority(component) {
    let uriTokens = [];
    if (component.userinfo !== void 0)
      uriTokens.push(encodeUserinfo(component.userinfo)), uriTokens.push("@");
    if (component.host !== void 0) {
      let host = component.host;
      if (!isIPv4(host)) {
        let ipV6res = normalizeIPv6(host);
        if (ipV6res.isIPV6 !== !0 && ipV6res.isIPVFuture !== !0)
          host = normalizePercentEncoding(host, !0), ipV6res = normalizeIPv6(host);
        if (ipV6res.isIPV6 === !0 || ipV6res.isIPVFuture === !0)
          host = `[${ipV6res.escapedHost}]`;
        else
          host = reescapeHostDelimiters(host, !1);
      }
      uriTokens.push(host);
    }
    if (typeof component.port === "number" || typeof component.port === "string") {
      let port = String(component.port);
      if (!isPort(port))
        throw TypeError("URI port is malformed.");
      uriTokens.push(":"), uriTokens.push(port);
    }
    return uriTokens.length ? uriTokens.join("") : void 0;
  }
  module.exports = {
    nonSimpleDomain,
    recomposeAuthority,
    reescapeHostDelimiters,
    normalizePercentEncoding,
    normalizePathEncoding,
    serializePathEncoding,
    normalizeQueryFragmentEncoding,
    encodeUserinfo,
    encodeQuery,
    encodeFragment,
    escapePreservingEscapes,
    removeDotSegments,
    removeDotSegmentsRelative,
    isIPv4,
    isUUID,
    normalizeIPv6,
    stringArrayToHexStripped
  };
});

// node_modules/fast-uri/lib/schemes.js
var require_schemes = __commonJS(function(exports, module) {
  var { isUUID } = require_utils(), URN_REG = /^([\da-z][\d\-a-z]{0,31}):((?:[\w!$'()*+,\-./:;=@]|%[\da-f]{2})+)$/iu, supportedSchemeNames = [
    "http",
    "https",
    "ws",
    "wss",
    "urn",
    "urn:uuid"
  ];
  function isValidSchemeName(name) {
    return supportedSchemeNames.indexOf(name) !== -1;
  }
  function wsIsSecure(wsComponent) {
    if (wsComponent.secure === !0)
      return !0;
    else if (wsComponent.secure === !1)
      return !1;
    else if (wsComponent.scheme)
      return wsComponent.scheme.length === 3 && (wsComponent.scheme[0] === "w" || wsComponent.scheme[0] === "W") && (wsComponent.scheme[1] === "s" || wsComponent.scheme[1] === "S") && (wsComponent.scheme[2] === "s" || wsComponent.scheme[2] === "S");
    else
      return !1;
  }
  function httpParse(component) {
    if (!component.host)
      component.error = component.error || "HTTP URIs must have a host.";
    return component;
  }
  function httpSerialize(component) {
    let secure = String(component.scheme).toLowerCase() === "https";
    if (component.port === (secure ? 443 : 80) || component.port === "")
      component.port = void 0;
    if (!component.path)
      component.path = "/";
    return component;
  }
  function wsParse(wsComponent) {
    return wsComponent.secure = wsIsSecure(wsComponent), wsComponent.resourceName = (wsComponent.path || "/") + (wsComponent.query ? "?" + wsComponent.query : ""), wsComponent.path = void 0, wsComponent.query = void 0, wsComponent;
  }
  function wsSerialize(wsComponent) {
    if (wsComponent.port === (wsIsSecure(wsComponent) ? 443 : 80) || wsComponent.port === "")
      wsComponent.port = void 0;
    if (typeof wsComponent.secure === "boolean")
      wsComponent.scheme = wsComponent.secure ? "wss" : "ws", wsComponent.secure = void 0;
    if (wsComponent.resourceName) {
      let queryIndex = wsComponent.resourceName.indexOf("?"), path = queryIndex === -1 ? wsComponent.resourceName : wsComponent.resourceName.slice(0, queryIndex);
      wsComponent.path = path && path !== "/" ? path : void 0, wsComponent.query = queryIndex === -1 ? void 0 : wsComponent.resourceName.slice(queryIndex + 1), wsComponent.resourceName = void 0;
    }
    return wsComponent.fragment = void 0, wsComponent;
  }
  function urnParse(urnComponent, options) {
    if (!urnComponent.path)
      return urnComponent.error = "URN can not be parsed", urnComponent;
    let matches = urnComponent.path.match(URN_REG);
    if (matches && matches[0] === urnComponent.path) {
      let scheme = options.scheme || urnComponent.scheme || "urn";
      urnComponent.nid = matches[1].toLowerCase(), urnComponent.nss = matches[2];
      let urnScheme = `${scheme}:${options.nid || urnComponent.nid}`, schemeHandler = getSchemeHandler(urnScheme);
      if (urnComponent.path = void 0, schemeHandler)
        urnComponent = schemeHandler.parse(urnComponent, options);
    } else
      urnComponent.error = urnComponent.error || "URN can not be parsed.";
    return urnComponent;
  }
  function urnSerialize(urnComponent, options) {
    if (urnComponent.nid === void 0)
      throw Error("URN without nid cannot be serialized");
    let scheme = options.scheme || urnComponent.scheme || "urn", nid = urnComponent.nid.toLowerCase(), urnScheme = `${scheme}:${options.nid || nid}`, schemeHandler = getSchemeHandler(urnScheme);
    if (schemeHandler)
      urnComponent = schemeHandler.serialize(urnComponent, options);
    let uriComponent = urnComponent, nss = urnComponent.nss;
    return uriComponent.path = `${nid || options.nid}:${nss}`, options.skipEscape = !0, uriComponent;
  }
  function urnuuidParse(urnComponent, options) {
    let uuidComponent = urnComponent;
    if (uuidComponent.uuid = uuidComponent.nss, uuidComponent.nss = void 0, !options.tolerant && (!uuidComponent.uuid || !isUUID(uuidComponent.uuid)))
      uuidComponent.error = uuidComponent.error || "UUID is not valid.";
    return uuidComponent;
  }
  function urnuuidSerialize(uuidComponent) {
    let urnComponent = uuidComponent;
    return urnComponent.nss = (uuidComponent.uuid || "").toLowerCase(), urnComponent;
  }
  var http = {
    scheme: "http",
    domainHost: !0,
    parse: httpParse,
    serialize: httpSerialize
  }, https = {
    scheme: "https",
    domainHost: http.domainHost,
    parse: httpParse,
    serialize: httpSerialize
  }, ws = {
    scheme: "ws",
    domainHost: !0,
    parse: wsParse,
    serialize: wsSerialize
  }, wss = {
    scheme: "wss",
    domainHost: ws.domainHost,
    parse: ws.parse,
    serialize: ws.serialize
  }, urn = {
    scheme: "urn",
    parse: urnParse,
    serialize: urnSerialize,
    skipNormalize: !0
  }, urnuuid = {
    scheme: "urn:uuid",
    parse: urnuuidParse,
    serialize: urnuuidSerialize,
    skipNormalize: !0
  }, SCHEMES = {
    http,
    https,
    ws,
    wss,
    urn,
    "urn:uuid": urnuuid
  };
  Object.setPrototypeOf(SCHEMES, null);
  function getSchemeHandler(scheme) {
    return scheme && (SCHEMES[scheme] || SCHEMES[scheme.toLowerCase()]) || void 0;
  }
  module.exports = {
    wsIsSecure,
    SCHEMES,
    isValidSchemeName,
    getSchemeHandler
  };
});

// node_modules/fast-uri/index.js
var require_fast_uri = __commonJS(function(exports, module) {
  var { normalizeIPv6, removeDotSegments, removeDotSegmentsRelative, recomposeAuthority, normalizePercentEncoding, normalizePathEncoding, serializePathEncoding, normalizeQueryFragmentEncoding, encodeQuery, encodeFragment, reescapeHostDelimiters, isIPv4, nonSimpleDomain } = require_utils(), { SCHEMES, getSchemeHandler } = require_schemes(), VALID_SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*$/u, FORBIDDEN_DOMAIN_HOST_CHARACTER = /[\0-\x20"#/:<>?@[\\\]^`{|}\x7F]/u;
  function validateScheme(scheme) {
    let stringScheme = String(scheme);
    if (!VALID_SCHEME.test(stringScheme))
      throw TypeError("URI scheme is malformed.");
    return stringScheme;
  }
  function normalize(uri, options) {
    if (typeof uri === "string")
      uri = normalizeString(uri, options);
    else if (typeof uri === "object")
      uri = parse(serialize(uri, options), options);
    return uri;
  }
  function resolve(baseURI, relativeURI, options) {
    let schemelessOptions = options ? Object.assign({ scheme: "null" }, options) : { scheme: "null" }, {
      parsed: baseParsed,
      malformedAuthorityOrPort: baseMalformed,
      malformedPercentEncoding: baseMalformedPercentEncoding,
      malformedSchemeSpecific: baseMalformedSchemeSpecific,
      malformedHost: baseMalformedHost,
      malformedScheme: baseMalformedScheme
    } = parseWithStatus(baseURI, schemelessOptions), {
      parsed: relativeParsed,
      malformedAuthorityOrPort: relativeMalformed,
      malformedPercentEncoding: relativeMalformedPercentEncoding,
      malformedSchemeSpecific: relativeMalformedSchemeSpecific,
      malformedHost: relativeMalformedHost,
      malformedScheme: relativeMalformedScheme
    } = parseWithStatus(relativeURI, schemelessOptions);
    if (baseMalformed || relativeMalformed || baseMalformedPercentEncoding || relativeMalformedPercentEncoding || baseMalformedSchemeSpecific || relativeMalformedSchemeSpecific || baseMalformedHost || relativeMalformedHost || baseMalformedScheme || relativeMalformedScheme)
      throw Error(baseParsed.error || relativeParsed.error || "URI is malformed.");
    let resolved = resolveComponent(baseParsed, relativeParsed, schemelessOptions, !0), resolvedSchemeHandler = getSchemeHandler(options && options.scheme || resolved.scheme), resolvedHost = resolved.host, resolvedHostIsIP = resolvedHost !== void 0 && resolvedHost !== "" && (isIPv4(resolvedHost) || normalizeIPv6(resolvedHost).isIPV6);
    if (hasForbiddenDomainHost(resolved, options || {}, resolvedSchemeHandler, resolvedHostIsIP))
      throw Error("URI host is malformed.");
    canonicalizeHost(resolved, options || {}, resolvedSchemeHandler, resolvedHostIsIP);
    let encodedASCIIHost = resolvedHost && resolvedHost.indexOf("%") !== -1 && !/\P{ASCII}/u.test(resolvedHost);
    if (resolved.error && !encodedASCIIHost)
      throw Error(resolved.error);
    return schemelessOptions.skipEscape = !0, serialize(resolved, schemelessOptions);
  }
  function resolveComponent(base, relative, options, skipNormalization) {
    let target = {};
    if (!skipNormalization)
      base = parse(serialize(base, options), options), relative = parse(serialize(relative, options), options);
    if (options = options || {}, !options.tolerant && relative.scheme)
      target.scheme = relative.scheme, target.userinfo = relative.userinfo, target.host = relative.host, target.port = relative.port, target.path = removeDotSegments(relative.path || ""), target.query = relative.query;
    else {
      if (relative.userinfo !== void 0 || relative.host !== void 0 || relative.port !== void 0)
        target.userinfo = relative.userinfo, target.host = relative.host, target.port = relative.port, target.path = removeDotSegments(relative.path || ""), target.query = relative.query;
      else {
        if (!relative.path)
          if (target.path = base.path, relative.query !== void 0)
            target.query = relative.query;
          else
            target.query = base.query;
        else {
          if (relative.path[0] === "/")
            target.path = removeDotSegments(relative.path);
          else {
            let baseHasAuthority = base.userinfo !== void 0 || base.host !== void 0 || base.port !== void 0;
            if (baseHasAuthority && !base.path)
              target.path = "/" + relative.path;
            else if (!base.path)
              target.path = relative.path;
            else
              target.path = base.path.slice(0, base.path.lastIndexOf("/") + 1) + relative.path;
            target.path = base.scheme === void 0 && !baseHasAuthority && target.path[0] !== "/" ? removeDotSegmentsRelative(target.path) : removeDotSegments(target.path);
          }
          target.query = relative.query;
        }
        target.userinfo = base.userinfo, target.host = base.host, target.port = base.port;
      }
      target.scheme = base.scheme;
    }
    return target.fragment = relative.fragment, target;
  }
  function equal(uriA, uriB, options) {
    let normalizedA = normalizeComparableURI(uriA, options), normalizedB = normalizeComparableURI(uriB, options);
    return normalizedA !== void 0 && normalizedB !== void 0 && normalizedA === normalizedB;
  }
  function serialize(cmpts, opts) {
    let component = {
      host: cmpts.host,
      scheme: cmpts.scheme,
      userinfo: cmpts.userinfo,
      port: cmpts.port,
      path: cmpts.path,
      query: cmpts.query,
      nid: cmpts.nid,
      nss: cmpts.nss,
      uuid: cmpts.uuid,
      fragment: cmpts.fragment,
      reference: cmpts.reference,
      resourceName: cmpts.resourceName,
      secure: cmpts.secure,
      error: ""
    }, options = Object.assign({}, opts), uriTokens = [];
    if (component.scheme)
      component.scheme = validateScheme(component.scheme);
    let schemeHandler = getSchemeHandler(options.scheme || component.scheme);
    if (schemeHandler && schemeHandler.serialize)
      schemeHandler.serialize(component, options);
    let hasAuthority = component.userinfo !== void 0 || component.host !== void 0 || component.port !== void 0, schemelessReference = (component.scheme === void 0 || options.reference === "suffix") && !hasAuthority, pathNoScheme = !options.skipEscape && schemelessReference;
    if (component.path !== void 0)
      if (!options.skipEscape)
        component.path = serializePathEncoding(component.path, pathNoScheme);
      else
        component.path = normalizePercentEncoding(component.path);
    if (options.reference !== "suffix" && component.scheme)
      component.scheme = validateScheme(component.scheme), uriTokens.push(component.scheme, ":");
    let authority = recomposeAuthority(component);
    if (authority !== void 0) {
      if (options.reference !== "suffix")
        uriTokens.push("//");
      if (uriTokens.push(authority), component.path && component.path[0] !== "/")
        uriTokens.push("/");
    }
    if (component.path !== void 0) {
      let s = component.path;
      if (!options.absolutePath && (!schemeHandler || !schemeHandler.absolutePath))
        s = schemelessReference && s[0] !== "/" ? removeDotSegmentsRelative(s) : removeDotSegments(s);
      if (schemelessReference)
        s = serializePathEncoding(s, !0);
      if (authority === void 0 && s[0] === "/" && s[1] === "/")
        s = "/%2F" + s.slice(2);
      uriTokens.push(s);
    }
    if (component.query !== void 0)
      uriTokens.push("?", encodeQuery(component.query));
    if (component.fragment !== void 0)
      uriTokens.push("#", encodeFragment(component.fragment));
    return uriTokens.join("");
  }
  var URI_PARSE = /^(?:([^#/:?]+):)?(?:\/\/((?:([^#/?@]*)@)?(\[[^#/?\]]+\]|[^#/:?]*)(?::(\d*))?))?([^#?]*)(?:\?([^#]*))?(?:#((?:.|[\n\r])*))?/u, AUTHORITY_PREFIX = /^(?:[^#/:?]+:)?\/\/([^/?#]*)/, AUTHORITY_INTRODUCER_REGION = /^(?:[^#/:?]+:)?([/\\\t\n\r]*)/;
  function getParseError(parsed, matches) {
    if (matches[2] !== void 0 && parsed.path && parsed.path[0] !== "/")
      return 'URI path must start with "/" when authority is present.';
    if (typeof parsed.port === "number" && (parsed.port < 0 || parsed.port > 65535))
      return "URI port is malformed.";
    return;
  }
  function hasMalformedPercentEncoding(component) {
    if (component === void 0)
      return !1;
    let percent = component.indexOf("%");
    while (percent !== -1) {
      if (percent + 2 >= component.length || !/^[\da-f]{2}$/iu.test(component.slice(percent + 1, percent + 3)))
        return !0;
      percent = component.indexOf("%", percent + 3);
    }
    return !1;
  }
  function isIPLiteral(host) {
    return host[0] === "[" && host[host.length - 1] === "]";
  }
  function hasMalformedComponentPercentEncoding(matches) {
    let host = matches[4];
    return hasMalformedPercentEncoding(matches[3]) || host !== void 0 && !isIPLiteral(host) && hasMalformedPercentEncoding(host) || hasMalformedPercentEncoding(matches[6]) || hasMalformedPercentEncoding(matches[7]) || hasMalformedPercentEncoding(matches[8]);
  }
  function canonicalizeHost(parsed, options, schemeHandler, isIP) {
    if (hasForbiddenDomainHost(parsed, options, schemeHandler, isIP))
      return parsed.error = parsed.error || "URI host is malformed.", !0;
    if (!options.unicodeSupport && (!schemeHandler || !schemeHandler.unicodeSupport) && parsed.host && !isIPLiteral(parsed.host) && (options.domainHost || schemeHandler && schemeHandler.domainHost) && isIP === !1 && nonSimpleDomain(parsed.host)) {
      let url;
      try {
        url = new URL("http://" + parsed.host);
      } catch (e) {
        return parsed.error = parsed.error || "Host's domain name can not be converted to ASCII: " + e, !0;
      }
      if (!isHostOnlyURL(url))
        return parsed.error = parsed.error || "URI host is malformed.", !0;
      parsed.host = url.hostname;
    }
    return !1;
  }
  function hasForbiddenDomainHost(parsed, options, schemeHandler, isIP) {
    return Boolean(parsed.host && isIP === !1 && !isIPLiteral(parsed.host) && (options.domainHost || schemeHandler && schemeHandler.domainHost) && FORBIDDEN_DOMAIN_HOST_CHARACTER.test(parsed.host));
  }
  function isHostOnlyURL(url) {
    return url.username === "" && url.password === "" && url.port === "" && url.pathname === "/" && url.search === "" && url.hash === "" && url.hostname !== "";
  }
  function parseWithStatus(uri, opts) {
    let options = Object.assign({}, opts), parsed = {
      scheme: void 0,
      userinfo: void 0,
      host: "",
      port: void 0,
      path: "",
      query: void 0,
      fragment: void 0
    }, malformedAuthorityOrPort = !1, malformedPercentEncoding = !1, malformedSchemeSpecific = !1, malformedHost = !1, malformedIPLiteral = !1, malformedScheme = !1, isIP = !1;
    if (options.reference === "suffix")
      if (options.scheme)
        uri = options.scheme + ":" + uri;
      else
        uri = "//" + uri;
    let authorityMatch = uri.match(AUTHORITY_PREFIX);
    if (authorityMatch !== null && authorityMatch[1].indexOf("\\") !== -1)
      parsed.error = "URI authority must not contain a literal backslash.", malformedAuthorityOrPort = !0;
    let introducerMatch = uri.match(AUTHORITY_INTRODUCER_REGION);
    if (introducerMatch !== null) {
      let region = introducerMatch[1], normalizedRegion = region.replace(/[\t\n\r]/g, "");
      if (normalizedRegion.length >= 2) {
        if (normalizedRegion.slice(0, 2) !== "//")
          parsed.error = parsed.error || "URI authority must not contain a literal backslash.", malformedAuthorityOrPort = !0;
        else if (region.length !== normalizedRegion.length)
          parsed.error = parsed.error || "URI authority introducer must not contain whitespace.", malformedAuthorityOrPort = !0;
      }
    }
    let matches = uri.match(URI_PARSE);
    if (matches) {
      if (parsed.scheme = matches[1], parsed.userinfo = matches[3], parsed.host = matches[4], parsed.port = parseInt(matches[5], 10), parsed.path = matches[6] || "", parsed.query = matches[7], parsed.fragment = matches[8], parsed.scheme !== void 0)
        if (VALID_SCHEME.test(parsed.scheme))
          parsed.scheme = parsed.scheme.toLowerCase();
        else
          parsed.error = parsed.error || "URI scheme is malformed.", malformedScheme = !0;
      if (malformedPercentEncoding = hasMalformedComponentPercentEncoding(matches), malformedPercentEncoding)
        parsed.error = parsed.error || "URI contains malformed percent-encoding.";
      if (isNaN(parsed.port))
        parsed.port = matches[5];
      let parseError = getParseError(parsed, matches);
      if (parseError !== void 0)
        parsed.error = parsed.error || parseError, malformedAuthorityOrPort = !0;
      if (parsed.host)
        if (isIPv4(parsed.host) === !1) {
          let bracketedIPLiteral = isIPLiteral(parsed.host), hasIPLiteralBracket = parsed.host.indexOf("[") !== -1 || parsed.host.indexOf("]") !== -1, ipv6result = normalizeIPv6(parsed.host);
          if (isIP = ipv6result.isIPV6 || ipv6result.isIPVFuture === !0, malformedIPLiteral = hasIPLiteralBracket && (!bracketedIPLiteral || ipv6result.error === !0), parsed.host = isIP ? ipv6result.host : ipv6result.host.toLowerCase(), malformedIPLiteral)
            parsed.error = parsed.error || "URI host is malformed.", malformedAuthorityOrPort = !0;
        } else
          isIP = !0;
      if (parsed.scheme === void 0 && parsed.userinfo === void 0 && parsed.host === void 0 && parsed.port === void 0 && parsed.query === void 0 && !parsed.path)
        parsed.reference = "same-document";
      else if (parsed.scheme === void 0)
        parsed.reference = "relative";
      else if (parsed.fragment === void 0)
        parsed.reference = "absolute";
      else
        parsed.reference = "uri";
      if (options.reference && options.reference !== "suffix" && options.reference !== parsed.reference)
        parsed.error = parsed.error || "URI is not a " + options.reference + " reference.";
      let schemeHandler = getSchemeHandler(options.scheme || parsed.scheme);
      if (!malformedIPLiteral)
        malformedHost = canonicalizeHost(parsed, options, schemeHandler, isIP);
      if (uri.indexOf("%") !== -1 && parsed.host !== void 0 && !malformedIPLiteral) {
        let host = isIP ? parsed.host : normalizePercentEncoding(parsed.host, !0);
        if (!isIP)
          host = normalizePercentEncoding(host.toLowerCase());
        parsed.host = isIP || options.scheme !== "null" ? reescapeHostDelimiters(host, isIP) : host;
      }
      if (!schemeHandler || schemeHandler && !schemeHandler.skipNormalize) {
        if (parsed.path)
          parsed.path = normalizePathEncoding(parsed.path);
        if (parsed.query)
          parsed.query = normalizeQueryFragmentEncoding(parsed.query);
        if (parsed.fragment)
          parsed.fragment = normalizeQueryFragmentEncoding(parsed.fragment);
      }
      if (schemeHandler && schemeHandler.parse) {
        if (schemeHandler.parse(parsed, options), schemeHandler === SCHEMES.urn && parsed.nid === void 0)
          malformedSchemeSpecific = !0;
      }
    } else
      parsed.error = parsed.error || "URI can not be parsed.";
    return { parsed, malformedAuthorityOrPort, malformedPercentEncoding, malformedSchemeSpecific, malformedHost, malformedScheme };
  }
  function parse(uri, opts) {
    return parseWithStatus(uri, opts).parsed;
  }
  function normalizeString(uri, opts) {
    return normalizeStringWithStatus(uri, opts).normalized;
  }
  function normalizeStringWithStatus(uri, opts) {
    let { parsed, malformedAuthorityOrPort, malformedPercentEncoding, malformedSchemeSpecific, malformedHost, malformedScheme } = parseWithStatus(uri, opts);
    return {
      normalized: malformedAuthorityOrPort || malformedPercentEncoding || malformedSchemeSpecific || malformedHost || malformedScheme ? uri : serialize(parsed, opts),
      malformedAuthorityOrPort,
      malformedPercentEncoding,
      malformedSchemeSpecific,
      malformedHost,
      malformedScheme
    };
  }
  function normalizeComparableURI(uri, opts) {
    if (typeof uri !== "string" && typeof uri !== "object")
      return;
    let value;
    try {
      value = typeof uri === "string" ? uri : serialize(uri, opts);
    } catch {
      return;
    }
    let { normalized, malformedAuthorityOrPort, malformedPercentEncoding, malformedSchemeSpecific, malformedHost, malformedScheme } = normalizeStringWithStatus(value, opts);
    return malformedAuthorityOrPort || malformedPercentEncoding || malformedSchemeSpecific || malformedHost || malformedScheme ? void 0 : normalized;
  }
  var fastUri = {
    SCHEMES,
    normalize,
    resolve,
    resolveComponent,
    equal,
    serialize,
    parse
  };
  module.exports = fastUri;
  module.exports.default = fastUri;
  module.exports.fastUri = fastUri;
});

// node_modules/ajv/dist/runtime/uri.js
var require_uri = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var uri = require_fast_uri();
  uri.code = 'require("ajv/dist/runtime/uri").default';
  exports.default = uri;
});

// node_modules/ajv/dist/core.js
var require_core = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.CodeGen = exports.Name = exports.nil = exports.stringify = exports.str = exports._ = exports.KeywordCxt = void 0;
  var validate_1 = require_validate();
  Object.defineProperty(exports, "KeywordCxt", { enumerable: !0, get: function() {
    return validate_1.KeywordCxt;
  } });
  var codegen_1 = require_codegen();
  Object.defineProperty(exports, "_", { enumerable: !0, get: function() {
    return codegen_1._;
  } });
  Object.defineProperty(exports, "str", { enumerable: !0, get: function() {
    return codegen_1.str;
  } });
  Object.defineProperty(exports, "stringify", { enumerable: !0, get: function() {
    return codegen_1.stringify;
  } });
  Object.defineProperty(exports, "nil", { enumerable: !0, get: function() {
    return codegen_1.nil;
  } });
  Object.defineProperty(exports, "Name", { enumerable: !0, get: function() {
    return codegen_1.Name;
  } });
  Object.defineProperty(exports, "CodeGen", { enumerable: !0, get: function() {
    return codegen_1.CodeGen;
  } });
  var validation_error_1 = require_validation_error(), ref_error_1 = require_ref_error(), rules_1 = require_rules(), compile_1 = require_compile(), codegen_2 = require_codegen(), resolve_1 = require_resolve(), dataType_1 = require_dataType(), util_1 = require_util(), $dataRefSchema = require_data(), uri_1 = require_uri(), defaultRegExp = (str, flags) => new RegExp(str, flags);
  defaultRegExp.code = "new RegExp";
  var META_IGNORE_OPTIONS = ["removeAdditional", "useDefaults", "coerceTypes"], EXT_SCOPE_NAMES = /* @__PURE__ */ new Set([
    "validate",
    "serialize",
    "parse",
    "wrapper",
    "root",
    "schema",
    "keyword",
    "pattern",
    "formats",
    "validate$data",
    "func",
    "obj",
    "Error"
  ]), removedOptions = {
    errorDataPath: "",
    format: "`validateFormats: false` can be used instead.",
    nullable: '"nullable" keyword is supported by default.',
    jsonPointers: "Deprecated jsPropertySyntax can be used instead.",
    extendRefs: "Deprecated ignoreKeywordsWithRef can be used instead.",
    missingRefs: "Pass empty schema with $id that should be ignored to ajv.addSchema.",
    processCode: "Use option `code: {process: (code, schemaEnv: object) => string}`",
    sourceCode: "Use option `code: {source: true}`",
    strictDefaults: "It is default now, see option `strict`.",
    strictKeywords: "It is default now, see option `strict`.",
    uniqueItems: '"uniqueItems" keyword is always validated.',
    unknownFormats: "Disable strict mode or pass `true` to `ajv.addFormat` (or `formats` option).",
    cache: "Map is used as cache, schema object as key.",
    serialize: "Map is used as cache, schema object as key.",
    ajvErrors: "It is default now."
  }, deprecatedOptions = {
    ignoreKeywordsWithRef: "",
    jsPropertySyntax: "",
    unicode: '"minLength"/"maxLength" account for unicode characters by default.'
  }, MAX_EXPRESSION = 200;
  function requiredOptions(o) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0;
    let s = o.strict, _optz = (_a = o.code) === null || _a === void 0 ? void 0 : _a.optimize, optimize = _optz === !0 || _optz === void 0 ? 1 : _optz || 0, regExp = (_c = (_b = o.code) === null || _b === void 0 ? void 0 : _b.regExp) !== null && _c !== void 0 ? _c : defaultRegExp, uriResolver = (_d = o.uriResolver) !== null && _d !== void 0 ? _d : uri_1.default;
    return {
      strictSchema: (_f = (_e = o.strictSchema) !== null && _e !== void 0 ? _e : s) !== null && _f !== void 0 ? _f : !0,
      strictNumbers: (_h = (_g = o.strictNumbers) !== null && _g !== void 0 ? _g : s) !== null && _h !== void 0 ? _h : !0,
      strictTypes: (_k = (_j = o.strictTypes) !== null && _j !== void 0 ? _j : s) !== null && _k !== void 0 ? _k : "log",
      strictTuples: (_m = (_l = o.strictTuples) !== null && _l !== void 0 ? _l : s) !== null && _m !== void 0 ? _m : "log",
      strictRequired: (_p = (_o = o.strictRequired) !== null && _o !== void 0 ? _o : s) !== null && _p !== void 0 ? _p : !1,
      code: o.code ? { ...o.code, optimize, regExp } : { optimize, regExp },
      loopRequired: (_q = o.loopRequired) !== null && _q !== void 0 ? _q : MAX_EXPRESSION,
      loopEnum: (_r = o.loopEnum) !== null && _r !== void 0 ? _r : MAX_EXPRESSION,
      meta: (_s = o.meta) !== null && _s !== void 0 ? _s : !0,
      messages: (_t = o.messages) !== null && _t !== void 0 ? _t : !0,
      inlineRefs: (_u = o.inlineRefs) !== null && _u !== void 0 ? _u : !0,
      schemaId: (_v = o.schemaId) !== null && _v !== void 0 ? _v : "$id",
      addUsedSchema: (_w = o.addUsedSchema) !== null && _w !== void 0 ? _w : !0,
      validateSchema: (_x = o.validateSchema) !== null && _x !== void 0 ? _x : !0,
      validateFormats: (_y = o.validateFormats) !== null && _y !== void 0 ? _y : !0,
      unicodeRegExp: (_z = o.unicodeRegExp) !== null && _z !== void 0 ? _z : !0,
      int32range: (_0 = o.int32range) !== null && _0 !== void 0 ? _0 : !0,
      uriResolver
    };
  }

  class Ajv {
    constructor(opts = {}) {
      this.schemas = {}, this.refs = {}, this.formats = Object.create(null), this._compilations = /* @__PURE__ */ new Set, this._loading = {}, this._cache = /* @__PURE__ */ new Map, opts = this.opts = { ...opts, ...requiredOptions(opts) };
      let { es5, lines } = this.opts.code;
      this.scope = new codegen_2.ValueScope({ scope: {}, prefixes: EXT_SCOPE_NAMES, es5, lines }), this.logger = getLogger(opts.logger);
      let formatOpt = opts.validateFormats;
      if (opts.validateFormats = !1, this.RULES = rules_1.getRules(), checkOptions.call(this, removedOptions, opts, "NOT SUPPORTED"), checkOptions.call(this, deprecatedOptions, opts, "DEPRECATED", "warn"), this._metaOpts = getMetaSchemaOptions.call(this), opts.formats)
        addInitialFormats.call(this);
      if (this._addVocabularies(), this._addDefaultMetaSchema(), opts.keywords)
        addInitialKeywords.call(this, opts.keywords);
      if (typeof opts.meta == "object")
        this.addMetaSchema(opts.meta);
      addInitialSchemas.call(this), opts.validateFormats = formatOpt;
    }
    _addVocabularies() {
      this.addKeyword("$async");
    }
    _addDefaultMetaSchema() {
      let { $data, meta, schemaId } = this.opts, _dataRefSchema = $dataRefSchema;
      if (schemaId === "id")
        _dataRefSchema = { ...$dataRefSchema }, _dataRefSchema.id = _dataRefSchema.$id, delete _dataRefSchema.$id;
      if (meta && $data)
        this.addMetaSchema(_dataRefSchema, _dataRefSchema[schemaId], !1);
    }
    defaultMeta() {
      let { meta, schemaId } = this.opts;
      return this.opts.defaultMeta = typeof meta == "object" ? meta[schemaId] || meta : void 0;
    }
    validate(schemaKeyRef, data) {
      let v;
      if (typeof schemaKeyRef == "string") {
        if (v = this.getSchema(schemaKeyRef), !v)
          throw Error(`no schema with key or ref "${schemaKeyRef}"`);
      } else
        v = this.compile(schemaKeyRef);
      let valid = v(data);
      if (!("$async" in v))
        this.errors = v.errors;
      return valid;
    }
    compile(schema, _meta) {
      let sch = this._addSchema(schema, _meta);
      return sch.validate || this._compileSchemaEnv(sch);
    }
    compileAsync(schema, meta) {
      if (typeof this.opts.loadSchema != "function")
        throw Error("options.loadSchema should be a function");
      let { loadSchema } = this.opts;
      return runCompileAsync.call(this, schema, meta);
      async function runCompileAsync(_schema, _meta) {
        await loadMetaSchema.call(this, _schema.$schema);
        let sch = this._addSchema(_schema, _meta);
        return sch.validate || _compileAsync.call(this, sch);
      }
      async function loadMetaSchema($ref) {
        if ($ref && !this.getSchema($ref))
          await runCompileAsync.call(this, { $ref }, !0);
      }
      async function _compileAsync(sch) {
        try {
          return this._compileSchemaEnv(sch);
        } catch (e) {
          if (!(e instanceof ref_error_1.default))
            throw e;
          return checkLoaded.call(this, e), await loadMissingSchema.call(this, e.missingSchema), _compileAsync.call(this, sch);
        }
      }
      function checkLoaded({ missingSchema: ref, missingRef }) {
        if (this.refs[ref])
          throw Error(`AnySchema ${ref} is loaded but ${missingRef} cannot be resolved`);
      }
      async function loadMissingSchema(ref) {
        let _schema = await _loadSchema.call(this, ref);
        if (!this.refs[ref])
          await loadMetaSchema.call(this, _schema.$schema);
        if (!this.refs[ref])
          this.addSchema(_schema, ref, meta);
      }
      async function _loadSchema(ref) {
        let p = this._loading[ref];
        if (p)
          return p;
        try {
          return await (this._loading[ref] = loadSchema(ref));
        } finally {
          delete this._loading[ref];
        }
      }
    }
    addSchema(schema, key, _meta, _validateSchema = this.opts.validateSchema) {
      if (Array.isArray(schema)) {
        for (let sch of schema)
          this.addSchema(sch, void 0, _meta, _validateSchema);
        return this;
      }
      let id;
      if (typeof schema === "object") {
        let { schemaId } = this.opts;
        if (id = schema[schemaId], id !== void 0 && typeof id != "string")
          throw Error(`schema ${schemaId} must be string`);
      }
      return key = resolve_1.normalizeId(key || id), this._checkUnique(key), this.schemas[key] = this._addSchema(schema, _meta, key, _validateSchema, !0), this;
    }
    addMetaSchema(schema, key, _validateSchema = this.opts.validateSchema) {
      return this.addSchema(schema, key, !0, _validateSchema), this;
    }
    validateSchema(schema, throwOrLogError) {
      if (typeof schema == "boolean")
        return !0;
      let $schema;
      if ($schema = schema.$schema, $schema !== void 0 && typeof $schema != "string")
        throw Error("$schema must be a string");
      if ($schema = $schema || this.opts.defaultMeta || this.defaultMeta(), !$schema)
        return this.logger.warn("meta-schema not available"), this.errors = null, !0;
      let valid = this.validate($schema, schema);
      if (!valid && throwOrLogError) {
        let message = "schema is invalid: " + this.errorsText();
        if (this.opts.validateSchema === "log")
          this.logger.error(message);
        else
          throw Error(message);
      }
      return valid;
    }
    getSchema(keyRef) {
      let sch;
      while (typeof (sch = getSchEnv.call(this, keyRef)) == "string")
        keyRef = sch;
      if (sch === void 0) {
        let { schemaId } = this.opts, root = new compile_1.SchemaEnv({ schema: {}, schemaId });
        if (sch = compile_1.resolveSchema.call(this, root, keyRef), !sch)
          return;
        this.refs[keyRef] = sch;
      }
      return sch.validate || this._compileSchemaEnv(sch);
    }
    removeSchema(schemaKeyRef) {
      if (schemaKeyRef instanceof RegExp)
        return this._removeAllSchemas(this.schemas, schemaKeyRef), this._removeAllSchemas(this.refs, schemaKeyRef), this;
      switch (typeof schemaKeyRef) {
        case "undefined":
          return this._removeAllSchemas(this.schemas), this._removeAllSchemas(this.refs), this._cache.clear(), this;
        case "string": {
          let sch = getSchEnv.call(this, schemaKeyRef);
          if (typeof sch == "object")
            this._cache.delete(sch.schema);
          return delete this.schemas[schemaKeyRef], delete this.refs[schemaKeyRef], this;
        }
        case "object": {
          let cacheKey = schemaKeyRef;
          this._cache.delete(cacheKey);
          let id = schemaKeyRef[this.opts.schemaId];
          if (id)
            id = resolve_1.normalizeId(id), delete this.schemas[id], delete this.refs[id];
          return this;
        }
        default:
          throw Error("ajv.removeSchema: invalid parameter");
      }
    }
    addVocabulary(definitions) {
      for (let def of definitions)
        this.addKeyword(def);
      return this;
    }
    addKeyword(kwdOrDef, def) {
      let keyword;
      if (typeof kwdOrDef == "string") {
        if (keyword = kwdOrDef, typeof def == "object")
          this.logger.warn("these parameters are deprecated, see docs for addKeyword"), def.keyword = keyword;
      } else if (typeof kwdOrDef == "object" && def === void 0) {
        if (def = kwdOrDef, keyword = def.keyword, Array.isArray(keyword) && !keyword.length)
          throw Error("addKeywords: keyword must be string or non-empty array");
      } else
        throw Error("invalid addKeywords parameters");
      if (checkKeyword.call(this, keyword, def), !def)
        return util_1.eachItem(keyword, (kwd) => addRule.call(this, kwd)), this;
      keywordMetaschema.call(this, def);
      let definition = {
        ...def,
        type: dataType_1.getJSONTypes(def.type),
        schemaType: dataType_1.getJSONTypes(def.schemaType)
      };
      return util_1.eachItem(keyword, definition.type.length === 0 ? (k) => addRule.call(this, k, definition) : (k) => definition.type.forEach((t) => addRule.call(this, k, definition, t))), this;
    }
    getKeyword(keyword) {
      let rule = this.RULES.all[keyword];
      return typeof rule == "object" ? rule.definition : !!rule;
    }
    removeKeyword(keyword) {
      let { RULES } = this;
      delete RULES.keywords[keyword], delete RULES.all[keyword];
      for (let group of RULES.rules) {
        let i = group.rules.findIndex((rule) => rule.keyword === keyword);
        if (i >= 0)
          group.rules.splice(i, 1);
      }
      return this;
    }
    addFormat(name, format) {
      if (typeof format == "string")
        format = new RegExp(format);
      return this.formats[name] = format, this;
    }
    errorsText(errors = this.errors, { separator = ", ", dataVar = "data" } = {}) {
      if (!errors || errors.length === 0)
        return "No errors";
      return errors.map((e) => `${dataVar}${e.instancePath} ${e.message}`).reduce((text, msg) => text + separator + msg);
    }
    $dataMetaSchema(metaSchema, keywordsJsonPointers) {
      let rules = this.RULES.all;
      metaSchema = JSON.parse(JSON.stringify(metaSchema));
      for (let jsonPointer of keywordsJsonPointers) {
        let segments = jsonPointer.split("/").slice(1), keywords = metaSchema;
        for (let seg of segments)
          keywords = keywords[seg];
        for (let key in rules) {
          let rule = rules[key];
          if (typeof rule != "object")
            continue;
          let { $data } = rule.definition, schema = keywords[key];
          if ($data && schema)
            keywords[key] = schemaOrData(schema);
        }
      }
      return metaSchema;
    }
    _removeAllSchemas(schemas, regex) {
      for (let keyRef in schemas) {
        let sch = schemas[keyRef];
        if (!regex || regex.test(keyRef)) {
          if (typeof sch == "string")
            delete schemas[keyRef];
          else if (sch && !sch.meta)
            this._cache.delete(sch.schema), delete schemas[keyRef];
        }
      }
    }
    _addSchema(schema, meta, baseId, validateSchema = this.opts.validateSchema, addSchema = this.opts.addUsedSchema) {
      let id, { schemaId } = this.opts;
      if (typeof schema == "object")
        id = schema[schemaId];
      else if (this.opts.jtd)
        throw Error("schema must be object");
      else if (typeof schema != "boolean")
        throw Error("schema must be object or boolean");
      let sch = this._cache.get(schema);
      if (sch !== void 0)
        return sch;
      baseId = resolve_1.normalizeId(id || baseId);
      let localRefs = resolve_1.getSchemaRefs.call(this, schema, baseId);
      if (sch = new compile_1.SchemaEnv({ schema, schemaId, meta, baseId, localRefs }), this._cache.set(sch.schema, sch), addSchema && !baseId.startsWith("#")) {
        if (baseId)
          this._checkUnique(baseId);
        this.refs[baseId] = sch;
      }
      if (validateSchema)
        this.validateSchema(schema, !0);
      return sch;
    }
    _checkUnique(id) {
      if (this.schemas[id] || this.refs[id])
        throw Error(`schema with key or id "${id}" already exists`);
    }
    _compileSchemaEnv(sch) {
      if (sch.meta)
        this._compileMetaSchema(sch);
      else
        compile_1.compileSchema.call(this, sch);
      if (!sch.validate)
        throw Error("ajv implementation error");
      return sch.validate;
    }
    _compileMetaSchema(sch) {
      let currentOpts = this.opts;
      this.opts = this._metaOpts;
      try {
        compile_1.compileSchema.call(this, sch);
      } finally {
        this.opts = currentOpts;
      }
    }
  }
  Ajv.ValidationError = validation_error_1.default;
  Ajv.MissingRefError = ref_error_1.default;
  exports.default = Ajv;
  function checkOptions(checkOpts, options, msg, log = "error") {
    for (let key in checkOpts) {
      let opt = key;
      if (opt in options)
        this.logger[log](`${msg}: option ${key}. ${checkOpts[opt]}`);
    }
  }
  function getSchEnv(keyRef) {
    return keyRef = resolve_1.normalizeId(keyRef), this.schemas[keyRef] || this.refs[keyRef];
  }
  function addInitialSchemas() {
    let optsSchemas = this.opts.schemas;
    if (!optsSchemas)
      return;
    if (Array.isArray(optsSchemas))
      this.addSchema(optsSchemas);
    else
      for (let key in optsSchemas)
        this.addSchema(optsSchemas[key], key);
  }
  function addInitialFormats() {
    for (let name in this.opts.formats) {
      let format = this.opts.formats[name];
      if (format)
        this.addFormat(name, format);
    }
  }
  function addInitialKeywords(defs) {
    if (Array.isArray(defs)) {
      this.addVocabulary(defs);
      return;
    }
    this.logger.warn("keywords option as map is deprecated, pass array");
    for (let keyword in defs) {
      let def = defs[keyword];
      if (!def.keyword)
        def.keyword = keyword;
      this.addKeyword(def);
    }
  }
  function getMetaSchemaOptions() {
    let metaOpts = { ...this.opts };
    for (let opt of META_IGNORE_OPTIONS)
      delete metaOpts[opt];
    return metaOpts;
  }
  var noLogs = { log() {}, warn() {}, error() {} };
  function getLogger(logger) {
    if (logger === !1)
      return noLogs;
    if (logger === void 0)
      return console;
    if (logger.log && logger.warn && logger.error)
      return logger;
    throw Error("logger must implement log, warn and error methods");
  }
  var KEYWORD_NAME = /^[a-z_$][a-z0-9_$:-]*$/i;
  function checkKeyword(keyword, def) {
    let { RULES } = this;
    if (util_1.eachItem(keyword, (kwd) => {
      if (RULES.keywords[kwd])
        throw Error(`Keyword ${kwd} is already defined`);
      if (!KEYWORD_NAME.test(kwd))
        throw Error(`Keyword ${kwd} has invalid name`);
    }), !def)
      return;
    if (def.$data && !(("code" in def) || ("validate" in def)))
      throw Error('$data keyword must have "code" or "validate" function');
  }
  function addRule(keyword, definition, dataType) {
    var _a;
    let post = definition === null || definition === void 0 ? void 0 : definition.post;
    if (dataType && post)
      throw Error('keyword with "post" flag cannot have "type"');
    let { RULES } = this, ruleGroup = post ? RULES.post : RULES.rules.find(({ type: t }) => t === dataType);
    if (!ruleGroup)
      ruleGroup = { type: dataType, rules: [] }, RULES.rules.push(ruleGroup);
    if (RULES.keywords[keyword] = !0, !definition)
      return;
    let rule = {
      keyword,
      definition: {
        ...definition,
        type: dataType_1.getJSONTypes(definition.type),
        schemaType: dataType_1.getJSONTypes(definition.schemaType)
      }
    };
    if (definition.before)
      addBeforeRule.call(this, ruleGroup, rule, definition.before);
    else
      ruleGroup.rules.push(rule);
    RULES.all[keyword] = rule, (_a = definition.implements) === null || _a === void 0 || _a.forEach((kwd) => this.addKeyword(kwd));
  }
  function addBeforeRule(ruleGroup, rule, before) {
    let i = ruleGroup.rules.findIndex((_rule) => _rule.keyword === before);
    if (i >= 0)
      ruleGroup.rules.splice(i, 0, rule);
    else
      ruleGroup.rules.push(rule), this.logger.warn(`rule ${before} is not defined`);
  }
  function keywordMetaschema(def) {
    let { metaSchema } = def;
    if (metaSchema === void 0)
      return;
    if (def.$data && this.opts.$data)
      metaSchema = schemaOrData(metaSchema);
    def.validateSchema = this.compile(metaSchema, !0);
  }
  var $dataRef = {
    $ref: "https://raw.githubusercontent.com/ajv-validator/ajv/master/lib/refs/data.json#"
  };
  function schemaOrData(schema) {
    return { anyOf: [schema, $dataRef] };
  }
});

// node_modules/ajv/dist/vocabularies/core/id.js
var require_id = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var def = {
    keyword: "id",
    code() {
      throw Error('NOT SUPPORTED: keyword "id", use "$id" for schema ID');
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/core/ref.js
var require_ref = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.callRef = exports.getValidate = void 0;
  var ref_error_1 = require_ref_error(), code_1 = require_code2(), codegen_1 = require_codegen(), names_1 = require_names(), compile_1 = require_compile(), util_1 = require_util(), def = {
    keyword: "$ref",
    schemaType: "string",
    code(cxt) {
      let { gen, schema: $ref, it } = cxt, { baseId, schemaEnv: env, validateName, opts, self } = it, { root } = env;
      if (($ref === "#" || $ref === "#/") && baseId === root.baseId)
        return callRootRef();
      let schOrEnv = compile_1.resolveRef.call(self, root, baseId, $ref);
      if (schOrEnv === void 0)
        throw new ref_error_1.default(it.opts.uriResolver, baseId, $ref);
      if (schOrEnv instanceof compile_1.SchemaEnv)
        return callValidate(schOrEnv);
      return inlineRefSchema(schOrEnv);
      function callRootRef() {
        if (env === root)
          return callRef(cxt, validateName, env, env.$async);
        let rootName = gen.scopeValue("root", { ref: root });
        return callRef(cxt, codegen_1._`${rootName}.validate`, root, root.$async);
      }
      function callValidate(sch) {
        let v = getValidate(cxt, sch);
        callRef(cxt, v, sch, sch.$async);
      }
      function inlineRefSchema(sch) {
        let schName = gen.scopeValue("schema", opts.code.source === !0 ? { ref: sch, code: codegen_1.stringify(sch) } : { ref: sch }), valid = gen.name("valid"), schCxt = cxt.subschema({
          schema: sch,
          dataTypes: [],
          schemaPath: codegen_1.nil,
          topSchemaRef: schName,
          errSchemaPath: $ref
        }, valid);
        cxt.mergeEvaluated(schCxt), cxt.ok(valid);
      }
    }
  };
  function getValidate(cxt, sch) {
    let { gen } = cxt;
    return sch.validate ? gen.scopeValue("validate", { ref: sch.validate }) : codegen_1._`${gen.scopeValue("wrapper", { ref: sch })}.validate`;
  }
  exports.getValidate = getValidate;
  function callRef(cxt, v, sch, $async) {
    let { gen, it } = cxt, { allErrors, schemaEnv: env, opts } = it, passCxt = opts.passContext ? names_1.default.this : codegen_1.nil;
    if ($async)
      callAsyncRef();
    else
      callSyncRef();
    function callAsyncRef() {
      if (!env.$async)
        throw Error("async schema referenced by sync schema");
      let valid = gen.let("valid");
      gen.try(() => {
        if (gen.code(codegen_1._`await ${code_1.callValidateCode(cxt, v, passCxt)}`), addEvaluatedFrom(v), !allErrors)
          gen.assign(valid, !0);
      }, (e) => {
        if (gen.if(codegen_1._`!(${e} instanceof ${it.ValidationError})`, () => gen.throw(e)), addErrorsFrom(e), !allErrors)
          gen.assign(valid, !1);
      }), cxt.ok(valid);
    }
    function callSyncRef() {
      cxt.result(code_1.callValidateCode(cxt, v, passCxt), () => addEvaluatedFrom(v), () => addErrorsFrom(v));
    }
    function addErrorsFrom(source) {
      let errs = codegen_1._`${source}.errors`;
      gen.assign(names_1.default.vErrors, codegen_1._`${names_1.default.vErrors} === null ? ${errs} : ${names_1.default.vErrors}.concat(${errs})`), gen.assign(names_1.default.errors, codegen_1._`${names_1.default.vErrors}.length`);
    }
    function addEvaluatedFrom(source) {
      var _a;
      if (!it.opts.unevaluated)
        return;
      let schEvaluated = (_a = sch === null || sch === void 0 ? void 0 : sch.validate) === null || _a === void 0 ? void 0 : _a.evaluated;
      if (it.props !== !0)
        if (schEvaluated && !schEvaluated.dynamicProps) {
          if (schEvaluated.props !== void 0)
            it.props = util_1.mergeEvaluated.props(gen, schEvaluated.props, it.props);
        } else {
          let props = gen.var("props", codegen_1._`${source}.evaluated.props`);
          it.props = util_1.mergeEvaluated.props(gen, props, it.props, codegen_1.Name);
        }
      if (it.items !== !0)
        if (schEvaluated && !schEvaluated.dynamicItems) {
          if (schEvaluated.items !== void 0)
            it.items = util_1.mergeEvaluated.items(gen, schEvaluated.items, it.items);
        } else {
          let items = gen.var("items", codegen_1._`${source}.evaluated.items`);
          it.items = util_1.mergeEvaluated.items(gen, items, it.items, codegen_1.Name);
        }
    }
  }
  exports.callRef = callRef;
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/core/index.js
var require_core2 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var id_1 = require_id(), ref_1 = require_ref(), core = [
    "$schema",
    "$id",
    "$defs",
    "$vocabulary",
    { keyword: "$comment" },
    "definitions",
    id_1.default,
    ref_1.default
  ];
  exports.default = core;
});

// node_modules/ajv/dist/vocabularies/validation/limitNumber.js
var require_limitNumber = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), ops = codegen_1.operators, KWDs = {
    maximum: { okStr: "<=", ok: ops.LTE, fail: ops.GT },
    minimum: { okStr: ">=", ok: ops.GTE, fail: ops.LT },
    exclusiveMaximum: { okStr: "<", ok: ops.LT, fail: ops.GTE },
    exclusiveMinimum: { okStr: ">", ok: ops.GT, fail: ops.LTE }
  }, error = {
    message: ({ keyword, schemaCode }) => codegen_1.str`must be ${KWDs[keyword].okStr} ${schemaCode}`,
    params: ({ keyword, schemaCode }) => codegen_1._`{comparison: ${KWDs[keyword].okStr}, limit: ${schemaCode}}`
  }, def = {
    keyword: Object.keys(KWDs),
    type: "number",
    schemaType: "number",
    $data: !0,
    error,
    code(cxt) {
      let { keyword, data, schemaCode } = cxt;
      cxt.fail$data(codegen_1._`${data} ${KWDs[keyword].fail} ${schemaCode} || isNaN(${data})`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/multipleOf.js
var require_multipleOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), error = {
    message: ({ schemaCode }) => codegen_1.str`must be multiple of ${schemaCode}`,
    params: ({ schemaCode }) => codegen_1._`{multipleOf: ${schemaCode}}`
  }, def = {
    keyword: "multipleOf",
    type: "number",
    schemaType: "number",
    $data: !0,
    error,
    code(cxt) {
      let { gen, data, schemaCode, it } = cxt, prec = it.opts.multipleOfPrecision, res = gen.let("res"), invalid = prec ? codegen_1._`Math.abs(Math.round(${res}) - ${res}) > 1e-${prec}` : codegen_1._`${res} !== parseInt(${res})`;
      cxt.fail$data(codegen_1._`(${schemaCode} === 0 || (${res} = ${data}/${schemaCode}, ${invalid}))`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/runtime/ucs2length.js
var require_ucs2length = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  function ucs2length(str) {
    let len = str.length, length = 0, pos = 0, value;
    while (pos < len)
      if (length++, value = str.charCodeAt(pos++), value >= 55296 && value <= 56319 && pos < len) {
        if (value = str.charCodeAt(pos), (value & 64512) === 56320)
          pos++;
      }
    return length;
  }
  exports.default = ucs2length;
  ucs2length.code = 'require("ajv/dist/runtime/ucs2length").default';
});

// node_modules/ajv/dist/vocabularies/validation/limitLength.js
var require_limitLength = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), util_1 = require_util(), ucs2length_1 = require_ucs2length(), error = {
    message({ keyword, schemaCode }) {
      return codegen_1.str`must NOT have ${keyword === "maxLength" ? "more" : "fewer"} than ${schemaCode} characters`;
    },
    params: ({ schemaCode }) => codegen_1._`{limit: ${schemaCode}}`
  }, def = {
    keyword: ["maxLength", "minLength"],
    type: "string",
    schemaType: "number",
    $data: !0,
    error,
    code(cxt) {
      let { keyword, data, schemaCode, it } = cxt, op = keyword === "maxLength" ? codegen_1.operators.GT : codegen_1.operators.LT, len = it.opts.unicode === !1 ? codegen_1._`${data}.length` : codegen_1._`${util_1.useFunc(cxt.gen, ucs2length_1.default)}(${data})`;
      cxt.fail$data(codegen_1._`${len} ${op} ${schemaCode}`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/pattern.js
var require_pattern = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var code_1 = require_code2(), util_1 = require_util(), codegen_1 = require_codegen(), error = {
    message: ({ schemaCode }) => codegen_1.str`must match pattern "${schemaCode}"`,
    params: ({ schemaCode }) => codegen_1._`{pattern: ${schemaCode}}`
  }, def = {
    keyword: "pattern",
    type: "string",
    schemaType: "string",
    $data: !0,
    error,
    code(cxt) {
      let { gen, data, $data, schema, schemaCode, it } = cxt, u = it.opts.unicodeRegExp ? "u" : "";
      if ($data) {
        let { regExp } = it.opts.code, regExpCode = regExp.code === "new RegExp" ? codegen_1._`new RegExp` : util_1.useFunc(gen, regExp), valid = gen.let("valid");
        gen.try(() => gen.assign(valid, codegen_1._`${regExpCode}(${schemaCode}, ${u}).test(${data})`), () => gen.assign(valid, !1)), cxt.fail$data(codegen_1._`!${valid}`);
      } else {
        let regExp = code_1.usePattern(cxt, schema);
        cxt.fail$data(codegen_1._`!${regExp}.test(${data})`);
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/limitProperties.js
var require_limitProperties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), error = {
    message({ keyword, schemaCode }) {
      return codegen_1.str`must NOT have ${keyword === "maxProperties" ? "more" : "fewer"} than ${schemaCode} properties`;
    },
    params: ({ schemaCode }) => codegen_1._`{limit: ${schemaCode}}`
  }, def = {
    keyword: ["maxProperties", "minProperties"],
    type: "object",
    schemaType: "number",
    $data: !0,
    error,
    code(cxt) {
      let { keyword, data, schemaCode } = cxt, op = keyword === "maxProperties" ? codegen_1.operators.GT : codegen_1.operators.LT;
      cxt.fail$data(codegen_1._`Object.keys(${data}).length ${op} ${schemaCode}`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/required.js
var require_required = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var code_1 = require_code2(), codegen_1 = require_codegen(), util_1 = require_util(), error = {
    message: ({ params: { missingProperty } }) => codegen_1.str`must have required property '${missingProperty}'`,
    params: ({ params: { missingProperty } }) => codegen_1._`{missingProperty: ${missingProperty}}`
  }, def = {
    keyword: "required",
    type: "object",
    schemaType: "array",
    $data: !0,
    error,
    code(cxt) {
      let { gen, schema, schemaCode, data, $data, it } = cxt, { opts } = it;
      if (!$data && schema.length === 0)
        return;
      let useLoop = schema.length >= opts.loopRequired;
      if (it.allErrors)
        allErrorsMode();
      else
        exitOnErrorMode();
      if (opts.strictRequired) {
        let props = cxt.parentSchema.properties, { definedProperties } = cxt.it;
        for (let requiredKey of schema)
          if ((props === null || props === void 0 ? void 0 : props[requiredKey]) === void 0 && !definedProperties.has(requiredKey)) {
            let schemaPath = it.schemaEnv.baseId + it.errSchemaPath, msg = `required property "${requiredKey}" is not defined at "${schemaPath}" (strictRequired)`;
            util_1.checkStrictMode(it, msg, it.opts.strictRequired);
          }
      }
      function allErrorsMode() {
        if (useLoop || $data)
          cxt.block$data(codegen_1.nil, loopAllRequired);
        else
          for (let prop of schema)
            code_1.checkReportMissingProp(cxt, prop);
      }
      function exitOnErrorMode() {
        let missing = gen.let("missing");
        if (useLoop || $data) {
          let valid = gen.let("valid", !0);
          cxt.block$data(valid, () => loopUntilMissing(missing, valid)), cxt.ok(valid);
        } else
          gen.if(code_1.checkMissingProp(cxt, schema, missing)), code_1.reportMissingProp(cxt, missing), gen.else();
      }
      function loopAllRequired() {
        gen.forOf("prop", schemaCode, (prop) => {
          cxt.setParams({ missingProperty: prop }), gen.if(code_1.noPropertyInData(gen, data, prop, opts.ownProperties), () => cxt.error());
        });
      }
      function loopUntilMissing(missing, valid) {
        cxt.setParams({ missingProperty: missing }), gen.forOf(missing, schemaCode, () => {
          gen.assign(valid, code_1.propertyInData(gen, data, missing, opts.ownProperties)), gen.if(codegen_1.not(valid), () => {
            cxt.error(), gen.break();
          });
        }, codegen_1.nil);
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/limitItems.js
var require_limitItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), error = {
    message({ keyword, schemaCode }) {
      return codegen_1.str`must NOT have ${keyword === "maxItems" ? "more" : "fewer"} than ${schemaCode} items`;
    },
    params: ({ schemaCode }) => codegen_1._`{limit: ${schemaCode}}`
  }, def = {
    keyword: ["maxItems", "minItems"],
    type: "array",
    schemaType: "number",
    $data: !0,
    error,
    code(cxt) {
      let { keyword, data, schemaCode } = cxt, op = keyword === "maxItems" ? codegen_1.operators.GT : codegen_1.operators.LT;
      cxt.fail$data(codegen_1._`${data}.length ${op} ${schemaCode}`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/runtime/equal.js
var require_equal = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var equal = require_fast_deep_equal();
  equal.code = 'require("ajv/dist/runtime/equal").default';
  exports.default = equal;
});

// node_modules/ajv/dist/vocabularies/validation/uniqueItems.js
var require_uniqueItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var dataType_1 = require_dataType(), codegen_1 = require_codegen(), util_1 = require_util(), equal_1 = require_equal(), error = {
    message: ({ params: { i, j } }) => codegen_1.str`must NOT have duplicate items (items ## ${j} and ${i} are identical)`,
    params: ({ params: { i, j } }) => codegen_1._`{i: ${i}, j: ${j}}`
  }, def = {
    keyword: "uniqueItems",
    type: "array",
    schemaType: "boolean",
    $data: !0,
    error,
    code(cxt) {
      let { gen, data, $data, schema, parentSchema, schemaCode, it } = cxt;
      if (!$data && !schema)
        return;
      let valid = gen.let("valid"), itemTypes = parentSchema.items ? dataType_1.getSchemaTypes(parentSchema.items) : [];
      cxt.block$data(valid, validateUniqueItems, codegen_1._`${schemaCode} === false`), cxt.ok(valid);
      function validateUniqueItems() {
        let i = gen.let("i", codegen_1._`${data}.length`), j = gen.let("j");
        cxt.setParams({ i, j }), gen.assign(valid, !0), gen.if(codegen_1._`${i} > 1`, () => (canOptimize() ? loopN : loopN2)(i, j));
      }
      function canOptimize() {
        return itemTypes.length > 0 && !itemTypes.some((t) => t === "object" || t === "array");
      }
      function loopN(i, j) {
        let item = gen.name("item"), wrongType = dataType_1.checkDataTypes(itemTypes, item, it.opts.strictNumbers, dataType_1.DataType.Wrong), indices = gen.const("indices", codegen_1._`{}`);
        gen.for(codegen_1._`;${i}--;`, () => {
          if (gen.let(item, codegen_1._`${data}[${i}]`), gen.if(wrongType, codegen_1._`continue`), itemTypes.length > 1)
            gen.if(codegen_1._`typeof ${item} == "string"`, codegen_1._`${item} += "_"`);
          gen.if(codegen_1._`typeof ${indices}[${item}] == "number"`, () => {
            gen.assign(j, codegen_1._`${indices}[${item}]`), cxt.error(), gen.assign(valid, !1).break();
          }).code(codegen_1._`${indices}[${item}] = ${i}`);
        });
      }
      function loopN2(i, j) {
        let eql = util_1.useFunc(gen, equal_1.default), outer = gen.name("outer");
        gen.label(outer).for(codegen_1._`;${i}--;`, () => gen.for(codegen_1._`${j} = ${i}; ${j}--;`, () => gen.if(codegen_1._`${eql}(${data}[${i}], ${data}[${j}])`, () => {
          cxt.error(), gen.assign(valid, !1).break(outer);
        })));
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/const.js
var require_const = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), util_1 = require_util(), equal_1 = require_equal(), error = {
    message: "must be equal to constant",
    params: ({ schemaCode }) => codegen_1._`{allowedValue: ${schemaCode}}`
  }, def = {
    keyword: "const",
    $data: !0,
    error,
    code(cxt) {
      let { gen, data, $data, schemaCode, schema } = cxt;
      if ($data || schema && typeof schema == "object")
        cxt.fail$data(codegen_1._`!${util_1.useFunc(gen, equal_1.default)}(${data}, ${schemaCode})`);
      else
        cxt.fail(codegen_1._`${schema} !== ${data}`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/enum.js
var require_enum = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), util_1 = require_util(), equal_1 = require_equal(), error = {
    message: "must be equal to one of the allowed values",
    params: ({ schemaCode }) => codegen_1._`{allowedValues: ${schemaCode}}`
  }, def = {
    keyword: "enum",
    schemaType: "array",
    $data: !0,
    error,
    code(cxt) {
      let { gen, data, $data, schema, schemaCode, it } = cxt;
      if (!$data && schema.length === 0)
        throw Error("enum must have non-empty array");
      let useLoop = schema.length >= it.opts.loopEnum, eql, getEql = () => eql !== null && eql !== void 0 ? eql : eql = util_1.useFunc(gen, equal_1.default), valid;
      if (useLoop || $data)
        valid = gen.let("valid"), cxt.block$data(valid, loopEnum);
      else {
        if (!Array.isArray(schema))
          throw Error("ajv implementation error");
        let vSchema = gen.const("vSchema", schemaCode);
        valid = codegen_1.or(...schema.map((_x, i) => equalCode(vSchema, i)));
      }
      cxt.pass(valid);
      function loopEnum() {
        gen.assign(valid, !1), gen.forOf("v", schemaCode, (v) => gen.if(codegen_1._`${getEql()}(${data}, ${v})`, () => gen.assign(valid, !0).break()));
      }
      function equalCode(vSchema, i) {
        let sch = schema[i];
        return typeof sch === "object" && sch !== null ? codegen_1._`${getEql()}(${data}, ${vSchema}[${i}])` : codegen_1._`${data} === ${sch}`;
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/index.js
var require_validation = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var limitNumber_1 = require_limitNumber(), multipleOf_1 = require_multipleOf(), limitLength_1 = require_limitLength(), pattern_1 = require_pattern(), limitProperties_1 = require_limitProperties(), required_1 = require_required(), limitItems_1 = require_limitItems(), uniqueItems_1 = require_uniqueItems(), const_1 = require_const(), enum_1 = require_enum(), validation = [
    limitNumber_1.default,
    multipleOf_1.default,
    limitLength_1.default,
    pattern_1.default,
    limitProperties_1.default,
    required_1.default,
    limitItems_1.default,
    uniqueItems_1.default,
    { keyword: "type", schemaType: ["string", "array"] },
    { keyword: "nullable", schemaType: "boolean" },
    const_1.default,
    enum_1.default
  ];
  exports.default = validation;
});

// node_modules/ajv/dist/vocabularies/applicator/additionalItems.js
var require_additionalItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.validateAdditionalItems = void 0;
  var codegen_1 = require_codegen(), util_1 = require_util(), error = {
    message: ({ params: { len } }) => codegen_1.str`must NOT have more than ${len} items`,
    params: ({ params: { len } }) => codegen_1._`{limit: ${len}}`
  }, def = {
    keyword: "additionalItems",
    type: "array",
    schemaType: ["boolean", "object"],
    before: "uniqueItems",
    error,
    code(cxt) {
      let { parentSchema, it } = cxt, { items } = parentSchema;
      if (!Array.isArray(items)) {
        util_1.checkStrictMode(it, '"additionalItems" is ignored when "items" is not an array of schemas');
        return;
      }
      validateAdditionalItems(cxt, items);
    }
  };
  function validateAdditionalItems(cxt, items) {
    let { gen, schema, data, keyword, it } = cxt;
    it.items = !0;
    let len = gen.const("len", codegen_1._`${data}.length`);
    if (schema === !1)
      cxt.setParams({ len: items.length }), cxt.pass(codegen_1._`${len} <= ${items.length}`);
    else if (typeof schema == "object" && !util_1.alwaysValidSchema(it, schema)) {
      let valid = gen.var("valid", codegen_1._`${len} <= ${items.length}`);
      gen.if(codegen_1.not(valid), () => validateItems(valid)), cxt.ok(valid);
    }
    function validateItems(valid) {
      gen.forRange("i", items.length, len, (i) => {
        if (cxt.subschema({ keyword, dataProp: i, dataPropType: util_1.Type.Num }, valid), !it.allErrors)
          gen.if(codegen_1.not(valid), () => gen.break());
      });
    }
  }
  exports.validateAdditionalItems = validateAdditionalItems;
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/items.js
var require_items = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.validateTuple = void 0;
  var codegen_1 = require_codegen(), util_1 = require_util(), code_1 = require_code2(), def = {
    keyword: "items",
    type: "array",
    schemaType: ["object", "array", "boolean"],
    before: "uniqueItems",
    code(cxt) {
      let { schema, it } = cxt;
      if (Array.isArray(schema))
        return validateTuple(cxt, "additionalItems", schema);
      if (it.items = !0, util_1.alwaysValidSchema(it, schema))
        return;
      cxt.ok(code_1.validateArray(cxt));
    }
  };
  function validateTuple(cxt, extraItems, schArr = cxt.schema) {
    let { gen, parentSchema, data, keyword, it } = cxt;
    if (checkStrictTuple(parentSchema), it.opts.unevaluated && schArr.length && it.items !== !0)
      it.items = util_1.mergeEvaluated.items(gen, schArr.length, it.items);
    let valid = gen.name("valid"), len = gen.const("len", codegen_1._`${data}.length`);
    schArr.forEach((sch, i) => {
      if (util_1.alwaysValidSchema(it, sch))
        return;
      gen.if(codegen_1._`${len} > ${i}`, () => cxt.subschema({
        keyword,
        schemaProp: i,
        dataProp: i
      }, valid)), cxt.ok(valid);
    });
    function checkStrictTuple(sch) {
      let { opts, errSchemaPath } = it, l = schArr.length, fullTuple = l === sch.minItems && (l === sch.maxItems || sch[extraItems] === !1);
      if (opts.strictTuples && !fullTuple) {
        let msg = `"${keyword}" is ${l}-tuple, but minItems or maxItems/${extraItems} are not specified or different at path "${errSchemaPath}"`;
        util_1.checkStrictMode(it, msg, opts.strictTuples);
      }
    }
  }
  exports.validateTuple = validateTuple;
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/prefixItems.js
var require_prefixItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var items_1 = require_items(), def = {
    keyword: "prefixItems",
    type: "array",
    schemaType: ["array"],
    before: "uniqueItems",
    code: (cxt) => items_1.validateTuple(cxt, "items")
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/items2020.js
var require_items2020 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), util_1 = require_util(), code_1 = require_code2(), additionalItems_1 = require_additionalItems(), error = {
    message: ({ params: { len } }) => codegen_1.str`must NOT have more than ${len} items`,
    params: ({ params: { len } }) => codegen_1._`{limit: ${len}}`
  }, def = {
    keyword: "items",
    type: "array",
    schemaType: ["object", "boolean"],
    before: "uniqueItems",
    error,
    code(cxt) {
      let { schema, parentSchema, it } = cxt, { prefixItems } = parentSchema;
      if (it.items = !0, util_1.alwaysValidSchema(it, schema))
        return;
      if (prefixItems)
        additionalItems_1.validateAdditionalItems(cxt, prefixItems);
      else
        cxt.ok(code_1.validateArray(cxt));
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/contains.js
var require_contains = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), util_1 = require_util(), error = {
    message: ({ params: { min, max } }) => max === void 0 ? codegen_1.str`must contain at least ${min} valid item(s)` : codegen_1.str`must contain at least ${min} and no more than ${max} valid item(s)`,
    params: ({ params: { min, max } }) => max === void 0 ? codegen_1._`{minContains: ${min}}` : codegen_1._`{minContains: ${min}, maxContains: ${max}}`
  }, def = {
    keyword: "contains",
    type: "array",
    schemaType: ["object", "boolean"],
    before: "uniqueItems",
    trackErrors: !0,
    error,
    code(cxt) {
      let { gen, schema, parentSchema, data, it } = cxt, min, max, { minContains, maxContains } = parentSchema;
      if (it.opts.next)
        min = minContains === void 0 ? 1 : minContains, max = maxContains;
      else
        min = 1;
      let len = gen.const("len", codegen_1._`${data}.length`);
      if (cxt.setParams({ min, max }), max === void 0 && min === 0) {
        util_1.checkStrictMode(it, '"minContains" == 0 without "maxContains": "contains" keyword ignored');
        return;
      }
      if (max !== void 0 && min > max) {
        util_1.checkStrictMode(it, '"minContains" > "maxContains" is always invalid'), cxt.fail();
        return;
      }
      if (util_1.alwaysValidSchema(it, schema)) {
        let cond = codegen_1._`${len} >= ${min}`;
        if (max !== void 0)
          cond = codegen_1._`${cond} && ${len} <= ${max}`;
        cxt.pass(cond);
        return;
      }
      it.items = !0;
      let valid = gen.name("valid");
      if (max === void 0 && min === 1)
        validateItems(valid, () => gen.if(valid, () => gen.break()));
      else if (min === 0) {
        if (gen.let(valid, !0), max !== void 0)
          gen.if(codegen_1._`${data}.length > 0`, validateItemsWithCount);
      } else
        gen.let(valid, !1), validateItemsWithCount();
      cxt.result(valid, () => cxt.reset());
      function validateItemsWithCount() {
        let schValid = gen.name("_valid"), count = gen.let("count", 0);
        validateItems(schValid, () => gen.if(schValid, () => checkLimits(count)));
      }
      function validateItems(_valid, block) {
        gen.forRange("i", 0, len, (i) => {
          cxt.subschema({
            keyword: "contains",
            dataProp: i,
            dataPropType: util_1.Type.Num,
            compositeRule: !0
          }, _valid), block();
        });
      }
      function checkLimits(count) {
        if (gen.code(codegen_1._`${count}++`), max === void 0)
          gen.if(codegen_1._`${count} >= ${min}`, () => gen.assign(valid, !0).break());
        else if (gen.if(codegen_1._`${count} > ${max}`, () => gen.assign(valid, !1).break()), min === 1)
          gen.assign(valid, !0);
        else
          gen.if(codegen_1._`${count} >= ${min}`, () => gen.assign(valid, !0));
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/dependencies.js
var require_dependencies = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.validateSchemaDeps = exports.validatePropertyDeps = exports.error = void 0;
  var codegen_1 = require_codegen(), util_1 = require_util(), code_1 = require_code2();
  exports.error = {
    message: ({ params: { property, depsCount, deps } }) => codegen_1.str`must have ${depsCount === 1 ? "property" : "properties"} ${deps} when property ${property} is present`,
    params: ({ params: { property, depsCount, deps, missingProperty } }) => codegen_1._`{property: ${property},
    missingProperty: ${missingProperty},
    depsCount: ${depsCount},
    deps: ${deps}}`
  };
  var def = {
    keyword: "dependencies",
    type: "object",
    schemaType: "object",
    error: exports.error,
    code(cxt) {
      let [propDeps, schDeps] = splitDependencies(cxt);
      validatePropertyDeps(cxt, propDeps), validateSchemaDeps(cxt, schDeps);
    }
  };
  function splitDependencies({ schema }) {
    let propertyDeps = {}, schemaDeps = {};
    for (let key in schema) {
      if (key === "__proto__")
        continue;
      let deps = Array.isArray(schema[key]) ? propertyDeps : schemaDeps;
      deps[key] = schema[key];
    }
    return [propertyDeps, schemaDeps];
  }
  function validatePropertyDeps(cxt, propertyDeps = cxt.schema) {
    let { gen, data, it } = cxt;
    if (Object.keys(propertyDeps).length === 0)
      return;
    let missing = gen.let("missing");
    for (let prop in propertyDeps) {
      let deps = propertyDeps[prop];
      if (deps.length === 0)
        continue;
      let hasProperty = code_1.propertyInData(gen, data, prop, it.opts.ownProperties);
      if (cxt.setParams({
        property: prop,
        depsCount: deps.length,
        deps: deps.join(", ")
      }), it.allErrors)
        gen.if(hasProperty, () => {
          for (let depProp of deps)
            code_1.checkReportMissingProp(cxt, depProp);
        });
      else
        gen.if(codegen_1._`${hasProperty} && (${code_1.checkMissingProp(cxt, deps, missing)})`), code_1.reportMissingProp(cxt, missing), gen.else();
    }
  }
  exports.validatePropertyDeps = validatePropertyDeps;
  function validateSchemaDeps(cxt, schemaDeps = cxt.schema) {
    let { gen, data, keyword, it } = cxt, valid = gen.name("valid");
    for (let prop in schemaDeps) {
      if (util_1.alwaysValidSchema(it, schemaDeps[prop]))
        continue;
      gen.if(code_1.propertyInData(gen, data, prop, it.opts.ownProperties), () => {
        let schCxt = cxt.subschema({ keyword, schemaProp: prop }, valid);
        cxt.mergeValidEvaluated(schCxt, valid);
      }, () => gen.var(valid, !0)), cxt.ok(valid);
    }
  }
  exports.validateSchemaDeps = validateSchemaDeps;
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/propertyNames.js
var require_propertyNames = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), util_1 = require_util(), error = {
    message: "property name must be valid",
    params: ({ params }) => codegen_1._`{propertyName: ${params.propertyName}}`
  }, def = {
    keyword: "propertyNames",
    type: "object",
    schemaType: ["object", "boolean"],
    error,
    code(cxt) {
      let { gen, schema, data, it } = cxt;
      if (util_1.alwaysValidSchema(it, schema))
        return;
      let valid = gen.name("valid");
      gen.forIn("key", data, (key) => {
        cxt.setParams({ propertyName: key }), cxt.subschema({
          keyword: "propertyNames",
          data: key,
          dataTypes: ["string"],
          propertyName: key,
          compositeRule: !0
        }, valid), gen.if(codegen_1.not(valid), () => {
          if (cxt.error(!0), !it.allErrors)
            gen.break();
        });
      }), cxt.ok(valid);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/additionalProperties.js
var require_additionalProperties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var code_1 = require_code2(), codegen_1 = require_codegen(), names_1 = require_names(), util_1 = require_util(), error = {
    message: "must NOT have additional properties",
    params: ({ params }) => codegen_1._`{additionalProperty: ${params.additionalProperty}}`
  }, def = {
    keyword: "additionalProperties",
    type: ["object"],
    schemaType: ["boolean", "object"],
    allowUndefined: !0,
    trackErrors: !0,
    error,
    code(cxt) {
      let { gen, schema, parentSchema, data, errsCount, it } = cxt;
      if (!errsCount)
        throw Error("ajv implementation error");
      let { allErrors, opts } = it;
      if (it.props = !0, opts.removeAdditional !== "all" && util_1.alwaysValidSchema(it, schema))
        return;
      let props = code_1.allSchemaProperties(parentSchema.properties), patProps = code_1.allSchemaProperties(parentSchema.patternProperties);
      checkAdditionalProperties(), cxt.ok(codegen_1._`${errsCount} === ${names_1.default.errors}`);
      function checkAdditionalProperties() {
        gen.forIn("key", data, (key) => {
          if (!props.length && !patProps.length)
            additionalPropertyCode(key);
          else
            gen.if(isAdditional(key), () => additionalPropertyCode(key));
        });
      }
      function isAdditional(key) {
        let definedProp;
        if (props.length > 8) {
          let propsSchema = util_1.schemaRefOrVal(it, parentSchema.properties, "properties");
          definedProp = code_1.isOwnProperty(gen, propsSchema, key);
        } else if (props.length)
          definedProp = codegen_1.or(...props.map((p) => codegen_1._`${key} === ${p}`));
        else
          definedProp = codegen_1.nil;
        if (patProps.length)
          definedProp = codegen_1.or(definedProp, ...patProps.map((p) => codegen_1._`${code_1.usePattern(cxt, p)}.test(${key})`));
        return codegen_1.not(definedProp);
      }
      function deleteAdditional(key) {
        gen.code(codegen_1._`delete ${data}[${key}]`);
      }
      function additionalPropertyCode(key) {
        if (opts.removeAdditional === "all" || opts.removeAdditional && schema === !1) {
          deleteAdditional(key);
          return;
        }
        if (schema === !1) {
          if (cxt.setParams({ additionalProperty: key }), cxt.error(), !allErrors)
            gen.break();
          return;
        }
        if (typeof schema == "object" && !util_1.alwaysValidSchema(it, schema)) {
          let valid = gen.name("valid");
          if (opts.removeAdditional === "failing")
            applyAdditionalSchema(key, valid, !1), gen.if(codegen_1.not(valid), () => {
              cxt.reset(), deleteAdditional(key);
            });
          else if (applyAdditionalSchema(key, valid), !allErrors)
            gen.if(codegen_1.not(valid), () => gen.break());
        }
      }
      function applyAdditionalSchema(key, valid, errors) {
        let subschema = {
          keyword: "additionalProperties",
          dataProp: key,
          dataPropType: util_1.Type.Str
        };
        if (errors === !1)
          Object.assign(subschema, {
            compositeRule: !0,
            createErrors: !1,
            allErrors: !1
          });
        cxt.subschema(subschema, valid);
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/properties.js
var require_properties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var validate_1 = require_validate(), code_1 = require_code2(), util_1 = require_util(), additionalProperties_1 = require_additionalProperties(), def = {
    keyword: "properties",
    type: "object",
    schemaType: "object",
    code(cxt) {
      let { gen, schema, parentSchema, data, it } = cxt;
      if (it.opts.removeAdditional === "all" && parentSchema.additionalProperties === void 0)
        additionalProperties_1.default.code(new validate_1.KeywordCxt(it, additionalProperties_1.default, "additionalProperties"));
      let allProps = code_1.allSchemaProperties(schema);
      for (let prop of allProps)
        it.definedProperties.add(prop);
      if (it.opts.unevaluated && allProps.length && it.props !== !0)
        it.props = util_1.mergeEvaluated.props(gen, util_1.toHash(allProps), it.props);
      let properties = allProps.filter((p) => !util_1.alwaysValidSchema(it, schema[p]));
      if (properties.length === 0)
        return;
      let valid = gen.name("valid");
      for (let prop of properties) {
        if (hasDefault(prop))
          applyPropertySchema(prop);
        else {
          if (gen.if(code_1.propertyInData(gen, data, prop, it.opts.ownProperties)), applyPropertySchema(prop), !it.allErrors)
            gen.else().var(valid, !0);
          gen.endIf();
        }
        cxt.it.definedProperties.add(prop), cxt.ok(valid);
      }
      function hasDefault(prop) {
        return it.opts.useDefaults && !it.compositeRule && schema[prop].default !== void 0;
      }
      function applyPropertySchema(prop) {
        cxt.subschema({
          keyword: "properties",
          schemaProp: prop,
          dataProp: prop
        }, valid);
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/patternProperties.js
var require_patternProperties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var code_1 = require_code2(), codegen_1 = require_codegen(), util_1 = require_util(), util_2 = require_util(), def = {
    keyword: "patternProperties",
    type: "object",
    schemaType: "object",
    code(cxt) {
      let { gen, schema, data, parentSchema, it } = cxt, { opts } = it, patterns = code_1.allSchemaProperties(schema), alwaysValidPatterns = patterns.filter((p) => util_1.alwaysValidSchema(it, schema[p]));
      if (patterns.length === 0 || alwaysValidPatterns.length === patterns.length && (!it.opts.unevaluated || it.props === !0))
        return;
      let checkProperties = opts.strictSchema && !opts.allowMatchingProperties && parentSchema.properties, valid = gen.name("valid");
      if (it.props !== !0 && !(it.props instanceof codegen_1.Name))
        it.props = util_2.evaluatedPropsToName(gen, it.props);
      let { props } = it;
      validatePatternProperties();
      function validatePatternProperties() {
        for (let pat of patterns) {
          if (checkProperties)
            checkMatchingProperties(pat);
          if (it.allErrors)
            validateProperties(pat);
          else
            gen.var(valid, !0), validateProperties(pat), gen.if(valid);
        }
      }
      function checkMatchingProperties(pat) {
        for (let prop in checkProperties)
          if (new RegExp(pat).test(prop))
            util_1.checkStrictMode(it, `property ${prop} matches pattern ${pat} (use allowMatchingProperties)`);
      }
      function validateProperties(pat) {
        gen.forIn("key", data, (key) => {
          gen.if(codegen_1._`${code_1.usePattern(cxt, pat)}.test(${key})`, () => {
            let alwaysValid = alwaysValidPatterns.includes(pat);
            if (!alwaysValid)
              cxt.subschema({
                keyword: "patternProperties",
                schemaProp: pat,
                dataProp: key,
                dataPropType: util_2.Type.Str
              }, valid);
            if (it.opts.unevaluated && props !== !0)
              gen.assign(codegen_1._`${props}[${key}]`, !0);
            else if (!alwaysValid && !it.allErrors)
              gen.if(codegen_1.not(valid), () => gen.break());
          });
        });
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/not.js
var require_not = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var util_1 = require_util(), def = {
    keyword: "not",
    schemaType: ["object", "boolean"],
    trackErrors: !0,
    code(cxt) {
      let { gen, schema, it } = cxt;
      if (util_1.alwaysValidSchema(it, schema)) {
        cxt.fail();
        return;
      }
      let valid = gen.name("valid");
      cxt.subschema({
        keyword: "not",
        compositeRule: !0,
        createErrors: !1,
        allErrors: !1
      }, valid), cxt.failResult(valid, () => cxt.reset(), () => cxt.error());
    },
    error: { message: "must NOT be valid" }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/anyOf.js
var require_anyOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var code_1 = require_code2(), def = {
    keyword: "anyOf",
    schemaType: "array",
    trackErrors: !0,
    code: code_1.validateUnion,
    error: { message: "must match a schema in anyOf" }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/oneOf.js
var require_oneOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), util_1 = require_util(), error = {
    message: "must match exactly one schema in oneOf",
    params: ({ params }) => codegen_1._`{passingSchemas: ${params.passing}}`
  }, def = {
    keyword: "oneOf",
    schemaType: "array",
    trackErrors: !0,
    error,
    code(cxt) {
      let { gen, schema, parentSchema, it } = cxt;
      if (!Array.isArray(schema))
        throw Error("ajv implementation error");
      if (it.opts.discriminator && parentSchema.discriminator)
        return;
      let schArr = schema, valid = gen.let("valid", !1), passing = gen.let("passing", null), schValid = gen.name("_valid");
      cxt.setParams({ passing }), gen.block(validateOneOf), cxt.result(valid, () => cxt.reset(), () => cxt.error(!0));
      function validateOneOf() {
        schArr.forEach((sch, i) => {
          let schCxt;
          if (util_1.alwaysValidSchema(it, sch))
            gen.var(schValid, !0);
          else
            schCxt = cxt.subschema({
              keyword: "oneOf",
              schemaProp: i,
              compositeRule: !0
            }, schValid);
          if (i > 0)
            gen.if(codegen_1._`${schValid} && ${valid}`).assign(valid, !1).assign(passing, codegen_1._`[${passing}, ${i}]`).else();
          gen.if(schValid, () => {
            if (gen.assign(valid, !0), gen.assign(passing, i), schCxt)
              cxt.mergeEvaluated(schCxt, codegen_1.Name);
          });
        });
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/allOf.js
var require_allOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var util_1 = require_util(), def = {
    keyword: "allOf",
    schemaType: "array",
    code(cxt) {
      let { gen, schema, it } = cxt;
      if (!Array.isArray(schema))
        throw Error("ajv implementation error");
      let valid = gen.name("valid");
      schema.forEach((sch, i) => {
        if (util_1.alwaysValidSchema(it, sch))
          return;
        let schCxt = cxt.subschema({ keyword: "allOf", schemaProp: i }, valid);
        cxt.ok(valid), cxt.mergeEvaluated(schCxt);
      });
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/if.js
var require_if = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), util_1 = require_util(), error = {
    message: ({ params }) => codegen_1.str`must match "${params.ifClause}" schema`,
    params: ({ params }) => codegen_1._`{failingKeyword: ${params.ifClause}}`
  }, def = {
    keyword: "if",
    schemaType: ["object", "boolean"],
    trackErrors: !0,
    error,
    code(cxt) {
      let { gen, parentSchema, it } = cxt;
      if (parentSchema.then === void 0 && parentSchema.else === void 0)
        util_1.checkStrictMode(it, '"if" without "then" and "else" is ignored');
      let hasThen = hasSchema(it, "then"), hasElse = hasSchema(it, "else");
      if (!hasThen && !hasElse)
        return;
      let valid = gen.let("valid", !0), schValid = gen.name("_valid");
      if (validateIf(), cxt.reset(), hasThen && hasElse) {
        let ifClause = gen.let("ifClause");
        cxt.setParams({ ifClause }), gen.if(schValid, validateClause("then", ifClause), validateClause("else", ifClause));
      } else if (hasThen)
        gen.if(schValid, validateClause("then"));
      else
        gen.if(codegen_1.not(schValid), validateClause("else"));
      cxt.pass(valid, () => cxt.error(!0));
      function validateIf() {
        let schCxt = cxt.subschema({
          keyword: "if",
          compositeRule: !0,
          createErrors: !1,
          allErrors: !1
        }, schValid);
        cxt.mergeEvaluated(schCxt);
      }
      function validateClause(keyword, ifClause) {
        return () => {
          let schCxt = cxt.subschema({ keyword }, schValid);
          if (gen.assign(valid, schValid), cxt.mergeValidEvaluated(schCxt, valid), ifClause)
            gen.assign(ifClause, codegen_1._`${keyword}`);
          else
            cxt.setParams({ ifClause: keyword });
        };
      }
    }
  };
  function hasSchema(it, keyword) {
    let schema = it.schema[keyword];
    return schema !== void 0 && !util_1.alwaysValidSchema(it, schema);
  }
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/thenElse.js
var require_thenElse = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var util_1 = require_util(), def = {
    keyword: ["then", "else"],
    schemaType: ["object", "boolean"],
    code({ keyword, parentSchema, it }) {
      if (parentSchema.if === void 0)
        util_1.checkStrictMode(it, `"${keyword}" without "if" is ignored`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/index.js
var require_applicator = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var additionalItems_1 = require_additionalItems(), prefixItems_1 = require_prefixItems(), items_1 = require_items(), items2020_1 = require_items2020(), contains_1 = require_contains(), dependencies_1 = require_dependencies(), propertyNames_1 = require_propertyNames(), additionalProperties_1 = require_additionalProperties(), properties_1 = require_properties(), patternProperties_1 = require_patternProperties(), not_1 = require_not(), anyOf_1 = require_anyOf(), oneOf_1 = require_oneOf(), allOf_1 = require_allOf(), if_1 = require_if(), thenElse_1 = require_thenElse();
  function getApplicator(draft2020 = !1) {
    let applicator = [
      not_1.default,
      anyOf_1.default,
      oneOf_1.default,
      allOf_1.default,
      if_1.default,
      thenElse_1.default,
      propertyNames_1.default,
      additionalProperties_1.default,
      dependencies_1.default,
      properties_1.default,
      patternProperties_1.default
    ];
    if (draft2020)
      applicator.push(prefixItems_1.default, items2020_1.default);
    else
      applicator.push(additionalItems_1.default, items_1.default);
    return applicator.push(contains_1.default), applicator;
  }
  exports.default = getApplicator;
});

// node_modules/ajv/dist/vocabularies/format/format.js
var require_format = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), error = {
    message: ({ schemaCode }) => codegen_1.str`must match format "${schemaCode}"`,
    params: ({ schemaCode }) => codegen_1._`{format: ${schemaCode}}`
  }, def = {
    keyword: "format",
    type: ["number", "string"],
    schemaType: "string",
    $data: !0,
    error,
    code(cxt, ruleType) {
      let { gen, data, $data, schema, schemaCode, it } = cxt, { opts, errSchemaPath, schemaEnv, self } = it;
      if (!opts.validateFormats)
        return;
      if ($data)
        validate$DataFormat();
      else
        validateFormat();
      function validate$DataFormat() {
        let fmts = gen.scopeValue("formats", {
          ref: self.formats,
          code: opts.code.formats
        }), fDef = gen.const("fDef", codegen_1._`${fmts}[${schemaCode}]`), fType = gen.let("fType"), format = gen.let("format");
        gen.if(codegen_1._`typeof ${fDef} == "object" && !(${fDef} instanceof RegExp)`, () => gen.assign(fType, codegen_1._`${fDef}.type || "string"`).assign(format, codegen_1._`${fDef}.validate`), () => gen.assign(fType, codegen_1._`"string"`).assign(format, fDef)), cxt.fail$data(codegen_1.or(unknownFmt(), invalidFmt()));
        function unknownFmt() {
          if (opts.strictSchema === !1)
            return codegen_1.nil;
          return codegen_1._`${schemaCode} && !${format}`;
        }
        function invalidFmt() {
          let callFormat = schemaEnv.$async ? codegen_1._`(${fDef}.async ? await ${format}(${data}) : ${format}(${data}))` : codegen_1._`${format}(${data})`, validData = codegen_1._`(typeof ${format} == "function" ? ${callFormat} : ${format}.test(${data}))`;
          return codegen_1._`${format} && ${format} !== true && ${fType} === ${ruleType} && !${validData}`;
        }
      }
      function validateFormat() {
        let formatDef = self.formats[schema];
        if (!formatDef) {
          unknownFormat();
          return;
        }
        if (formatDef === !0)
          return;
        let [fmtType, format, fmtRef] = getFormat(formatDef);
        if (fmtType === ruleType)
          cxt.pass(validCondition());
        function unknownFormat() {
          if (opts.strictSchema === !1) {
            self.logger.warn(unknownMsg());
            return;
          }
          throw Error(unknownMsg());
          function unknownMsg() {
            return `unknown format "${schema}" ignored in schema at path "${errSchemaPath}"`;
          }
        }
        function getFormat(fmtDef) {
          let code = fmtDef instanceof RegExp ? codegen_1.regexpCode(fmtDef) : opts.code.formats ? codegen_1._`${opts.code.formats}${codegen_1.getProperty(schema)}` : void 0, fmt = gen.scopeValue("formats", { key: schema, ref: fmtDef, code });
          if (typeof fmtDef == "object" && !(fmtDef instanceof RegExp))
            return [fmtDef.type || "string", fmtDef.validate, codegen_1._`${fmt}.validate`];
          return ["string", fmtDef, fmt];
        }
        function validCondition() {
          if (typeof formatDef == "object" && !(formatDef instanceof RegExp) && formatDef.async) {
            if (!schemaEnv.$async)
              throw Error("async format in sync schema");
            return codegen_1._`await ${fmtRef}(${data})`;
          }
          return typeof format == "function" ? codegen_1._`${fmtRef}(${data})` : codegen_1._`${fmtRef}.test(${data})`;
        }
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/format/index.js
var require_format2 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var format_1 = require_format(), format = [format_1.default];
  exports.default = format;
});

// node_modules/ajv/dist/vocabularies/metadata.js
var require_metadata = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.contentVocabulary = exports.metadataVocabulary = void 0;
  exports.metadataVocabulary = [
    "title",
    "description",
    "default",
    "deprecated",
    "readOnly",
    "writeOnly",
    "examples"
  ];
  exports.contentVocabulary = [
    "contentMediaType",
    "contentEncoding",
    "contentSchema"
  ];
});

// node_modules/ajv/dist/vocabularies/draft7.js
var require_draft7 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var core_1 = require_core2(), validation_1 = require_validation(), applicator_1 = require_applicator(), format_1 = require_format2(), metadata_1 = require_metadata(), draft7Vocabularies = [
    core_1.default,
    validation_1.default,
    (0, applicator_1.default)(),
    format_1.default,
    metadata_1.metadataVocabulary,
    metadata_1.contentVocabulary
  ];
  exports.default = draft7Vocabularies;
});

// node_modules/ajv/dist/vocabularies/discriminator/types.js
var require_types = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.DiscrError = void 0;
  var DiscrError;
  (function(DiscrError) {
    DiscrError.Tag = "tag", DiscrError.Mapping = "mapping";
  })(DiscrError || (exports.DiscrError = DiscrError = {}));
});

// node_modules/ajv/dist/vocabularies/discriminator/index.js
var require_discriminator = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var codegen_1 = require_codegen(), types_1 = require_types(), compile_1 = require_compile(), ref_error_1 = require_ref_error(), util_1 = require_util(), error = {
    message: ({ params: { discrError, tagName } }) => discrError === types_1.DiscrError.Tag ? `tag "${tagName}" must be string` : `value of tag "${tagName}" must be in oneOf`,
    params: ({ params: { discrError, tag, tagName } }) => codegen_1._`{error: ${discrError}, tag: ${tagName}, tagValue: ${tag}}`
  }, def = {
    keyword: "discriminator",
    type: "object",
    schemaType: "object",
    error,
    code(cxt) {
      let { gen, data, schema, parentSchema, it } = cxt, { oneOf } = parentSchema;
      if (!it.opts.discriminator)
        throw Error("discriminator: requires discriminator option");
      let tagName = schema.propertyName;
      if (typeof tagName != "string")
        throw Error("discriminator: requires propertyName");
      if (schema.mapping)
        throw Error("discriminator: mapping is not supported");
      if (!oneOf)
        throw Error("discriminator: requires oneOf keyword");
      let valid = gen.let("valid", !1), tag = gen.const("tag", codegen_1._`${data}${codegen_1.getProperty(tagName)}`);
      gen.if(codegen_1._`typeof ${tag} == "string"`, () => validateMapping(), () => cxt.error(!1, { discrError: types_1.DiscrError.Tag, tag, tagName })), cxt.ok(valid);
      function validateMapping() {
        let mapping = getMapping();
        gen.if(!1);
        for (let tagValue in mapping)
          gen.elseIf(codegen_1._`${tag} === ${tagValue}`), gen.assign(valid, applyTagSchema(mapping[tagValue]));
        gen.else(), cxt.error(!1, { discrError: types_1.DiscrError.Mapping, tag, tagName }), gen.endIf();
      }
      function applyTagSchema(schemaProp) {
        let _valid = gen.name("valid"), schCxt = cxt.subschema({ keyword: "oneOf", schemaProp }, _valid);
        return cxt.mergeEvaluated(schCxt, codegen_1.Name), _valid;
      }
      function getMapping() {
        var _a;
        let oneOfMapping = {}, topRequired = hasRequired(parentSchema), tagRequired = !0;
        for (let i = 0;i < oneOf.length; i++) {
          let sch = oneOf[i];
          if ((sch === null || sch === void 0 ? void 0 : sch.$ref) && !util_1.schemaHasRulesButRef(sch, it.self.RULES)) {
            let ref = sch.$ref;
            if (sch = compile_1.resolveRef.call(it.self, it.schemaEnv.root, it.baseId, ref), sch instanceof compile_1.SchemaEnv)
              sch = sch.schema;
            if (sch === void 0)
              throw new ref_error_1.default(it.opts.uriResolver, it.baseId, ref);
          }
          let propSch = (_a = sch === null || sch === void 0 ? void 0 : sch.properties) === null || _a === void 0 ? void 0 : _a[tagName];
          if (typeof propSch != "object")
            throw Error(`discriminator: oneOf subschemas (or referenced schemas) must have "properties/${tagName}"`);
          tagRequired = tagRequired && (topRequired || hasRequired(sch)), addMappings(propSch, i);
        }
        if (!tagRequired)
          throw Error(`discriminator: "${tagName}" must be required`);
        return oneOfMapping;
        function hasRequired({ required }) {
          return Array.isArray(required) && required.includes(tagName);
        }
        function addMappings(sch, i) {
          if (sch.const)
            addMapping(sch.const, i);
          else if (sch.enum)
            for (let tagValue of sch.enum)
              addMapping(tagValue, i);
          else
            throw Error(`discriminator: "properties/${tagName}" must have "const" or "enum"`);
        }
        function addMapping(tagValue, i) {
          if (typeof tagValue != "string" || tagValue in oneOfMapping)
            throw Error(`discriminator: "${tagName}" values must be unique strings`);
          oneOfMapping[tagValue] = i;
        }
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/refs/json-schema-draft-07.json
var require_json_schema_draft_07 = __commonJS(function(exports, module) {
  module.exports = {
    $schema: "http://json-schema.org/draft-07/schema#",
    $id: "http://json-schema.org/draft-07/schema#",
    title: "Core schema meta-schema",
    definitions: {
      schemaArray: {
        type: "array",
        minItems: 1,
        items: { $ref: "#" }
      },
      nonNegativeInteger: {
        type: "integer",
        minimum: 0
      },
      nonNegativeIntegerDefault0: {
        allOf: [{ $ref: "#/definitions/nonNegativeInteger" }, { default: 0 }]
      },
      simpleTypes: {
        enum: ["array", "boolean", "integer", "null", "number", "object", "string"]
      },
      stringArray: {
        type: "array",
        items: { type: "string" },
        uniqueItems: !0,
        default: []
      }
    },
    type: ["object", "boolean"],
    properties: {
      $id: {
        type: "string",
        format: "uri-reference"
      },
      $schema: {
        type: "string",
        format: "uri"
      },
      $ref: {
        type: "string",
        format: "uri-reference"
      },
      $comment: {
        type: "string"
      },
      title: {
        type: "string"
      },
      description: {
        type: "string"
      },
      default: !0,
      readOnly: {
        type: "boolean",
        default: !1
      },
      examples: {
        type: "array",
        items: !0
      },
      multipleOf: {
        type: "number",
        exclusiveMinimum: 0
      },
      maximum: {
        type: "number"
      },
      exclusiveMaximum: {
        type: "number"
      },
      minimum: {
        type: "number"
      },
      exclusiveMinimum: {
        type: "number"
      },
      maxLength: { $ref: "#/definitions/nonNegativeInteger" },
      minLength: { $ref: "#/definitions/nonNegativeIntegerDefault0" },
      pattern: {
        type: "string",
        format: "regex"
      },
      additionalItems: { $ref: "#" },
      items: {
        anyOf: [{ $ref: "#" }, { $ref: "#/definitions/schemaArray" }],
        default: !0
      },
      maxItems: { $ref: "#/definitions/nonNegativeInteger" },
      minItems: { $ref: "#/definitions/nonNegativeIntegerDefault0" },
      uniqueItems: {
        type: "boolean",
        default: !1
      },
      contains: { $ref: "#" },
      maxProperties: { $ref: "#/definitions/nonNegativeInteger" },
      minProperties: { $ref: "#/definitions/nonNegativeIntegerDefault0" },
      required: { $ref: "#/definitions/stringArray" },
      additionalProperties: { $ref: "#" },
      definitions: {
        type: "object",
        additionalProperties: { $ref: "#" },
        default: {}
      },
      properties: {
        type: "object",
        additionalProperties: { $ref: "#" },
        default: {}
      },
      patternProperties: {
        type: "object",
        additionalProperties: { $ref: "#" },
        propertyNames: { format: "regex" },
        default: {}
      },
      dependencies: {
        type: "object",
        additionalProperties: {
          anyOf: [{ $ref: "#" }, { $ref: "#/definitions/stringArray" }]
        }
      },
      propertyNames: { $ref: "#" },
      const: !0,
      enum: {
        type: "array",
        items: !0,
        minItems: 1,
        uniqueItems: !0
      },
      type: {
        anyOf: [
          { $ref: "#/definitions/simpleTypes" },
          {
            type: "array",
            items: { $ref: "#/definitions/simpleTypes" },
            minItems: 1,
            uniqueItems: !0
          }
        ]
      },
      format: { type: "string" },
      contentMediaType: { type: "string" },
      contentEncoding: { type: "string" },
      if: { $ref: "#" },
      then: { $ref: "#" },
      else: { $ref: "#" },
      allOf: { $ref: "#/definitions/schemaArray" },
      anyOf: { $ref: "#/definitions/schemaArray" },
      oneOf: { $ref: "#/definitions/schemaArray" },
      not: { $ref: "#" }
    },
    default: !0
  };
});

// node_modules/ajv/dist/ajv.js
var require_ajv = __commonJS(function(exports, module) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.MissingRefError = exports.ValidationError = exports.CodeGen = exports.Name = exports.nil = exports.stringify = exports.str = exports._ = exports.KeywordCxt = exports.Ajv = void 0;
  var core_1 = require_core(), draft7_1 = require_draft7(), discriminator_1 = require_discriminator(), draft7MetaSchema = require_json_schema_draft_07(), META_SUPPORT_DATA = ["/properties"], META_SCHEMA_ID = "http://json-schema.org/draft-07/schema";

  class Ajv extends core_1.default {
    _addVocabularies() {
      if (super._addVocabularies(), draft7_1.default.forEach((v) => this.addVocabulary(v)), this.opts.discriminator)
        this.addKeyword(discriminator_1.default);
    }
    _addDefaultMetaSchema() {
      if (super._addDefaultMetaSchema(), !this.opts.meta)
        return;
      let metaSchema = this.opts.$data ? this.$dataMetaSchema(draft7MetaSchema, META_SUPPORT_DATA) : draft7MetaSchema;
      this.addMetaSchema(metaSchema, META_SCHEMA_ID, !1), this.refs["http://json-schema.org/schema"] = META_SCHEMA_ID;
    }
    defaultMeta() {
      return this.opts.defaultMeta = super.defaultMeta() || (this.getSchema(META_SCHEMA_ID) ? META_SCHEMA_ID : void 0);
    }
  }
  exports.Ajv = Ajv;
  module.exports = exports = Ajv;
  module.exports.Ajv = Ajv;
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.default = Ajv;
  var validate_1 = require_validate();
  Object.defineProperty(exports, "KeywordCxt", { enumerable: !0, get: function() {
    return validate_1.KeywordCxt;
  } });
  var codegen_1 = require_codegen();
  Object.defineProperty(exports, "_", { enumerable: !0, get: function() {
    return codegen_1._;
  } });
  Object.defineProperty(exports, "str", { enumerable: !0, get: function() {
    return codegen_1.str;
  } });
  Object.defineProperty(exports, "stringify", { enumerable: !0, get: function() {
    return codegen_1.stringify;
  } });
  Object.defineProperty(exports, "nil", { enumerable: !0, get: function() {
    return codegen_1.nil;
  } });
  Object.defineProperty(exports, "Name", { enumerable: !0, get: function() {
    return codegen_1.Name;
  } });
  Object.defineProperty(exports, "CodeGen", { enumerable: !0, get: function() {
    return codegen_1.CodeGen;
  } });
  var validation_error_1 = require_validation_error();
  Object.defineProperty(exports, "ValidationError", { enumerable: !0, get: function() {
    return validation_error_1.default;
  } });
  var ref_error_1 = require_ref_error();
  Object.defineProperty(exports, "MissingRefError", { enumerable: !0, get: function() {
    return ref_error_1.default;
  } });
});

// node_modules/ajv-formats/dist/formats.js
var require_formats = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.formatNames = exports.fastFormats = exports.fullFormats = void 0;
  function fmtDef(validate, compare) {
    return { validate, compare };
  }
  exports.fullFormats = {
    date: fmtDef(date, compareDate),
    time: fmtDef(getTime(!0), compareTime),
    "date-time": fmtDef(getDateTime(!0), compareDateTime),
    "iso-time": fmtDef(getTime(), compareIsoTime),
    "iso-date-time": fmtDef(getDateTime(), compareIsoDateTime),
    duration: /^P(?!$)((\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+S)?)?|(\d+W)?)$/,
    uri,
    "uri-reference": /^(?:[a-z][a-z0-9+\-.]*:)?(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'"()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?(?:\?(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i,
    "uri-template": /^(?:(?:[^\x00-\x20"'<>%\\^`{|}]|%[0-9a-f]{2})|\{[+#./;?&=,!@|]?(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?(?:,(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?)*\})*$/i,
    url: /^(?:https?|ftp):\/\/(?:\S+(?::\S*)?@)?(?:(?!(?:10|127)(?:\.\d{1,3}){3})(?!(?:169\.254|192\.168)(?:\.\d{1,3}){2})(?!172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(?:[1-9]\d?|1\d\d|2[01]\d|22[0-3])(?:\.(?:1?\d{1,2}|2[0-4]\d|25[0-5])){2}(?:\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4]))|(?:(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)(?:\.(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)*(?:\.(?:[a-z\u{00a1}-\u{ffff}]{2,})))(?::\d{2,5})?(?:\/[^\s]*)?$/iu,
    email: /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i,
    hostname: /^(?=.{1,253}\.?$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[-0-9a-z]{0,61}[0-9a-z])?)*\.?$/i,
    ipv4: /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/,
    ipv6: /^((([0-9a-f]{1,4}:){7}([0-9a-f]{1,4}|:))|(([0-9a-f]{1,4}:){6}(:[0-9a-f]{1,4}|((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){5}(((:[0-9a-f]{1,4}){1,2})|:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){4}(((:[0-9a-f]{1,4}){1,3})|((:[0-9a-f]{1,4})?:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){3}(((:[0-9a-f]{1,4}){1,4})|((:[0-9a-f]{1,4}){0,2}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){2}(((:[0-9a-f]{1,4}){1,5})|((:[0-9a-f]{1,4}){0,3}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){1}(((:[0-9a-f]{1,4}){1,6})|((:[0-9a-f]{1,4}){0,4}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(:(((:[0-9a-f]{1,4}){1,7})|((:[0-9a-f]{1,4}){0,5}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:)))$/i,
    regex,
    uuid: /^(?:urn:uuid:)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
    "json-pointer": /^(?:\/(?:[^~/]|~0|~1)*)*$/,
    "json-pointer-uri-fragment": /^#(?:\/(?:[a-z0-9_\-.!$&'()*+,;:=@]|%[0-9a-f]{2}|~0|~1)*)*$/i,
    "relative-json-pointer": /^(?:0|[1-9][0-9]*)(?:#|(?:\/(?:[^~/]|~0|~1)*)*)$/,
    byte,
    int32: { type: "number", validate: validateInt32 },
    int64: { type: "number", validate: validateInt64 },
    float: { type: "number", validate: validateNumber },
    double: { type: "number", validate: validateNumber },
    password: !0,
    binary: !0
  };
  exports.fastFormats = {
    ...exports.fullFormats,
    date: fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d$/, compareDate),
    time: fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareTime),
    "date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\dt(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareDateTime),
    "iso-time": fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoTime),
    "iso-date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d[t\s](?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoDateTime),
    uri: /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/)?[^\s]*$/i,
    "uri-reference": /^(?:(?:[a-z][a-z0-9+\-.]*:)?\/?\/)?(?:[^\\\s#][^\s#]*)?(?:#[^\\\s]*)?$/i,
    email: /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i
  };
  exports.formatNames = Object.keys(exports.fullFormats);
  function isLeapYear(year) {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  }
  var DATE = /^(\d\d\d\d)-(\d\d)-(\d\d)$/, DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  function date(str) {
    let matches = DATE.exec(str);
    if (!matches)
      return !1;
    let year = +matches[1], month = +matches[2], day = +matches[3];
    return month >= 1 && month <= 12 && day >= 1 && day <= (month === 2 && isLeapYear(year) ? 29 : DAYS[month]);
  }
  function compareDate(d1, d2) {
    if (!(d1 && d2))
      return;
    if (d1 > d2)
      return 1;
    if (d1 < d2)
      return -1;
    return 0;
  }
  var TIME = /^(\d\d):(\d\d):(\d\d(?:\.\d+)?)(z|([+-])(\d\d)(?::?(\d\d))?)?$/i;
  function getTime(strictTimeZone) {
    return function(str) {
      let matches = TIME.exec(str);
      if (!matches)
        return !1;
      let hr = +matches[1], min = +matches[2], sec = +matches[3], tz = matches[4], tzSign = matches[5] === "-" ? -1 : 1, tzH = +(matches[6] || 0), tzM = +(matches[7] || 0);
      if (tzH > 23 || tzM > 59 || strictTimeZone && !tz)
        return !1;
      if (hr <= 23 && min <= 59 && sec < 60)
        return !0;
      let utcMin = min - tzM * tzSign, utcHr = hr - tzH * tzSign - (utcMin < 0 ? 1 : 0);
      return (utcHr === 23 || utcHr === -1) && (utcMin === 59 || utcMin === -1) && sec < 61;
    };
  }
  function compareTime(s1, s2) {
    if (!(s1 && s2))
      return;
    let t1 = (/* @__PURE__ */ new Date("2020-01-01T" + s1)).valueOf(), t2 = (/* @__PURE__ */ new Date("2020-01-01T" + s2)).valueOf();
    if (!(t1 && t2))
      return;
    return t1 - t2;
  }
  function compareIsoTime(t1, t2) {
    if (!(t1 && t2))
      return;
    let a1 = TIME.exec(t1), a2 = TIME.exec(t2);
    if (!(a1 && a2))
      return;
    if (t1 = a1[1] + a1[2] + a1[3], t2 = a2[1] + a2[2] + a2[3], t1 > t2)
      return 1;
    if (t1 < t2)
      return -1;
    return 0;
  }
  var DATE_TIME_SEPARATOR = /t|\s/i;
  function getDateTime(strictTimeZone) {
    let time = getTime(strictTimeZone);
    return function(str) {
      let dateTime = str.split(DATE_TIME_SEPARATOR);
      return dateTime.length === 2 && date(dateTime[0]) && time(dateTime[1]);
    };
  }
  function compareDateTime(dt1, dt2) {
    if (!(dt1 && dt2))
      return;
    let d1 = new Date(dt1).valueOf(), d2 = new Date(dt2).valueOf();
    if (!(d1 && d2))
      return;
    return d1 - d2;
  }
  function compareIsoDateTime(dt1, dt2) {
    if (!(dt1 && dt2))
      return;
    let [d1, t1] = dt1.split(DATE_TIME_SEPARATOR), [d2, t2] = dt2.split(DATE_TIME_SEPARATOR), res = compareDate(d1, d2);
    if (res === void 0)
      return;
    return res || compareTime(t1, t2);
  }
  var NOT_URI_FRAGMENT = /\/|:/, URI = /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)(?:\?(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i;
  function uri(str) {
    return NOT_URI_FRAGMENT.test(str) && URI.test(str);
  }
  var BYTE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/gm;
  function byte(str) {
    return BYTE.lastIndex = 0, BYTE.test(str);
  }
  var MIN_INT32 = -2147483648, MAX_INT32 = 2147483647;
  function validateInt32(value) {
    return Number.isInteger(value) && value <= MAX_INT32 && value >= MIN_INT32;
  }
  function validateInt64(value) {
    return Number.isInteger(value);
  }
  function validateNumber() {
    return !0;
  }
  var Z_ANCHOR = /[^\\]\\Z/;
  function regex(str) {
    if (Z_ANCHOR.test(str))
      return !1;
    try {
      return new RegExp(str), !0;
    } catch (e) {
      return !1;
    }
  }
});

// node_modules/ajv-formats/dist/limit.js
var require_limit = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.formatLimitDefinition = void 0;
  var ajv_1 = require_ajv(), codegen_1 = require_codegen(), ops = codegen_1.operators, KWDs = {
    formatMaximum: { okStr: "<=", ok: ops.LTE, fail: ops.GT },
    formatMinimum: { okStr: ">=", ok: ops.GTE, fail: ops.LT },
    formatExclusiveMaximum: { okStr: "<", ok: ops.LT, fail: ops.GTE },
    formatExclusiveMinimum: { okStr: ">", ok: ops.GT, fail: ops.LTE }
  }, error = {
    message: ({ keyword, schemaCode }) => codegen_1.str`should be ${KWDs[keyword].okStr} ${schemaCode}`,
    params: ({ keyword, schemaCode }) => codegen_1._`{comparison: ${KWDs[keyword].okStr}, limit: ${schemaCode}}`
  };
  exports.formatLimitDefinition = {
    keyword: Object.keys(KWDs),
    type: "string",
    schemaType: "string",
    $data: !0,
    error,
    code(cxt) {
      let { gen, data, schemaCode, keyword, it } = cxt, { opts, self } = it;
      if (!opts.validateFormats)
        return;
      let fCxt = new ajv_1.KeywordCxt(it, self.RULES.all.format.definition, "format");
      if (fCxt.$data)
        validate$DataFormat();
      else
        validateFormat();
      function validate$DataFormat() {
        let fmts = gen.scopeValue("formats", {
          ref: self.formats,
          code: opts.code.formats
        }), fmt = gen.const("fmt", codegen_1._`${fmts}[${fCxt.schemaCode}]`);
        cxt.fail$data(codegen_1.or(codegen_1._`typeof ${fmt} != "object"`, codegen_1._`${fmt} instanceof RegExp`, codegen_1._`typeof ${fmt}.compare != "function"`, compareCode(fmt)));
      }
      function validateFormat() {
        let format = fCxt.schema, fmtDef = self.formats[format];
        if (!fmtDef || fmtDef === !0)
          return;
        if (typeof fmtDef != "object" || fmtDef instanceof RegExp || typeof fmtDef.compare != "function")
          throw Error(`"${keyword}": format "${format}" does not define "compare" function`);
        let fmt = gen.scopeValue("formats", {
          key: format,
          ref: fmtDef,
          code: opts.code.formats ? codegen_1._`${opts.code.formats}${codegen_1.getProperty(format)}` : void 0
        });
        cxt.fail$data(compareCode(fmt));
      }
      function compareCode(fmt) {
        return codegen_1._`${fmt}.compare(${data}, ${schemaCode}) ${KWDs[keyword].fail} 0`;
      }
    },
    dependencies: ["format"]
  };
  var formatLimitPlugin = (ajv) => (ajv.addKeyword(exports.formatLimitDefinition), ajv);
  exports.default = formatLimitPlugin;
});

// node_modules/ajv-formats/dist/index.js
var require_dist = __commonJS(function(exports, module) {
  Object.defineProperty(exports, "__esModule", { value: !0 });
  var formats_1 = require_formats(), limit_1 = require_limit(), codegen_1 = require_codegen(), fullName = new codegen_1.Name("fullFormats"), fastName = new codegen_1.Name("fastFormats"), formatsPlugin = (ajv, opts = { keywords: !0 }) => {
    if (Array.isArray(opts))
      return addFormats(ajv, opts, formats_1.fullFormats, fullName), ajv;
    let [formats, exportName] = opts.mode === "fast" ? [formats_1.fastFormats, fastName] : [formats_1.fullFormats, fullName], list = opts.formats || formats_1.formatNames;
    if (addFormats(ajv, list, formats, exportName), opts.keywords)
      (0, limit_1.default)(ajv);
    return ajv;
  };
  formatsPlugin.get = (name, mode = "full") => {
    let f = (mode === "fast" ? formats_1.fastFormats : formats_1.fullFormats)[name];
    if (!f)
      throw Error(`Unknown format "${name}"`);
    return f;
  };
  function addFormats(ajv, list, fs, exportName) {
    var _a, _b;
    (_a = (_b = ajv.opts.code).formats) !== null && _a !== void 0 || (_b.formats = codegen_1._`require("ajv-formats/dist/formats").${exportName}`);
    for (let f of list)
      ajv.addFormat(f, fs[f]);
  }
  module.exports = exports = formatsPlugin;
  Object.defineProperty(exports, "__esModule", { value: !0 });
  exports.default = formatsPlugin;
});

// node_modules/@hono/node-server/dist/constants-BLSFu_RU.mjs
var X_ALREADY_SENT = "x-hono-already-sent";
var init_constants_BLSFu_RU = () => {};

// node_modules/hono/dist/helper/websocket/index.js
var defineWebSocketHelper = (handler) => (...args) => {
  if (typeof args[0] === "function") {
    let [createEvents, options] = args;
    return async function(c, next) {
      let result = await handler(c, await createEvents(c), options);
      if (result)
        return result;
      await next();
    };
  } else {
    let [c, events, options] = args;
    return (async () => {
      let upgraded = await handler(c, events, options);
      if (!upgraded)
        throw Error("Failed to upgrade WebSocket");
      return upgraded;
    })();
  }
};
var init_websocket = () => {};

// node_modules/@hono/node-server/dist/index.mjs
import { STATUS_CODES, ServerResponse, createServer as createServer2 } from "node:http";
import { Http2ServerRequest, constants } from "node:http2";
import { Readable } from "node:stream";
async function readWithoutBlocking(readPromise) {
  return Promise.race([readPromise, Promise.resolve().then(() => Promise.resolve(void 0))]);
}
function writeFromReadableStreamDefaultReader(reader, writable, currentReadPromise) {
  let cancel = (error) => {
    reader.cancel(error).catch(() => {});
  }, stream = writable.stream;
  if (writable.destroyed || stream?.closed || stream?.destroyed)
    return cancel(), reader.closed;
  return writable.on("close", cancel), writable.on("error", cancel), (currentReadPromise ?? reader.read()).then(flow, handleStreamError), reader.closed.finally(() => {
    writable.off("close", cancel), writable.off("error", cancel);
  });
  function handleStreamError(error) {
    if (error)
      writable.destroy(error);
  }
  function onDrain() {
    reader.read().then(flow, handleStreamError);
  }
  function flow({ done, value }) {
    try {
      if (done)
        writable.end();
      else if (!writable.write(value))
        writable.once("drain", onDrain);
      else
        reader.read().then(flow, handleStreamError);
    } catch (e) {
      handleStreamError(e);
    }
  }
}
function writeFromReadableStream(stream, writable) {
  if (stream.locked)
    throw TypeError("ReadableStream is locked.");
  else if (writable.destroyed) {
    stream.cancel().catch(() => {});
    return;
  }
  return writeFromReadableStreamDefaultReader(stream.getReader(), writable);
}
var RequestError, nonJoinedHeaders, validHeaderName, isHttpWhitespace = (code) => code === 9 || code === 10 || code === 13 || code === 32, normalizeHeaderValue = (value) => {
  if (!isHttpWhitespace(value.charCodeAt(0)) && !isHttpWhitespace(value.charCodeAt(value.length - 1)))
    return value;
  let start = 0, end = value.length;
  while (start < end && isHttpWhitespace(value.charCodeAt(start)))
    start++;
  while (end > start && isHttpWhitespace(value.charCodeAt(end - 1)))
    end--;
  return value.slice(start, end);
}, forbiddenHeaderValue, GlobalHeaders, materializeHeaders = (rawHeaders, HeadersCtor = GlobalHeaders) => {
  let headers = new HeadersCtor;
  for (let i = 0;i < rawHeaders.length; i += 2) {
    let name = rawHeaders[i];
    if (!name.startsWith(":"))
      headers.append(name, rawHeaders[i + 1]);
  }
  return headers;
}, RequestHeaders, newHeadersFromIncoming = (incoming) => globalThis.Headers === GlobalHeaders ? new RequestHeaders(incoming) : materializeHeaders(incoming.rawHeaders, globalThis.Headers), reValidRequestUrl, reDotSegment, reValidHost, reEncodedDotSegment, validateRequestTarget = (target) => {
  let query = target.indexOf("?"), backslash = target.indexOf("\\");
  if (backslash !== -1 && (query === -1 || backslash < query))
    throw new RequestError("Backslash in request path");
  let path = query === -1 ? target : target.slice(0, query);
  if (path.includes("%") && reEncodedDotSegment.test(path))
    throw new RequestError("Encoded dot segment in request path");
}, buildUrl = (scheme, host, incomingUrl) => {
  let url = `${scheme}://${host}${incomingUrl}`;
  if (!reValidHost.test(host)) {
    validateRequestTarget(incomingUrl);
    let urlObj = new URL(url);
    if (urlObj.hostname !== (host.includes(":") ? host.replace(/:\d+$/, "") : host).toLowerCase())
      throw new RequestError("Invalid host header");
    return urlObj.href;
  } else if (incomingUrl.length === 0)
    return url + "/";
  else {
    if (incomingUrl.charCodeAt(0) !== 47)
      throw new RequestError("Invalid URL");
    if (!reValidRequestUrl.test(incomingUrl) || reDotSegment.test(incomingUrl))
      return validateRequestTarget(incomingUrl), new URL(url).href;
    return url;
  }
}, toRequestError = (e) => {
  if (e instanceof RequestError)
    return e;
  return new RequestError(e.message, { cause: e });
}, GlobalRequest, Request$1, wrapBodyStream, byteExactEncodings, isByteExactEncoding = (encoding) => encoding === null || byteExactEncodings.has(encoding), bodyBufferedBeforeDisconnectKey, bodyBufferedLengthBeforeDisconnectKey, toBufferChunk = (chunk, encoding) => Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding ?? "utf8"), isRecoverableDisconnectedIncoming = (incoming) => !(incoming instanceof Http2ServerRequest) && !!incoming.complete && !!incoming.readableAborted && typeof incoming.read === "function" && isByteExactEncoding(incoming.readableEncoding), recordBodyBufferedBeforeDisconnect = (incoming) => {
  if (incoming.readableDidRead || !isRecoverableDisconnectedIncoming(incoming))
    return;
  let incomingWithRecovery = incoming;
  incomingWithRecovery[bodyBufferedLengthBeforeDisconnectKey] ??= incoming.readableLength;
}, readBodyBufferedBeforeDisconnect = (incoming, chunks) => {
  if (incoming.readableDidRead && !chunks || !isRecoverableDisconnectedIncoming(incoming))
    return;
  let incomingWithRecovery = incoming;
  if (incomingWithRecovery[bodyBufferedBeforeDisconnectKey] !== void 0)
    return incomingWithRecovery[bodyBufferedBeforeDisconnectKey];
  let result, errored = incoming.errored;
  if (errored && errored.code !== "ECONNRESET")
    result = errored;
  else if (incomingWithRecovery[bodyBufferedLengthBeforeDisconnectKey] !== void 0 && incoming.readableLength !== incomingWithRecovery[bodyBufferedLengthBeforeDisconnectKey])
    result = newBodyUnusableError();
  else {
    let bodyChunks = chunks ?? [], chunk;
    while ((chunk = incoming.read()) !== null)
      bodyChunks.push(toBufferChunk(chunk, incoming.readableEncoding));
    let buffer = bodyChunks.length === 1 ? bodyChunks[0] : Buffer.concat(bodyChunks);
    result = buffer;
    let contentLength = incoming.headers["content-length"];
    if (typeof contentLength === "string" && /^\d+$/.test(contentLength)) {
      let expectedLength = Number(contentLength);
      if (Number.isSafeInteger(expectedLength) && buffer.length !== expectedLength)
        result = newBodyUnusableError();
    }
  }
  return incomingWithRecovery[bodyBufferedBeforeDisconnectKey] = result, result;
}, enqueueBufferedBody = (controller, buffered) => {
  if (buffered instanceof Error) {
    controller.error(buffered);
    return;
  }
  if (buffered.length > 0)
    controller.enqueue(buffered);
  controller.close();
}, newRequestFromIncoming = (method, url, headers, incoming, abortController) => {
  let init = {
    method,
    headers,
    signal: abortController.signal
  };
  if (method === "TRACE") {
    init.method = "GET";
    let req = new Request$1(url, init);
    return Object.defineProperty(req, "method", { get() {
      return "TRACE";
    } }), req;
  }
  if (!(method === "GET" || method === "HEAD"))
    if ("rawBody" in incoming && incoming.rawBody instanceof Buffer)
      init.body = new ReadableStream({ start(controller) {
        controller.enqueue(incoming.rawBody), controller.close();
      } });
    else if (incoming[wrapBodyStream]) {
      let reader;
      init.body = new ReadableStream({ async pull(controller) {
        try {
          if (!reader) {
            let buffered = readBodyBufferedBeforeDisconnect(incoming);
            if (buffered !== void 0) {
              enqueueBufferedBody(controller, buffered);
              return;
            }
          }
          reader ||= Readable.toWeb(incoming).getReader();
          let { done, value } = await reader.read();
          if (done)
            controller.close();
          else
            controller.enqueue(value);
        } catch (error) {
          controller.error(error);
        }
      } });
    } else {
      let buffered = readBodyBufferedBeforeDisconnect(incoming);
      if (buffered !== void 0)
        init.body = new ReadableStream({ start(controller) {
          enqueueBufferedBody(controller, buffered);
        } });
      else
        init.body = Readable.toWeb(incoming);
    }
  return new Request$1(url, init);
}, getRequestCache, requestCache, incomingKey, urlKey, methodKey, headersKey, abortControllerKey, signalControllerKey, getAbortController, abortRequest, bodyBufferKey, bodyReadPromiseKey, bodyConsumedDirectlyKey, bodyLockReaderKey, abortReasonKey, newBodyUnusableError = () => /* @__PURE__ */ TypeError("Body is unusable"), rejectBodyUnusable = () => Promise.reject(newBodyUnusableError()), textDecoder, consumeBodyDirectOnce = (request) => {
  if (request[bodyConsumedDirectlyKey])
    return rejectBodyUnusable();
  request[bodyConsumedDirectlyKey] = !0;
}, toArrayBuffer = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), contentType = (request) => (request[headersKey] ||= newHeadersFromIncoming(request[incomingKey])).get("content-type") || "", methodTokenRegExp, normalizeIncomingMethod = (method) => {
  if (typeof method !== "string" || method.length === 0)
    return "GET";
  switch (method) {
    case "DELETE":
    case "GET":
    case "HEAD":
    case "OPTIONS":
    case "PATCH":
    case "POST":
    case "PUT":
    case "QUERY":
      return method;
  }
  let upper = method.toUpperCase();
  switch (upper) {
    case "DELETE":
    case "GET":
    case "HEAD":
    case "OPTIONS":
    case "POST":
    case "PUT":
      return upper;
    default:
      return method;
  }
}, validateDirectReadMethod = (method) => {
  if (!methodTokenRegExp.test(method))
    return /* @__PURE__ */ TypeError(`'${method}' is not a valid HTTP method.`);
  let normalized = method.toUpperCase();
  if (normalized === "CONNECT" || normalized === "TRACK" || normalized === "TRACE" && method !== "TRACE")
    return /* @__PURE__ */ TypeError(`'${method}' HTTP method is unsupported.`);
}, readBodyWithFastPath = (request, method, fromBuffer) => {
  if (request[bodyConsumedDirectlyKey])
    return rejectBodyUnusable();
  let methodName = request.method;
  if (methodName === "GET" || methodName === "HEAD")
    return request[getRequestCache]()[method]();
  let methodValidationError = validateDirectReadMethod(methodName);
  if (methodValidationError)
    return Promise.reject(methodValidationError);
  if (request[requestCache]) {
    if (methodName !== "TRACE")
      return request[requestCache][method]();
  }
  let alreadyUsedError = consumeBodyDirectOnce(request);
  if (alreadyUsedError)
    return alreadyUsedError;
  let raw = readRawBodyIfAvailable(request);
  if (raw) {
    let result = Promise.resolve(fromBuffer(raw, request));
    return request[bodyBufferKey] = void 0, result;
  }
  return readBodyDirect(request).then((buf) => {
    let result = fromBuffer(buf, request);
    return request[bodyBufferKey] = void 0, result;
  });
}, readRawBodyIfAvailable = (request) => {
  let incoming = request[incomingKey];
  if ("rawBody" in incoming && incoming.rawBody instanceof Buffer)
    return incoming.rawBody;
}, normalizeAbortError = (request, incoming) => {
  if (incoming.errored)
    return incoming.errored;
  let reason = request[abortReasonKey];
  if (reason !== void 0)
    return reason instanceof Error ? reason : Error(String(reason));
  return /* @__PURE__ */ Error("Client connection prematurely closed.");
}, readBodyDirect = (request) => {
  if (request[bodyBufferKey])
    return Promise.resolve(request[bodyBufferKey]);
  if (request[bodyReadPromiseKey])
    return request[bodyReadPromiseKey];
  let incoming = request[incomingKey];
  if (incoming.readableDidRead)
    return rejectBodyUnusable();
  let buffered = readBodyBufferedBeforeDisconnect(incoming);
  if (buffered !== void 0) {
    if (buffered instanceof Error)
      return Promise.reject(buffered);
    return request[bodyBufferKey] = buffered, Promise.resolve(buffered);
  }
  let promise = new Promise((resolve, reject) => {
    let chunks = [], settled = !1, finish = (callback) => {
      if (settled)
        return;
      settled = !0, cleanup(), callback();
    }, recoverCompleteBodyAfterDisconnect = (error) => {
      let streamError = incoming.errored ?? error;
      if (!isRecoverableDisconnectedIncoming(incoming) || streamError && streamError.code !== "ECONNRESET")
        return !1;
      return finish(() => {
        let recovered = readBodyBufferedBeforeDisconnect(incoming, chunks);
        if (recovered instanceof Error)
          reject(recovered);
        else if (recovered === void 0)
          reject(error ?? normalizeAbortError(request, incoming));
        else
          request[bodyBufferKey] = recovered, resolve(recovered);
      }), !0;
    }, onData = (chunk) => {
      chunks.push(toBufferChunk(chunk, incoming.readableEncoding));
    }, onEnd = () => {
      finish(() => {
        let buffer = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
        request[bodyBufferKey] = buffer, resolve(buffer);
      });
    }, onError = (error) => {
      if (recoverCompleteBodyAfterDisconnect(error))
        return;
      finish(() => {
        reject(error);
      });
    }, onClose = () => {
      if (incoming.readableEnded) {
        onEnd();
        return;
      }
      if (recoverCompleteBodyAfterDisconnect())
        return;
      finish(() => {
        reject(normalizeAbortError(request, incoming));
      });
    }, cleanup = () => {
      incoming.off("data", onData), incoming.off("end", onEnd), incoming.off("error", onError), incoming.off("close", onClose), request[bodyReadPromiseKey] = void 0;
    };
    incoming.on("data", onData), incoming.on("end", onEnd), incoming.on("error", onError), incoming.on("close", onClose), queueMicrotask(() => {
      if (settled)
        return;
      if (incoming.readableEnded)
        onEnd();
      else if (incoming.errored)
        onError(incoming.errored);
      else if (incoming.destroyed)
        onClose();
    });
  });
  return request[bodyReadPromiseKey] = promise, promise;
}, requestPrototype, newRequest = (incoming, defaultHostname) => {
  let req = Object.create(requestPrototype);
  req[incomingKey] = incoming, req[methodKey] = normalizeIncomingMethod(incoming.method);
  let incomingUrl = incoming.url || "";
  if (incomingUrl[0] !== "/" && (incomingUrl.startsWith("http://") || incomingUrl.startsWith("https://"))) {
    if (incoming instanceof Http2ServerRequest)
      throw new RequestError("Absolute URL for :path is not allowed in HTTP/2");
    try {
      validateRequestTarget(incomingUrl), req[urlKey] = new URL(incomingUrl).href;
    } catch (e) {
      throw new RequestError("Invalid absolute URL", { cause: e });
    }
    return req;
  }
  let host = (incoming instanceof Http2ServerRequest ? incoming.authority : incoming.headers.host) || defaultHostname;
  if (!host)
    throw new RequestError("Missing host header");
  let scheme;
  if (incoming instanceof Http2ServerRequest) {
    if (scheme = incoming.scheme, !(scheme === "http" || scheme === "https"))
      throw new RequestError("Unsupported scheme");
  } else
    scheme = incoming.socket && incoming.socket.encrypted ? "https" : "http";
  try {
    req[urlKey] = buildUrl(scheme, host, incomingUrl);
  } catch (e) {
    if (e instanceof RequestError)
      throw e;
    else
      throw new RequestError("Invalid URL", { cause: e });
  }
  return req;
}, defaultContentType = "text/plain; charset=UTF-8", responseCache, getResponseCache, cacheKey, GlobalResponse, Response$1, validRedirectUrl, parseRedirectUrl = (url) => {
  if (url instanceof URL)
    return url.href;
  if (validRedirectUrl.test(url))
    return url;
  return new URL(url).href;
}, validRedirectStatuses, buildOutgoingHttpHeaders = (headers, defaultContentType) => {
  let res = {};
  if (!(headers instanceof Headers))
    headers = new Headers(headers ?? void 0);
  if (headers.has("set-cookie")) {
    let cookies = [];
    for (let [k, v] of headers)
      if (k === "set-cookie")
        cookies.push(v);
      else
        res[k] = v;
    if (cookies.length > 0)
      res["set-cookie"] = cookies;
  } else
    for (let [k, v] of headers)
      res[k] = v;
  if (defaultContentType)
    res["content-type"] ??= defaultContentType;
  return res;
}, outgoingEnded, incomingDraining, DRAIN_TIMEOUT_MS = 500, MAX_DRAIN_BYTES = 67108864, drainIncoming = (incoming) => {
  let incomingWithDrainState = incoming;
  if (incoming.destroyed || incomingWithDrainState[incomingDraining])
    return;
  if (incomingWithDrainState[incomingDraining] = !0, incoming instanceof Http2ServerRequest) {
    try {
      incoming.stream?.close?.(constants.NGHTTP2_NO_ERROR);
    } catch {}
    return;
  }
  let bytesRead = 0, cleanup = () => {
    clearTimeout(timer), incoming.off("data", onData), incoming.off("end", cleanup), incoming.off("error", cleanup);
  }, forceClose = () => {
    cleanup();
    let socket = incoming.socket;
    if (socket && !socket.destroyed) {
      if (typeof socket.destroySoon === "function")
        socket.destroySoon();
      else if (typeof socket.destroy === "function")
        socket.destroy();
    }
  }, timer = setTimeout(forceClose, DRAIN_TIMEOUT_MS);
  timer.unref?.();
  let onData = (chunk) => {
    if (bytesRead += chunk.length, bytesRead > MAX_DRAIN_BYTES)
      forceClose();
  };
  incoming.on("data", onData), incoming.on("end", cleanup), incoming.on("error", cleanup), incoming.resume();
}, makeCloseHandler = (req, incoming, outgoing, needsBodyCleanup) => () => {
  if (incoming.errored)
    recordBodyBufferedBeforeDisconnect(incoming), req[abortRequest](incoming.errored.toString());
  else if (!outgoing.writableFinished || incoming instanceof Http2ServerRequest && incoming.aborted)
    recordBodyBufferedBeforeDisconnect(incoming), req[abortRequest]("Client connection prematurely closed.");
  if (needsBodyCleanup && !incoming.readableEnded)
    setTimeout(() => {
      if (!incoming.readableEnded)
        setTimeout(() => {
          drainIncoming(incoming);
        });
    });
}, isImmediateCacheableResponse = (res) => {
  if (!(cacheKey in res))
    return !1;
  let body = res[cacheKey][1];
  return body === null || typeof body === "string" || body instanceof Uint8Array;
}, handleRequestError = () => new Response(null, { status: 400 }), handleFetchError = (e) => new Response(null, { status: e instanceof Error && (e.name === "TimeoutError" || e.constructor.name === "TimeoutError") ? 504 : 500 }), handleResponseError = (e, outgoing) => {
  let err = e instanceof Error ? e : Error("unknown error", { cause: e });
  if (err.code === "ERR_STREAM_PREMATURE_CLOSE")
    console.info("The user aborted a request.");
  else {
    if (console.error(e), !outgoing.headersSent) {
      if (outgoing instanceof ServerResponse)
        outgoing._contentLength = null;
      outgoing.writeHead(500, { "Content-Type": "text/plain" }), outgoing.end("Internal Server Error");
    }
    outgoing.destroy(err);
  }
}, flushHeaders = (outgoing) => {
  if ("flushHeaders" in outgoing && outgoing.writable)
    outgoing.flushHeaders();
}, trySetContentLength = (outgoing, status, length) => {
  let http1 = outgoing;
  if (http1._contentLength === null && http1._hasBody && http1.useChunkedEncodingByDefault && !http1._removedContLen && status >= 200 && status !== 204 && status !== 304 && !outgoing.hasHeader("content-length") && !outgoing.hasHeader("transfer-encoding") && !outgoing.hasHeader("trailer"))
    return http1._contentLength = length, !0;
  return !1;
}, writeDefaultHeaders = (outgoing, status, length) => {
  if (trySetContentLength(outgoing, status, length))
    outgoing.writeHead(status, { "Content-Type": defaultContentType });
  else
    outgoing.writeHead(status, {
      "Content-Type": defaultContentType,
      "Content-Length": length
    });
}, responseViaCache = async (res, outgoing) => {
  let [status, body, header] = res[cacheKey];
  if (!header) {
    if (body === null)
      outgoing.writeHead(status), outgoing.end();
    else if (typeof body === "string")
      writeDefaultHeaders(outgoing, status, Buffer.byteLength(body)), outgoing.end(body);
    else if (body instanceof Uint8Array)
      writeDefaultHeaders(outgoing, status, body.byteLength), outgoing.end(body);
    else if (body instanceof Blob)
      writeDefaultHeaders(outgoing, status, body.size), outgoing.end(new Uint8Array(await body.arrayBuffer()));
    else
      outgoing.writeHead(status, { "Content-Type": defaultContentType }), flushHeaders(outgoing), await writeFromReadableStream(body, outgoing)?.catch((e) => handleResponseError(e, outgoing));
    outgoing[outgoingEnded]?.();
    return;
  }
  let hasContentLength = !1, plainHeaders = !1, canAutoLength = !0;
  if (header instanceof Headers)
    hasContentLength = header.has("content-length"), header = buildOutgoingHttpHeaders(header, body === null ? void 0 : defaultContentType);
  else if (Array.isArray(header)) {
    let headerObj = new Headers(header);
    hasContentLength = headerObj.has("content-length"), header = buildOutgoingHttpHeaders(headerObj, body === null ? void 0 : defaultContentType);
  } else {
    plainHeaders = !0;
    for (let key in header) {
      if (key.length === 14 && key.toLowerCase() === "content-length") {
        hasContentLength = !0;
        break;
      }
      if (key.length === 17 && key.toLowerCase() === "transfer-encoding" || key.length === 7 && key.toLowerCase() === "trailer")
        canAutoLength = !1;
    }
  }
  if (!hasContentLength) {
    let length;
    if (typeof body === "string")
      length = Buffer.byteLength(body);
    else if (body instanceof Uint8Array)
      length = body.byteLength;
    else if (body instanceof Blob)
      length = body.size;
    if (length !== void 0 && (!plainHeaders || !canAutoLength || !trySetContentLength(outgoing, status, length))) {
      if (plainHeaders)
        header = { ...header };
      header["Content-Length"] = length;
    }
  }
  if (outgoing.writeHead(status, header), body == null)
    outgoing.end();
  else if (typeof body === "string" || body instanceof Uint8Array)
    outgoing.end(body);
  else if (body instanceof Blob)
    outgoing.end(new Uint8Array(await body.arrayBuffer()));
  else
    flushHeaders(outgoing), await writeFromReadableStream(body, outgoing)?.catch((e) => handleResponseError(e, outgoing));
  outgoing[outgoingEnded]?.();
}, isPromise = (res) => typeof res.then === "function", responseViaResponseObject = async (res, outgoing, options = {}) => {
  if (isPromise(res))
    if (options.errorHandler)
      try {
        res = await res;
      } catch (err) {
        let errRes = await options.errorHandler(err);
        if (!errRes)
          return;
        res = errRes;
      }
    else
      res = await res.catch(handleFetchError);
  if (cacheKey in res)
    return responseViaCache(res, outgoing);
  let resHeaderRecord = buildOutgoingHttpHeaders(res.headers, res.body === null ? void 0 : defaultContentType);
  if (res.body) {
    let reader = res.body.getReader(), values = [], done = !1, currentReadPromise = void 0;
    if (resHeaderRecord["transfer-encoding"] !== "chunked") {
      let maxReadCount = 2;
      for (let i = 0;i < maxReadCount; i++) {
        currentReadPromise ||= reader.read();
        let chunk = await readWithoutBlocking(currentReadPromise);
        if (!chunk) {
          if (i === 1) {
            await new Promise((resolve) => setTimeout(resolve)), maxReadCount = 3;
            continue;
          }
          break;
        }
        if (currentReadPromise = void 0, chunk.value)
          values.push(chunk.value);
        if (chunk.done) {
          done = !0;
          break;
        }
      }
      if (done && !("content-length" in resHeaderRecord))
        resHeaderRecord["content-length"] = values.reduce((acc, value) => acc + value.length, 0);
    }
    if (outgoing.writeHead(res.status, resHeaderRecord), values.forEach((value) => {
      outgoing.write(value);
    }), done)
      outgoing.end();
    else {
      if (values.length === 0)
        flushHeaders(outgoing);
      await writeFromReadableStreamDefaultReader(reader, outgoing, currentReadPromise);
    }
  } else if (resHeaderRecord[X_ALREADY_SENT])
    ;
  else
    outgoing.writeHead(res.status, resHeaderRecord), outgoing.end();
  outgoing[outgoingEnded]?.();
}, getRequestListener = (fetchCallback, options = {}) => {
  let autoCleanupIncoming = options.autoCleanupIncoming ?? !0;
  if (options.overrideGlobalObjects !== !1 && global.Request !== Request$1)
    Object.defineProperty(global, "Request", { value: Request$1 }), Object.defineProperty(global, "Response", { value: Response$1 });
  return async (incoming, outgoing) => {
    let res, req, needsBodyCleanup = !1, closeHandlerAttached = !1, ensureCloseHandler = () => {
      if (!req || closeHandlerAttached)
        return;
      closeHandlerAttached = !0, outgoing.on("close", makeCloseHandler(req, incoming, outgoing, needsBodyCleanup));
    };
    try {
      if (req = newRequest(incoming, options.hostname), needsBodyCleanup = autoCleanupIncoming && !(incoming.method === "GET" || incoming.method === "HEAD"), needsBodyCleanup) {
        if (incoming[wrapBodyStream] = !0, incoming instanceof Http2ServerRequest)
          outgoing[outgoingEnded] = () => {
            if (!incoming.readableEnded)
              setTimeout(() => {
                if (!incoming.readableEnded)
                  setTimeout(() => {
                    incoming.destroy(), outgoing.destroy();
                  });
              });
          };
      }
      if (res = fetchCallback(req, {
        incoming,
        outgoing
      }), !isPromise(res) && isImmediateCacheableResponse(res)) {
        if (needsBodyCleanup && !incoming.readableEnded)
          outgoing.once("finish", () => {
            if (!incoming.readableEnded)
              drainIncoming(incoming);
          });
        return await responseViaCache(res, outgoing);
      }
      ensureCloseHandler();
    } catch (e) {
      if (!res)
        if (options.errorHandler) {
          if (ensureCloseHandler(), res = await options.errorHandler(req ? e : toRequestError(e)), !res)
            return;
        } else if (!req)
          res = handleRequestError();
        else
          res = handleFetchError(e);
      else
        return handleResponseError(e, outgoing);
    }
    try {
      return await responseViaResponseObject(res, outgoing, options);
    } catch (e) {
      return handleResponseError(e, outgoing);
    }
  };
}, CloseEvent, ErrorEvent, generateConnectionSymbol = () => Symbol("connection"), CONNECTION_SYMBOL_KEY, WAIT_FOR_WEBSOCKET_SYMBOL, upgradeWebSocket;
var init_dist = __esm(() => {
  init_constants_BLSFu_RU();
  init_websocket();
  RequestError = class extends Error {
    constructor(message, options) {
      super(message, options);
      this.name = "RequestError";
    }
  }, nonJoinedHeaders = /* @__PURE__ */ new Set([
    "age",
    "authorization",
    "content-length",
    "content-type",
    "etag",
    "expires",
    "from",
    "host",
    "if-modified-since",
    "if-unmodified-since",
    "last-modified",
    "location",
    "max-forwards",
    "proxy-authorization",
    "referer",
    "retry-after",
    "server",
    "user-agent"
  ]), validHeaderName = /^[!#$%&'*+\-.^_`|~\dA-Za-z]+$/, forbiddenHeaderValue = /[\0\r\n]/, GlobalHeaders = globalThis.Headers, RequestHeaders = class {
    #incoming;
    #rawHeaders;
    #headers;
    #invalidValue;
    constructor(incoming) {
      if (this.#incoming = incoming, incoming instanceof Http2ServerRequest)
        this.#rawHeaders = incoming.rawHeaders.slice();
    }
    get #lazyRawHeaders() {
      return this.#rawHeaders ??= this.#incoming.rawHeaders.slice();
    }
    get #native() {
      if (!this.#headers)
        this.#headers = materializeHeaders(this.#lazyRawHeaders), this.#rawHeaders = void 0;
      return this.#headers;
    }
    #normalizedName(name) {
      if (typeof name !== "string")
        return;
      if (!validHeaderName.test(name))
        throw TypeError(`Invalid header name: ${name}`);
      return name.toLowerCase();
    }
    #lookupHttp1(lowerName) {
      let headers = this.#incoming instanceof Http2ServerRequest ? void 0 : this.#incoming.headers;
      if (!headers || nonJoinedHeaders.has(lowerName) || lowerName === "set-cookie" || lowerName === "__proto__")
        return;
      if (!Object.hasOwn(headers, lowerName))
        return null;
      let rawValue = headers[lowerName];
      if (typeof rawValue === "string") {
        let value = normalizeHeaderValue(rawValue);
        return forbiddenHeaderValue.test(value) ? void 0 : value;
      }
    }
    #lookup(rawHeaders, lowerName) {
      let separator = lowerName === "cookie" ? "; " : ", ", value = null;
      for (let i = 0;i < rawHeaders.length; i += 2) {
        let rawName = rawHeaders[i];
        if (rawName.length === lowerName.length && rawName.toLowerCase() === lowerName) {
          let rawValue = normalizeHeaderValue(rawHeaders[i + 1]);
          if (forbiddenHeaderValue.test(rawValue)) {
            this.#invalidValue = !0;
            return;
          }
          value = value === null ? rawValue : value + separator + rawValue;
        }
      }
      return value;
    }
    append(name, value) {
      this.#native.append(name, value);
    }
    delete(name) {
      this.#native.delete(name);
    }
    get(name) {
      let lowerName = this.#normalizedName(name);
      if (lowerName && !this.#headers && !this.#invalidValue) {
        let http1Value = this.#lookupHttp1(lowerName);
        if (http1Value !== void 0)
          return http1Value;
        let value = this.#lookup(this.#lazyRawHeaders, lowerName);
        if (value !== void 0)
          return value;
      }
      return this.#native.get(name);
    }
    has(name) {
      let lowerName = this.#normalizedName(name);
      if (lowerName && !this.#headers && !this.#invalidValue) {
        let http1Value = this.#lookupHttp1(lowerName);
        if (http1Value !== void 0)
          return http1Value !== null;
        let value = this.#lookup(this.#lazyRawHeaders, lowerName);
        if (value !== void 0)
          return value !== null;
      }
      return this.#native.has(name);
    }
    set(name, value) {
      this.#native.set(name, value);
    }
    getSetCookie() {
      return this.#native.getSetCookie();
    }
    keys() {
      return this.#native.keys();
    }
    values() {
      return this.#native.values();
    }
    entries() {
      return this.#native.entries();
    }
    forEach(callback, thisArg) {
      this.#native.forEach((value, key) => {
        callback.call(thisArg, value, key, this);
      });
    }
    [Symbol.iterator]() {
      return this.entries();
    }
  };
  Object.defineProperty(RequestHeaders.prototype, Symbol.for("nodejs.util.inspect.custom"), { value: function(depth, options, inspectFn) {
    return `Headers (lightweight) ${inspectFn(Object.fromEntries(this), {
      ...options,
      depth: depth == null ? null : depth - 1
    })}`;
  } });
  Object.setPrototypeOf(RequestHeaders.prototype, GlobalHeaders.prototype);
  reValidRequestUrl = /^\/[!#$&-;=?-\[\]_a-z~]*$/, reDotSegment = /\/\.\.?(?:[/?#]|$)/, reValidHost = /^[a-z0-9._-]+(?::(?:[1-5]\d{3,4}|[6-9]\d{3}))?$/, reEncodedDotSegment = /\/(?:%2e(?:\.|%2e)?|\.%2e)(?=[/?#]|$)/i, GlobalRequest = global.Request, Request$1 = class Request$1 extends GlobalRequest {
    static [Symbol.hasInstance](instance) {
      if (this === Request$1)
        return instance instanceof GlobalRequest || Function.prototype[Symbol.hasInstance].call(this, instance);
      return Function.prototype[Symbol.hasInstance].call(this, instance);
    }
    constructor(input, options) {
      if (typeof input === "object" && getRequestCache in input) {
        let hasReplacementBody = options !== void 0 && "body" in options && options.body != null;
        if (input[bodyConsumedDirectlyKey] && !hasReplacementBody)
          throw TypeError("Cannot construct a Request with a Request object that has already been used.");
        input = input[getRequestCache]();
      }
      if (typeof options?.body?.getReader < "u")
        options.duplex ??= "half";
      super(input, options);
    }
  }, wrapBodyStream = Symbol("wrapBodyStream"), byteExactEncodings = /* @__PURE__ */ new Set([
    "latin1",
    "binary",
    "hex",
    "base64",
    "base64url"
  ]), bodyBufferedBeforeDisconnectKey = Symbol("bodyBufferedBeforeDisconnect"), bodyBufferedLengthBeforeDisconnectKey = Symbol("bodyBufferedLengthBeforeDisconnect"), getRequestCache = Symbol("getRequestCache"), requestCache = Symbol("requestCache"), incomingKey = Symbol("incomingKey"), urlKey = Symbol("urlKey"), methodKey = Symbol("methodKey"), headersKey = Symbol("headersKey"), abortControllerKey = Symbol("abortControllerKey"), signalControllerKey = Symbol("signalControllerKey"), getAbortController = Symbol("getAbortController"), abortRequest = Symbol("abortRequest"), bodyBufferKey = Symbol("bodyBuffer"), bodyReadPromiseKey = Symbol("bodyReadPromise"), bodyConsumedDirectlyKey = Symbol("bodyConsumedDirectly"), bodyLockReaderKey = Symbol("bodyLockReader"), abortReasonKey = Symbol("abortReason"), textDecoder = /* @__PURE__ */ new TextDecoder, methodTokenRegExp = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/, requestPrototype = {
    get method() {
      return this[methodKey];
    },
    get url() {
      return this[urlKey];
    },
    get headers() {
      return this[headersKey] ||= newHeadersFromIncoming(this[incomingKey]);
    },
    [abortRequest](reason) {
      if (this[abortReasonKey] === void 0)
        this[abortReasonKey] = reason;
      for (let key of [abortControllerKey, signalControllerKey]) {
        let abortController = this[key];
        if (abortController && !abortController.signal.aborted)
          abortController.abort(reason);
      }
    },
    [getAbortController]() {
      if (this[abortControllerKey] ||= new AbortController, this[abortReasonKey] !== void 0 && !this[abortControllerKey].signal.aborted)
        this[abortControllerKey].abort(this[abortReasonKey]);
      return this[abortControllerKey];
    },
    [getRequestCache]() {
      let abortController = this[getAbortController]();
      if (this[requestCache])
        return this[requestCache];
      let method = this.method;
      if (this[bodyConsumedDirectlyKey] && !(method === "GET" || method === "HEAD")) {
        this[bodyBufferKey] = void 0;
        let init = {
          method: method === "TRACE" ? "GET" : method,
          headers: this.headers,
          signal: abortController.signal
        };
        if (method !== "TRACE")
          init.body = new ReadableStream({ start(c) {
            c.close();
          } }), init.duplex = "half";
        let req = new Request$1(this[urlKey], init);
        if (method === "TRACE")
          Object.defineProperty(req, "method", { get() {
            return "TRACE";
          } });
        return this[requestCache] = req;
      }
      return this[requestCache] = newRequestFromIncoming(this.method, this[urlKey], this.headers, this[incomingKey], abortController);
    },
    get body() {
      if (!this[bodyConsumedDirectlyKey])
        return this[getRequestCache]().body;
      let request = this[getRequestCache]();
      if (!this[bodyLockReaderKey] && request.body)
        this[bodyLockReaderKey] = request.body.getReader();
      return request.body;
    },
    get bodyUsed() {
      if (this[bodyConsumedDirectlyKey])
        return !0;
      if (this[requestCache])
        return this[requestCache].bodyUsed;
      return !1;
    }
  };
  Object.defineProperty(requestPrototype, "signal", { get() {
    let abortController = this[signalControllerKey] ||= new AbortController;
    if (this[abortReasonKey] !== void 0 && !abortController.signal.aborted)
      abortController.abort(this[abortReasonKey]);
    return abortController.signal;
  } });
  [
    "cache",
    "credentials",
    "destination",
    "duplex",
    "integrity",
    "mode",
    "redirect",
    "referrer",
    "referrerPolicy",
    "keepalive"
  ].forEach((k) => {
    Object.defineProperty(requestPrototype, k, { get() {
      return this[getRequestCache]()[k];
    } });
  });
  ["clone", "formData"].forEach((k) => {
    Object.defineProperty(requestPrototype, k, { value: function() {
      if (this[bodyConsumedDirectlyKey]) {
        if (k === "clone")
          throw newBodyUnusableError();
        return rejectBodyUnusable();
      }
      return this[getRequestCache]()[k]();
    } });
  });
  Object.defineProperty(requestPrototype, "text", { value: function() {
    return readBodyWithFastPath(this, "text", (buf) => textDecoder.decode(buf));
  } });
  Object.defineProperty(requestPrototype, "arrayBuffer", { value: function() {
    return readBodyWithFastPath(this, "arrayBuffer", (buf) => toArrayBuffer(buf));
  } });
  Object.defineProperty(requestPrototype, "blob", { value: function() {
    return readBodyWithFastPath(this, "blob", (buf, request) => {
      let type = contentType(request);
      return new Response(buf, type ? { headers: { "content-type": type } } : void 0).blob();
    });
  } });
  Object.defineProperty(requestPrototype, "bytes", { value: function() {
    return this.arrayBuffer().then((buf) => new Uint8Array(buf));
  } });
  Object.defineProperty(requestPrototype, "json", { value: function() {
    if (this[bodyConsumedDirectlyKey])
      return rejectBodyUnusable();
    return this.text().then(JSON.parse);
  } });
  Object.defineProperty(requestPrototype, Symbol.for("nodejs.util.inspect.custom"), { value: function(depth, options, inspectFn) {
    return `Request (lightweight) ${inspectFn({
      method: this.method,
      url: this.url,
      headers: this.headers,
      nativeRequest: this[requestCache]
    }, {
      ...options,
      depth: depth == null ? null : depth - 1
    })}`;
  } });
  Object.setPrototypeOf(requestPrototype, Request$1.prototype);
  responseCache = Symbol("responseCache"), getResponseCache = Symbol("getResponseCache"), cacheKey = Symbol("cache"), GlobalResponse = global.Response, Response$1 = class Response$1 {
    #body;
    #init;
    static [Symbol.hasInstance](instance) {
      if (this === Response$1)
        return instance instanceof GlobalResponse || Function.prototype[Symbol.hasInstance].call(this, instance);
      return Function.prototype[Symbol.hasInstance].call(this, instance);
    }
    [getResponseCache]() {
      let cache = this[cacheKey], liveHeaders = cache && cache[2] instanceof Headers ? cache[2] : void 0;
      return delete this[cacheKey], this[responseCache] ||= new GlobalResponse(this.#body, liveHeaders ? {
        status: this.#init?.status,
        statusText: this.#init?.statusText,
        headers: liveHeaders
      } : this.#init);
    }
    constructor(body, init) {
      let headers;
      if (this.#body = body, init instanceof GlobalResponse) {
        let cachedGlobalResponse = init[responseCache];
        if (cachedGlobalResponse) {
          this.#init = cachedGlobalResponse, this[getResponseCache]();
          return;
        }
        this.#init = #init in init ? init.#init : init, headers = new Headers(init.headers);
      } else
        this.#init = init;
      if (body == null || typeof body === "string" || typeof body?.getReader < "u" || body instanceof Blob && !body.type || body instanceof Uint8Array)
        this[cacheKey] = [
          init?.status || 200,
          body ?? null,
          headers || init?.headers
        ];
    }
    get headers() {
      let cache = this[cacheKey];
      if (cache) {
        if (!(cache[2] instanceof Headers))
          cache[2] = new Headers(cache[2] || (cache[1] === null ? void 0 : { "content-type": defaultContentType }));
        return cache[2];
      }
      return this[getResponseCache]().headers;
    }
    get status() {
      return this[cacheKey]?.[0] ?? this[getResponseCache]().status;
    }
    get ok() {
      let status = this.status;
      return status >= 200 && status < 300;
    }
  };
  [
    "body",
    "bodyUsed",
    "redirected",
    "statusText",
    "trailers",
    "type",
    "url"
  ].forEach((k) => {
    Object.defineProperty(Response$1.prototype, k, { get() {
      return this[getResponseCache]()[k];
    } });
  });
  [
    "arrayBuffer",
    "blob",
    "bytes",
    "clone",
    "formData",
    "json",
    "text"
  ].forEach((k) => {
    Object.defineProperty(Response$1.prototype, k, { value: function() {
      return this[getResponseCache]()[k]();
    } });
  });
  Object.defineProperty(Response$1.prototype, Symbol.for("nodejs.util.inspect.custom"), { value: function(depth, options, inspectFn) {
    return `Response (lightweight) ${inspectFn({
      status: this.status,
      headers: this.headers,
      ok: this.ok,
      nativeResponse: this[responseCache]
    }, {
      ...options,
      depth: depth == null ? null : depth - 1
    })}`;
  } });
  Object.setPrototypeOf(Response$1, GlobalResponse);
  Object.setPrototypeOf(Response$1.prototype, GlobalResponse.prototype);
  validRedirectUrl = /^https?:\/\/[!#-;=?-[\]_a-z~A-Z]+$/, validRedirectStatuses = /* @__PURE__ */ new Set([
    301,
    302,
    303,
    307,
    308
  ]);
  Object.defineProperty(Response$1, "redirect", {
    value: function(url, status = 302) {
      if (!validRedirectStatuses.has(status))
        throw RangeError("Invalid status code");
      return new Response$1(null, {
        status,
        headers: { location: parseRedirectUrl(url) }
      });
    },
    writable: !0,
    configurable: !0
  });
  Object.defineProperty(Response$1, "json", {
    value: function(data, init) {
      let body = JSON.stringify(data);
      if (body === void 0)
        throw TypeError("The data is not JSON serializable");
      let initHeaders = init?.headers, headers;
      if (initHeaders) {
        if (headers = new Headers(initHeaders), !headers.has("content-type"))
          headers.set("content-type", "application/json");
      } else
        headers = { "content-type": "application/json" };
      return new Response$1(body, {
        status: init?.status ?? 200,
        statusText: init?.statusText,
        headers
      });
    },
    writable: !0,
    configurable: !0
  });
  outgoingEnded = Symbol("outgoingEnded"), incomingDraining = Symbol("incomingDraining"), CloseEvent = globalThis.CloseEvent ?? class extends Event {
    #eventInitDict;
    constructor(type, eventInitDict = {}) {
      super(type, eventInitDict);
      this.#eventInitDict = eventInitDict;
    }
    get wasClean() {
      return this.#eventInitDict.wasClean ?? !1;
    }
    get code() {
      return this.#eventInitDict.code ?? 0;
    }
    get reason() {
      return this.#eventInitDict.reason ?? "";
    }
  }, ErrorEvent = globalThis.ErrorEvent ?? class extends Event {
    #eventInitDict;
    constructor(type, eventInitDict = {}) {
      super(type, eventInitDict);
      this.#eventInitDict = eventInitDict;
    }
    get message() {
      return this.#eventInitDict.message ?? "";
    }
    get filename() {
      return this.#eventInitDict.filename ?? "";
    }
    get lineno() {
      return this.#eventInitDict.lineno ?? 0;
    }
    get colno() {
      return this.#eventInitDict.colno ?? 0;
    }
    get error() {
      return this.#eventInitDict.error ?? null;
    }
  }, CONNECTION_SYMBOL_KEY = Symbol("CONNECTION_SYMBOL_KEY"), WAIT_FOR_WEBSOCKET_SYMBOL = Symbol("WAIT_FOR_WEBSOCKET_SYMBOL"), upgradeWebSocket = defineWebSocketHelper(async (c, events, options) => {
    if (c.req.header("upgrade")?.toLowerCase() !== "websocket")
      return;
    let env = c.env, waitForWebSocket = env[WAIT_FOR_WEBSOCKET_SYMBOL];
    if (!waitForWebSocket || !env.incoming)
      return new Response(null, { status: 500 });
    let connectionSymbol = generateConnectionSymbol();
    return env[CONNECTION_SYMBOL_KEY] = connectionSymbol, (async () => {
      let ws;
      try {
        ws = await waitForWebSocket(env.incoming, connectionSymbol);
      } catch {
        return;
      }
      let messagesReceivedInStarting = [], bufferMessage = (data, isBinary) => {
        messagesReceivedInStarting.push([data, isBinary]);
      };
      ws.on("message", bufferMessage);
      let ctx = {
        binaryType: "arraybuffer",
        close(code, reason) {
          ws.close(code, reason);
        },
        protocol: ws.protocol,
        raw: ws,
        get readyState() {
          return ws.readyState;
        },
        send(source, opts) {
          ws.send(source, { compress: opts?.compress });
        },
        url: new URL(c.req.url)
      };
      try {
        events?.onOpen?.(new Event("open"), ctx);
      } catch (e) {
        (options?.onError ?? console.error)(e);
      }
      let handleMessage = (data, isBinary) => {
        let datas = Array.isArray(data) ? data : [data];
        for (let data of datas)
          try {
            events?.onMessage?.(new MessageEvent("message", { data: isBinary ? data instanceof ArrayBuffer ? data : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : typeof data === "string" ? data : Buffer.from(data).toString("utf-8") }), ctx);
          } catch (e) {
            (options?.onError ?? console.error)(e);
          }
      };
      ws.off("message", bufferMessage);
      for (let message of messagesReceivedInStarting)
        handleMessage(...message);
      ws.on("message", (data, isBinary) => {
        handleMessage(data, isBinary);
      }), ws.on("close", (code, reason) => {
        try {
          events?.onClose?.(new CloseEvent("close", {
            code,
            reason: reason.toString()
          }), ctx);
        } catch (e) {
          (options?.onError ?? console.error)(e);
        }
      }), ws.on("error", (error) => {
        try {
          events?.onError?.(new ErrorEvent("error", { error }), ctx);
        } catch (e) {
          (options?.onError ?? console.error)(e);
        }
      });
    })(), /* @__PURE__ */ new Response;
  });
});

// node_modules/content-type/index.js
function parse7(string) {
  if (!string)
    throw TypeError("argument string is required");
  var header = typeof string === "object" ? getcontenttype(string) : string;
  if (typeof header !== "string")
    throw TypeError("argument string is required to be a string");
  var index = header.indexOf(";"), type = index !== -1 ? header.slice(0, index).trim() : header.trim();
  if (!TYPE_REGEXP.test(type))
    throw TypeError("invalid media type");
  var obj = new ContentType(type.toLowerCase());
  if (index !== -1) {
    var key, match, value;
    PARAM_REGEXP.lastIndex = index;
    while (match = PARAM_REGEXP.exec(header)) {
      if (match.index !== index)
        throw TypeError("invalid parameter format");
      if (index += match[0].length, key = match[1].toLowerCase(), value = match[2], value.charCodeAt(0) === 34) {
        if (value = value.slice(1, -1), value.indexOf("\\") !== -1)
          value = value.replace(QESC_REGEXP, "$1");
      }
      obj.parameters[key] = value;
    }
    if (index !== header.length)
      throw TypeError("invalid parameter format");
  }
  return obj;
}
function getcontenttype(obj) {
  var header;
  if (typeof obj.getHeader === "function")
    header = obj.getHeader("content-type");
  else if (typeof obj.headers === "object")
    header = obj.headers && obj.headers["content-type"];
  if (typeof header !== "string")
    throw TypeError("content-type header is missing from object");
  return header;
}
function ContentType(type) {
  this.parameters = Object.create(null), this.type = type;
}
var PARAM_REGEXP, QESC_REGEXP, TYPE_REGEXP, $parse;
var init_content_type = __esm(() => {
  /*!
   * content-type
   * Copyright(c) 2015 Douglas Christopher Wilson
   * MIT Licensed
   */
  PARAM_REGEXP = /; *([!#$%&'*+.^_`|~0-9A-Za-z-]+) *= *("(?:[\u000b\u0020\u0021\u0023-\u005b\u005d-\u007e\u0080-\u00ff]|\\[\u000b\u0020-\u00ff])*"|[!#$%&'*+.^_`|~0-9A-Za-z-]+) */g, QESC_REGEXP = /\\([\u000b\u0020-\u00ff])/g, TYPE_REGEXP = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+\/[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
  $parse = parse7;
});

// node_modules/@modelcontextprotocol/sdk/dist/esm/shared/mediaType.js
function mediaTypeEssence(header) {
  if (!header)
    return;
  try {
    return $parse(header).type;
  } catch {
    let essence = (header.split(";", 1)[0] ?? "").trim().toLowerCase();
    if (essence === "" || header.slice(essence.length).includes(","))
      return;
    return essence;
  }
}
function isJsonContentType(header) {
  if (header === "application/json")
    return !0;
  return mediaTypeEssence(header) === "application/json";
}
var init_mediaType = __esm(() => {
  init_content_type();
});

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/requestBody.js
function requestBodyTooLargeMessage(maxBytes) {
  return `Payload Too Large: Request body must not exceed ${maxBytes} bytes`;
}
function resolveMaxRequestBodySize(value) {
  if (value === void 0)
    return 4194304;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
    throw RangeError(`maxRequestBodySize must be a positive number of bytes, got ${String(value)}`);
  return value;
}
async function readRequestBody(request, maxBytes = 4194304) {
  if (Number(request.headers.get("content-length")) > maxBytes)
    return { tooLarge: !0 };
  if (request.body === null)
    return { tooLarge: !1, text: "" };
  let reader = request.body.getReader(), decoder = /* @__PURE__ */ new TextDecoder, received = 0, text = "";
  try {
    for (;; ) {
      let { done, value } = await reader.read();
      if (done)
        break;
      if (received += value.byteLength, received > maxBytes)
        return { tooLarge: !0 };
      text += decoder.decode(value, { stream: !0 });
    }
  } finally {
    reader.releaseLock();
  }
  return { tooLarge: !1, text: text + decoder.decode() };
}
var MAX_BATCH_SIZE = 100;

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/sessionEventStore.js
async function streamIdPrefix(sessionId) {
  if (!crypto.subtle)
    return crypto.randomUUID().slice(0, 24);
  let digest = await crypto.subtle.digest("SHA-256", (/* @__PURE__ */ new TextEncoder()).encode(sessionId)), hex = Array.from(new Uint8Array(digest, 0, 9), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(12, 15)}-8${hex.slice(15)}-`;
}
function toTransportId(storedId, prefix) {
  if (prefix !== void 0 && !storedId?.startsWith(prefix))
    return;
  return storedId?.endsWith("-000000000000") ? "_GET_stream" : storedId?.slice(prefix?.length);
}
function sessionEventStore(store, getSessionId) {
  let cached, getPrefix = () => {
    let sessionId = getSessionId();
    if (sessionId === void 0)
      return;
    if (cached?.sessionId !== sessionId)
      cached = { sessionId, prefix: streamIdPrefix(sessionId) };
    return cached.prefix;
  };
  return {
    ready: getPrefix,
    newStreamId: () => getSessionId() === void 0 ? crypto.randomUUID() : crypto.randomUUID().slice(-12),
    async storeEvent(streamId, message) {
      let prefix = getPrefix();
      if (prefix === void 0)
        return store.storeEvent(streamId, message);
      return store.storeEvent(await prefix + (streamId === "_GET_stream" ? "000000000000" : streamId), message);
    },
    get getStreamIdForEventId() {
      if (!store.getStreamIdForEventId)
        return;
      return async (eventId) => toTransportId(await store.getStreamIdForEventId?.(eventId), await getPrefix());
    },
    async replayEventsAfter(lastEventId, { send }) {
      let prefix = await getPrefix(), replayed = !1, detached = !1, storedId = await store.replayEventsAfter(lastEventId, {
        send: (eventId, message) => {
          if (detached)
            return Promise.resolve();
          return replayed = !0, send(eventId, message);
        }
      }), streamId = toTransportId(storedId, prefix);
      if (detached = streamId === void 0, !detached || replayed)
        return streamId;
      return storedId === "_GET_stream" ? storedId : "";
    }
  };
}
var STANDALONE_STREAM_ID = "_GET_stream";

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/sseKeepAlive.js
function armSseKeepAlive(intervalMs, onTick) {
  if (!Number.isFinite(intervalMs) || intervalMs < 1)
    return;
  let timer = setInterval(onTick, Math.min(intervalMs, 2147483647));
  return timer.unref?.(), timer;
}
var DEFAULT_SSE_KEEP_ALIVE_MS = 15000;

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/webStandardStreamableHttp.js
class WebStandardStreamableHTTPServerTransport {
  constructor(options = {}) {
    this._started = !1, this._hasHandledRequest = !1, this._streamMapping = /* @__PURE__ */ new Map, this._requestToStreamMapping = /* @__PURE__ */ new Map, this._resumableStreams = /* @__PURE__ */ new Set, this._requestResponseMap = /* @__PURE__ */ new Map, this._initialized = !1, this._enableJsonResponse = !1, this._standaloneSseStreamId = STANDALONE_STREAM_ID, this._closed = !1, this.sessionIdGenerator = options.sessionIdGenerator, this._enableJsonResponse = options.enableJsonResponse ?? !1, this._eventStore = options.eventStore ? sessionEventStore(options.eventStore, () => this.sessionId) : void 0, this._onsessioninitialized = options.onsessioninitialized, this._onsessionclosed = options.onsessionclosed, this._allowedHosts = options.allowedHosts, this._allowedOrigins = options.allowedOrigins, this._enableDnsRebindingProtection = options.enableDnsRebindingProtection ?? !1, this._retryInterval = options.retryInterval, this._keepAliveMs = options.keepAliveMs ?? DEFAULT_SSE_KEEP_ALIVE_MS, this._maxRequestBodySize = resolveMaxRequestBodySize(options.maxRequestBodySize);
  }
  startKeepAlive(controller, encoder) {
    if (this._closed)
      return;
    let timer = armSseKeepAlive(this._keepAliveMs, () => {
      try {
        controller.enqueue(encoder.encode(`: keepalive

`));
      } catch {
        if (timer !== void 0)
          clearInterval(timer);
      }
    });
    return timer;
  }
  async start() {
    if (this._started)
      throw Error("Transport already started");
    this._started = !0;
  }
  createJsonErrorResponse(status, code, message, options) {
    let error = { code, message };
    if (options?.data !== void 0)
      error.data = options.data;
    return new Response(JSON.stringify({
      jsonrpc: "2.0",
      error,
      id: null
    }), {
      status,
      headers: {
        "Content-Type": "application/json",
        ...options?.headers
      }
    });
  }
  validateRequestHeaders(req) {
    if (!this._enableDnsRebindingProtection)
      return;
    if (this._allowedHosts && this._allowedHosts.length > 0) {
      let hostHeader = req.headers.get("host");
      if (!hostHeader || !this._allowedHosts.includes(hostHeader)) {
        let error = `Invalid Host header: ${hostHeader}`;
        return this.onerror?.(Error(error)), this.createJsonErrorResponse(403, -32000, error);
      }
    }
    if (this._allowedOrigins && this._allowedOrigins.length > 0) {
      let originHeader = req.headers.get("origin");
      if (originHeader && !this._allowedOrigins.includes(originHeader)) {
        let error = `Invalid Origin header: ${originHeader}`;
        return this.onerror?.(Error(error)), this.createJsonErrorResponse(403, -32000, error);
      }
    }
    return;
  }
  async handleRequest(req, options) {
    if (this._closed)
      return this.createJsonErrorResponse(404, -32001, "Session not found");
    if (!this.sessionIdGenerator && this._hasHandledRequest)
      throw Error("Stateless transport cannot be reused across requests. Create a new transport per request.");
    this._hasHandledRequest = !0;
    let validationError = this.validateRequestHeaders(req);
    if (validationError)
      return validationError;
    switch (req.method) {
      case "POST":
        return this.handlePostRequest(req, options);
      case "GET":
        return this.handleGetRequest(req);
      case "DELETE":
        return this.handleDeleteRequest(req);
      default:
        return this.handleUnsupportedRequest();
    }
  }
  async writePrimingEvent(controller, encoder, streamId, protocolVersion) {
    if (!this._eventStore)
      return;
    if (protocolVersion < "2025-11-25")
      return;
    let primingEventId = await this._eventStore.storeEvent(streamId, {}), primingEvent = `id: ${primingEventId}
data: 

`;
    if (this._retryInterval !== void 0)
      primingEvent = `id: ${primingEventId}
retry: ${this._retryInterval}
data: 

`;
    controller.enqueue(encoder.encode(primingEvent)), this._resumableStreams.add(streamId);
  }
  async handleGetRequest(req) {
    if (!req.headers.get("accept")?.includes("text/event-stream"))
      return this.onerror?.(Error("Not Acceptable: Client must accept text/event-stream")), this.createJsonErrorResponse(406, -32000, "Not Acceptable: Client must accept text/event-stream");
    let sessionError = this.validateSession(req);
    if (sessionError)
      return sessionError;
    let protocolError = this.validateProtocolVersion(req);
    if (protocolError)
      return protocolError;
    if (this._eventStore) {
      let lastEventId = req.headers.get("last-event-id");
      if (lastEventId)
        return this.replayEvents(lastEventId);
    }
    if (this._streamMapping.get(this._standaloneSseStreamId) !== void 0)
      return this.onerror?.(Error("Conflict: Only one SSE stream is allowed per session")), this.createJsonErrorResponse(409, -32000, "Conflict: Only one SSE stream is allowed per session");
    let encoder = /* @__PURE__ */ new TextEncoder, streamController, keepAliveTimer = void 0, readable = new ReadableStream({
      start: (controller) => {
        streamController = controller;
      },
      cancel: () => {
        if (keepAliveTimer !== void 0)
          clearInterval(keepAliveTimer);
        if (this._streamMapping.get(this._standaloneSseStreamId)?.controller === streamController)
          this._streamMapping.delete(this._standaloneSseStreamId);
      }
    }), headers = {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    };
    if (this.sessionId !== void 0)
      headers["mcp-session-id"] = this.sessionId;
    return this._streamMapping.set(this._standaloneSseStreamId, {
      controller: streamController,
      encoder,
      cleanup: () => {
        if (keepAliveTimer !== void 0)
          clearInterval(keepAliveTimer);
        this._streamMapping.delete(this._standaloneSseStreamId);
        try {
          streamController.close();
        } catch {}
      }
    }), keepAliveTimer = this.startKeepAlive(streamController, encoder), new Response(readable, { headers });
  }
  async replayEvents(lastEventId) {
    if (!this._eventStore)
      return this.onerror?.(Error("Event store not configured")), this.createJsonErrorResponse(400, -32000, "Event store not configured");
    try {
      let streamId;
      if (this._eventStore.getStreamIdForEventId) {
        if (streamId = await this._eventStore.getStreamIdForEventId(lastEventId), !streamId)
          return this.onerror?.(Error("Invalid event ID format")), this.createJsonErrorResponse(400, -32000, "Invalid event ID format");
        if (this._streamMapping.get(streamId) !== void 0)
          return this.onerror?.(Error("Conflict: Stream already has an active connection")), this.createJsonErrorResponse(409, -32000, "Conflict: Stream already has an active connection");
      }
      let headers = {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no"
      };
      if (this.sessionId !== void 0)
        headers["mcp-session-id"] = this.sessionId;
      let encoder = /* @__PURE__ */ new TextEncoder, streamController, keepAliveTimer = void 0, replayedStreamId = void 0, cancelled = !1, readable = new ReadableStream({
        start: (controller) => {
          streamController = controller;
        },
        cancel: () => {
          if (cancelled = !0, keepAliveTimer !== void 0)
            clearInterval(keepAliveTimer);
          if (replayedStreamId !== void 0 && this._streamMapping.get(replayedStreamId)?.controller === streamController)
            this._streamMapping.delete(replayedStreamId);
        }
      }), replayedEventIds = /* @__PURE__ */ new Set;
      if (replayedStreamId = await this._eventStore.replayEventsAfter(lastEventId, {
        send: async (eventId, message) => {
          if (!this.writeSSEEvent(streamController, encoder, message, eventId)) {
            this.onerror?.(Error("Failed replay events"));
            try {
              streamController.close();
            } catch {}
          } else
            replayedEventIds.add(eventId);
        }
      }), this._closed || cancelled) {
        try {
          streamController.close();
        } catch {}
        return this.createJsonErrorResponse(404, -32001, "Session not found");
      }
      if (replayedStreamId === void 0)
        return this.onerror?.(Error("Unknown stream for event ID")), this.createJsonErrorResponse(400, -32000, "Unknown stream for event ID");
      return this._streamMapping.get(replayedStreamId)?.cleanup(), this._streamMapping.set(replayedStreamId, {
        controller: streamController,
        encoder,
        replayedEventIds,
        cleanup: () => {
          if (keepAliveTimer !== void 0)
            clearInterval(keepAliveTimer);
          this._streamMapping.delete(replayedStreamId);
          try {
            streamController.close();
          } catch {}
        }
      }), this._resumableStreams.add(replayedStreamId), keepAliveTimer = this.startKeepAlive(streamController, encoder), new Response(readable, { headers });
    } catch (error) {
      return this.onerror?.(error), this.createJsonErrorResponse(500, -32000, "Error replaying events");
    }
  }
  writeSSEEvent(controller, encoder, message, eventId) {
    try {
      let eventData = `event: message
`;
      if (eventId)
        eventData += `id: ${eventId}
`;
      return eventData += `data: ${JSON.stringify(message)}

`, controller.enqueue(encoder.encode(eventData)), !0;
    } catch (error) {
      return this.onerror?.(error), !1;
    }
  }
  handleUnsupportedRequest() {
    return this.onerror?.(Error("Method not allowed.")), new Response(JSON.stringify({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Method not allowed."
      },
      id: null
    }), {
      status: 405,
      headers: {
        Allow: "GET, POST, DELETE",
        "Content-Type": "application/json"
      }
    });
  }
  async handlePostRequest(req, options) {
    try {
      let acceptHeader = req.headers.get("accept");
      if (!acceptHeader?.includes("application/json") || !acceptHeader.includes("text/event-stream"))
        return this.onerror?.(Error("Not Acceptable: Client must accept both application/json and text/event-stream")), this.createJsonErrorResponse(406, -32000, "Not Acceptable: Client must accept both application/json and text/event-stream");
      let ct = req.headers.get("content-type");
      if (!isJsonContentType(ct))
        return this.onerror?.(Error("Unsupported Media Type: Content-Type must be application/json")), this.createJsonErrorResponse(415, -32000, "Unsupported Media Type: Content-Type must be application/json");
      let requestInfo = {
        headers: Object.fromEntries(req.headers.entries()),
        url: new URL(req.url)
      }, rawMessage;
      if (options?.parsedBody !== void 0)
        rawMessage = options.parsedBody;
      else
        try {
          let body = await readRequestBody(req, this._maxRequestBodySize);
          if (body.tooLarge) {
            let message = requestBodyTooLargeMessage(this._maxRequestBodySize);
            return this.onerror?.(Error(message)), this.createJsonErrorResponse(413, -32000, message);
          }
          rawMessage = JSON.parse(body.text);
        } catch {
          return this.onerror?.(Error("Parse error: Invalid JSON")), this.createJsonErrorResponse(400, -32700, "Parse error: Invalid JSON");
        }
      if (Array.isArray(rawMessage) && rawMessage.length > MAX_BATCH_SIZE)
        return this.onerror?.(Error(`Invalid Request: Batch must not exceed ${MAX_BATCH_SIZE} messages`)), this.createJsonErrorResponse(400, -32600, `Invalid Request: Batch must not exceed ${MAX_BATCH_SIZE} messages`);
      let messages;
      try {
        if (Array.isArray(rawMessage))
          messages = rawMessage.map((msg) => JSONRPCMessageSchema.parse(msg));
        else
          messages = [JSONRPCMessageSchema.parse(rawMessage)];
      } catch {
        return this.onerror?.(Error("Parse error: Invalid JSON-RPC message")), this.createJsonErrorResponse(400, -32700, "Parse error: Invalid JSON-RPC message");
      }
      if (this._closed)
        return this.createJsonErrorResponse(404, -32001, "Session not found");
      let isInitializationRequest = messages.some(isInitializeRequest);
      if (isInitializationRequest) {
        if (this._initialized && this.sessionId !== void 0)
          return this.onerror?.(Error("Invalid Request: Server already initialized")), this.createJsonErrorResponse(400, -32600, "Invalid Request: Server already initialized");
        if (messages.length > 1)
          return this.onerror?.(Error("Invalid Request: Only one initialization request is allowed")), this.createJsonErrorResponse(400, -32600, "Invalid Request: Only one initialization request is allowed");
        if (this.sessionId = this.sessionIdGenerator?.(), this._initialized = !0, this.sessionId && this._onsessioninitialized)
          await Promise.resolve(this._onsessioninitialized(this.sessionId));
        if (this._eventStore)
          await this._eventStore.ready();
      }
      if (!isInitializationRequest) {
        let sessionError = this.validateSession(req);
        if (sessionError)
          return sessionError;
        let protocolError = this.validateProtocolVersion(req);
        if (protocolError)
          return protocolError;
      }
      if (this._closed)
        return this.createJsonErrorResponse(404, -32001, "Session not found");
      if (!messages.some(isJSONRPCRequest)) {
        for (let message of messages)
          this.onmessage?.(message, { authInfo: options?.authInfo, requestInfo });
        return new Response(null, { status: 202 });
      }
      let streamId = this._eventStore?.newStreamId() ?? crypto.randomUUID(), initRequest = messages.find((m) => isInitializeRequest(m)), clientProtocolVersion = initRequest ? initRequest.params.protocolVersion : req.headers.get("mcp-protocol-version") ?? DEFAULT_NEGOTIATED_PROTOCOL_VERSION;
      if (this._enableJsonResponse)
        return new Promise((resolve) => {
          this._streamMapping.set(streamId, {
            resolveJson: resolve,
            cleanup: () => {
              this._streamMapping.delete(streamId);
            }
          });
          for (let message of messages)
            if (isJSONRPCRequest(message))
              this._requestToStreamMapping.set(message.id, streamId);
          for (let message of messages)
            this.onmessage?.(message, { authInfo: options?.authInfo, requestInfo });
        });
      let encoder = /* @__PURE__ */ new TextEncoder, streamController, keepAliveTimer = void 0, readable = new ReadableStream({
        start: (controller) => {
          streamController = controller;
        },
        cancel: () => {
          if (keepAliveTimer !== void 0)
            clearInterval(keepAliveTimer);
          if (this._streamMapping.get(streamId)?.controller === streamController)
            this._streamMapping.delete(streamId);
        }
      }), headers = {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no"
      };
      if (this.sessionId !== void 0)
        headers["mcp-session-id"] = this.sessionId;
      for (let message of messages)
        if (isJSONRPCRequest(message))
          this._streamMapping.set(streamId, {
            controller: streamController,
            encoder,
            cleanup: () => {
              if (keepAliveTimer !== void 0)
                clearInterval(keepAliveTimer);
              this._streamMapping.delete(streamId);
              try {
                streamController.close();
              } catch {}
            }
          }), this._requestToStreamMapping.set(message.id, streamId);
      try {
        await this.writePrimingEvent(streamController, encoder, streamId, clientProtocolVersion);
        for (let message of messages) {
          let closeSSEStream, closeStandaloneSSEStream;
          if (isJSONRPCRequest(message) && this._eventStore && clientProtocolVersion >= "2025-11-25")
            closeSSEStream = () => {
              this.closeSSEStream(message.id);
            }, closeStandaloneSSEStream = () => {
              this.closeStandaloneSSEStream();
            };
          this.onmessage?.(message, { authInfo: options?.authInfo, requestInfo, closeSSEStream, closeStandaloneSSEStream });
        }
      } catch (error) {
        this._streamMapping.get(streamId)?.cleanup(), this._resumableStreams.delete(streamId);
        for (let message of messages)
          if (isJSONRPCRequest(message))
            this._requestToStreamMapping.delete(message.id);
        throw error;
      }
      if (this._streamMapping.get(streamId)?.controller === streamController)
        keepAliveTimer = this.startKeepAlive(streamController, encoder);
      return new Response(readable, { status: 200, headers });
    } catch (error) {
      return this.onerror?.(error), this.createJsonErrorResponse(400, -32700, "Parse error", { data: String(error) });
    }
  }
  async handleDeleteRequest(req) {
    let sessionError = this.validateSession(req);
    if (sessionError)
      return sessionError;
    let protocolError = this.validateProtocolVersion(req);
    if (protocolError)
      return protocolError;
    try {
      return await Promise.resolve(this._onsessionclosed?.(this.sessionId)), new Response(null, { status: 200 });
    } finally {
      await this.close();
    }
  }
  validateSession(req) {
    if (this.sessionIdGenerator === void 0)
      return;
    if (!this._initialized)
      return this.onerror?.(Error("Bad Request: Server not initialized")), this.createJsonErrorResponse(400, -32000, "Bad Request: Server not initialized");
    let sessionId = req.headers.get("mcp-session-id");
    if (!sessionId)
      return this.onerror?.(Error("Bad Request: Mcp-Session-Id header is required")), this.createJsonErrorResponse(400, -32000, "Bad Request: Mcp-Session-Id header is required");
    if (sessionId !== this.sessionId)
      return this.onerror?.(Error("Session not found")), this.createJsonErrorResponse(404, -32001, "Session not found");
    return;
  }
  validateProtocolVersion(req) {
    let protocolVersion = req.headers.get("mcp-protocol-version");
    if (protocolVersion !== null && !SUPPORTED_PROTOCOL_VERSIONS.includes(protocolVersion))
      return this.onerror?.(Error(`Bad Request: Unsupported protocol version: ${protocolVersion} (supported versions: ${SUPPORTED_PROTOCOL_VERSIONS.join(", ")})`)), this.createJsonErrorResponse(400, -32000, `Bad Request: Unsupported protocol version: ${protocolVersion} (supported versions: ${SUPPORTED_PROTOCOL_VERSIONS.join(", ")})`);
    return;
  }
  async close() {
    if (this._closed)
      return;
    this._closed = !0, this._streamMapping.forEach(({ cleanup }) => {
      cleanup();
    }), this._streamMapping.clear(), this._requestResponseMap.clear(), this._resumableStreams.clear(), this.onclose?.();
  }
  closeSSEStream(requestId) {
    let streamId = this._requestToStreamMapping.get(requestId);
    if (!streamId)
      return;
    let stream = this._streamMapping.get(streamId);
    if (stream)
      stream.cleanup();
  }
  closeStandaloneSSEStream() {
    let stream = this._streamMapping.get(this._standaloneSseStreamId);
    if (stream)
      stream.cleanup();
  }
  async send(message, options) {
    let requestId = options?.relatedRequestId;
    if (isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message))
      requestId = message.id;
    if (requestId === void 0) {
      if (isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message))
        throw Error("Cannot send a response on a standalone SSE stream unless resuming a previous client request");
      let eventId;
      if (this._eventStore)
        eventId = await this._eventStore.storeEvent(this._standaloneSseStreamId, message);
      let standaloneSse = this._streamMapping.get(this._standaloneSseStreamId);
      if (standaloneSse === void 0)
        return;
      if (standaloneSse.controller && standaloneSse.encoder && (eventId === void 0 || !standaloneSse.replayedEventIds?.has(eventId)))
        this.writeSSEEvent(standaloneSse.controller, standaloneSse.encoder, message, eventId);
      return;
    }
    let streamId = this._requestToStreamMapping.get(requestId);
    if (!streamId)
      throw Error(`No connection established for request ID: ${String(requestId)}`);
    let stream = this._streamMapping.get(streamId);
    if (!this._enableJsonResponse) {
      let eventId;
      if (this._eventStore)
        eventId = await this._eventStore.storeEvent(streamId, message), stream = this._streamMapping.get(streamId);
      if (stream?.controller && stream?.encoder && (eventId === void 0 || !stream.replayedEventIds?.has(eventId))) {
        if (this.writeSSEEvent(stream.controller, stream.encoder, message, eventId) && eventId !== void 0)
          this._resumableStreams.add(streamId);
      }
    }
    if (isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message)) {
      this._requestResponseMap.set(requestId, message);
      let relatedIds = Array.from(this._requestToStreamMapping.entries()).filter(([_, sid]) => sid === streamId).map(([id]) => id);
      if (relatedIds.every((id) => this._requestResponseMap.has(id))) {
        if (!stream) {
          if (this._closed) {
            for (let id of relatedIds)
              this._requestResponseMap.delete(id), this._requestToStreamMapping.delete(id);
            return;
          }
          if (!this._enableJsonResponse && this._eventStore && this._resumableStreams.has(streamId)) {
            for (let id of relatedIds)
              this._requestResponseMap.delete(id), this._requestToStreamMapping.delete(id);
            this._resumableStreams.delete(streamId);
            return;
          }
          for (let id of relatedIds)
            this._requestResponseMap.delete(id), this._requestToStreamMapping.delete(id);
          throw Error(`No connection established for request ID: ${String(requestId)}`);
        }
        if (this._enableJsonResponse && stream.resolveJson) {
          let headers = {
            "Content-Type": "application/json"
          };
          if (this.sessionId !== void 0)
            headers["mcp-session-id"] = this.sessionId;
          let responses = relatedIds.map((id) => this._requestResponseMap.get(id));
          if (responses.length === 1)
            stream.resolveJson(new Response(JSON.stringify(responses[0]), { status: 200, headers }));
          else
            stream.resolveJson(new Response(JSON.stringify(responses), { status: 200, headers }));
        } else
          stream.cleanup();
        for (let id of relatedIds)
          this._requestResponseMap.delete(id), this._requestToStreamMapping.delete(id);
        this._resumableStreams.delete(streamId);
      }
    }
  }
}
var init_webStandardStreamableHttp = __esm(() => {
  init_mediaType();
  init_types();
});

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/streamableHttp.js
class StreamableHTTPServerTransport {
  constructor(options = {}) {
    this._requestContext = /* @__PURE__ */ new WeakMap, this._webStandardTransport = new WebStandardStreamableHTTPServerTransport(options), this._requestListener = getRequestListener(async (webRequest) => {
      let context = this._requestContext.get(webRequest);
      return this._webStandardTransport.handleRequest(webRequest, {
        authInfo: context?.authInfo,
        parsedBody: context?.parsedBody
      });
    }, { overrideGlobalObjects: !1 });
  }
  get sessionId() {
    return this._webStandardTransport.sessionId;
  }
  set onclose(handler) {
    this._webStandardTransport.onclose = handler;
  }
  get onclose() {
    return this._webStandardTransport.onclose;
  }
  set onerror(handler) {
    this._webStandardTransport.onerror = handler;
  }
  get onerror() {
    return this._webStandardTransport.onerror;
  }
  set onmessage(handler) {
    this._webStandardTransport.onmessage = handler;
  }
  get onmessage() {
    return this._webStandardTransport.onmessage;
  }
  async start() {
    return this._webStandardTransport.start();
  }
  async close() {
    return this._webStandardTransport.close();
  }
  async send(message, options) {
    return this._webStandardTransport.send(message, options);
  }
  async handleRequest(req, res, parsedBody) {
    let authInfo = req.auth;
    await getRequestListener(async (webRequest) => this._webStandardTransport.handleRequest(webRequest, {
      authInfo,
      parsedBody
    }), { overrideGlobalObjects: !1 })(req, res);
  }
  closeSSEStream(requestId) {
    this._webStandardTransport.closeSSEStream(requestId);
  }
  closeStandaloneSSEStream() {
    this._webStandardTransport.closeStandaloneSSEStream();
  }
}
var init_streamableHttp = __esm(() => {
  init_dist();
  init_webStandardStreamableHttp();
});

// server/cli.ts
import { readFileSync as readFileSync3 } from "node:fs";
import { basename, resolve } from "node:path";
import { createInterface } from "node:readline";

// src/lang/parser.ts
var IDENT = /[A-Za-z0-9_\-.]/;
function lexLine(src, line, diags) {
  let toks = [], i = 0, n = src.length, ident = () => {
    let s = i;
    while (i < n && IDENT.test(src[i]))
      i++;
    while (i > s && src[i - 1] === ".")
      i--;
    return src.slice(s, i);
  }, readString = () => {
    i++;
    let v = "";
    while (i < n) {
      let c = src[i];
      if (c === "\\" && i + 1 < n) {
        v += src[i + 1], i += 2;
        continue;
      }
      if (c === '"')
        return i++, { v, open: !1 };
      v += c, i++;
    }
    return { v, open: !0 };
  }, readValue = () => {
    if (src[i] === "[") {
      let s = i, depth = 0;
      while (i < n) {
        if (src[i] === "[")
          depth++;
        if (src[i] === "]") {
          if (depth--, depth === 0) {
            i++;
            break;
          }
        }
        i++;
      }
      return src.slice(s, i);
    }
    if (src[i] === '"') {
      let s = readString();
      return JSON.stringify(s.v);
    }
    let s = i;
    while (i < n && !/\s/.test(src[i]))
      i++;
    return src.slice(s, i);
  };
  while (i < n) {
    let c = src[i];
    if (c === " " || c === "\t") {
      i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "/")
      break;
    if (c === '"') {
      let s = readString();
      toks.push({ t: "str", v: s.v, open: s.open });
      continue;
    }
    let next = src[i + 1] ?? "", isSpaceAfter = next === "" || /\s/.test(next);
    if ((c === "+" || c === "-" || c === "*" || c === "/") && isSpaceAfter) {
      toks.push({ t: "op", v: c }), i++;
      continue;
    }
    if (c === "|") {
      toks.push({ t: "pipe" }), i++;
      continue;
    }
    if (c === ">") {
      toks.push({ t: "gt" }), i++;
      continue;
    }
    if (c === "#" || c === "@" || c === "^" || c === "+" || c === "!" || c === "?" || c === ":") {
      i++;
      let name = ident();
      if (!name) {
        if (i >= n)
          break;
        diags.push({ line, level: "warn", message: `stray '${c}' ignored` });
        continue;
      }
      let kind = { "#": "id", "@": "bind", "^": "field", "+": "trait", "!": "after", "?": "before", ":": "state" }[c];
      toks.push({ t: kind, v: name });
      continue;
    }
    if (c === "=") {
      i++, toks.push({ t: "def", v: i < n ? readValue() : "" });
      continue;
    }
    if (/[0-9]/.test(c) || c === "-" && /[0-9]/.test(next)) {
      let m = /^-?\d+(?:\.\d+)?(?:\.\.(-?\d+(?:\.\d+)?)?)?/.exec(src.slice(i));
      if (i += m[0].length, m[0].includes("..")) {
        let [a, b] = m[0].split("..");
        if (b !== "")
          toks.push({ t: "range", a: Number(a), b: Number(b) });
      } else
        toks.push({ t: "num", v: Number(m[0]) });
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let w = ident();
      if (src[i] === ":" && i + 1 < n && !/\s/.test(src[i + 1]))
        i++, toks.push({ t: "prop", k: w, v: readValue() });
      else if (src[i] === ":" && i + 1 >= n)
        i++;
      else
        toks.push({ t: "word", v: w });
      continue;
    }
    if (c === "[") {
      toks.push({ t: "word", v: readValue() });
      continue;
    }
    diags.push({ line, level: "warn", message: `unexpected '${c}' ignored` }), i++;
  }
  return toks;
}
function parse(text) {
  let diagnostics = [], lines = text.split(`
`), endsWithNewline = text.endsWith(`
`), roots = [], stack = [], placeAt = (node) => {
    while (stack.length && stack[stack.length - 1].indent >= node.indent)
      stack.pop();
    let parent = stack[stack.length - 1];
    if (parent)
      parent.children.push(node);
    else
      roots.push(node);
    stack.push(node);
  };
  for (let li = 0;li < lines.length; li++) {
    let raw = lines[li], lineNo = li + 1, partial = li === lines.length - 1 && !endsWithNewline;
    if (!raw.trim())
      continue;
    let indent = raw.length - raw.trimStart().length, body = raw.trim();
    if (body.startsWith("```")) {
      if (partial && body.length < 3)
        continue;
      let lang = body.slice(3).trim().toLowerCase() || "text", content = [], complete = !1, j = li + 1;
      for (;j < lines.length; j++) {
        let l = lines[j];
        if (l.trim() === "```") {
          complete = !0;
          break;
        }
        content.push(l.slice(Math.min(indent, l.length - l.trimStart().length)));
      }
      let fence = { lang, source: content.join(`
`), complete };
      while (stack.length && stack[stack.length - 1].indent >= indent)
        stack.pop();
      let owner = stack[stack.length - 1], node = {
        line: lineNo,
        indent,
        head: [],
        parts: [],
        fence,
        children: [],
        partial: !complete
      };
      if (owner && !owner.fence && FENCE_OWNERS.has(owner.type ?? "") && owner.children.length === 0)
        owner.fence = fence, owner.partial = owner.partial || !complete;
      else if (owner)
        owner.children.push(node);
      else
        roots.push(node);
      li = j;
      continue;
    }
    let toks = lexLine(body, lineNo, diagnostics);
    if (!toks.length)
      continue;
    let node = { line: lineNo, indent, head: [], parts: [], children: [], partial }, k = 0;
    if (toks[0].t === "word")
      node.type = toks[0].v, k = 1;
    else if (toks[0].t === "id" && toks[1]?.t === "gt")
      node.target = toks[0].v, k = 1;
    let cur = node.head;
    for (;k < toks.length; k++) {
      let tok = toks[k];
      if (tok.t === "gt") {
        let name = toks[k + 1];
        if (name && name.t === "word") {
          let part = { name: name.v, mods: [] };
          node.parts.push(part), cur = part.mods, k++;
        }
        continue;
      }
      cur.push(tok);
    }
    if (!node.type && !node.target && toks[0].t === "gt") {
      let parent = (() => {
        let s = stack.length - 1;
        while (s >= 0 && stack[s].indent >= indent)
          s--;
        return stack[s];
      })();
      if (parent) {
        parent.parts.push(...node.parts);
        continue;
      }
    }
    placeAt(node);
  }
  return { nodes: roots, diagnostics };
}
var FENCE_OWNERS = /* @__PURE__ */ new Set(["shader", "canvas", "chart", "data", "html", "json", "style", "logic"]);
function readExpr(toks, from) {
  let operand = (t) => {
    if (!t)
      return null;
    if (t.t === "num")
      return { k: "num", v: t.v };
    if (t.t === "field")
      return { k: "field", name: t.v };
    if (t.t === "id")
      return { k: "state", id: t.v };
    if (t.t === "str")
      return { k: "str", v: t.v };
    return null;
  }, first = operand(toks[from]);
  if (!first)
    return null;
  let terms = [first], ops = [], i = from + 1;
  while (toks[i]?.t === "op") {
    let rhs = operand(toks[i + 1]);
    if (!rhs) {
      i++;
      break;
    }
    ops.push(toks[i].v), terms.push(rhs), i += 2;
  }
  return { expr: fold(terms, ops), next: i };
}
function fold(terms, ops) {
  let t2 = [terms[0]], o2 = [];
  for (let i = 0;i < ops.length; i++) {
    let op = ops[i];
    if (op === "*" || op === "/")
      t2[t2.length - 1] = { k: "bin", op, a: t2[t2.length - 1], b: terms[i + 1] };
    else
      o2.push(op), t2.push(terms[i + 1]);
  }
  let e = t2[0];
  for (let i = 0;i < o2.length; i++)
    e = { k: "bin", op: o2[i], a: e, b: t2[i + 1] };
  return e;
}
function parseTemplate(s) {
  if (!s.includes("{"))
    return { k: "str", v: s };
  let parts = [], i = 0;
  while (i < s.length) {
    let open = s.indexOf("{", i);
    if (open < 0) {
      parts.push(s.slice(i));
      break;
    }
    if (open > i)
      parts.push(s.slice(i, open));
    let close = s.indexOf("}", open);
    if (close < 0) {
      if (/^\{\s*[#^\w(]/.test(s.slice(open)) && !/[\s;]$/.test(s))
        break;
      parts.push(s.slice(open));
      break;
    }
    let inner = s.slice(open + 1, close), toks = lexLine(inner, 0, []), r = readExpr(toks, 0);
    if (r)
      parts.push(r.expr);
    i = close + 1;
  }
  if (parts.every((p) => typeof p === "string"))
    return { k: "str", v: parts.join("") };
  return { k: "tpl", parts };
}

// src/lang/vocab/core.ts
var COMPONENTS = {
  card: { doc: "a surface with an optional title", parts: ["title", "body"] },
  section: { doc: "a titled group inside a card", parts: ["title"] },
  row: { doc: "horizontal stack" },
  col: { doc: "vertical stack" },
  grid: { doc: "grid, `cols:3`" },
  divider: { doc: "a hairline" },
  spacer: { doc: "pushes siblings apart" },
  text: { doc: "text; `size:` `tone:` `weight:`" },
  title: { doc: "a heading" },
  badge: { doc: "a small label" },
  icon: { doc: "an icon from the uniform set: `icon bed`" },
  avatar: { doc: "an image url, emoji or initials" },
  image: { doc: "an image, `src:` or a value" },
  stat: { doc: "a label over a big value" },
  kbd: { doc: "a key cap" },
  link: { doc: "a link, `href:`; external links open in a new tab" },
  button: { doc: "a button; `!action` or `?action`", parts: ["icon"] },
  toggle: { state: "boolean", doc: "a pressed/unpressed button" },
  switch: { state: "boolean", doc: "on/off switch", parts: ["thumb"] },
  checkbox: { state: "boolean", doc: "checkbox", parts: ["indicator"] },
  slider: { state: "number", doc: "slider, `1..14 =5`", parts: ["track", "thumb", "value"] },
  segmented: { state: "string", doc: "segmented control, `a | b | c`", parts: ["item", "indicator"] },
  select: { state: "string", doc: "select, `a | b | c`", parts: ["trigger", "popup", "item"] },
  tabs: { state: "string", doc: 'tabs; children `tab "Label"`', parts: ["list", "tab", "panel"] },
  tab: { doc: "a tab and its panel" },
  input: { state: "string", doc: "a text field" },
  rating: { state: "number", doc: "stars, `=4`", parts: ["star"] },
  meter: { doc: "a meter; its value is an expression 0..1 or `max:`", parts: ["track", "indicator"] },
  progress: { doc: "progress; value 0..1", parts: ["track", "indicator"] },
  popover: { state: "boolean", doc: "a trigger and a popup; `> popup :above`", parts: ["trigger", "popup"] },
  menu: { state: "boolean", doc: "a menu button; children are items", parts: ["trigger", "popup", "item"] },
  item: { doc: "an item in a menu or list" },
  panel: { state: "boolean", doc: "a panel shown while its #id is true; pair with +dismissable" },
  list: { state: "order", collection: !0, doc: "repeats its children per item of `@collection`", parts: ["item"] },
  shader: {
    escape: ["wgsl"],
    doc: "a WGSL fragment shader: `fn frag(uv: vec2f) -> vec4f`; uniforms u.time u.mouse u.res + every numeric #id",
    platforms: {
      web: ["native", "WebGPU; a poster when WebGPU is unavailable"],
      swiftui: ["degraded", "WGSL must be translated to MSL (naga/tint) and drawn in an MTKView"],
      gpui: ["degraded", "upstream gpui has no custom shader API: needs offscreen wgpu rendering to a texture, or a gpui fork"]
    }
  },
  canvas: {
    escape: ["js", "javascript"],
    doc: "a sandboxed draw script with a tiny draw API",
    platforms: {
      web: ["native", "OffscreenCanvas in a sandboxed Worker"],
      swiftui: ["degraded", "Canvas view; the script runs in JavaScriptCore"],
      gpui: ["degraded", "gpui canvas() paints paths, but the script needs an embedded JS engine (QuickJS)"]
    }
  },
  chart: {
    escape: ["vega-lite", "vegalite", "json"],
    doc: "a Vega-Lite spec; `@collection` fills its data",
    platforms: {
      web: ["native", "Vega-Lite via vega-embed"],
      swiftui: ["degraded", "Swift Charts covers line/bar/area/point marks; other specs need Vega in a web view"],
      gpui: ["degraded", "no chart library: Vega renders to SVG offscreen and is shown as a static image"]
    }
  },
  data: { escape: ["json"], doc: "`data @name` + a JSON fence: a collection" },
  html: {
    escape: ["html"],
    doc: "raw HTML",
    platforms: {
      web: ["native", "sanitized HTML"],
      swiftui: ["degraded", "a WKWebView island"],
      gpui: ["unsupported", "gpui has no web view; shown as its text"]
    }
  },
  json: { escape: ["json"], doc: "a raw widget-IR node in JSON" },
  style: {
    escape: ["css"],
    doc: "CSS scoped to this widget",
    platforms: {
      web: ["native", "scoped stylesheet"],
      swiftui: ["degraded", "only declarations that map to tokens (color, padding, radius, gap) apply"],
      gpui: ["degraded", "only declarations that map to tokens (color, padding, radius, gap) apply"]
    }
  },
  logic: {
    escape: ["js", "javascript"],
    doc: "sandboxed JS that may only read and write this widget's state",
    platforms: {
      web: ["native", "a Worker with no DOM and no network"],
      swiftui: ["degraded", "JavaScriptCore context with the same API"],
      gpui: ["degraded", "needs an embedded JS engine (QuickJS); not in ui-sdk-gpui"]
    }
  }
};
function defineComponents(family, defs) {
  for (let [k, v] of Object.entries(defs))
    COMPONENTS[k] = { family, ...COMPONENTS[k], ...v };
}
function defineTraits(defs) {
  for (let [k, v] of Object.entries(defs))
    TRAITS[k] = { ...TRAITS[k], ...v };
}
var FENCE_TYPES = {
  wgsl: "shader",
  "vega-lite": "chart",
  vegalite: "chart",
  css: "style",
  js: "logic",
  javascript: "logic",
  html: "html",
  json: "json"
}, TRAITS = {
  roving: {
    doc: "one Tab stop; arrows, Home and End move focus between children",
    sdk: "createRovingFocus",
    platforms: {
      web: ["native", "@ui-sdk/core createRovingFocus"],
      gpui: ["native", "ui-sdk-gpui RovingFocus"],
      swiftui: ["native", "focusable() + onKeyPress arrows"]
    }
  },
  typeahead: {
    doc: "type letters to jump to a child by its label",
    sdk: "createTypeahead",
    platforms: {
      web: ["native", "@ui-sdk/core createTypeahead"],
      gpui: ["native", "ui-sdk-gpui create_typeahead"],
      swiftui: ["degraded", "no native typeahead in custom stacks: onKeyPress + the same matcher"]
    }
  },
  sortable: {
    doc: "drag to reorder; Space picks up, arrows move, Space drops, Escape cancels",
    sdk: "createReorder",
    platforms: {
      web: ["native", "@ui-sdk/core createReorder"],
      gpui: ["native", "ui-sdk-gpui create_reorder"],
      swiftui: ["degraded", "List.onMove covers dragging; keyboard pick-up needs custom focus code"]
    }
  },
  dismissable: {
    doc: "Escape or a press outside closes it",
    sdk: "bindLayer",
    platforms: {
      web: ["native", "@ui-sdk/core bindLayer"],
      gpui: ["native", "ui-sdk-gpui push_layer"],
      swiftui: ["native", "popover/sheet dismissal"]
    }
  }
}, PLACEMENTS = {
  above: "top",
  below: "bottom",
  top: "top",
  bottom: "bottom",
  left: "left",
  right: "right",
  start: "start",
  end: "end"
}, STATES = /* @__PURE__ */ new Set([
  "checked",
  "unchecked",
  "open",
  "selected",
  "highlighted",
  "pressed",
  "hover",
  "focus",
  "disabled",
  "dragging",
  "moving",
  "empty"
]), STYLE_KEYS = /* @__PURE__ */ new Set([
  "tone",
  "size",
  "weight",
  "variant",
  "w",
  "h",
  "minw",
  "maxw",
  "minh",
  "maxh",
  "gap",
  "pad",
  "padx",
  "pady",
  "radius",
  "align",
  "justify",
  "cols",
  "bg",
  "fg",
  "grow",
  "wrap",
  "mono",
  "border",
  "shadow",
  "aspect",
  "opacity",
  "center"
]);
var FLAGS = /* @__PURE__ */ new Set(["grow", "wrap", "mono", "center"]), GLOBAL_FLAGS = /* @__PURE__ */ new Set(["multiple", "required", "disabled", "readonly", "vertical", "horizontal"]), pascal = (s) => s.replace(/(^|-)([a-z])/g, (_, __, c) => c.toUpperCase());
function componentPlatforms(type) {
  let d = COMPONENTS[type];
  if (!d)
    return { gpui: ["unsupported", `unknown component '${type}'`], swiftui: ["unsupported", `unknown component '${type}'`] };
  let out = { ...d.platforms ?? {} };
  if (d.sdk && !out.gpui)
    out.gpui = ["native", `ui-sdk-gpui ${pascal(d.sdk)}`];
  return out;
}
// src/lang/vocab/data.ts
var chartNotes = (swift, web = "Vega-Lite (compiled from the Jot line), drawn by the chart escape renderer") => ({
  web: ["native", web],
  swiftui: ["native", `Swift Charts: ${swift}`],
  gpui: ["degraded", "no chart library in ui-sdk-gpui: needs a chart painter (scales, axes and marks drawn as paths and quads in a gpui canvas()); until then the Vega-Lite spec renders to SVG offscreen and shows as a static image"]
}), defs = {
  table: {
    doc: 'a data grid over `@rows`; children `column "Name" ^field` (a column\'s own children are its cell template). Flags: `select` (checkbox column), props `sort:#s` `filter:#q` `limit:`, `h:` for a scrolling height; `!sort` `!select` `!activate` `!copy`. `table @people #picked select sort:#by filter:#q h:[360px]`',
    impl: "self",
    behaviors: ["createGridFocus", "byCell", "createCellRange", "byCellRange", "cellsToText", "createSelection", "createVirtualizer"],
    collection: !0,
    parts: ["header", "row", "cell", "selected"],
    platforms: {
      web: ["native", "Jot's own grid primitive (UI SDK has no table component) on @ui-sdk/core createGridFocus + createCellRange + createSelection + createVirtualizer"],
      swiftui: ["degraded", "SwiftUI Table (macOS/iPadOS) covers sortable columns and row selection; cell-range selection and TSV copy need custom focus code, and iPhone collapses it to the first column"],
      gpui: ["degraded", "no table in ui-sdk-gpui: a uniform_list of rows with the same grid focus, cell range and selection behaviors from ui-sdk-gpui; the sticky header and column widths are laid out by hand"]
    }
  },
  column: {
    a2ui: "TableColumn",
    doc: 'a table column: header text, then the cell\'s value; its own children are a cell template drawn per row. `align:end mono w:[120px]`. `column "Status" ^status` / `column "Done"` + child `checkbox ^done`',
    impl: "self",
    platforms: {
      web: ["native", "a column of the table grid"],
      swiftui: ["native", "TableColumn"],
      gpui: ["degraded", "a column in the drawn grid"]
    }
  },
  bars: {
    doc: "a bar chart: `x:` category, `y:` value; `color:field` groups (add `stack` to stack), `horizontal` flips it; `h:` height. `bars @sales x:month y:revenue color:region stack h:[220px]`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("BarMark (stacked/grouped with foregroundStyle(by:) and position(by:))")
  },
  lines: {
    doc: "a line chart: `x:` (dates, numbers or categories) and `y:`, `color:field` for one line per series. `lines @visits x:day y:count color:source`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("LineMark + PointMark")
  },
  area: {
    doc: "an area chart, like `lines`; `stack` stacks the series. `area @usage x:day y:gb color:plan stack`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("AreaMark (stacked with foregroundStyle(by:))")
  },
  scatter: {
    doc: "a scatter plot: `x:` `y:` numbers, `color:` series, `size:` a field for bubble size. `scatter @cars x:hp y:mpg color:origin`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("PointMark (symbolSize(by:) for size)")
  },
  donut: {
    doc: "a donut chart: `theta:` the value, `color:` the category (or `y:` / `x:`). `donut @share theta:value color:browser`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("SectorMark(angle:innerRadius:) (iOS 17 / macOS 14)")
  },
  histogram: {
    doc: "a histogram of one numeric field: `x:` the field, `bins:` how many. `histogram @orders x:total bins:20`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("BarMark over bins computed in Swift (Charts has no bin transform)")
  },
  sparkline: {
    doc: "a tiny line with no axes for a trend inline: `y:` the value (`x:` optional, else the row order); `area` fills under it. `sparkline @trend y:v tone:positive`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("LineMark with chartXAxis(.hidden) and chartYAxis(.hidden)")
  },
  heatmap: {
    doc: "a calendar heatmap: one square per day by week (columns) and weekday (rows), shaded by `y:`. `heatmap @days x:date y:count tone:positive`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("RectangleMark on week × weekday with a foregroundStyle gradient")
  },
  video: {
    doc: 'a video with native controls: `src:` the file, `poster:` a still, `captions:` a VTT track; flags `autoplay muted loop`; `!play` `!ended`. `video "Launch film" src:"/media/film.mp4" poster:"/media/film.jpg"`',
    impl: "self",
    platforms: {
      web: ["native", "the native <video> element with its controls"],
      swiftui: ["native", "AVKit VideoPlayer"],
      gpui: ["unsupported", "gpui has no video surface; shows the poster with a link to the file"]
    }
  },
  audio: {
    doc: 'an audio player: play/pause, a seek slider, time and mute; the first string is the title, a second the artist. `audio "Episode 12" "The data issue" src:"/media/ep12.mp3"`',
    impl: "self",
    behaviors: ["ui-slider"],
    platforms: {
      web: ["native", "a hidden <audio> driven by Jot buttons and a UI SDK ui-slider for seeking"],
      swiftui: ["native", "AVPlayer with a Slider and Buttons"],
      gpui: ["degraded", "the player UI draws (ui-sdk-gpui Slider and Buttons) but playback needs an audio crate (rodio) wired in"]
    }
  },
  empty: {
    doc: 'an empty state: a title, a description, `icon:`; children are its actions. `empty "No results" "Try another search" icon:search`',
    impl: "self",
    platforms: {
      web: ["native", "a status region with an icon, title and actions"],
      swiftui: ["native", "ContentUnavailableView"],
      gpui: ["native", "a centered stack of an icon, labels and buttons"]
    }
  },
  avatars: {
    doc: "an overlapping group of avatars from `@people` (each row's `avatar`/`photo`/`image` or its `name` initials), `max:4` then +N. `avatars @team max:4`",
    impl: "self",
    collection: !0,
    platforms: {
      web: ["native", "overlapping avatars in a labelled group"],
      swiftui: ["native", "an HStack with negative spacing of AsyncImage circles"],
      gpui: ["native", "ui-sdk-gpui Avatar elements with negative margins"]
    }
  },
  kv: {
    doc: 'a key/value list: children `item "Label" "value"` (or `item "Label" ^field`, or the item\'s own children as the value). `kv` + `item "Plan" "Pro"`',
    impl: "self",
    platforms: {
      web: ["native", "a <dl> of <dt>/<dd> pairs in two columns"],
      swiftui: ["native", "LabeledContent rows in a Form or Grid"],
      gpui: ["native", "a two-column grid of labels and values"]
    }
  }
};
defineComponents("data", defs);

// src/lang/vocab/lists.ts
defineComponents("lists", {
  combobox: {
    sdk: "combobox",
    collection: !0,
    parts: ["input", "popup", "item", "chip"],
    doc: 'type to filter, then choose: options from `a | b`, `item` children, `section "Group"` children or `@rows` (`^label`/`^name`); `multiple` shows chips, `creatable` offers the query; `!action` on choose. `combobox #fruit "Fruit" apple | banana | cherry !pick`',
    platforms: {
      swiftui: ["degraded", "no combobox: a TextField with a filtered List in a popover (iPhone: a sheet); `multiple` chips are a custom flow layout"]
    }
  },
  autocomplete: {
    sdk: "autocomplete",
    collection: !0,
    parts: ["input", "popup", "item"],
    doc: 'free text with suggestions (`a | b`, `item` children or `@rows`); the value is the text, `!action` on choosing a suggestion or Enter. `autocomplete #city "City" Lisbon | Porto | Faro !go`',
    platforms: {
      swiftui: ["degraded", "TextField + textInputSuggestions on macOS 15+; on iPhone a List under the field"]
    }
  },
  listbox: {
    sdk: "listbox",
    collection: !0,
    parts: ["item", "group"],
    doc: 'an inline list to choose one (or several with `multiple`); type to jump, `section "Group"` children group options. `listbox #size "Size" small | medium | large !pick`',
    platforms: {
      swiftui: ["native", "List(selection:) with Section; macOS has typeahead, iPhone has none"]
    }
  },
  command: {
    sdk: "command",
    parts: ["input", "item", "group"],
    doc: 'a command palette: a search field over `item "Label" icon:x shortcut:"mod+k" !action` children, grouped by `section "Group"`; running an item fires its `!action` (and the palette\'s). Works inline or in a dialog. `command "Search commands…"`',
    platforms: {
      swiftui: ["degraded", "a .searchable List in a sheet; shortcuts via .keyboardShortcut; no fuzzy ranking"]
    }
  },
  tree: {
    sdk: "tree",
    collection: !0,
    parts: ["item", "label"],
    doc: 'a tree: nested `item "Label"` children (`open` starts expanded) or `@rows` with a `children` field; arrows expand and collapse, `#id` holds the selection (or the checked values with `checks`); `+sortable` drags rows and nests them (createTreeReorder). `tree #file @files checks +sortable !open`',
    platforms: {
      swiftui: ["degraded", "OutlineGroup / List(children:) draws it; tri-state checks are custom Toggles; onMove can't nest, so +sortable only reorders siblings"]
    }
  },
  mention: {
    sdk: "trigger-menu",
    collection: !0,
    parts: ["input", "popup", "item"],
    doc: 'a message field where typing the trigger (`trigger:@`, default `@`) opens a menu of `@rows` or `item` children; a `section "/"` child adds a trigger of its own. `!action` on choose. `mention #msg "Message" trigger:@ @people !mention`',
    platforms: {
      swiftui: ["degraded", "TextEditor with a custom popover anchored at the caret (no caret-rect API on iOS: placed under the field)"]
    }
  },
  waterfall: {
    sdk: "waterfall",
    collection: !0,
    parts: ["row", "bar", "axis"],
    doc: "a timing waterfall over `@spans` rows with `^start` `^end` (ms) and `^label` (`^parent` nests); arrows move, Enter selects a span into `#id` and fires `!action`. `waterfall #span @spans !inspect`",
    platforms: {
      swiftui: ["degraded", "Swift Charts BarMark(xStart:xEnd:y:) draws it; no treegrid keyboard, rows don't collapse"]
    }
  },
  pagination: {
    sdk: "pagination",
    parts: ["item", "current"],
    doc: "page links with previous and next; `#id` holds the page (from 1), `pages:` the count (or `total:` and `size:`). `pagination #page pages:12 !page`",
    platforms: {
      swiftui: ["degraded", "no pagination control: an HStack of Buttons with the same range"]
    }
  },
  timeline: {
    sdk: "timeline",
    collection: !0,
    parts: ["item", "marker"],
    doc: 'events on a line: `event "Title" "detail" time:"9:41" status:current icon:check` children, or `@rows` (`^title` `^detail` `^time` `^status`); `horizontal` runs it sideways. `timeline "Activity"`',
    platforms: {
      swiftui: ["degraded", "a VStack with drawn markers and connectors; no roving focus between events"]
    }
  },
  event: { doc: 'an event on a timeline: `event "Deployed" "v2.4.1 is live" time:"2:32 PM" status:complete`' },
  stepper: {
    sdk: "stepper",
    parts: ["item", "panel", "indicator"],
    doc: 'steps in order: `step "Title" "desc"` children whose children are each step\'s panel, with Back and Next (`finish:"Place order"` on the last); `#id` holds the current step, `!action` on each change. `stepper #step`',
    platforms: {
      swiftui: ["degraded", "SwiftUI's Stepper is a +/- number control: a custom step header over a paged TabView"]
    }
  },
  step: { doc: 'a step of a stepper; its children are its panel: `step "Payment" "Card or wallet"`' }
});

// src/lang/vocab/base.ts
var both = (gpui, swiftui) => ({ gpui: ["native", gpui], swiftui: ["native", swiftui] });
defineComponents("layout", {
  card: { doc: 'a surface with an optional title and subtitle: `card "Stays" "3 nights" w:[420px]`', parts: ["title", "body"], platforms: both("a div with the house surface style", "a GroupBox / rounded background") },
  section: { doc: 'a titled group inside a card: `section "Network"`', parts: ["title"], platforms: both("div + title", "Section") },
  row: { doc: "horizontal stack: `row gap:2 align:between`", platforms: both("flex row div", "HStack") },
  col: { doc: "vertical stack: `col gap:1`", platforms: both("flex column div", "VStack") },
  grid: { doc: "a grid: `grid cols:3 gap:2`", platforms: both("taffy grid", "LazyVGrid / Grid") },
  stack: { doc: "children layered on top of each other (the last on top): `stack h:[200px]`", platforms: both("absolute children in a relative div", "ZStack") },
  wrap: { doc: "a row that wraps: `wrap gap:1` (tags, chips)", platforms: { gpui: ["native", "flex_wrap"], swiftui: ["degraded", "no wrapping HStack: a custom Layout (FlowLayout)"] } },
  divider: { doc: "a hairline: `divider` (or `divider vertical`)", sdk: "separator", platforms: both("ui-sdk-gpui Separator", "Divider") },
  spacer: { doc: 'pushes siblings apart: `row` → `text "a"`, `spacer`, `text "b"`', platforms: both("flex_grow div", "Spacer") }
});
defineComponents("content", {
  text: { doc: 'text, live: `text "{#n} left" size:sm tone:muted`', a2ui: "Text", basic: !0, platforms: both("text element", "Text") },
  title: { doc: 'a heading: `title "Aurora"`', platforms: both("text_xl", "Text .font(.title3)") },
  heading: { doc: 'a section heading: `heading "Recent"`', platforms: both("text_lg", "Text .font(.headline)") },
  caption: { doc: 'small secondary text: `caption "Updated 2m ago"`', platforms: both("text_xs muted", "Text .font(.caption)") },
  code: { doc: 'inline code: `code "npm i jot"`', platforms: both("mono text", "Text .monospaced()") },
  badge: { doc: 'a small label: `badge "New" tone:accent icon:sparkle`', platforms: both("div pill", "Text in a Capsule") },
  icon: { doc: "an icon from the uniform set: `icon bed` (or `icon ^kind`)", a2ui: "Icon", basic: !0, platforms: both("svg path", "Image(systemName:) mapped") },
  avatar: { doc: 'an image url, emoji or initials: `avatar ^photo` / `avatar "Zach Sents"`', sdk: "avatar", platforms: { gpui: ["native", "ui-sdk-gpui Avatar"], swiftui: ["native", "AsyncImage in a Circle"] } },
  image: { doc: 'an image: `image src:^url aspect:[16/9] alt:"Lisbon"`', a2ui: "Image", basic: !0, platforms: both("img()", "AsyncImage") },
  stat: { doc: 'a label over a big value: `stat "Revenue" "$12.4k" delta:4.2`', platforms: both("two texts", "VStack of Texts") },
  kbd: { doc: 'a key cap: `kbd "⌘K"`', platforms: both("bordered mono text", "Text in a bordered RoundedRectangle") },
  link: { doc: 'a link; external links open in a new tab: `link "Docs" href:"https://ui-sdk.dev"`', platforms: { gpui: ["native", "a pressable text that opens the URL"], swiftui: ["native", "Link"] } },
  item: { doc: 'an item in a menu, list, accordion or tree: `item "Copy" icon:copy !copy`', platforms: both("a row", "a row / Button") }
});
defineComponents("controls", {
  button: { doc: 'a button; `!action` reports, `?action` waits for approval, `toggles:#id` flips a boolean, `inc:#n` steps a number: `button "Save" tone:accent !save` / `button icon:trash label:"Delete" ?delete`', sdk: "button", a2ui: "Button", basic: !0, parts: ["icon"], platforms: both("ui-sdk-gpui Button", "Button") },
  tabs: { doc: 'tabs: `tabs #view` with `tab "Overview"` children whose children are the panel', sdk: "tabs", state: "string", a2ui: "Tabs", basic: !0, parts: ["list", "tab", "panel"], platforms: both("ui-sdk-gpui Tabs", "TabView(.page) or a segmented Picker + content") },
  tab: { doc: 'one tab and its panel: `tab "Activity" icon:bell badge:3`', platforms: both("ui-sdk-gpui Tabs tab", "a tab item") },
  meter: { doc: 'a meter, 0..1 or `max:`: `meter ^price / 400` / `meter #cpu max:100 "CPU"`', sdk: "meter", parts: ["track", "indicator"], platforms: both("ui-sdk-gpui Meter", "Gauge(.linearCapacity)") },
  progress: { doc: "progress, 0..1 (or a percentage); no value is indeterminate: `progress #pct / 100 tone:accent`", sdk: "progress", parts: ["track", "indicator"], platforms: both("ui-sdk-gpui Progress", "ProgressView") },
  popover: { doc: 'a trigger and a popup of any content: `popover "Filters" icon:settings > popup :below`', sdk: "popover", state: "boolean", parts: ["trigger", "popup"], platforms: { gpui: ["native", "ui-sdk-gpui Popover"], swiftui: ["degraded", "iPhone presents popovers as sheets unless presentationCompactAdaptation(.popover)"] } },
  menu: { doc: 'a menu button; children are `item`s (nested items are submenus), `divider`s, `checkbox` items: `menu icon:more label:"Actions"`', sdk: "menu", state: "boolean", parts: ["trigger", "popup", "item"], platforms: both("ui-sdk-gpui Menu", "Menu") },
  panel: { doc: "a panel shown while its #id is true; pair with `+dismissable` and a `button toggles:#id`: `panel #help +dismissable > popup :below`", state: "boolean", platforms: both("a deferred overlay", "an overlay / popover") },
  list: { doc: "a list over `@collection`; its children repeat per row (`^field` reads it); stack behaviors: `list @todos +sortable +typeahead`", state: "order", collection: !0, a2ui: "List", basic: !0, parts: ["item"], platforms: both("a uniform_list with ui-sdk-gpui behaviors", "List / LazyVStack") }
});

// src/lang/vocab/forms.ts
var on = (sdk, swiftui, gpui) => ({
  web: ["native", `@ui-sdk/web ui-${sdk}`],
  ...gpui ? { gpui } : {},
  swiftui
});
defineComponents("forms", {
  input: {
    sdk: "input",
    a2ui: "TextField",
    basic: !0,
    state: "string",
    parts: ["icon"],
    platforms: on("input", ["native", "TextField; `kind:email` sets .keyboardType(.emailAddress) and .textContentType(.emailAddress)"]),
    doc: 'a one-line text field; `kind:email|url|tel|search`, `placeholder:`, `icon:`, `required` (validated inside a `field`); Enter fires its events: `input #email kind:email placeholder:"you@example.com" required`'
  },
  checkbox: {
    sdk: "checkbox",
    a2ui: "CheckBox",
    basic: !0,
    state: "boolean",
    parts: ["indicator"],
    platforms: on("checkbox", ["degraded", "Toggle(.checkbox) on macOS; iOS has no checkbox style, so a Toggle with a checkmark button style"]),
    doc: 'a checkbox with its label and an optional description; `^field` binds it to a row: `checkbox #terms "I agree to the terms" "Required to continue"`'
  },
  switch: {
    sdk: "switch",
    state: "boolean",
    parts: ["thumb"],
    platforms: on("switch", ["native", "Toggle (the switch style)"]),
    doc: 'an on/off switch beside its label: `switch #wifi "Wi-Fi" =on`'
  },
  slider: {
    sdk: "slider",
    a2ui: "Slider",
    basic: !0,
    state: "number",
    parts: ["track", "thumb", "value"],
    platforms: on("slider", ["native", "Slider(value:in:step:)"]),
    doc: 'a slider over a range with its value shown; `step:` `unit:`: `slider #nights 1..14 =5 "Nights"`'
  },
  select: {
    sdk: "select",
    state: "string",
    parts: ["trigger", "popup", "item"],
    platforms: on("select", ["native", "Picker(.menu)"]),
    doc: 'a select from options, children `item`s or a bound `@collection`; `multiple`, `placeholder:`, `> popup :above`: `select #room "Room" single | double | suite`'
  },
  segmented: {
    sdk: "segmented-control",
    state: "string",
    parts: ["item", "indicator"],
    platforms: on("segmented-control", ["native", "Picker(.segmented)"]),
    doc: "a segmented control; tone names as options draw swatches: `segmented #sort price | rating | distance`"
  },
  rating: {
    sdk: "rating",
    state: "number",
    parts: ["star"],
    platforms: on("rating", ["degraded", "no rating control: an HStack of star Buttons with .accessibilityAdjustableAction"]),
    doc: "stars; `max:` (5), `readonly`, or a value expression to show one: `rating #stars =4`"
  },
  toggle: {
    sdk: "toggle",
    state: "boolean",
    platforms: on("toggle", ["native", "Toggle(.button)"]),
    doc: 'a button that stays pressed; `icon:` for an icon-only one: `toggle #pin "Pin" icon:star`'
  },
  textarea: {
    sdk: "textarea",
    a2ui: "TextField",
    basic: !0,
    state: "string",
    platforms: on("textarea", ["native", "TextField(axis: .vertical) grows with its text (TextEditor when `rows:` is fixed)"]),
    doc: 'multi-line text that grows as you type (auto-resize); `placeholder:`, `rows:`, `max:` adds a character count, `required`; Cmd/Ctrl+Enter fires its events: `textarea #bio "Bio" placeholder:"A line about you" max:280`'
  },
  password: {
    sdk: "password-input",
    a2ui: "TextField",
    basic: !0,
    state: "string",
    parts: ["toggle"],
    platforms: on("password-input", ["degraded", "SecureField; the show/hide toggle swaps it for a TextField (SwiftUI has no reveal state on SecureField)"]),
    doc: 'a password field with a show/hide toggle; `new` asks password managers for a new password, `required`, `min:` a minimum length; Enter fires its events: `password #pw "Password" new required`'
  },
  number: {
    sdk: "number-input",
    state: "number",
    parts: ["decrement", "increment", "scrub"],
    platforms: on("number-input", ["degraded", "TextField(value:format:) beside a Stepper; no scrub gesture (a DragGesture on the label can add one)"]),
    doc: 'a number field with − and + buttons, arrow keys and a drag-to-scrub label; a range clamps it, `step:`, `unit:`: `number #qty "Quantity" 0..99 =1 step:1`'
  },
  otp: {
    sdk: "otp-input",
    state: "string",
    parts: ["slot"],
    platforms: on("otp-input", ["degraded", "no OTP control: one TextField with .textContentType(.oneTimeCode) drawn as boxes; autofill from Messages still works"]),
    doc: "a one-time code in boxes; `length:` (6), `letters` or `alphanumeric`; filling every box fires its events: `otp #code length:6 !verify`"
  },
  tokens: {
    sdk: "token-input",
    state: "order",
    parts: ["token"],
    platforms: on("token-input", ["degraded", "no token field on iOS (macOS has NSTokenField via NSViewRepresentable): chips in a flow layout before a TextField"]),
    doc: 'tag entry: type and press Enter or a comma to add a tag, Backspace or × removes one; its value is a list; options are the starting tags: `tokens #tags "Tags" design | research`'
  },
  file: {
    sdk: "file-input",
    parts: ["dropzone", "trigger", "list", "item"],
    platforms: on("file-input", ["degraded", "fileImporter(isPresented:allowedContentTypes:) behind a button, and dropDestination on iPad and Mac; iPhone has no drop zone"]),
    doc: 'files from a drop zone, a paste or the picker, listed with remove buttons; `accept:"image/*,.pdf"`, `multiple`, `max:` files, `size:` max bytes; its value is a list of { name size type }: `file #docs "Attachments" accept:".pdf,image/*" multiple`'
  },
  color: {
    sdk: "color-picker",
    state: "string",
    parts: ["area", "hue", "swatch", "input"],
    platforms: on("color-picker", ["degraded", "ColorPicker opens the system color panel; no inline area, hue slider or preset row"]),
    doc: 'a color picker: a saturation/brightness area, a hue slider, a hex input and presets (options, else a house palette); its value is hex: `color #brand "Brand" ="#3a63f0"`'
  },
  cropper: {
    sdk: "image-cropper",
    parts: ["viewport", "selection", "handle", "zoom"],
    platforms: on("image-cropper", ["degraded", "no cropper view: the image under a draggable, resizable overlay built from gestures; keyboard nudging needs focusable() + onKeyPress"]),
    doc: 'crop an image: drag or arrow-key the selection, resize from its handles, zoom, rotate and flip; `src:`, `aspect:1`, `circle`, `frame` (pan the image under a fixed frame); its value is the crop { x y width height rotation flipX flipY }: `cropper #crop src:"https://…/photo.jpg" aspect:1 circle`'
  },
  field: {
    sdk: "field",
    parts: ["label", "description", "error"],
    platforms: on("field", ["degraded", "LabeledContent in a Form, with the message as a Text below; no native constraint validation, so `required`/`kind:email` checks run in Swift"]),
    doc: 'labels, describes and validates the control inside it: errors show after a submit attempt or when you leave a filled field, from the browser\'s checks (`required`, `kind:email`) or from `error:"…"` / `error:#id`; a `?submit`/`!submit` button waits until every field is valid: `field "Email" "We never share it"` with `input #email kind:email required` inside'
  },
  fieldset: {
    sdk: "field-set",
    a2ui: "FieldSet",
    parts: ["legend", "description"],
    platforms: on("field-set", ["native", "Form Section with a header and footer"]),
    doc: 'groups fields under a legend and an optional description; `disabled:` disables every control in it: `fieldset "Shipping" "Where we send your order"` with `field`s inside'
  },
  label: {
    sdk: "label",
    platforms: on("label", ["native", "Text, or the title of a LabeledContent"]),
    doc: 'a form label; `for:#id` names that control and a press on it reaches it: `label "Plan" for:#plan`'
  },
  radio: {
    sdk: "radio-group",
    a2ui: "ChoicePicker",
    basic: !0,
    state: "string",
    parts: ["radio", "indicator"],
    platforms: on("radio-group", ["degraded", "Picker(.radioGroup) on macOS; iOS has no radio style, so Picker(.inline) in a Form"]),
    doc: 'one of several options, arrows move and check; options, or children `item "Label" "description" value:x`; `row` lays them out in a line: `radio #size "Size" s | m | l`'
  },
  checks: {
    sdk: "checkbox-group",
    a2ui: "ChoicePicker",
    basic: !0,
    state: "order",
    parts: ["checkbox", "indicator"],
    platforms: on("checkbox-group", ["degraded", "a ForEach of Toggle(.checkbox) on macOS, of checkmark rows on iOS"]),
    doc: 'several of several options; its value is the list checked, in option order; `=a` or `="a,b"` checks some at first, `row` lays them out in a line: `checks #days mon | tue | wed`'
  },
  toggles: {
    sdk: "toggle-group",
    state: "order",
    parts: ["item"],
    platforms: on("toggle-group", ["degraded", "an HStack of Toggle(.button)s sharing one value; no single tab stop or arrow keys"]),
    doc: "a row of toggle buttons with one tab stop; an option that names an icon draws it (named by its tooltip); one pressed (its value) or `multiple` (a list): `toggles #fmt bold | italic | underline multiple`"
  },
  date: {
    sdk: "date-picker",
    a2ui: "DateTimeInput",
    basic: !0,
    state: "string",
    parts: ["input", "trigger", "popup", "day"],
    platforms: on("date-picker", ["native", "DatePicker(.compact); `range` has no native control, so two compact pickers"]),
    doc: 'type a date or pick it from a calendar popup; `min:` `max:` (ISO dates), `range` for a start and end (a list), `> popup :above`; its value is an ISO date: `date #due "Due" =2026-12-24`'
  },
  dateinput: {
    sdk: "date-input",
    a2ui: "DateInput",
    state: "string",
    parts: ["segment"],
    platforms: on("date-input", ["degraded", "DatePicker(.field) on macOS; iOS has no segmented typing, so DatePicker(.compact)"]),
    doc: 'a date typed one segment at a time in the locale\'s order; `time` (or `granularity:minute`) adds the time; its value is ISO: `dateinput #birthday "Birthday"`'
  },
  time: {
    sdk: "time-input",
    a2ui: "TimeInput",
    state: "string",
    parts: ["segment"],
    platforms: on("time-input", ["native", "DatePicker(displayedComponents: .hourAndMinute)"]),
    doc: 'a time typed one segment at a time on the locale\'s clock; `cycle:24`, `seconds`; its value is 24-hour `HH:MM`: `time #at "Starts at" =09:30`'
  },
  calendar: {
    sdk: "calendar",
    state: "string",
    parts: ["day", "heading"],
    platforms: on("calendar", ["degraded", "DatePicker(.graphical) for one date, MultiDatePicker for `mode:multiple`; a range has no native control (custom grid)"]),
    doc: "a month grid; `mode:range` (a [start, end] list) or `mode:multiple` (a list), `months:2`, `min:` `max:`: `calendar #stay mode:range months:2`"
  }
});

// src/lang/vocab/overlays.ts
defineComponents("overlays", {
  dialog: {
    sdk: "dialog",
    state: "boolean",
    parts: ["trigger", "backdrop", "popup", "title", "body"],
    doc: 'a modal dialog: title, description, children are its body; opened by `trigger:"…"` or any `button toggles:#id`; a `button … close` or `!action` inside closes it. `dialog #edit "Edit profile" "Saved to your account" trigger:"Edit"`',
    platforms: {
      swiftui: ["native", ".sheet / .alert presentation; the body is a VStack, focus trapping is the system's"]
    }
  },
  alert: {
    sdk: "alert-dialog",
    state: "boolean",
    parts: ["trigger", "backdrop", "popup", "title", "confirm", "cancel"],
    doc: 'a confirm/cancel alert dialog; confirming fires its events (`?x` waits for approval). `alert #del "Delete file?" "This can\'t be undone" confirm:"Delete" tone:danger ?delete`',
    platforms: {
      swiftui: ["native", ".confirmationDialog / .alert with a destructive Button role"]
    }
  },
  drawer: {
    sdk: "drawer",
    state: "boolean",
    parts: ["trigger", "backdrop", "popup", "handle", "title", "body"],
    doc: 'a sheet from an edge (`side:bottom|right|left|top`), drag to dismiss, `snap:[0.5,1]` snap points; children are its body. `drawer #cart "Cart" side:right trigger:"Cart"`',
    platforms: {
      swiftui: ["degraded", "bottom: .sheet with .presentationDetents for snap points; side drawers have no system sheet and slide in as an overlay"]
    }
  },
  tooltip: {
    sdk: "tooltip",
    parts: ["popup"],
    doc: 'a hint on hover and keyboard focus, wrapping its single child (alone: an info button). `tooltip "Copy link"` + child `button icon:copy !copy`',
    platforms: {
      swiftui: ["degraded", ".help() on macOS; iOS has no hover tooltip, it shows on long press via .contextMenu preview"]
    }
  },
  hovercard: {
    sdk: "hover-card",
    parts: ["trigger", "popup"],
    doc: 'a link that previews its children in a card while the pointer rests on it. `hovercard "Ada Lovelace" href:"/people/ada"`',
    platforms: {
      swiftui: ["degraded", "macOS: .popover on hover via onHover; iOS has no hover, the link just follows"]
    }
  },
  toast: {
    sdk: "toast",
    state: "boolean",
    parts: ["popup", "title", "action"],
    doc: 'a notification that shows when its #id turns true (then resets it); `action:"Undo"` + `!undo`, `sticky`, `duration:6000`. `toast #saved "Saved" "Your changes are live" tone:positive`',
    platforms: {
      swiftui: ["degraded", "no system toast: an overlay banner with a timer and an accessibility announcement"]
    }
  },
  accordion: {
    sdk: "accordion",
    parts: ["item", "trigger", "panel"],
    doc: 'stacked disclosures: `item "Title"` children whose own children are the panel; `multiple`; `#open` holds the open titles. `accordion #open multiple =Shipping`',
    platforms: {
      swiftui: ["native", "DisclosureGroup per item (a Bool per item; single-open is managed by Jot)"]
    }
  },
  collapsible: {
    sdk: "collapsible",
    state: "boolean",
    parts: ["trigger", "panel"],
    doc: 'one disclosure: a trigger and a body that shows while #id is true. `collapsible #more "Show details"`',
    platforms: {
      swiftui: ["native", "DisclosureGroup(isExpanded:)"]
    }
  },
  carousel: {
    sdk: "carousel",
    state: "number",
    collection: !0,
    parts: ["slide", "prev", "next", "indicator"],
    doc: 'slides with previous/next, indicators and autoplay (`play:5` seconds, `loop`, `per:2`); children are slides, or one slide per row of `@collection`; `#page` from 1. `carousel @photos "Featured" play:5`',
    platforms: {
      swiftui: ["degraded", "TabView(.page) or a paging ScrollView; autoplay is a timer, indicators are the page dots"]
    }
  },
  nav: {
    sdk: "navigation-menu",
    parts: ["trigger", "popup", "link"],
    doc: 'site navigation: `item "Products"` children whose `link "Title" "Blurb" href:"…"` children open in a flyout; `link` children are top-level links. `nav "Main"`',
    platforms: {
      swiftui: ["degraded", "no flyout navigation bar: a Menu per item, or NavigationSplitView's sidebar"]
    }
  },
  menubar: {
    sdk: "menubar",
    parts: ["trigger", "popup", "item"],
    doc: 'an app menu bar: `menu "File"` children each holding `item "New" shortcut:"⌘N" !new`, `divider`, nested items (submenus), `checkbox` items. `menubar "App"`',
    platforms: {
      swiftui: ["degraded", "macOS: CommandMenu in the system menu bar; iOS: a row of Menu buttons"]
    }
  },
  toolbar: {
    sdk: "toolbar",
    parts: ["separator"],
    doc: 'a row of buttons, toggles, menus and `divider`s with one Tab stop and arrow keys between them (`vertical`). `toolbar "Formatting"`',
    platforms: {
      swiftui: ["degraded", "an HStack in .toolbar; one-tab-stop arrow navigation needs focusable() + onMoveCommand"]
    }
  },
  scroll: {
    sdk: "scroll-area",
    parts: ["scrollbar", "thumb"],
    doc: "a scrolling region with slim custom scrollbars; give it `h:`; `stick` keeps the end in view as content grows. `scroll h:[240px]`",
    platforms: {
      swiftui: ["native", "ScrollView (system scrollbars); `stick` is defaultScrollAnchor(.bottom)"]
    }
  },
  split: {
    sdk: "resizable",
    state: "order",
    parts: ["pane", "handle"],
    doc: "resizable panes: `pane` children with `size:30` (percent) `min:20` `collapse`; drag or arrow-key the handles (`vertical`); `!resize` on release, `#layout` holds the sizes. `split h:[280px]`",
    platforms: {
      swiftui: ["degraded", "HSplitView/VSplitView on macOS; iOS has no resizable split (NavigationSplitView columns are fixed)"]
    }
  },
  pane: {
    doc: 'one pane of a `split`: `pane "Files" size:30 min:20`; its children are the pane'
  }
});

// src/lang/vocab/element-traits.ts
var on2 = (helper, gpui, swiftui) => ({
  web: ["native", `@ui-sdk/core ${helper}`],
  gpui: ["native", `ui-sdk-gpui ${gpui}`],
  swiftui
}), el = (d) => ({ kind: "element", impl: "package", ...d });
defineTraits({
  dismissable: el({
    sdk: "bindLayer",
    doc: "Escape or a press outside sets its `#id` false (it hides while false) and fires its `!action` with the reason; joins the UI SDK layer stack, so a menu opened inside closes first. A `panel` binds its own layer: `card #tip =on +dismissable !dismissed`",
    platforms: on2("bindLayer", "push_layer (Escape and outside clicks dismiss the top layer)", ["native", ".onExitCommand + a tap-outside overlay; sheets and popovers dismiss natively"])
  }),
  trap: el({
    sdk: "keepFocus",
    impl: "self",
    doc: "a focus trap for a custom modal region: while it shows (its `#id` isn't false) focus moves in, Tab and Shift+Tab cycle inside, focus can't leave, and it returns to where it was when the region hides: `card #sheet =on +trap +dismissable`",
    platforms: {
      web: ["native", "Jot's own trap (Tab cycling + focusin guard) with @ui-sdk/core keepFocus to return focus; createPopup's modal focus trap only runs on a popup content part, and the tabbables/inertOutside helpers aren't exported"],
      gpui: ["native", "ui-sdk-gpui modal layer focus scope (FocusHandle trapping)"],
      swiftui: ["degraded", "no general focus trap: a .sheet/.fullScreenCover traps natively; an inline region uses @FocusState + .focusSection() on tvOS/macOS"]
    }
  }),
  float: el({
    sdk: "position",
    doc: "floats beside its anchor (the button that `toggles:` its #id, else its previous sibling), flipping and shifting at the viewport edges; `:above :below :left :right` pick the side; hides while its #id is false: `card #tip =off +float :right +dismissable`",
    platforms: on2("position", "anchored() with flip and shift", ["degraded", ".popover(attachmentAnchor:arrowEdge:) when the anchor is the trigger; arbitrary anchors need GeometryReader + overlay"])
  }),
  movable: el({
    sdk: "createMove",
    doc: 'drag it anywhere inside its parent, or focus it and press the arrows (Alt+arrows per the UI SDK; Shift for a big step); its offset binds to `#id` as `{x,y}`; Escape cancels a drag; `step:` snaps: `card "Note" #note +movable step:8 !moved`',
    platforms: on2("createMove", "create_move", ["degraded", "DragGesture + .offset; keyboard nudging needs .onMoveCommand (macOS) or custom focus code"])
  }),
  resizable: el({
    sdk: "createResize",
    doc: 'pull its right edge, bottom edge or corner (focusable handles; arrows resize, Shift for big steps, Escape cancels a drag); its size binds to `#id` as `{width,height}`: `card "Notes" #size +resizable !resized`',
    platforms: on2("createResize", "create_resize", ["degraded", "DragGesture on handle overlays + .frame; no keyboard resizing without custom focus code"])
  }),
  hold: el({
    sdk: "bindHold",
    doc: 'its `!action` fires only after a long press (pointer, or Space/Enter held; Escape cancels; the button fills over `delay:`); a short press just says "press and hold": `button "Delete project" tone:danger +hold delay:1200 !delete`',
    platforms: on2("bindHold", "bind_hold", ["native", ".onLongPressGesture(minimumDuration:) with a progress overlay; keyboard hold via .onKeyPress phases"])
  }),
  repeat: el({
    sdk: "bindRepeat",
    doc: 'steps once on press and keeps stepping while held (pointer or Space/Enter), each step doing its `inc:`/`dec:`/`set:` and firing its `!action`: `button icon:plus label:"More" inc:#qty +repeat`',
    platforms: on2("bindRepeat", "bind_repeat", ["degraded", "a Stepper repeats natively; a custom button needs a long-press + Timer loop"])
  }),
  pad: el({
    sdk: "createArea",
    doc: 'a 2D pad: press or drag to pick a point, or focus its thumb and use the arrows (Shift, PageUp/PageDown, Home/End); `#id` holds `{x,y}` from 0 to 1 (y grows upward); its `!action` fires when a gesture settles: `col #mix +pad label:"Mix" h:[180px] !mixed`',
    platforms: on2("createArea", "create_area", ["degraded", "a DragGesture on a shape + .accessibilityAdjustableAction for one axis; two axes need custom accessibility actions"])
  }),
  pan: el({
    sdk: "createViewport",
    doc: 'pans and zooms its content: drag empty space, scroll, pinch or Ctrl/Cmd+scroll; focus it and press + − 0 (and arrows); Space+drag pans from anywhere; `#id` holds `{x,y,zoom}`: `card "Floor plan" #view +pan h:[260px]`',
    platforms: on2("createViewport", "create_viewport", ["degraded", "ScrollView with .scrollPosition + MagnifyGesture; keyboard zoom needs custom commands"])
  }),
  connect: el({
    sdk: "createConnect",
    doc: 'children marked `port` can be wired: drag from one port to another, or focus a port, press Enter, pick a port with the arrows and press Enter (Escape cancels, Delete unplugs); `#id` holds `[{from,to}]`: `row #wires +connect` with `card "Prompt" port` children',
    platforms: on2("createConnect", "create_connect", ["degraded", "drag-to-connect with DragGesture + Canvas paths; keyboard connecting needs custom focus code"])
  }),
  spans: el({
    sdk: "createSpans",
    doc: 'ranges on tracks, like a schedule: drag empty track to draw, drag a span to move it, pull its ends to resize; focused span: arrows move, Shift+arrows resize, Up/Down change track, Delete removes; tracks are its options, spans its `@collection` (or `#id`) of `{id,track,start,end,title}`: `card "Rooms" @bookings +spans Atlas | Birch min:9 max:17 step:0.5 unit:h`',
    platforms: on2("createSpans", "create_spans", ["degraded", "absolute-positioned views with DragGestures per span; no keyboard model without custom focus code"])
  }),
  preview: el({
    sdk: "createPreview",
    doc: "its options preview before they're chosen: hover or arrow to an option and `#id` shows it, click/Enter/Space keeps it (firing `!action`), Escape or leaving puts it back; a press can slide across options: `row #font +preview Inter | Georgia | Menlo !font`",
    platforms: on2("createPreview", "create_preview", ["degraded", ".onHover (macOS/iPadOS pointer) + focus changes write a preview binding; no press-and-slide"])
  }),
  drag: el({
    sdk: "bindDrag",
    doc: 'a drag of the element (3px threshold, pointer captured, Escape cancels) fires its `!action` with `{dx,dy}` when it ends, and writes that to `#id`; focused, the arrows send 10px steps (Shift 50): `card "Drag me" #delta +drag !dragged`',
    platforms: on2("bindDrag", "bind_drag", ["native", "DragGesture(minimumDistance: 3) .onEnded; keyboard steps via .onMoveCommand / .onKeyPress"])
  }),
  fling: el({
    sdk: "createVelocityTracker + projectDistance + solveSpring + rubberBand (@ui-sdk/core/gesture)",
    doc: 'a card you throw sideways: momentum (velocity × projection) decides whether it flies off left or right or springs back, it rubber-bands past `limit:`, and a fling fires `!action` with the side and sets `#id`; Left/Right arrows fling, Escape springs back; it returns when `#id` is cleared: `card "Swipe me" #swiped +fling !swiped`',
    platforms: on2("gesture (createVelocityTracker, projectDistance, solveSpring, rubberBand)", "gesture::{VelocityTracker, project_distance, solve_spring, rubber_band}", ["native", "DragGesture predictedEndTranslation + .spring animation; keyboard via .onKeyPress"])
  }),
  shortcut: el({
    sdk: "registerShortcut (@ui-sdk/core/shortcuts), formatShortcut, ariaKeyshortcuts",
    doc: 'a page-wide keyboard shortcut that presses the element; `key:` takes `mod` (Cmd on Apple, Ctrl elsewhere) `shift alt`; it shows the keys (⌘K / Ctrl+K) and sets aria-keyshortcuts: `button "Search" +shortcut key:"mod+k" !search`',
    platforms: on2("registerShortcut", "keymap binding (KeyBinding + action)", ["native", '.keyboardShortcut("k", modifiers: .command)'])
  }),
  history: el({
    sdk: "createInputHistory",
    doc: 'ArrowUp/ArrowDown in its input bring back earlier entries, like a terminal; Enter records the entry (and fires `!action`) and clears the field: `input #cmd "Command" +history !run`',
    platforms: on2("createInputHistory", "create_input_history", ["degraded", "TextField + .onKeyPress(.upArrow/.downArrow) with the same history list"])
  }),
  undo: el({
    sdk: "createUndoStack + matchesShortcut",
    doc: 'Cmd/Ctrl+Z undoes and Shift+Cmd/Ctrl+Z (or Ctrl+Y) redoes the state changes made inside it (every #id and @collection of its children; a slider drag is one step); fires `!action` with `undo`/`redo`: `card "Editor" +undo`',
    platforms: on2("createUndoStack", "UndoStack", ["native", "UndoManager from @Environment(\\.undoManager), registered on each change"])
  }),
  persist: el({
    sdk: "createLocalStorage",
    doc: 'its `#id` (or `@collection`, or every #id inside it when it has none) is kept in localStorage and comes back after a reload, in every tab; `persist:"name"` picks the storage key: `switch #dark "Dark mode" +persist`',
    platforms: on2("createLocalStorage", "Storage (a JSON file in the app's data dir)", ["native", "@AppStorage / UserDefaults"])
  }),
  announce: el({
    sdk: "announce",
    doc: 'screen readers hear its text whenever it changes (polite; `tone:danger` or `urgent:true` is assertive): `text "{#count} results" +announce`',
    platforms: on2("announce", "announce (platform accessibility notification)", ["native", "AccessibilityNotification.Announcement(text).post()"])
  }),
  findable: el({
    sdk: "bindFindable + hiddenAttrs",
    doc: "while its `#id` is false it's hidden but searchable (hidden=until-found): the browser's find-in-page, or a link to an id inside it, finds the text, opens it and fires `!action`: `col #more =off +findable`",
    platforms: {
      web: ["native", "@ui-sdk/core bindFindable + hiddenAttrs (hidden=until-found, beforematch); a plain hidden fallback where unsupported"],
      gpui: ["unsupported", "gpui has no find-in-page; the content is just hidden"],
      swiftui: ["degraded", "no find-in-page for hidden views; .searchable must be wired to open it"]
    }
  }),
  collapse: el({
    sdk: "bindPanel",
    doc: "opens and closes with an animated height as its `#id` flips (a button with `toggles:#id` drives it; focus inside returns to that button when it closes); with `+findable` a closed one is searchable: `col #details =off +collapse`",
    platforms: on2("bindPanel", "bind_panel (animated height)", ["native", "if-shown content with .transition(.opacity.combined(with: .move)) and withAnimation"])
  }),
  avoidkeyboard: el({
    sdk: "bindAvoidKeyboard",
    doc: "a bar at the bottom lifts above the on-screen keyboard while a field has focus (it gets `data-keyboard` then): `row +avoidkeyboard` holding an input and a Send button",
    platforms: {
      web: ["native", "@ui-sdk/core bindAvoidKeyboard (visualViewport); a no-op on desktop"],
      gpui: ["unsupported", "desktop only: there is no on-screen keyboard"],
      swiftui: ["native", "SwiftUI's keyboard safe area does it by default (.ignoresSafeArea(.keyboard) opts out)"]
    }
  })
});

// src/lang/vocab/group-traits.ts
defineTraits({
  roving: {
    kind: "group",
    impl: "package",
    sdk: "createRovingFocus",
    doc: "one Tab stop; arrows, Home and End move focus between items (on by default in a group; `loop:false` stops at the ends): `list @rows +roving`",
    platforms: {
      web: ["native", "@ui-sdk/core createRovingFocus"],
      gpui: ["native", "ui-sdk-gpui RovingFocus"],
      swiftui: ["native", "focusable() items + onKeyPress arrows; a focusSection gives one Tab stop"]
    }
  },
  typeahead: {
    kind: "group",
    impl: "package",
    sdk: "createTypeahead, labelOf",
    doc: "type letters to jump to an item by its label: `list @people +typeahead`",
    platforms: {
      web: ["native", "@ui-sdk/core createTypeahead"],
      gpui: ["native", "ui-sdk-gpui create_typeahead"],
      swiftui: ["degraded", "List on macOS has type-select; custom stacks need onKeyPress + the same matcher"]
    }
  },
  sortable: {
    kind: "group",
    impl: "package",
    sdk: "createReorder (its createAutoScroll is on)",
    doc: "drag to reorder (scrolls at the edges); Space picks up, arrows move, Space drops, Escape cancels; Alt+Arrow moves one place: `list @tasks +sortable !reorder`",
    platforms: {
      web: ["native", "@ui-sdk/core createReorder"],
      gpui: ["native", "ui-sdk-gpui create_reorder"],
      swiftui: ["degraded", "List.onMove covers dragging; keyboard pick-up needs custom focus code"]
    }
  },
  select: {
    kind: "group",
    impl: "package",
    sdk: "createSelection",
    doc: "pick one item: click, Space or Enter selects; the value binds to `#id` (else `#<collection>_selected`), `:selected` styles it, `!action` gets it: `list #plan @plans +select !pick`",
    platforms: {
      web: ["native", "@ui-sdk/core createSelection; aria-selected on options"],
      gpui: ["native", "ui-sdk-gpui create_selection"],
      swiftui: ["native", "List(selection:) with a single optional binding"]
    }
  },
  multiselect: {
    kind: "group",
    impl: "package",
    sdk: "createSelection (multiple)",
    doc: "pick many: Ctrl/Cmd-click or Space toggles, Shift-click and Shift+Arrow select ranges, Ctrl/Cmd+A all, Escape clears; binds a list of values: `list #picked @files +multiselect`",
    platforms: {
      web: ["native", "@ui-sdk/core createSelection (multiple); aria-multiselectable"],
      gpui: ["native", "ui-sdk-gpui create_selection(multiple)"],
      swiftui: ["degraded", "List(selection: Set) is native on macOS (Shift/Cmd ranges); iOS needs edit mode for many"]
    }
  },
  grid: {
    kind: "group",
    impl: "package",
    sdk: "createGridFocus",
    doc: "2D arrow keys over items wrapped in rows (`cols:4`, else the measured columns); Home/End row ends, Ctrl+Home/End corners, PageUp/PageDown: `grid @photos +grid +multiselect cols:4`",
    platforms: {
      web: ["native", "@ui-sdk/core createGridFocus; replaces the group's roving focus"],
      gpui: ["native", "ui-sdk-gpui create_grid_focus"],
      swiftui: ["degraded", "LazyVGrid has no 2D keyboard model: onMoveCommand + @FocusState by row and column"]
    }
  },
  spatial: {
    kind: "group",
    impl: "package",
    sdk: "spatialMove, nearestInDirection",
    doc: "arrows move to the visually nearest item in that direction, for free layouts (wraps, masonry, boards): `wrap @tiles +spatial`",
    platforms: {
      web: ["native", "@ui-sdk/core spatialMove over measured rects"],
      gpui: ["native", "ui-sdk-gpui spatial_move"],
      swiftui: ["degraded", "native on tvOS (the focus engine is spatial); macOS/iOS need onKeyPress + the same nearest search"]
    }
  },
  transfer: {
    kind: "group",
    impl: "package",
    sdk: "createTransfer",
    doc: "drag or carry items between lists that share `group:name` (a kanban); Space picks up, arrows place, Left/Right change list, Alt+Arrow moves at once; both collections update and it's announced: `list @todo +transfer group:board !move`",
    platforms: {
      web: ["native", "@ui-sdk/core createTransfer, one per group name; needs @collection lists"],
      gpui: ["native", "ui-sdk-gpui create_transfer"],
      swiftui: ["degraded", "draggable()/dropDestination() move items between lists by pointer; keyboard carrying needs custom code"]
    }
  },
  lasso: {
    kind: "group",
    impl: "package",
    sdk: "createLasso",
    doc: "drag a rectangle from empty space to select the items it touches (Shift adds, Escape cancels); shares +multiselect's selection: `wrap @photos +multiselect +lasso`",
    platforms: {
      web: ["native", "@ui-sdk/core createLasso"],
      gpui: ["native", "ui-sdk-gpui create_lasso"],
      swiftui: ["degraded", "macOS List/Table rubber-band natively; custom layouts need a DragGesture + rect hit test"]
    }
  },
  virtual: {
    kind: "group",
    impl: "package",
    sdk: "createVirtualizer",
    doc: "render only the visible rows of a big `@collection` in a fixed-height list (10,000 rows stay fast); Home/End/PageUp/PageDown reach unrendered rows: `list @log +virtual h:[400px]`",
    platforms: {
      web: ["native", "@ui-sdk/core createVirtualizer; rows absolutely placed, measured, aria-setsize/posinset"],
      gpui: ["native", "ui-sdk-gpui create_virtualizer (gpui uniform_list/list)"],
      swiftui: ["native", "List / LazyVStack render lazily on their own"]
    }
  },
  stick: {
    kind: "group",
    impl: "package",
    sdk: "createStickToBottom",
    doc: "a log that follows new rows unless the reader scrolled up, with a jump-to-latest button: `list @messages +stick h:[320px]`",
    platforms: {
      web: ["native", "@ui-sdk/core createStickToBottom; new rows announced politely; a Jump to latest button when scrolled up"],
      gpui: ["native", "ui-sdk-gpui create_stick_to_bottom"],
      swiftui: ["native", "ScrollView + defaultScrollAnchor(.bottom) / scrollPosition; the jump button is a plain overlay"]
    }
  },
  wheel: {
    kind: "group",
    impl: "package",
    sdk: "bindScrollPicker (+ createSelection)",
    doc: "an iOS-style wheel picker: scroll, drag or arrow keys; the centered item is the value `#id`: `list #hour @hours +wheel`",
    platforms: {
      web: ["native", "@ui-sdk/core bindScrollPicker over the listbox"],
      gpui: ["native", "ui-sdk-gpui bind_scroll_picker"],
      swiftui: ["degraded", "Picker(.wheel) on iOS; macOS has no wheel style (a menu Picker)"]
    }
  },
  swipe: {
    kind: "group",
    impl: "package",
    sdk: "createSwipeActions",
    doc: 'swipe a row aside to reveal its actions (item children `row > actions`, or `button "…" swipe`); a full swipe runs the first; Left/Right on a row opens them, Escape closes: `list @mail +swipe`',
    platforms: {
      web: ["native", "@ui-sdk/core createSwipeActions (vertical lists)"],
      gpui: ["native", "ui-sdk-gpui create_swipe_actions"],
      swiftui: ["native", ".swipeActions(edge:allowsFullSwipe:) in a List; outside a List it degrades to a context menu"]
    }
  },
  editable: {
    kind: "group",
    impl: "package",
    sdk: "createInlineEdit",
    doc: "Enter, F2 or double-click edits an item's text in place (the `field:` prop, else the first `^field` it shows); Enter saves, Escape cancels, `!action` gets it: `list @files +editable field:name !rename`",
    platforms: {
      web: ["native", "@ui-sdk/core createInlineEdit; needs @collection rows"],
      gpui: ["native", "ui-sdk-gpui create_inline_edit"],
      swiftui: ["native", "a TextField swapped in with @FocusState, onSubmit saves, onExitCommand cancels"]
    }
  },
  recover: {
    kind: "group",
    impl: "package",
    sdk: "createFocusRecovery",
    doc: "when the focused item is removed, focus moves to its neighbor (on in every group; `recover:false` turns it off): `list @todos +recover`",
    platforms: {
      web: ["native", "@ui-sdk/core createFocusRecovery"],
      gpui: ["native", "ui-sdk-gpui create_focus_recovery"],
      swiftui: ["degraded", "@FocusState is reassigned by hand in onChange of the collection"]
    }
  },
  autoscroll: {
    kind: "group",
    impl: "package",
    sdk: "createAutoScroll",
    doc: "a drag near a scroller's edge scrolls it: on by default in +sortable/+transfer; +autoscroll adds it to +lasso and sets `edge:` and `speed:`: `list @rows +transfer +autoscroll edge:64`",
    platforms: {
      web: ["native", "@ui-sdk/core createAutoScroll (built into createReorder/createTransfer)"],
      gpui: ["native", "ui-sdk-gpui create_auto_scroll"],
      swiftui: ["degraded", "List drags autoscroll natively; custom ScrollView drags need a timer near the edge"]
    }
  }
});

// src/lang/defs.ts
function collectDefs(nodes, diags) {
  let defs = /* @__PURE__ */ new Map, walk = (list) => {
    for (let i = 0;i < list.length; i++) {
      let a = list[i];
      if (a.type === "def") {
        let name = a.head.find((t) => t.t === "word");
        if (name) {
          if (defs.has(name.v))
            diags.push({ line: a.line, level: "warn", message: `def ${name.v} redefined` });
          defs.set(name.v, a);
        }
        list.splice(i, 1), i--;
        continue;
      }
      walk(a.children);
    }
  };
  return walk(nodes), { defs };
}
function argToken(raw) {
  if (raw.startsWith("#"))
    return { t: "id", v: raw.slice(1) };
  if (raw.startsWith("^"))
    return { t: "field", v: raw.slice(1) };
  if (raw.startsWith('"'))
    try {
      return { t: "str", v: JSON.parse(raw), open: !1 };
    } catch {
      return { t: "str", v: raw.slice(1), open: !0 };
    }
  if (/^-?\d+(\.\d+)?$/.test(raw))
    return { t: "num", v: Number(raw) };
  return { t: "word", v: raw };
}
function argText(raw) {
  if (raw.startsWith("#") || raw.startsWith("^"))
    return `{${raw}}`;
  if (raw.startsWith('"'))
    try {
      return JSON.parse(raw);
    } catch {
      return raw.slice(1);
    }
  return raw;
}
var instanceSeq = 0;
function expandDefs(nodes, table, diags, depth = 0) {
  if (!table.defs.size)
    return nodes;
  let out = [];
  for (let a of nodes) {
    let def = a.type ? table.defs.get(a.type) : void 0;
    if (!def) {
      a.children = expandDefs(a.children, table, diags, depth), out.push(a);
      continue;
    }
    if (depth > 12) {
      diags.push({ line: a.line, level: "warn", message: `def ${a.type} nests too deep (does it use itself?)` });
      continue;
    }
    out.push(...instantiate(a, def, table, diags, depth));
  }
  return out;
}
function instantiate(inst, def, table, diags, depth) {
  let args = /* @__PURE__ */ new Map;
  for (let t of def.head)
    if (t.t === "prop")
      args.set(t.k, { raw: t.v });
  let strs = inst.head.filter((t) => t.t === "str");
  if (strs[0])
    args.set("text", { raw: JSON.stringify(strs[0].v) });
  if (strs[1])
    args.set("sub", { raw: JSON.stringify(strs[1].v) });
  let rootMods = [], declared = new Set(def.head.filter((t) => t.t === "prop").map((t) => t.k)), instId;
  for (let t of inst.head)
    if (t.t === "prop")
      if (STYLE_KEYS.has(t.k) && !declared.has(t.k))
        rootMods.push(t);
      else
        args.set(t.k, { raw: t.v });
    else if (t.t === "trait" || t.t === "after" || t.t === "before" || t.t === "state")
      rootMods.push(t);
    else if (t.t === "id")
      instId = t.v;
    else if (t.t === "word")
      rootMods.push(t);
  let prefix = instId ?? `${inst.type}${++instanceSeq}`, locals = /* @__PURE__ */ new Set, findLocals = (n) => {
    let first = n.head.findIndex((t) => t.t === "id");
    if (first >= 0 && n.head[first + 1]?.t !== "op")
      locals.add(n.head[first].v);
    n.children.forEach(findLocals);
  };
  def.children.forEach(findLocals);
  let rename = (id) => locals.has(id) ? `${prefix}_${id}` : id, subStr = (s) => s.replace(/\{\^([A-Za-z0-9_\-]+)\}/g, (m, k) => args.has(k) ? argText(args.get(k).raw) : m).replace(/#([A-Za-z0-9_\-]+)/g, (m, k) => locals.has(k) ? `#${rename(k)}` : m), subTok = (t) => {
    switch (t.t) {
      case "field":
        return args.has(t.v) ? argToken(args.get(t.v).raw) : t;
      case "id":
        return { t: "id", v: rename(t.v) };
      case "str":
        return { ...t, v: subStr(t.v) };
      case "prop": {
        let v = t.v;
        if (v.startsWith("^") && args.has(v.slice(1)))
          v = args.get(v.slice(1)).raw;
        else if (v.startsWith("#") && locals.has(v.slice(1)))
          v = `#${rename(v.slice(1))}`;
        else if (v.startsWith('"'))
          v = JSON.stringify(subStr(argText(v)));
        return { ...t, v };
      }
      default:
        return t;
    }
  }, clone = (n) => {
    if (n.type === "slot")
      return inst.children.map((c) => c);
    return [
      {
        ...n,
        line: n.line,
        head: n.head.map(subTok),
        parts: n.parts.map((p) => ({ name: p.name, mods: p.mods.map(subTok) })),
        fence: n.fence ? { ...n.fence, source: n.fence.source.replace(/\{\^([A-Za-z0-9_\-]+)\}/g, (m, k) => args.has(k) ? argText(args.get(k).raw) : m) } : void 0,
        children: n.children.flatMap(clone),
        partial: n.partial || inst.partial,
        key: `${inst.key ?? `n${inst.line}`}.${n.line}`,
        defOf: inst.type
      }
    ];
  }, hasSlot = (n) => n.type === "slot" || n.children.some(hasSlot), body = def.children.flatMap(clone);
  if (!def.children.some(hasSlot) && inst.children.length)
    if (body.length === 1)
      body[0].children.push(...inst.children);
    else
      body.push(...inst.children);
  if (body.length === 1) {
    if (body[0].head.push(...rootMods), body[0].parts.push(...inst.parts), instId && !body[0].head.some((t) => t.t === "id"))
      body[0].head.push({ t: "id", v: instId });
  } else if (rootMods.length || inst.parts.length)
    diags.push({ line: inst.line, level: "info", message: `def ${inst.type} has several roots: its style, +traits and !events go on a wrapping col` }), body = [{ line: inst.line, indent: inst.indent, type: "col", head: rootMods, parts: inst.parts, children: body, partial: inst.partial }];
  return expandDefs(body, table, diags, depth + 1);
}

// src/lang/compile.ts
var emptyStyle = () => ({ base: {}, states: {} });
function parseScalar(v) {
  if (v === "true" || v === "on" || v === "yes")
    return !0;
  if (v === "false" || v === "off" || v === "no")
    return !1;
  if (/^-?\d+(\.\d+)?$/.test(v))
    return Number(v);
  if (v.startsWith('"'))
    try {
      return JSON.parse(v);
    } catch {
      return v.slice(1);
    }
  return v;
}
function parseValue(v) {
  if (v.startsWith("#"))
    return { k: "state", id: v.slice(1) };
  if (v.startsWith("^"))
    return { k: "field", name: v.slice(1) };
  return parseScalar(v);
}
function compile(source, opts = {}) {
  let ast = parse(source), diagnostics = [...ast.diagnostics], defTable = collectDefs(ast.nodes, diagnostics);
  ast.nodes = expandDefs(ast.nodes, defTable, diagnostics);
  let state = {}, data = { ...opts.data ?? {} }, targets = [], byId = /* @__PURE__ */ new Map, applyMods = (mods, node, line, propsOut) => {
    let scope = node.style.base;
    for (let tok of mods)
      if (tok.t === "state")
        if (PLACEMENTS[tok.v])
          node.placement = PLACEMENTS[tok.v];
        else if (STATES.has(tok.v))
          scope = node.style.states[tok.v] ??= {};
        else
          diagnostics.push({ line, level: "warn", message: `unknown state :${tok.v}` });
      else if (tok.t === "prop")
        if (STYLE_KEYS.has(tok.k) || !propsOut)
          scope[tok.k] = parseValue(tok.v);
        else
          propsOut[tok.k] = parseValue(tok.v);
  }, build = (a) => {
    let type = a.type;
    if (!type && a.fence)
      type = FENCE_TYPES[a.fence.lang] ?? "html";
    if (!type) {
      let first = a.head[0];
      type = first?.t === "str" || first?.t === "field" ? "text" : "row";
    }
    if (!COMPONENTS[type])
      diagnostics.push({ line: a.line, level: "warn", message: `unknown component '${type}', drawn as a box` });
    let node = {
      key: a.key ?? `n${a.line}`,
      type,
      props: {},
      traits: [],
      events: [],
      style: emptyStyle(),
      parts: {},
      children: [],
      line: a.line
    };
    if (a.partial)
      node.partial = !0;
    if (a.defOf)
      node.def = a.defOf;
    if (a.fence)
      node.escape = { ...a.fence };
    let toks = a.head, options = [], piped = !1, flagWords = COMPONENTS[type]?.flags, styleHolder = { style: node.style, placement: void 0 }, scope = node.style.base;
    for (let i = 0;i < toks.length; i++) {
      let tok = toks[i], prevPipe = toks[i - 1]?.t === "pipe", nextPipe = toks[i + 1]?.t === "pipe";
      switch (tok.t) {
        case "str":
          if (prevPipe || nextPipe)
            options.push(tok.v), piped = !0;
          else if (!node.text)
            node.text = parseTemplate(tok.v);
          else {
            let t = parseTemplate(tok.v);
            node.props.sub = t.k === "str" ? t.v : t;
          }
          break;
        case "word":
          if (FLAGS.has(tok.v) && !prevPipe && !nextPipe)
            scope[tok.v] = !0;
          else if (!prevPipe && !nextPipe && (GLOBAL_FLAGS.has(tok.v) || flagWords?.includes(tok.v)))
            node.props[tok.v] = !0;
          else if (options.push(tok.v), prevPipe || nextPipe)
            piped = !0;
          break;
        case "pipe":
          break;
        case "id":
        case "field":
        case "num": {
          if (tok.t === "num" && (prevPipe || nextPipe)) {
            options.push(String(tok.v)), piped = !0;
            break;
          }
          if (tok.t === "id" && toks[i + 1]?.t !== "op") {
            node.id = tok.v;
            break;
          }
          let r = readExpr(toks, i);
          if (r)
            node.value = r.expr, i = r.next - 1;
          break;
        }
        case "op":
          break;
        case "def":
          if (tok.v)
            node.default = parseScalar(tok.v);
          break;
        case "bind":
          if (COMPONENTS[type]?.collection || type === "chart" || type === "data")
            node.bind = tok.v;
          else if (COMPONENTS[type]?.state)
            node.id = tok.v, diagnostics.push({ line: a.line, level: "info", message: `@${tok.v} on a ${type} read as #${tok.v}` });
          else
            node.bind = tok.v;
          break;
        case "trait":
          if (!TRAITS[tok.v])
            diagnostics.push({ line: a.line, level: "warn", message: `unknown behavior +${tok.v}` });
          if (!node.traits.includes(tok.v))
            node.traits.push(tok.v);
          break;
        case "after":
          node.events.push({ kind: "after", action: tok.v });
          break;
        case "before":
          node.events.push({ kind: "before", action: tok.v });
          break;
        case "state":
          if (PLACEMENTS[tok.v])
            styleHolder.placement = PLACEMENTS[tok.v];
          else if (STATES.has(tok.v))
            scope = node.style.states[tok.v] ??= {};
          else
            diagnostics.push({ line: a.line, level: "warn", message: `unknown state :${tok.v}` });
          break;
        case "prop":
          if (STYLE_KEYS.has(tok.k))
            scope[tok.k] = parseValue(tok.v);
          else
            node.props[tok.k] = parseValue(tok.v);
          break;
        case "range":
          node.range = [tok.a, tok.b];
          break;
      }
    }
    if (options.length)
      node.options = options;
    if (styleHolder.placement) {
      let popup = node.parts.popup ??= { style: emptyStyle() };
      popup.placement = styleHolder.placement;
    }
    for (let p of a.parts) {
      let part = node.parts[p.name] ??= { style: emptyStyle() }, holder = { style: part.style, placement: part.placement };
      if (applyMods(p.mods, holder, a.line), holder.placement)
        part.placement = holder.placement;
    }
    let def = COMPONENTS[type];
    if (node.id && def?.state) {
      let d = node.default;
      if (d === void 0)
        if (def.state === "number")
          d = node.range ? node.range[0] : 0;
        else if (def.state === "boolean")
          d = !1;
        else if (def.state === "string")
          d = piped ? node.options?.[0] ?? "" : "";
        else if (def.state === "list")
          d = [];
        else
          d = null;
      if (def.state === "list" && typeof d === "string")
        d = d.split(",").map((x) => x.trim()).filter(Boolean);
      if (def.state === "list" && d !== null && !Array.isArray(d))
        d = [d];
      state[node.id] = { id: node.id, kind: def.state, default: d, node: node.key };
    } else if (node.id && !state[node.id])
      state[node.id] = { id: node.id, kind: "any", default: node.default ?? null, node: node.key };
    if (node.id)
      byId.set(node.id, node);
    if (type === "data" && node.escape) {
      if (node.escape.complete && node.bind)
        try {
          let v = JSON.parse(node.escape.source);
          data[node.bind] = Array.isArray(v) ? v : [v];
        } catch (e) {
          diagnostics.push({ line: a.line, level: "warn", message: `data @${node.bind}: ${e.message}` });
        }
    }
    if (type === "json" && node.escape?.complete)
      try {
        let raw = JSON.parse(node.escape.source), nodes = (Array.isArray(raw) ? raw : [raw]).map((r, i) => fromWire(r, `${node.key}.${i}`, a.line));
        node.children = nodes;
      } catch (e) {
        diagnostics.push({ line: a.line, level: "warn", message: `json: ${e.message}` });
      }
    for (let c of a.children) {
      if (!c.type && !c.fence && c.target === void 0 && c.head.length === 0)
        continue;
      if (c.target !== void 0 && !c.type) {
        targets.push({ id: c.target, parts: c.parts, line: c.line });
        continue;
      }
      let child = build(c);
      if (child)
        node.children.push(child);
    }
    return node;
  }, nodes = [];
  for (let a of ast.nodes) {
    if (a.target !== void 0 && !a.type) {
      targets.push({ id: a.target, parts: a.parts, line: a.line });
      continue;
    }
    let n = build(a);
    if (n)
      nodes.push(n);
  }
  for (let t of targets) {
    let node = byId.get(t.id);
    if (!node) {
      diagnostics.push({ line: t.line, level: "info", message: `#${t.id} not declared yet` });
      continue;
    }
    for (let p of t.parts) {
      let part = node.parts[p.name] ??= { style: emptyStyle() }, holder = { style: part.style, placement: part.placement };
      if (applyMods(p.mods, holder, t.line), holder.placement)
        part.placement = holder.placement;
    }
  }
  let ir = { version: 1, nodes, state, data };
  return { ir, report: makeReport(ir, diagnostics) };
}
function exprConstructs(e, out) {
  if (e === void 0 || typeof e !== "object")
    return;
  switch (e.k) {
    case "field":
      out.add("^field");
      break;
    case "state":
      out.add("#ref");
      break;
    case "bin":
      out.add("math"), exprConstructs(e.a, out), exprConstructs(e.b, out);
      break;
    case "tpl":
      if (e.parts.some((p) => typeof p !== "string"))
        out.add("{interpolation}");
      for (let p of e.parts)
        if (typeof p !== "string")
          exprConstructs(p, out);
      break;
  }
}
function styleConstructs(s, out) {
  let scan = (m) => {
    for (let v of Object.values(m)) {
      if (out.add("token"), typeof v === "string" && v.startsWith("["))
        out.add("[arbitrary]");
      exprConstructs(v, out);
    }
  };
  scan(s.base);
  for (let st of Object.values(s.states))
    out.add(":state style"), scan(st);
}
function nodeConstructs(n) {
  let constructs = /* @__PURE__ */ new Set(["element"]), escapes = /* @__PURE__ */ new Set;
  if (n.text)
    constructs.add('"text"'), exprConstructs(n.text, constructs);
  if (n.value)
    exprConstructs(n.value, constructs);
  if (n.id)
    constructs.add("#id");
  if (n.def)
    constructs.add("def");
  if (n.default !== void 0)
    constructs.add("=default");
  if (n.bind)
    constructs.add("@collection");
  if (n.options)
    constructs.add("a | b");
  if (n.range)
    constructs.add("a..b");
  for (let t of n.traits)
    constructs.add(`+${t}`);
  for (let e of n.events)
    constructs.add(e.kind === "after" ? "!action" : "?action");
  styleConstructs(n.style, constructs);
  for (let v of Object.values(n.props))
    exprConstructs(v, constructs);
  for (let p of Object.values(n.parts)) {
    if (constructs.add("> part"), p.placement)
      constructs.add(":placement");
    styleConstructs(p.style, constructs);
  }
  if (n.escape)
    escapes.add(n.escape.lang);
  return { constructs, escapes };
}
function makeReport(ir, diagnostics) {
  let subtrees = [], platforms = [], totals = {}, walk = (n) => {
    let own = nodeConstructs(n);
    for (let c of own.constructs)
      totals[c] = (totals[c] ?? 0) + 1;
    for (let e of own.escapes)
      totals[`\`\`\`${e}`] = (totals[`\`\`\`${e}`] ?? 0) + 1;
    let c = new Set(own.constructs), e = new Set(own.escapes);
    for (let ch of n.children) {
      let r = walk(ch);
      r.c.forEach((x) => c.add(x)), r.e.forEach((x) => e.add(x));
    }
    if (n.children.length || n.escape)
      subtrees.push({ node: n.key, type: n.type, line: n.line, constructs: [...c].sort(), escapes: [...e].sort() });
    for (let [platform, sn] of Object.entries(componentPlatforms(n.type))) {
      if (!sn)
        continue;
      platforms.push({ node: n.key, type: n.type, line: n.line, platform, support: sn[0], note: sn[1] });
    }
    for (let t of n.traits) {
      let td = TRAITS[t];
      if (!td)
        continue;
      for (let [platform, [support, note]] of Object.entries(td.platforms))
        platforms.push({ node: n.key, type: `+${t}`, line: n.line, platform, support, note });
    }
    let popup = n.parts.popup;
    if (popup?.placement)
      platforms.push({
        node: n.key,
        type: `${n.type} > popup :${popup.placement}`,
        line: n.line,
        platform: "swiftui",
        support: "degraded",
        note: "iPhone presents popovers as sheets unless presentationCompactAdaptation(.popover)"
      });
    return { c, e };
  };
  return ir.nodes.forEach(walk), subtrees.sort((a, b) => a.line - b.line), { subtrees, platforms, diagnostics, constructs: totals };
}
function fromWire(raw, key, line) {
  let n = {
    key,
    type: String(raw?.type ?? "col"),
    props: raw?.props ?? {},
    traits: raw?.traits ?? [],
    events: raw?.events ?? [],
    style: { base: raw?.style?.base ?? {}, states: raw?.style?.states ?? {} },
    parts: raw?.parts ?? {},
    children: [],
    line
  };
  if (typeof raw?.text === "string")
    n.text = { k: "str", v: raw.text };
  else if (raw?.text)
    n.text = raw.text;
  if (raw?.value !== void 0)
    n.value = typeof raw.value === "number" ? { k: "num", v: raw.value } : raw.value;
  for (let k of ["id", "default", "bind", "options", "range"])
    if (raw?.[k] !== void 0)
      n[k] = raw[k];
  if (raw?.escape)
    n.escape = { lang: raw.escape.lang, source: raw.escape.source, complete: !0 };
  return n.children = (raw?.children ?? []).map((c, i) => fromWire(c, `${key}.${i}`, line)), n;
}

// src/lang/a2ui.ts
var JOT_CATALOG = "https://jotui.sents.dev/catalog/v1.json";
var BASIC = {
  text: "Text",
  image: "Image",
  icon: "Icon",
  row: "Row",
  col: "Column",
  list: "List",
  card: "Card",
  tabs: "Tabs",
  divider: "Divider",
  button: "Button",
  input: "TextField",
  textarea: "TextField",
  password: "TextField",
  checkbox: "CheckBox",
  slider: "Slider",
  radio: "ChoicePicker",
  checks: "ChoicePicker",
  date: "DateTimeInput",
  video: "Video",
  audio: "AudioPlayer"
}, pascal2 = (s) => s.replace(/(^|[-_])([a-z0-9])/g, (_, __, c) => c.toUpperCase());
function a2uiName(type) {
  return BASIC[type] ?? COMPONENTS[type]?.a2ui ?? pascal2(type);
}
function tplPart(e) {
  if (e.k === "state")
    return `\${/${e.id}}`;
  if (e.k === "field")
    return `\${${e.name}}`;
  return null;
}
function dyn(v) {
  if (v === void 0)
    return;
  if (typeof v !== "object" || v === null)
    return v;
  let e = v;
  switch (e.k) {
    case "num":
    case "str":
    case "bool":
      return e.v;
    case "state":
      return { "@path": `/${e.id}` };
    case "field":
      return { "@path": e.name };
    case "bin":
      return { "@call": "math", args: { op: e.op, a: dyn(e.a), b: dyn(e.b) } };
    case "tpl": {
      if (e.parts.every((p) => typeof p === "string"))
        return e.parts.join("");
      if (e.parts.every((p) => typeof p === "string" || tplPart(p) !== null))
        return {
          "@call": "formatString",
          args: { value: e.parts.map((p) => typeof p === "string" ? p.replace(/\$\{/g, "\\${") : tplPart(p)).join("") }
        };
      return { "@call": "concat", args: { values: e.parts.map((p) => typeof p === "string" ? p : dyn(p)) } };
    }
  }
}
function styleOut(s) {
  let o = {};
  for (let [k, v] of Object.entries(s.base))
    o[k] = dyn(v);
  for (let [st, m] of Object.entries(s.states)) {
    let x = {};
    for (let [k, v] of Object.entries(m))
      x[k] = dyn(v);
    o[`:${st}`] = x;
  }
  return Object.keys(o).length ? o : void 0;
}
function toA2UI(ir, opts = {}) {
  return [{ version: "1.0", createSurface: toSurface(ir, opts) }];
}
function toSurface(ir, opts = {}) {
  let comps = [], used = /* @__PURE__ */ new Set, idFor = (n) => {
    let id = n.key;
    while (used.has(id))
      id += "_";
    return used.add(id), id;
  }, dataModel = {};
  for (let [id, st] of Object.entries(ir.state).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
    if (st.default !== null && st.default !== void 0)
      dataModel[id] = st.default;
  for (let [name, rows] of Object.entries(ir.data))
    dataModel[name] = rows;
  let emit = (n, forcedId) => {
    let id = forcedId ?? idFor(n), c = { id, component: a2uiName(n.type) };
    comps.push(c);
    let basic = BASIC[n.type], text = dyn(n.text), kids = n.children.filter((k) => k.type !== "data");
    if (text !== void 0)
      if (n.type === "button") {
        let lid = `${id}.label`;
        used.add(lid), c.child = lid, comps.push({ id: lid, component: "Text", text });
      } else if (basic && basic !== "Text" && basic !== "Card" && basic !== "Image" && basic !== "Icon")
        c.label = text;
      else
        c.text = text;
    if (n.props.sub !== void 0)
      c.sub = dyn(n.props.sub);
    if (n.id && !n.value)
      c.value = { "@path": `/${n.id}` };
    else if (n.value)
      c.value = dyn(n.value);
    if (n.id && n.value)
      c.state = n.id;
    if (n.type === "textarea")
      c.variant = "longText";
    if (n.type === "password")
      c.variant = "obscured";
    if (n.type === "radio")
      c.variant = "mutuallyExclusive";
    if (n.type === "checks")
      c.variant = "multipleSelection";
    if (n.type === "date")
      c.enableDate = !0;
    if (n.type === "image" && n.props.src !== void 0)
      c.url = dyn(n.props.src);
    if (n.type === "icon" && n.options?.[0])
      c.name = n.options[0];
    if (n.options)
      c.options = basic === "ChoicePicker" ? n.options.map((o) => ({ label: o, value: o })) : n.options;
    if (n.range)
      c.min = n.range[0], c.max = n.range[1];
    for (let [k, v] of Object.entries(n.props)) {
      if (k === "sub" || n.type === "image" && k === "src")
        continue;
      let key = k === "label" ? "ariaLabel" : HANDLED.has(k) ? `prop_${k}` : k;
      c[key] = dyn(v);
    }
    if (n.traits.length)
      c.traits = n.traits;
    let evs = [...n.events];
    if (n.type === "button") {
      let i = evs.findIndex((e) => e.kind === "after");
      if (i >= 0)
        c.action = { event: { name: evs[i].action } }, evs.splice(i, 1);
    }
    if (evs.length)
      c.events = evs.map((e) => e.kind === "before" ? { name: e.action, approve: !0 } : { name: e.action });
    let st = styleOut(n.style);
    if (st)
      c.style = st;
    if (Object.keys(n.parts).length) {
      let p = {};
      for (let [name, spec] of Object.entries(n.parts)) {
        let x = { ...styleOut(spec.style) ?? {} };
        if (spec.placement)
          x.placement = spec.placement;
        p[name] = x;
      }
      c.parts = p;
    }
    if (n.escape)
      c.lang = n.escape.lang, c.code = n.escape.source;
    if (n.type === "json")
      return id;
    if (n.bind && kids.length) {
      let tpl;
      if (kids.length === 1)
        tpl = emit(kids[0]);
      else {
        tpl = `${id}.item`, used.add(tpl);
        let col = { id: tpl, component: "Column" };
        comps.push(col), col.children = kids.map((k) => emit(k));
      }
      c.children = { componentId: tpl, path: `/${n.bind}` };
    } else if (n.bind)
      c.data = { "@path": `/${n.bind}` };
    else if (n.type === "tabs")
      c.tabs = kids.map((t) => {
        let tid = idFor(t), col = { id: tid, component: "Column", children: [] };
        if (comps.push(col), t.id)
          col.tabValue = t.id;
        if (t.props.icon)
          col.icon = t.props.icon;
        return col.children.push(...t.children.map((k) => emit(k))), { title: dyn(t.text) ?? "", child: tid };
      });
    else if (n.type === "card" && kids.length)
      if (kids.length === 1)
        c.child = emit(kids[0]);
      else {
        let bid = `${id}.body`;
        used.add(bid);
        let col = { id: bid, component: "Column" };
        comps.push(col), c.child = bid, col.children = kids.map((k) => emit(k));
      }
    else if (kids.length)
      c.children = kids.map((k) => emit(k));
    return id;
  }, tops = ir.nodes.filter((n) => n.type !== "data");
  if (tops.length === 1)
    emit(tops[0], "root");
  else if (tops.length > 1) {
    let root = { id: "root", component: "Column" };
    used.add("root"), comps.push(root), root.children = tops.map((n) => emit(n));
  }
  return { surfaceId: opts.surfaceId ?? "jot", catalogId: JOT_CATALOG, dataModel, components: comps };
}
var HANDLED = /* @__PURE__ */ new Set(["id", "component", "catalogId", "text", "label", "sub", "value", "state", "options", "min", "max", "traits", "action", "events", "style", "parts", "lang", "code", "children", "child", "tabs", "data", "variant", "enableDate", "url", "name", "tabValue"]);

// server/mcp/server.ts
import { readFileSync as readFileSync2 } from "node:fs";

// node_modules/zod/v3/helpers/util.js
var util;
(function(util) {
  util.assertEqual = (_) => {};
  function assertIs(_arg) {}
  util.assertIs = assertIs;
  function assertNever(_x) {
    throw Error();
  }
  util.assertNever = assertNever, util.arrayToEnum = (items) => {
    let obj = {};
    for (let item of items)
      obj[item] = item;
    return obj;
  }, util.getValidEnumValues = (obj) => {
    let validKeys = util.objectKeys(obj).filter((k) => typeof obj[obj[k]] !== "number"), filtered = {};
    for (let k of validKeys)
      filtered[k] = obj[k];
    return util.objectValues(filtered);
  }, util.objectValues = (obj) => util.objectKeys(obj).map(function(e) {
    return obj[e];
  }), util.objectKeys = typeof Object.keys === "function" ? (obj) => Object.keys(obj) : (object) => {
    let keys = [];
    for (let key in object)
      if (Object.prototype.hasOwnProperty.call(object, key))
        keys.push(key);
    return keys;
  }, util.find = (arr, checker) => {
    for (let item of arr)
      if (checker(item))
        return item;
    return;
  }, util.isInteger = typeof Number.isInteger === "function" ? (val) => Number.isInteger(val) : (val) => typeof val === "number" && Number.isFinite(val) && Math.floor(val) === val;
  function joinValues(array, separator = " | ") {
    return array.map((val) => typeof val === "string" ? `'${val}'` : val).join(separator);
  }
  util.joinValues = joinValues, util.jsonStringifyReplacer = (_, value) => {
    if (typeof value === "bigint")
      return value.toString();
    return value;
  };
})(util || (util = {}));
var objectUtil;
(function(objectUtil) {
  objectUtil.mergeShapes = (first, second) => ({
    ...first,
    ...second
  });
})(objectUtil || (objectUtil = {}));
var ZodParsedType = util.arrayToEnum([
  "string",
  "nan",
  "number",
  "integer",
  "float",
  "boolean",
  "date",
  "bigint",
  "symbol",
  "function",
  "undefined",
  "null",
  "array",
  "object",
  "unknown",
  "promise",
  "void",
  "never",
  "map",
  "set"
]), getParsedType = (data) => {
  switch (typeof data) {
    case "undefined":
      return ZodParsedType.undefined;
    case "string":
      return ZodParsedType.string;
    case "number":
      return Number.isNaN(data) ? ZodParsedType.nan : ZodParsedType.number;
    case "boolean":
      return ZodParsedType.boolean;
    case "function":
      return ZodParsedType.function;
    case "bigint":
      return ZodParsedType.bigint;
    case "symbol":
      return ZodParsedType.symbol;
    case "object":
      if (Array.isArray(data))
        return ZodParsedType.array;
      if (data === null)
        return ZodParsedType.null;
      if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function")
        return ZodParsedType.promise;
      if (typeof Map < "u" && data instanceof Map)
        return ZodParsedType.map;
      if (typeof Set < "u" && data instanceof Set)
        return ZodParsedType.set;
      if (typeof Date < "u" && data instanceof Date)
        return ZodParsedType.date;
      return ZodParsedType.object;
    default:
      return ZodParsedType.unknown;
  }
};

// node_modules/zod/v3/ZodError.js
var ZodIssueCode = util.arrayToEnum([
  "invalid_type",
  "invalid_literal",
  "custom",
  "invalid_union",
  "invalid_union_discriminator",
  "invalid_enum_value",
  "unrecognized_keys",
  "invalid_arguments",
  "invalid_return_type",
  "invalid_date",
  "invalid_string",
  "too_small",
  "too_big",
  "invalid_intersection_types",
  "not_multiple_of",
  "not_finite"
]);
class ZodError extends Error {
  get errors() {
    return this.issues;
  }
  constructor(issues) {
    super();
    this.issues = [], this.addIssue = (sub) => {
      this.issues = [...this.issues, sub];
    }, this.addIssues = (subs = []) => {
      this.issues = [...this.issues, ...subs];
    };
    let actualProto = new.target.prototype;
    if (Object.setPrototypeOf)
      Object.setPrototypeOf(this, actualProto);
    else
      this.__proto__ = actualProto;
    this.name = "ZodError", this.issues = issues;
  }
  format(_mapper) {
    let mapper = _mapper || function(issue) {
      return issue.message;
    }, fieldErrors = { _errors: [] }, processError = (error) => {
      for (let issue of error.issues)
        if (issue.code === "invalid_union")
          issue.unionErrors.map(processError);
        else if (issue.code === "invalid_return_type")
          processError(issue.returnTypeError);
        else if (issue.code === "invalid_arguments")
          processError(issue.argumentsError);
        else if (issue.path.length === 0)
          fieldErrors._errors.push(mapper(issue));
        else {
          let curr = fieldErrors, i = 0;
          while (i < issue.path.length) {
            let el = issue.path[i], terminal = i === issue.path.length - 1;
            if (el === "_errors") {
              if (terminal)
                curr._errors.push(mapper(issue));
              i++;
              continue;
            }
            if (!Object.prototype.hasOwnProperty.call(curr, el))
              if (el === "__proto__")
                Object.defineProperty(curr, el, {
                  value: { _errors: [] },
                  writable: !0,
                  enumerable: !0,
                  configurable: !0
                });
              else
                curr[el] = { _errors: [] };
            if (curr = curr[el], terminal)
              curr._errors.push(mapper(issue));
            i++;
          }
        }
    };
    return processError(this), fieldErrors;
  }
  static assert(value) {
    if (!(value instanceof ZodError))
      throw Error(`Not a ZodError: ${value}`);
  }
  toString() {
    return this.message;
  }
  get message() {
    return JSON.stringify(this.issues, util.jsonStringifyReplacer, 2);
  }
  get isEmpty() {
    return this.issues.length === 0;
  }
  flatten(mapper = (issue) => issue.message) {
    let fieldErrors = Object.create(null), formErrors = [];
    for (let sub of this.issues)
      if (sub.path.length > 0) {
        let firstEl = sub.path[0];
        fieldErrors[firstEl] = fieldErrors[firstEl] || [], fieldErrors[firstEl].push(mapper(sub));
      } else
        formErrors.push(mapper(sub));
    return { formErrors, fieldErrors };
  }
  get formErrors() {
    return this.flatten();
  }
}
ZodError.create = (issues) => new ZodError(issues);

// node_modules/zod/v3/locales/en.js
var errorMap = (issue, _ctx) => {
  let message;
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      if (issue.received === ZodParsedType.undefined)
        message = "Required";
      else
        message = `Expected ${issue.expected}, received ${issue.received}`;
      break;
    case ZodIssueCode.invalid_literal:
      message = `Invalid literal value, expected ${JSON.stringify(issue.expected, util.jsonStringifyReplacer)}`;
      break;
    case ZodIssueCode.unrecognized_keys:
      message = `Unrecognized key(s) in object: ${util.joinValues(issue.keys, ", ")}`;
      break;
    case ZodIssueCode.invalid_union:
      message = "Invalid input";
      break;
    case ZodIssueCode.invalid_union_discriminator:
      message = `Invalid discriminator value. Expected ${util.joinValues(issue.options)}`;
      break;
    case ZodIssueCode.invalid_enum_value:
      message = `Invalid enum value. Expected ${util.joinValues(issue.options)}, received '${issue.received}'`;
      break;
    case ZodIssueCode.invalid_arguments:
      message = "Invalid function arguments";
      break;
    case ZodIssueCode.invalid_return_type:
      message = "Invalid function return type";
      break;
    case ZodIssueCode.invalid_date:
      message = "Invalid date";
      break;
    case ZodIssueCode.invalid_string:
      if (typeof issue.validation === "object")
        if ("includes" in issue.validation) {
          if (message = `Invalid input: must include "${issue.validation.includes}"`, typeof issue.validation.position === "number")
            message = `${message} at one or more positions greater than or equal to ${issue.validation.position}`;
        } else if ("startsWith" in issue.validation)
          message = `Invalid input: must start with "${issue.validation.startsWith}"`;
        else if ("endsWith" in issue.validation)
          message = `Invalid input: must end with "${issue.validation.endsWith}"`;
        else
          util.assertNever(issue.validation);
      else if (issue.validation !== "regex")
        message = `Invalid ${issue.validation}`;
      else
        message = "Invalid";
      break;
    case ZodIssueCode.too_small:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? "exactly" : issue.inclusive ? "at least" : "more than"} ${issue.minimum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? "exactly" : issue.inclusive ? "at least" : "over"} ${issue.minimum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? "exactly equal to " : issue.inclusive ? "greater than or equal to " : "greater than "}${issue.minimum}`;
      else if (issue.type === "bigint")
        message = `Number must be ${issue.exact ? "exactly equal to " : issue.inclusive ? "greater than or equal to " : "greater than "}${issue.minimum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? "exactly equal to " : issue.inclusive ? "greater than or equal to " : "greater than "}${new Date(Number(issue.minimum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.too_big:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? "exactly" : issue.inclusive ? "at most" : "less than"} ${issue.maximum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? "exactly" : issue.inclusive ? "at most" : "under"} ${issue.maximum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? "exactly" : issue.inclusive ? "less than or equal to" : "less than"} ${issue.maximum}`;
      else if (issue.type === "bigint")
        message = `BigInt must be ${issue.exact ? "exactly" : issue.inclusive ? "less than or equal to" : "less than"} ${issue.maximum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? "exactly" : issue.inclusive ? "smaller than or equal to" : "smaller than"} ${new Date(Number(issue.maximum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.custom:
      message = "Invalid input";
      break;
    case ZodIssueCode.invalid_intersection_types:
      message = "Intersection results could not be merged";
      break;
    case ZodIssueCode.not_multiple_of:
      message = `Number must be a multiple of ${issue.multipleOf}`;
      break;
    case ZodIssueCode.not_finite:
      message = "Number must be finite";
      break;
    default:
      message = _ctx.defaultError, util.assertNever(issue);
  }
  return { message };
}, en_default = errorMap;

// node_modules/zod/v3/errors.js
var overrideErrorMap = en_default;
function getErrorMap() {
  return overrideErrorMap;
}

// node_modules/zod/v3/helpers/parseUtil.js
var makeIssue = (params) => {
  let { data, path, errorMaps, issueData } = params, fullPath = [...path, ...issueData.path || []], fullIssue = {
    ...issueData,
    path: fullPath
  };
  if (issueData.message !== void 0)
    return {
      ...issueData,
      path: fullPath,
      message: issueData.message
    };
  let errorMessage = "", maps = errorMaps.filter((m) => !!m).slice().reverse();
  for (let map of maps)
    errorMessage = map(fullIssue, { data, defaultError: errorMessage }).message;
  return {
    ...issueData,
    path: fullPath,
    message: errorMessage
  };
};
function addIssueToContext(ctx, issueData) {
  let overrideMap = getErrorMap(), issue = makeIssue({
    issueData,
    data: ctx.data,
    path: ctx.path,
    errorMaps: [
      ctx.common.contextualErrorMap,
      ctx.schemaErrorMap,
      overrideMap,
      overrideMap === en_default ? void 0 : en_default
    ].filter((x) => !!x)
  });
  ctx.common.issues.push(issue);
}

class ParseStatus {
  constructor() {
    this.value = "valid";
  }
  dirty() {
    if (this.value === "valid")
      this.value = "dirty";
  }
  abort() {
    if (this.value !== "aborted")
      this.value = "aborted";
  }
  static mergeArray(status, results) {
    let arrayValue = [];
    for (let s of results) {
      if (s.status === "aborted")
        return INVALID;
      if (s.status === "dirty")
        status.dirty();
      arrayValue.push(s.value);
    }
    return { status: status.value, value: arrayValue };
  }
  static async mergeObjectAsync(status, pairs) {
    let syncPairs = [];
    for (let pair of pairs) {
      let key = await pair.key, value = await pair.value;
      syncPairs.push({
        key,
        value
      });
    }
    return ParseStatus.mergeObjectSync(status, syncPairs);
  }
  static mergeObjectSync(status, pairs) {
    let finalObject = {};
    for (let pair of pairs) {
      let { key, value } = pair;
      if (key.status === "aborted")
        return INVALID;
      if (value.status === "aborted")
        return INVALID;
      if (key.status === "dirty")
        status.dirty();
      if (value.status === "dirty")
        status.dirty();
      if (key.value !== "__proto__" && (typeof value.value < "u" || pair.alwaysSet))
        finalObject[key.value] = value.value;
    }
    return { status: status.value, value: finalObject };
  }
}
var INVALID = Object.freeze({
  status: "aborted"
}), DIRTY = (value) => ({ status: "dirty", value }), OK = (value) => ({ status: "valid", value }), isAborted = (x) => x.status === "aborted", isDirty = (x) => x.status === "dirty", isValid = (x) => x.status === "valid", isAsync = (x) => typeof Promise < "u" && x instanceof Promise;

// node_modules/zod/v3/helpers/errorUtil.js
var errorUtil;
(function(errorUtil) {
  errorUtil.errToObj = (message) => typeof message === "string" ? { message } : message || {}, errorUtil.toString = (message) => typeof message === "string" ? message : message?.message;
})(errorUtil || (errorUtil = {}));

// node_modules/zod/v3/types.js
class ParseInputLazyPath {
  constructor(parent, value, path, key) {
    this._cachedPath = [], this.parent = parent, this.data = value, this._path = path, this._key = key;
  }
  get path() {
    if (!this._cachedPath.length)
      if (Array.isArray(this._key))
        this._cachedPath.push(...this._path, ...this._key);
      else
        this._cachedPath.push(...this._path, this._key);
    return this._cachedPath;
  }
}
var handleResult = (ctx, result) => {
  if (isValid(result))
    return { success: !0, data: result.value };
  else {
    if (!ctx.common.issues.length)
      throw Error("Validation failed but no issues detected.");
    return {
      success: !1,
      get error() {
        if (this._error)
          return this._error;
        let error = new ZodError(ctx.common.issues);
        return this._error = error, this._error;
      }
    };
  }
};
function processCreateParams(params) {
  if (!params)
    return {};
  let { errorMap, invalid_type_error, required_error, description } = params;
  if (errorMap && (invalid_type_error || required_error))
    throw Error(`Can't use "invalid_type_error" or "required_error" in conjunction with custom error map.`);
  if (errorMap)
    return { errorMap, description };
  return { errorMap: (iss, ctx) => {
    let { message } = params;
    if (iss.code === "invalid_enum_value")
      return { message: message ?? ctx.defaultError };
    if (typeof ctx.data > "u")
      return { message: message ?? required_error ?? ctx.defaultError };
    if (iss.code !== "invalid_type")
      return { message: ctx.defaultError };
    return { message: message ?? invalid_type_error ?? ctx.defaultError };
  }, description };
}

class ZodType {
  get description() {
    return this._def.description;
  }
  _getType(input) {
    return getParsedType(input.data);
  }
  _getOrReturnCtx(input, ctx) {
    return ctx || {
      common: input.parent.common,
      data: input.data,
      parsedType: getParsedType(input.data),
      schemaErrorMap: this._def.errorMap,
      path: input.path,
      parent: input.parent
    };
  }
  _processInputParams(input) {
    return {
      status: new ParseStatus,
      ctx: {
        common: input.parent.common,
        data: input.data,
        parsedType: getParsedType(input.data),
        schemaErrorMap: this._def.errorMap,
        path: input.path,
        parent: input.parent
      }
    };
  }
  _parseSync(input) {
    let result = this._parse(input);
    if (isAsync(result))
      throw Error("Synchronous parse encountered promise.");
    return result;
  }
  _parseAsync(input) {
    let result = this._parse(input);
    return Promise.resolve(result);
  }
  parse(data, params) {
    let result = this.safeParse(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  safeParse(data, params) {
    let ctx = {
      common: {
        issues: [],
        async: params?.async ?? !1,
        contextualErrorMap: params?.errorMap
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    }, result = this._parseSync({ data, path: ctx.path, parent: ctx });
    return handleResult(ctx, result);
  }
  "~validate"(data) {
    let ctx = {
      common: {
        issues: [],
        async: !!this["~standard"].async
      },
      path: [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    if (!this["~standard"].async)
      try {
        let result = this._parseSync({ data, path: [], parent: ctx });
        return isValid(result) ? {
          value: result.value
        } : {
          issues: ctx.common.issues
        };
      } catch (err) {
        if (err?.message?.toLowerCase()?.includes("encountered"))
          this["~standard"].async = !0;
        ctx.common = {
          issues: [],
          async: !0
        };
      }
    return this._parseAsync({ data, path: [], parent: ctx }).then((result) => isValid(result) ? {
      value: result.value
    } : {
      issues: ctx.common.issues
    });
  }
  async parseAsync(data, params) {
    let result = await this.safeParseAsync(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  async safeParseAsync(data, params) {
    let ctx = {
      common: {
        issues: [],
        contextualErrorMap: params?.errorMap,
        async: !0
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    }, maybeAsyncResult = this._parse({ data, path: ctx.path, parent: ctx }), result = await (isAsync(maybeAsyncResult) ? maybeAsyncResult : Promise.resolve(maybeAsyncResult));
    return handleResult(ctx, result);
  }
  refine(check, message) {
    let getIssueProperties = (val) => {
      if (typeof message === "string" || typeof message > "u")
        return { message };
      else if (typeof message === "function")
        return message(val);
      else
        return message;
    };
    return this._refinement((val, ctx) => {
      let result = check(val), setError = () => ctx.addIssue({
        code: ZodIssueCode.custom,
        ...getIssueProperties(val)
      });
      if (typeof Promise < "u" && result instanceof Promise)
        return result.then((data) => {
          if (!data)
            return setError(), !1;
          else
            return !0;
        });
      if (!result)
        return setError(), !1;
      else
        return !0;
    });
  }
  refinement(check, refinementData) {
    return this._refinement((val, ctx) => {
      if (!check(val))
        return ctx.addIssue(typeof refinementData === "function" ? refinementData(val, ctx) : refinementData), !1;
      else
        return !0;
    });
  }
  _refinement(refinement) {
    return new ZodEffects({
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "refinement", refinement }
    });
  }
  superRefine(refinement) {
    return this._refinement(refinement);
  }
  constructor(def) {
    this.spa = this.safeParseAsync, this._def = def, this.parse = this.parse.bind(this), this.safeParse = this.safeParse.bind(this), this.parseAsync = this.parseAsync.bind(this), this.safeParseAsync = this.safeParseAsync.bind(this), this.spa = this.spa.bind(this), this.refine = this.refine.bind(this), this.refinement = this.refinement.bind(this), this.superRefine = this.superRefine.bind(this), this.optional = this.optional.bind(this), this.nullable = this.nullable.bind(this), this.nullish = this.nullish.bind(this), this.array = this.array.bind(this), this.promise = this.promise.bind(this), this.or = this.or.bind(this), this.and = this.and.bind(this), this.transform = this.transform.bind(this), this.brand = this.brand.bind(this), this.default = this.default.bind(this), this.catch = this.catch.bind(this), this.describe = this.describe.bind(this), this.pipe = this.pipe.bind(this), this.readonly = this.readonly.bind(this), this.isNullable = this.isNullable.bind(this), this.isOptional = this.isOptional.bind(this), this["~standard"] = {
      version: 1,
      vendor: "zod",
      validate: (data) => this["~validate"](data)
    };
  }
  optional() {
    return ZodOptional.create(this, this._def);
  }
  nullable() {
    return ZodNullable.create(this, this._def);
  }
  nullish() {
    return this.nullable().optional();
  }
  array() {
    return ZodArray.create(this);
  }
  promise() {
    return ZodPromise.create(this, this._def);
  }
  or(option) {
    return ZodUnion.create([this, option], this._def);
  }
  and(incoming) {
    return ZodIntersection.create(this, incoming, this._def);
  }
  transform(transform) {
    return new ZodEffects({
      ...processCreateParams(this._def),
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "transform", transform }
    });
  }
  default(def) {
    let defaultValueFunc = typeof def === "function" ? def : () => def;
    return new ZodDefault({
      ...processCreateParams(this._def),
      innerType: this,
      defaultValue: defaultValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodDefault
    });
  }
  brand() {
    return new ZodBranded({
      typeName: ZodFirstPartyTypeKind.ZodBranded,
      type: this,
      ...processCreateParams(this._def)
    });
  }
  catch(def) {
    let catchValueFunc = typeof def === "function" ? def : () => def;
    return new ZodCatch({
      ...processCreateParams(this._def),
      innerType: this,
      catchValue: catchValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodCatch
    });
  }
  describe(description) {
    return new this.constructor({
      ...this._def,
      description
    });
  }
  pipe(target) {
    return ZodPipeline.create(this, target);
  }
  readonly() {
    return ZodReadonly.create(this);
  }
  isOptional() {
    return this.safeParse(void 0).success;
  }
  isNullable() {
    return this.safeParse(null).success;
  }
}
var cuidRegex = /^c[^\s-]{8,}$/i, cuid2Regex = /^[0-9a-z]+$/, ulidRegex = /^[0-9A-HJKMNP-TV-Z]{26}$/i, uuidRegex = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/i, nanoidRegex = /^[a-z0-9_-]{21}$/i, jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/, durationRegex = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:(?:[-+]?\d+W)|(?:[-+]?\d+[.,]\d+W$))?(?:(?:[-+]?\d+D)|(?:[-+]?\d+[.,]\d+D$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/, emailRegex = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i, _emojiRegex = "^[\\p{Extended_Pictographic}\\p{Emoji_Component}]+$", emojiRegex, ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/, ipv4CidrRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/, ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/, ipv6CidrRegex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/, base64Regex = /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/, base64urlRegex = /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/, dateRegexSource = "((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))", dateRegex = new RegExp(`^${dateRegexSource}$`);
function timeRegexSource(args) {
  let secondsRegexSource = "[0-5]\\d";
  if (args.precision)
    secondsRegexSource = `${secondsRegexSource}\\.\\d{${args.precision}}`;
  else if (args.precision == null)
    secondsRegexSource = `${secondsRegexSource}(\\.\\d+)?`;
  let secondsQuantifier = args.precision ? "+" : "?";
  return `([01]\\d|2[0-3]):[0-5]\\d(:${secondsRegexSource})${secondsQuantifier}`;
}
function timeRegex(args) {
  return new RegExp(`^${timeRegexSource(args)}$`);
}
function datetimeRegex(args) {
  let regex = `${dateRegexSource}T${timeRegexSource(args)}`, opts = [];
  if (opts.push(args.local ? "Z?" : "Z"), args.offset)
    opts.push("([+-]\\d{2}:?\\d{2})");
  return regex = `${regex}(${opts.join("|")})`, new RegExp(`^${regex}$`);
}
function isValidIP(ip, version) {
  if ((version === "v4" || !version) && ipv4Regex.test(ip))
    return !0;
  if ((version === "v6" || !version) && ipv6Regex.test(ip))
    return !0;
  return !1;
}
function isValidJWT(jwt, alg) {
  if (!jwtRegex.test(jwt))
    return !1;
  try {
    let [header] = jwt.split(".");
    if (!header)
      return !1;
    let base64 = header.replace(/-/g, "+").replace(/_/g, "/").padEnd(header.length + (4 - header.length % 4) % 4, "="), decoded = JSON.parse(atob(base64));
    if (typeof decoded !== "object" || decoded === null)
      return !1;
    if ("typ" in decoded && decoded?.typ !== "JWT")
      return !1;
    if (!decoded.alg)
      return !1;
    if (alg && decoded.alg !== alg)
      return !1;
    return !0;
  } catch {
    return !1;
  }
}
function isValidCidr(ip, version) {
  if ((version === "v4" || !version) && ipv4CidrRegex.test(ip))
    return !0;
  if ((version === "v6" || !version) && ipv6CidrRegex.test(ip))
    return !0;
  return !1;
}

class ZodString extends ZodType {
  _parse(input) {
    if (this._def.coerce)
      input.data = String(input.data);
    if (this._getType(input) !== ZodParsedType.string) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.string,
        received: ctx.parsedType
      }), INVALID;
    }
    let status = new ParseStatus, ctx = void 0;
    for (let check of this._def.checks)
      if (check.kind === "min") {
        if (input.data.length < check.value)
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "string",
            inclusive: !0,
            exact: !1,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "max") {
        if (input.data.length > check.value)
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "string",
            inclusive: !0,
            exact: !1,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "length") {
        let tooBig = input.data.length > check.value, tooSmall = input.data.length < check.value;
        if (tooBig || tooSmall) {
          if (ctx = this._getOrReturnCtx(input, ctx), tooBig)
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              maximum: check.value,
              type: "string",
              inclusive: !0,
              exact: !0,
              message: check.message
            });
          else if (tooSmall)
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              minimum: check.value,
              type: "string",
              inclusive: !0,
              exact: !0,
              message: check.message
            });
          status.dirty();
        }
      } else if (check.kind === "email") {
        if (!emailRegex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "email",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "emoji") {
        if (!emojiRegex)
          emojiRegex = new RegExp(_emojiRegex, "u");
        if (!emojiRegex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "emoji",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "uuid") {
        if (!uuidRegex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "uuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "nanoid") {
        if (!nanoidRegex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "nanoid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "cuid") {
        if (!cuidRegex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "cuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "cuid2") {
        if (!cuid2Regex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "cuid2",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "ulid") {
        if (!ulidRegex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "ulid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "url")
        try {
          new URL(input.data);
        } catch {
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
        }
      else if (check.kind === "regex") {
        if (check.regex.lastIndex = 0, !check.regex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "regex",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "trim")
        input.data = input.data.trim();
      else if (check.kind === "includes") {
        if (!input.data.includes(check.value, check.position))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { includes: check.value, position: check.position },
            message: check.message
          }), status.dirty();
      } else if (check.kind === "toLowerCase")
        input.data = input.data.toLowerCase();
      else if (check.kind === "toUpperCase")
        input.data = input.data.toUpperCase();
      else if (check.kind === "startsWith") {
        if (!input.data.startsWith(check.value))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { startsWith: check.value },
            message: check.message
          }), status.dirty();
      } else if (check.kind === "endsWith") {
        if (!input.data.endsWith(check.value))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { endsWith: check.value },
            message: check.message
          }), status.dirty();
      } else if (check.kind === "datetime") {
        if (!datetimeRegex(check).test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "datetime",
            message: check.message
          }), status.dirty();
      } else if (check.kind === "date") {
        if (!dateRegex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "date",
            message: check.message
          }), status.dirty();
      } else if (check.kind === "time") {
        if (!timeRegex(check).test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "time",
            message: check.message
          }), status.dirty();
      } else if (check.kind === "duration") {
        if (!durationRegex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "duration",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "ip") {
        if (!isValidIP(input.data, check.version))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "ip",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "jwt") {
        if (!isValidJWT(input.data, check.alg))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "jwt",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "cidr") {
        if (!isValidCidr(input.data, check.version))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "cidr",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "base64") {
        if (!base64Regex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "base64",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "base64url") {
        if (!base64urlRegex.test(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            validation: "base64url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          }), status.dirty();
      } else
        util.assertNever(check);
    return { status: status.value, value: input.data };
  }
  _regex(regex, validation, message) {
    return this.refinement((data) => regex.test(data), {
      validation,
      code: ZodIssueCode.invalid_string,
      ...errorUtil.errToObj(message)
    });
  }
  _addCheck(check) {
    return new ZodString({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  email(message) {
    return this._addCheck({ kind: "email", ...errorUtil.errToObj(message) });
  }
  url(message) {
    return this._addCheck({ kind: "url", ...errorUtil.errToObj(message) });
  }
  emoji(message) {
    return this._addCheck({ kind: "emoji", ...errorUtil.errToObj(message) });
  }
  uuid(message) {
    return this._addCheck({ kind: "uuid", ...errorUtil.errToObj(message) });
  }
  nanoid(message) {
    return this._addCheck({ kind: "nanoid", ...errorUtil.errToObj(message) });
  }
  cuid(message) {
    return this._addCheck({ kind: "cuid", ...errorUtil.errToObj(message) });
  }
  cuid2(message) {
    return this._addCheck({ kind: "cuid2", ...errorUtil.errToObj(message) });
  }
  ulid(message) {
    return this._addCheck({ kind: "ulid", ...errorUtil.errToObj(message) });
  }
  base64(message) {
    return this._addCheck({ kind: "base64", ...errorUtil.errToObj(message) });
  }
  base64url(message) {
    return this._addCheck({
      kind: "base64url",
      ...errorUtil.errToObj(message)
    });
  }
  jwt(options) {
    return this._addCheck({ kind: "jwt", ...errorUtil.errToObj(options) });
  }
  ip(options) {
    return this._addCheck({ kind: "ip", ...errorUtil.errToObj(options) });
  }
  cidr(options) {
    return this._addCheck({ kind: "cidr", ...errorUtil.errToObj(options) });
  }
  datetime(options) {
    if (typeof options === "string")
      return this._addCheck({
        kind: "datetime",
        precision: null,
        offset: !1,
        local: !1,
        message: options
      });
    return this._addCheck({
      kind: "datetime",
      precision: typeof options?.precision > "u" ? null : options?.precision,
      offset: options?.offset ?? !1,
      local: options?.local ?? !1,
      ...errorUtil.errToObj(options?.message)
    });
  }
  date(message) {
    return this._addCheck({ kind: "date", message });
  }
  time(options) {
    if (typeof options === "string")
      return this._addCheck({
        kind: "time",
        precision: null,
        message: options
      });
    return this._addCheck({
      kind: "time",
      precision: typeof options?.precision > "u" ? null : options?.precision,
      ...errorUtil.errToObj(options?.message)
    });
  }
  duration(message) {
    return this._addCheck({ kind: "duration", ...errorUtil.errToObj(message) });
  }
  regex(regex, message) {
    return this._addCheck({
      kind: "regex",
      regex,
      ...errorUtil.errToObj(message)
    });
  }
  includes(value, options) {
    return this._addCheck({
      kind: "includes",
      value,
      position: options?.position,
      ...errorUtil.errToObj(options?.message)
    });
  }
  startsWith(value, message) {
    return this._addCheck({
      kind: "startsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  endsWith(value, message) {
    return this._addCheck({
      kind: "endsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  min(minLength, message) {
    return this._addCheck({
      kind: "min",
      value: minLength,
      ...errorUtil.errToObj(message)
    });
  }
  max(maxLength, message) {
    return this._addCheck({
      kind: "max",
      value: maxLength,
      ...errorUtil.errToObj(message)
    });
  }
  length(len, message) {
    return this._addCheck({
      kind: "length",
      value: len,
      ...errorUtil.errToObj(message)
    });
  }
  nonempty(message) {
    return this.min(1, errorUtil.errToObj(message));
  }
  trim() {
    return new ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "trim" }]
    });
  }
  toLowerCase() {
    return new ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toLowerCase" }]
    });
  }
  toUpperCase() {
    return new ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toUpperCase" }]
    });
  }
  get isDatetime() {
    return !!this._def.checks.find((ch) => ch.kind === "datetime");
  }
  get isDate() {
    return !!this._def.checks.find((ch) => ch.kind === "date");
  }
  get isTime() {
    return !!this._def.checks.find((ch) => ch.kind === "time");
  }
  get isDuration() {
    return !!this._def.checks.find((ch) => ch.kind === "duration");
  }
  get isEmail() {
    return !!this._def.checks.find((ch) => ch.kind === "email");
  }
  get isURL() {
    return !!this._def.checks.find((ch) => ch.kind === "url");
  }
  get isEmoji() {
    return !!this._def.checks.find((ch) => ch.kind === "emoji");
  }
  get isUUID() {
    return !!this._def.checks.find((ch) => ch.kind === "uuid");
  }
  get isNANOID() {
    return !!this._def.checks.find((ch) => ch.kind === "nanoid");
  }
  get isCUID() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid");
  }
  get isCUID2() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid2");
  }
  get isULID() {
    return !!this._def.checks.find((ch) => ch.kind === "ulid");
  }
  get isIP() {
    return !!this._def.checks.find((ch) => ch.kind === "ip");
  }
  get isCIDR() {
    return !!this._def.checks.find((ch) => ch.kind === "cidr");
  }
  get isBase64() {
    return !!this._def.checks.find((ch) => ch.kind === "base64");
  }
  get isBase64url() {
    return !!this._def.checks.find((ch) => ch.kind === "base64url");
  }
  get minLength() {
    let min = null;
    for (let ch of this._def.checks)
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    return min;
  }
  get maxLength() {
    let max = null;
    for (let ch of this._def.checks)
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    return max;
  }
}
ZodString.create = (params) => new ZodString({
  checks: [],
  typeName: ZodFirstPartyTypeKind.ZodString,
  coerce: params?.coerce ?? !1,
  ...processCreateParams(params)
});
function floatSafeRemainder(val, step) {
  let valDecCount = (val.toString().split(".")[1] || "").length, stepDecCount = (step.toString().split(".")[1] || "").length, decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount, valInt = Number.parseInt(val.toFixed(decCount).replace(".", "")), stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
  return valInt % stepInt / 10 ** decCount;
}

class ZodNumber extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte, this.max = this.lte, this.step = this.multipleOf;
  }
  _parse(input) {
    if (this._def.coerce)
      input.data = Number(input.data);
    if (this._getType(input) !== ZodParsedType.number) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.number,
        received: ctx.parsedType
      }), INVALID;
    }
    let ctx = void 0, status = new ParseStatus;
    for (let check of this._def.checks)
      if (check.kind === "int") {
        if (!util.isInteger(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: "integer",
            received: "float",
            message: check.message
          }), status.dirty();
      } else if (check.kind === "min") {
        if (check.inclusive ? input.data < check.value : input.data <= check.value)
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: !1,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "max") {
        if (check.inclusive ? input.data > check.value : input.data >= check.value)
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: !1,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "multipleOf") {
        if (floatSafeRemainder(input.data, check.value) !== 0)
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "finite") {
        if (!Number.isFinite(input.data))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.not_finite,
            message: check.message
          }), status.dirty();
      } else
        util.assertNever(check);
    return { status: status.value, value: input.data };
  }
  gte(value, message) {
    return this.setLimit("min", value, !0, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, !1, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, !0, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, !1, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new ZodNumber({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new ZodNumber({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  int(message) {
    return this._addCheck({
      kind: "int",
      message: errorUtil.toString(message)
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: !1,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: !1,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: !0,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: !0,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  finite(message) {
    return this._addCheck({
      kind: "finite",
      message: errorUtil.toString(message)
    });
  }
  safe(message) {
    return this._addCheck({
      kind: "min",
      inclusive: !0,
      value: Number.MIN_SAFE_INTEGER,
      message: errorUtil.toString(message)
    })._addCheck({
      kind: "max",
      inclusive: !0,
      value: Number.MAX_SAFE_INTEGER,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (let ch of this._def.checks)
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    return min;
  }
  get maxValue() {
    let max = null;
    for (let ch of this._def.checks)
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    return max;
  }
  get isInt() {
    return !!this._def.checks.find((ch) => ch.kind === "int" || ch.kind === "multipleOf" && util.isInteger(ch.value));
  }
  get isFinite() {
    let max = null, min = null;
    for (let ch of this._def.checks)
      if (ch.kind === "finite" || ch.kind === "int" || ch.kind === "multipleOf")
        return !0;
      else if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      } else if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    return Number.isFinite(min) && Number.isFinite(max);
  }
}
ZodNumber.create = (params) => new ZodNumber({
  checks: [],
  typeName: ZodFirstPartyTypeKind.ZodNumber,
  coerce: params?.coerce || !1,
  ...processCreateParams(params)
});

class ZodBigInt extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte, this.max = this.lte;
  }
  _parse(input) {
    if (this._def.coerce)
      try {
        input.data = BigInt(input.data);
      } catch {
        return this._getInvalidInput(input);
      }
    if (this._getType(input) !== ZodParsedType.bigint)
      return this._getInvalidInput(input);
    let ctx = void 0, status = new ParseStatus;
    for (let check of this._def.checks)
      if (check.kind === "min") {
        if (check.inclusive ? input.data < check.value : input.data <= check.value)
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            type: "bigint",
            minimum: check.value,
            inclusive: check.inclusive,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "max") {
        if (check.inclusive ? input.data > check.value : input.data >= check.value)
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            type: "bigint",
            maximum: check.value,
            inclusive: check.inclusive,
            message: check.message
          }), status.dirty();
      } else if (check.kind === "multipleOf") {
        if (input.data % check.value !== BigInt(0))
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          }), status.dirty();
      } else
        util.assertNever(check);
    return { status: status.value, value: input.data };
  }
  _getInvalidInput(input) {
    let ctx = this._getOrReturnCtx(input);
    return addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.bigint,
      received: ctx.parsedType
    }), INVALID;
  }
  gte(value, message) {
    return this.setLimit("min", value, !0, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, !1, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, !0, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, !1, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new ZodBigInt({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new ZodBigInt({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: !1,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: !1,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: !0,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: !0,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (let ch of this._def.checks)
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    return min;
  }
  get maxValue() {
    let max = null;
    for (let ch of this._def.checks)
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    return max;
  }
}
ZodBigInt.create = (params) => new ZodBigInt({
  checks: [],
  typeName: ZodFirstPartyTypeKind.ZodBigInt,
  coerce: params?.coerce ?? !1,
  ...processCreateParams(params)
});

class ZodBoolean extends ZodType {
  _parse(input) {
    if (this._def.coerce)
      input.data = Boolean(input.data);
    if (this._getType(input) !== ZodParsedType.boolean) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.boolean,
        received: ctx.parsedType
      }), INVALID;
    }
    return OK(input.data);
  }
}
ZodBoolean.create = (params) => new ZodBoolean({
  typeName: ZodFirstPartyTypeKind.ZodBoolean,
  coerce: params?.coerce || !1,
  ...processCreateParams(params)
});

class ZodDate extends ZodType {
  _parse(input) {
    if (this._def.coerce)
      input.data = new Date(input.data);
    if (this._getType(input) !== ZodParsedType.date) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.date,
        received: ctx.parsedType
      }), INVALID;
    }
    if (Number.isNaN(input.data.getTime())) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_date
      }), INVALID;
    }
    let status = new ParseStatus, ctx = void 0;
    for (let check of this._def.checks)
      if (check.kind === "min") {
        if (input.data.getTime() < check.value)
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            message: check.message,
            inclusive: !0,
            exact: !1,
            minimum: check.value,
            type: "date"
          }), status.dirty();
      } else if (check.kind === "max") {
        if (input.data.getTime() > check.value)
          ctx = this._getOrReturnCtx(input, ctx), addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            message: check.message,
            inclusive: !0,
            exact: !1,
            maximum: check.value,
            type: "date"
          }), status.dirty();
      } else
        util.assertNever(check);
    return {
      status: status.value,
      value: new Date(input.data.getTime())
    };
  }
  _addCheck(check) {
    return new ZodDate({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  min(minDate, message) {
    return this._addCheck({
      kind: "min",
      value: minDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  max(maxDate, message) {
    return this._addCheck({
      kind: "max",
      value: maxDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  get minDate() {
    let min = null;
    for (let ch of this._def.checks)
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    return min != null ? new Date(min) : null;
  }
  get maxDate() {
    let max = null;
    for (let ch of this._def.checks)
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    return max != null ? new Date(max) : null;
  }
}
ZodDate.create = (params) => new ZodDate({
  checks: [],
  coerce: params?.coerce || !1,
  typeName: ZodFirstPartyTypeKind.ZodDate,
  ...processCreateParams(params)
});

class ZodSymbol extends ZodType {
  _parse(input) {
    if (this._getType(input) !== ZodParsedType.symbol) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.symbol,
        received: ctx.parsedType
      }), INVALID;
    }
    return OK(input.data);
  }
}
ZodSymbol.create = (params) => new ZodSymbol({
  typeName: ZodFirstPartyTypeKind.ZodSymbol,
  ...processCreateParams(params)
});

class ZodUndefined extends ZodType {
  _parse(input) {
    if (this._getType(input) !== ZodParsedType.undefined) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.undefined,
        received: ctx.parsedType
      }), INVALID;
    }
    return OK(input.data);
  }
}
ZodUndefined.create = (params) => new ZodUndefined({
  typeName: ZodFirstPartyTypeKind.ZodUndefined,
  ...processCreateParams(params)
});

class ZodNull extends ZodType {
  _parse(input) {
    if (this._getType(input) !== ZodParsedType.null) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.null,
        received: ctx.parsedType
      }), INVALID;
    }
    return OK(input.data);
  }
}
ZodNull.create = (params) => new ZodNull({
  typeName: ZodFirstPartyTypeKind.ZodNull,
  ...processCreateParams(params)
});

class ZodAny extends ZodType {
  constructor() {
    super(...arguments);
    this._any = !0;
  }
  _parse(input) {
    return OK(input.data);
  }
}
ZodAny.create = (params) => new ZodAny({
  typeName: ZodFirstPartyTypeKind.ZodAny,
  ...processCreateParams(params)
});

class ZodUnknown extends ZodType {
  constructor() {
    super(...arguments);
    this._unknown = !0;
  }
  _parse(input) {
    return OK(input.data);
  }
}
ZodUnknown.create = (params) => new ZodUnknown({
  typeName: ZodFirstPartyTypeKind.ZodUnknown,
  ...processCreateParams(params)
});

class ZodNever extends ZodType {
  _parse(input) {
    let ctx = this._getOrReturnCtx(input);
    return addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.never,
      received: ctx.parsedType
    }), INVALID;
  }
}
ZodNever.create = (params) => new ZodNever({
  typeName: ZodFirstPartyTypeKind.ZodNever,
  ...processCreateParams(params)
});

class ZodVoid extends ZodType {
  _parse(input) {
    if (this._getType(input) !== ZodParsedType.undefined) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.void,
        received: ctx.parsedType
      }), INVALID;
    }
    return OK(input.data);
  }
}
ZodVoid.create = (params) => new ZodVoid({
  typeName: ZodFirstPartyTypeKind.ZodVoid,
  ...processCreateParams(params)
});

class ZodArray extends ZodType {
  _parse(input) {
    let { ctx, status } = this._processInputParams(input), def = this._def;
    if (ctx.parsedType !== ZodParsedType.array)
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      }), INVALID;
    if (def.exactLength !== null) {
      let tooBig = ctx.data.length > def.exactLength.value, tooSmall = ctx.data.length < def.exactLength.value;
      if (tooBig || tooSmall)
        addIssueToContext(ctx, {
          code: tooBig ? ZodIssueCode.too_big : ZodIssueCode.too_small,
          minimum: tooSmall ? def.exactLength.value : void 0,
          maximum: tooBig ? def.exactLength.value : void 0,
          type: "array",
          inclusive: !0,
          exact: !0,
          message: def.exactLength.message
        }), status.dirty();
    }
    if (def.minLength !== null) {
      if (ctx.data.length < def.minLength.value)
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minLength.value,
          type: "array",
          inclusive: !0,
          exact: !1,
          message: def.minLength.message
        }), status.dirty();
    }
    if (def.maxLength !== null) {
      if (ctx.data.length > def.maxLength.value)
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxLength.value,
          type: "array",
          inclusive: !0,
          exact: !1,
          message: def.maxLength.message
        }), status.dirty();
    }
    if (ctx.common.async)
      return Promise.all([...ctx.data].map((item, i) => def.type._parseAsync(new ParseInputLazyPath(ctx, item, ctx.path, i)))).then((result) => ParseStatus.mergeArray(status, result));
    let result = [...ctx.data].map((item, i) => def.type._parseSync(new ParseInputLazyPath(ctx, item, ctx.path, i)));
    return ParseStatus.mergeArray(status, result);
  }
  get element() {
    return this._def.type;
  }
  min(minLength, message) {
    return new ZodArray({
      ...this._def,
      minLength: { value: minLength, message: errorUtil.toString(message) }
    });
  }
  max(maxLength, message) {
    return new ZodArray({
      ...this._def,
      maxLength: { value: maxLength, message: errorUtil.toString(message) }
    });
  }
  length(len, message) {
    return new ZodArray({
      ...this._def,
      exactLength: { value: len, message: errorUtil.toString(message) }
    });
  }
  nonempty(message) {
    return this.min(1, message);
  }
}
ZodArray.create = (schema, params) => new ZodArray({
  type: schema,
  minLength: null,
  maxLength: null,
  exactLength: null,
  typeName: ZodFirstPartyTypeKind.ZodArray,
  ...processCreateParams(params)
});
function deepPartialify(schema) {
  if (schema instanceof ZodObject) {
    let newShape = {};
    for (let key in schema.shape) {
      let fieldSchema = schema.shape[key];
      newShape[key] = ZodOptional.create(deepPartialify(fieldSchema));
    }
    return new ZodObject({
      ...schema._def,
      shape: () => newShape
    });
  } else if (schema instanceof ZodArray)
    return new ZodArray({
      ...schema._def,
      type: deepPartialify(schema.element)
    });
  else if (schema instanceof ZodOptional)
    return ZodOptional.create(deepPartialify(schema.unwrap()));
  else if (schema instanceof ZodNullable)
    return ZodNullable.create(deepPartialify(schema.unwrap()));
  else if (schema instanceof ZodTuple)
    return ZodTuple.create(schema.items.map((item) => deepPartialify(item)));
  else
    return schema;
}

class ZodObject extends ZodType {
  constructor() {
    super(...arguments);
    this._cached = null, this.nonstrict = this.passthrough, this.augment = this.extend;
  }
  _getCached() {
    if (this._cached !== null)
      return this._cached;
    let shape = this._def.shape(), keys = util.objectKeys(shape);
    return this._cached = { shape, keys }, this._cached;
  }
  _parse(input) {
    if (this._getType(input) !== ZodParsedType.object) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      }), INVALID;
    }
    let { status, ctx } = this._processInputParams(input), { shape, keys: shapeKeys } = this._getCached(), extraKeys = [];
    if (!(this._def.catchall instanceof ZodNever && this._def.unknownKeys === "strip")) {
      for (let key in ctx.data)
        if (!shapeKeys.includes(key))
          extraKeys.push(key);
    }
    let pairs = [];
    for (let key of shapeKeys) {
      let keyValidator = shape[key], value = ctx.data[key];
      pairs.push({
        key: { status: "valid", value: key },
        value: keyValidator._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (this._def.catchall instanceof ZodNever) {
      let unknownKeys = this._def.unknownKeys;
      if (unknownKeys === "passthrough")
        for (let key of extraKeys)
          pairs.push({
            key: { status: "valid", value: key },
            value: { status: "valid", value: ctx.data[key] }
          });
      else if (unknownKeys === "strict") {
        if (extraKeys.length > 0)
          addIssueToContext(ctx, {
            code: ZodIssueCode.unrecognized_keys,
            keys: extraKeys
          }), status.dirty();
      } else if (unknownKeys === "strip")
        ;
      else
        throw Error("Internal ZodObject error: invalid unknownKeys value.");
    } else {
      let catchall = this._def.catchall;
      for (let key of extraKeys) {
        let value = ctx.data[key];
        pairs.push({
          key: { status: "valid", value: key },
          value: catchall._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
          alwaysSet: key in ctx.data
        });
      }
    }
    if (ctx.common.async)
      return Promise.resolve().then(async () => {
        let syncPairs = [];
        for (let pair of pairs) {
          let key = await pair.key, value = await pair.value;
          syncPairs.push({
            key,
            value,
            alwaysSet: pair.alwaysSet
          });
        }
        return syncPairs;
      }).then((syncPairs) => ParseStatus.mergeObjectSync(status, syncPairs));
    else
      return ParseStatus.mergeObjectSync(status, pairs);
  }
  get shape() {
    return this._def.shape();
  }
  strict(message) {
    return errorUtil.errToObj, new ZodObject({
      ...this._def,
      unknownKeys: "strict",
      ...message !== void 0 ? {
        errorMap: (issue, ctx) => {
          let defaultError = this._def.errorMap?.(issue, ctx).message ?? ctx.defaultError;
          if (issue.code === "unrecognized_keys")
            return {
              message: errorUtil.errToObj(message).message ?? defaultError
            };
          return {
            message: defaultError
          };
        }
      } : {}
    });
  }
  strip() {
    return new ZodObject({
      ...this._def,
      unknownKeys: "strip"
    });
  }
  passthrough() {
    return new ZodObject({
      ...this._def,
      unknownKeys: "passthrough"
    });
  }
  extend(augmentation) {
    return new ZodObject({
      ...this._def,
      shape: () => ({
        ...this._def.shape(),
        ...augmentation
      })
    });
  }
  merge(merging) {
    return new ZodObject({
      unknownKeys: merging._def.unknownKeys,
      catchall: merging._def.catchall,
      shape: () => ({
        ...this._def.shape(),
        ...merging._def.shape()
      }),
      typeName: ZodFirstPartyTypeKind.ZodObject
    });
  }
  setKey(key, schema) {
    return this.augment({ [key]: schema });
  }
  catchall(index) {
    return new ZodObject({
      ...this._def,
      catchall: index
    });
  }
  pick(mask) {
    let shape = {};
    for (let key of util.objectKeys(mask))
      if (mask[key] && this.shape[key])
        shape[key] = this.shape[key];
    return new ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  omit(mask) {
    let shape = {};
    for (let key of util.objectKeys(this.shape))
      if (!mask[key])
        shape[key] = this.shape[key];
    return new ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  deepPartial() {
    return deepPartialify(this);
  }
  partial(mask) {
    let newShape = {};
    for (let key of util.objectKeys(this.shape)) {
      let fieldSchema = this.shape[key];
      if (mask && !mask[key])
        newShape[key] = fieldSchema;
      else
        newShape[key] = fieldSchema.optional();
    }
    return new ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  required(mask) {
    let newShape = {};
    for (let key of util.objectKeys(this.shape))
      if (mask && !mask[key])
        newShape[key] = this.shape[key];
      else {
        let newField = this.shape[key];
        while (newField instanceof ZodOptional)
          newField = newField._def.innerType;
        newShape[key] = newField;
      }
    return new ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  keyof() {
    return createZodEnum(util.objectKeys(this.shape));
  }
}
ZodObject.create = (shape, params) => new ZodObject({
  shape: () => shape,
  unknownKeys: "strip",
  catchall: ZodNever.create(),
  typeName: ZodFirstPartyTypeKind.ZodObject,
  ...processCreateParams(params)
});
ZodObject.strictCreate = (shape, params) => new ZodObject({
  shape: () => shape,
  unknownKeys: "strict",
  catchall: ZodNever.create(),
  typeName: ZodFirstPartyTypeKind.ZodObject,
  ...processCreateParams(params)
});
ZodObject.lazycreate = (shape, params) => new ZodObject({
  shape,
  unknownKeys: "strip",
  catchall: ZodNever.create(),
  typeName: ZodFirstPartyTypeKind.ZodObject,
  ...processCreateParams(params)
});

class ZodUnion extends ZodType {
  _parse(input) {
    let { ctx } = this._processInputParams(input), options = this._def.options;
    function handleResults(results) {
      for (let result of results)
        if (result.result.status === "valid")
          return result.result;
      for (let result of results)
        if (result.result.status === "dirty")
          return ctx.common.issues.push(...result.ctx.common.issues), result.result;
      let unionErrors = results.map((result) => new ZodError(result.ctx.common.issues));
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      }), INVALID;
    }
    if (ctx.common.async)
      return Promise.all(options.map(async (option) => {
        let childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        return {
          result: await option._parseAsync({
            data: ctx.data,
            path: ctx.path,
            parent: childCtx
          }),
          ctx: childCtx
        };
      })).then(handleResults);
    else {
      let dirty = void 0, issues = [];
      for (let option of options) {
        let childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        }, result = option._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: childCtx
        });
        if (result.status === "valid")
          return result;
        else if (result.status === "dirty" && !dirty)
          dirty = { result, ctx: childCtx };
        if (childCtx.common.issues.length)
          issues.push(childCtx.common.issues);
      }
      if (dirty)
        return ctx.common.issues.push(...dirty.ctx.common.issues), dirty.result;
      let unionErrors = issues.map((issues) => new ZodError(issues));
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      }), INVALID;
    }
  }
  get options() {
    return this._def.options;
  }
}
ZodUnion.create = (types, params) => new ZodUnion({
  options: types,
  typeName: ZodFirstPartyTypeKind.ZodUnion,
  ...processCreateParams(params)
});
var getDiscriminator = (type) => {
  if (type instanceof ZodLazy)
    return getDiscriminator(type.schema);
  else if (type instanceof ZodEffects)
    return getDiscriminator(type.innerType());
  else if (type instanceof ZodLiteral)
    return [type.value];
  else if (type instanceof ZodEnum)
    return type.options;
  else if (type instanceof ZodNativeEnum)
    return util.objectValues(type.enum);
  else if (type instanceof ZodDefault)
    return getDiscriminator(type._def.innerType);
  else if (type instanceof ZodUndefined)
    return [void 0];
  else if (type instanceof ZodNull)
    return [null];
  else if (type instanceof ZodOptional)
    return [void 0, ...getDiscriminator(type.unwrap())];
  else if (type instanceof ZodNullable)
    return [null, ...getDiscriminator(type.unwrap())];
  else if (type instanceof ZodBranded)
    return getDiscriminator(type.unwrap());
  else if (type instanceof ZodReadonly)
    return getDiscriminator(type.unwrap());
  else if (type instanceof ZodCatch)
    return getDiscriminator(type._def.innerType);
  else
    return [];
};

class ZodDiscriminatedUnion extends ZodType {
  _parse(input) {
    let { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object)
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      }), INVALID;
    let discriminator = this.discriminator, discriminatorValue = ctx.data[discriminator], option = this.optionsMap.get(discriminatorValue);
    if (!option)
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union_discriminator,
        options: Array.from(this.optionsMap.keys()),
        path: [discriminator]
      }), INVALID;
    if (ctx.common.async)
      return option._parseAsync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    else
      return option._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
  }
  get discriminator() {
    return this._def.discriminator;
  }
  get options() {
    return this._def.options;
  }
  get optionsMap() {
    return this._def.optionsMap;
  }
  static create(discriminator, options, params) {
    let optionsMap = /* @__PURE__ */ new Map;
    for (let type of options) {
      let discriminatorValues = getDiscriminator(type.shape[discriminator]);
      if (!discriminatorValues.length)
        throw Error(`A discriminator value for key \`${discriminator}\` could not be extracted from all schema options`);
      for (let value of discriminatorValues) {
        if (optionsMap.has(value))
          throw Error(`Discriminator property ${String(discriminator)} has duplicate value ${String(value)}`);
        optionsMap.set(value, type);
      }
    }
    return new ZodDiscriminatedUnion({
      typeName: ZodFirstPartyTypeKind.ZodDiscriminatedUnion,
      discriminator,
      options,
      optionsMap,
      ...processCreateParams(params)
    });
  }
}
function mergeValues(a, b) {
  let aType = getParsedType(a), bType = getParsedType(b);
  if (a === b)
    return { valid: !0, data: a };
  else if (aType === ZodParsedType.object && bType === ZodParsedType.object) {
    let bKeys = util.objectKeys(b), sharedKeys = util.objectKeys(a).filter((key) => bKeys.indexOf(key) !== -1), newObj = { ...a, ...b };
    if (Object.prototype.hasOwnProperty.call(newObj, "__proto__"))
      delete newObj.__proto__;
    for (let key of sharedKeys) {
      if (key === "__proto__")
        continue;
      let sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid)
        return { valid: !1 };
      newObj[key] = sharedValue.data;
    }
    return { valid: !0, data: newObj };
  } else if (aType === ZodParsedType.array && bType === ZodParsedType.array) {
    if (a.length !== b.length)
      return { valid: !1 };
    let newArray = [];
    for (let index = 0;index < a.length; index++) {
      let itemA = a[index], itemB = b[index], sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid)
        return { valid: !1 };
      newArray.push(sharedValue.data);
    }
    return { valid: !0, data: newArray };
  } else if (aType === ZodParsedType.date && bType === ZodParsedType.date && +a === +b)
    return { valid: !0, data: a };
  else
    return { valid: !1 };
}

class ZodIntersection extends ZodType {
  _parse(input) {
    let { status, ctx } = this._processInputParams(input), handleParsed = (parsedLeft, parsedRight) => {
      if (isAborted(parsedLeft) || isAborted(parsedRight))
        return INVALID;
      let merged = mergeValues(parsedLeft.value, parsedRight.value);
      if (!merged.valid)
        return addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_intersection_types
        }), INVALID;
      if (isDirty(parsedLeft) || isDirty(parsedRight))
        status.dirty();
      return { status: status.value, value: merged.data };
    };
    if (ctx.common.async)
      return Promise.all([
        this._def.left._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        }),
        this._def.right._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        })
      ]).then(([left, right]) => handleParsed(left, right));
    else
      return handleParsed(this._def.left._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }), this._def.right._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }));
  }
}
ZodIntersection.create = (left, right, params) => new ZodIntersection({
  left,
  right,
  typeName: ZodFirstPartyTypeKind.ZodIntersection,
  ...processCreateParams(params)
});

class ZodTuple extends ZodType {
  _parse(input) {
    let { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.array)
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      }), INVALID;
    if (ctx.data.length < this._def.items.length)
      return addIssueToContext(ctx, {
        code: ZodIssueCode.too_small,
        minimum: this._def.items.length,
        inclusive: !0,
        exact: !1,
        type: "array"
      }), INVALID;
    if (!this._def.rest && ctx.data.length > this._def.items.length)
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_big,
        maximum: this._def.items.length,
        inclusive: !0,
        exact: !1,
        type: "array"
      }), status.dirty();
    let items = [...ctx.data].map((item, itemIndex) => {
      let schema = this._def.items[itemIndex] || this._def.rest;
      if (!schema)
        return null;
      return schema._parse(new ParseInputLazyPath(ctx, item, ctx.path, itemIndex));
    }).filter((x) => !!x);
    if (ctx.common.async)
      return Promise.all(items).then((results) => ParseStatus.mergeArray(status, results));
    else
      return ParseStatus.mergeArray(status, items);
  }
  get items() {
    return this._def.items;
  }
  rest(rest) {
    return new ZodTuple({
      ...this._def,
      rest
    });
  }
}
ZodTuple.create = (schemas, params) => {
  if (!Array.isArray(schemas))
    throw Error("You must pass an array of schemas to z.tuple([ ... ])");
  return new ZodTuple({
    items: schemas,
    typeName: ZodFirstPartyTypeKind.ZodTuple,
    rest: null,
    ...processCreateParams(params)
  });
};

class ZodRecord extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    let { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object)
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      }), INVALID;
    let pairs = [], keyType = this._def.keyType, valueType = this._def.valueType;
    for (let key in ctx.data)
      pairs.push({
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, key)),
        value: valueType._parse(new ParseInputLazyPath(ctx, ctx.data[key], ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    if (ctx.common.async)
      return ParseStatus.mergeObjectAsync(status, pairs);
    else
      return ParseStatus.mergeObjectSync(status, pairs);
  }
  get element() {
    return this._def.valueType;
  }
  static create(first, second, third) {
    if (second instanceof ZodType)
      return new ZodRecord({
        keyType: first,
        valueType: second,
        typeName: ZodFirstPartyTypeKind.ZodRecord,
        ...processCreateParams(third)
      });
    return new ZodRecord({
      keyType: ZodString.create(),
      valueType: first,
      typeName: ZodFirstPartyTypeKind.ZodRecord,
      ...processCreateParams(second)
    });
  }
}

class ZodMap extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    let { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.map)
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.map,
        received: ctx.parsedType
      }), INVALID;
    let keyType = this._def.keyType, valueType = this._def.valueType, pairs = [...ctx.data.entries()].map(([key, value], index) => ({
      key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, [index, "key"])),
      value: valueType._parse(new ParseInputLazyPath(ctx, value, ctx.path, [index, "value"]))
    }));
    if (ctx.common.async) {
      let finalMap = /* @__PURE__ */ new Map;
      return Promise.resolve().then(async () => {
        for (let pair of pairs) {
          let key = await pair.key, value = await pair.value;
          if (key.status === "aborted" || value.status === "aborted")
            return INVALID;
          if (key.status === "dirty" || value.status === "dirty")
            status.dirty();
          finalMap.set(key.value, value.value);
        }
        return { status: status.value, value: finalMap };
      });
    } else {
      let finalMap = /* @__PURE__ */ new Map;
      for (let pair of pairs) {
        let { key, value } = pair;
        if (key.status === "aborted" || value.status === "aborted")
          return INVALID;
        if (key.status === "dirty" || value.status === "dirty")
          status.dirty();
        finalMap.set(key.value, value.value);
      }
      return { status: status.value, value: finalMap };
    }
  }
}
ZodMap.create = (keyType, valueType, params) => new ZodMap({
  valueType,
  keyType,
  typeName: ZodFirstPartyTypeKind.ZodMap,
  ...processCreateParams(params)
});

class ZodSet extends ZodType {
  _parse(input) {
    let { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.set)
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.set,
        received: ctx.parsedType
      }), INVALID;
    let def = this._def;
    if (def.minSize !== null) {
      if (ctx.data.size < def.minSize.value)
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minSize.value,
          type: "set",
          inclusive: !0,
          exact: !1,
          message: def.minSize.message
        }), status.dirty();
    }
    if (def.maxSize !== null) {
      if (ctx.data.size > def.maxSize.value)
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxSize.value,
          type: "set",
          inclusive: !0,
          exact: !1,
          message: def.maxSize.message
        }), status.dirty();
    }
    let valueType = this._def.valueType;
    function finalizeSet(elements) {
      let parsedSet = /* @__PURE__ */ new Set;
      for (let element of elements) {
        if (element.status === "aborted")
          return INVALID;
        if (element.status === "dirty")
          status.dirty();
        parsedSet.add(element.value);
      }
      return { status: status.value, value: parsedSet };
    }
    let elements = [...ctx.data.values()].map((item, i) => valueType._parse(new ParseInputLazyPath(ctx, item, ctx.path, i)));
    if (ctx.common.async)
      return Promise.all(elements).then((elements) => finalizeSet(elements));
    else
      return finalizeSet(elements);
  }
  min(minSize, message) {
    return new ZodSet({
      ...this._def,
      minSize: { value: minSize, message: errorUtil.toString(message) }
    });
  }
  max(maxSize, message) {
    return new ZodSet({
      ...this._def,
      maxSize: { value: maxSize, message: errorUtil.toString(message) }
    });
  }
  size(size, message) {
    return this.min(size, message).max(size, message);
  }
  nonempty(message) {
    return this.min(1, message);
  }
}
ZodSet.create = (valueType, params) => new ZodSet({
  valueType,
  minSize: null,
  maxSize: null,
  typeName: ZodFirstPartyTypeKind.ZodSet,
  ...processCreateParams(params)
});

class ZodFunction extends ZodType {
  constructor() {
    super(...arguments);
    this.validate = this.implement;
  }
  _parse(input) {
    let { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.function)
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.function,
        received: ctx.parsedType
      }), INVALID;
    function makeArgsIssue(args, error) {
      return makeIssue({
        data: args,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_arguments,
          argumentsError: error
        }
      });
    }
    function makeReturnsIssue(returns, error) {
      return makeIssue({
        data: returns,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_return_type,
          returnTypeError: error
        }
      });
    }
    let params = { errorMap: ctx.common.contextualErrorMap }, fn = ctx.data;
    if (this._def.returns instanceof ZodPromise) {
      let me = this;
      return OK(async function(...args) {
        let error = new ZodError([]), parsedArgs = await me._def.args.parseAsync(args, params).catch((e) => {
          throw error.addIssue(makeArgsIssue(args, e)), error;
        }), result = await Reflect.apply(fn, this, parsedArgs);
        return await me._def.returns._def.type.parseAsync(result, params).catch((e) => {
          throw error.addIssue(makeReturnsIssue(result, e)), error;
        });
      });
    } else {
      let me = this;
      return OK(function(...args) {
        let parsedArgs = me._def.args.safeParse(args, params);
        if (!parsedArgs.success)
          throw new ZodError([makeArgsIssue(args, parsedArgs.error)]);
        let result = Reflect.apply(fn, this, parsedArgs.data), parsedReturns = me._def.returns.safeParse(result, params);
        if (!parsedReturns.success)
          throw new ZodError([makeReturnsIssue(result, parsedReturns.error)]);
        return parsedReturns.data;
      });
    }
  }
  parameters() {
    return this._def.args;
  }
  returnType() {
    return this._def.returns;
  }
  args(...items) {
    return new ZodFunction({
      ...this._def,
      args: ZodTuple.create(items).rest(ZodUnknown.create())
    });
  }
  returns(returnType) {
    return new ZodFunction({
      ...this._def,
      returns: returnType
    });
  }
  implement(func) {
    return this.parse(func);
  }
  strictImplement(func) {
    return this.parse(func);
  }
  static create(args, returns, params) {
    return new ZodFunction({
      args: args ? args : ZodTuple.create([]).rest(ZodUnknown.create()),
      returns: returns || ZodUnknown.create(),
      typeName: ZodFirstPartyTypeKind.ZodFunction,
      ...processCreateParams(params)
    });
  }
}

class ZodLazy extends ZodType {
  get schema() {
    return this._def.getter();
  }
  _parse(input) {
    let { ctx } = this._processInputParams(input);
    return this._def.getter()._parse({ data: ctx.data, path: ctx.path, parent: ctx });
  }
}
ZodLazy.create = (getter, params) => new ZodLazy({
  getter,
  typeName: ZodFirstPartyTypeKind.ZodLazy,
  ...processCreateParams(params)
});

class ZodLiteral extends ZodType {
  _parse(input) {
    if (input.data !== this._def.value) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_literal,
        expected: this._def.value
      }), INVALID;
    }
    return { status: "valid", value: input.data };
  }
  get value() {
    return this._def.value;
  }
}
ZodLiteral.create = (value, params) => new ZodLiteral({
  value,
  typeName: ZodFirstPartyTypeKind.ZodLiteral,
  ...processCreateParams(params)
});
function createZodEnum(values, params) {
  return new ZodEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodEnum,
    ...processCreateParams(params)
  });
}

class ZodEnum extends ZodType {
  _parse(input) {
    if (typeof input.data !== "string") {
      let ctx = this._getOrReturnCtx(input), expectedValues = this._def.values;
      return addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      }), INVALID;
    }
    if (!this._cache)
      this._cache = new Set(this._def.values);
    if (!this._cache.has(input.data)) {
      let ctx = this._getOrReturnCtx(input), expectedValues = this._def.values;
      return addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      }), INVALID;
    }
    return OK(input.data);
  }
  get options() {
    return this._def.values;
  }
  get enum() {
    let enumValues = {};
    for (let val of this._def.values)
      enumValues[val] = val;
    return enumValues;
  }
  get Values() {
    let enumValues = {};
    for (let val of this._def.values)
      enumValues[val] = val;
    return enumValues;
  }
  get Enum() {
    let enumValues = {};
    for (let val of this._def.values)
      enumValues[val] = val;
    return enumValues;
  }
  extract(values, newDef = this._def) {
    return ZodEnum.create(values, {
      ...this._def,
      ...newDef
    });
  }
  exclude(values, newDef = this._def) {
    return ZodEnum.create(this.options.filter((opt) => !values.includes(opt)), {
      ...this._def,
      ...newDef
    });
  }
}
ZodEnum.create = createZodEnum;

class ZodNativeEnum extends ZodType {
  _parse(input) {
    let nativeEnumValues = util.getValidEnumValues(this._def.values), ctx = this._getOrReturnCtx(input);
    if (ctx.parsedType !== ZodParsedType.string && ctx.parsedType !== ZodParsedType.number) {
      let expectedValues = util.objectValues(nativeEnumValues);
      return addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      }), INVALID;
    }
    if (!this._cache)
      this._cache = new Set(util.getValidEnumValues(this._def.values));
    if (!this._cache.has(input.data)) {
      let expectedValues = util.objectValues(nativeEnumValues);
      return addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      }), INVALID;
    }
    return OK(input.data);
  }
  get enum() {
    return this._def.values;
  }
}
ZodNativeEnum.create = (values, params) => new ZodNativeEnum({
  values,
  typeName: ZodFirstPartyTypeKind.ZodNativeEnum,
  ...processCreateParams(params)
});

class ZodPromise extends ZodType {
  unwrap() {
    return this._def.type;
  }
  _parse(input) {
    let { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.promise && ctx.common.async === !1)
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.promise,
        received: ctx.parsedType
      }), INVALID;
    let promisified = ctx.parsedType === ZodParsedType.promise ? ctx.data : Promise.resolve(ctx.data);
    return OK(promisified.then((data) => this._def.type.parseAsync(data, {
      path: ctx.path,
      errorMap: ctx.common.contextualErrorMap
    })));
  }
}
ZodPromise.create = (schema, params) => new ZodPromise({
  type: schema,
  typeName: ZodFirstPartyTypeKind.ZodPromise,
  ...processCreateParams(params)
});

class ZodEffects extends ZodType {
  innerType() {
    return this._def.schema;
  }
  sourceType() {
    return this._def.schema._def.typeName === ZodFirstPartyTypeKind.ZodEffects ? this._def.schema.sourceType() : this._def.schema;
  }
  _parse(input) {
    let { status, ctx } = this._processInputParams(input), effect = this._def.effect || null, checkCtx = {
      addIssue: (arg) => {
        if (addIssueToContext(ctx, arg), arg.fatal)
          status.abort();
        else
          status.dirty();
      },
      get path() {
        return ctx.path;
      }
    };
    if (checkCtx.addIssue = checkCtx.addIssue.bind(checkCtx), effect.type === "preprocess") {
      let processed = effect.transform(ctx.data, checkCtx);
      if (ctx.common.async)
        return Promise.resolve(processed).then(async (processed) => {
          if (status.value === "aborted")
            return INVALID;
          let result = await this._def.schema._parseAsync({
            data: processed,
            path: ctx.path,
            parent: ctx
          });
          if (result.status === "aborted")
            return INVALID;
          if (result.status === "dirty")
            return DIRTY(result.value);
          if (status.value === "dirty")
            return DIRTY(result.value);
          return result;
        });
      else {
        if (status.value === "aborted")
          return INVALID;
        let result = this._def.schema._parseSync({
          data: processed,
          path: ctx.path,
          parent: ctx
        });
        if (result.status === "aborted")
          return INVALID;
        if (result.status === "dirty")
          return DIRTY(result.value);
        if (status.value === "dirty")
          return DIRTY(result.value);
        return result;
      }
    }
    if (effect.type === "refinement") {
      let executeRefinement = (acc) => {
        let result = effect.refinement(acc, checkCtx);
        if (ctx.common.async)
          return Promise.resolve(result);
        if (result instanceof Promise)
          throw Error("Async refinement encountered during synchronous parse operation. Use .parseAsync instead.");
        return acc;
      };
      if (ctx.common.async === !1) {
        let inner = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inner.status === "aborted")
          return INVALID;
        if (inner.status === "dirty")
          status.dirty();
        return executeRefinement(inner.value), { status: status.value, value: inner.value };
      } else
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((inner) => {
          if (inner.status === "aborted")
            return INVALID;
          if (inner.status === "dirty")
            status.dirty();
          return executeRefinement(inner.value).then(() => ({ status: status.value, value: inner.value }));
        });
    }
    if (effect.type === "transform")
      if (ctx.common.async === !1) {
        let base = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (!isValid(base))
          return INVALID;
        let result = effect.transform(base.value, checkCtx);
        if (result instanceof Promise)
          throw Error("Asynchronous transform encountered during synchronous parse operation. Use .parseAsync instead.");
        return { status: status.value, value: result };
      } else
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((base) => {
          if (!isValid(base))
            return INVALID;
          return Promise.resolve(effect.transform(base.value, checkCtx)).then((result) => ({
            status: status.value,
            value: result
          }));
        });
    util.assertNever(effect);
  }
}
ZodEffects.create = (schema, effect, params) => new ZodEffects({
  schema,
  typeName: ZodFirstPartyTypeKind.ZodEffects,
  effect,
  ...processCreateParams(params)
});
ZodEffects.createWithPreprocess = (preprocess, schema, params) => new ZodEffects({
  schema,
  effect: { type: "preprocess", transform: preprocess },
  typeName: ZodFirstPartyTypeKind.ZodEffects,
  ...processCreateParams(params)
});
class ZodOptional extends ZodType {
  _parse(input) {
    if (this._getType(input) === ZodParsedType.undefined)
      return OK(void 0);
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
}
ZodOptional.create = (type, params) => new ZodOptional({
  innerType: type,
  typeName: ZodFirstPartyTypeKind.ZodOptional,
  ...processCreateParams(params)
});

class ZodNullable extends ZodType {
  _parse(input) {
    if (this._getType(input) === ZodParsedType.null)
      return OK(null);
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
}
ZodNullable.create = (type, params) => new ZodNullable({
  innerType: type,
  typeName: ZodFirstPartyTypeKind.ZodNullable,
  ...processCreateParams(params)
});

class ZodDefault extends ZodType {
  _parse(input) {
    let { ctx } = this._processInputParams(input), data = ctx.data;
    if (ctx.parsedType === ZodParsedType.undefined)
      data = this._def.defaultValue();
    return this._def.innerType._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  removeDefault() {
    return this._def.innerType;
  }
}
ZodDefault.create = (type, params) => new ZodDefault({
  innerType: type,
  typeName: ZodFirstPartyTypeKind.ZodDefault,
  defaultValue: typeof params.default === "function" ? params.default : () => params.default,
  ...processCreateParams(params)
});

class ZodCatch extends ZodType {
  _parse(input) {
    let { ctx } = this._processInputParams(input), newCtx = {
      ...ctx,
      common: {
        ...ctx.common,
        issues: []
      }
    }, result = this._def.innerType._parse({
      data: newCtx.data,
      path: newCtx.path,
      parent: {
        ...newCtx
      }
    });
    if (isAsync(result))
      return result.then((result) => ({
        status: "valid",
        value: result.status === "valid" ? result.value : this._def.catchValue({
          get error() {
            return new ZodError(newCtx.common.issues);
          },
          input: newCtx.data
        })
      }));
    else
      return {
        status: "valid",
        value: result.status === "valid" ? result.value : this._def.catchValue({
          get error() {
            return new ZodError(newCtx.common.issues);
          },
          input: newCtx.data
        })
      };
  }
  removeCatch() {
    return this._def.innerType;
  }
}
ZodCatch.create = (type, params) => new ZodCatch({
  innerType: type,
  typeName: ZodFirstPartyTypeKind.ZodCatch,
  catchValue: typeof params.catch === "function" ? params.catch : () => params.catch,
  ...processCreateParams(params)
});

class ZodNaN extends ZodType {
  _parse(input) {
    if (this._getType(input) !== ZodParsedType.nan) {
      let ctx = this._getOrReturnCtx(input);
      return addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.nan,
        received: ctx.parsedType
      }), INVALID;
    }
    return { status: "valid", value: input.data };
  }
}
ZodNaN.create = (params) => new ZodNaN({
  typeName: ZodFirstPartyTypeKind.ZodNaN,
  ...processCreateParams(params)
});
var BRAND = Symbol("zod_brand");

class ZodBranded extends ZodType {
  _parse(input) {
    let { ctx } = this._processInputParams(input), data = ctx.data;
    return this._def.type._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  unwrap() {
    return this._def.type;
  }
}

class ZodPipeline extends ZodType {
  _parse(input) {
    let { status, ctx } = this._processInputParams(input);
    if (ctx.common.async)
      return (async () => {
        let inResult = await this._def.in._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inResult.status === "aborted")
          return INVALID;
        if (inResult.status === "dirty")
          return status.dirty(), DIRTY(inResult.value);
        else
          return this._def.out._parseAsync({
            data: inResult.value,
            path: ctx.path,
            parent: ctx
          });
      })();
    else {
      let inResult = this._def.in._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
      if (inResult.status === "aborted")
        return INVALID;
      if (inResult.status === "dirty")
        return status.dirty(), {
          status: "dirty",
          value: inResult.value
        };
      else
        return this._def.out._parseSync({
          data: inResult.value,
          path: ctx.path,
          parent: ctx
        });
    }
  }
  static create(a, b) {
    return new ZodPipeline({
      in: a,
      out: b,
      typeName: ZodFirstPartyTypeKind.ZodPipeline
    });
  }
}

class ZodReadonly extends ZodType {
  _parse(input) {
    let result = this._def.innerType._parse(input), freeze = (data) => {
      if (isValid(data))
        data.value = Object.freeze(data.value);
      return data;
    };
    return isAsync(result) ? result.then((data) => freeze(data)) : freeze(result);
  }
  unwrap() {
    return this._def.innerType;
  }
}
ZodReadonly.create = (type, params) => new ZodReadonly({
  innerType: type,
  typeName: ZodFirstPartyTypeKind.ZodReadonly,
  ...processCreateParams(params)
});
var late = {
  object: ZodObject.lazycreate
}, ZodFirstPartyTypeKind;
(function(ZodFirstPartyTypeKind) {
  ZodFirstPartyTypeKind.ZodString = "ZodString", ZodFirstPartyTypeKind.ZodNumber = "ZodNumber", ZodFirstPartyTypeKind.ZodNaN = "ZodNaN", ZodFirstPartyTypeKind.ZodBigInt = "ZodBigInt", ZodFirstPartyTypeKind.ZodBoolean = "ZodBoolean", ZodFirstPartyTypeKind.ZodDate = "ZodDate", ZodFirstPartyTypeKind.ZodSymbol = "ZodSymbol", ZodFirstPartyTypeKind.ZodUndefined = "ZodUndefined", ZodFirstPartyTypeKind.ZodNull = "ZodNull", ZodFirstPartyTypeKind.ZodAny = "ZodAny", ZodFirstPartyTypeKind.ZodUnknown = "ZodUnknown", ZodFirstPartyTypeKind.ZodNever = "ZodNever", ZodFirstPartyTypeKind.ZodVoid = "ZodVoid", ZodFirstPartyTypeKind.ZodArray = "ZodArray", ZodFirstPartyTypeKind.ZodObject = "ZodObject", ZodFirstPartyTypeKind.ZodUnion = "ZodUnion", ZodFirstPartyTypeKind.ZodDiscriminatedUnion = "ZodDiscriminatedUnion", ZodFirstPartyTypeKind.ZodIntersection = "ZodIntersection", ZodFirstPartyTypeKind.ZodTuple = "ZodTuple", ZodFirstPartyTypeKind.ZodRecord = "ZodRecord", ZodFirstPartyTypeKind.ZodMap = "ZodMap", ZodFirstPartyTypeKind.ZodSet = "ZodSet", ZodFirstPartyTypeKind.ZodFunction = "ZodFunction", ZodFirstPartyTypeKind.ZodLazy = "ZodLazy", ZodFirstPartyTypeKind.ZodLiteral = "ZodLiteral", ZodFirstPartyTypeKind.ZodEnum = "ZodEnum", ZodFirstPartyTypeKind.ZodEffects = "ZodEffects", ZodFirstPartyTypeKind.ZodNativeEnum = "ZodNativeEnum", ZodFirstPartyTypeKind.ZodOptional = "ZodOptional", ZodFirstPartyTypeKind.ZodNullable = "ZodNullable", ZodFirstPartyTypeKind.ZodDefault = "ZodDefault", ZodFirstPartyTypeKind.ZodCatch = "ZodCatch", ZodFirstPartyTypeKind.ZodPromise = "ZodPromise", ZodFirstPartyTypeKind.ZodBranded = "ZodBranded", ZodFirstPartyTypeKind.ZodPipeline = "ZodPipeline", ZodFirstPartyTypeKind.ZodReadonly = "ZodReadonly";
})(ZodFirstPartyTypeKind || (ZodFirstPartyTypeKind = {}));
var stringType = ZodString.create, numberType = ZodNumber.create, nanType = ZodNaN.create, bigIntType = ZodBigInt.create, booleanType = ZodBoolean.create, dateType = ZodDate.create, symbolType = ZodSymbol.create, undefinedType = ZodUndefined.create, nullType = ZodNull.create, anyType = ZodAny.create, unknownType = ZodUnknown.create, neverType = ZodNever.create, voidType = ZodVoid.create, arrayType = ZodArray.create, { create: objectType, strictCreate: strictObjectType } = ZodObject, unionType = ZodUnion.create, discriminatedUnionType = ZodDiscriminatedUnion.create, intersectionType = ZodIntersection.create, tupleType = ZodTuple.create, recordType = ZodRecord.create, mapType = ZodMap.create, setType = ZodSet.create, functionType = ZodFunction.create, lazyType = ZodLazy.create, literalType = ZodLiteral.create, enumType = ZodEnum.create, nativeEnumType = ZodNativeEnum.create, promiseType = ZodPromise.create, effectsType = ZodEffects.create, optionalType = ZodOptional.create, nullableType = ZodNullable.create, preprocessType = ZodEffects.createWithPreprocess, pipelineType = ZodPipeline.create;

// node_modules/zod/v4/mini/external.js
init_core2();

// node_modules/zod/v4/mini/parse.js
init_core2();
// node_modules/zod/v4/mini/schemas.js
init_core2();
init_util();
var ZodMiniType = /* @__PURE__ */ $constructor("ZodMiniType", (inst, def) => {
  if (!inst._zod)
    throw Error("Uninitialized schema in ZodMiniType.");
  $ZodType.init(inst, def), inst.def = def, inst.type = def.type;
}, {
  get with() {
    return this.check;
  },
  set with(value) {
    own(this, "with", value);
  },
  parse(data, params) {
    return parse2(this, data, params, { callee: this.parse });
  },
  parseAsync(data, params) {
    return parseAsync(this, data, params, { callee: this.parseAsync });
  },
  safeParse(data, params) {
    return safeParse(this, data, params);
  },
  safeParseAsync(data, params) {
    return safeParseAsync(this, data, params);
  },
  check(...checks) {
    let def = this.def;
    return this.clone({
      ...def,
      checks: [
        ...def.checks ?? [],
        ...checks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
      ]
    }, { parent: !0 });
  },
  clone(_def, params) {
    return clone(this, _def, params);
  },
  brand() {
    return this;
  },
  register(reg, meta) {
    return reg.add(this, meta), this;
  },
  apply(fn, ...args) {
    return args.length === 0 ? fn(this) : fn(this, ...args);
  }
});
var ZodMiniObject = /* @__PURE__ */ $constructor("ZodMiniObject", (inst, def) => {
  $ZodObject.init(inst, def), ZodMiniType.init(inst, def), installLazyProp(inst, "shape", (self) => self._zod.def.shape, !1);
});
function object(shape, params) {
  let def = {
    type: "object",
    shape: shape ?? {},
    ...normalizeParams(params)
  };
  return new ZodMiniObject(def);
}
// node_modules/zod/v4/mini/external.js
init_json_schema_processors();
init_locales();
// node_modules/@modelcontextprotocol/sdk/dist/esm/server/zod-compat.js
function isZ4Schema(s) {
  return !!s._zod;
}
function objectFromShape(shape) {
  let values = Object.values(shape);
  if (values.length === 0)
    return object({});
  let allV4 = values.every(isZ4Schema), allV3 = values.every((s) => !isZ4Schema(s));
  if (allV4)
    return object(shape);
  if (allV3)
    return objectType(shape);
  throw Error("Mixed Zod versions detected in object shape.");
}
function safeParse2(schema, data) {
  if (isZ4Schema(schema))
    return safeParse(schema, data);
  return schema.safeParse(data);
}
async function safeParseAsync2(schema, data) {
  if (isZ4Schema(schema))
    return await safeParseAsync(schema, data);
  return await schema.safeParseAsync(data);
}
function getObjectShape(schema) {
  if (!schema)
    return;
  let rawShape;
  if (isZ4Schema(schema))
    rawShape = schema._zod?.def?.shape;
  else
    rawShape = schema.shape;
  if (!rawShape)
    return;
  if (typeof rawShape === "function")
    try {
      return rawShape();
    } catch {
      return;
    }
  return rawShape;
}
function normalizeObjectSchema(schema) {
  if (!schema)
    return;
  if (typeof schema === "object") {
    let asV3 = schema, asV4 = schema;
    if (!asV3._def && !asV4._zod) {
      let values = Object.values(schema);
      if (values.length > 0 && values.every((v) => typeof v === "object" && v !== null && (v._def !== void 0 || v._zod !== void 0 || typeof v.parse === "function")))
        return objectFromShape(schema);
    }
  }
  if (isZ4Schema(schema)) {
    let def = schema._zod?.def;
    if (def && (def.type === "object" || def.shape !== void 0))
      return schema;
  } else if (schema.shape !== void 0)
    return schema;
  return;
}
function getDotPath(path) {
  if (path.length === 0)
    return "object root";
  return path.reduce((acc, seg, index) => {
    if (index === 0)
      return String(seg);
    if (typeof seg === "number")
      return `${acc}[${seg}]`;
    return `${acc}.${seg}`;
  }, "");
}
function getParseErrorMessage(error) {
  if (error && typeof error === "object") {
    if ("issues" in error && Array.isArray(error.issues) && error.issues.length > 0)
      return error.issues.map((i) => {
        if (!i.path?.length)
          return i.message;
        return `${i.message} at ${getDotPath(i.path)}`;
      }).join(`
`);
    if ("message" in error && typeof error.message === "string")
      return error.message;
    try {
      return JSON.stringify(error);
    } catch {
      return String(error);
    }
  }
  return String(error);
}
function getSchemaDescription(schema) {
  return schema.description;
}
function isSchemaOptional(schema) {
  if (isZ4Schema(schema))
    return schema._zod?.def?.type === "optional";
  let v3Schema = schema;
  if (typeof schema.isOptional === "function")
    return schema.isOptional();
  return v3Schema._def?.typeName === "ZodOptional";
}
function getLiteralValue(schema) {
  if (isZ4Schema(schema)) {
    let def = schema._zod?.def;
    if (def) {
      if (def.value !== void 0)
        return def.value;
      if (Array.isArray(def.values) && def.values.length > 0)
        return def.values[0];
    }
  }
  let def = schema._def;
  if (def) {
    if (def.value !== void 0)
      return def.value;
    if (Array.isArray(def.values) && def.values.length > 0)
      return def.values[0];
  }
  let directValue = schema.value;
  if (directValue !== void 0)
    return directValue;
  return;
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/shared/protocol.js
init_types();

// node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/interfaces.js
function isTerminal(status) {
  return status === "completed" || status === "failed" || status === "cancelled";
}

// node_modules/zod-to-json-schema/dist/esm/Options.js
var ignoreOverride = Symbol("Let zodToJsonSchema decide on which parser to use");
var defaultOptions = {
  name: void 0,
  $refStrategy: "root",
  basePath: ["#"],
  effectStrategy: "input",
  pipeStrategy: "all",
  dateStrategy: "format:date-time",
  mapStrategy: "entries",
  removeAdditionalStrategy: "passthrough",
  allowedAdditionalProperties: !0,
  rejectedAdditionalProperties: !1,
  definitionPath: "definitions",
  target: "jsonSchema7",
  strictUnions: !1,
  definitions: {},
  errorMessages: !1,
  markdownDescription: !1,
  patternStrategy: "escape",
  applyRegexFlags: !1,
  emailStrategy: "format:email",
  base64Strategy: "contentEncoding:base64",
  nameStrategy: "ref",
  openAiAnyTypeName: "OpenAiAnyType"
}, getDefaultOptions = (options) => typeof options === "string" ? {
  ...defaultOptions,
  name: options
} : {
  ...defaultOptions,
  ...options
};
// node_modules/zod-to-json-schema/dist/esm/Refs.js
var getRefs = (options) => {
  let _options = getDefaultOptions(options), currentPath = _options.name !== void 0 ? [..._options.basePath, _options.definitionPath, _options.name] : _options.basePath;
  return {
    ..._options,
    flags: { hasReferencedOpenAiAnyType: !1 },
    currentPath,
    propertyPath: void 0,
    seen: new Map(Object.entries(_options.definitions).map(([name, def]) => [
      def._def,
      {
        def: def._def,
        path: [..._options.basePath, _options.definitionPath, name],
        jsonSchema: void 0
      }
    ]))
  };
};
// node_modules/zod-to-json-schema/dist/esm/errorMessages.js
function addErrorMessage(res, key, errorMessage, refs) {
  if (!refs?.errorMessages)
    return;
  if (errorMessage)
    res.errorMessage = {
      ...res.errorMessage,
      [key]: errorMessage
    };
}
function setResponseValueAndErrors(res, key, value, errorMessage, refs) {
  res[key] = value, addErrorMessage(res, key, errorMessage, refs);
}
// node_modules/zod-to-json-schema/dist/esm/getRelativePath.js
var getRelativePath = (pathA, pathB) => {
  let i = 0;
  for (;i < pathA.length && i < pathB.length; i++)
    if (pathA[i] !== pathB[i])
      break;
  return [(pathA.length - i).toString(), ...pathB.slice(i)].join("/");
};
// node_modules/zod-to-json-schema/dist/esm/parsers/any.js
function parseAnyDef(refs) {
  if (refs.target !== "openAi")
    return {};
  let anyDefinitionPath = [
    ...refs.basePath,
    refs.definitionPath,
    refs.openAiAnyTypeName
  ];
  return refs.flags.hasReferencedOpenAiAnyType = !0, {
    $ref: refs.$refStrategy === "relative" ? getRelativePath(anyDefinitionPath, refs.currentPath) : anyDefinitionPath.join("/")
  };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/array.js
function parseArrayDef(def, refs) {
  let res = {
    type: "array"
  };
  if (def.type?._def && def.type?._def?.typeName !== ZodFirstPartyTypeKind.ZodAny)
    res.items = parseDef(def.type._def, {
      ...refs,
      currentPath: [...refs.currentPath, "items"]
    });
  if (def.minLength)
    setResponseValueAndErrors(res, "minItems", def.minLength.value, def.minLength.message, refs);
  if (def.maxLength)
    setResponseValueAndErrors(res, "maxItems", def.maxLength.value, def.maxLength.message, refs);
  if (def.exactLength)
    setResponseValueAndErrors(res, "minItems", def.exactLength.value, def.exactLength.message, refs), setResponseValueAndErrors(res, "maxItems", def.exactLength.value, def.exactLength.message, refs);
  return res;
}

// node_modules/zod-to-json-schema/dist/esm/parsers/bigint.js
function parseBigintDef(def, refs) {
  let res = {
    type: "integer",
    format: "int64"
  };
  if (!def.checks)
    return res;
  for (let check of def.checks)
    switch (check.kind) {
      case "min":
        if (refs.target === "jsonSchema7")
          if (check.inclusive)
            setResponseValueAndErrors(res, "minimum", check.value, check.message, refs);
          else
            setResponseValueAndErrors(res, "exclusiveMinimum", check.value, check.message, refs);
        else {
          if (!check.inclusive)
            res.exclusiveMinimum = !0;
          setResponseValueAndErrors(res, "minimum", check.value, check.message, refs);
        }
        break;
      case "max":
        if (refs.target === "jsonSchema7")
          if (check.inclusive)
            setResponseValueAndErrors(res, "maximum", check.value, check.message, refs);
          else
            setResponseValueAndErrors(res, "exclusiveMaximum", check.value, check.message, refs);
        else {
          if (!check.inclusive)
            res.exclusiveMaximum = !0;
          setResponseValueAndErrors(res, "maximum", check.value, check.message, refs);
        }
        break;
      case "multipleOf":
        setResponseValueAndErrors(res, "multipleOf", check.value, check.message, refs);
        break;
    }
  return res;
}

// node_modules/zod-to-json-schema/dist/esm/parsers/boolean.js
function parseBooleanDef() {
  return {
    type: "boolean"
  };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/branded.js
function parseBrandedDef(_def, refs) {
  return parseDef(_def.type._def, refs);
}

// node_modules/zod-to-json-schema/dist/esm/parsers/catch.js
var parseCatchDef = (def, refs) => parseDef(def.innerType._def, refs);

// node_modules/zod-to-json-schema/dist/esm/parsers/date.js
function parseDateDef(def, refs, overrideDateStrategy) {
  let strategy = overrideDateStrategy ?? refs.dateStrategy;
  if (Array.isArray(strategy))
    return {
      anyOf: strategy.map((item, i) => parseDateDef(def, refs, item))
    };
  switch (strategy) {
    case "string":
    case "format:date-time":
      return {
        type: "string",
        format: "date-time"
      };
    case "format:date":
      return {
        type: "string",
        format: "date"
      };
    case "integer":
      return integerDateParser(def, refs);
  }
}
var integerDateParser = (def, refs) => {
  let res = {
    type: "integer",
    format: "unix-time"
  };
  if (refs.target === "openApi3")
    return res;
  for (let check of def.checks)
    switch (check.kind) {
      case "min":
        setResponseValueAndErrors(res, "minimum", check.value, check.message, refs);
        break;
      case "max":
        setResponseValueAndErrors(res, "maximum", check.value, check.message, refs);
        break;
    }
  return res;
};

// node_modules/zod-to-json-schema/dist/esm/parsers/default.js
function parseDefaultDef(_def, refs) {
  return {
    ...parseDef(_def.innerType._def, refs),
    default: _def.defaultValue()
  };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/effects.js
function parseEffectsDef(_def, refs) {
  return refs.effectStrategy === "input" ? parseDef(_def.schema._def, refs) : parseAnyDef(refs);
}

// node_modules/zod-to-json-schema/dist/esm/parsers/enum.js
function parseEnumDef(def) {
  return {
    type: "string",
    enum: Array.from(def.values)
  };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/intersection.js
var isJsonSchema7AllOfType = (type) => {
  if ("type" in type && type.type === "string")
    return !1;
  return "allOf" in type;
};
function parseIntersectionDef(def, refs) {
  let allOf = [
    parseDef(def.left._def, {
      ...refs,
      currentPath: [...refs.currentPath, "allOf", "0"]
    }),
    parseDef(def.right._def, {
      ...refs,
      currentPath: [...refs.currentPath, "allOf", "1"]
    })
  ].filter((x) => !!x), unevaluatedProperties = refs.target === "jsonSchema2019-09" ? { unevaluatedProperties: !1 } : void 0, mergedAllOf = [];
  return allOf.forEach((schema) => {
    if (isJsonSchema7AllOfType(schema)) {
      if (mergedAllOf.push(...schema.allOf), schema.unevaluatedProperties === void 0)
        unevaluatedProperties = void 0;
    } else {
      let nestedSchema = schema;
      if ("additionalProperties" in schema && schema.additionalProperties === !1) {
        let { additionalProperties, ...rest } = schema;
        nestedSchema = rest;
      } else
        unevaluatedProperties = void 0;
      mergedAllOf.push(nestedSchema);
    }
  }), mergedAllOf.length ? {
    allOf: mergedAllOf,
    ...unevaluatedProperties
  } : void 0;
}

// node_modules/zod-to-json-schema/dist/esm/parsers/literal.js
function parseLiteralDef(def, refs) {
  let parsedType = typeof def.value;
  if (parsedType !== "bigint" && parsedType !== "number" && parsedType !== "boolean" && parsedType !== "string")
    return {
      type: Array.isArray(def.value) ? "array" : "object"
    };
  if (refs.target === "openApi3")
    return {
      type: parsedType === "bigint" ? "integer" : parsedType,
      enum: [def.value]
    };
  return {
    type: parsedType === "bigint" ? "integer" : parsedType,
    const: def.value
  };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/string.js
var emojiRegex2 = void 0, zodPatterns = {
  cuid: /^[cC][^\s-]{8,}$/,
  cuid2: /^[0-9a-z]+$/,
  ulid: /^[0-9A-HJKMNP-TV-Z]{26}$/,
  email: /^(?!\.)(?!.*\.\.)([a-zA-Z0-9_'+\-\.]*)[a-zA-Z0-9_+-]@([a-zA-Z0-9][a-zA-Z0-9\-]*\.)+[a-zA-Z]{2,}$/,
  emoji: () => {
    if (emojiRegex2 === void 0)
      emojiRegex2 = RegExp("^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$", "u");
    return emojiRegex2;
  },
  uuid: /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/,
  ipv4: /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/,
  ipv4Cidr: /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/,
  ipv6: /^(([a-f0-9]{1,4}:){7}|::([a-f0-9]{1,4}:){0,6}|([a-f0-9]{1,4}:){1}:([a-f0-9]{1,4}:){0,5}|([a-f0-9]{1,4}:){2}:([a-f0-9]{1,4}:){0,4}|([a-f0-9]{1,4}:){3}:([a-f0-9]{1,4}:){0,3}|([a-f0-9]{1,4}:){4}:([a-f0-9]{1,4}:){0,2}|([a-f0-9]{1,4}:){5}:([a-f0-9]{1,4}:){0,1})([a-f0-9]{1,4}|(((25[0-5])|(2[0-4][0-9])|(1[0-9]{2})|([0-9]{1,2}))\.){3}((25[0-5])|(2[0-4][0-9])|(1[0-9]{2})|([0-9]{1,2})))$/,
  ipv6Cidr: /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/,
  base64: /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/,
  base64url: /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/,
  nanoid: /^[a-zA-Z0-9_-]{21}$/,
  jwt: /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/
};
function parseStringDef(def, refs) {
  let res = {
    type: "string"
  };
  if (def.checks)
    for (let check of def.checks)
      switch (check.kind) {
        case "min":
          setResponseValueAndErrors(res, "minLength", typeof res.minLength === "number" ? Math.max(res.minLength, check.value) : check.value, check.message, refs);
          break;
        case "max":
          setResponseValueAndErrors(res, "maxLength", typeof res.maxLength === "number" ? Math.min(res.maxLength, check.value) : check.value, check.message, refs);
          break;
        case "email":
          switch (refs.emailStrategy) {
            case "format:email":
              addFormat(res, "email", check.message, refs);
              break;
            case "format:idn-email":
              addFormat(res, "idn-email", check.message, refs);
              break;
            case "pattern:zod":
              addPattern2(res, zodPatterns.email, check.message, refs);
              break;
          }
          break;
        case "url":
          addFormat(res, "uri", check.message, refs);
          break;
        case "uuid":
          addFormat(res, "uuid", check.message, refs);
          break;
        case "regex":
          addPattern2(res, check.regex, check.message, refs);
          break;
        case "cuid":
          addPattern2(res, zodPatterns.cuid, check.message, refs);
          break;
        case "cuid2":
          addPattern2(res, zodPatterns.cuid2, check.message, refs);
          break;
        case "startsWith":
          addPattern2(res, RegExp(`^${escapeLiteralCheckValue(check.value, refs)}`), check.message, refs);
          break;
        case "endsWith":
          addPattern2(res, RegExp(`${escapeLiteralCheckValue(check.value, refs)}$`), check.message, refs);
          break;
        case "datetime":
          addFormat(res, "date-time", check.message, refs);
          break;
        case "date":
          addFormat(res, "date", check.message, refs);
          break;
        case "time":
          addFormat(res, "time", check.message, refs);
          break;
        case "duration":
          addFormat(res, "duration", check.message, refs);
          break;
        case "length":
          setResponseValueAndErrors(res, "minLength", typeof res.minLength === "number" ? Math.max(res.minLength, check.value) : check.value, check.message, refs), setResponseValueAndErrors(res, "maxLength", typeof res.maxLength === "number" ? Math.min(res.maxLength, check.value) : check.value, check.message, refs);
          break;
        case "includes": {
          addPattern2(res, RegExp(escapeLiteralCheckValue(check.value, refs)), check.message, refs);
          break;
        }
        case "ip": {
          if (check.version !== "v6")
            addFormat(res, "ipv4", check.message, refs);
          if (check.version !== "v4")
            addFormat(res, "ipv6", check.message, refs);
          break;
        }
        case "base64url":
          addPattern2(res, zodPatterns.base64url, check.message, refs);
          break;
        case "jwt":
          addPattern2(res, zodPatterns.jwt, check.message, refs);
          break;
        case "cidr": {
          if (check.version !== "v6")
            addPattern2(res, zodPatterns.ipv4Cidr, check.message, refs);
          if (check.version !== "v4")
            addPattern2(res, zodPatterns.ipv6Cidr, check.message, refs);
          break;
        }
        case "emoji":
          addPattern2(res, zodPatterns.emoji(), check.message, refs);
          break;
        case "ulid": {
          addPattern2(res, zodPatterns.ulid, check.message, refs);
          break;
        }
        case "base64": {
          switch (refs.base64Strategy) {
            case "format:binary": {
              addFormat(res, "binary", check.message, refs);
              break;
            }
            case "contentEncoding:base64": {
              setResponseValueAndErrors(res, "contentEncoding", "base64", check.message, refs);
              break;
            }
            case "pattern:zod": {
              addPattern2(res, zodPatterns.base64, check.message, refs);
              break;
            }
          }
          break;
        }
        case "nanoid":
          addPattern2(res, zodPatterns.nanoid, check.message, refs);
        case "toLowerCase":
        case "toUpperCase":
        case "trim":
          break;
        default:
          ((_) => {})(check);
      }
  return res;
}
function escapeLiteralCheckValue(literal, refs) {
  return refs.patternStrategy === "escape" ? escapeNonAlphaNumeric(literal) : literal;
}
var ALPHA_NUMERIC = new Set("ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvxyz0123456789");
function escapeNonAlphaNumeric(source) {
  let result = "";
  for (let i = 0;i < source.length; i++) {
    if (!ALPHA_NUMERIC.has(source[i]))
      result += "\\";
    result += source[i];
  }
  return result;
}
function addFormat(schema, value, message, refs) {
  if (schema.format || schema.anyOf?.some((x) => x.format)) {
    if (!schema.anyOf)
      schema.anyOf = [];
    if (schema.format) {
      if (schema.anyOf.push({
        format: schema.format,
        ...schema.errorMessage && refs.errorMessages && {
          errorMessage: { format: schema.errorMessage.format }
        }
      }), delete schema.format, schema.errorMessage) {
        if (delete schema.errorMessage.format, Object.keys(schema.errorMessage).length === 0)
          delete schema.errorMessage;
      }
    }
    schema.anyOf.push({
      format: value,
      ...message && refs.errorMessages && { errorMessage: { format: message } }
    });
  } else
    setResponseValueAndErrors(schema, "format", value, message, refs);
}
function addPattern2(schema, regex, message, refs) {
  if (schema.pattern || schema.allOf?.some((x) => x.pattern)) {
    if (!schema.allOf)
      schema.allOf = [];
    if (schema.pattern) {
      if (schema.allOf.push({
        pattern: schema.pattern,
        ...schema.errorMessage && refs.errorMessages && {
          errorMessage: { pattern: schema.errorMessage.pattern }
        }
      }), delete schema.pattern, schema.errorMessage) {
        if (delete schema.errorMessage.pattern, Object.keys(schema.errorMessage).length === 0)
          delete schema.errorMessage;
      }
    }
    schema.allOf.push({
      pattern: stringifyRegExpWithFlags(regex, refs),
      ...message && refs.errorMessages && { errorMessage: { pattern: message } }
    });
  } else
    setResponseValueAndErrors(schema, "pattern", stringifyRegExpWithFlags(regex, refs), message, refs);
}
function stringifyRegExpWithFlags(regex, refs) {
  if (!refs.applyRegexFlags || !regex.flags)
    return regex.source;
  let flags = {
    i: regex.flags.includes("i"),
    m: regex.flags.includes("m"),
    s: regex.flags.includes("s")
  }, source = flags.i ? regex.source.toLowerCase() : regex.source, pattern = "", isEscaped = !1, inCharGroup = !1, inCharRange = !1;
  for (let i = 0;i < source.length; i++) {
    if (isEscaped) {
      pattern += source[i], isEscaped = !1;
      continue;
    }
    if (flags.i) {
      if (inCharGroup) {
        if (source[i].match(/[a-z]/)) {
          if (inCharRange)
            pattern += source[i], pattern += `${source[i - 2]}-${source[i]}`.toUpperCase(), inCharRange = !1;
          else if (source[i + 1] === "-" && source[i + 2]?.match(/[a-z]/))
            pattern += source[i], inCharRange = !0;
          else
            pattern += `${source[i]}${source[i].toUpperCase()}`;
          continue;
        }
      } else if (source[i].match(/[a-z]/)) {
        pattern += `[${source[i]}${source[i].toUpperCase()}]`;
        continue;
      }
    }
    if (flags.m) {
      if (source[i] === "^") {
        pattern += `(^|(?<=[\r
]))`;
        continue;
      } else if (source[i] === "$") {
        pattern += `($|(?=[\r
]))`;
        continue;
      }
    }
    if (flags.s && source[i] === ".") {
      pattern += inCharGroup ? `${source[i]}\r
` : `[${source[i]}\r
]`;
      continue;
    }
    if (pattern += source[i], source[i] === "\\")
      isEscaped = !0;
    else if (inCharGroup && source[i] === "]")
      inCharGroup = !1;
    else if (!inCharGroup && source[i] === "[")
      inCharGroup = !0;
  }
  try {
    new RegExp(pattern);
  } catch {
    return console.warn(`Could not convert regex pattern at ${refs.currentPath.join("/")} to a flag-independent form! Falling back to the flag-ignorant source`), regex.source;
  }
  return pattern;
}

// node_modules/zod-to-json-schema/dist/esm/parsers/record.js
function parseRecordDef(def, refs) {
  if (refs.target === "openAi")
    console.warn("Warning: OpenAI may not support records in schemas! Try an array of key-value pairs instead.");
  if (refs.target === "openApi3" && def.keyType?._def.typeName === ZodFirstPartyTypeKind.ZodEnum)
    return {
      type: "object",
      required: def.keyType._def.values,
      properties: def.keyType._def.values.reduce((acc, key) => ({
        ...acc,
        [key]: parseDef(def.valueType._def, {
          ...refs,
          currentPath: [...refs.currentPath, "properties", key]
        }) ?? parseAnyDef(refs)
      }), {}),
      additionalProperties: refs.rejectedAdditionalProperties
    };
  let schema = {
    type: "object",
    additionalProperties: parseDef(def.valueType._def, {
      ...refs,
      currentPath: [...refs.currentPath, "additionalProperties"]
    }) ?? refs.allowedAdditionalProperties
  };
  if (refs.target === "openApi3")
    return schema;
  if (def.keyType?._def.typeName === ZodFirstPartyTypeKind.ZodString && def.keyType._def.checks?.length) {
    let { type, ...keyType } = parseStringDef(def.keyType._def, refs);
    return {
      ...schema,
      propertyNames: keyType
    };
  } else if (def.keyType?._def.typeName === ZodFirstPartyTypeKind.ZodEnum)
    return {
      ...schema,
      propertyNames: {
        enum: def.keyType._def.values
      }
    };
  else if (def.keyType?._def.typeName === ZodFirstPartyTypeKind.ZodBranded && def.keyType._def.type._def.typeName === ZodFirstPartyTypeKind.ZodString && def.keyType._def.type._def.checks?.length) {
    let { type, ...keyType } = parseBrandedDef(def.keyType._def, refs);
    return {
      ...schema,
      propertyNames: keyType
    };
  }
  return schema;
}

// node_modules/zod-to-json-schema/dist/esm/parsers/map.js
function parseMapDef(def, refs) {
  if (refs.mapStrategy === "record")
    return parseRecordDef(def, refs);
  let keys = parseDef(def.keyType._def, {
    ...refs,
    currentPath: [...refs.currentPath, "items", "items", "0"]
  }) || parseAnyDef(refs), values = parseDef(def.valueType._def, {
    ...refs,
    currentPath: [...refs.currentPath, "items", "items", "1"]
  }) || parseAnyDef(refs);
  return {
    type: "array",
    maxItems: 125,
    items: {
      type: "array",
      items: [keys, values],
      minItems: 2,
      maxItems: 2
    }
  };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/nativeEnum.js
function parseNativeEnumDef(def) {
  let object = def.values, actualValues = Object.keys(def.values).filter((key) => typeof object[object[key]] !== "number").map((key) => object[key]), parsedTypes = Array.from(new Set(actualValues.map((values) => typeof values)));
  return {
    type: parsedTypes.length === 1 ? parsedTypes[0] === "string" ? "string" : "number" : ["string", "number"],
    enum: actualValues
  };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/never.js
function parseNeverDef(refs) {
  return refs.target === "openAi" ? void 0 : {
    not: parseAnyDef({
      ...refs,
      currentPath: [...refs.currentPath, "not"]
    })
  };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/null.js
function parseNullDef(refs) {
  return refs.target === "openApi3" ? {
    enum: ["null"],
    nullable: !0
  } : {
    type: "null"
  };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/union.js
var primitiveMappings = {
  ZodString: "string",
  ZodNumber: "number",
  ZodBigInt: "integer",
  ZodBoolean: "boolean",
  ZodNull: "null"
};
function parseUnionDef(def, refs) {
  if (refs.target === "openApi3")
    return asAnyOf(def, refs);
  let options = def.options instanceof Map ? Array.from(def.options.values()) : def.options;
  if (options.every((x) => (x._def.typeName in primitiveMappings) && (!x._def.checks || !x._def.checks.length))) {
    let types = options.reduce((types, x) => {
      let type = primitiveMappings[x._def.typeName];
      return type && !types.includes(type) ? [...types, type] : types;
    }, []);
    return {
      type: types.length > 1 ? types : types[0]
    };
  } else if (options.every((x) => x._def.typeName === "ZodLiteral" && !x.description)) {
    let types = options.reduce((acc, x) => {
      let type = typeof x._def.value;
      switch (type) {
        case "string":
        case "number":
        case "boolean":
          return [...acc, type];
        case "bigint":
          return [...acc, "integer"];
        case "object":
          if (x._def.value === null)
            return [...acc, "null"];
        case "symbol":
        case "undefined":
        case "function":
        default:
          return acc;
      }
    }, []);
    if (types.length === options.length) {
      let uniqueTypes = types.filter((x, i, a) => a.indexOf(x) === i);
      return {
        type: uniqueTypes.length > 1 ? uniqueTypes : uniqueTypes[0],
        enum: options.reduce((acc, x) => acc.includes(x._def.value) ? acc : [...acc, x._def.value], [])
      };
    }
  } else if (options.every((x) => x._def.typeName === "ZodEnum"))
    return {
      type: "string",
      enum: options.reduce((acc, x) => [
        ...acc,
        ...x._def.values.filter((x) => !acc.includes(x))
      ], [])
    };
  return asAnyOf(def, refs);
}
var asAnyOf = (def, refs) => {
  let anyOf = (def.options instanceof Map ? Array.from(def.options.values()) : def.options).map((x, i) => parseDef(x._def, {
    ...refs,
    currentPath: [...refs.currentPath, "anyOf", `${i}`]
  })).filter((x) => !!x && (!refs.strictUnions || typeof x === "object" && Object.keys(x).length > 0));
  return anyOf.length ? { anyOf } : void 0;
};

// node_modules/zod-to-json-schema/dist/esm/parsers/nullable.js
function parseNullableDef(def, refs) {
  if (["ZodString", "ZodNumber", "ZodBigInt", "ZodBoolean", "ZodNull"].includes(def.innerType._def.typeName) && (!def.innerType._def.checks || !def.innerType._def.checks.length)) {
    if (refs.target === "openApi3")
      return {
        type: primitiveMappings[def.innerType._def.typeName],
        nullable: !0
      };
    return {
      type: [
        primitiveMappings[def.innerType._def.typeName],
        "null"
      ]
    };
  }
  if (refs.target === "openApi3") {
    let base = parseDef(def.innerType._def, {
      ...refs,
      currentPath: [...refs.currentPath]
    });
    if (base && "$ref" in base)
      return { allOf: [base], nullable: !0 };
    return base && { ...base, nullable: !0 };
  }
  let base = parseDef(def.innerType._def, {
    ...refs,
    currentPath: [...refs.currentPath, "anyOf", "0"]
  });
  return base && { anyOf: [base, { type: "null" }] };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/number.js
function parseNumberDef(def, refs) {
  let res = {
    type: "number"
  };
  if (!def.checks)
    return res;
  for (let check of def.checks)
    switch (check.kind) {
      case "int":
        res.type = "integer", addErrorMessage(res, "type", check.message, refs);
        break;
      case "min":
        if (refs.target === "jsonSchema7")
          if (check.inclusive)
            setResponseValueAndErrors(res, "minimum", check.value, check.message, refs);
          else
            setResponseValueAndErrors(res, "exclusiveMinimum", check.value, check.message, refs);
        else {
          if (!check.inclusive)
            res.exclusiveMinimum = !0;
          setResponseValueAndErrors(res, "minimum", check.value, check.message, refs);
        }
        break;
      case "max":
        if (refs.target === "jsonSchema7")
          if (check.inclusive)
            setResponseValueAndErrors(res, "maximum", check.value, check.message, refs);
          else
            setResponseValueAndErrors(res, "exclusiveMaximum", check.value, check.message, refs);
        else {
          if (!check.inclusive)
            res.exclusiveMaximum = !0;
          setResponseValueAndErrors(res, "maximum", check.value, check.message, refs);
        }
        break;
      case "multipleOf":
        setResponseValueAndErrors(res, "multipleOf", check.value, check.message, refs);
        break;
    }
  return res;
}

// node_modules/zod-to-json-schema/dist/esm/parsers/object.js
function parseObjectDef(def, refs) {
  let forceOptionalIntoNullable = refs.target === "openAi", result = {
    type: "object",
    properties: {}
  }, required = [], shape = def.shape();
  for (let propName in shape) {
    let propDef = shape[propName];
    if (propDef === void 0 || propDef._def === void 0)
      continue;
    let propOptional = safeIsOptional(propDef);
    if (propOptional && forceOptionalIntoNullable) {
      if (propDef._def.typeName === "ZodOptional")
        propDef = propDef._def.innerType;
      if (!propDef.isNullable())
        propDef = propDef.nullable();
      propOptional = !1;
    }
    let parsedDef = parseDef(propDef._def, {
      ...refs,
      currentPath: [...refs.currentPath, "properties", propName],
      propertyPath: [...refs.currentPath, "properties", propName]
    });
    if (parsedDef === void 0)
      continue;
    if (result.properties[propName] = parsedDef, !propOptional)
      required.push(propName);
  }
  if (required.length)
    result.required = required;
  let additionalProperties = decideAdditionalProperties(def, refs);
  if (additionalProperties !== void 0)
    result.additionalProperties = additionalProperties;
  return result;
}
function decideAdditionalProperties(def, refs) {
  if (def.catchall._def.typeName !== "ZodNever")
    return parseDef(def.catchall._def, {
      ...refs,
      currentPath: [...refs.currentPath, "additionalProperties"]
    });
  switch (def.unknownKeys) {
    case "passthrough":
      return refs.allowedAdditionalProperties;
    case "strict":
      return refs.rejectedAdditionalProperties;
    case "strip":
      return refs.removeAdditionalStrategy === "strict" ? refs.allowedAdditionalProperties : refs.rejectedAdditionalProperties;
  }
}
function safeIsOptional(schema) {
  try {
    return schema.isOptional();
  } catch {
    return !0;
  }
}

// node_modules/zod-to-json-schema/dist/esm/parsers/optional.js
var parseOptionalDef = (def, refs) => {
  if (refs.currentPath.toString() === refs.propertyPath?.toString())
    return parseDef(def.innerType._def, refs);
  let innerSchema = parseDef(def.innerType._def, {
    ...refs,
    currentPath: [...refs.currentPath, "anyOf", "1"]
  });
  return innerSchema ? {
    anyOf: [
      {
        not: parseAnyDef(refs)
      },
      innerSchema
    ]
  } : parseAnyDef(refs);
};

// node_modules/zod-to-json-schema/dist/esm/parsers/pipeline.js
var parsePipelineDef = (def, refs) => {
  if (refs.pipeStrategy === "input")
    return parseDef(def.in._def, refs);
  else if (refs.pipeStrategy === "output")
    return parseDef(def.out._def, refs);
  let a = parseDef(def.in._def, {
    ...refs,
    currentPath: [...refs.currentPath, "allOf", "0"]
  }), b = parseDef(def.out._def, {
    ...refs,
    currentPath: [...refs.currentPath, "allOf", a ? "1" : "0"]
  });
  return {
    allOf: [a, b].filter((x) => x !== void 0)
  };
};

// node_modules/zod-to-json-schema/dist/esm/parsers/promise.js
function parsePromiseDef(def, refs) {
  return parseDef(def.type._def, refs);
}

// node_modules/zod-to-json-schema/dist/esm/parsers/set.js
function parseSetDef(def, refs) {
  let schema = {
    type: "array",
    uniqueItems: !0,
    items: parseDef(def.valueType._def, {
      ...refs,
      currentPath: [...refs.currentPath, "items"]
    })
  };
  if (def.minSize)
    setResponseValueAndErrors(schema, "minItems", def.minSize.value, def.minSize.message, refs);
  if (def.maxSize)
    setResponseValueAndErrors(schema, "maxItems", def.maxSize.value, def.maxSize.message, refs);
  return schema;
}

// node_modules/zod-to-json-schema/dist/esm/parsers/tuple.js
function parseTupleDef(def, refs) {
  if (def.rest)
    return {
      type: "array",
      minItems: def.items.length,
      items: def.items.map((x, i) => parseDef(x._def, {
        ...refs,
        currentPath: [...refs.currentPath, "items", `${i}`]
      })).reduce((acc, x) => x === void 0 ? acc : [...acc, x], []),
      additionalItems: parseDef(def.rest._def, {
        ...refs,
        currentPath: [...refs.currentPath, "additionalItems"]
      })
    };
  else
    return {
      type: "array",
      minItems: def.items.length,
      maxItems: def.items.length,
      items: def.items.map((x, i) => parseDef(x._def, {
        ...refs,
        currentPath: [...refs.currentPath, "items", `${i}`]
      })).reduce((acc, x) => x === void 0 ? acc : [...acc, x], [])
    };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/undefined.js
function parseUndefinedDef(refs) {
  return {
    not: parseAnyDef(refs)
  };
}

// node_modules/zod-to-json-schema/dist/esm/parsers/unknown.js
function parseUnknownDef(refs) {
  return parseAnyDef(refs);
}

// node_modules/zod-to-json-schema/dist/esm/parsers/readonly.js
var parseReadonlyDef = (def, refs) => parseDef(def.innerType._def, refs);

// node_modules/zod-to-json-schema/dist/esm/selectParser.js
var selectParser = (def, typeName, refs) => {
  switch (typeName) {
    case ZodFirstPartyTypeKind.ZodString:
      return parseStringDef(def, refs);
    case ZodFirstPartyTypeKind.ZodNumber:
      return parseNumberDef(def, refs);
    case ZodFirstPartyTypeKind.ZodObject:
      return parseObjectDef(def, refs);
    case ZodFirstPartyTypeKind.ZodBigInt:
      return parseBigintDef(def, refs);
    case ZodFirstPartyTypeKind.ZodBoolean:
      return parseBooleanDef();
    case ZodFirstPartyTypeKind.ZodDate:
      return parseDateDef(def, refs);
    case ZodFirstPartyTypeKind.ZodUndefined:
      return parseUndefinedDef(refs);
    case ZodFirstPartyTypeKind.ZodNull:
      return parseNullDef(refs);
    case ZodFirstPartyTypeKind.ZodArray:
      return parseArrayDef(def, refs);
    case ZodFirstPartyTypeKind.ZodUnion:
    case ZodFirstPartyTypeKind.ZodDiscriminatedUnion:
      return parseUnionDef(def, refs);
    case ZodFirstPartyTypeKind.ZodIntersection:
      return parseIntersectionDef(def, refs);
    case ZodFirstPartyTypeKind.ZodTuple:
      return parseTupleDef(def, refs);
    case ZodFirstPartyTypeKind.ZodRecord:
      return parseRecordDef(def, refs);
    case ZodFirstPartyTypeKind.ZodLiteral:
      return parseLiteralDef(def, refs);
    case ZodFirstPartyTypeKind.ZodEnum:
      return parseEnumDef(def);
    case ZodFirstPartyTypeKind.ZodNativeEnum:
      return parseNativeEnumDef(def);
    case ZodFirstPartyTypeKind.ZodNullable:
      return parseNullableDef(def, refs);
    case ZodFirstPartyTypeKind.ZodOptional:
      return parseOptionalDef(def, refs);
    case ZodFirstPartyTypeKind.ZodMap:
      return parseMapDef(def, refs);
    case ZodFirstPartyTypeKind.ZodSet:
      return parseSetDef(def, refs);
    case ZodFirstPartyTypeKind.ZodLazy:
      return () => def.getter()._def;
    case ZodFirstPartyTypeKind.ZodPromise:
      return parsePromiseDef(def, refs);
    case ZodFirstPartyTypeKind.ZodNaN:
    case ZodFirstPartyTypeKind.ZodNever:
      return parseNeverDef(refs);
    case ZodFirstPartyTypeKind.ZodEffects:
      return parseEffectsDef(def, refs);
    case ZodFirstPartyTypeKind.ZodAny:
      return parseAnyDef(refs);
    case ZodFirstPartyTypeKind.ZodUnknown:
      return parseUnknownDef(refs);
    case ZodFirstPartyTypeKind.ZodDefault:
      return parseDefaultDef(def, refs);
    case ZodFirstPartyTypeKind.ZodBranded:
      return parseBrandedDef(def, refs);
    case ZodFirstPartyTypeKind.ZodReadonly:
      return parseReadonlyDef(def, refs);
    case ZodFirstPartyTypeKind.ZodCatch:
      return parseCatchDef(def, refs);
    case ZodFirstPartyTypeKind.ZodPipeline:
      return parsePipelineDef(def, refs);
    case ZodFirstPartyTypeKind.ZodFunction:
    case ZodFirstPartyTypeKind.ZodVoid:
    case ZodFirstPartyTypeKind.ZodSymbol:
      return;
    default:
      return ((_) => {
        return;
      })(typeName);
  }
};

// node_modules/zod-to-json-schema/dist/esm/parseDef.js
function parseDef(def, refs, forceResolution = !1) {
  let seenItem = refs.seen.get(def);
  if (refs.override) {
    let overrideResult = refs.override?.(def, refs, seenItem, forceResolution);
    if (overrideResult !== ignoreOverride)
      return overrideResult;
  }
  if (seenItem && !forceResolution) {
    let seenSchema = get$ref(seenItem, refs);
    if (seenSchema !== void 0)
      return seenSchema;
  }
  let newItem = { def, path: refs.currentPath, jsonSchema: void 0 };
  refs.seen.set(def, newItem);
  let jsonSchemaOrGetter = selectParser(def, def.typeName, refs), jsonSchema = typeof jsonSchemaOrGetter === "function" ? parseDef(jsonSchemaOrGetter(), refs) : jsonSchemaOrGetter;
  if (jsonSchema)
    addMeta(def, refs, jsonSchema);
  if (refs.postProcess) {
    let postProcessResult = refs.postProcess(jsonSchema, def, refs);
    return newItem.jsonSchema = jsonSchema, postProcessResult;
  }
  return newItem.jsonSchema = jsonSchema, jsonSchema;
}
var get$ref = (item, refs) => {
  switch (refs.$refStrategy) {
    case "root":
      return { $ref: item.path.join("/") };
    case "relative":
      return { $ref: getRelativePath(refs.currentPath, item.path) };
    case "none":
    case "seen": {
      if (item.path.length < refs.currentPath.length && item.path.every((value, index) => refs.currentPath[index] === value))
        return console.warn(`Recursive reference detected at ${refs.currentPath.join("/")}! Defaulting to any`), parseAnyDef(refs);
      return refs.$refStrategy === "seen" ? parseAnyDef(refs) : void 0;
    }
  }
}, addMeta = (def, refs, jsonSchema) => {
  if (def.description) {
    if (jsonSchema.description = def.description, refs.markdownDescription)
      jsonSchema.markdownDescription = def.description;
  }
  return jsonSchema;
};
// node_modules/zod-to-json-schema/dist/esm/zodToJsonSchema.js
var zodToJsonSchema = (schema, options) => {
  let refs = getRefs(options), definitions = typeof options === "object" && options.definitions ? Object.entries(options.definitions).reduce((acc, [name, schema]) => ({
    ...acc,
    [name]: parseDef(schema._def, {
      ...refs,
      currentPath: [...refs.basePath, refs.definitionPath, name]
    }, !0) ?? parseAnyDef(refs)
  }), {}) : void 0, name = typeof options === "string" ? options : options?.nameStrategy === "title" ? void 0 : options?.name, main = parseDef(schema._def, name === void 0 ? refs : {
    ...refs,
    currentPath: [...refs.basePath, refs.definitionPath, name]
  }, !1) ?? parseAnyDef(refs), title = typeof options === "object" && options.name !== void 0 && options.nameStrategy === "title" ? options.name : void 0;
  if (title !== void 0)
    main.title = title;
  if (refs.flags.hasReferencedOpenAiAnyType) {
    if (!definitions)
      definitions = {};
    if (!definitions[refs.openAiAnyTypeName])
      definitions[refs.openAiAnyTypeName] = {
        type: ["string", "number", "integer", "boolean", "array", "null"],
        items: {
          $ref: refs.$refStrategy === "relative" ? "1" : [
            ...refs.basePath,
            refs.definitionPath,
            refs.openAiAnyTypeName
          ].join("/")
        }
      };
  }
  let combined = name === void 0 ? definitions ? {
    ...main,
    [refs.definitionPath]: definitions
  } : main : {
    $ref: [
      ...refs.$refStrategy === "relative" ? [] : refs.basePath,
      refs.definitionPath,
      name
    ].join("/"),
    [refs.definitionPath]: {
      ...definitions,
      [name]: main
    }
  };
  if (refs.target === "jsonSchema7")
    combined.$schema = "http://json-schema.org/draft-07/schema#";
  else if (refs.target === "jsonSchema2019-09" || refs.target === "openAi")
    combined.$schema = "https://json-schema.org/draft/2019-09/schema#";
  if (refs.target === "openAi" && (("anyOf" in combined) || ("oneOf" in combined) || ("allOf" in combined) || ("type" in combined) && Array.isArray(combined.type)))
    console.warn("Warning: OpenAI may not support schemas with unions as roots! Try wrapping it in an object property.");
  return combined;
};
// node_modules/@modelcontextprotocol/sdk/dist/esm/server/zod-json-schema-compat.js
function mapMiniTarget(t) {
  if (!t)
    return "draft-7";
  if (t === "jsonSchema7" || t === "draft-7")
    return "draft-7";
  if (t === "jsonSchema2019-09" || t === "draft-2020-12")
    return "draft-2020-12";
  return "draft-7";
}
function toJsonSchemaCompat(schema, opts) {
  if (isZ4Schema(schema))
    return toJSONSchema(schema, {
      target: mapMiniTarget(opts?.target),
      io: opts?.pipeStrategy ?? "input"
    });
  return zodToJsonSchema(schema, {
    strictUnions: opts?.strictUnions ?? !0,
    pipeStrategy: opts?.pipeStrategy ?? "input"
  });
}
function getMethodLiteral(schema) {
  let methodSchema = getObjectShape(schema)?.method;
  if (!methodSchema)
    throw Error("Schema is missing a method literal");
  let value = getLiteralValue(methodSchema);
  if (typeof value !== "string")
    throw Error("Schema method literal must be a string");
  return value;
}
function parseWithCompat(schema, data) {
  let result = safeParse2(schema, data);
  if (!result.success)
    throw result.error;
  return result.data;
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/shared/protocol.js
var DEFAULT_REQUEST_TIMEOUT_MSEC = 60000;

class Protocol {
  constructor(_options) {
    if (this._options = _options, this._requestMessageId = 0, this._requestHandlers = /* @__PURE__ */ new Map, this._requestHandlerAbortControllers = /* @__PURE__ */ new Map, this._notificationHandlers = /* @__PURE__ */ new Map, this._responseHandlers = /* @__PURE__ */ new Map, this._progressHandlers = /* @__PURE__ */ new Map, this._timeoutInfo = /* @__PURE__ */ new Map, this._pendingDebouncedNotifications = /* @__PURE__ */ new Set, this._taskProgressTokens = /* @__PURE__ */ new Map, this._requestResolvers = /* @__PURE__ */ new Map, this.setNotificationHandler(CancelledNotificationSchema, (notification) => {
      this._oncancel(notification);
    }), this.setNotificationHandler(ProgressNotificationSchema, (notification) => {
      this._onprogress(notification);
    }), this.setRequestHandler(PingRequestSchema, (_request) => ({})), this._taskStore = _options?.taskStore, this._taskMessageQueue = _options?.taskMessageQueue, this._taskStore)
      this.setRequestHandler(GetTaskRequestSchema, async (request, extra) => {
        let task = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
        if (!task)
          throw new McpError(ErrorCode.InvalidParams, "Failed to retrieve task: Task not found");
        return {
          ...task
        };
      }), this.setRequestHandler(GetTaskPayloadRequestSchema, async (request, extra) => {
        let handleTaskResult = async () => {
          let taskId = request.params.taskId;
          if (!await this._taskStore.getTask(taskId, extra.sessionId))
            throw new McpError(ErrorCode.InvalidParams, `Task not found: ${taskId}`);
          if (this._taskMessageQueue) {
            let queuedMessage;
            while (queuedMessage = await this._taskMessageQueue.dequeue(taskId, extra.sessionId)) {
              if (queuedMessage.type === "response" || queuedMessage.type === "error") {
                let message = queuedMessage.message, requestId = message.id, resolver = this._requestResolvers.get(requestId);
                if (resolver)
                  if (this._requestResolvers.delete(requestId), queuedMessage.type === "response")
                    resolver(message);
                  else {
                    let errorMessage = message, error = new McpError(errorMessage.error.code, errorMessage.error.message, errorMessage.error.data);
                    resolver(error);
                  }
                else {
                  let messageType = queuedMessage.type === "response" ? "Response" : "Error";
                  this._onerror(Error(`${messageType} handler missing for request ${requestId}`));
                }
                continue;
              }
              await this._transport?.send(queuedMessage.message, { relatedRequestId: extra.requestId });
            }
          }
          let task = await this._taskStore.getTask(taskId, extra.sessionId);
          if (!task)
            throw new McpError(ErrorCode.InvalidParams, `Task not found: ${taskId}`);
          if (!isTerminal(task.status))
            return await this._waitForTaskUpdate(taskId, extra.signal, extra.sessionId), await handleTaskResult();
          if (isTerminal(task.status)) {
            let result = await this._taskStore.getTaskResult(taskId, extra.sessionId);
            return this._clearTaskQueue(taskId, extra.sessionId), {
              ...result,
              _meta: {
                ...result._meta,
                [RELATED_TASK_META_KEY]: {
                  taskId
                }
              }
            };
          }
          return await handleTaskResult();
        };
        return await handleTaskResult();
      }), this.setRequestHandler(ListTasksRequestSchema, async (request, extra) => {
        try {
          let { tasks, nextCursor } = await this._taskStore.listTasks(request.params?.cursor, extra.sessionId);
          return {
            tasks,
            nextCursor,
            _meta: {}
          };
        } catch (error) {
          throw new McpError(ErrorCode.InvalidParams, `Failed to list tasks: ${error instanceof Error ? error.message : String(error)}`);
        }
      }), this.setRequestHandler(CancelTaskRequestSchema, async (request, extra) => {
        try {
          let task = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
          if (!task)
            throw new McpError(ErrorCode.InvalidParams, `Task not found: ${request.params.taskId}`);
          if (isTerminal(task.status))
            throw new McpError(ErrorCode.InvalidParams, `Cannot cancel task in terminal status: ${task.status}`);
          await this._taskStore.updateTaskStatus(request.params.taskId, "cancelled", "Client cancelled task execution.", extra.sessionId), this._clearTaskQueue(request.params.taskId, extra.sessionId);
          let cancelledTask = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
          if (!cancelledTask)
            throw new McpError(ErrorCode.InvalidParams, `Task not found after cancellation: ${request.params.taskId}`);
          return {
            _meta: {},
            ...cancelledTask
          };
        } catch (error) {
          if (error instanceof McpError)
            throw error;
          throw new McpError(ErrorCode.InvalidRequest, `Failed to cancel task: ${error instanceof Error ? error.message : String(error)}`);
        }
      });
  }
  async _oncancel(notification) {
    if (!notification.params.requestId)
      return;
    this._requestHandlerAbortControllers.get(notification.params.requestId)?.abort(notification.params.reason);
  }
  _setupTimeout(messageId, timeout, maxTotalTimeout, onTimeout, resetTimeoutOnProgress = !1) {
    this._timeoutInfo.set(messageId, {
      timeoutId: setTimeout(onTimeout, timeout),
      startTime: Date.now(),
      timeout,
      maxTotalTimeout,
      resetTimeoutOnProgress,
      onTimeout
    });
  }
  _resetTimeout(messageId) {
    let info = this._timeoutInfo.get(messageId);
    if (!info)
      return !1;
    let totalElapsed = Date.now() - info.startTime;
    if (info.maxTotalTimeout && totalElapsed >= info.maxTotalTimeout)
      throw this._timeoutInfo.delete(messageId), McpError.fromError(ErrorCode.RequestTimeout, "Maximum total timeout exceeded", {
        maxTotalTimeout: info.maxTotalTimeout,
        totalElapsed
      });
    return clearTimeout(info.timeoutId), info.timeoutId = setTimeout(info.onTimeout, info.timeout), !0;
  }
  _cleanupTimeout(messageId) {
    let info = this._timeoutInfo.get(messageId);
    if (info)
      clearTimeout(info.timeoutId), this._timeoutInfo.delete(messageId);
  }
  async connect(transport) {
    if (this._transport)
      throw Error("Already connected to a transport. Call close() before connecting to a new transport, or use a separate Protocol instance per connection.");
    this._transport = transport;
    let _onclose = this.transport?.onclose;
    this._transport.onclose = () => {
      _onclose?.(), this._onclose();
    };
    let _onerror = this.transport?.onerror;
    this._transport.onerror = (error) => {
      _onerror?.(error), this._onerror(error);
    };
    let _onmessage = this._transport?.onmessage;
    this._transport.onmessage = (message, extra) => {
      if (_onmessage?.(message, extra), isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message))
        this._onresponse(message);
      else if (isJSONRPCRequest(message))
        this._onrequest(message, extra);
      else if (isJSONRPCNotification(message))
        this._onnotification(message);
      else
        this._onerror(Error(`Unknown message type: ${JSON.stringify(message)}`));
    }, await this._transport.start();
  }
  _onclose() {
    let responseHandlers = this._responseHandlers;
    this._responseHandlers = /* @__PURE__ */ new Map, this._progressHandlers.clear(), this._taskProgressTokens.clear(), this._pendingDebouncedNotifications.clear();
    for (let info of this._timeoutInfo.values())
      clearTimeout(info.timeoutId);
    this._timeoutInfo.clear();
    for (let controller of this._requestHandlerAbortControllers.values())
      controller.abort();
    this._requestHandlerAbortControllers.clear();
    let error = McpError.fromError(ErrorCode.ConnectionClosed, "Connection closed");
    this._transport = void 0, this.onclose?.();
    for (let handler of responseHandlers.values())
      handler(error);
  }
  _onerror(error) {
    this.onerror?.(error);
  }
  _onnotification(notification) {
    let handler = this._notificationHandlers.get(notification.method) ?? this.fallbackNotificationHandler;
    if (handler === void 0)
      return;
    Promise.resolve().then(() => handler(notification)).catch((error) => this._onerror(Error(`Uncaught error in notification handler: ${error}`)));
  }
  _onrequest(request, extra) {
    let handler = this._requestHandlers.get(request.method) ?? this.fallbackRequestHandler, capturedTransport = this._transport, relatedTaskId = request.params?._meta?.[RELATED_TASK_META_KEY]?.taskId, sessionId = capturedTransport?.sessionId, store = this._taskStore, relatedTaskFound = !0, relatedTaskLookup;
    if (relatedTaskId && store && this._taskMessageQueue && sessionId !== void 0)
      relatedTaskFound = !1, relatedTaskLookup = (async () => {
        if (!await store.getTask(relatedTaskId, sessionId))
          throw new McpError(ErrorCode.InvalidParams, `Task not found: ${relatedTaskId}`);
        relatedTaskFound = !0;
      })();
    if (handler === void 0) {
      let errorResponse = {
        jsonrpc: "2.0",
        id: request.id,
        error: {
          code: ErrorCode.MethodNotFound,
          message: "Method not found"
        }
      };
      if (relatedTaskId && relatedTaskLookup) {
        let queuedError = { type: "error", message: errorResponse, timestamp: Date.now() };
        relatedTaskLookup.then(() => this._enqueueTaskMessage(relatedTaskId, queuedError, sessionId), () => capturedTransport?.send(errorResponse)).catch((error) => this._onerror(Error(`Failed to send an error response: ${error}`)));
      } else if (relatedTaskId && this._taskMessageQueue)
        this._enqueueTaskMessage(relatedTaskId, {
          type: "error",
          message: errorResponse,
          timestamp: Date.now()
        }, capturedTransport?.sessionId).catch((error) => this._onerror(Error(`Failed to enqueue error response: ${error}`)));
      else
        capturedTransport?.send(errorResponse).catch((error) => this._onerror(Error(`Failed to send an error response: ${error}`)));
      return;
    }
    let abortController = new AbortController;
    this._requestHandlerAbortControllers.set(request.id, abortController);
    let taskCreationParams = isTaskAugmentedRequestParams(request.params) ? request.params.task : void 0, taskStore = this._taskStore ? this.requestTaskStore(request, capturedTransport?.sessionId) : void 0, fullExtra = {
      signal: abortController.signal,
      sessionId: capturedTransport?.sessionId,
      _meta: request.params?._meta,
      sendNotification: async (notification) => {
        if (abortController.signal.aborted)
          return;
        let notificationOptions = { relatedRequestId: request.id };
        if (relatedTaskId)
          notificationOptions.relatedTask = { taskId: relatedTaskId };
        await this.notification(notification, notificationOptions);
      },
      sendRequest: async (r, resultSchema, options) => {
        if (abortController.signal.aborted)
          throw new McpError(ErrorCode.ConnectionClosed, "Request was cancelled");
        let requestOptions = { ...options, relatedRequestId: request.id };
        if (relatedTaskId && !requestOptions.relatedTask)
          requestOptions.relatedTask = { taskId: relatedTaskId };
        let effectiveTaskId = requestOptions.relatedTask?.taskId ?? relatedTaskId;
        if (effectiveTaskId && taskStore)
          await taskStore.updateTaskStatus(effectiveTaskId, "input_required");
        return await this.request(r, resultSchema, requestOptions);
      },
      authInfo: extra?.authInfo,
      requestId: request.id,
      requestInfo: extra?.requestInfo,
      taskId: relatedTaskId,
      taskStore,
      taskRequestedTtl: taskCreationParams?.ttl,
      closeSSEStream: extra?.closeSSEStream,
      closeStandaloneSSEStream: extra?.closeStandaloneSSEStream
    };
    (relatedTaskLookup ?? Promise.resolve()).then(() => {
      if (relatedTaskLookup && abortController.signal.aborted)
        throw new McpError(ErrorCode.ConnectionClosed, "Request was cancelled");
      if (taskCreationParams)
        this.assertTaskHandlerCapability(request.method);
    }).then(() => handler(request, fullExtra)).then(async (result) => {
      if (abortController.signal.aborted)
        return;
      let response = {
        result,
        jsonrpc: "2.0",
        id: request.id
      };
      if (relatedTaskId && this._taskMessageQueue)
        await this._enqueueTaskMessage(relatedTaskId, {
          type: "response",
          message: response,
          timestamp: Date.now()
        }, capturedTransport?.sessionId);
      else
        await capturedTransport?.send(response);
    }, async (error) => {
      if (abortController.signal.aborted)
        return;
      let errorResponse = {
        jsonrpc: "2.0",
        id: request.id,
        error: {
          code: Number.isSafeInteger(error.code) ? error.code : ErrorCode.InternalError,
          message: error.message ?? "Internal error",
          ...error.data !== void 0 && { data: error.data }
        }
      };
      if (relatedTaskId && this._taskMessageQueue && relatedTaskFound)
        await this._enqueueTaskMessage(relatedTaskId, {
          type: "error",
          message: errorResponse,
          timestamp: Date.now()
        }, capturedTransport?.sessionId);
      else
        await capturedTransport?.send(errorResponse);
    }).catch((error) => this._onerror(Error(`Failed to send response: ${error}`))).finally(() => {
      if (this._requestHandlerAbortControllers.get(request.id) === abortController)
        this._requestHandlerAbortControllers.delete(request.id);
    });
  }
  _onprogress(notification) {
    let { progressToken, ...params } = notification.params, messageId = Number(progressToken), handler = this._progressHandlers.get(messageId);
    if (!handler) {
      this._onerror(Error(`Received a progress notification for an unknown token: ${JSON.stringify(notification)}`));
      return;
    }
    let responseHandler = this._responseHandlers.get(messageId), timeoutInfo = this._timeoutInfo.get(messageId);
    if (timeoutInfo && responseHandler && timeoutInfo.resetTimeoutOnProgress)
      try {
        this._resetTimeout(messageId);
      } catch (error) {
        this._responseHandlers.delete(messageId), this._progressHandlers.delete(messageId), this._cleanupTimeout(messageId), responseHandler(error);
        return;
      }
    handler(params);
  }
  _onresponse(response) {
    let messageId = Number(response.id), resolver = this._requestResolvers.get(messageId);
    if (resolver) {
      if (this._requestResolvers.delete(messageId), isJSONRPCResultResponse(response))
        resolver(response);
      else {
        let error = new McpError(response.error.code, response.error.message, response.error.data);
        resolver(error);
      }
      return;
    }
    let handler = this._responseHandlers.get(messageId);
    if (handler === void 0) {
      this._onerror(Error(`Received a response for an unknown message ID: ${JSON.stringify(response)}`));
      return;
    }
    this._responseHandlers.delete(messageId), this._cleanupTimeout(messageId);
    let isTaskResponse = !1;
    if (isJSONRPCResultResponse(response) && response.result && typeof response.result === "object") {
      let result = response.result;
      if (result.task && typeof result.task === "object") {
        let task = result.task;
        if (typeof task.taskId === "string")
          isTaskResponse = !0, this._taskProgressTokens.set(task.taskId, messageId);
      }
    }
    if (!isTaskResponse)
      this._progressHandlers.delete(messageId);
    if (isJSONRPCResultResponse(response))
      handler(response);
    else {
      let error = McpError.fromError(response.error.code, response.error.message, response.error.data);
      handler(error);
    }
  }
  get transport() {
    return this._transport;
  }
  async close() {
    await this._transport?.close();
  }
  async* requestStream(request, resultSchema, options) {
    let { task } = options ?? {};
    if (!task) {
      try {
        yield { type: "result", result: await this.request(request, resultSchema, options) };
      } catch (error) {
        yield {
          type: "error",
          error: error instanceof McpError ? error : new McpError(ErrorCode.InternalError, String(error))
        };
      }
      return;
    }
    let taskId;
    try {
      let createResult = await this.request(request, CreateTaskResultSchema, options);
      if (createResult.task)
        taskId = createResult.task.taskId, yield { type: "taskCreated", task: createResult.task };
      else
        throw new McpError(ErrorCode.InternalError, "Task creation did not return a task");
      while (!0) {
        let task = await this.getTask({ taskId }, options);
        if (yield { type: "taskStatus", task }, isTerminal(task.status)) {
          if (task.status === "completed")
            yield { type: "result", result: await this.getTaskResult({ taskId }, resultSchema, options) };
          else if (task.status === "failed")
            yield {
              type: "error",
              error: new McpError(ErrorCode.InternalError, `Task ${taskId} failed`)
            };
          else if (task.status === "cancelled")
            yield {
              type: "error",
              error: new McpError(ErrorCode.InternalError, `Task ${taskId} was cancelled`)
            };
          return;
        }
        if (task.status === "input_required") {
          yield { type: "result", result: await this.getTaskResult({ taskId }, resultSchema, options) };
          return;
        }
        let pollInterval = task.pollInterval ?? this._options?.defaultTaskPollInterval ?? 1000;
        await new Promise((resolve) => setTimeout(resolve, pollInterval)), options?.signal?.throwIfAborted();
      }
    } catch (error) {
      yield {
        type: "error",
        error: error instanceof McpError ? error : new McpError(ErrorCode.InternalError, String(error))
      };
    }
  }
  request(request, resultSchema, options) {
    let { relatedRequestId, resumptionToken, onresumptiontoken, task, relatedTask } = options ?? {};
    return new Promise((resolve, reject) => {
      let earlyReject = (error) => {
        reject(error);
      };
      if (!this._transport) {
        earlyReject(Error("Not connected"));
        return;
      }
      if (this._options?.enforceStrictCapabilities === !0)
        try {
          if (this.assertCapabilityForMethod(request.method), task)
            this.assertTaskCapability(request.method);
        } catch (e) {
          earlyReject(e);
          return;
        }
      options?.signal?.throwIfAborted();
      let messageId = this._requestMessageId++, jsonrpcRequest = {
        ...request,
        jsonrpc: "2.0",
        id: messageId
      };
      if (options?.onprogress)
        this._progressHandlers.set(messageId, options.onprogress), jsonrpcRequest.params = {
          ...request.params,
          _meta: {
            ...request.params?._meta || {},
            progressToken: messageId
          }
        };
      if (task)
        jsonrpcRequest.params = {
          ...jsonrpcRequest.params,
          task
        };
      if (relatedTask)
        jsonrpcRequest.params = {
          ...jsonrpcRequest.params,
          _meta: {
            ...jsonrpcRequest.params?._meta || {},
            [RELATED_TASK_META_KEY]: relatedTask
          }
        };
      let cancel = (reason) => {
        this._responseHandlers.delete(messageId), this._progressHandlers.delete(messageId), this._cleanupTimeout(messageId), this._transport?.send({
          jsonrpc: "2.0",
          method: "notifications/cancelled",
          params: {
            requestId: messageId,
            reason: String(reason)
          }
        }, { relatedRequestId, resumptionToken, onresumptiontoken }).catch((error) => this._onerror(Error(`Failed to send cancellation: ${error}`)));
        let error = reason instanceof McpError ? reason : new McpError(ErrorCode.RequestTimeout, String(reason));
        reject(error);
      };
      this._responseHandlers.set(messageId, (response) => {
        if (options?.signal?.aborted)
          return;
        if (response instanceof Error)
          return reject(response);
        try {
          let parseResult = safeParse2(resultSchema, response.result);
          if (!parseResult.success)
            reject(parseResult.error);
          else
            resolve(parseResult.data);
        } catch (error) {
          reject(error);
        }
      }), options?.signal?.addEventListener("abort", () => {
        cancel(options?.signal?.reason);
      });
      let timeout = options?.timeout ?? DEFAULT_REQUEST_TIMEOUT_MSEC, timeoutHandler = () => cancel(McpError.fromError(ErrorCode.RequestTimeout, "Request timed out", { timeout }));
      this._setupTimeout(messageId, timeout, options?.maxTotalTimeout, timeoutHandler, options?.resetTimeoutOnProgress ?? !1);
      let relatedTaskId = relatedTask?.taskId;
      if (relatedTaskId) {
        let responseResolver = (response) => {
          let handler = this._responseHandlers.get(messageId);
          if (handler)
            handler(response);
          else
            this._onerror(Error(`Response handler missing for side-channeled request ${messageId}`));
        };
        this._requestResolvers.set(messageId, responseResolver), this._enqueueTaskMessage(relatedTaskId, {
          type: "request",
          message: jsonrpcRequest,
          timestamp: Date.now()
        }).catch((error) => {
          this._cleanupTimeout(messageId), reject(error);
        });
      } else
        this._transport.send(jsonrpcRequest, { relatedRequestId, resumptionToken, onresumptiontoken }).catch((error) => {
          this._cleanupTimeout(messageId), reject(error);
        });
    });
  }
  async getTask(params, options) {
    return this.request({ method: "tasks/get", params }, GetTaskResultSchema, options);
  }
  async getTaskResult(params, resultSchema, options) {
    return this.request({ method: "tasks/result", params }, resultSchema, options);
  }
  async listTasks(params, options) {
    return this.request({ method: "tasks/list", params }, ListTasksResultSchema, options);
  }
  async cancelTask(params, options) {
    return this.request({ method: "tasks/cancel", params }, CancelTaskResultSchema, options);
  }
  async notification(notification, options) {
    if (!this._transport)
      throw Error("Not connected");
    this.assertNotificationCapability(notification.method);
    let relatedTaskId = options?.relatedTask?.taskId;
    if (relatedTaskId) {
      let jsonrpcNotification = {
        ...notification,
        jsonrpc: "2.0",
        params: {
          ...notification.params,
          _meta: {
            ...notification.params?._meta || {},
            [RELATED_TASK_META_KEY]: options.relatedTask
          }
        }
      };
      await this._enqueueTaskMessage(relatedTaskId, {
        type: "notification",
        message: jsonrpcNotification,
        timestamp: Date.now()
      });
      return;
    }
    if ((this._options?.debouncedNotificationMethods ?? []).includes(notification.method) && !notification.params && !options?.relatedRequestId && !options?.relatedTask) {
      if (this._pendingDebouncedNotifications.has(notification.method))
        return;
      this._pendingDebouncedNotifications.add(notification.method), Promise.resolve().then(() => {
        if (this._pendingDebouncedNotifications.delete(notification.method), !this._transport)
          return;
        let jsonrpcNotification = {
          ...notification,
          jsonrpc: "2.0"
        };
        if (options?.relatedTask)
          jsonrpcNotification = {
            ...jsonrpcNotification,
            params: {
              ...jsonrpcNotification.params,
              _meta: {
                ...jsonrpcNotification.params?._meta || {},
                [RELATED_TASK_META_KEY]: options.relatedTask
              }
            }
          };
        this._transport?.send(jsonrpcNotification, options).catch((error) => this._onerror(error));
      });
      return;
    }
    let jsonrpcNotification = {
      ...notification,
      jsonrpc: "2.0"
    };
    if (options?.relatedTask)
      jsonrpcNotification = {
        ...jsonrpcNotification,
        params: {
          ...jsonrpcNotification.params,
          _meta: {
            ...jsonrpcNotification.params?._meta || {},
            [RELATED_TASK_META_KEY]: options.relatedTask
          }
        }
      };
    await this._transport.send(jsonrpcNotification, options);
  }
  setRequestHandler(requestSchema, handler) {
    let method = getMethodLiteral(requestSchema);
    this.assertRequestHandlerCapability(method), this._requestHandlers.set(method, (request, extra) => {
      let parsed = parseWithCompat(requestSchema, request);
      return Promise.resolve(handler(parsed, extra));
    });
  }
  removeRequestHandler(method) {
    this._requestHandlers.delete(method);
  }
  assertCanSetRequestHandler(method) {
    if (this._requestHandlers.has(method))
      throw Error(`A request handler for ${method} already exists, which would be overridden`);
  }
  setNotificationHandler(notificationSchema, handler) {
    let method = getMethodLiteral(notificationSchema);
    this._notificationHandlers.set(method, (notification) => {
      let parsed = parseWithCompat(notificationSchema, notification);
      return Promise.resolve(handler(parsed));
    });
  }
  removeNotificationHandler(method) {
    this._notificationHandlers.delete(method);
  }
  _cleanupTaskProgressHandler(taskId) {
    let progressToken = this._taskProgressTokens.get(taskId);
    if (progressToken !== void 0)
      this._progressHandlers.delete(progressToken), this._taskProgressTokens.delete(taskId);
  }
  async _enqueueTaskMessage(taskId, message, sessionId) {
    if (!this._taskStore || !this._taskMessageQueue)
      throw Error("Cannot enqueue task message: taskStore and taskMessageQueue are not configured");
    let maxQueueSize = this._options?.maxTaskQueueSize;
    await this._taskMessageQueue.enqueue(taskId, message, sessionId ?? this._transport?.sessionId, maxQueueSize);
  }
  async _clearTaskQueue(taskId, sessionId) {
    if (this._taskMessageQueue) {
      let messages = await this._taskMessageQueue.dequeueAll(taskId, sessionId);
      for (let message of messages)
        if (message.type === "request" && isJSONRPCRequest(message.message)) {
          let requestId = message.message.id, resolver = this._requestResolvers.get(requestId);
          if (resolver)
            resolver(new McpError(ErrorCode.InternalError, "Task cancelled or completed")), this._requestResolvers.delete(requestId);
          else
            this._onerror(Error(`Resolver missing for request ${requestId} during task ${taskId} cleanup`));
        }
    }
  }
  async _waitForTaskUpdate(taskId, signal, sessionId) {
    let interval = this._options?.defaultTaskPollInterval ?? 1000;
    try {
      let task = await this._taskStore?.getTask(taskId, sessionId);
      if (task?.pollInterval)
        interval = task.pollInterval;
    } catch {}
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new McpError(ErrorCode.InvalidRequest, "Request cancelled"));
        return;
      }
      let timeoutId = setTimeout(resolve, interval);
      signal.addEventListener("abort", () => {
        clearTimeout(timeoutId), reject(new McpError(ErrorCode.InvalidRequest, "Request cancelled"));
      }, { once: !0 });
    });
  }
  requestTaskStore(request, sessionId) {
    let taskStore = this._taskStore;
    if (!taskStore)
      throw Error("No task store configured");
    return {
      createTask: async (taskParams) => {
        if (!request)
          throw Error("No request provided");
        return await taskStore.createTask(taskParams, request.id, {
          method: request.method,
          params: request.params
        }, sessionId);
      },
      getTask: async (taskId) => {
        let task = await taskStore.getTask(taskId, sessionId);
        if (!task)
          throw new McpError(ErrorCode.InvalidParams, "Failed to retrieve task: Task not found");
        return task;
      },
      storeTaskResult: async (taskId, status, result) => {
        await taskStore.storeTaskResult(taskId, status, result, sessionId);
        let task = await taskStore.getTask(taskId, sessionId);
        if (task) {
          let notification = TaskStatusNotificationSchema.parse({
            method: "notifications/tasks/status",
            params: task
          });
          if (await this.notification(notification), isTerminal(task.status))
            this._cleanupTaskProgressHandler(taskId);
        }
      },
      getTaskResult: (taskId) => taskStore.getTaskResult(taskId, sessionId),
      updateTaskStatus: async (taskId, status, statusMessage) => {
        let task = await taskStore.getTask(taskId, sessionId);
        if (!task)
          throw new McpError(ErrorCode.InvalidParams, `Task "${taskId}" not found - it may have been cleaned up`);
        if (isTerminal(task.status))
          throw new McpError(ErrorCode.InvalidParams, `Cannot update task "${taskId}" from terminal status "${task.status}" to "${status}". Terminal states (completed, failed, cancelled) cannot transition to other states.`);
        await taskStore.updateTaskStatus(taskId, status, statusMessage, sessionId);
        let updatedTask = await taskStore.getTask(taskId, sessionId);
        if (updatedTask) {
          let notification = TaskStatusNotificationSchema.parse({
            method: "notifications/tasks/status",
            params: updatedTask
          });
          if (await this.notification(notification), isTerminal(updatedTask.status))
            this._cleanupTaskProgressHandler(taskId);
        }
      },
      listTasks: (cursor) => taskStore.listTasks(cursor, sessionId)
    };
  }
}
function isPlainObject2(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function mergeCapabilities(base, additional) {
  let result = { ...base };
  for (let key in additional) {
    let k = key, addValue = additional[k];
    if (addValue === void 0)
      continue;
    let baseValue = result[k];
    if (isPlainObject2(baseValue) && isPlainObject2(addValue))
      result[k] = { ...baseValue, ...addValue };
    else
      result[k] = addValue;
  }
  return result;
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/index.js
init_types();

// node_modules/@modelcontextprotocol/sdk/dist/esm/validation/ajv-provider.js
var import_ajv = __toESM(require_ajv(), 1), import_ajv_formats = __toESM(require_dist(), 1);
function createDefaultAjvInstance() {
  let ajv = new import_ajv.default({
    strict: !1,
    validateFormats: !0,
    validateSchema: !1,
    allErrors: !0
  });
  return import_ajv_formats.default(ajv), ajv;
}

class AjvJsonSchemaValidator {
  constructor(ajv) {
    this._ajv = ajv ?? createDefaultAjvInstance();
  }
  getValidator(schema) {
    let ajvValidator = "$id" in schema && typeof schema.$id === "string" ? this._ajv.getSchema(schema.$id) ?? this._ajv.compile(schema) : this._ajv.compile(schema);
    return (input) => {
      if (ajvValidator(input))
        return {
          valid: !0,
          data: input,
          errorMessage: void 0
        };
      else
        return {
          valid: !1,
          data: void 0,
          errorMessage: this._ajv.errorsText(ajvValidator.errors)
        };
    };
  }
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/server.js
init_types();

class ExperimentalServerTasks {
  constructor(_server) {
    this._server = _server;
  }
  requestStream(request, resultSchema, options) {
    return this._server.requestStream(request, resultSchema, options);
  }
  createMessageStream(params, options) {
    let clientCapabilities = this._server.getClientCapabilities();
    if ((params.tools || params.toolChoice) && !clientCapabilities?.sampling?.tools)
      throw Error("Client does not support sampling tools capability.");
    if (params.messages.length > 0) {
      let lastMessage = params.messages[params.messages.length - 1], lastContent = Array.isArray(lastMessage.content) ? lastMessage.content : [lastMessage.content], hasToolResults = lastContent.some((c) => c.type === "tool_result"), previousMessage = params.messages.length > 1 ? params.messages[params.messages.length - 2] : void 0, previousContent = previousMessage ? Array.isArray(previousMessage.content) ? previousMessage.content : [previousMessage.content] : [], hasPreviousToolUse = previousContent.some((c) => c.type === "tool_use");
      if (hasToolResults) {
        if (lastContent.some((c) => c.type !== "tool_result"))
          throw Error("The last message must contain only tool_result content if any is present");
        if (!hasPreviousToolUse)
          throw Error("tool_result blocks are not matching any tool_use from the previous message");
      }
      if (hasPreviousToolUse) {
        let toolUseIds = new Set(previousContent.filter((c) => c.type === "tool_use").map((c) => c.id)), toolResultIds = new Set(lastContent.filter((c) => c.type === "tool_result").map((c) => c.toolUseId));
        if (toolUseIds.size !== toolResultIds.size || ![...toolUseIds].every((id) => toolResultIds.has(id)))
          throw Error("ids of tool_result blocks and tool_use blocks from previous message do not match");
      }
    }
    return this.requestStream({
      method: "sampling/createMessage",
      params
    }, CreateMessageResultSchema, options);
  }
  elicitInputStream(params, options) {
    let clientCapabilities = this._server.getClientCapabilities(), mode = params.mode ?? "form";
    switch (mode) {
      case "url": {
        if (!clientCapabilities?.elicitation?.url)
          throw Error("Client does not support url elicitation.");
        break;
      }
      case "form": {
        if (!clientCapabilities?.elicitation?.form)
          throw Error("Client does not support form elicitation.");
        break;
      }
    }
    let normalizedParams = mode === "form" && params.mode === void 0 ? { ...params, mode: "form" } : params;
    return this.requestStream({
      method: "elicitation/create",
      params: normalizedParams
    }, ElicitResultSchema, options);
  }
  async getTask(taskId, options) {
    return this._server.getTask({ taskId }, options);
  }
  async getTaskResult(taskId, resultSchema, options) {
    return this._server.getTaskResult({ taskId }, resultSchema, options);
  }
  async listTasks(cursor, options) {
    return this._server.listTasks(cursor ? { cursor } : void 0, options);
  }
  async cancelTask(taskId, options) {
    return this._server.cancelTask({ taskId }, options);
  }
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/helpers.js
function assertToolsCallTaskCapability(requests, method, entityName) {
  if (!requests)
    throw Error(`${entityName} does not support task creation (required for ${method})`);
  switch (method) {
    case "tools/call":
      if (!requests.tools?.call)
        throw Error(`${entityName} does not support task creation for tools/call (required for ${method})`);
      break;
    default:
      break;
  }
}
function assertClientRequestTaskCapability(requests, method, entityName) {
  if (!requests)
    throw Error(`${entityName} does not support task creation (required for ${method})`);
  switch (method) {
    case "sampling/createMessage":
      if (!requests.sampling?.createMessage)
        throw Error(`${entityName} does not support task creation for sampling/createMessage (required for ${method})`);
      break;
    case "elicitation/create":
      if (!requests.elicitation?.create)
        throw Error(`${entityName} does not support task creation for elicitation/create (required for ${method})`);
      break;
    default:
      break;
  }
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/index.js
class Server extends Protocol {
  constructor(_serverInfo, options) {
    super(options);
    if (this._serverInfo = _serverInfo, this._loggingLevels = /* @__PURE__ */ new Map, this.LOG_LEVEL_SEVERITY = new Map(LoggingLevelSchema.options.map((level, index) => [level, index])), this.isMessageIgnored = (level, sessionId) => {
      let currentLevel = this._loggingLevels.get(sessionId);
      return currentLevel ? this.LOG_LEVEL_SEVERITY.get(level) < this.LOG_LEVEL_SEVERITY.get(currentLevel) : !1;
    }, this._capabilities = options?.capabilities ?? {}, this._instructions = options?.instructions, this._jsonSchemaValidator = options?.jsonSchemaValidator ?? new AjvJsonSchemaValidator, this.setRequestHandler(InitializeRequestSchema, (request) => this._oninitialize(request)), this.setNotificationHandler(InitializedNotificationSchema, () => this.oninitialized?.()), this._capabilities.logging)
      this.setRequestHandler(SetLevelRequestSchema, async (request, extra) => {
        let transportSessionId = extra.sessionId || extra.requestInfo?.headers["mcp-session-id"] || void 0, { level } = request.params, parseResult = LoggingLevelSchema.safeParse(level);
        if (parseResult.success)
          this._loggingLevels.set(transportSessionId, parseResult.data);
        return {};
      });
  }
  get experimental() {
    if (!this._experimental)
      this._experimental = {
        tasks: new ExperimentalServerTasks(this)
      };
    return this._experimental;
  }
  registerCapabilities(capabilities) {
    if (this.transport)
      throw Error("Cannot register capabilities after connecting to transport");
    this._capabilities = mergeCapabilities(this._capabilities, capabilities);
  }
  setRequestHandler(requestSchema, handler) {
    let methodSchema = getObjectShape(requestSchema)?.method;
    if (!methodSchema)
      throw Error("Schema is missing a method literal");
    let methodValue = getLiteralValue(methodSchema);
    if (typeof methodValue !== "string")
      throw Error("Schema method literal must be a string");
    if (methodValue === "tools/call") {
      let wrappedHandler = async (request, extra) => {
        let validatedRequest = safeParse2(CallToolRequestSchema, request);
        if (!validatedRequest.success) {
          let errorMessage = validatedRequest.error instanceof Error ? validatedRequest.error.message : String(validatedRequest.error);
          throw new McpError(ErrorCode.InvalidParams, `Invalid tools/call request: ${errorMessage}`);
        }
        let { params } = validatedRequest.data, result = await Promise.resolve(handler(request, extra));
        if (params.task) {
          let taskValidationResult = safeParse2(CreateTaskResultSchema, result);
          if (!taskValidationResult.success) {
            let errorMessage = taskValidationResult.error instanceof Error ? taskValidationResult.error.message : String(taskValidationResult.error);
            throw new McpError(ErrorCode.InvalidParams, `Invalid task creation result: ${errorMessage}`);
          }
          return taskValidationResult.data;
        }
        let validationResult = safeParse2(CallToolResultSchema, result);
        if (!validationResult.success) {
          let errorMessage = validationResult.error instanceof Error ? validationResult.error.message : String(validationResult.error);
          throw new McpError(ErrorCode.InvalidParams, `Invalid tools/call result: ${errorMessage}`);
        }
        return validationResult.data;
      };
      return super.setRequestHandler(requestSchema, wrappedHandler);
    }
    return super.setRequestHandler(requestSchema, handler);
  }
  assertCapabilityForMethod(method) {
    switch (method) {
      case "sampling/createMessage":
        if (!this._clientCapabilities?.sampling)
          throw Error(`Client does not support sampling (required for ${method})`);
        break;
      case "elicitation/create":
        if (!this._clientCapabilities?.elicitation)
          throw Error(`Client does not support elicitation (required for ${method})`);
        break;
      case "roots/list":
        if (!this._clientCapabilities?.roots)
          throw Error(`Client does not support listing roots (required for ${method})`);
        break;
      case "ping":
        break;
    }
  }
  assertNotificationCapability(method) {
    switch (method) {
      case "notifications/message":
        if (!this._capabilities.logging)
          throw Error(`Server does not support logging (required for ${method})`);
        break;
      case "notifications/resources/updated":
      case "notifications/resources/list_changed":
        if (!this._capabilities.resources)
          throw Error(`Server does not support notifying about resources (required for ${method})`);
        break;
      case "notifications/tools/list_changed":
        if (!this._capabilities.tools)
          throw Error(`Server does not support notifying of tool list changes (required for ${method})`);
        break;
      case "notifications/prompts/list_changed":
        if (!this._capabilities.prompts)
          throw Error(`Server does not support notifying of prompt list changes (required for ${method})`);
        break;
      case "notifications/elicitation/complete":
        if (!this._clientCapabilities?.elicitation?.url)
          throw Error(`Client does not support URL elicitation (required for ${method})`);
        break;
      case "notifications/cancelled":
        break;
      case "notifications/progress":
        break;
    }
  }
  assertRequestHandlerCapability(method) {
    if (!this._capabilities)
      return;
    switch (method) {
      case "completion/complete":
        if (!this._capabilities.completions)
          throw Error(`Server does not support completions (required for ${method})`);
        break;
      case "logging/setLevel":
        if (!this._capabilities.logging)
          throw Error(`Server does not support logging (required for ${method})`);
        break;
      case "prompts/get":
      case "prompts/list":
        if (!this._capabilities.prompts)
          throw Error(`Server does not support prompts (required for ${method})`);
        break;
      case "resources/list":
      case "resources/templates/list":
      case "resources/read":
        if (!this._capabilities.resources)
          throw Error(`Server does not support resources (required for ${method})`);
        break;
      case "tools/call":
      case "tools/list":
        if (!this._capabilities.tools)
          throw Error(`Server does not support tools (required for ${method})`);
        break;
      case "tasks/get":
      case "tasks/list":
      case "tasks/result":
      case "tasks/cancel":
        if (!this._capabilities.tasks)
          throw Error(`Server does not support tasks capability (required for ${method})`);
        break;
      case "ping":
      case "initialize":
        break;
    }
  }
  assertTaskCapability(method) {
    assertClientRequestTaskCapability(this._clientCapabilities?.tasks?.requests, method, "Client");
  }
  assertTaskHandlerCapability(method) {
    if (!this._capabilities)
      return;
    assertToolsCallTaskCapability(this._capabilities.tasks?.requests, method, "Server");
  }
  async _oninitialize(request) {
    let requestedVersion = request.params.protocolVersion;
    return this._clientCapabilities = request.params.capabilities, this._clientVersion = request.params.clientInfo, {
      protocolVersion: SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion) ? requestedVersion : LATEST_PROTOCOL_VERSION,
      capabilities: this.getCapabilities(),
      serverInfo: this._serverInfo,
      ...this._instructions && { instructions: this._instructions }
    };
  }
  getClientCapabilities() {
    return this._clientCapabilities;
  }
  getClientVersion() {
    return this._clientVersion;
  }
  getCapabilities() {
    return this._capabilities;
  }
  async ping() {
    return this.request({ method: "ping" }, EmptyResultSchema);
  }
  async createMessage(params, options) {
    if (params.tools || params.toolChoice) {
      if (!this._clientCapabilities?.sampling?.tools)
        throw Error("Client does not support sampling tools capability.");
    }
    if (params.messages.length > 0) {
      let lastMessage = params.messages[params.messages.length - 1], lastContent = Array.isArray(lastMessage.content) ? lastMessage.content : [lastMessage.content], hasToolResults = lastContent.some((c) => c.type === "tool_result"), previousMessage = params.messages.length > 1 ? params.messages[params.messages.length - 2] : void 0, previousContent = previousMessage ? Array.isArray(previousMessage.content) ? previousMessage.content : [previousMessage.content] : [], hasPreviousToolUse = previousContent.some((c) => c.type === "tool_use");
      if (hasToolResults) {
        if (lastContent.some((c) => c.type !== "tool_result"))
          throw Error("The last message must contain only tool_result content if any is present");
        if (!hasPreviousToolUse)
          throw Error("tool_result blocks are not matching any tool_use from the previous message");
      }
      if (hasPreviousToolUse) {
        let toolUseIds = new Set(previousContent.filter((c) => c.type === "tool_use").map((c) => c.id)), toolResultIds = new Set(lastContent.filter((c) => c.type === "tool_result").map((c) => c.toolUseId));
        if (toolUseIds.size !== toolResultIds.size || ![...toolUseIds].every((id) => toolResultIds.has(id)))
          throw Error("ids of tool_result blocks and tool_use blocks from previous message do not match");
      }
    }
    if (params.tools)
      return this.request({ method: "sampling/createMessage", params }, CreateMessageResultWithToolsSchema, options);
    return this.request({ method: "sampling/createMessage", params }, CreateMessageResultSchema, options);
  }
  async elicitInput(params, options) {
    switch (params.mode ?? "form") {
      case "url": {
        if (!this._clientCapabilities?.elicitation?.url)
          throw Error("Client does not support url elicitation.");
        let urlParams = params;
        return this.request({ method: "elicitation/create", params: urlParams }, ElicitResultSchema, options);
      }
      case "form": {
        if (!this._clientCapabilities?.elicitation?.form)
          throw Error("Client does not support form elicitation.");
        let formParams = params.mode === "form" ? params : { ...params, mode: "form" }, result = await this.request({ method: "elicitation/create", params: formParams }, ElicitResultSchema, options);
        if (result.action === "accept" && result.content && formParams.requestedSchema)
          try {
            let validationResult = this._jsonSchemaValidator.getValidator(formParams.requestedSchema)(result.content);
            if (!validationResult.valid)
              throw new McpError(ErrorCode.InvalidParams, `Elicitation response content does not match requested schema: ${validationResult.errorMessage}`);
          } catch (error) {
            if (error instanceof McpError)
              throw error;
            throw new McpError(ErrorCode.InternalError, `Error validating elicitation response: ${error instanceof Error ? error.message : String(error)}`);
          }
        return result;
      }
    }
  }
  createElicitationCompletionNotifier(elicitationId, options) {
    if (!this._clientCapabilities?.elicitation?.url)
      throw Error("Client does not support URL elicitation (required for notifications/elicitation/complete)");
    return () => this.notification({
      method: "notifications/elicitation/complete",
      params: {
        elicitationId
      }
    }, options);
  }
  async listRoots(params, options) {
    return this.request({ method: "roots/list", params }, ListRootsResultSchema, options);
  }
  async sendLoggingMessage(params, sessionId) {
    if (this._capabilities.logging) {
      if (!this.isMessageIgnored(params.level, sessionId))
        return this.notification({ method: "notifications/message", params });
    }
  }
  async sendResourceUpdated(params) {
    return this.notification({
      method: "notifications/resources/updated",
      params
    });
  }
  async sendResourceListChanged() {
    return this.notification({
      method: "notifications/resources/list_changed"
    });
  }
  async sendToolListChanged() {
    return this.notification({ method: "notifications/tools/list_changed" });
  }
  async sendPromptListChanged() {
    return this.notification({ method: "notifications/prompts/list_changed" });
  }
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.js
init_types();

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/completable.js
var COMPLETABLE_SYMBOL = Symbol.for("mcp.completable");
function isCompletable(schema) {
  return !!schema && typeof schema === "object" && COMPLETABLE_SYMBOL in schema;
}
function getCompleter(schema) {
  return schema[COMPLETABLE_SYMBOL]?.complete;
}
var McpZodTypeKind;
(function(McpZodTypeKind) {
  McpZodTypeKind.Completable = "McpCompletable";
})(McpZodTypeKind || (McpZodTypeKind = {}));

// node_modules/@modelcontextprotocol/sdk/dist/esm/shared/toolNameValidation.js
var TOOL_NAME_REGEX = /^[A-Za-z0-9._-]{1,128}$/;
function validateToolName(name) {
  let warnings = [];
  if (name.length === 0)
    return {
      isValid: !1,
      warnings: ["Tool name cannot be empty"]
    };
  if (name.length > 128)
    return {
      isValid: !1,
      warnings: [`Tool name exceeds maximum length of 128 characters (current: ${name.length})`]
    };
  if (name.includes(" "))
    warnings.push("Tool name contains spaces, which may cause parsing issues");
  if (name.includes(","))
    warnings.push("Tool name contains commas, which may cause parsing issues");
  if (name.startsWith("-") || name.endsWith("-"))
    warnings.push("Tool name starts or ends with a dash, which may cause parsing issues in some contexts");
  if (name.startsWith(".") || name.endsWith("."))
    warnings.push("Tool name starts or ends with a dot, which may cause parsing issues in some contexts");
  if (!TOOL_NAME_REGEX.test(name)) {
    let invalidChars = name.split("").filter((char) => !/[A-Za-z0-9._-]/.test(char)).filter((char, index, arr) => arr.indexOf(char) === index);
    return warnings.push(`Tool name contains invalid characters: ${invalidChars.map((c) => `"${c}"`).join(", ")}`, "Allowed characters are: A-Z, a-z, 0-9, underscore (_), dash (-), and dot (.)"), {
      isValid: !1,
      warnings
    };
  }
  return {
    isValid: !0,
    warnings
  };
}
function issueToolNameWarning(name, warnings) {
  if (warnings.length > 0) {
    console.warn(`Tool name validation warning for "${name}":`);
    for (let warning of warnings)
      console.warn(`  - ${warning}`);
    console.warn("Tool registration will proceed, but this may cause compatibility issues."), console.warn("Consider updating the tool name to conform to the MCP tool naming standard."), console.warn("See SEP: Specify Format for Tool Names (https://github.com/modelcontextprotocol/modelcontextprotocol/issues/986) for more details.");
  }
}
function validateAndWarnToolName(name) {
  let result = validateToolName(name);
  return issueToolNameWarning(name, result.warnings), result.isValid;
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/mcp-server.js
class ExperimentalMcpServerTasks {
  constructor(_mcpServer) {
    this._mcpServer = _mcpServer;
  }
  registerToolTask(name, config, handler) {
    let execution = { taskSupport: "required", ...config.execution };
    if (execution.taskSupport === "forbidden")
      throw Error(`Cannot register task-based tool '${name}' with taskSupport 'forbidden'. Use registerTool() instead.`);
    return this._mcpServer._createRegisteredTool(name, config.title, config.description, config.inputSchema, config.outputSchema, config.annotations, execution, config._meta, handler);
  }
}

// node_modules/zod/index.js
init_external();
init_external();

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.js
function toolInputElementCount(value, max) {
  let count = 0, stack = [value];
  while (stack.length > 0) {
    let node = stack.pop();
    if (node === null || typeof node !== "object")
      continue;
    if (Array.isArray(node))
      for (let child of node) {
        if (++count > max)
          return count;
        if (child !== null && typeof child === "object")
          stack.push(child);
      }
    else
      for (let key in node) {
        if (!Object.prototype.hasOwnProperty.call(node, key))
          continue;
        if (++count > max)
          return count;
        let child = node[key];
        if (child !== null && typeof child === "object")
          stack.push(child);
      }
  }
  return count;
}
function resolveMaxToolInputElements(value) {
  if (value === void 0 || value === 1 / 0)
    return;
  if (typeof value !== "number" || Number.isNaN(value) || value < 1)
    throw RangeError(`maxToolInputElements must be a number of at least 1, or Infinity, got ${String(value)}`);
  return value;
}

class McpServer {
  constructor(serverInfo, options) {
    if (this._registeredResources = {}, this._registeredResourceTemplates = {}, this._registeredTools = {}, this._registeredPrompts = {}, this._toolHandlersInitialized = !1, this._completionHandlerInitialized = !1, this._resourceHandlersInitialized = !1, this._promptHandlersInitialized = !1, this.server = new Server(serverInfo, options), this._maxToolInputElements = resolveMaxToolInputElements(options?.maxToolInputElements), options?.capabilities?.tools)
      this.setToolRequestHandlers();
    if (options?.capabilities?.resources)
      this.setResourceRequestHandlers();
    if (options?.capabilities?.prompts)
      this.setPromptRequestHandlers();
  }
  get experimental() {
    if (!this._experimental)
      this._experimental = {
        tasks: new ExperimentalMcpServerTasks(this)
      };
    return this._experimental;
  }
  async connect(transport) {
    return await this.server.connect(transport);
  }
  async close() {
    await this.server.close();
  }
  setToolRequestHandlers() {
    if (this._toolHandlersInitialized)
      return;
    this.server.assertCanSetRequestHandler(getMethodValue(ListToolsRequestSchema)), this.server.assertCanSetRequestHandler(getMethodValue(CallToolRequestSchema)), this.server.registerCapabilities({
      tools: {
        listChanged: !0
      }
    }), this.server.setRequestHandler(ListToolsRequestSchema, () => ({
      tools: Object.entries(this._registeredTools).filter(([, tool]) => tool.enabled).map(([name, tool]) => {
        let toolDefinition = {
          name,
          title: tool.title,
          description: tool.description,
          inputSchema: (() => {
            let obj = normalizeObjectSchema(tool.inputSchema);
            return obj ? toJsonSchemaCompat(obj, {
              strictUnions: !0,
              pipeStrategy: "input"
            }) : EMPTY_OBJECT_JSON_SCHEMA;
          })(),
          annotations: tool.annotations,
          execution: tool.execution,
          _meta: tool._meta
        };
        if (tool.outputSchema) {
          let obj = normalizeObjectSchema(tool.outputSchema);
          if (obj)
            toolDefinition.outputSchema = toJsonSchemaCompat(obj, {
              strictUnions: !0,
              pipeStrategy: "output"
            });
        }
        return toolDefinition;
      })
    })), this.server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
      try {
        let tool = this._registeredTools[request.params.name];
        if (!tool)
          throw new McpError(ErrorCode.InvalidParams, `Tool ${request.params.name} not found`);
        if (!tool.enabled)
          throw new McpError(ErrorCode.InvalidParams, `Tool ${request.params.name} disabled`);
        let isTaskRequest = !!request.params.task, taskSupport = tool.execution?.taskSupport, isTaskHandler = "createTask" in tool.handler;
        if ((taskSupport === "required" || taskSupport === "optional") && !isTaskHandler)
          throw new McpError(ErrorCode.InternalError, `Tool ${request.params.name} has taskSupport '${taskSupport}' but was not registered with registerToolTask`);
        if (taskSupport === "required" && !isTaskRequest)
          throw new McpError(ErrorCode.MethodNotFound, `Tool ${request.params.name} requires task augmentation (taskSupport: 'required')`);
        if (taskSupport === "optional" && !isTaskRequest && isTaskHandler)
          return await this.handleAutomaticTaskPolling(tool, request, extra);
        let args = await this.validateToolInput(tool, request.params.arguments, request.params.name), result = await this.executeToolHandler(tool, args, extra);
        if (isTaskRequest)
          return result;
        return await this.validateToolOutput(tool, result, request.params.name), result;
      } catch (error) {
        if (error instanceof McpError) {
          if (error.code === ErrorCode.UrlElicitationRequired)
            throw error;
        }
        return this.createToolError(error instanceof Error ? error.message : String(error));
      }
    }), this._toolHandlersInitialized = !0;
  }
  createToolError(errorMessage) {
    return {
      content: [
        {
          type: "text",
          text: errorMessage
        }
      ],
      isError: !0
    };
  }
  async validateToolInput(tool, args, toolName) {
    if (this._maxToolInputElements !== void 0 && toolInputElementCount(args, this._maxToolInputElements) > this._maxToolInputElements)
      throw new McpError(ErrorCode.InvalidParams, `Invalid arguments for tool ${toolName}: arguments contain more than the maximum of ${this._maxToolInputElements} elements`);
    if (!tool.inputSchema)
      return;
    let schemaToParse = normalizeObjectSchema(tool.inputSchema) ?? tool.inputSchema, parseResult = await safeParseAsync2(schemaToParse, args ?? {});
    if (!parseResult.success) {
      let error = "error" in parseResult ? parseResult.error : "Unknown error", errorMessage = getParseErrorMessage(error);
      throw new McpError(ErrorCode.InvalidParams, `Input validation error: Invalid arguments for tool ${toolName}: ${errorMessage}`);
    }
    return parseResult.data;
  }
  async validateToolOutput(tool, result, toolName) {
    if (!tool.outputSchema)
      return;
    if (!("content" in result))
      return;
    if (result.isError)
      return;
    if (!result.structuredContent)
      throw new McpError(ErrorCode.InvalidParams, `Output validation error: Tool ${toolName} has an output schema but no structured content was provided`);
    let outputObj = normalizeObjectSchema(tool.outputSchema), parseResult = await safeParseAsync2(outputObj, result.structuredContent);
    if (!parseResult.success) {
      let error = "error" in parseResult ? parseResult.error : "Unknown error", errorMessage = getParseErrorMessage(error);
      throw new McpError(ErrorCode.InvalidParams, `Output validation error: Invalid structured content for tool ${toolName}: ${errorMessage}`);
    }
  }
  async executeToolHandler(tool, args, extra) {
    let handler = tool.handler;
    if ("createTask" in handler) {
      if (!extra.taskStore)
        throw Error("No task store provided.");
      let taskExtra = { ...extra, taskStore: extra.taskStore };
      if (tool.inputSchema)
        return await Promise.resolve(handler.createTask(args, taskExtra));
      else
        return await Promise.resolve(handler.createTask(taskExtra));
    }
    if (tool.inputSchema)
      return await Promise.resolve(handler(args, extra));
    else
      return await Promise.resolve(handler(extra));
  }
  async handleAutomaticTaskPolling(tool, request, extra) {
    if (!extra.taskStore)
      throw Error("No task store provided for task-capable tool.");
    let args = await this.validateToolInput(tool, request.params.arguments, request.params.name), handler = tool.handler, taskExtra = { ...extra, taskStore: extra.taskStore }, createTaskResult = args ? await Promise.resolve(handler.createTask(args, taskExtra)) : await Promise.resolve(handler.createTask(taskExtra)), taskId = createTaskResult.task.taskId, task = createTaskResult.task, pollInterval = task.pollInterval ?? 5000;
    while (task.status !== "completed" && task.status !== "failed" && task.status !== "cancelled") {
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
      let updatedTask = await extra.taskStore.getTask(taskId);
      if (!updatedTask)
        throw new McpError(ErrorCode.InternalError, `Task ${taskId} not found during polling`);
      task = updatedTask;
    }
    return await extra.taskStore.getTaskResult(taskId);
  }
  setCompletionRequestHandler() {
    if (this._completionHandlerInitialized)
      return;
    this.server.assertCanSetRequestHandler(getMethodValue(CompleteRequestSchema)), this.server.registerCapabilities({
      completions: {}
    }), this.server.setRequestHandler(CompleteRequestSchema, async (request) => {
      switch (request.params.ref.type) {
        case "ref/prompt":
          return assertCompleteRequestPrompt(request), this.handlePromptCompletion(request, request.params.ref);
        case "ref/resource":
          return assertCompleteRequestResourceTemplate(request), this.handleResourceCompletion(request, request.params.ref);
        default:
          throw new McpError(ErrorCode.InvalidParams, `Invalid completion reference: ${request.params.ref}`);
      }
    }), this._completionHandlerInitialized = !0;
  }
  async handlePromptCompletion(request, ref) {
    let prompt = this._registeredPrompts[ref.name];
    if (!prompt)
      throw new McpError(ErrorCode.InvalidParams, `Prompt ${ref.name} not found`);
    if (!prompt.enabled)
      throw new McpError(ErrorCode.InvalidParams, `Prompt ${ref.name} disabled`);
    if (!prompt.argsSchema)
      return EMPTY_COMPLETION_RESULT;
    let field = getObjectShape(prompt.argsSchema)?.[request.params.argument.name];
    if (!isCompletable(field))
      return EMPTY_COMPLETION_RESULT;
    let completer = getCompleter(field);
    if (!completer)
      return EMPTY_COMPLETION_RESULT;
    let suggestions = await completer(request.params.argument.value, request.params.context);
    return createCompletionResult(suggestions);
  }
  async handleResourceCompletion(request, ref) {
    let template = Object.values(this._registeredResourceTemplates).find((t) => t.resourceTemplate.uriTemplate.toString() === ref.uri);
    if (!template) {
      if (this._registeredResources[ref.uri])
        return EMPTY_COMPLETION_RESULT;
      throw new McpError(ErrorCode.InvalidParams, `Resource template ${request.params.ref.uri} not found`);
    }
    let completer = template.resourceTemplate.completeCallback(request.params.argument.name);
    if (!completer)
      return EMPTY_COMPLETION_RESULT;
    let suggestions = await completer(request.params.argument.value, request.params.context);
    return createCompletionResult(suggestions);
  }
  setResourceRequestHandlers() {
    if (this._resourceHandlersInitialized)
      return;
    this.server.assertCanSetRequestHandler(getMethodValue(ListResourcesRequestSchema)), this.server.assertCanSetRequestHandler(getMethodValue(ListResourceTemplatesRequestSchema)), this.server.assertCanSetRequestHandler(getMethodValue(ReadResourceRequestSchema)), this.server.registerCapabilities({
      resources: {
        listChanged: !0
      }
    }), this.server.setRequestHandler(ListResourcesRequestSchema, async (request, extra) => {
      let resources = Object.entries(this._registeredResources).filter(([_, resource]) => resource.enabled).map(([uri, resource]) => ({
        uri,
        name: resource.name,
        ...resource.metadata
      })), templateResources = [];
      for (let template of Object.values(this._registeredResourceTemplates)) {
        if (!template.resourceTemplate.listCallback)
          continue;
        let result = await template.resourceTemplate.listCallback(extra);
        for (let resource of result.resources)
          templateResources.push({
            ...template.metadata,
            ...resource
          });
      }
      return { resources: [...resources, ...templateResources] };
    }), this.server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => ({ resourceTemplates: Object.entries(this._registeredResourceTemplates).map(([name, template]) => ({
      name,
      uriTemplate: template.resourceTemplate.uriTemplate.toString(),
      ...template.metadata
    })) })), this.server.setRequestHandler(ReadResourceRequestSchema, async (request, extra) => {
      let uri = new URL(request.params.uri), resource = this._registeredResources[uri.toString()];
      if (resource) {
        if (!resource.enabled)
          throw new McpError(ErrorCode.InvalidParams, `Resource ${uri} disabled`);
        return resource.readCallback(uri, extra);
      }
      for (let template of Object.values(this._registeredResourceTemplates)) {
        let variables = template.resourceTemplate.uriTemplate.match(uri.toString());
        if (variables)
          return template.readCallback(uri, variables, extra);
      }
      throw new McpError(ErrorCode.InvalidParams, `Resource ${uri} not found`);
    }), this._resourceHandlersInitialized = !0;
  }
  setPromptRequestHandlers() {
    if (this._promptHandlersInitialized)
      return;
    this.server.assertCanSetRequestHandler(getMethodValue(ListPromptsRequestSchema)), this.server.assertCanSetRequestHandler(getMethodValue(GetPromptRequestSchema)), this.server.registerCapabilities({
      prompts: {
        listChanged: !0
      }
    }), this.server.setRequestHandler(ListPromptsRequestSchema, () => ({
      prompts: Object.entries(this._registeredPrompts).filter(([, prompt]) => prompt.enabled).map(([name, prompt]) => ({
        name,
        title: prompt.title,
        description: prompt.description,
        arguments: prompt.argsSchema ? promptArgumentsFromSchema(prompt.argsSchema) : void 0
      }))
    })), this.server.setRequestHandler(GetPromptRequestSchema, async (request, extra) => {
      let prompt = this._registeredPrompts[request.params.name];
      if (!prompt)
        throw new McpError(ErrorCode.InvalidParams, `Prompt ${request.params.name} not found`);
      if (!prompt.enabled)
        throw new McpError(ErrorCode.InvalidParams, `Prompt ${request.params.name} disabled`);
      if (prompt.argsSchema) {
        let argsObj = normalizeObjectSchema(prompt.argsSchema), parseResult = await safeParseAsync2(argsObj, request.params.arguments ?? {});
        if (!parseResult.success) {
          let error = "error" in parseResult ? parseResult.error : "Unknown error", errorMessage = getParseErrorMessage(error);
          throw new McpError(ErrorCode.InvalidParams, `Invalid arguments for prompt ${request.params.name}: ${errorMessage}`);
        }
        let args = parseResult.data, cb = prompt.callback;
        return await Promise.resolve(cb(args, extra));
      } else {
        let cb = prompt.callback;
        return await Promise.resolve(cb(extra));
      }
    }), this._promptHandlersInitialized = !0;
  }
  resource(name, uriOrTemplate, ...rest) {
    let metadata;
    if (typeof rest[0] === "object")
      metadata = rest.shift();
    let readCallback = rest[0];
    if (typeof uriOrTemplate === "string") {
      if (this._registeredResources[uriOrTemplate])
        throw Error(`Resource ${uriOrTemplate} is already registered`);
      let registeredResource = this._createRegisteredResource(name, void 0, uriOrTemplate, metadata, readCallback);
      return this.setResourceRequestHandlers(), this.sendResourceListChanged(), registeredResource;
    } else {
      if (this._registeredResourceTemplates[name])
        throw Error(`Resource template ${name} is already registered`);
      let registeredResourceTemplate = this._createRegisteredResourceTemplate(name, void 0, uriOrTemplate, metadata, readCallback);
      return this.setResourceRequestHandlers(), this.sendResourceListChanged(), registeredResourceTemplate;
    }
  }
  registerResource(name, uriOrTemplate, config, readCallback) {
    if (typeof uriOrTemplate === "string") {
      if (this._registeredResources[uriOrTemplate])
        throw Error(`Resource ${uriOrTemplate} is already registered`);
      let registeredResource = this._createRegisteredResource(name, config.title, uriOrTemplate, config, readCallback);
      return this.setResourceRequestHandlers(), this.sendResourceListChanged(), registeredResource;
    } else {
      if (this._registeredResourceTemplates[name])
        throw Error(`Resource template ${name} is already registered`);
      let registeredResourceTemplate = this._createRegisteredResourceTemplate(name, config.title, uriOrTemplate, config, readCallback);
      return this.setResourceRequestHandlers(), this.sendResourceListChanged(), registeredResourceTemplate;
    }
  }
  _createRegisteredResource(name, title, uri, metadata, readCallback) {
    let registeredResource = {
      name,
      title,
      metadata,
      readCallback,
      enabled: !0,
      disable: () => registeredResource.update({ enabled: !1 }),
      enable: () => registeredResource.update({ enabled: !0 }),
      remove: () => registeredResource.update({ uri: null }),
      update: (updates) => {
        if (typeof updates.uri < "u" && updates.uri !== uri) {
          if (delete this._registeredResources[uri], updates.uri)
            this._registeredResources[updates.uri] = registeredResource;
        }
        if (typeof updates.name < "u")
          registeredResource.name = updates.name;
        if (typeof updates.title < "u")
          registeredResource.title = updates.title;
        if (typeof updates.metadata < "u")
          registeredResource.metadata = updates.metadata;
        if (typeof updates.callback < "u")
          registeredResource.readCallback = updates.callback;
        if (typeof updates.enabled < "u")
          registeredResource.enabled = updates.enabled;
        this.sendResourceListChanged();
      }
    };
    return this._registeredResources[uri] = registeredResource, registeredResource;
  }
  _createRegisteredResourceTemplate(name, title, template, metadata, readCallback) {
    let registeredResourceTemplate = {
      resourceTemplate: template,
      title,
      metadata,
      readCallback,
      enabled: !0,
      disable: () => registeredResourceTemplate.update({ enabled: !1 }),
      enable: () => registeredResourceTemplate.update({ enabled: !0 }),
      remove: () => registeredResourceTemplate.update({ name: null }),
      update: (updates) => {
        if (typeof updates.name < "u" && updates.name !== name) {
          if (delete this._registeredResourceTemplates[name], updates.name)
            this._registeredResourceTemplates[updates.name] = registeredResourceTemplate;
        }
        if (typeof updates.title < "u")
          registeredResourceTemplate.title = updates.title;
        if (typeof updates.template < "u")
          registeredResourceTemplate.resourceTemplate = updates.template;
        if (typeof updates.metadata < "u")
          registeredResourceTemplate.metadata = updates.metadata;
        if (typeof updates.callback < "u")
          registeredResourceTemplate.readCallback = updates.callback;
        if (typeof updates.enabled < "u")
          registeredResourceTemplate.enabled = updates.enabled;
        this.sendResourceListChanged();
      }
    };
    this._registeredResourceTemplates[name] = registeredResourceTemplate;
    let variableNames = template.uriTemplate.variableNames;
    if (Array.isArray(variableNames) && variableNames.some((v) => !!template.completeCallback(v)))
      this.setCompletionRequestHandler();
    return registeredResourceTemplate;
  }
  _createRegisteredPrompt(name, title, description, argsSchema, callback) {
    let registeredPrompt = {
      title,
      description,
      argsSchema: argsSchema === void 0 ? void 0 : objectFromShape(argsSchema),
      callback,
      enabled: !0,
      disable: () => registeredPrompt.update({ enabled: !1 }),
      enable: () => registeredPrompt.update({ enabled: !0 }),
      remove: () => registeredPrompt.update({ name: null }),
      update: (updates) => {
        if (typeof updates.name < "u" && updates.name !== name) {
          if (delete this._registeredPrompts[name], updates.name)
            this._registeredPrompts[updates.name] = registeredPrompt;
        }
        if (typeof updates.title < "u")
          registeredPrompt.title = updates.title;
        if (typeof updates.description < "u")
          registeredPrompt.description = updates.description;
        if (typeof updates.argsSchema < "u")
          registeredPrompt.argsSchema = objectFromShape(updates.argsSchema);
        if (typeof updates.callback < "u")
          registeredPrompt.callback = updates.callback;
        if (typeof updates.enabled < "u")
          registeredPrompt.enabled = updates.enabled;
        this.sendPromptListChanged();
      }
    };
    if (this._registeredPrompts[name] = registeredPrompt, argsSchema) {
      if (Object.values(argsSchema).some((field) => {
        let inner = field instanceof ZodOptional2 ? field._def?.innerType : field;
        return isCompletable(inner);
      }))
        this.setCompletionRequestHandler();
    }
    return registeredPrompt;
  }
  _createRegisteredTool(name, title, description, inputSchema, outputSchema, annotations, execution, _meta, handler) {
    validateAndWarnToolName(name);
    let registeredTool = {
      title,
      description,
      inputSchema: getZodSchemaObject(inputSchema),
      outputSchema: getZodSchemaObject(outputSchema),
      annotations,
      execution,
      _meta,
      handler,
      enabled: !0,
      disable: () => registeredTool.update({ enabled: !1 }),
      enable: () => registeredTool.update({ enabled: !0 }),
      remove: () => registeredTool.update({ name: null }),
      update: (updates) => {
        if (typeof updates.name < "u" && updates.name !== name) {
          if (typeof updates.name === "string")
            validateAndWarnToolName(updates.name);
          if (delete this._registeredTools[name], updates.name)
            this._registeredTools[updates.name] = registeredTool;
        }
        if (typeof updates.title < "u")
          registeredTool.title = updates.title;
        if (typeof updates.description < "u")
          registeredTool.description = updates.description;
        if (typeof updates.paramsSchema < "u")
          registeredTool.inputSchema = objectFromShape(updates.paramsSchema);
        if (typeof updates.outputSchema < "u")
          registeredTool.outputSchema = objectFromShape(updates.outputSchema);
        if (typeof updates.callback < "u")
          registeredTool.handler = updates.callback;
        if (typeof updates.annotations < "u")
          registeredTool.annotations = updates.annotations;
        if (typeof updates._meta < "u")
          registeredTool._meta = updates._meta;
        if (typeof updates.enabled < "u")
          registeredTool.enabled = updates.enabled;
        this.sendToolListChanged();
      }
    };
    return this._registeredTools[name] = registeredTool, this.setToolRequestHandlers(), this.sendToolListChanged(), registeredTool;
  }
  tool(name, ...rest) {
    if (this._registeredTools[name])
      throw Error(`Tool ${name} is already registered`);
    let description, inputSchema, outputSchema, annotations;
    if (typeof rest[0] === "string")
      description = rest.shift();
    if (rest.length > 1) {
      let firstArg = rest[0];
      if (isZodRawShapeCompat(firstArg)) {
        if (inputSchema = rest.shift(), rest.length > 1 && typeof rest[0] === "object" && rest[0] !== null && !isZodRawShapeCompat(rest[0]))
          annotations = rest.shift();
      } else if (typeof firstArg === "object" && firstArg !== null) {
        if (Object.values(firstArg).some((v) => typeof v === "object" && v !== null))
          throw Error(`Tool ${name} expected a Zod schema or ToolAnnotations, but received an unrecognized object`);
        annotations = rest.shift();
      }
    }
    let callback = rest[0];
    return this._createRegisteredTool(name, void 0, description, inputSchema, outputSchema, annotations, { taskSupport: "forbidden" }, void 0, callback);
  }
  registerTool(name, config, cb) {
    if (this._registeredTools[name])
      throw Error(`Tool ${name} is already registered`);
    let { title, description, inputSchema, outputSchema, annotations, _meta } = config;
    return this._createRegisteredTool(name, title, description, inputSchema, outputSchema, annotations, { taskSupport: "forbidden" }, _meta, cb);
  }
  prompt(name, ...rest) {
    if (this._registeredPrompts[name])
      throw Error(`Prompt ${name} is already registered`);
    let description;
    if (typeof rest[0] === "string")
      description = rest.shift();
    let argsSchema;
    if (rest.length > 1)
      argsSchema = rest.shift();
    let cb = rest[0], registeredPrompt = this._createRegisteredPrompt(name, void 0, description, argsSchema, cb);
    return this.setPromptRequestHandlers(), this.sendPromptListChanged(), registeredPrompt;
  }
  registerPrompt(name, config, cb) {
    if (this._registeredPrompts[name])
      throw Error(`Prompt ${name} is already registered`);
    let { title, description, argsSchema } = config, registeredPrompt = this._createRegisteredPrompt(name, title, description, argsSchema, cb);
    return this.setPromptRequestHandlers(), this.sendPromptListChanged(), registeredPrompt;
  }
  isConnected() {
    return this.server.transport !== void 0;
  }
  async sendLoggingMessage(params, sessionId) {
    return this.server.sendLoggingMessage(params, sessionId);
  }
  sendResourceListChanged() {
    if (this.isConnected())
      this.server.sendResourceListChanged();
  }
  sendToolListChanged() {
    if (this.isConnected())
      this.server.sendToolListChanged();
  }
  sendPromptListChanged() {
    if (this.isConnected())
      this.server.sendPromptListChanged();
  }
}
var EMPTY_OBJECT_JSON_SCHEMA = {
  type: "object",
  properties: {}
};
function isZodTypeLike(value) {
  return value !== null && typeof value === "object" && "parse" in value && typeof value.parse === "function" && "safeParse" in value && typeof value.safeParse === "function";
}
function isZodSchemaInstance(obj) {
  return "_def" in obj || "_zod" in obj || isZodTypeLike(obj);
}
function isZodRawShapeCompat(obj) {
  if (typeof obj !== "object" || obj === null)
    return !1;
  if (isZodSchemaInstance(obj))
    return !1;
  if (Object.keys(obj).length === 0)
    return !0;
  return Object.values(obj).some(isZodTypeLike);
}
function getZodSchemaObject(schema) {
  if (!schema)
    return;
  if (isZodRawShapeCompat(schema))
    return objectFromShape(schema);
  if (!isZodSchemaInstance(schema))
    throw Error("inputSchema must be a Zod schema or raw shape, received an unrecognized object");
  return schema;
}
function promptArgumentsFromSchema(schema) {
  let shape = getObjectShape(schema);
  if (!shape)
    return [];
  return Object.entries(shape).map(([name, field]) => {
    let description = getSchemaDescription(field), isOptional = isSchemaOptional(field);
    return {
      name,
      description,
      required: !isOptional
    };
  });
}
function getMethodValue(schema) {
  let methodSchema = getObjectShape(schema)?.method;
  if (!methodSchema)
    throw Error("Schema is missing a method literal");
  let value = getLiteralValue(methodSchema);
  if (typeof value === "string")
    return value;
  throw Error("Schema method literal must be a string");
}
function createCompletionResult(suggestions) {
  return {
    completion: {
      values: suggestions.slice(0, 100),
      total: suggestions.length,
      hasMore: suggestions.length > 100
    }
  };
}
var EMPTY_COMPLETION_RESULT = {
  completion: {
    values: [],
    hasMore: !1
  }
};

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/stdio.js
import process2 from "node:process";

// node_modules/@modelcontextprotocol/sdk/dist/esm/shared/stdio.js
init_types();
var STDIO_DEFAULT_MAX_BUFFER_SIZE = 10485760;

class ReadBuffer {
  constructor(options) {
    this._maxBufferSize = options?.maxBufferSize ?? STDIO_DEFAULT_MAX_BUFFER_SIZE;
  }
  append(chunk) {
    if ((this._buffer?.length ?? 0) + chunk.length > this._maxBufferSize)
      throw this.clear(), Error(`ReadBuffer exceeded maximum size of ${this._maxBufferSize} bytes`);
    this._buffer = this._buffer ? Buffer.concat([this._buffer, chunk]) : chunk;
  }
  readMessage() {
    if (!this._buffer)
      return null;
    let index = this._buffer.indexOf(`
`);
    if (index === -1)
      return null;
    let line = this._buffer.toString("utf8", 0, index).replace(/\r$/, "");
    return this._buffer = this._buffer.subarray(index + 1), deserializeMessage(line);
  }
  clear() {
    this._buffer = void 0;
  }
}
function deserializeMessage(line) {
  return JSONRPCMessageSchema.parse(JSON.parse(line));
}
function serializeMessage(message) {
  return JSON.stringify(message) + `
`;
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/stdio.js
class StdioServerTransport {
  constructor(_stdin = process2.stdin, _stdout = process2.stdout, options) {
    this._stdin = _stdin, this._stdout = _stdout, this._started = !1, this._ondata = (chunk) => {
      try {
        this._readBuffer.append(chunk), this.processReadBuffer();
      } catch (error) {
        this.onerror?.(error), this.close().catch(() => {});
      }
    }, this._onerror = (error) => {
      this.onerror?.(error);
    }, this._readBuffer = new ReadBuffer({ maxBufferSize: options?.maxBufferSize });
  }
  async start() {
    if (this._started)
      throw Error("StdioServerTransport already started! If using Server class, note that connect() calls start() automatically.");
    this._started = !0, this._stdin.on("data", this._ondata), this._stdin.on("error", this._onerror);
  }
  processReadBuffer() {
    while (!0)
      try {
        let message = this._readBuffer.readMessage();
        if (message === null)
          break;
        this.onmessage?.(message);
      } catch (error) {
        this.onerror?.(error);
      }
  }
  async close() {
    if (this._stdin.off("data", this._ondata), this._stdin.off("error", this._onerror), this._stdin.listenerCount("data") === 0)
      this._stdin.pause();
    this._readBuffer.clear(), this.onclose?.();
  }
  send(message) {
    return new Promise((resolve) => {
      let json = serializeMessage(message);
      if (this._stdout.write(json))
        resolve();
      else
        this._stdout.once("drain", resolve);
    });
  }
}

// server/mcp/store.ts
import { EventEmitter } from "node:events";

class Store extends EventEmitter {
  widgets = /* @__PURE__ */ new Map;
  events = [];
  waiters = /* @__PURE__ */ new Map;
  nextWidget = 1;
  nextEvent = 1;
  nextSeq = 1;
  create(source, opts = {}) {
    let id = opts.id ?? `w${this.nextWidget++}`, w = { id, title: opts.title, source, data: opts.data, version: 1, state: {}, commands: [], acks: /* @__PURE__ */ new Map, seen: 0, file: opts.file, created: Date.now() };
    return this.widgets.set(id, w), this.emit("widget", w), w;
  }
  get(id) {
    if (id)
      return this.widgets.get(id);
    return this.latest();
  }
  latest() {
    return [...this.widgets.values()].at(-1);
  }
  command(w, cmd) {
    let seq = this.nextSeq++;
    if (w.commands.push({ seq, cmd }), w.commands.length > 200)
      w.commands.splice(0, w.commands.length - 200);
    if (cmd.t === "source") {
      if (w.source = cmd.source, cmd.data)
        w.data = cmd.data;
      w.version++, w.errors = void 0;
    }
    if (cmd.t === "state")
      Object.assign(w.state, cmd.values);
    if (cmd.t === "set")
      w.state[cmd.target.replace(/^#/, "")] = cmd.value;
    return this.emit("command", w, seq, cmd), seq;
  }
  async ack(w, seq, ms = 4000) {
    let t = Date.now();
    while (Date.now() - t < ms) {
      let a = w.acks.get(seq);
      if (a)
        return a;
      await new Promise((r) => setTimeout(r, 100));
    }
    return;
  }
  sync(w, body) {
    if (w.seen = Date.now(), body.state)
      w.state = body.state;
    if (body.errors && (body.version === void 0 || body.version === w.version))
      w.errors = body.errors;
    for (let a of body.acks ?? [])
      w.acks.set(a.seq, a);
    let ids = [];
    for (let e of body.events ?? []) {
      let ev = { ...e, id: `e${this.nextEvent++}`, widget: w.id };
      this.events.push(ev), ids.push(ev.id), this.emit("event", ev);
    }
    if (this.events.length > 2000)
      this.events.splice(0, this.events.length - 2000);
    return ids;
  }
  decide(eventId, allow, note) {
    let ev = this.events.find((e) => e.id === eventId);
    if (!ev || ev.kind !== "before")
      return;
    return ev.allow = allow, ev.note = note, this.emit("decision", ev), ev;
  }
  pending(widget) {
    return this.events.filter((e) => e.kind === "before" && e.allow === void 0 && (!widget || e.widget === widget));
  }
  async after(opts) {
    let from = () => {
      let i = opts.since ? this.events.findIndex((e) => e.id === opts.since) : -1;
      return this.events.slice(i + 1).filter((e) => !opts.widget || e.widget === opts.widget);
    }, out = from();
    if (out.length || !opts.wait)
      return out;
    let key = opts.widget ?? "*";
    return this.waiters.set(key, (this.waiters.get(key) ?? 0) + 1), await new Promise((resolve) => {
      let done = () => {
        clearTimeout(timer), this.off("event", on), resolve();
      }, on = (ev) => {
        if (!opts.widget || ev.widget === opts.widget)
          done();
      }, timer = setTimeout(done, opts.wait);
      this.on("event", on);
    }), this.waiters.set(key, (this.waiters.get(key) ?? 1) - 1), out = from(), out;
  }
  listening(w) {
    return (this.waiters.get(w.id) ?? 0) + (this.waiters.get("*") ?? 0) > 0;
  }
  open(w) {
    return Date.now() - w.seen < 6000;
  }
}

// server/mcp/preview.ts
import { createServer } from "node:http";
import { readFileSync, existsSync as existsSync2, watch } from "node:fs";
import { spawn } from "node:child_process";

// server/mcp/assets.ts
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
var here = dirname(fileURLToPath(import.meta.url)), roots = [here, join(here, "../../mcp/dist"), join(here, "../mcp/dist"), join(here, "../../docs"), join(here, "../docs"), join(here, "../../skills/jot")];
function assetPath(name) {
  for (let r of roots) {
    let p = join(r, name);
    if (existsSync(p))
      return p;
  }
  return;
}

// server/mcp/preview.ts
var json = (res, code, body) => {
  res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }), res.end(JSON.stringify(body));
}, readBody = (req) => new Promise((resolve) => {
  let s = "";
  req.on("data", (c) => s += c), req.on("end", () => {
    try {
      resolve(s ? JSON.parse(s) : {});
    } catch {
      resolve({});
    }
  });
}), snapshot = (w) => ({ id: w.id, title: w.title, source: w.source, data: w.data, state: w.state, version: w.version, file: w.file, cursor: w.commands.at(-1)?.seq ?? 0 });
async function startPreview(store, opts = {}) {
  let host = opts.host ?? "127.0.0.1", page = () => {
    let p = assetPath("preview.html");
    return p && existsSync2(p) ? readFileSync(p, "utf8") : "<!doctype html><p>preview page not built: run npm run build:mcp</p>";
  }, server = createServer(async (req, res) => {
    let url = new URL(req.url ?? "/", `http://${host}`), m = url.pathname.match(/^\/api\/w\/([\w-]+)(\/[a-z]+)?$/);
    if (url.pathname === "/" || url.pathname === "/index.html") {
      let ws = [...store.widgets.values()];
      if (ws.length === 1)
        return res.writeHead(302, { location: `/w/${ws[0].id}` }), res.end();
      return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }), res.end(`<!doctype html><meta name=viewport content="width=device-width"><meta name=color-scheme content="light dark"><title>Jot</title><body style="font:15px system-ui;margin:32px"><h3>Jot widgets</h3>${ws.length ? ws.map((w) => `<p><a href="/w/${w.id}">${w.id}</a> ${esc2(w.title ?? "")}</p>`).join("") : "<p>nothing drawn yet</p>"}`);
    }
    if (url.pathname.startsWith("/w/"))
      return res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }), res.end(page());
    if (!m)
      return json(res, 404, { error: "not found" });
    let w = store.get(m[1]);
    if (!w)
      return json(res, 404, { error: `no widget ${m[1]}` });
    let sub = m[2] ?? "";
    if (sub === "" && req.method === "GET")
      return json(res, 200, snapshot(w));
    if (sub === "/sync" && req.method === "POST")
      return json(res, 200, { ids: store.sync(w, await readBody(req)) });
    if (sub === "/stream") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
      let send = (type, data) => res.write(`event: ${type}
data: ${JSON.stringify(data)}

`);
      send("hello", snapshot(w));
      let onCmd = (cw, seq, cmd) => cw.id === w.id && send("command", { seq, cmd }), onDecision = (ev) => ev.widget === w.id && send("decision", { event: ev.id, allow: ev.allow, note: ev.note }), ping = setInterval(() => {
        w.seen = Date.now(), res.write(`: ping

`);
      }, 3000);
      w.seen = Date.now(), store.on("command", onCmd), store.on("decision", onDecision), req.on("close", () => {
        clearInterval(ping), store.off("command", onCmd), store.off("decision", onDecision);
      });
      return;
    }
    json(res, 404, { error: "not found" });
  }), port = opts.port ?? Number(process.env.JOT_PORT ?? 4797);
  for (let tries = 0;; tries++) {
    if (await new Promise((resolve) => {
      server.once("error", () => resolve(!1)), server.listen(port, host, () => resolve(!0));
    }))
      break;
    if (tries > 20)
      throw Error("no free port for the preview");
    port++;
  }
  let url = `http://${host === "0.0.0.0" ? "127.0.0.1" : host}:${port}`;
  return { url, port, link: (id) => `${url}/w/${id}`, close: () => server.close() };
}
function follow(store, w) {
  if (!w.file)
    return () => {};
  let last = w.source, timer, watcher = watch(w.file, () => {
    clearTimeout(timer), timer = setTimeout(() => {
      try {
        let s = readFileSync(w.file, "utf8");
        if (s !== last)
          last = s, store.command(w, { t: "source", source: s });
      } catch {}
    }, 60);
  });
  return () => watcher.close();
}
function openBrowser(url) {
  let cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open", args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: !0 }).unref();
  } catch {}
}
var esc2 = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// server/mcp/summary.ts
var LAYOUT = /* @__PURE__ */ new Set(["row", "col", "grid", "stack", "wrap", "section", "spacer", "divider", "item", "text", "data", "def", "slot"]);
function summarize(c, title) {
  let types = /* @__PURE__ */ new Map, actions = [], blocks = [], behaviors = /* @__PURE__ */ new Set, walk = (ns) => {
    for (let n of ns) {
      if (n.escape)
        blocks.push(`${n.escape.lang} (line ${n.line})`);
      else if (!LAYOUT.has(n.type))
        types.set(n.type, (types.get(n.type) ?? 0) + 1);
      for (let e of n.events)
        actions.push(`${e.kind === "before" ? "?" : "!"}${e.action}`);
      for (let t of n.traits)
        behaviors.add(t.split(":")[0]);
      walk(n.children);
    }
  };
  walk(c.ir.nodes);
  let name = title ?? firstText(c.ir.nodes), plural = (t) => /(s|x|ch|sh)$/.test(t) ? `${t}es` : `${t}s`, parts = [...types].map(([t, k]) => k > 1 ? `${k} ${plural(t)}` : t), lines = [`${name ? `"${name}": ` : ""}${parts.join(", ") || "empty"}`];
  if (behaviors.size)
    lines.push(`behaviors: ${[...behaviors].map((b) => `+${b}`).join(" ")}`);
  let state = Object.keys(c.ir.state);
  if (state.length)
    lines.push(`state: ${state.map((s) => `#${s}`).join(" ")}`);
  if (actions.length)
    lines.push(`actions: ${[...new Set(actions)].join(" ")}${actions.some((a) => a.startsWith("?")) ? " (? waits for your approve)" : ""}`);
  if (blocks.length)
    lines.push(`blocks: ${blocks.join(", ")}`);
  let warns = c.report.diagnostics.filter((d) => d.level === "warn");
  if (warns.length)
    lines.push(`warnings: ${warns.slice(0, 6).map((d) => `line ${d.line}: ${d.message}`).join("; ")}${warns.length > 6 ? ` (+${warns.length - 6} more)` : ""}`);
  let native = c.report.platforms.filter((p) => p.support !== "native");
  if (native.length) {
    let by = (pf) => native.filter((p) => p.platform === pf).length, say = [by("gpui") && `${by("gpui")} on Mac (gpui)`, by("swiftui") && `${by("swiftui")} on iPhone (SwiftUI)`].filter(Boolean);
    if (say.length)
      lines.push(`native: parts that degrade: ${say.join(", ")}`);
  }
  return lines.join(`
`);
}
function firstText(ns) {
  for (let n of ns) {
    if (n.text?.k === "str")
      return n.text.v;
    let t = firstText(n.children);
    if (t)
      return t;
  }
  return;
}

// server/mcp/server.ts
var VIEW_URI = "ui://jot/view.html", MIME = "text/html;profile=mcp-app", VERSION = "0.1.0", dataShape = record(string2(), array(any())).optional().describe("Collections for @name lists: { tasks: [{ title, done }] }");
function createJotServer(opts = {}) {
  let store = opts.store ?? new Store, preview, getPreview = () => preview ??= (opts.preview ?? (() => startPreview(store)))(), unfollow = /* @__PURE__ */ new Map, opened = /* @__PURE__ */ new Set, server = new McpServer({ name: "jot", version: VERSION, title: "Jot" }, { instructions: INSTRUCTIONS }), uiHost = () => !!server.server.getClientCapabilities()?.extensions?.["io.modelcontextprotocol/ui"], text = (s, structured) => ({ content: [{ type: "text", text: s }], ...structured ? { structuredContent: structured } : {} }), fail = (s) => ({ content: [{ type: "text", text: s }], isError: !0 }), need = (id) => {
    let w = store.get(id);
    if (!w)
      throw Error(id ? `no widget ${id}` : "nothing drawn yet");
    return w;
  }, evLine = (e) => `${e.id} ${e.widget} ${e.kind === "before" ? "?" : "!"}${e.action} on ${e.type}${e.node ? ` ${e.node}` : ""}${e.value !== void 0 ? ` value=${JSON.stringify(e.value)}` : ""}${e.item !== void 0 ? ` item=${JSON.stringify(e.item)}` : ""}${e.kind === "before" ? e.allow === void 0 ? " (waiting for approve)" : e.allow ? " (allowed)" : " (refused)" : ""}`;
  async function draw(w, open) {
    let c = compile(w.source, { data: w.data }), p = await getPreview().catch(() => {
      return;
    }), link = p?.link(w.id), inline = uiHost();
    if (p && link && (open ?? (!inline && !opened.has(w.id))) && process.env.JOT_OPEN !== "0")
      opened.add(w.id), openBrowser(link);
    let lines = [`drew ${w.id} (v${w.version}). ${summarize(c, w.title)}`];
    if (link)
      lines.push(`${inline ? "also live at" : "live preview"}: ${link}`);
    return lines.push("what people do on it comes back from `events`; fix or change it with `update`."), text(lines.join(`
`), { ...snapshot(w), link, errors: c.report.diagnostics.filter((d) => d.level === "warn") });
  }
  let viewMeta = { ui: { resourceUri: VIEW_URI }, "ui/resourceUri": VIEW_URI };
  server.registerTool("render", {
    title: "Draw a Jot widget",
    description: "Draw UI from Jot source (call `spec` first if you don't know Jot). It draws inline where the host supports MCP Apps and in a live local preview (link in the result). Returns the widget id. Give `file` instead of `source` to draw a .jot file and redraw on every save.",
    inputSchema: {
      source: string2().optional().describe("Jot source"),
      file: string2().optional().describe("Path to a .jot file to draw and follow"),
      data: dataShape,
      title: string2().optional(),
      open: boolean2().optional().describe("Open the local preview in a browser (default: only where the host can't draw inline, once per widget)")
    },
    _meta: viewMeta
  }, async ({ source, file, data, title, open }) => {
    if (!source && !file)
      return fail("give `source` (Jot) or `file` (a .jot path)");
    let src = source ?? "";
    if (file)
      try {
        src = readFileSync2(file, "utf8");
      } catch (e) {
        return fail(`can't read ${file}: ${e.message}`);
      }
    let w = store.create(src, { title, data, file });
    if (file)
      unfollow.set(w.id, follow(store, w));
    return draw(w, open);
  }), server.registerTool("update", {
    title: "Change a drawn widget",
    description: "Redraw a widget with new Jot source (state people set is kept), and/or set state values (`state: { wifi: true }`). Fix failed blocks here.",
    inputSchema: { id: string2().optional().describe("Widget id (default: the latest)"), source: string2().optional(), data: dataShape, state: record(string2(), any()).optional() },
    _meta: viewMeta
  }, async ({ id, source, data, state }) => {
    let w = need(id);
    if (source !== void 0 || data)
      store.command(w, { t: "source", source: source ?? w.source, data });
    if (state)
      store.command(w, { t: "state", values: state });
    return draw(w, !1);
  }), server.registerTool("events", {
    title: "What people did",
    description: "Actions people took on widgets (!actions and ?actions waiting for approve), oldest first. `since` is the last event id you saw; `wait` holds up to that many seconds for the next one; while you wait, the widget doesn't also post the event into the chat.",
    inputSchema: { id: string2().optional(), since: string2().optional(), wait: number2().min(0).max(300).optional() },
    annotations: { readOnlyHint: !0 }
  }, async ({ id, since, wait }) => {
    let evs = await store.after({ widget: id, since, wait: wait ? wait * 1000 : 0 });
    if (!evs.length)
      return text(wait ? `nothing in ${wait}s` : "nothing yet", { events: [] });
    return text(evs.map(evLine).join(`
`), { events: evs });
  }), server.registerTool("approve", {
    title: "Answer a ?action",
    description: "Let a ?action through (allow: true) or stop it (allow: false). The widget waits until you answer.",
    inputSchema: { event: string2().describe("Event id, like e3"), allow: boolean2(), note: string2().optional() }
  }, async ({ event, allow, note }) => {
    let ev = store.decide(event, allow, note);
    if (!ev)
      return fail(`no ?action ${event} (see \`events\`)`);
    return text(`${allow ? "allowed" : "refused"} ${ev.id} ?${ev.action}`);
  }), server.registerTool("state", {
    title: "Read a widget",
    description: "A widget's current state (every #id's value), failed blocks, pending ?actions, and whether a view of it is open.",
    inputSchema: { id: string2().optional() },
    annotations: { readOnlyHint: !0 }
  }, async ({ id }) => {
    let w = need(id), pend = store.pending(w.id), errs = w.errors === void 0 ? "not reported yet" : w.errors.length ? w.errors.map((e) => `${e.block} at line ${e.nodeLine}${e.line ? `:${e.line}` : ""}: ${e.message}`).join("; ") : "none";
    return text([`${w.id} v${w.version}, ${store.open(w) ? "open in a view" : "no view open"}`, `state: ${JSON.stringify(w.state)}`, `failed blocks: ${errs}`, `waiting: ${pend.length ? pend.map(evLine).join("; ") : "nothing"}`].join(`
`), { ...snapshot(w), errors: w.errors ?? null, pending: pend, open: store.open(w) });
  }), server.registerTool("interact", {
    title: "Do what a person would",
    description: "Press a control (`press`, target = its #id) or set a field's value (`set`), in the open view, exactly as a click or a keystroke would (it fires the same actions).",
    inputSchema: { id: string2().optional(), action: _enum(["press", "set"]), target: string2().describe("The control's #id"), value: any().optional() }
  }, async ({ id, action, target, value }) => {
    let w = need(id), t = target.replace(/^#/, ""), seq = store.command(w, action === "press" ? { t: "press", target: t } : { t: "set", target: t, value }), a = await store.ack(w, seq, store.open(w) ? 4000 : 300);
    if (!a)
      return text(action === "set" ? `set #${t} (no view open; it applies when one opens)` : `queued: no view of ${w.id} is open to press #${t} in`);
    return a.ok ? text(`${action === "press" ? "pressed" : "set"} #${t}`) : fail(a.message ?? "failed");
  }), server.registerTool("compile", {
    title: "Compile Jot",
    description: "Compile Jot without drawing it: the IR as A2UI v1.0 messages (a superset of A2UI's basic catalog), warnings, and how each part carries over to native Mac (gpui) and iPhone (SwiftUI).",
    inputSchema: { source: string2(), data: dataShape },
    annotations: { readOnlyHint: !0 }
  }, async ({ source, data }) => {
    let c = compile(source, { data }), a2ui = toA2UI(c.ir);
    return text(`${summarize(c)}

${JSON.stringify(a2ui)}`, { a2ui, report: c.report });
  }), server.registerTool("spec", {
    title: "How to write Jot",
    description: "The Jot language on one page, plus every component and behavior. Read it before writing Jot.",
    inputSchema: {},
    annotations: { readOnlyHint: !0 }
  }, async () => text(specText())), server.registerTool("preview", {
    title: "Open the local preview",
    description: "The live local page for a widget (redraws as it changes; clicks there come back from `events`). Opens it in the browser unless open is false.",
    inputSchema: { id: string2().optional(), open: boolean2().optional() }
  }, async ({ id, open }) => {
    let w = need(id), link = (await getPreview()).link(w.id);
    if (open !== !1)
      openBrowser(link);
    return text(link, { link });
  });
  let appOnly = { ui: { visibility: ["app"] } };
  return server.registerTool("view_sync", {
    title: "View sync",
    description: "Used by the Jot view itself: report what happened, get what the agent asked for.",
    inputSchema: {
      id: string2(),
      cursor: number2().optional(),
      version: number2().optional(),
      state: record(string2(), any()).optional(),
      errors: array(any()).optional(),
      events: array(any()).optional(),
      acks: array(any()).optional()
    },
    _meta: appOnly
  }, async ({ id, cursor, ...body }) => {
    let w = store.get(id);
    if (!w)
      return fail(`no widget ${id}`);
    let listening = store.listening(w), ids = store.sync(w, body), commands = w.commands.filter((c) => c.seq > (cursor ?? 0)), decisions = store.events.filter((e) => e.widget === w.id && e.kind === "before" && e.allow !== void 0).map((e) => ({ event: e.id, allow: e.allow, note: e.note }));
    return text("ok", { ids, commands, decisions, listening, cursor: w.commands.at(-1)?.seq ?? cursor ?? 0 });
  }), server.registerTool("view_get", {
    title: "View load",
    description: "Used by the Jot view itself: a widget's source and state (the latest one without an id).",
    inputSchema: { id: string2().optional() },
    _meta: appOnly
  }, async ({ id }) => {
    let w = store.get(id);
    if (!w)
      return fail("nothing drawn yet");
    return text("ok", snapshot(w));
  }), server.registerResource("jot-view", VIEW_URI, { title: "Jot widget", description: "Draws a Jot widget inline", mimeType: MIME }, async () => {
    let p = assetPath("view.html"), html = p ? readFileSync2(p, "utf8") : "<p>Jot view not built</p>";
    return {
      contents: [
        {
          uri: VIEW_URI,
          mimeType: MIME,
          text: html,
          _meta: { ui: { prefersBorder: !1, csp: { resourceDomains: ["https:"] } } }
        }
      ]
    };
  }), { server, store, getPreview, close: () => unfollow.forEach((u) => u()) };
}
var INSTRUCTIONS = "Jot draws UI from a terse markup. Call `spec` once to learn it, then `render` with Jot source.\n!action means the widget tells you after a person acts; ?action waits for your `approve`. Read them with `events`.\nWhen a block (css/js/wgsl/vega-lite) fails you get its error; fix only that block with `update`.";
function specText() {
  let read = (n) => {
    let p = assetPath(n);
    return p ? readFileSync2(p, "utf8") : "";
  }, comps = Object.entries(COMPONENTS).map(([k, d]) => `${k}${d.doc ? `: ${d.doc}` : ""}`).join(`
`), traits = Object.entries(TRAITS).map(([k, d]) => `+${k}${d.doc ? `: ${d.doc}` : ""}`).join(`
`);
  return `${read("SPEC.md")}

## Components
${comps}

## Behaviors
${traits}`;
}
async function runStdio() {
  let { server } = createJotServer();
  await server.connect(new StdioServerTransport);
}
async function runHttp(port, host = "127.0.0.1") {
  let { createServer } = await import("node:http"), { randomUUID } = await import("node:crypto");
  await Promise.resolve().then(() => init_streamableHttp());
  let store = new Store, preview, shared = () => preview ??= startPreview(store), sessions = /* @__PURE__ */ new Map, http = createServer(async (req, res) => {
    if (res.setHeader("access-control-allow-origin", "*"), res.setHeader("access-control-allow-headers", "*"), res.setHeader("access-control-expose-headers", "mcp-session-id"), res.setHeader("access-control-allow-methods", "GET, POST, DELETE, OPTIONS"), req.method === "OPTIONS")
      return res.writeHead(204).end();
    if (!req.url?.startsWith("/mcp"))
      return res.writeHead(404).end();
    let sid = req.headers["mcp-session-id"], t = sid ? sessions.get(sid) : void 0;
    if (!t) {
      if (sid)
        return res.writeHead(404).end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32001, message: "session not found" }, id: null }));
      let transport = new StreamableHTTPServerTransport({ sessionIdGenerator: () => randomUUID(), onsessioninitialized: (id) => void sessions.set(id, transport) });
      transport.onclose = () => transport.sessionId && sessions.delete(transport.sessionId);
      let { server } = createJotServer({ store, preview: shared });
      await server.connect(transport), t = transport;
    }
    await t.handleRequest(req, res);
  });
  await new Promise((r) => http.listen(port, host, r)), console.error(`jot-mcp on http://${host}:${port}/mcp`);
}

// server/cli.ts
var HELP = `jot: you jot, it renders

  jot mcp                      the MCP server (stdio): render, update, events, approve, state, interact, compile, spec, preview
      --http <port>            serve it over Streamable HTTP at /mcp instead
  jot serve <file.jot>         live preview that redraws on every save; prints actions, answers ?actions with y/n
      --port <n>  --no-open
  jot compile <file.jot>       A2UI v1.0 messages (JSON) on stdout; --report for the compile report
`, args = process.argv.slice(2), invoked = basename(process.argv[1] ?? ""), cmd = invoked.startsWith("jot-mcp") ? "mcp" : args.shift() ?? "help", flag = (n) => args.includes(n), opt = (n) => {
  let i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : void 0;
}, positional = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && (args[i - 1] === "--port" || args[i - 1] === "--http")));
if (cmd === "mcp")
  if (flag("--http"))
    await runHttp(Number(opt("--http") ?? 3001));
  else
    await runStdio();
else if (cmd === "serve") {
  let file = positional[0];
  if (!file)
    console.error("jot serve <file.jot>"), process.exit(2);
  let path = resolve(file), store = new Store, w = store.create(readFileSync3(path, "utf8"), { file: path, id: "file", title: basename(path) });
  follow(store, w);
  let link = (await startPreview(store, { port: opt("--port") ? Number(opt("--port")) : void 0 })).link(w.id);
  if (console.log(`jot: ${basename(path)} live at ${link}
${summarize(compile(w.source, { data: w.data }))}`), !flag("--no-open"))
    openBrowser(link);
  store.on("command", (_w, _s, c) => c.t === "source" && console.log(`jot: redrew (v${w.version})`)), store.on("event", (e) => {
    let v = e.value !== void 0 ? ` value=${JSON.stringify(e.value)}` : "", it = e.item !== void 0 ? ` item=${JSON.stringify(e.item)}` : "";
    if (console.log(JSON.stringify({ id: e.id, action: `${e.kind === "before" ? "?" : "!"}${e.action}`, type: e.type, node: e.node, value: e.value, item: e.item, state: e.state })), e.kind === "before")
      console.log(`jot: ?${e.action} on ${e.type}${v}${it} is waiting: y to allow, n to refuse`);
  }), createInterface({ input: process.stdin }).on("line", (l) => {
    let m = l.trim().match(/^(y|n|yes|no)\s*(e\d+)?$/i);
    if (!m)
      return;
    let ev = m[2] ? store.events.find((e) => e.id === m[2]) : store.pending()[0];
    if (!ev)
      return console.log("jot: nothing is waiting");
    store.decide(ev.id, m[1].toLowerCase().startsWith("y")), console.log(`jot: ${ev.allow ? "allowed" : "refused"} ?${ev.action}`);
  });
} else if (cmd === "compile") {
  let file = positional[0], src = file ? readFileSync3(resolve(file), "utf8") : readFileSync3(0, "utf8"), c = compile(src);
  console.log(JSON.stringify(flag("--report") ? c.report : toA2UI(c.ir), null, 2));
} else
  console.log(HELP);
