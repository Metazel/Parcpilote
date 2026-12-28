import type { ComponentChildren } from 'preact';

/**
 * A section of a long settings screen, folded to one line: its title and what is set now. The
 * visitor reads the whole screen at a glance and opens only what to change. Native
 * <details>: keyboard and screen readers know it, nothing to maintain.
 *
 * `open` is the starting state only; the visitor's choice then stays (Preact leaves the
 * attribute alone while the value passed does not change).
 */
export function Fold({ id, title, summary, open = false, class: extra = '', children }: { id: string; title: string; summary?: string | null; open?: boolean; class?: string; children: ComponentChildren }) {
  return (
    <section class={`form-section fold-section ${extra}`.trim()} aria-labelledby={id}>
      <details class="fold" open={open}>
        <summary>
          <h2 id={id}>{title}</h2>
          {summary && <span class="fold-sum">{summary}</span>}
        </summary>
        <div class="fold-body">{children}</div>
      </details>
    </section>
  );
}

/** Opens the folded section holding an element (a field to correct), so focusing it works. */
export function unfoldTo(el: Element | null): void {
  for (let d = el?.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
}

/** A part of a folded section, with its own small heading. */
export function Sub({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  return (
    <section class="sub-section" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {children}
    </section>
  );
}
