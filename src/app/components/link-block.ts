import { Component, computed, input } from '@angular/core';

// The same frame as the other standalone blocks (see standalone-blocks.ts).
const frameStyles = `:host{display:contents}.standalone-frame{width:calc(100% - 160px);max-width:1280px;margin:0 auto;min-width:0}@media(min-width:992px) and (max-width:1199.98px){.standalone-frame{width:calc(100% - 80px)}}@media(min-width:768px) and (max-width:991.98px){.standalone-frame{width:calc(100% - 80px)}}@media(max-width:767.98px){.standalone-frame{width:calc(100% - 40px)}}`;

// Only these kinds of address open from a link: a page of the site, a web address, a mail, a phone.
export function safeLinkHref(value: string | undefined): string {
  const href = (value || '').trim();
  return /^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(href) ? href : '';
}

function hex(value: string | undefined): string | null {
  return /^#[\da-f]{6}$/i.test(value || '') ? value! : null;
}

// A link on its own: text, address, size of the letters and colours (blue; lighter on hover).
@Component({
  selector: 'link-block',
  template: `
    <section class="standalone-frame">
      <a
        class="link-block"
        data-cms-field="link-text"
        [attr.href]="href() || null"
        [attr.target]="newTab() ? '_blank' : null"
        [attr.rel]="newTab() ? 'noopener noreferrer' : null"
        [style.font-size.px]="size()"
        [style.--link-color]="color()"
        [style.--link-hover-color]="hoverColor()"
        >{{ fields()['link-text'] || 'Ссылка' }}</a
      >
    </section>
  `,
  styles: [frameStyles]
})
export class LinkBlock {
  readonly fields = input.required<Record<string, string>>();
  readonly href = computed(() => safeLinkHref(this.fields()['link-url']));
  readonly newTab = computed(() => this.fields()['link-new-tab'] === 'true' && /^https?:/i.test(this.href()));
  readonly size = computed(() => {
    const value = Number(this.fields()['link-size']);
    return Number.isInteger(value) && value >= 8 && value <= 200 ? value : 18;
  });
  readonly color = computed(() => hex(this.fields()['link-color']));
  readonly hoverColor = computed(() => hex(this.fields()['link-hover-color']));
}
