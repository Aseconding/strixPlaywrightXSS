---
name: xss
description: XSS testing skill for reflected, stored, and DOM-based vectors using Playwright and AI-guided payload selection
---

# XSS

Treat any user-controlled string as hostile until it is encoded for the exact sink.

## Core workflow

1. Discover input sources: URL query, hash, forms, rich text fields.
2. Classify sinks: HTML, attribute, URL, JavaScript string, DOM sinks.
3. Choose a compact payload set matched to the sink.
4. Validate execution with runtime evidence, not only reflected content.
5. Record the smallest working payload and the impact.

## High-signal payload ideas

- HTML node: `<svg onload=...>`
- Image error: `<img src=x onerror=...>`
- Attribute breakout: `" autofocus onfocus=... x="`
- JavaScript string breakout: `'; ... //`
- DOM source tests: query string and location hash

## Evidence rules

A finding is stronger when it includes:

- the exact injection point
- the payload that executed
- browser-side evidence such as dialog, console marker, or custom signal
- the final affected URL or form action

## False positive guardrails

- Reflection without execution is not enough.
- Inline script tags inserted by `innerHTML` may not execute.
- CSP or sanitizers can block one payload while another still works.
- Re-test on the same sink with at least one alternative payload before reporting.
