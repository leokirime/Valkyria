// Testes de lógica pura (sem Electron nem navegador): rodam em qualquer ambiente, inclusive CI.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fase, limitar, momento } from '../../src/travessia/linha-do-tempo.ts'

test('limitar restringe a [0, 1]', () => {
  assert.equal(limitar(-3), 0)
  assert.equal(limitar(0.4), 0.4)
  assert.equal(limitar(9), 1)
})

test('fase vai de 0 a 1 de forma monotônica', () => {
  let anterior = -1
  for (let p = 0; p <= 1.0001; p += 0.01) {
    const v = fase(p, 0.2, 0.8)
    assert.ok(v >= anterior - 1e-12, `fase decresceu em p=${p}`)
    anterior = v
  }
  assert.equal(fase(0, 0.2, 0.8), 0)
  assert.equal(fase(1, 0.2, 0.8), 1)
})

test('extremos: exterior puro em p=0 e interior revelado em p=1', () => {
  const ini = momento(0)
  assert.deepEqual([ini.energia, ini.velocidade, ini.clarao, ini.turbilhao, ini.interior], [0, 0, 0, 0, 0])
  const fim = momento(1)
  assert.equal(fim.interior, 1)
  assert.equal(fim.clarao, 0)
  assert.equal(fim.turbilhao, 0)
  assert.equal(fim.velocidade, 0)
})

test('todos os canais ficam em [0, 1] e a câmera só avança', () => {
  let avanco = -1
  for (let p = 0; p <= 1.0001; p += 0.005) {
    const m = momento(p)
    for (const k of ['energia', 'avanco', 'velocidade', 'clarao', 'turbilhao', 'interior']) assert.ok(m[k] >= 0 && m[k] <= 1, `${k} fora de [0,1] em p=${p}`)
    assert.ok(m.avanco >= avanco - 1e-12, `avanço recuou em p=${p}`)
    avanco = m.avanco
  }
})

// Como o app percorre a linha do tempo (ver Travessia.tsx): entrada = momento(x); saída = momento(1 - x).
const entrada = (x) => momento(x)
const saida = (x) => momento(1 - x)
const passos = Array.from({ length: 201 }, (_, i) => i / 200)
const CANAIS = ['energia', 'avanco', 'velocidade', 'clarao', 'turbilhao', 'interior']

test('o app realmente usa momento(1 - x) na saída (a simetria testada é a do código real)', () => {
  const fonte = readFileSync(new URL('../../src/travessia/Travessia.tsx', import.meta.url), 'utf8')
  assert.match(fonte, /momento\(saida \? 1 - x : x\)/)
})

test('extremos da saída: começa no interior revelado e termina no exterior puro', () => {
  const ini = saida(0)
  assert.equal(ini.interior, 1)
  assert.equal(ini.avanco, 1)
  assert.equal(ini.energia, 1)
  assert.equal(ini.clarao, 0)
  assert.equal(ini.turbilhao, 0)
  assert.equal(ini.velocidade, 0)
  const fim = saida(1)
  for (const c of CANAIS) assert.equal(fim[c], 0, `${c} deveria ser 0 ao fim da saída`)
})

test('progressão inversa da câmera: o avanço só recua, de 1 até 0', () => {
  let anterior = Infinity
  for (const x of passos) {
    const a = saida(x).avanco
    assert.ok(a <= anterior + 1e-12, `avanço voltou a crescer na saída em x=${x}`)
    anterior = a
  }
  // e é exatamente o inverso da entrada: a câmera passa pelas mesmas posições, em ordem contrária
  for (const x of passos) assert.ok(Math.abs(saida(x).avanco - entrada(1 - x).avanco) < 1e-12)
  assert.ok(saida(0.5).avanco > 0 && saida(0.5).avanco < 1, 'o meio da saída não está nos extremos')
})

test('fade do interior: some de 1 a 0 na saída e aparece de 0 a 1 na entrada', () => {
  let ant = Infinity
  for (const x of passos) {
    const v = saida(x).interior
    assert.ok(v <= ant + 1e-12, `interior reapareceu na saída em x=${x}`)
    ant = v
  }
  ant = -Infinity
  for (const x of passos) {
    const v = entrada(x).interior
    assert.ok(v >= ant - 1e-12, `interior sumiu na entrada em x=${x}`)
    ant = v
  }
  // o interior só começa a sumir depois que a saída avançou (não some de imediato)
  assert.equal(saida(0.01).interior, 1)
  assert.equal(saida(0.99).interior, 0)
})

test('energia: desliga progressivamente na saída e liga progressivamente na entrada', () => {
  let ant = Infinity
  for (const x of passos) {
    const v = saida(x).energia
    assert.ok(v <= ant + 1e-12, `energia religou na saída em x=${x}`)
    ant = v
  }
  ant = -Infinity
  for (const x of passos) {
    const v = entrada(x).energia
    assert.ok(v >= ant - 1e-12, `energia caiu na entrada em x=${x}`)
    ant = v
  }
})

test('o estado depende da posição, não do sentido: entrada em x e saída em 1 - x coincidem', () => {
  for (const x of passos) {
    const e = entrada(x)
    const s = saida(1 - x)
    for (const c of CANAIS) assert.ok(Math.abs(e[c] - s[c]) < 1e-12, `${c} diverge em x=${x}`)
  }
})

test('clarão e turbilhão: um único pulso em cada sentido, no mesmo ponto físico', () => {
  for (const canal of ['clarao', 'turbilhao']) {
    // o pico pode ser um patamar: usa o ponto médio dos instantes de máximo
    const pico = (f) => {
      const maximo = Math.max(...passos.map((x) => f(x)[canal]))
      const topo = passos.filter((x) => f(x)[canal] >= maximo - 1e-9)
      return (topo[0] + topo.at(-1)) / 2
    }
    const picoEntrada = pico(entrada)
    const picoSaida = pico(saida)
    assert.ok(entrada(picoEntrada)[canal] > 0.9, `${canal} sem pico na entrada`)
    assert.ok(Math.abs(picoEntrada + picoSaida - 1) < 0.01, `${canal}: o pico da saída não espelha o da entrada`)
    // um único pulso: sobe, depois só desce (sem segundo pico)
    let descendo = false
    let anterior = 0
    for (const x of passos) {
      const v = saida(x)[canal]
      if (v < anterior - 1e-12) descendo = true
      else if (descendo && v > anterior + 1e-12) assert.fail(`${canal} tem mais de um pulso na saída (x=${x})`)
      anterior = v
    }
  }
})
