// Builds an alpine massif: ridged noise, water erosion, then a panorama render
// with sun, cast shadows and a rock mask. Output is raw float planes that
// ink.py turns into the game's texture.
//   gcc -O3 -march=native -fopenmp massif.c -lm -o massif && ./massif out seed
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define N 2048
static float *H, *S; // height and smoothed height, metres
static const float CELL = 6.0f; // metres per cell

static unsigned perm[512];
static void seedNoise(unsigned s) {
  unsigned p[256];
  for (int i = 0; i < 256; i++) p[i] = i;
  for (int i = 255; i > 0; i--) { s = s * 1664525u + 1013904223u; int j = (s >> 8) % (i + 1); unsigned t = p[i]; p[i] = p[j]; p[j] = t; }
  for (int i = 0; i < 512; i++) perm[i] = p[i & 255];
}
static inline float fade(float t) { return t * t * t * (t * (t * 6 - 15) + 10); }
static inline float gradv(unsigned h, float x, float y) {
  float a = (h & 31) * 0.19634954f;
  return cosf(a) * x + sinf(a) * y;
}
static float noise(float x, float y) {
  int xi = (int)floorf(x), yi = (int)floorf(y);
  float fx = x - xi, fy = y - yi;
  xi &= 255; yi &= 255;
  float u = fade(fx), v = fade(fy);
  float a = gradv(perm[perm[xi] + yi], fx, fy), b = gradv(perm[perm[xi + 1] + yi], fx - 1, fy);
  float c = gradv(perm[perm[xi] + yi + 1], fx, fy - 1), d = gradv(perm[perm[xi + 1] + yi + 1], fx - 1, fy - 1);
  return 1.5f * (a + u * (b - a) + v * (c + u * (d - c) - a - u * (b - a)));
}
static float fbm(float x, float y, int o) { float s = 0, a = 0.5f; for (int i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03f + 17.1f; y = y * 2.03f - 9.7f; a *= 0.5f; } return s; }
static float ridged(float x, float y, int o) {
  float s = 0, a = 0.5f, w = 1;
  for (int i = 0; i < o; i++) {
    float n = 1 - fabsf(noise(x, y)); n *= n; n *= w; w = n * 1.9f; if (w > 1) w = 1; if (w < 0) w = 0;
    s += n * a; a *= 0.5f; x = x * 2.07f + 31.7f; y = y * 2.07f + 11.3f;
  }
  return s;
}
static inline float gauss(float d, float w) { return expf(-(d * d) / (w * w)); }

typedef struct { float x, y, h, r; int k; float ph, cut; } Peak; // km, metres, km, ridges
static Peak peaks[] = {
  { 6.30f, 7.0f, 2180, 2.95f, 3, 0.55f, 0.34f },  // hero: a three-sided horn
  { 4.75f, 8.1f, 1500, 2.2f, 3, 1.9f, 0.28f },
  { 8.05f, 7.9f, 1560, 2.2f, 4, 0.9f, 0.28f },
  { 3.2f, 7.5f, 1420, 2.3f, 4, 0.2f, 0.28f },
  { 9.75f, 7.8f, 1400, 2.3f, 3, 0.5f, 0.28f },
  { 1.4f, 7.9f, 1450, 2.5f, 4, 0.7f, 0.28f },
  { 11.2f, 7.5f, 1500, 2.4f, 4, 0.4f, 0.28f },
  { 4.0f, 10.2f, 1700, 3.0f, 4, 0.6f, 0.28f }, { 9.0f, 10.3f, 1650, 3.0f, 4, 0.1f, 0.28f },
};
static inline float smax(float a, float b, float k) { float h = fminf(1, fmaxf(0, 0.5f + 0.5f * (a - b) / k)); return b + (a - b) * h + k * h * (1 - h); }

static void terrain(void) {
  #pragma omp parallel for schedule(dynamic, 16)
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    float x = i * CELL / 1000, y = j * CELL / 1000; // km, y is away from the viewer
    float wx = fbm(x * 0.8f + 3, y * 0.8f + 8, 5) * 0.5f, wy = fbm(x * 0.8f - 7, y * 0.8f + 1, 5) * 0.5f;
    float r = ridged((x + wx) * 0.85f + 5.2f, (y + wy) * 0.85f + 1.3f, 7);
    float e = 120;
    for (unsigned k = 0; k < sizeof peaks / sizeof *peaks; k++) {
      Peak p = peaks[k];
      float dx = x + wx * 0.30f - p.x, dy = y + wy * 0.30f - p.y;
      float d = sqrtf(dx * dx + dy * dy), th = atan2f(dy, dx);
      // Arêtes: the cone reaches further out along a few directions.
      float a = fabsf(sinf(0.5f * p.k * (th + p.ph + 0.25f * fbm(d * 1.6f + k * 3.1f, k * 7.7f, 3))));
      float dd = d * (1 + p.cut * (a * 1.7f - 0.6f)) / p.r;
      float c = dd < 1 ? p.h * (0.30f * powf(1 - dd, 2.6f) + 0.70f * powf(1 - dd, 1.12f)) : 0;
      e = smax(e, c, 70);
    }
    float hi = fminf(1, e / 900);
    H[j * N + i] = e * (0.88f + 0.22f * r) + 190 * hi * (r - 0.45f) + 170 * ridged(x * 1.3f + 9, y * 1.3f, 5) * fminf(1, fmaxf(0, (y - 2.2f) / 2.5f));
  }
}

