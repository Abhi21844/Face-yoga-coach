import { expect, test } from 'claude-code/testing'

const RUN = { origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } } as const

test('/quick answers with Haiku and the emoji', async ($, on) => {
  on('command.register', () => ({ value: { command: 'quick' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.complete', () => ({
    value: {
      isAnswered: true,
      text: 'Face yoga is facial exercise.',
      usage: { input_tokens: 5, output_tokens: 7, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    },
  }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const out = await $.command.run({ command: 'quick', args: 'what is face yoga?', ...RUN })

  expect(out.text).toContain('⚡ [Haiku]')
  expect(out.text).toContain('Face yoga is facial exercise.')
})

test('/quick with no question shows usage', async ($, on) => {
  on('command.register', () => ({ value: { command: 'quick' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const out = await $.command.run({ command: 'quick', args: '  ', ...RUN })

  expect(out.text).toContain('Usage: /quick')
})

test('/quick says so when Haiku fails', async ($, on) => {
  on('command.register', () => ({ value: { command: 'quick' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.complete', () => ({ value: { isAnswered: false, reason: 'api-error', status: 500, error: 'server_error', usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const out = await $.command.run({ command: 'quick', args: 'hi?', ...RUN })

  expect(out.text).toContain('could not answer')
})
