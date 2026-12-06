/**
 * Linha do tempo comum às duas técnicas. Tudo é função do progresso p (0 = exterior,
 * 1 = interior): a saída é a mesma função percorrida de 1 a 0.
 */
export const limitar = (v: number) => Math.min(1, Math.max(0, v))

/** Transição suave de 0 a 1 enquanto p vai de `inicio` a `fim`. */
export function fase(p: number, inicio: number, fim: number) {
  const x = limitar((p - inicio) / (fim - inicio))
  return x * x * (3 - 2 * x)
}

export interface Momento {
  p: number
  /** Ativação da energia sobre o portal. */
  energia: number
  /** Distância percorrida pela câmera, com aceleração. */
  avanco: number
  /** Traços radiais, que sugerem velocidade. */
  velocidade: number
  /** Clarão no instante da travessia; um único pulso suave. */
  clarao: number
  /** Turbilhão que cobre a tela durante a passagem. */
  turbilhao: number
  /** Revelação do ambiente interno. */
  interior: number
}

export function momento(p: number): Momento {
  const x = limitar(p / 0.76)
  return {
    p,
    energia: fase(p, 0.02, 0.24),
    avanco: 0.25 * x + 0.75 * x * x * x,
    velocidade: fase(p, 0.45, 0.68) * (1 - fase(p, 0.8, 0.92)),
    clarao: fase(p, 0.6, 0.73) * (1 - fase(p, 0.73, 0.86)),
    turbilhao: fase(p, 0.55, 0.74) * (1 - fase(p, 0.82, 0.97)),
    interior: fase(p, 0.78, 0.98),
  }
}