// Droplet erosion after Hans Beyer.
static void erodeSome(long drops, unsigned seed) {
  const float inertia = 0.06f, capacity = 5.5f, minSlope = 0.012f, dep = 0.28f, ero = 0.34f, evap = 0.018f, grav = 5;
  unsigned s = seed;
  #define RND ((s = s * 1664525u + 1013904223u) >> 8) / 16777216.0f
  const float sc = 1.0f / CELL;
  for (long d = 0; d < drops; d++) {
    float x = RND * (N - 6) + 3, y = RND * (N - 6) + 3, dx = 0, dy = 0, v = 1, water = 1, sed = 0;
    for (int life = 0; life < 70; life++) {
      int xi = (int)x, yi = (int)y; float u = x - xi, w = y - yi; long k = (long)yi * N + xi;
      float a = H[k], b = H[k + 1], c = H[k + N], e = H[k + N + 1];
      float gx = ((b - a) * (1 - w) + (e - c) * w) * sc, gy = ((c - a) * (1 - u) + (e - b) * u) * sc;
      float h0 = (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + e * u) * w;
      dx = dx * inertia - gx * (1 - inertia); dy = dy * inertia - gy * (1 - inertia);
      float l = sqrtf(dx * dx + dy * dy); if (l < 1e-6f) break; dx /= l; dy /= l;
      x += dx; y += dy;
      if (x < 2 || y < 2 || x > N - 4 || y > N - 4) break;
      int xj = (int)x, yj = (int)y; float u2 = x - xj, w2 = y - yj; long k2 = (long)yj * N + xj;
      float h1 = (H[k2] * (1 - u2) + H[k2 + 1] * u2) * (1 - w2) + (H[k2 + N] * (1 - u2) + H[k2 + N + 1] * u2) * w2;
      float dh = (h1 - h0) * sc;
      float cap = fmaxf(-dh, minSlope) * v * water * capacity;
      if (sed > cap || dh > 0) {
        float amt = dh > 0 ? fminf(dh, sed) : (sed - cap) * dep; sed -= amt; amt *= CELL;
        H[k] += amt * (1 - u) * (1 - w); H[k + 1] += amt * u * (1 - w); H[k + N] += amt * (1 - u) * w; H[k + N + 1] += amt * u * w;
      } else {
        float amt = fminf((cap - sed) * ero, -dh);
        float tot = 0; static const float kr[3][3] = { { .5f, .8f, .5f }, { .8f, 1.2f, .8f }, { .5f, .8f, .5f } };
        for (int q = -1; q <= 1; q++) for (int p = -1; p <= 1; p++) tot += kr[q + 1][p + 1];
        for (int q = -1; q <= 1; q++) for (int p = -1; p <= 1; p++) H[k + q * N + p] -= amt * CELL * kr[q + 1][p + 1] / tot;
        sed += amt;
      }
      v = sqrtf(fmaxf(0, v * v - dh * grav)); if (v > 6) v = 6; water *= 1 - evap;
    }
  }
}

static void erode(long drops, unsigned seed) {
  #pragma omp parallel for schedule(static, 1)
  for (int k = 0; k < 16; k++) erodeSome(drops / 16, seed * 131u + k * 7919u + 1);
}

static void blur(const float *in, float *out, int r) {
  float *t = malloc(sizeof(float) * N * N);
  #pragma omp parallel for
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { float s = 0, w = 0; for (int k = -r; k <= r; k++) { int q = i + k; if (q < 0 || q >= N) continue; float g = expf(-2.0f * k * k / (float)(r * r + 1)); s += in[j * N + q] * g; w += g; } t[j * N + i] = s / w; }
  #pragma omp parallel for
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { float s = 0, w = 0; for (int k = -r; k <= r; k++) { int q = j + k; if (q < 0 || q >= N) continue; float g = expf(-2.0f * k * k / (float)(r * r + 1)); s += t[q * N + i] * g; w += g; } out[j * N + i] = s / w; }
  free(t);
}

static inline float at(const float *F, float x, float y) { // metres
  x /= CELL; y /= CELL;
  if (x < 0 || y < 0 || x >= N - 1.01f || y >= N - 1.01f) return -1e4f;
  int i = (int)x, j = (int)y; float u = x - i, v = y - j; const float *p = F + (long)j * N + i;
  return (p[0] * (1 - u) + p[1] * u) * (1 - v) + (p[N] * (1 - u) + p[N + 1] * u) * v;
}
static void normal(const float *F, float x, float y, float e, float *n) {
  float gx = (at(F, x + e, y) - at(F, x - e, y)) / (2 * e), gy = (at(F, x, y + e) - at(F, x, y - e)) / (2 * e);
  float l = sqrtf(gx * gx + gy * gy + 1); n[0] = -gx / l; n[1] = -gy / l; n[2] = 1 / l;
}
static float sunlit(float x, float y, float z, const float *l) {
  float open = 1;
  for (float t = 25; t < 4500; t += 9 + t * 0.018f) {
    float h = at(H, x + l[0] * t, y + l[1] * t); if (h < -9e3f) break;
    float gap = (z + l[2] * t - h) / t; if (gap < -0.004f) return 0; float s = 0.5f + gap * 55; if (s < open) open = s;
  }
  return open < 0 ? 0 : open > 1 ? 1 : open;
}

