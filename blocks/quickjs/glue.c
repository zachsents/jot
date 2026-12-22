// QuickJS as a sandbox for Jot's js blocks: what the host calls (exports), and the only things a script
// can reach (imports, all from the module "jot"). There is no WASI under it: the C library's few calls to
// an operating system are answered here (the clock and the time zone come from the host, the rest fail).
//
// One instance runs one block. The host puts strings in with `take`, and gets them back by the imports.
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <sys/time.h>
#include <time.h>
#include "quickjs.h"

#define IMPORT(name) __attribute__((import_module("jot"), import_name(name)))
#define EXPORT(name) __attribute__((export_name(name)))

// ---- what the host gives

// a widget value: its id, and the value as JSON (empty: undefined)
IMPORT("set") void host_set(const char *id, size_t idn, const char *v, size_t vn);
// console.log: a JSON list of strings
IMPORT("log") void host_log(const char *s, size_t n);
// an error a script made
IMPORT("error") void host_error(const char *name, size_t nn, const char *msg, size_t mn, const char *stack, size_t sn);
IMPORT("timer") void host_timer(int id, double ms, int repeat);
// a canvas's draw commands as JSON, or what an entry point answers
IMPORT("draw") void host_draw(const char *s, size_t n);
// what's wrong with a gradient or a path, written to `to` (at most `cap` bytes); its length, 0 when it's fine
IMPORT("check") size_t host_check(const char *kind, size_t kn, const char *v, size_t vn, char *to, size_t cap);
// ms since 1970, and the minutes local time is behind UTC then (as Date's getTimezoneOffset)
IMPORT("now") double host_now(void);
IMPORT("zone") int host_zone(double ms);
// whether this call has had its time
IMPORT("stop") int host_stop(void);

// ---- the C library's operating system

int gettimeofday(struct timeval *restrict tv, void *restrict tz) {
  (void)tz;
  double ms = host_now();
  int64_t t = (int64_t)ms;
  tv->tv_sec = t / 1000;
  tv->tv_usec = (t % 1000) * 1000;
  return 0;
}

struct tm *localtime_r(const time_t *restrict t, struct tm *restrict tm) {
  memset(tm, 0, sizeof *tm);
  tm->tm_gmtoff = -60L * host_zone((double)*t * 1000);
  return tm;
}

// What's left of WASI in the C library, reached only by stdio (QuickJS's debug dumps, never called), exit
// and the C stack's guard: defined here, so none of it is an import.
#define WASI(name) __imported_wasi_snapshot_preview1_##name
int WASI(fd_write)(int fd, int iov, int n, int out) { (void)fd, (void)iov, (void)n, (void)out; return 8; }
int WASI(fd_seek)(int fd, int64_t at, int whence, int out) { (void)fd, (void)at, (void)whence, (void)out; return 8; }
int WASI(fd_close)(int fd) { (void)fd; return 8; }
int WASI(fd_fdstat_get)(int fd, int out) { (void)fd, (void)out; return 8; }
int WASI(random_get)(int p, int n) { memset((void *)p, 0, n); return 0; } // a stack guard's
_Noreturn void WASI(proc_exit)(int code) { (void)code; __builtin_trap(); }
void abort(void) { __builtin_trap(); }

// ---- the script's side

static JSRuntime *rt;
static JSContext *ctx;

enum { STATE, START, EVENT, FIRE, FLUSH, RESIZE, FRAME, POINTER, WANTS, ENTRIES };
static const char *const names[ENTRIES] = {"state", "start", "event", "fire", "flush", "resize", "frame", "pointer", "wants"};
static JSValue entry[ENTRIES];

typedef struct { const char *s; size_t n; } Str;
static Str str(JSValueConst v) {
  Str r = {0, 0};
  r.s = JS_ToCStringLen(ctx, &r.n, v);
  if (!r.s) JS_FreeValue(ctx, JS_GetException(ctx));
  return r;
}
static void done(Str s) { if (s.s) JS_FreeCString(ctx, s.s); }

static JSValue js_set(JSContext *c, JSValueConst self, int argc, JSValueConst *argv) {
  (void)self, (void)argc;
  Str id = str(argv[0]), v = str(argv[1]);
  if (id.s && v.s) host_set(id.s, id.n, v.s, v.n);
  done(id), done(v);
  return JS_UNDEFINED;
}
static JSValue js_log(JSContext *c, JSValueConst self, int argc, JSValueConst *argv) {
  (void)self, (void)argc;
  Str s = str(argv[0]);
  if (s.s) host_log(s.s, s.n);
  done(s);
  return JS_UNDEFINED;
}
static JSValue js_error(JSContext *c, JSValueConst self, int argc, JSValueConst *argv) {
  (void)self, (void)argc;
  Str n = str(argv[0]), m = str(argv[1]), k = str(argv[2]);
  host_error(n.s, n.n, m.s, m.n, k.s, k.n);
  done(n), done(m), done(k);
  return JS_UNDEFINED;
}
static JSValue js_timer(JSContext *c, JSValueConst self, int argc, JSValueConst *argv) {
  (void)self, (void)argc;
  int id;
  double ms;
  if (JS_ToInt32(c, &id, argv[0]) || JS_ToFloat64(c, &ms, argv[1])) return JS_EXCEPTION;
  host_timer(id, ms, JS_ToBool(c, argv[2]));
  return JS_UNDEFINED;
}
static JSValue js_check(JSContext *c, JSValueConst self, int argc, JSValueConst *argv) {
  (void)self, (void)argc;
  static char said[1024];
  Str k = str(argv[0]), v = str(argv[1]);
  size_t n = k.s && v.s ? host_check(k.s, k.n, v.s, v.n, said, sizeof said) : 0;
  done(k), done(v);
  return JS_NewStringLen(c, said, n);
}

