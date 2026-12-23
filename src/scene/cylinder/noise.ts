// Smooth noise for the shaders of the gas and the flame: a value with its slope, from one look at a grid whose corners
// carry numbers hashed from their places. Nothing random: the same place gives the same number on every visit.

export const NOISE_GLSL = /* glsl */ `
  float corner(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z) * 2.0 - 1.0;
  }
  // x: the value, -1 to 1; yzw: its slope.
  vec4 noise(vec3 at) {
    vec3 i = floor(at);
    vec3 f = fract(at);
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec3 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    float a = corner(i);
    float b = corner(i + vec3(1.0, 0.0, 0.0));
    float c = corner(i + vec3(0.0, 1.0, 0.0));
    float d = corner(i + vec3(1.0, 1.0, 0.0));
    float e = corner(i + vec3(0.0, 0.0, 1.0));
    float g = corner(i + vec3(1.0, 0.0, 1.0));
    float h = corner(i + vec3(0.0, 1.0, 1.0));
    float j = corner(i + vec3(1.0, 1.0, 1.0));
    float k1 = b - a;
    float k2 = c - a;
    float k3 = e - a;
    float k4 = a - b - c + d;
    float k5 = a - c - e + h;
    float k6 = a - b - e + g;
    float k7 = -a + b + c - d + e - g - h + j;
    return vec4(
      a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
      du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y));
  }
`;
