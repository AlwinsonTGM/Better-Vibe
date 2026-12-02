import { describe, expect, it } from 'vitest'
import {
  ABOUT_DISCLAIMER,
  ABOUT_FALLBACK_NAME,
  ABOUT_LICENSE,
  ABOUT_LICENCE_FILES_LINE,
  ABOUT_REPO_LABEL,
  ABOUT_REPO_URL,
  aboutIdentity,
} from './about-copy'

/**
 * These strings are the app-side half of issue #28: a trademark disclaimer, a licence
 * name and the source URL. They are cheap to lose in a redesign and expensive to lose
 * silently, so the test asserts the SENTENCE, not the constant's identity.
 */
describe('about copy', () => {
  it('states the non-affiliation and names both marks', () => {
    expect(ABOUT_DISCLAIMER).toContain('Not affiliated with Mistral AI.')
    expect(ABOUT_DISCLAIMER).toContain('"Mistral"')
    expect(ABOUT_DISCLAIMER).toContain('"Vibe"')
    expect(ABOUT_DISCLAIMER).toContain('trademarks of Mistral AI')
  })

  it('names the licence the repository actually ships', () => {
    expect(ABOUT_LICENSE).toBe('GPL-3.0')
    expect(ABOUT_LICENCE_FILES_LINE).toContain('License')
    expect(ABOUT_LICENCE_FILES_LINE).toContain('third-party notices')
  })

  it('links the source at the label it is displayed with', () => {
    expect(ABOUT_REPO_URL).toBe('https://github.com/AlwinsonTGM/Better-Vibe')
    // The label is the URL minus its scheme; a rename in one place must fail here.
    expect(ABOUT_REPO_URL.replace('https://', '')).toBe(ABOUT_REPO_LABEL)
  })
})

describe('aboutIdentity', () => {
  it('renders the name main pinned with the running bundle version', () => {
    expect(aboutIdentity({ name: 'Better-Vibe', version: '1.0.0' })).toBe('Better-Vibe 1.0.0')
  })

  it('falls back to the product name until the read lands', () => {
    expect(aboutIdentity(null)).toBe(ABOUT_FALLBACK_NAME)
    expect(ABOUT_FALLBACK_NAME).toBe('Better-Vibe')
  })
})
