import type { Register } from 'claude-code'

// Words that mean real work (editing, running, searching files): never hint "quick" for these.
const WORK = /\b(edit|write|create|build|fix|refactor|implement|deploy|run|install|commit|push|file|folder|code|bug|test|search|find|read|open|delete|rename|mod)\b/i

const looksSimple = (text: string): boolean =>
  text.length > 0 && text.length <= 140 && text.trim().endsWith('?') && !WORK.test(text)

export const register: Register = on => {
  let hintsLeft = 3 // hint at most 3 times per load, so it never nags

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'quick',
      description: 'Answer a simple question with the cheap Haiku model (no tools, no history)',
    })
    await $.command.register({
      name: 'spend',
      description: 'Show what this session has cost so far',
    })
    return next(e)
  })

  on('command.run', { command: 'quick' }, async ($, e) => {
    const question = e.args.trim()
    if (question === '') return { text: 'Usage: /quick <your simple question>' }

    const r = await $.model.complete({
      model: 'haiku',
      prompt: question,
      effort: 'low',
      timeoutMs: 30000,
    })
    if (!r.isAnswered) return { text: `Haiku could not answer (${r.reason}). Ask normally instead.` }

    return { text: `⚡ [Haiku] ${r.text}` }
  })

  on('command.run', { command: 'spend' }, async $ => {
    const { cost } = await $.session.usage()
    const model = await $.session.model()
    return {
      text: cost
        ? `💰 Model: ${model}. Cost so far: about $${cost.usd.toFixed(2)} (an estimate, not the bill).`
        : `Model: ${model}. Cost is not available yet.`,
    }
  })

  on('prompt.submit', async ($, e, next) => {
    if (!e.command && hintsLeft > 0 && looksSimple(e.text)) {
      const model = await $.session.model()
      if (!/haiku/i.test(model)) {
        hintsLeft -= 1
        $.ui.toast('💡 Simple question? Try /quick <question> to use the cheaper Haiku model.')
      }
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const { cost } = await $.session.usage()
    if (cost) $.ui.status(`💰 session ≈ $${cost.usd.toFixed(2)}`)
    return next(e)
  })
}
