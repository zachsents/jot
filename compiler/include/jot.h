/* The Jot compiler's C ABI (compiler/src/ffi.rs). Everything crosses as UTF-8 JSON.
 *
 * A result is a buffer of [uint32 little-endian length][that many bytes of JSON]; give it back with
 * jot_free(result, 4 + length). A result that couldn't be made is {"error": "..."}.
 */
#ifndef JOT_H
#define JOT_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* A buffer to write input into, and how to give any buffer back. */
uint8_t *jot_alloc(size_t len);
void jot_free(uint8_t *ptr, size_t len);

/* Compile Jot source. opts: {"final": bool, "data": {"rows": [...]}} (or null/empty for defaults).
 * The result: {"ir": ..., "report": ...}. */
uint8_t *jot_compile(const uint8_t *src, size_t src_len, const uint8_t *opts, size_t opts_len);

/* The IR (JSON) as an agent would write it. */
uint8_t *jot_to_wire(const uint8_t *ir, size_t ir_len);

/* The IR (JSON) as one A2UI surface, or as A2UI messages. opts: {"surfaceId": "jot"}. */
uint8_t *jot_to_surface(const uint8_t *ir, size_t ir_len, const uint8_t *opts, size_t opts_len);
uint8_t *jot_to_a2ui(const uint8_t *ir, size_t ir_len, const uint8_t *opts, size_t opts_len);

/* The compiler's version, as a JSON string. */
uint8_t *jot_version(void);

/* The JSON in a result, and its length. */
static inline size_t jot_result_len(const uint8_t *r) {
  return (size_t)r[0] | ((size_t)r[1] << 8) | ((size_t)r[2] << 16) | ((size_t)r[3] << 24);
}
static inline const char *jot_result_json(const uint8_t *r) { return (const char *)(r + 4); }

#ifdef __cplusplus
}
#endif

#endif
