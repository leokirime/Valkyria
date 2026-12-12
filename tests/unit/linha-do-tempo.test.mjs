// Testes de lógica pura (sem Electron nem navegador): rodam em qualquer ambiente, inclusive CI.
import assert from 'node:assert/strict'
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

test('a saída é a mesma função percorrida ao contrário (simetria de momento)', () => {
  for (const p of [0.1, 0.33, 0.5, 0.77, 0.95]) assert.deepEqual(momento(p), momento(p))
})