int main(int c, char **v) {
  const char *out = c > 1 ? v[1] : "massif.raw"; unsigned seed = c > 2 ? atoi(v[2]) : 7;
  int W = c > 3 ? atoi(v[3]) : 3072, Hh = c > 4 ? atoi(v[4]) : 1152;
  H = malloc(sizeof(float) * N * N); S = malloc(sizeof(float) * N * N);
  // The terrain is slow, the render is not: keep the terrain between runs.
  char name[64]; snprintf(name, sizeof name, "terrain-%u.bin", seed);
  seedNoise(seed);
  FILE *tf = fopen(name, "rb");
  if (tf) { if (fread(H, sizeof(float), (size_t)N * N, tf) != (size_t)N * N) return 1; fclose(tf); }
  else { terrain(); erode(c > 5 ? atol(v[5]) : 2600000, seed); blur(H, H, 1); tf = fopen(name, "wb"); fwrite(H, sizeof(float), (size_t)N * N, tf); fclose(tf); }
  blur(H, S, 6);
  // Viewer on a facing slope.
  float ex = 6150, ey = 700, ez = 900, fovX = 92 * M_PI / 180, pxPerRad = W / fovX, horizon = Hh * 0.90f;
  float day[3] = { -0.84f, -0.20f, 0.50f }, low[3] = { 0.90f, -0.22f, 0.30f };
  for (int k = 0; k < 2; k++) { float *l = k ? low : day, q = sqrtf(l[0] * l[0] + l[1] * l[1] + l[2] * l[2]); for (int i = 0; i < 3; i++) l[i] /= q; }
  float *P = calloc((size_t)W * Hh * 5, sizeof(float));
  #pragma omp parallel for schedule(dynamic, 8)
  for (int i = 0; i < W; i++) {
    float az = (i + 0.5f - W * 0.5f) / pxPerRad, sx = sinf(az), sy = cosf(az);
    float t = 900; int j = Hh - 1;
    // Walk outward once per column; rows are filled bottom to top as the skyline rises.
    for (; j >= 0; ) {
      float el = (horizon - (j + 0.5f)) / pxPerRad, tn = tanf(el);
      int hit = 0; float px = 0, py = 0, pz = 0;
      for (; t < 15000; t += 1.2f + t * 0.0006f) {
        px = ex + sx * t; py = ey + sy * t; float h = at(H, px, py); if (h < -9e3f) { t = 1e9f; break; }
        if (h > ez + tn * t) { pz = h; hit = 1; break; }
      }
      if (!hit) break;
      float n[3], m[3]; normal(H, px, py, 9, n); normal(S, px, py, 30, m);
      float q[3]; for (int k = 0; k < 3; k++) q[k] = n[k] * 0.35f + m[k] * 0.65f;
      float a = q[0] * day[0] + q[1] * day[1] + q[2] * day[2], b = q[0] * low[0] + q[1] * low[1] + q[2] * low[2];
      float *o = P + ((size_t)j * W + i) * 5;
      o[0] = 1; o[1] = fmaxf(0, a) * sunlit(px, py, pz + 3, day); o[2] = fmaxf(0, b) * sunlit(px, py, pz + 3, low);
      // Crags finer than the height grid, so shapes break along jagged lines.
      float u1 = (px * 0.8f + py * 0.6f) * 0.030f, v1 = pz * 0.030f;
      float crag = ridged(u1, v1 * 0.55f, 5) - 0.42f, fine = fbm(u1 * 2.2f + 40, v1 * 1.3f, 5);
      o[1] = fmaxf(0, o[1] + (0.20f * crag + 0.16f * fine) * (0.35f + o[1])); o[2] = fmaxf(0, o[2] + (0.20f * crag + 0.16f * fine) * (0.35f + o[2]));
      float slope = acosf(n[2]) * 57.3f + 11 * crag + 13 * fine; // rock shows where snow cannot stick
      o[3] = (slope - 60 + 8 * noise(px * 0.02f + py * 0.01f, pz * 0.004f) + 5 * noise(px * 0.05f, pz * 0.012f) + 7 * fminf(1, fmaxf(-1, (pz - 1050) / 500))) / 8;
      o[4] = pz;
      j--;
    }
  }
  FILE *f = fopen(out, "wb"); int hd[2] = { W, Hh }; fwrite(hd, 4, 2, f); fwrite(P, sizeof(float), (size_t)W * Hh * 5, f); fclose(f);
  return 0;
}
