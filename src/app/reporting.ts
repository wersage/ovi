import { BlockRow } from './visual/block-row';
import { rowRoots } from './inline-elements';
import { Component, signal, inject, DestroyRef } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { Content, Project } from './content';
@Component({
  selector: 'reporting-page',
  imports: [BlockRow, RouterLink],
  templateUrl: './reporting.html',
  styles: `
    .to-top {
      position: fixed;
      right: 24px;
      bottom: 24px;
      z-index: 20;
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: #1a3a48;
      color: #fff;
      cursor: pointer;
      box-shadow: 0 4px 16px #1a3a4833;
      opacity: 0;
      visibility: hidden;
      transform: translateY(8px);
      transition:
        opacity 0.2s,
        transform 0.2s,
        visibility 0.2s,
        background-color 0.2s;
    }
    .to-top--visible {
      opacity: 1;
      visibility: visible;
      transform: none;
    }
    .to-top:hover {
      background: var(--color-blue-3, #2c60ad);
    }
    .to-top:focus-visible {
      outline: 2px solid var(--color-blue, #3a7bd5);
      outline-offset: 3px;
    }
    .to-top svg {
      width: 24px;
      height: 24px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    @media (max-width: 767.98px) {
      .to-top {
        right: 16px;
        bottom: 16px;
        width: 44px;
        height: 44px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .to-top {
        transition: none;
      }
    }
  `,
  host: { '(window:scroll)': 'onScroll()' }
})
export class Reporting {
  readonly rowRoots = rowRoots;
  readonly scrolled = signal(false);
  onScroll() {
    this.scrolled.set(window.scrollY > 400);
  }
  toTop() {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  }
  project = signal<Project | null>(null);
  error = signal('');
  private content = inject(Content);
  private title = inject(Title);
  constructor() {
    const destroy = inject(DestroyRef);
    const route = inject(ActivatedRoute);
    let request = 0;
    const subscription = route.paramMap.subscribe(async params => {
      const current = ++request;
      this.project.set(null);
      this.error.set('');
      try {
        const project = await this.content.request<Project>(
          '/api/projects/' + encodeURIComponent(params.get('slug') || '')
        );
        if (current !== request) return;
        this.project.set(project);
        this.title.setTitle(project.title + ' — Концепт Коммуникации');
      } catch (error) {
        if (current === request) this.error.set((error as Error).message);
      }
    });
    destroy.onDestroy(() => {
      request++;
      subscription.unsubscribe();
    });
  }
}
