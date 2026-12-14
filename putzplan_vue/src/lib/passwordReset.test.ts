import { describe, expect, it } from 'vitest'

import { MIN_PASSWORD_LENGTH, newPasswordProblem, passwordResetRedirect } from './passwordReset'

describe('passwordResetRedirect', () => {
  it('zeigt auf die Seite „Neues Passwort“ unter der App-Basis', () => {
    expect(passwordResetRedirect('https://kjunicke.github.io', '/Household-planner/')).toBe(
      'https://kjunicke.github.io/Household-planner/passwort-neu/',
    )
  })

  it('kommt mit einer Basis ohne Schrägstrich am Ende aus', () => {
    expect(passwordResetRedirect('http://localhost:5173', '/Household-planner')).toBe(
      'http://localhost:5173/Household-planner/passwort-neu/',
    )
  })
})

describe('newPasswordProblem', () => {
  const okay = 'a'.repeat(MIN_PASSWORD_LENGTH)

  it('lässt ein ausreichend langes, zweimal gleich getipptes Passwort durch', () => {
    expect(newPasswordProblem(okay, okay)).toBeNull()
  })

  it('meldet ein zu kurzes Passwort', () => {
    const short = 'a'.repeat(MIN_PASSWORD_LENGTH - 1)
    expect(newPasswordProblem(short, short)).toMatch(/mindestens/)
  })

  it('meldet, wenn die Wiederholung abweicht', () => {
    expect(newPasswordProblem(okay, `${okay}x`)).toMatch(/stimmen nicht überein/)
  })
})