static int interrupted(JSRuntime *r, void *opaque) { (void)r, (void)opaque; return host_stop(); }

// the exception in hand, to the host
static void report(void) {
  JSValue e = JS_GetException(ctx);
  Str n = {0, 0}, m = {0, 0}, k = {0, 0};
  if (JS_IsObject(e)) {
    JSValue v = JS_GetPropertyStr(ctx, e, "name");
    if (JS_IsString(v)) n = str(v);
    JS_FreeValue(ctx, v);
    v = JS_GetPropertyStr(ctx, e, "message");
    m = JS_IsUndefined(v) ? str(e) : str(v);
    JS_FreeValue(ctx, v);
    v = JS_GetPropertyStr(ctx, e, "stack");
    if (JS_IsString(v)) k = str(v);
    JS_FreeValue(ctx, v);
  } else m = str(e);
  host_error(n.s, n.n, m.s, m.n, k.s, k.n);
  done(n), done(m), done(k);
  JS_FreeValue(ctx, e);
}

// promise callbacks the call queued
static int jobs(void) {
  JSContext *c;
  for (;;) {
    int r = JS_ExecutePendingJob(rt, &c);
    if (r == 0) return 0;
    if (r < 0) { report(); return -1; }
  }
}

EXPORT("take") void *take(size_t n) { return malloc(n); }
EXPORT("drop") void drop(void *p) { free(p); }

// Makes the engine, and the block's API by running the prelude (ended by a 0, as every script is).
EXPORT("open") int open_(const char *prelude, size_t n, size_t memory, size_t stack) {
  rt = JS_NewRuntime();
  if (!rt) return -1;
  JS_SetMemoryLimit(rt, memory);
  JS_SetMaxStackSize(rt, stack);
  JS_SetInterruptHandler(rt, interrupted, 0);
  ctx = JS_NewContext(rt);
  if (!ctx) return -1;
  JSValue g = JS_GetGlobalObject(ctx), host = JS_NewObject(ctx);
  JS_SetPropertyStr(ctx, host, "set", JS_NewCFunction(ctx, js_set, "set", 2));
  JS_SetPropertyStr(ctx, host, "log", JS_NewCFunction(ctx, js_log, "log", 1));
  JS_SetPropertyStr(ctx, host, "error", JS_NewCFunction(ctx, js_error, "error", 3));
  JS_SetPropertyStr(ctx, host, "timer", JS_NewCFunction(ctx, js_timer, "timer", 3));
  JS_SetPropertyStr(ctx, host, "check", JS_NewCFunction(ctx, js_check, "check", 2));
  JS_SetPropertyStr(ctx, g, "__host", host);
  JS_FreeValue(ctx, g);
  JSValue api = JS_Eval(ctx, prelude, n, "prelude.js", JS_EVAL_TYPE_GLOBAL);
  if (JS_IsException(api)) { report(); return -1; }
  for (int i = 0; i < ENTRIES; i++) entry[i] = JS_GetPropertyStr(ctx, api, names[i]);
  JS_FreeValue(ctx, api);
  return 0;
}

// Runs the block's script. Its lines are the fence's.
EXPORT("run") int run(const char *src, size_t n) {
  JSValue r = JS_Eval(ctx, src, n, "block.js", JS_EVAL_TYPE_GLOBAL);
  if (JS_IsException(r)) { report(); return -1; }
  JS_FreeValue(ctx, r);
  return jobs();
}

static int call(int fn, int argc, JSValue *argv) {
  if (!JS_IsFunction(ctx, entry[fn])) return 0;
  JSValue r = JS_Call(ctx, entry[fn], JS_UNDEFINED, argc, argv);
  for (int i = 0; i < argc; i++) JS_FreeValue(ctx, argv[i]);
  int bad = JS_IsException(r);
  if (bad) report();
  else if (JS_IsString(r)) {
    Str s = str(r);
    if (s.n) host_draw(s.s, s.n);
    done(s);
  }
  JS_FreeValue(ctx, r);
  return jobs() || bad ? -1 : 0;
}

// Calls an entry point with up to two strings (a null one is left off), or up to two numbers.
EXPORT("say") int say(int fn, const char *a, size_t an, const char *b, size_t bn) {
  JSValue v[2];
  int c = 0;
  if (a) v[c++] = JS_NewStringLen(ctx, a, an);
  if (b) v[c++] = JS_NewStringLen(ctx, b, bn);
  return call(fn, c, v);
}
EXPORT("tell") int tell(int fn, int argc, double x, double y) {
  JSValue v[2] = {JS_NewFloat64(ctx, x), JS_NewFloat64(ctx, y)};
  return call(fn, argc, v);
}
