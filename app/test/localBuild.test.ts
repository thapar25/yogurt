import { expect, it } from 'vitest'
import { localSettings } from '../src/main/localBuild'

it('takes the YOGURT_ settings of a build made for one computer, and keeps those already set', () => {
  const env: NodeJS.ProcessEnv = { YOGURT_COHERE_GPU: '0' }
  localSettings('{"YOGURT_USER_DATA":"C:/yogurt","YOGURT_COHERE_GPU":"1","PATH":"x","YOGURT_FAKE":1}', env)
  expect(env).toEqual({ YOGURT_COHERE_GPU: '0', YOGURT_USER_DATA: 'C:/yogurt' })
  localSettings('not json', env)
  localSettings('null', env)
  expect(Object.keys(env)).toHaveLength(2)
})
