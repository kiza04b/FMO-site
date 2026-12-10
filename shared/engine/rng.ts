/**
 * Gerador pseudoaleatório determinístico (sfc32) com semente textual. NÃO é criptográfico.
 * Só usa aritmética inteira de 32 bits (Math.imul, >>>, ^), idêntica em qualquer motor JS.
 */
function hashSeed(text: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;
  private readonly seedText: string;

  constructor(seed: string) {
    this.seedText = seed;
    [this.a, this.b, this.c, this.d] = hashSeed(seed);
    for (let i = 0; i < 12; i++) this.u32(); // aquecimento
  }

  /** Inteiro sem sinal de 32 bits. */
  u32(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }

  /** Inteiro uniforme em [0, n). Produto exato (< 2^53) e divisão por potência de 2. */
  int(n: number): number {
    return Math.floor((this.u32() * n) / 4294967296);
  }

  /** Verdadeiro com probabilidade p/10000 (p inteiro; fora de 0..10000 é limitado). */
  chance(p: number): boolean {
    if (p <= 0) return false;
    if (p >= 10000) return true;
    return this.int(10000) < p;
  }

  /** Índice sorteado com pesos inteiros não negativos. Soma zero devolve 0. */
  weighted(weights: readonly number[]): number {
    let total = 0;
    for (const w of weights) total += w > 0 ? w : 0;
    if (total <= 0) return 0;
    let r = this.int(total);
    for (let i = 0; i < weights.length; i++) {
      const w = weights[i] > 0 ? weights[i] : 0;
      if (r < w) return i;
      r -= w;
    }
    return weights.length - 1;
  }

  /** Novo gerador independente para um assunto: mexer em um fluxo não altera os outros. */
  fork(label: string): Rng {
    return new Rng(`${this.seedText}|${label}`);
  }
}
